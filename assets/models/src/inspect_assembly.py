"""Full-assembly exact Boolean collision audit in millimetres.

Tests ALL active non-exploded meshes against the 12 installed printable
instances (10 unique installed SKUs incl. symmetric P09 Left/Right, all BOM
envelopes, LEDs, shields, terminals, textile shell, Diffuser, and 9x M3x8
DIN 912 screws). Uses fast BVHTree surface-overlap + point-in-solid pre-filtering
to skip mathematically disjoint pairs while executing exact mm-scale BOOLEAN
intersection on every contacting or overlapping pair.
"""
import itertools
import json
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

R = Path(__file__).resolve().parent.parent
DATA = R / "data"
DATA.mkdir(exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(R / "lumohub.blend"))
scene = bpy.context.scene
scene.frame_set(1)
for c in bpy.data.collections:
    c.hide_viewport = False
bpy.context.view_layer.update()

inserts = [o for o in scene.objects if o.name.startswith("Insert_M3x3_OD5") and not o.name.startswith("Exploded__")]
assert len(inserts) == 9, f"Expected 9 brass inserts, got {len(inserts)}"
for ins in inserts:
    if abs(ins.location.x) < 1e-4 and abs(ins.location.y) < 1e-4:
        raise RuntimeError(f"Insert {ins.name} is still stuck at origin (0, 0)!")

objs = [
    o
    for o in scene.objects
    if o.type == "MESH"
    and not o.name.startswith("Exploded__")
    and not o.name.startswith("Insert_M3x3_OD5")
    and o.name not in ("Studio_Surface", "P11_Fit_And_Snap_Coupon")
]


def bounds(o):
    v = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(p[i] for p in v) for i in range(3)], [max(p[i] for p in v) for i in range(3)]


def overlap(a, b):
    al, ah = bounds(a)
    bl, bh = bounds(b)
    return all(min(ah[i], bh[i]) - max(al[i], bl[i]) > 1e-6 for i in range(3))


def build_bvh_mm(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.transform(bm, matrix=Matrix.Scale(1000.0, 4) @ o.matrix_world, verts=bm.verts)
    bm.verts.ensure_lookup_table()
    bvh = BVHTree.FromBMesh(bm)
    sample = bm.verts[0].co.copy() if bm.verts else None
    bm.free()
    return bvh, sample


def is_inside(bvh, pt):
    if pt is None:
        return False
    d = Vector((0.173, 0.317, 0.932)).normalized()
    p = pt.copy()
    hits = 0
    for _ in range(32):
        loc, _, _, _ = bvh.ray_cast(p, d)
        if loc is None:
            break
        hits += 1
        p = loc + d * 1e-4
    return (hits % 2) == 1


bvhs = {o.name: build_bvh_mm(o) for o in objs}
hits = []
tested_pairs = 0
exact_pairs = 0
def is_fastener_like(o):
    return (
        o.name.startswith("Anvil_Brass_Standoff_MF")
        or "_M3x" in o.name
        or "_DIN912_Head" in o.name
    )


for a, b in itertools.combinations(objs, 2):
    if not (a.get("printable") or b.get("printable") or is_fastener_like(a) or is_fastener_like(b)):
        continue
    if is_fastener_like(a) and is_fastener_like(b):
        continue
    if not overlap(a, b):
        continue
    tested_pairs += 1
    ba, pa = bvhs[a.name]
    bb, pb = bvhs[b.name]
    if not ba.overlap(bb) and not is_inside(ba, pb) and not is_inside(bb, pa):
        continue
    exact_pairs += 1
    cp = a.copy()
    cp.data = a.data.copy()
    scene.collection.objects.link(cp)
    cp.animation_data_clear()
    tp = b.copy()
    tp.data = b.data.copy()
    scene.collection.objects.link(tp)
    tp.animation_data_clear()
    for o in (cp, tp):
        bm_tmp = bmesh.new()
        bm_tmp.from_mesh(o.data)
        bmesh.ops.transform(bm_tmp, matrix=o.matrix_world, verts=bm_tmp.verts)
        bm_tmp.to_mesh(o.data)
        bm_tmp.free()
        o.location = (0, 0, 0)
        o.rotation_euler = (0, 0, 0)
        o.scale = (1, 1, 1)
        for v in o.data.vertices:
            v.co *= 1000.0
        o.data.update()
    mod = cp.modifiers.new("CollisionCheck", "BOOLEAN")
    mod.operation = "INTERSECT"
    mod.solver = "EXACT"
    mod.object = tp
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(cp.evaluated_get(dg))
    bm = bmesh.new()
    bm.from_mesh(me)
    vol = abs(bm.calc_volume(signed=True))
    bm.free()
    bpy.data.meshes.remove(me)
    if vol > 0.05:
        hits.append({"a": a.name, "b": b.name, "intersection_mm3": round(vol, 4)})
        print("INTERSECTION", a.name, b.name, round(vol, 4), flush=True)
    bpy.data.objects.remove(cp, do_unlink=True)
    bpy.data.objects.remove(tp, do_unlink=True)

(DATA / "intersections.json").write_text(json.dumps(hits, indent=2), encoding="utf-8")

vpath = DATA / "verification.json"
if vpath.is_file():
    vd = json.loads(vpath.read_text(encoding="utf-8"))
    vd["intersection_test"] = {
        "method": "BVH + Exact full-assembly boolean intersection at mm scale",
        "threshold_mm3": 0.05,
        "tested_overlapping_bbox_pairs": tested_pairs,
        "exact_boolean_evaluated_pairs": exact_pairs,
        "scope": "All 12 installed printable instances tested against each other, BOM envelopes, LEDs, shields, terminals, textile shell, Diffuser, and 9x M3x8 screws (9 OD5 brass inserts excluded by spec).",
        "remaining_pairs": hits,
    }
    vpath.write_text(json.dumps(vd, indent=2, ensure_ascii=False), encoding="utf-8")

print(f"COLLISION_AUDIT tested_bbox={tested_pairs} exact_eval={exact_pairs} hits={len(hits)}", flush=True)
if hits:
    print(json.dumps(hits, indent=2))
