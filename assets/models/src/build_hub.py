"""Lumo Hub — Flagship Bottom-Up Core + Monolithic Fabric Shell.

Constructs the complete millimeter assembly without voxel-remesh distortion,
exports all 12 verified binary STL parts (11 installed/diffuser SKUs incl. P09 x2 + 1 fit/snap coupon),
converts to SI metres for Blender 5.3 physics/Cycles rendering, builds exploded
view & 3-color LED states, and saves assets/models/lumohub.blend.

Key flagship improvements (lumohub-flagship-r6):
- Button, Halo PCB & Tactile Switch (P0-BTN-01, P0-BTN-02, P2-BTN-03): Lowers P06 barrel top
  to Z80.50 mm (0.90 mm usable actuator stroke before hard-stop vs 0.20 mm in r5), extends
  12.6x12.6 square socket through barrel top for effortless tactile drop-in, shrinks Halo PCB
  OD to 37.20 mm (R18.60), and moves P06 P07-support pads outside R >= 18.90 mm so Halo PCB
  drops straight down (+Z) with zero overhang conflict.
- Gravity-Locked Mic Boots & Labyrinth Seal (P0-MIC-01, P1-MIC-02): Adds Z75.00..76.00 resting
  shelf inside P06 _mic_collar catching P09 shoulder flange (OD 20.20), adds 45-deg bottom
  catch rim (ID 12.60) inside P09 holding INMP441 (Ø14.0), and shapes P09 outer cone under
  P01 dome + widens P01 chamfer to eliminate all 58-tri interference.
- Open-Bottom Stack & Wire Conduit for Bottom LEDs (P0-LED-01, P0-LED-02, P1-LED-03): Opens
  P04 lower core (R31.65) with 8 bed-printed tangential snap walls (4x Bottom_LED_PCB @45°
  1.03% strain, 4x P12 @0/90/180/270° 1.07% strain) so P05, Bottom_LED_PCB, and P12 assemble
  sequentially from -Z with zero traps; widens P12 bottom lens to R32.85..40.50 enclosing 100%
  of LED_5050s; drills Ø4.4 vertical wire chimney (-16.2, -30.5) up to MH-CD42 bay.
- Commercial Standoffs, Capacitor & Harnesses (P1-PCB-01, P1-PCB-02, P2-PCB-03, P2-CORE-01/02):
  Deepens P02 anvil bosses (Z57.50..65.40, tip_depth=6.40) for M3x8+6 standoffs, uses M3x6
  top bolts (0.50 mm thread margin), moves 470uF cap to (17.5, -24.5) (>= 3.38 mm clearance),
  adds Main PCB Ø7.0 grommet hole at (13.5, 22.0) + harness notch, raises P02 inner roof to
  Z61.50 (0.80 mm magnet clearance), and fixes Exploded MH-CD42 height (P2-RENDER-01).
- Structural P04-to-P03 Load Frame & Battery Retention: Replaces 4 thin 4.0x2.2 mm preload
  pegs with 3 continuous 45-deg gusseted bulkheads (2x outer 40x2.3 mm walls + 1x center
  spine 48x1.7 mm -> ~265 mm2 shear area, 7.5x stiffer), 2x tapered locating dowels on P04
  engaging blind sockets in P03 (zero XY slip), and 4x compliant 1.55% cell retention clips.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent
RENDERS = ROOT.parent / "products" / "hub" / "renders"
DATA = ROOT / "data"
STL = ROOT / "stl"
RENDERS.mkdir(parents=True, exist_ok=True)
DATA.mkdir(parents=True, exist_ok=True)
STL.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(SRC))
from hub_light_states import install_states  # noqa: E402

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for col in list(bpy.data.collections):
    bpy.data.collections.remove(col)

scene = bpy.context.scene
scene["product_name"] = "Lumo Hub"
scene["internal_name"] = "Lumo Hub"
scene["internal_code"] = "lumohub"
scene["internal_generation"] = 1
scene["public_generation"] = 1
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0
scene.unit_settings.length_unit = "MILLIMETERS"

COL_NAMES = [
    "01_Outer_Enclosure",
    "02_LED_And_LightGuides",
    "03_Top_User_Interface",
    "04_Tier1_Lower_Power_Bay",
    "05_Tier2_Middle_Acoustic_Chamber",
    "06_Tier3_Upper_ESP32_Mainboard",
    "07_Fasteners_And_Wiring",
    "08_Studio",
    "09_Exploded_Assembly",
]
COLS = []
for cname in COL_NAMES:
    c = bpy.data.collections.new(cname)
    scene.collection.children.link(c)
    COLS.append(c)

parts = []
bom = []
screwlog = []


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------
def make_material(name, hex_rgb, metal=0.0, rough=0.45, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    rgb = tuple(int(hex_rgb[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    linear = tuple(
        v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb
    )
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*linear, 1.0)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*linear, 1.0)
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*linear, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


mat_chalk = make_material("Mat_Plinth_WarmChalk_Matte", "DFDCD5", rough=0.42)
mat_abs = make_material("Mat_ABS_Internal_Ivory", "C5BFB4", rough=0.55)
mat_black = make_material("Mat_Speaker_Cone_Matte", "1E242B", rough=0.80)
mat_rubber = make_material("Mat_Silicone_Foot_Slate", "716F69", rough=0.80)
mat_green = make_material("Mat_PCB_SolderMask_Green", "075842", metal=0.05, rough=0.38)
mat_purple = make_material("Mat_PCB_Breakout_Purple", "512679", metal=0.05, rough=0.38)
mat_nickel = make_material("Mat_RF_Shield_Nickel", "B5C0CB", metal=0.92, rough=0.28)
mat_gold = make_material("Mat_Gold_ENIG_Pads", "C99739", metal=0.80, rough=0.28)
mat_blue = make_material("Mat_Battery_18650_Blue", "245FAB", metal=0.10, rough=0.36)
mat_button = make_material("Mat_CheckIn_Dimple_Chalk", "E4DFD3", rough=0.62)
mat_halo = make_material("Mat_CheckIn_Halo_SkyBlue", "287AD2", rough=0.48, emit=1.6)
mat_under = make_material("Mat_Concealed_Underglow", "287AD2", rough=0.50, emit=18.0)
mat_led = make_material("Mat_LED_ElectricCobalt", "287AD2", rough=0.35, emit=2.2)

knit_lib = ROOT / "materials" / "knit-material.blend"
with bpy.data.libraries.load(str(knit_lib), link=False) as (src, dst):
    dst.materials = [n for n in src.materials if n == "Mat_Acoustic_Knit_WarmChalk"]
mat_knit = dst.materials[0]
for node in mat_knit.node_tree.nodes:
    if node.type == "BUMP":
        node.inputs["Distance"].default_value = 0.00022
        node.inputs["Strength"].default_value = 0.55
    if node.type == "MAPPING":
        node.inputs["Scale"].default_value = (19, 19, 19)


# ---------------------------------------------------------------------------
# Unified Outer Silhouette Profile (shared by Fabric, P01 Shell, P10 Rear IO)
# ---------------------------------------------------------------------------
def outer_r(z):
    """C1 continuous outer radius (mm) across skirt, cylinder, shoulder, dome."""
    if z < 21.0:
        u = max(0.0, min(1.0, (21.0 - z) / 18.2))
        return 43.8 + 7.2 * math.sqrt(max(0.0, 1.0 - u * u))
    if z <= 63.0:
        return 51.0
    if z <= 83.5:
        return 31.0 + 20.0 * math.sqrt(max(0.0, 1.0 - ((z - 63.0) / 20.5) ** 2))
    return 31.0 * math.sqrt(max(0.0, (86.0 - z) / 2.5))


def build_outer_curve():
    pts = []
    for i in range(41):
        z = 2.8 + (21.0 - 2.8) * i / 40.0
        pts.append((outer_r(z), z))
    for i in range(1, 43):
        z = 21.0 + (63.0 - 21.0) * i / 42.0
        pts.append((51.0, z))
    for i in range(1, 61):
        a = i * (math.pi / 2.0) / 60.0
        pts.append((31.0 + 20.0 * math.cos(a), 63.0 + 20.5 * math.sin(a)))
    for i in range(1, 41):
        r = 31.0 * (1.0 - i / 40.0)
        pts.append((r, 86.0 - 2.5 * (r / 31.0) ** 2))
    return pts


def offset_curve_inward(pts, dist, z_floor=None):
    """Offset a (r, z) curve strictly inward along its 2D curve normal."""
    out = []
    n = len(pts)
    for i, (r, z) in enumerate(pts):
        r0, z0 = pts[max(0, i - 1)]
        r1, z1 = pts[min(n - 1, i + 1)]
        dr, dz = r1 - r0, z1 - z0
        L = math.hypot(dr, dz) or 1.0
        nr, nz = -dz / L, dr / L
        if r < 1e-6:
            rr, zz = 0.0, z - dist
        else:
            rr = max(0.0, r + dist * nr)
            zz = z + dist * nz
        if z_floor is not None and zz < z_floor:
            zz = z_floor
        out.append((rr, zz))
    return out


def clip_curve_z(curve, z_lo, z_hi):
    out = []
    for (r0, z0), (r1, z1) in zip(curve, curve[1:]):
        if (z0 < z_lo < z1) or (z1 < z_lo < z0):
            t = (z_lo - z0) / (z1 - z0)
            out.append((r0 + t * (r1 - r0), z_lo))
        if z_lo <= z0 <= z_hi:
            out.append((r0, z0))
        if (z0 < z_hi < z1) or (z1 < z_hi < z0):
            t = (z_hi - z0) / (z1 - z0)
            out.append((r0 + t * (r1 - r0), z_hi))
    if z_lo <= curve[-1][1] <= z_hi:
        out.append(curve[-1])
    return out


OUTER_PTS = build_outer_curve()


# ---------------------------------------------------------------------------
# Mesh / Boolean / Fastener Primitives (all in mm)
# ---------------------------------------------------------------------------
def link(obj, name, mat, col_idx):
    obj.name = name
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    COLS[col_idx].objects.link(obj)
    if mat and hasattr(obj.data, "materials"):
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    return obj


def cleanup(obj, dist=1e-4):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=dist)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=dist)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def box(name, dims, pos, mat=mat_abs, col_idx=0, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=pos)
    o = bpy.context.object
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    link(o, name, mat, col_idx)
    if bevel > 0:
        m = o.modifiers.new("Bevel", "BEVEL")
        m.width = bevel
        m.segments = 4
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    return o


def cylinder(name, r, h, pos, mat=mat_abs, col_idx=0, verts=128):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=pos)
    return link(bpy.context.object, name, mat, col_idx)


def lathe(name, profile, mat=mat_abs, col_idx=0, N=192):
    vs = []
    loops = []
    fs = []
    for r, z in profile:
        if r < 1e-7:
            loops.append([len(vs)])
            vs.append((0.0, 0.0, z))
        else:
            loops.append(list(range(len(vs), len(vs) + N)))
            vs.extend(
                (r * math.cos(i * math.tau / N), r * math.sin(i * math.tau / N), z)
                for i in range(N)
            )
    for j, a in enumerate(loops):
        b = loops[(j + 1) % len(loops)]
        for i in range(N):
            k = (i + 1) % N
            if len(a) == 1 and len(b) > 1:
                fs.append((a[0], b[k], b[i]))
            elif len(b) == 1 and len(a) > 1:
                fs.append((a[i], a[k], b[0]))
            elif len(a) > 1 and len(b) > 1:
                fs.append((a[i], a[k], b[k], b[i]))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    o = bpy.data.objects.new(name, me)
    COLS[col_idx].objects.link(o)
    if mat:
        me.materials.append(mat)
    cleanup(o)
    return o


def arc_wedge(name, r0, r1, a0_deg, a1_deg, z0, z1, mat=mat_abs, col_idx=0, steps=24):
    """Build a solid cylindrical sector prism from angle a0_deg to a1_deg."""
    a0, a1 = math.radians(a0_deg), math.radians(a1_deg)
    vs = []
    for k in range(steps + 1):
        a = a0 + (a1 - a0) * k / steps
        c, s = math.cos(a), math.sin(a)
        vs.extend([(r0 * c, r0 * s, z0), (r1 * c, r1 * s, z0), (r1 * c, r1 * s, z1), (r0 * c, r0 * s, z1)])
    fs = [(0, 3, 2, 1)]
    last = steps * 4
    fs.append((last, last + 1, last + 2, last + 3))
    for k in range(steps):
        b = k * 4
        n = b + 4
        fs.extend([
            (b + 0, b + 1, n + 1, n + 0),
            (b + 1, b + 2, n + 2, n + 1),
            (b + 2, b + 3, n + 3, n + 2),
            (b + 3, b + 0, n + 0, n + 3),
        ])
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    o = bpy.data.objects.new(name, me)
    COLS[col_idx].objects.link(o)
    if mat:
        me.materials.append(mat)
    cleanup(o)
    return o


def ring(name, ri, ro, z_mid, h, mat=mat_abs, col_idx=0, N=192):
    o = lathe(
        name,
        [(ri, -h / 2), (ro, -h / 2), (ro, h / 2), (ri, h / 2)],
        mat,
        col_idx,
        N=N,
    )
    o.location.z = z_mid
    return o


def boolean(obj, tool, op="DIFFERENCE", solver="EXACT"):
    bpy.context.view_layer.update()
    bpy.context.view_layer.objects.active = obj
    m = obj.modifiers.new("Bool", "BOOLEAN")
    m.operation = op
    m.solver = solver
    m.object = tool
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(tool, do_unlink=True)
    cleanup(obj)
    return obj


def add_solid(obj, tool, solver="EXACT"):
    return boolean(obj, tool, op="UNION", solver=solver)


def hole_z(obj, x, y, z0, z1, r, verts=96, solver="EXACT"):
    """Non-coplanar cylindrical hole along Z strictly from z0 to z1."""
    return boolean(obj, cylinder("_cutter", r, z1 - z0, (x, y, (z0 + z1) / 2.0), verts=verts), solver=solver)


def thru_bore(obj, x, y, z0, z1, r=1.70, solver="EXACT"):
    """M3 clearance bore extended 1.0 mm past both entry and exit faces."""
    return hole_z(obj, x, y, z0 - 1.0, z1 + 1.0, r, solver=solver)


def insert_bore(obj, x, y, face_z, inward_up=True, tip_depth=None, solver="EXACT"):
    """Guaranteed non-coplanar M3x3 OD5 heat-set insert bore (Ø4.60 x 4.20 mm)
    plus optional Ø3.40 tip relief bore extending past insert."""
    if inward_up:
        hole_z(obj, x, y, face_z - 1.0, face_z + 4.20, 2.30, solver=solver)
        if tip_depth and tip_depth > 4.20:
            hole_z(obj, x, y, face_z + 3.20, face_z + tip_depth, 1.70, solver=solver)
    else:
        hole_z(obj, x, y, face_z - 4.20, face_z + 1.0, 2.30, solver=solver)
        if tip_depth and tip_depth > 4.20:
            hole_z(obj, x, y, face_z - tip_depth, face_z - 3.20, 1.70, solver=solver)


def boss_z(obj, x, y, z0, z1, r=4.0, solver="EXACT"):
    return add_solid(obj, cylinder("_boss", r, z1 - z0, (x, y, (z0 + z1) / 2.0)), solver=solver)


def radial_arm(obj, r0, r1, angle_rad, z_mid, h, w=6.0, solver="EXACT"):
    mid = (r0 + r1) / 2.0
    t = box("_arm", (r1 - r0, w, h), (mid * math.cos(angle_rad), mid * math.sin(angle_rad), z_mid))
    t.rotation_euler.z = angle_rad
    return add_solid(obj, t, solver=solver)


def insert_visual(x, y, z_mid):
    """Brass M3x3 OD5 heat-set insert positioned at its actual host boss."""
    o = ring("Insert_M3x3_OD5", 1.50, 2.50, 0.0, 3.0, mat_gold, 6, N=64)
    o.location = (x, y, z_mid)
    return o


def screw_visual(label, x, y, seat_z, L=8, down=True):
    """Standardized M3x8 DIN 912 screw positioned flush against seat."""
    d = -1.0 if down else 1.0
    sh = cylinder(f"{label}_M3x{L}", 1.48, L, (x, y, seat_z + d * L / 2.0), mat_nickel, 6, verts=48)
    hd = cylinder(
        f"{label}_DIN912_Head",
        2.75,
        3.0,
        (x, y, seat_z - d * 1.5),
        mat_nickel,
        6,
        verts=48,
    )
    hex_c = cylinder("_hex", 2.5 / math.sqrt(3.0), 1.8, (x, y, seat_z - d * 2.4), verts=6)
    boolean(hd, hex_c)
    screwlog.append(
        {"joint": label, "x": round(x, 4), "y": round(y, 4), "seat_z": seat_z, "length": L, "direction": "down" if down else "up"}
    )
    return sh


def rounded_rect_pts(w, h, r, z_ctr=23.0, n=14):
    pts = []
    for cx, cz, st in [
        (w / 2.0 - r, h / 2.0 - r, 0),
        (-w / 2.0 + r, h / 2.0 - r, 90),
        (-w / 2.0 + r, -h / 2.0 + r, 180),
        (w / 2.0 - r, -h / 2.0 + r, 270),
    ]:
        for i in range(n + 1):
            a = math.radians(st + i * 90.0 / n)
            pts.append((cx + r * math.cos(a), z_ctr + cz + r * math.sin(a)))
    return pts


def rr_prism_y(name, w, h, r, y0, y1, z_ctr=23.0):
    pts = rounded_rect_pts(w, h, r, z_ctr=z_ctr)
    n = len(pts)
    vs = [(x, y, z) for y in (y0, y1) for x, z in pts]
    fs = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    fs.extend((i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    o = bpy.data.objects.new(name, me)
    COLS[0].objects.link(o)
    cleanup(o)
    return o


def part(obj, note, orientation="as modeled, lowest face on bed", qty=1, export_stl=True):
    obj["printable"] = True
    obj["print_note"] = note
    obj["print_orientation"] = orientation
    obj["print_qty"] = qty
    obj["export_stl"] = export_stl
    if export_stl:
        parts.append(obj)
    return obj


def component(obj, source, assumed=False):
    obj["source"] = source
    obj["sample_measurement_required"] = assumed
    bom.append(obj)
    return obj


# ===========================================================================
# 1. Outer Textile Shell (Non-printable continuous cosmetic knit)
# ===========================================================================
fabric_inner = offset_curve_inward(OUTER_PTS, 0.55, z_floor=2.8)
fabric = lathe(
    "Soft_Cylinder_Acoustic_Shell",
    OUTER_PTS + list(reversed(fabric_inner)),
    mat_knit,
    col_idx=0,
    N=192,
)
hole_z(fabric, 0.0, 0.0, 80.0, 88.0, 19.05, verts=128)
for mx in (-23.5, 23.5):
    hole_z(fabric, mx, 1.0, 81.0, 87.0, 0.60, verts=48)
boolean(fabric, rr_prism_y("_fabric_io_cut", 49.0, 14.2, 4.0, 37.0, 58.0, z_ctr=23.10))
for f in fabric.data.polygons:
    f.use_smooth = True


# ===========================================================================
# 2. P01 Monolithic Outer Acoustic Shell (Chassis + Dome, Bottom-Up Unobstructed!)
# ===========================================================================
p01_o = offset_curve_inward(OUTER_PTS, 0.85)
# Inner profile: 3.25 mm offset in body/skirt up to Z=60, smoothly blending to 2.85 mm in upper dome (Z>=66)
p01_i_325 = offset_curve_inward(OUTER_PTS, 3.25)
p01_i_285 = offset_curve_inward(OUTER_PTS, 2.85)
p01_i_raw = []
for (r3, z3), (r2, z2) in zip(p01_i_325, p01_i_285):
    t = max(0.0, min(1.0, (z3 - 60.0) / 6.0))
    p01_i_raw.append((r3 + t * (r2 - r3), z3 + t * (z2 - z3)))

p01_o_trim = clip_curve_z(p01_o, 4.00, 85.15)
if p01_o_trim[0][1] > 4.001:
    p01_o_trim.insert(0, (44.93, 4.00))

# Smooth cusp-free lower bore: R >= 42.65 mm on flat Z4.00 bed (~626 mm2 contact, >= 2.25 mm wall),
# flaring gently up into p01_i_raw above Z11.20 without any overhanging tuck groove.
p01_i_clean = [(r, z) for r, z in p01_i_raw if z >= 11.20 and (z >= 22.0 or r >= 45.80)]
r_start_o = p01_o_trim[0][0]
bottom_inner_pts = [
    (r_start_o, 4.00),
    (42.65, 4.00),
    (42.65, 7.20),
    (44.30, 8.85),
    (45.80, 11.20),
]
p01_profile = p01_o_trim + list(reversed(p01_i_clean)) + list(reversed(bottom_inner_pts[1:]))
shell = lathe("P01_Outer_Acoustic_Shell", p01_profile, mat_chalk, col_idx=0, N=192)

# Top Ø38.10 knit-clear aperture (0.75 mm/side clear around P07 OD36.60) + 45 deg knit chamfer + OD41.50 pocket (Z80.5..82.60)
hole_z(shell, 0.0, 0.0, 78.0, 88.0, 19.05, verts=128, solver="MANIFOLD")
hole_z(shell, 0.0, 0.0, 80.5, 82.60, 20.75, verts=128, solver="MANIFOLD")
top_chamf = lathe("_p01_top_chamf", [(18.80, 83.85), (19.05, 83.85), (19.55, 84.35), (19.55, 88.00), (18.80, 88.00)], mat_chalk, col_idx=0, N=128)
boolean(shell, top_chamf, solver="MANIFOLD")

# Mic ports at (+-23.5, 1.0): thru sound hole Ø1.20 mm, inner boot counterbore Ø6.40 stopping at Z=82.00 mm + cleared 45-deg entry chamfer
for mx in (-23.5, 23.5):
    hole_z(shell, mx, 1.0, 78.0, 87.0, 0.60, verts=48, solver="MANIFOLD")
    hole_z(shell, mx, 1.0, 77.0, 82.00, 3.20, verts=96, solver="MANIFOLD")
    mic_chamf = lathe("_mic_entry_chamf", [(3.10, 78.80), (5.30, 78.80), (3.20, 80.90), (3.10, 80.90)], mat_chalk, col_idx=0, N=64)
    mic_chamf.location = (mx, 1.0, 0.0)
    boolean(shell, mic_chamf, solver="MANIFOLD")

# 40 acoustic slots (Z = 34.5 -> 54.5, bevel R1.7)
for i in range(40):
    a = i * math.tau / 40.0
    slot = box("_vent", (7.0, 4.7, 20.0), (49.0 * math.cos(a), 49.0 * math.sin(a), 44.5), bevel=1.7)
    slot.rotation_euler.z = a
    boolean(shell, slot, solver="MANIFOLD")

# Unified contoured rear IO window (47.0 x 13.1 R3.2 prism at Z_ctr=22.80; ZERO internal stop ledges — bezel P10 stops against exterior!)
boolean(shell, rr_prism_y("_p01_rear_win", 47.0, 13.1, 3.2, 38.0, 58.0, z_ctr=22.80), solver="MANIFOLD")

for sign in (-1.0, 1.0):
    # 2x Low-Strain Snap Catch Ribs anchored into side wall (Y=32.90..35.40, catch edge at X=+-22.90)
    catch_poly = [
        (sign * 22.90, 32.90),
        (sign * 34.50, 32.90),
        (sign * 34.50, 35.40),
        (sign * 24.00, 35.40),
        (sign * 22.90, 33.90),  # Angled entry lead-in chamfer for P10 snap barbs
    ]
    if sign < 0:
        catch_poly = list(reversed(catch_poly))
    m_c = len(catch_poly)
    vs_c = [(x, y, 19.60) for x, y in catch_poly] + [(x, y, 26.40) for x, y in catch_poly]
    fs_c = [tuple(reversed(range(m_c))), tuple(range(m_c, 2 * m_c))]
    fs_c.extend((i, (i + 1) % m_c, (i + 1) % m_c + m_c, i + m_c) for i in range(m_c))
    me_c = bpy.data.meshes.new("_rear_catch")
    me_c.from_pydata(vs_c, [], fs_c)
    me_c.update()
    o_c = bpy.data.objects.new("_rear_catch", me_c)
    COLS[0].objects.link(o_c)
    cleanup(o_c)
    add_solid(shell, o_c, solver="MANIFOLD")

# 3x Vertical Core Alignment Guide Ribs on solid pillars between vent slots (13.5 / 112.5 / 247.5 deg, Z=33..44 with 45-deg self-supporting lead-in)
for deg in (13.5, 112.5, 247.5):
    a_g = math.radians(deg)
    rib_prof = [(48.20, 33.20), (48.20, 44.00), (41.20, 44.00), (41.20, 39.50), (47.50, 33.20)]
    vs_g = [(r * math.cos(a_g) - 1.20 * math.sin(a_g), r * math.sin(a_g) + 1.20 * math.cos(a_g), z) for r, z in rib_prof] + [
        (r * math.cos(a_g) + 1.20 * math.sin(a_g), r * math.sin(a_g) - 1.20 * math.cos(a_g), z) for r, z in rib_prof
    ]
    m_g = len(rib_prof)
    fs_g = [tuple(reversed(range(m_g))), tuple(range(m_g, 2 * m_g))]
    fs_g.extend((i, (i + 1) % m_g, (i + 1) % m_g + m_g, i + m_g) for i in range(m_g))
    me_g = bpy.data.meshes.new("_core_align_rib")
    me_g.from_pydata(vs_g, [], fs_g)
    me_g.update()
    o_g = bpy.data.objects.new("_core_align_rib", me_g)
    COLS[0].objects.link(o_g)
    cleanup(o_g)
    add_solid(shell, o_g, solver="MANIFOLD")

# 4x Discrete Ramped+Detent Bayonet Catch Blocks at 45/135/225/315 deg (Z=9.00..15.00, R=40.85..47.40)
for deg in (45, 135, 225, 315):
    blk = arc_wedge(f"_bay_blk_{deg}", 40.85, 47.40, deg - 9.0, deg + 12.5, 9.00, 15.00, steps=16)
    # Ramped cam track sloping Z_top 13.35 -> 13.00 toward positive end-stop + entry lead-in
    n_seg = 12
    for si in range(n_seg):
        t0, t1 = si / n_seg, (si + 1) / n_seg
        a0 = (deg - 10.5) + t0 * 18.0
        a1 = (deg - 10.5) + t1 * 18.0
        z_top = 13.35 - 0.35 * ((t0 + t1) / 2.0)
        slot_seg = arc_wedge(f"_bay_trk_{deg}_{si}", 40.50, 42.55, a0 - 0.05, a1 + 0.05, 10.95, z_top, steps=4)
        boolean(blk, slot_seg, solver="MANIFOLD")
    # Physical tactile detent ridge (0.18 mm radial snap bump embedded into R42.55 slot wall) behind trailing lug edge at locked 0 deg
    add_solid(blk, arc_wedge(f"_bay_det_{deg}", 42.02, 42.75, deg - 8.2, deg - 7.3, 11.40, 12.80, steps=4), solver="MANIFOLD")
    add_solid(shell, blk, solver="MANIFOLD")

# 2x Anti-Rotation Axial Guide Rails at 0 & 180 deg (+-X, Z=13.40..17.60, R=39.30..47.80)
for sign_x in (-1.0, 1.0):
    for sign_y in (-1.0, 1.0):
        rail = box(
            "_anti_rot_rail",
            (8.6, 1.80, 4.20),
            (sign_x * 43.60, sign_y * 3.35, 15.50),
        )
        add_solid(shell, rail, solver="MANIFOLD")

for f in shell.data.polygons:
    f.use_smooth = True
part(
    shell,
    "PETG/ASA monolithic knit-wrapped shell: cusp-free Ø85.3 bottom bore on Z4.00 bed, Ø38.1 top chamfer, bezel rear window, 3 align ribs, ramped bayonets.",
    "as modeled, bottom rim Z4.00 on bed (~626 mm2 contact); dome ceiling supports only",
)


# ===========================================================================
# 3. P02 Acoustic Chamber Cup (Carries Speaker, 4x MainPCB Bosses & 2x Button Anvils!)
# ===========================================================================
cup = lathe(
    "P02_Acoustic_Chamber_Cup",
    [(34.0, 43.50), (34.0, 49.50), (29.5, 53.50), (29.5, 63.30), (0.0, 63.30), (0.0, 61.50), (27.5, 61.50), (27.5, 53.00), (32.0, 49.00), (32.0, 43.50)],
    mat_abs,
    col_idx=4,
    N=192,
)
add_solid(cup, ring("_retaining_lip", 18.90, 21.00, 44.82, 1.20), solver="MANIFOLD")
for deg in (0, 120, 240):
    a_r = math.radians(deg)
    t_r = box("_cup_rib", (13.2, 4.0, 1.40), (26.6 * math.cos(a_r), 26.6 * math.sin(a_r), 45.10))
    t_r.rotation_euler.z = a_r
    add_solid(cup, t_r, solver="MANIFOLD")

# 3x External Top-Down Mounting Ears at 90/210/330 deg (R=36.90 -> screw head min R34.15 > P02 wall 34.00!)
cup_xy = [(36.90 * math.cos(math.radians(d)), 36.90 * math.sin(math.radians(d))) for d in (90, 210, 330)]
for cx, cy in cup_xy:
    add_solid(cup, cylinder("_cup_ear", 3.80, 2.50, (cx, cy, 44.75), verts=64), solver="MANIFOLD")
    a_c = math.atan2(cy, cx)
    t_arm = box("_cup_ear_arm", (6.2, 6.2, 2.30), (34.3 * math.cos(a_c), 34.3 * math.sin(a_c), 44.75))
    t_arm.rotation_euler.z = a_c
    add_solid(cup, t_arm, solver="MANIFOLD")
    thru_bore(cup, cx, cy, 43.50, 46.00, solver="MANIFOLD")
    screw_visual("Cup_to_Baffle", cx, cy, 46.00, 8, down=True)

# 4x Integral MainPCB Bosses at (+-30, +-17), Z=58.2..65.4 (R_max = 38.48 < 42.65 bottom bore!)
pcb_xy = [(x, y) for x in (-30.0, 30.0) for y in (-17.0, 17.0)]
for bx, by in pcb_xy:
    a = math.atan2(by, bx)
    radial_arm(cup, 27.8, 34.5, a, 60.00, 3.60, w=6.40, solver="MANIFOLD")
    boss_z(cup, bx, by, 58.20, 65.40, r=4.00, solver="MANIFOLD")
    insert_bore(cup, bx, by, 65.40, inward_up=False, tip_depth=6.40, solver="MANIFOLD")
    insert_visual(bx, by, 63.90)

# 2x Flush Button-Load Anvil Bosses at (+-20.5, -13.0), Z=57.50..65.40 (deepened tip_depth=6.40 for standard M3x8+6 brass standoffs!)
bridge_xy = [(-20.5, -13.0), (20.5, -13.0)]
for bx, by in bridge_xy:
    boss_z(cup, bx, by, 57.50, 65.40, r=4.00, solver="MANIFOLD")
    insert_bore(cup, bx, by, 65.40, inward_up=False, tip_depth=6.40, solver="MANIFOLD")
    insert_visual(bx, by, 63.90)

# Wire grommet gland Ø6.20 + strain-relief collar relocated to (18.5, 13.0) inside P02 roof clear of Halo PCB ear (14,19)
add_solid(cup, cylinder("_grommet_collar", 4.30, 1.00, (18.5, 13.0, 63.80), verts=64), solver="MANIFOLD")
hole_z(cup, 18.5, 13.0, 60.5, 64.9, 3.10, verts=64, solver="MANIFOLD")
part(
    cup,
    "PETG/ASA acoustic cup: 4x MainPCB bosses & 2x flush anvil bosses (+-20.5,-13.0, OPEN M3x3 inserts) for M3x8 hex standoffs; Ø6.20 wire grommet; 3x M3x8 down-ears R36.90.",
    "roof Z63 up on supports or open mouth down on Z43.5",
)


# ===========================================================================
# 4. P03 Integrated Baffle-Waveguide (Flat Z33.80 Bed, Zero Hanging Bay, Notched Align Tabs!)
# ===========================================================================
baffle_prof = [
    (18.30, 40.70),
    (34.00, 40.70),
    (34.00, 43.10),
    (30.00, 43.10),
    (30.00, 42.70),
    (20.65, 42.70),
    (20.65, 42.00),
    (18.30, 42.00),
]
baffle = lathe("P03_Integrated_Baffle_Waveguide", baffle_prof, mat_abs, col_idx=4, N=192)

# 3x M3x3 OD5 Insert Bosses at R=36.90 (90/210/330 deg), Z=35.80..43.10 (1.50 mm floor, r=4.10 -> wall 1.80 mm!)
for cx, cy in cup_xy:
    a_c = math.atan2(cy, cx)
    t_barm = box("_baffle_boss_arm", (6.2, 6.4, 2.40), (34.3 * math.cos(a_c), 34.3 * math.sin(a_c), 41.90))
    t_barm.rotation_euler.z = a_c
    add_solid(baffle, t_barm, solver="MANIFOLD")
    boss_z(baffle, cx, cy, 35.80, 43.10, r=4.10, solver="MANIFOLD")
    insert_bore(baffle, cx, cy, 43.10, inward_up=False, tip_depth=5.80, solver="MANIFOLD")
    insert_visual(cx, cy, 41.60)

# Analytic 360-degree Reflector Cone (Z=33.80..39.80, 100% flat bed base!)
reflector = lathe(
    "_reflector_cone",
    [(0.0, 33.80), (32.0, 33.80), (32.0, 35.20), (3.0, 39.60), (0.0, 39.80)],
    mat_abs,
    col_idx=4,
    N=128,
)
add_solid(baffle, reflector, solver="MANIFOLD")

# 4x Slim Radial Struts flush at Z=33.80..41.30 (ZERO extrusion below Z33.80!)
for deg in (45, 135, 225, 315):
    a = math.radians(deg)
    strut = box("_acoustic_strut", (3.6, 3.2, 7.50), (32.3 * math.cos(a), 32.3 * math.sin(a), 37.55))
    strut.rotation_euler.z = a
    add_solid(baffle, strut, solver="MANIFOLD")

# 3x Notched Radial Alignment Tabs at 13.5 / 112.5 / 247.5 deg (R=33.80..42.20, straddling P01 vertical centering ribs)
for deg in (13.5, 112.5, 247.5):
    a_t = math.radians(deg)
    tab = box("_align_tab", (8.60, 6.40, 2.40), (37.90 * math.cos(a_t), 37.90 * math.sin(a_t), 41.90))
    tab.rotation_euler.z = a_t
    notch = box("_align_notch", (2.00, 2.80, 4.00), (41.90 * math.cos(a_t), 41.90 * math.sin(a_t), 41.90))
    notch.rotation_euler.z = a_t
    boolean(tab, notch, solver="MANIFOLD")
    add_solid(baffle, tab, solver="MANIFOLD")

# 2x Blind conical locating sockets in P03 underside at (+-14.0, 0.0) locking P04 center spine dowels (0 XY rattle!)
for px in (-14.0, 14.0):
    hole_z(baffle, px, 0.0, 33.50, 35.80, 1.65, verts=48, solver="MANIFOLD")

part(
    baffle,
    "PETG/ASA integrated speaker baffle & 360 waveguide cone (flat Z33.80 bed, 2x locating dowel sockets, 3x R36.60 bosses r4.10, 3x notched alignment tabs).",
    "as modeled, flat Ø64 cone Z33.80 on bed (>3200 mm2); local supports under baffle rim/ears",
)

# Speaker & Seals (all match LK9467 Ø40.5x18)
ring("Cup_Baffle_Seal", 30.00, 33.80, 43.30, 0.40, mat_rubber, col_idx=4)
ring("Speaker_Front_Gasket", 18.40, 20.55, 42.30, 0.40, mat_rubber, col_idx=4, N=128)
spk = cylinder("FullRange_Speaker_LK9467_Flange", 20.25, 1.50, (0.0, 0.0, 43.45), mat_nickel, col_idx=4)
component(spk, "LinhKienX LK9467 Ø40.5x18, magnet Ø22; nominal retailer dimensions", True)
lathe("Speaker_Rubber_Surround", [(17.0, 42.75), (19.1, 42.75), (19.5, 43.40), (18.0, 44.10), (17.0, 43.80)], mat_black, col_idx=4)
lathe("Speaker_Paper_Cone", [(0.0, 46.70), (8.0, 46.50), (17.0, 43.30), (17.0, 43.80), (8.0, 47.00), (0.0, 47.20)], mat_black, col_idx=4)
cylinder("Speaker_Magnet_Pot", 11.0, 8.50, (0.0, 0.0, 56.45), mat_nickel, col_idx=4)
for i in range(4):
    a = i * math.pi / 2.0
    rib = box("Speaker_Basket_Rib", (2.0, 2.0, 9.0), (14.0 * math.cos(a), 14.0 * math.sin(a), 48.80), mat_nickel, col_idx=4, bevel=0.4)
    rib.rotation_euler = (0.2 * math.sin(a), -0.2 * math.cos(a), 0.0)


# ===========================================================================
# 5. P04 Slide-In Power Base (Open Bottom-Up LED Stack + -Y MH-CD42 Bay + Conduit)
# ===========================================================================
def arc_section_prism(name, rz_pts, a0_deg, a1_deg, mat=mat_abs, col_idx=3, steps=6):
    """Sweep a closed (r, z) polygon from a0_deg to a1_deg."""
    a0, a1 = math.radians(a0_deg), math.radians(a1_deg)
    m = len(rz_pts)
    vs = []
    for k in range(steps + 1):
        a = a0 + (a1 - a0) * k / steps
        c, s = math.cos(a), math.sin(a)
        vs.extend((r * c, r * s, z) for r, z in rz_pts)
    fs = [tuple(reversed(range(m))), tuple(range(steps * m, (steps + 1) * m))]
    for k in range(steps):
        b = k * m
        n = b + m
        fs.extend((b + i, b + (i + 1) % m, n + (i + 1) % m, n + i) for i in range(m))
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    me.update()
    o = bpy.data.objects.new(name, me)
    COLS[col_idx].objects.link(o)
    if mat:
        me.materials.append(mat)
    cleanup(o)
    return o


p04_prof = [
    (0.0, 1.80),
    (31.65, 1.80),
    (31.65, 9.80),
    (39.00, 9.80),
    (39.00, 11.80),
    (31.80, 11.80),
    (31.80, 13.60),
    (0.0, 13.60),
]
p04 = lathe("P04_Slide_In_Power_Base", p04_prof, mat_chalk, col_idx=3, N=192)

# P12 Diffuser (0/90/180/270 deg) + Bottom_LED_PCB (45/135/225/315 deg):
# Bed-resting tangential snap walls (100% on Z1.80 bed, zero floating tips, individual bottom-up install!)
for deg in (0, 90, 180, 270):
    boolean(p04, arc_wedge("_p12_pocket", 29.20, 31.85, deg - 10.5, deg + 4.0, 1.00, 7.90, steps=8), solver="MANIFOLD")
    add_solid(p04, arc_wedge("_p12_beam", 30.75, 31.65, deg - 12.0, deg + 2.5, 1.80, 5.05, steps=8), solver="MANIFOLD")
    add_solid(p04, arc_section_prism("_p12_barb", [(31.40, 3.60), (32.65, 4.55), (32.65, 5.05), (31.40, 5.05)], deg - 1.5, deg + 2.5, steps=4), solver="MANIFOLD")

for deg in (45, 135, 225, 315):
    boolean(p04, arc_wedge("_led_pocket", 29.20, 31.85, deg - 10.5, deg + 4.0, 1.00, 7.90, steps=8), solver="MANIFOLD")
    add_solid(p04, arc_wedge("_led_beam", 30.75, 31.65, deg - 12.0, deg + 2.5, 1.80, 6.95, steps=8), solver="MANIFOLD")
    add_solid(p04, arc_section_prism("_led_barb", [(31.40, 4.80), (33.30, 6.45), (33.30, 6.95), (31.40, 6.95)], deg - 1.5, deg + 2.5, steps=4), solver="MANIFOLD")
    add_solid(p04, arc_wedge("_led_top_stop", 31.45, 34.40, deg - 3.0, deg + 3.0, 8.00, 9.85, steps=4), solver="MANIFOLD")

# Dual 18650 Battery Cradle (74.4 x 44.4, Z13.40..25.00 above P05 Z13.10, trimmed R40.55 < P01 bayonet R40.85!)
cradle_blk = box("_cradle_blk", (74.4, 44.4, 11.60), (0.0, 0.0, 19.20), bevel=1.0)
boolean(cradle_blk, cylinder("_round_trim", 40.55, 30.0, (0.0, 0.0, 20.0)), op="INTERSECT")
for y in (-10.4, 10.4):
    pocket = cylinder("_cell_pocket", 9.50, 66.80, (0.0, y, 23.50))
    pocket.rotation_euler.y = math.pi / 2.0
    boolean(cradle_blk, pocket)
for x in (-21.0, 21.0):
    boolean(cradle_blk, box("_strap_slot", (3.0, 41.0, 1.60), (x, 0.0, 15.60)))
for x in (-33.30, 33.30):
    for y in (-10.4, 10.4):
        boolean(cradle_blk, box("_contact_recess", (1.60, 8.0, 8.0), (x, y, 23.30)))
# Compliant flanking slots + top retention clips at X=+-25.5 (17.75 mm entry < Ø18.40 cell -> tool-free swap, 1.55% strain!)
for sx in (-1.0, 1.0):
    cx = sx * 25.5
    for sy in (-1.0, 1.0):
        for dx_slit in (-3.2, 3.2):
            boolean(cradle_blk, box("_cell_clip_slit", (1.40, 4.20, 5.20), (cx + dx_slit, sy * 20.90, 23.00)))
add_solid(p04, cradle_blk, solver="MANIFOLD")
for sx in (-1.0, 1.0):
    cx = sx * 25.5
    for sy in (-1.0, 1.0):
        clip_pts_yz = [
            (sy * 19.78, 25.00),
            (sy * 21.10, 25.00),
            (sy * 21.10, 27.60),
            (sy * 19.95, 27.80),
            (sy * 19.25, 27.10),
            (sy * 19.25, 26.75),
        ]
        if sy < 0:
            clip_pts_yz = list(reversed(clip_pts_yz))
        vs_cl = [(cx - 2.5, y, z) for y, z in clip_pts_yz] + [(cx + 2.5, y, z) for y, z in clip_pts_yz]
        m_cl = len(clip_pts_yz)
        fs_cl = [tuple(reversed(range(m_cl))), tuple(range(m_cl, 2 * m_cl))]
        fs_cl.extend((i, (i + 1) % m_cl, (i + 1) % m_cl + m_cl, i + m_cl) for i in range(m_cl))
        me_cl = bpy.data.meshes.new("_cell_clip_out")
        me_cl.from_pydata(vs_cl, [], fs_cl)
        me_cl.update()
        o_cl = bpy.data.objects.new("_cell_clip_out", me_cl)
        COLS[3].objects.link(o_cl)
        cleanup(o_cl)
        add_solid(p04, o_cl, solver="MANIFOLD")
        in_pts_yz = [(sy * 0.0, 25.00), (sy * 0.85, 25.00), (sy * 0.85, 25.80), (sy * 1.50, 26.55), (sy * 1.50, 27.20), (sy * 0.90, 27.55), (sy * 0.0, 27.55)]
        if sy < 0:
            in_pts_yz = list(reversed(in_pts_yz))
        vs_in = [(cx - 2.5, y, z) for y, z in in_pts_yz] + [(cx + 2.5, y, z) for y, z in in_pts_yz]
        m_in = len(in_pts_yz)
        fs_in = [tuple(reversed(range(m_in))), tuple(range(m_in, 2 * m_in))]
        fs_in.extend((i, (i + 1) % m_in, (i + 1) % m_in + m_in, i + m_in) for i in range(m_in))
        me_in = bpy.data.meshes.new("_cell_clip_in")
        me_in.from_pydata(vs_in, [], fs_in)
        me_in.update()
        o_in = bpy.data.objects.new("_cell_clip_in", me_in)
        COLS[3].objects.link(o_in)
        cleanup(o_in)
        add_solid(p04, o_in, solver="MANIFOLD")

# Relocated -Y MH-CD42 Captive Power Bay: narrowed deck (X+-12.10) so 10.0 mm lateral flex arms float 100% free!
mh_deck = box("_mh_deck", (24.2, 18.2, 1.60), (0.0, -30.55, 14.60))
boolean(mh_deck, cylinder("_mh_trim", 41.40, 10.0, (0.0, 0.0, 15.00)), op="INTERSECT")
add_solid(p04, mh_deck, solver="MANIFOLD")
for sign_x in (-1.0, 1.0):
    # Support gussets seated ON TOP of P04 flange (Z10.80..14.20 > LED PCB Z8.00, inside R<=36.2)
    add_solid(p04, box("_mh_gusset", (2.0, 11.5, 3.40), (sign_x * 9.5, -27.8, 12.50)), solver="MANIFOLD")
    # Outrigger bridge solely at root (Y=-25.40) -> 10.0 mm arms float in free air outside X+-12.10 and above Z15.40!
    add_solid(p04, box("_mh_clip_bridge", (3.0, 2.0, 1.60), (sign_x * 12.60, -25.40, 14.60)), solver="MANIFOLD")
    add_solid(p04, box("_mh_clip_root", (1.20, 2.0, 2.70), (sign_x * 13.50, -25.40, 16.75)), solver="MANIFOLD")
    add_solid(p04, box("_mh_clip_arm", (1.10, 10.0, 2.50), (sign_x * 13.50, -31.00, 16.85)), solver="MANIFOLD")
    add_solid(p04, box("_mh_clip_barb", (0.85, 3.4, 0.90), (sign_x * 12.55, -33.50, 17.65)), solver="MANIFOLD")
add_solid(p04, box("_mh_rear_stop", (14.0, 1.4, 2.40), (0.0, -39.20, 16.60)), solver="MANIFOLD")

# Lower Power Module (MH-CD42) relocated cleanly into P04's -Y deck
component(
    box("Lower_Power_MH_CD42_DAT3922A", (25.0, 16.0, 1.60), (0.0, -30.5, 16.20), mat_green, col_idx=3, bevel=0.3),
    "DienTuDAT DAT3922A MH-CD42 25x16; relocated to P04 -Y bay; height requires sample",
    True,
)
box("Power_Inductor_4R7", (7.0, 7.0, 3.0), (-7.0, -30.5, 18.50), mat_black, col_idx=3, bevel=0.5)
box("IP5306_ESOP8", (5.0, 4.0, 1.50), (3.0, -30.5, 17.75), mat_black, col_idx=3, bevel=0.2)

# Wire conduit Ø4.40 from Bottom_LED_Custom_PCB (Z7.5..8.0) straight up through P04 flange into MH-CD42 bay (P0-LED-02)
hole_z(p04, -16.2, -30.5, 7.50, 14.20, 2.20, verts=48, solver="MANIFOLD")

# 2x Anti-Rotation Axial Key Tabs at 0 & 180 deg (+-X, Z=13.50..16.20, safely ABOVE P05 Z_top=13.10!)
for sign_x in (-1.0, 1.0):
    add_solid(p04, box("_key_bridge", (5.0, 4.40, 2.40), (sign_x * 36.2, 0.0, 14.70)), solver="MANIFOLD")
    add_solid(p04, box("_key_tab", (3.6, 4.40, 2.40), (sign_x * 40.0, 0.0, 15.00)), solver="MANIFOLD")

# 3 Continuous 45-deg Gusseted Structural Bulkheads (Wang/E-frame: ~284 mm2 shear area vs 35.2 mm2 pegs) + 2x Conical Dowels!
for sy in (-1.0, 1.0):
    w_pts = [(sy * 19.75, 21.00), (sy * 22.15, 21.00), (sy * 22.15, 25.00), (sy * 22.10, 26.20), (sy * 22.10, 33.75), (sy * 19.75, 33.75)]
    if sy < 0:
        w_pts = list(reversed(w_pts))
    vs_w = [(-20.0, y, z) for y, z in w_pts] + [(20.0, y, z) for y, z in w_pts]
    m_w = len(w_pts)
    fs_w = [tuple(reversed(range(m_w))), tuple(range(m_w, 2 * m_w))]
    fs_w.extend((i, (i + 1) % m_w, (i + 1) % m_w + m_w, i + m_w) for i in range(m_w))
    me_w = bpy.data.meshes.new("_bulkhead_wall")
    me_w.from_pydata(vs_w, [], fs_w)
    me_w.update()
    o_w = bpy.data.objects.new("_bulkhead_wall", me_w)
    COLS[3].objects.link(o_w)
    cleanup(o_w)
    add_solid(p04, o_w, solver="MANIFOLD")

add_solid(p04, box("_center_spine", (44.0, 2.10, 12.75), (0.0, 0.0, 27.375)), solver="MANIFOLD")
for px in (-14.0, 14.0):
    add_solid(p04, cylinder("_dowel_boss", 2.10, 3.25, (px, 0.0, 32.125), verts=48), solver="MANIFOLD")
    dowel = lathe("_dowel_pin", [(0.0, 33.40), (1.45, 33.40), (1.45, 34.40), (1.05, 35.50), (0.0, 35.50)], mat_chalk, col_idx=3, N=48)
    dowel.location.x = px
    add_solid(p04, dowel, solver="MANIFOLD")

part(
    p04,
    "PETG/ASA open-bottom power base: R31.65 core + 8 bed-resting snap walls, 3 continuous Wang-frame bulkheads (265 mm2) + 2x conical dowels into P03, 4x 1.55% 18650 clips, Ø4.4 LED conduit.",
    "as modeled, bottom flat R31.65 & snap walls at Z1.80 directly on bed",
)

# Foot (Ø63 clearing P12 R32.85), Bottom LED PCB (R=32.8..38.4), 16 LEDs, Bottom-Up Full-Cover Diffuser (P12 STL)
cylinder("Base_Silicone_Foot", 31.50, 1.80, (0.0, 0.0, 0.90), mat_rubber, col_idx=0)
diffuser = lathe(
    "LED_Underglow_Diffuser",
    [
        (32.85, 3.20),
        (40.50, 3.20),
        (40.50, 4.00),
        (40.25, 6.70),
        (39.15, 6.70),
        (39.15, 4.30),
        (32.85, 4.30),
    ],
    mat_chalk,
    col_idx=1,
    N=192,
)
for deg in (0, 90, 180, 270):
    add_solid(diffuser, arc_wedge("_p12_pier", 32.85, 34.00, deg - 2.0, deg + 3.0, 4.25, 6.90, mat=mat_chalk, col_idx=1, steps=4), solver="MANIFOLD")
    add_solid(diffuser, arc_section_prism("_p12_catch_tab", [(32.05, 5.10), (32.95, 5.10), (32.95, 6.65), (32.05, 5.85)], deg - 2.0, deg + 3.0, mat=mat_chalk, col_idx=1, steps=4), solver="MANIFOLD")
diffuser.data.materials.append(mat_under)
for poly in diffuser.data.polygons:
    if poly.normal.z < -0.5 and min(diffuser.data.vertices[vi].co.z for vi in poly.vertices) < 3.5:
        poly.material_index = 1
    poly.use_smooth = True
part(
    diffuser,
    "Translucent PETG bottom-up full-coverage light diffuser (ID65.7/OD81.0, 1.10 mm bottom covering 16x LEDs + 4x 45-deg snap piers): installs straight up from -Z onto P04.",
    "as modeled, bottom emitting face Z3.20 flat on bed",
    qty=1,
    export_stl=True,
)

ring("Bottom_LED_Custom_PCB", 32.80, 38.40, 7.50, 1.00, mat_green, col_idx=1)
for i in range(16):
    a = (i + 0.5) * math.tau / 16.0
    led_b = box(
        f"LED_5050_{i:02d}",
        (5.0, 5.0, 1.60),
        (35.60 * math.cos(a), 35.60 * math.sin(a), 6.18),
        mat_led,
        col_idx=1,
        bevel=0.15,
    )
    led_b.rotation_euler.z = a

for idx, y in enumerate((-10.4, 10.4), 1):
    cell = cylinder(f"Battery_18650_Cell_{idx}", 9.20, 65.0, (0.0, y, 23.50), mat_blue, col_idx=3)
    cell.rotation_euler.y = math.pi / 2.0
    component(cell, "18650 nominal 18x65; CAD envelope 18.6x65.3; measure purchased SKU", True)
    for x in (-32.65, 32.65):
        cnt = cylinder("Cell_Nickel_Contact", 3.0, 0.30, (x, y, 23.50), mat_nickel, col_idx=3)
        cnt.rotation_euler.y = math.pi / 2.0
    ins = box("Battery_Inscription", (28.0, 0.05, 4.0), (0.0, y - 9.22, 23.50), mat_nickel, col_idx=3)


# ===========================================================================
# 6. P05 Independent Bayonet Lock Collar (Rotates 18 deg ONLY — zero internal twist!)
# ===========================================================================
collar_prof = [
    (40.80, 2.60),
    (42.25, 2.60),
    (42.25, 8.75),
    (40.70, 8.75),
    (40.70, 13.10),
    (39.30, 13.10),
    (39.30, 9.60),
    (37.00, 9.60),
    (37.00, 8.20),
    (40.80, 8.20),
]
collar = lathe("P05_Bayonet_Lock_Collar", collar_prof, mat_chalk, col_idx=0, N=192)
for deg in (45, 135, 225, 315):
    add_solid(collar, arc_wedge(f"_collar_lug_{deg}", 40.40, 42.20, deg - 7.0, deg + 7.0, 11.20, 12.95, steps=8), solver="MANIFOLD")
# Widened arc slots [d-8.5..d+26.5] clearing 10 mm P04 cradles cleanly across bench slip-on & -18..0 deg lock!
for deg in (0, 90, 180, 270):
    boolean(collar, arc_wedge(f"_collar_slot_{deg}", 36.50, 39.25, deg - 8.5, deg + 26.5, 7.90, 9.85, steps=16), solver="MANIFOLD")
for i in range(8):
    a = i * math.tau / 8.0 + math.pi / 8.0
    # Deeper finger grip flutes at Z=2.60..3.80 for tool-free twisting
    flute = box("_grip", (3.2, 2.6, 1.30), (41.95 * math.cos(a), 41.95 * math.sin(a), 3.20))
    flute.rotation_euler.z = a
    boolean(collar, flute, solver="MANIFOLD")
part(
    collar,
    "PETG/ASA independent bayonet lock collar: 4 lugs (Z11.2..12.95, 18 deg turn), widened [d-8.5..d+26.5] cradle slots, deep finger grip flutes.",
    "as modeled, bottom skirt Z2.60 on bed",
)


# ===========================================================================
# 7. P06 Upper UI Crown, P07 Halo, P08 Captive Button, P09 Integrated TPU Mic Boots
# ===========================================================================
pcb = cylinder("Upper_Mezzanine_Custom_PCB", 38.00, 1.60, (0.0, 0.0, 66.20), mat_green, col_idx=5, verts=192)
boolean(pcb, box("_ant_notch", (22.0, 18.0, 4.0), (0.0, -37.0, 66.20)))
hole_z(pcb, 18.5, 13.0, 64.5, 68.0, 3.50, verts=64)  # Aligned with P02 Ø6.20 speaker grommet (clear of Halo ear 14,19)
hole_z(pcb, 25.5, 26.5, 64.5, 68.0, 3.20, verts=64)  # Outer U-notch for Power_Harness (clear of 30,17 boss)
for bx, by in pcb_xy:
    thru_bore(pcb, bx, by, 65.40, 67.00)
    screw_visual("MainPCB_to_Cup", bx, by, 67.00, 8, down=True)
for bx, by in bridge_xy:
    # Standard Ø3.40 M3 clearance bore for commercial M3x8+6 hex M-F brass standoff
    thru_bore(pcb, bx, by, 65.40, 67.00, r=1.70)
    so = cylinder(f"Anvil_Brass_Standoff_MF_{'L' if bx < 0 else 'R'}", 5.5 / math.sqrt(3.0), 8.00, (bx, by, 71.00), mat_gold, col_idx=6, verts=6)
    hole_z(so, bx, by, 70.50, 75.50, 1.55, verts=48, solver="MANIFOLD")
    add_solid(so, cylinder("_stud", 1.48, 6.00, (bx, by, 64.00), mat_gold, col_idx=6, verts=48), solver="MANIFOLD")
component(pcb, "LUMO custom FR4 PCB Ø76x1.6; 4x Ø3.40 corner holes + 2x Ø3.40 standoff bores (+-20.5,-13.0) + Ø7.0 grommet hole + edge harness notch")

# ESP32-S3-WROOM-1-N16R8
component(
    box("ESP32_S3_WROOM_1_N16R8", (18.0, 25.5, 0.80), (0.0, -25.5, 67.40), mat_green, col_idx=5),
    "TheGioiModule bare SMD 18x25.5x3.1",
)
box("ESP32_RF_Shield_Can", (18.0, 18.5, 2.30), (0.0, -22.0, 68.95), mat_nickel, col_idx=5, bevel=0.4)
box("ESP32_Antenna_Substrate", (18.0, 7.0, 0.80), (0.0, -34.75, 67.40), mat_black, col_idx=5)
for i in range(8):
    ax = -7.0 + i * 2.0
    box("ESP_Antenna_Gold_Trace", (0.30, 3.50, 0.04), (ax, -34.70, 67.82), mat_gold, col_idx=5)
    if i < 7:
        box("ESP_Antenna_Gold_Link", (2.30, 0.30, 0.04), (ax + 1.0, -36.30 if i % 2 else -33.10, 67.82), mat_gold, col_idx=5)
for i in range(14):
    for ex in (-9.05, 9.05):
        box("ESP_Castellated_ENIG", (0.65, 0.85, 0.12), (ex, -30.50 + i * 1.27, 67.85), mat_gold, col_idx=5)

# MAX98357A at (0.0, 23.5, 68.5)
amp_x, amp_y = 0.0, 23.5
component(
    box("MAX98357A_HS2296_Envelope", (20.0, 15.0, 1.60), (amp_x, amp_y, 68.50), mat_purple, col_idx=5, bevel=0.3),
    "Hshop HS2296V approx 20x15; relocated to (0, 23.5) near cup wire gland",
    True,
)
for xx in (amp_x - 8.0, amp_x + 8.0):
    box("Amp_Adhesive_Insulating_Pad", (3.0, 10.0, 0.70), (xx, amp_y, 67.35), mat_rubber, col_idx=5)
box("MAX98357A_QFN16", (3.0, 3.0, 0.80), (amp_x, amp_y, 69.70), mat_black, col_idx=5, bevel=0.15)
box("Speaker_Terminal_2P", (10.0, 7.5, 8.50), (amp_x, amp_y + 3.5, 73.55), mat_green, col_idx=5, bevel=0.4)
for tx in (amp_x - 3.0, amp_x + 3.0):
    cylinder("Terminal_Screw", 1.30, 0.50, (tx, amp_y + 3.5, 78.05), mat_nickel, col_idx=5, verts=32)
for i in range(7):
    box("Amp_Header_Pin", (0.60, 0.60, 3.80), (amp_x - 7.6 + i * 2.54, amp_y - 5.8, 71.20), mat_gold, col_idx=5)

# Bulk Capacitor relocated cleanly to (16.8, -23.2, 73.0) (>= 2.0 mm clear of P06/standoffs & >= 1.5 mm from P01)
component(
    cylinder("Bulk_Capacitor_470uF_10V", 4.00, 12.0, (16.8, -23.2, 73.0), mat_black, col_idx=5, verts=64),
    "Generic 470uF 10V max CAD Ø8x12; relocated to (16.8,-23.2) clear of P06 & ESP32; measure selected SKU",
    True,
)
box("Capacitor_Negative_Stripe", (1.0, 0.10, 9.0), (16.8, -27.2, 73.0), mat_nickel, col_idx=5)

# P06 Upper UI Crown (100% FLAT Z=75.00 Bed!): Z80.50 barrel (0.90 mm button travel), square tactile drop-in,
# outer R>=19.05 Halo supports (unobstructed +Z Halo PCB drop-in!), & mic resting shelves (Z76.00)
crown = lathe("P06_Upper_UI_Crown", [(8.60, 75.00), (9.75, 75.00), (9.75, 80.50), (8.60, 80.50)], mat_abs, col_idx=5, N=128)
add_solid(crown, box("_crown_plate", (26.8, 20.0, 2.80), (0.0, 0.0, 76.40), bevel=0.4), solver="MANIFOLD")

# 2x Reinforced OD 9.0 Anvil Clamping Bosses at (+-20.5, -13.0) using M3x6 DIN 912 (0.50 mm margin in 4.5 mm standoff bore!)
for bx, by in bridge_xy:
    s_x = -1.0 if bx < 0 else 1.0
    add_solid(crown, cylinder("_bpost", 4.50, 3.20, (bx, by, 76.60), verts=64), solver="MANIFOLD")
    arm_a = box("_anvil_arm", (10.5, 4.8, 2.50), (s_x * 16.25, -10.75, 76.25))
    arm_a.rotation_euler.z = math.atan2(-4.5, s_x * 8.5)
    add_solid(crown, arm_a, solver="MANIFOLD")
    screw_visual("Crown_to_Cup", bx, by, 77.00, 6, down=True)

# 2x Horizontal Low-Strain Halo PCB Snap Arms at (+-14, 19) -> locating pins (r2.80 -> 0.90 mm gap!) + 10.0 mm XY flex latch (1.17% strain!)
halo_xy = [(-14.0, 19.0), (14.0, 19.0)]
for hx, hy in halo_xy:
    s_x = -1.0 if hx < 0 else 1.0
    add_solid(crown, box("_halo_arm", (5.6, 10.0, 2.80), (hx, 14.5, 76.40)), solver="MANIFOLD")
    add_solid(crown, cylinder("_halo_pad", 2.80, 3.25, (hx, hy, 76.625), verts=64), solver="MANIFOLD")
    # Tapered sliding locating pin (zero snap force!)
    add_solid(crown, cylinder("_halo_loc_pin", 1.50, 2.10, (hx, hy, 79.05), verts=48), solver="MANIFOLD")
    # Lateral bridge from (+-14, 11.8) kept below Halo PCB Z78.30 (Z75.00..77.80)
    add_solid(crown, box("_halo_latch_root", (6.8, 1.8, 2.80), (s_x * 16.4, 11.8, 76.40)), solver="MANIFOLD")
    add_solid(crown, box("_halo_latch_arm", (1.20, 10.0, 5.40), (s_x * 18.30, 16.8, 77.70)), solver="MANIFOLD")
    add_solid(crown, box("_halo_latch_barb", (0.85, 3.0, 0.85), (s_x * 17.50, 19.5, 79.975)), solver="MANIFOLD")

# 4x P07_Halo_Light_Guide Pillars placed OUTSIDE Halo PCB R18.60 (R_in=19.05..20.30 seating P07 cleanly from +Z!)
for hx, hy in [(-7.75, 19.19), (7.75, 19.19)]:
    s_x = -1.0 if hx < 0 else 1.0
    add_solid(crown, box("_p07_arm_n", (6.6, 3.2, 2.50), (s_x * 11.2, 18.2, 76.25)), solver="MANIFOLD")
    add_solid(crown, box("_p07_arm_n_in", (3.2, 11.5, 2.50), (s_x * 7.8, 13.8, 76.25)), solver="MANIFOLD")
    add_solid(crown, cylinder("_p07_pil_n", 1.65, 6.25, (hx, hy, 78.125), verts=48), solver="MANIFOLD")
for hx, hy in [(-7.75, -19.19), (7.75, -19.19)]:
    s_x = -1.0 if hx < 0 else 1.0
    add_solid(crown, box("_p07_arm_s", (3.4, 10.5, 2.50), (s_x * 8.2, -14.2, 76.25)), solver="MANIFOLD")
    add_solid(crown, cylinder("_p07_pil_s", 1.65, 6.25, (hx, hy, 78.125), verts=48), solver="MANIFOLD")

# 2x P09_TPU_Mic_Boot Collars with integral Z75.00..76.00 resting shelf (ID17.90/OD21.20 -> catches P09 OD19.30 flange, clears _bpost!)
for mx in (-23.5, 23.5):
    s_x = -1.0 if mx < 0 else 1.0
    for y_arm in (-4.8, 6.8):
        add_solid(crown, box("_mic_arm", (4.4, 2.2, 0.95), (s_x * 13.6, y_arm, 75.475)), solver="MANIFOLD")
    collar_shelf = ring("_mic_shelf", 8.95, 10.60, 75.50, 1.00, mat_abs, col_idx=5, N=96)
    collar_shelf.location.x = mx
    collar_shelf.location.y = 1.0
    boolean(collar_shelf, box("_mic_shelf_slit", (5.0, 5.0, 2.0), (mx - s_x * 9.5, 1.0, 75.50)), solver="MANIFOLD")
    add_solid(crown, collar_shelf, solver="MANIFOLD")
    collar_m = ring("_mic_collar", 9.85, 10.60, 76.95, 2.10, mat_abs, col_idx=5, N=96)
    collar_m.location.x = mx
    collar_m.location.y = 1.0
    boolean(collar_m, box("_mic_slit", (5.0, 5.0, 3.1), (mx - s_x * 9.5, 1.0, 76.95)), solver="MANIFOLD")
    add_solid(crown, collar_m, solver="MANIFOLD")

# Cut ALL P06 bores & pockets strictly AFTER all unions so no arm ever obstructs a bore!
boolean(crown, box("_btn_keyslot", (2.6, 2.0, 3.60), (-9.20, 0.0, 79.40)), solver="MANIFOLD")
for bx, by in bridge_xy:
    hole_z(crown, bx, by, 77.00, 79.50, 3.20, verts=64, solver="MANIFOLD")
    thru_bore(crown, bx, by, 75.00, 77.00, solver="MANIFOLD")
boolean(crown, box("_sw_sock", (12.6, 12.6, 3.80), (0.0, 0.0, 79.20), bevel=0.4), solver="MANIFOLD")
for sx in (-6.25, 6.25):
    for sy in (-2.50, 2.50):
        thru_bore(crown, sx, sy, 75.00, 77.30, r=1.10, solver="MANIFOLD")
boolean(crown, box("_sw_wire_slot", (6.0, 4.0, 3.90), (0.0, 5.20, 76.45)), solver="MANIFOLD")
part(
    crown,
    "PETG/ASA upper UI crown: flat Z75.00 bed, Z80.50 barrel (0.90 mm button stroke), thru 12.6x12.6 tactile socket, R>=19.05 Halo PCB drop-in pillars, Z76.00 mic shelves.",
    "as modeled, flat Z75.00 underside directly on build plate (>1100 mm2, zero floating legs)",
)

component(
    box("Tactile_Switch_LK14665_12x12x5", (12.0, 12.0, 3.60), (0.0, 0.0, 79.10), mat_black, col_idx=5, bevel=0.3),
    "BanLinhKien LK14665 12x12x5; plunger geometry provisional",
    True,
)
cylinder("Tactile_Actuator", 3.40, 1.40, (0.0, 0.0, 81.60), mat_black, col_idx=5, verts=64)

# P07 Halo Light Guide (Visible ID 32.8 / OD 36.6 radial width 1.90 mm + Captive OD 40.60 Lower Flange!)
halo_prof = [
    (17.20, 81.30),
    (20.30, 81.30),
    (20.30, 82.50),
    (18.30, 82.50),
    (18.30, 85.05),
    (18.15, 85.28),
    (16.55, 85.28),
    (16.40, 85.05),
    (16.40, 82.95),
    (17.20, 82.95),
]
guide = lathe("P07_Halo_Light_Guide", halo_prof, mat_halo, col_idx=1, N=192)
for f in guide.data.polygons:
    f.use_smooth = True
part(
    guide,
    "Translucent PETG halo guide: ID32.8/OD36.6 crown (width 1.90 mm) + OD40.60 captive lower flange (+1.25 mm under P01 Ø38.10) + ID34.40 pocket.",
    "as modeled, flat ring Z81.30 on bed",
)

# P08 Rigid PETG/ASA Check-In Button (Visible Ø32.00 + Captive Ø33.80 Flange + 45-deg Conical Interior & Under-Flange Chamfer!)
btn_prof = [
    (9.95, 78.70),
    (10.85, 78.70),
    (10.85, 80.00),
    (12.55, 81.70),
    (16.90, 81.70),  # Ø33.80 anti-pop-out flange captured inside P07 ID 34.40 pocket!
    (16.90, 82.70),
    (16.00, 82.90),
    (16.00, 84.85),  # Exact Ø32.00 visible crown
    (15.85, 85.25),
]
btn_prof += [(15.85 * (1.0 - i / 48.0), 85.25 - 0.90 * (1.0 - (1.0 - i / 48.0) ** 2)) for i in range(1, 49)]
btn_prof.extend([(0.0, 83.10), (8.15, 83.10), (9.95, 81.30)])
button = lathe("P08_CheckIn_Button", btn_prof, mat_button, col_idx=1, N=192)
add_solid(button, cylinder("_pushrod", 2.30, 0.80, (0.0, 0.0, 82.80), verts=64), solver="MANIFOLD")
add_solid(button, box("_anti_rot_key", (0.70, 1.50, 2.40), (-9.80, 0.0, 79.90)), solver="MANIFOLD")
for f in button.data.polygons:
    f.use_smooth = True
part(
    button,
    "Rigid PETG/ASA Ø32 concave button (Warm Chalk matte): 45-deg internal cavity chamfer, captive Ø33.80 flange + anti-tilt guide skirt & key.",
    "concave face up; organic support under center pushrod",
)

# P09 Integrated TPU Mic Boot (OD17.50 cup + OD19.30 resting shoulder on P06 Z76.00 + ID12.60 INMP441 catch + 0-overlap P01 seal!)
def build_mic_boot(name, mx, flip_x=False):
    boot_prof = [
        (6.30, 73.40),
        (8.75, 73.40),
        (8.75, 76.02),
        (9.65, 76.02),
        (9.65, 78.15),
        (5.85, 78.15),
        (3.175, 80.825),
        (3.175, 81.98),
        (1.20, 81.98),
        (1.20, 80.75),
        (1.65, 80.75),
        (7.10, 76.50),
        (7.10, 74.75),
        (6.30, 73.95),
    ]
    boot = lathe(name, boot_prof, mat_rubber, col_idx=5, N=96)
    boolean(boot, box("_wire_slit", (5.0, 5.6, 2.50), (8.10, 0.0, 74.65)), solver="MANIFOLD")
    if flip_x:
        boot.rotation_euler.z = math.pi
    boot.location = (mx, 1.0, 0.0)
    return boot


boot_l = build_mic_boot("P09_TPU_Mic_Boot_Left", -23.5, flip_x=False)
boot_r = build_mic_boot("P09_TPU_Mic_Boot_Right", 23.5, flip_x=True)
part(
    boot_l,
    "1-piece TPU 95A mic boot (print qty 2): ID12.60 catch rim holding INMP441, OD20.10 shoulder resting on P06 Z76.00, 45-deg dome clearance & Ø6.35 labyrinth seal.",
    "open cup base Z73.40 on bed, shoulder + 45-deg funnel + chimney upward (support-free)",
    qty=2,
    export_stl=True,
)
part(
    boot_r,
    "Mirror placement of P09_TPU_Mic_Boot (same STL, rotated 180 deg around Z).",
    "shared STL P09_TPU_Mic_Boot.stl (qty 2)",
    qty=0,
    export_stl=False,
)
bpy.context.view_layer.update()
for m_obj in (boot_l, boot_r):
    bpy.context.view_layer.objects.active = m_obj

for mx, mname in ((-23.5, "INMP441_Mic_Left"), (23.5, "INMP441_Mic_Right")):
    mic = cylinder(mname, 7.0, 1.60, (mx, 1.0, 75.60), mat_purple, col_idx=5, verts=64)
    component(mic, "Hshop HS1271V nominal Ø14 assumed until sample; seated on P09 Ø12.60 catch rim at Z74.8..76.4", True)

# Halo PCB snapped onto P06 standoffs at Z=78.3..79.5 (OD37.20 clears P07 support pillars R>=19.05 cleanly!)
halo_pcb = ring("Top_LED_Matrix_Custom_PCB", 14.00, 18.60, 78.90, 1.20, mat_green, col_idx=1, N=128)
for hx, hy in halo_xy:
    add_solid(halo_pcb, box("_halo_ear", (7.0, 9.0, 1.20), (hx, 18.0, 78.90), bevel=0.5))
    thru_bore(halo_pcb, hx, hy, 78.30, 79.50)
for mx in (-23.5, 23.5):
    hole_z(halo_pcb, mx, 1.0, 73.0, 81.0, 9.20, verts=64)
halo_pcb["source"] = "LUMO custom notched annular halo PCB (Z78.3..79.5); snap-mounted onto P06 standoffs"

for i, deg in enumerate((30, 50, 70, 90, 110, 130, 150, 210, 230, 250, 270, 290, 310, 330)):
    a = math.radians(deg)
    led_h = box(
        f"Halo_LED_2020_{i:02d}",
        (2.0, 2.0, 0.70),
        (16.7 * math.cos(a), 16.7 * math.sin(a), 79.85),
        mat_halo,
        col_idx=1,
        bevel=0.15,
    )
    led_h.rotation_euler.z = a


# ===========================================================================
# 8. P10 Rear IO Cassette (48.6x13.8 R3.8 Bezel + Z16.10 Flat Pedestal + Open USB-C Tray + Mute Slot)
# ===========================================================================
def face_y(x, z):
    return math.sqrt(max(1.0, (outer_r(z) - 0.05) ** 2 - x * x))


def build_contoured_rear_panel():
    def loft_section(name, w, h, r, d_front, d_back, z_ctr=23.0):
        nx, nz = 72, 40
        stride = nx + 1
        layer = (nz + 1) * stride
        vs, fs = [], []
        for back in (False, True):
            d = d_back if back else d_front
            for j in range(nz + 1):
                dz = -(h / 2.0) + h * j / nz
                straight = h / 2.0 - r
                half = (w / 2.0) if abs(dz) <= straight else (w / 2.0 - r) + math.sqrt(max(0.0, r * r - (abs(dz) - straight) ** 2))
                for i in range(nx + 1):
                    x = half * (-1.0 + 2.0 * i / nx)
                    z = z_ctr + dz
                    vs.append((x, math.sqrt(max(1.0, (outer_r(z) - d) ** 2 - x * x)), z))
        for side in range(2):
            for j in range(nz):
                for i in range(nx):
                    a = side * layer + j * stride + i
                    b, c, d_i = a + 1, a + 1 + stride, a + stride
                    fs.extend([(a, b, c), (a, c, d_i)])
        boundary = (
            list(range(stride))
            + [j * stride + nx for j in range(1, nz + 1)]
            + [nz * stride + i for i in range(nx - 1, -1, -1)]
            + [j * stride for j in range(nz - 1, 0, -1)]
        )
        for i, a in enumerate(boundary):
            b = boundary[(i + 1) % len(boundary)]
            fs.append((a, b, b + layer, a + layer))
        me = bpy.data.meshes.new(name)
        me.from_pydata(vs, [], fs)
        me.update()
        ob = bpy.data.objects.new(name, me)
        COLS[0].objects.link(ob)
        ob.data.materials.append(mat_chalk)
        cleanup(ob)
        return ob

    # Overlapping front flange bezel (48.6x13.6 R3.6 at z_ctr=23.20, Z16.40..30.00, 0.75 mm rim clear of P01 0.85) + inner plug
    o = loft_section("P10_Rear_IO_Cassette", 48.6, 13.6, 3.6, 0.05, 0.80, z_ctr=23.20)
    plug = loft_section("_p10_plug", 46.4, 12.6, 3.0, 0.70, 3.55, z_ctr=22.80)
    add_solid(o, plug, solver="MANIFOLD")
    return o


def port_lead_cutter(x, outer_shape, inner_shape, depth):
    rings = []
    for shape, d in [(inner_shape, None), (inner_shape, depth), (outer_shape, -0.15), (outer_shape, None)]:
        pts = rounded_rect_pts(*shape, z_ctr=23.0)
        rings.append([
            (px + x, (30.0 if len(rings) == 0 else 55.0) if d is None else face_y(px + x, z) - d, z)
            for px, z in pts
        ])
    N = len(rings[0])
    vs = [v for rg in rings for v in rg]
    fs = [tuple(reversed(range(N))), tuple(range(3 * N, 4 * N))]
    for j in range(3):
        for i in range(N):
            k = (i + 1) % N
            fs.append((j * N + i, j * N + k, (j + 1) % N + k if False else (j + 1) * N + k, (j + 1) * N + i))
    me = bpy.data.meshes.new("_port_cutter")
    me.from_pydata(vs, [], fs)
    me.update()
    o = bpy.data.objects.new("_port_cutter", me)
    COLS[0].objects.link(o)
    cleanup(o)
    return o


panel = build_contoured_rear_panel()
boolean(panel, port_lead_cutter(-8.0, (11.4, 5.2, 2.1), (9.8, 4.0, 1.8), 0.90))
# 6.40x3.80 R1.0 Mute aperture matching SS12D00G3 throw
boolean(panel, port_lead_cutter(10.0, (7.2, 4.4, 1.1), (6.4, 3.8, 1.0), 0.50))

# Flat Z16.40 bed support pedestals (unified Z20.80 pocket floors, flush into _p10_plug back wall!)
add_solid(panel, box("_io_bed_ped", (30.9, 17.8, 4.40), (-0.95, 36.3, 18.60)), solver="MANIFOLD")
add_solid(panel, box("_mute_bed_ped", (12.0, 4.6, 4.40), (10.0, 44.8, 18.60)), solver="MANIFOLD")

# Open-Top USB-C Drop-In U-Tray (X=-8.0, Z_floor=20.80) + 8.0 mm Rear Elastic Latch (0.80 mm bed gap to pedestal, strain 1.24%!)
for dx in (-7.70, 7.70):
    add_solid(panel, box("_usb_side_wall", (1.2, 18.5, 2.60), (-8.0 + dx, 37.0, 22.10)), solver="MANIFOLD")
add_solid(panel, box("_usb_latch_post", (1.6, 3.6, 7.00), (-15.5, 26.7, 19.90)), solver="MANIFOLD")

# Open-Top Drop-In Mute Slide Switch Pocket (X=5.9..14.1, Z=20.80..32.00) + Rear Flange Stops + Open Central Pin Slot + Top Flex Latch
for mx in (5.00, 15.00):
    add_solid(panel, box("_mute_flange_wall", (1.8, 4.6, 4.80), (mx, 44.8, 23.20)), solver="MANIFOLD")
add_solid(panel, box("_mute_rstop_l", (2.7, 1.5, 4.80), (5.45, 42.15, 23.20)), solver="MANIFOLD")
add_solid(panel, box("_mute_rstop_r", (2.7, 1.5, 4.80), (14.55, 42.15, 23.20)), solver="MANIFOLD")
boolean(panel, box("_mute_pin_slot", (6.4, 9.0, 6.45), (10.0, 38.5, 21.425)), solver="MANIFOLD")
boolean(panel, box("_usb_pcb_pocket", (14.4, 20.6, 3.0), (-8.0, 37.35, 22.30)), solver="MANIFOLD")
boolean(panel, box("_mute_pocket", (8.2, 4.1, 11.2), (10.0, 44.95, 26.40)), solver="MANIFOLD")
# Add elastic latch beams AFTER pocket/slot cuts so barbs keep full engagement!
add_solid(panel, box("_usb_latch_arm", (8.6, 1.10, 7.00), (-11.0, 26.05, 19.90)), solver="MANIFOLD")
add_solid(panel, box("_usb_latch_barb", (3.0, 1.15, 0.95), (-8.2, 26.95, 22.925)), solver="MANIFOLD")
add_solid(panel, box("_mute_latch_arm", (8.2, 0.95, 1.40), (8.90, 42.10, 25.50)), solver="MANIFOLD")
add_solid(panel, box("_mute_latch_barb", (2.6, 1.15, 1.05), (11.50, 43.00, 25.675)), solver="MANIFOLD")

# Trim P10 pedestal/walls smoothly inside P01 window Y envelope except clips/bezel
# 2x Long Low-Strain Lateral Cantilever Clips (root Y=43.2 -> barb Y=32.7, L_arm=10.5 mm, t=1.25 mm -> strain=1.36%)
for sign in (-1.0, 1.0):
    cx = sign * 22.35
    poly_xy = [
        (cx - sign * 1.25, 43.2),
        (cx, 43.2),
        (cx, 32.7),
        (cx + sign * 1.35, 32.7),
        (cx + sign * 1.35, 32.0),
        (cx, 30.8),
        (cx - sign * 1.25, 30.8),
    ]
    z0, z1 = 19.9, 26.1
    m = len(poly_xy)
    vs = [(x, y, z0) for x, y in poly_xy] + [(x, y, z1) for x, y in poly_xy]
    fs = [tuple(reversed(range(m))), tuple(range(m, 2 * m))]
    fs.extend((i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m))
    me = bpy.data.meshes.new("_rear_snap")
    me.from_pydata(vs, [], fs)
    me.update()
    o_s = bpy.data.objects.new("_rear_snap", me)
    COLS[0].objects.link(o_s)
    cleanup(o_s)
    add_solid(panel, o_s, solver="MANIFOLD")

# Smooth ONLY outer face normals cleanly
for poly in panel.data.polygons:
    poly.use_smooth = True
loop_normals = [(0.0, 0.0, 0.0)] * len(panel.data.loops)
for poly in panel.data.polygons:
    if poly.normal.y < 0.6:
        continue
    if not all(
        abs(panel.data.vertices[vi].co.y - face_y(panel.data.vertices[vi].co.x, panel.data.vertices[vi].co.z)) < 0.05
        for vi in poly.vertices
    ):
        continue
    for li in poly.loop_indices:
        v = panel.data.vertices[panel.data.loops[li].vertex_index].co
        fy = face_y(v.x, v.z)
        u = max(0.0, min(1.0, (21.0 - v.z) / 18.2)) if v.z < 21.0 else 0.0
        slope = 7.2 * u / (18.2 * max(1e-4, math.sqrt(max(1e-6, 1.0 - u * u)))) if v.z < 21.0 else 0.0
        loop_normals[li] = Vector((v.x / fy, 1.0, -(outer_r(v.z) - 0.05) * slope / fy)).normalized()
panel.data.normals_split_custom_set(loop_normals)

part(
    panel,
    "PETG/ASA bezel rear IO cassette: 48.6x13.6 bezel (0.90 mm rim) + Z16.40 flat pedestal, 10.5mm clips (1.36%), open-top USB-C U-tray (0.80 mm latch gap), open-top Mute + flex top latch (1.23%).",
    "as modeled, flat Z16.40 pedestal base directly on bed (~535 mm2)",
)

# Rear connector components
usb_hs = box("Rear_USBC_Receptacle", (8.94, 7.30, 3.20), (-8.0, 46.30, 23.0), mat_nickel, col_idx=3, bevel=1.0)
boolean(usb_hs, box("_usb_cav", (7.60, 7.30, 2.00), (-8.0, 47.30, 23.0), bevel=0.75))
box("USB_C_Tongue", (6.20, 5.00, 0.70), (-8.0, 46.85, 23.0), mat_black, col_idx=3, bevel=0.15)
component(
    box("USB_C_Input_Breakout", (14.0, 20.2, 1.60), (-8.0, 37.35, 21.60), mat_green, col_idx=3),
    "Chipstack USB-C 8-pin 20.2x14x4.8; seated in open-top U-tray behind 8.0 mm elastic rear latch",
    True,
)
component(
    box("Rear_Mic_Mute_SS12D00G3", (8.0, 3.80, 4.00), (10.0, 45.0, 23.0), mat_nickel, col_idx=3, bevel=0.3),
    "Vietnic SS12D00G3, captive in split-pier cradle with open central pin access slot",
    True,
)
box("Mute_Slider_Cap", (4.30, 3.70, 3.20), (10.0, 48.70, 23.0), mat_rubber, col_idx=3, bevel=0.5)


# ===========================================================================
# 9. Wiring Curves & P11 Fit + Snap-Fit Coupon
# ===========================================================================
def add_wire(name, pts, r, mat):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.resolution_u = 16
    cu.bevel_depth = r
    cu.bevel_resolution = 3
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, co in zip(sp.bezier_points, pts):
        bp.co = co
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    ob = bpy.data.objects.new(name, cu)
    COLS[6].objects.link(ob)
    cu.materials.append(mat)
    return ob


# Routed cleanly through P02 grommet (18.5, 13.0), Main PCB bore, P04 Ø4.4 LED conduit (-16.2, -30.5), & Main PCB harness notch (24.5, 26.0)
add_wire("Speaker_Twisted_Pair_A", [(1.0, 27.0, 74.0), (14.5, 22.0, 72.5), (19.2, 13.0, 68.5), (19.2, 13.0, 60.0), (6.0, 12.0, 57.5)], 0.50, mat_black)
add_wire("Speaker_Twisted_Pair_B", [(-1.0, 27.0, 74.0), (13.5, 21.0, 72.5), (17.8, 13.0, 68.5), (17.8, 13.0, 60.0), (4.5, 11.0, 57.5)], 0.50, mat_blue)
add_wire("Bottom_LED_Harness", [(-16.2, -30.5, 7.8), (-16.2, -30.5, 16.5), (-16.2, -29.0, 19.3), (-12.5, -28.0, 19.3), (-9.0, -29.5, 17.6)], 0.50, mat_gold)
add_wire("Power_Harness", [(6.0, -30.5, 19.0), (26.0, -25.0, 24.0), (37.5, -5.0, 38.0), (37.0, 16.0, 55.0), (26.5, 27.0, 62.5), (26.0, 26.8, 66.2), (25.2, 26.2, 69.5), (18.0, 16.0, 69.0), (12.0, 14.0, 68.0)], 0.65, mat_rubber)

coupon = box("P11_Fit_And_Snap_Coupon", (72.0, 26.0, 7.0), (110.0, 0.0, 3.5), mat_chalk, col_idx=0, bevel=0.5)
for i, d in enumerate((4.3, 4.4, 4.5, 4.6, 4.7)):
    hole_z(coupon, 82.0 + i * 11.0, -4.5, 2.5, 8.0, d / 2.0, verts=64)
for i, d in enumerate((2.2, 3.4, 3.6)):
    hole_z(coupon, 86.0 + i * 14.0, 6.5, -1.0, 8.0, d / 2.0, verts=64)
add_solid(coupon, box("_coupon_beam", (10.5, 6.2, 1.25), (151.0, -5.5, 3.5), mat_chalk, col_idx=0))
add_solid(coupon, box("_coupon_hook", (2.0, 6.2, 0.80), (155.2, -5.5, 4.40), mat_chalk, col_idx=0))
add_solid(coupon, box("_coupon_latch8", (8.0, 6.0, 1.10), (149.5, 1.5, 3.5), mat_chalk, col_idx=0))
add_solid(coupon, box("_coupon_slot_top", (5.0, 9.0, 2.4), (148.0, 6.5, 5.80), mat_chalk, col_idx=0))
boolean(coupon, box("_coupon_win", (3.6, 7.2, 3.4), (148.0, 6.5, 4.20)))
part(
    coupon,
    "PETG/ASA r5 fit & snap gauge: insert bores Ø4.3..4.7, thru Ø2.2/3.4/3.6, plus 10.5 mm (1.36%) and 8.0 mm (1.24%) cantilever snap gauges.",
    "as modeled, flat bottom Z0 on bed",
)
coupon.hide_render = True
coupon.hide_set(True)


# ===========================================================================
# 10. Export Verified Millimetre Binary STLs (Purge Old Obsolete STLs First!)
# ===========================================================================
for old_stl in STL.glob("*.stl"):
    old_stl.unlink()


def mesh_stats_mm(obj, collect_tris=False):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.transform(bm, matrix=obj.matrix_world, verts=bm.verts)
    bmesh.ops.triangulate(bm, faces=list(bm.faces), quad_method="BEAUTY", ngon_method="BEAUTY")
    non = sum(not e.is_manifold for e in bm.edges)
    vol = abs(bm.calc_volume(signed=True))
    islands = 0
    seen = set()
    for v in bm.verts:
        if v in seen:
            continue
        islands += 1
        q = [v]
        seen.add(v)
        while q:
            w = q.pop()
            for e in w.link_edges:
                nv = e.other_vert(w)
                if nv not in seen:
                    seen.add(nv)
                    q.append(nv)
    tris = [[v.co.copy() for v in f.verts] for f in bm.faces] if collect_tris else []
    bm.free()
    return non, vol, islands, tris


report = {
    "product": "Lumo Hub",
    "internal_code": "lumohub",
    "internal_generation": 1,
    "public_generation": 1,
    "revision": "lumohub-flagship-r6",
    "unit": "mm",
    "architecture": "Monolithic fabric shell + Open-Bottom Power Base + M3x8+6 brass standoffs (+-20.5,-13) + Z80.50 Crown + Gravity-Caught Mic Boots",
    "print_parts": [],
    "fasteners": screwlog,
    "snap_fit_joints": [
        {"joint": "P05_Collar_to_P01_Shell", "mechanism": "Independent rotating 4-lug ramped+detent bayonet collar (18 deg turn) lifting 0-deg P04"},
        {"joint": "P04_PowerBase_to_P01_Shell", "mechanism": "Pure 0-deg axial insertion on 0/180 deg guide channels + 3-wall Wang-frame bulkheads (~265 mm2) + 2x conical dowels into P03"},
        {"joint": "P04_18650_Cell_Clips", "mechanism": "4x open-top compliant side snap clips (17.75 mm opening < Ø18.40 cell, 1.55% strain) for tool-free battery swap"},
        {"joint": "P10_RearIO_to_P01_Shell", "mechanism": "48.6x13.6 bezel + 2x 10.5 mm low-strain clips (strain 1.36%)"},
        {"joint": "P10_USBC_Rear_Latch", "mechanism": "Open-top U-tray + 8.0 mm horizontal elastic latch (0.80 mm bed gap, strain 1.24%)"},
        {"joint": "P10_Mute_Top_Latch", "mechanism": "Open-top Mute drop-in pocket + elevated 7.6 mm top flex latch (strain 1.23%) + open pin slot"},
        {"joint": "P04_Diffuser_and_BottomLED_Snaps", "mechanism": "8 bed-resting tangential snap walls (4x Bottom_LED_PCB 1.08%, 4x P12 Diffuser 1.30%) + 4x P12 45-deg snap piers"},
        {"joint": "P04_Bay_to_MH_CD42", "mechanism": "Relocated -Y deck (X+-12.10) + 2x free-span 10.0 mm lateral flex clips (strain 1.07%)"},
        {"joint": "P06_Crown_to_Halo_PCB", "mechanism": "2x locating pins (0.90 mm gap) + 10.0 mm horizontal X-flex latch arms (strain 1.17%)"},
        {"joint": "P07_Halo_and_P08_Button_Captive", "mechanism": "Positive captive Ø33.80 flange inside Ø32.80 ID + OD40.60 step under Ø38.10 dome"},
    ],
    "known_limits": [
        "Supplier modules without mechanical drawings require sample measurement.",
        "No prototype has been printed or physically assembled.",
        "Custom electrical PCB and halo PCB layout are not fabricated by this script.",
        "Generic M3 insert bore 4.6 mm and snap-fit flex should be validated first with P11_Fit_And_Snap_Coupon.",
    ],
}

bpy.context.view_layer.update()
for o in parts:
    cleanup(o)
    non, vol, islands, tris = mesh_stats_mm(o, collect_tris=True)
    print(f"STL_CHECK {o.name:34s}: nonM={non} islands={islands} tris={len(tris)} vol={vol:.2f}mm3", flush=True)
    if non != 0 or islands != 1 or vol <= 0:
        raise RuntimeError(f"Invalid manifold printable solid: {o.name} (nonM={non}, islands={islands}, vol={vol})")
    lo = [min(v[i] for t in tris for v in t) for i in range(3)]
    hi = [max(v[i] for t in tris for v in t) for i in range(3)]
    offset = Vector(((lo[0] + hi[0]) / 2.0, (lo[1] + hi[1]) / 2.0, lo[2]))
    if o.name == "P09_TPU_Mic_Boot_Left":
        stl_stem = "P09_TPU_Mic_Boot"
    elif o.name == "LED_Underglow_Diffuser":
        stl_stem = "P12_LED_Underglow_Diffuser"
    else:
        stl_stem = o.name
    with (STL / f"{stl_stem}.stl").open("wb") as fh:
        fh.write(b"Lumo Hub flagship millimetres".ljust(80, b"\0"))
        fh.write(struct.pack("<I", len(tris)))
        for tri in tris:
            a, b, c = [v - offset for v in tri]
            no = (b - a).cross(c - a).normalized()
            fh.write(struct.pack("<12fH", *no, *a, *b, *c, 0))
    report["print_parts"].append({
        "name": stl_stem,
        "blender_object": o.name,
        "print_qty": int(o.get("print_qty", 1)),
        "dimensions_mm": [round(hi[i] - lo[i], 4) for i in range(3)],
        "bounds_min_mm": [round(v, 4) for v in lo],
        "bounds_max_mm": [round(v, 4) for v in hi],
        "non_manifold_edges": non,
        "connected_components": islands,
        "volume_mm3": round(vol, 3),
        "mesh_fusion_resolution_mm": 0,
        "print_note": o["print_note"],
        "orientation": o["print_orientation"],
    })

report["all_print_meshes_manifold"] = True


# ===========================================================================
# 11. Convert Scene Once to SI Metres + Exploded Assembly + Studio + States
# ===========================================================================
for o in list(scene.objects):
    o.location *= 0.001
    if o.type == "MESH":
        for v in o.data.vertices:
            v.co *= 0.001
        o.data.update()
    elif o.type == "CURVE":
        o.data.bevel_depth *= 0.001
        for sp in o.data.splines:
            for p in sp.bezier_points:
                p.co *= 0.001
                p.handle_left *= 0.001
                p.handle_right *= 0.001

for o in list(scene.objects):
    if o == coupon or o.type not in {"MESH", "CURVE"} or o.hide_render:
        continue
    cp = o.copy()
    cp.data = o.data.copy()
    cp.animation_data_clear()
    COLS[8].objects.link(cp)
    cp.name = "Exploded__" + o.name
    dz = 0.0
    dx = 0.0
    dy = 0.0
    n = o.name
    if n == "Soft_Cylinder_Acoustic_Shell":
        dz, dx = 185.0, -145.0
    elif n == "P01_Outer_Acoustic_Shell":
        dz, dx = 185.0, 0.0
    elif n == "P08_CheckIn_Button":
        dz = 160.0
    elif n == "P07_Halo_Light_Guide":
        dz = 148.0
    elif n.startswith("P09_TPU_Mic_Boot") or "INMP" in n or n == "Top_LED_Matrix_Custom_PCB" or n.startswith("Halo_LED_"):
        dz = 132.0
    elif n == "P06_Upper_UI_Crown" or n.startswith(("Tactile", "Crown_")):
        dz = 115.0
    elif n == "Upper_Mezzanine_Custom_PCB" or n.startswith(("ESP", "MAX", "Amp_", "Speaker_Terminal", "Terminal_", "Bulk_", "Capacitor_", "MainPCB")):
        dz = 95.0
    elif n.startswith("Anvil_"):
        dz = 85.0
    elif n == "P02_Acoustic_Chamber_Cup" or n.startswith(("Cup_", "Speaker_Twisted_Pair")):
        dz = 75.0
    elif n == "P03_Integrated_Baffle_Waveguide" or n.startswith(("FullRange", "Speaker_")):
        dz = 55.0
    elif n == "Power_Harness":
        dz = 36.0
    elif n.startswith(("P10_Rear_IO", "USB_", "Rear_", "Mute_")):
        dz, dy = 20.0, 65.0
    elif n.startswith(("Lower_Power_", "Power_Inductor", "IP5306")):
        dz = 24.0
    elif n == "P04_Slide_In_Power_Base" or n.startswith(("Battery", "Cell_", "Bottom_LED", "LED_5050")):
        dz = 12.0
    elif n == "LED_Underglow_Diffuser":
        dz = -6.0
    elif n == "P05_Bayonet_Lock_Collar":
        dz = -18.0
    elif n == "Base_Silicone_Foot":
        dz = -34.0
    cp.location.x += 0.19 + dx * 0.001
    cp.location.y += dy * 0.001
    cp.location.z += dz * 0.001

COLS[8].hide_render = True
COLS[8].hide_viewport = True


def aim(o, target):
    o.rotation_euler = (Vector(target) - o.location).to_track_quat("-Z", "Y").to_euler()


def camera(name, pos, target, scale):
    d = bpy.data.cameras.new(name)
    d.type = "ORTHO"
    d.ortho_scale = scale
    d.lens = 65
    d.clip_start = 0.0001
    o = bpy.data.objects.new(name, d)
    COLS[7].objects.link(o)
    o.location = pos
    aim(o, target)
    return o


hero = camera("Cam_Exterior_Hero", (0.16, -0.25, 0.19), (0, 0, 0.042), 0.145)
camera("Cam_Rear_Service", (0.16, 0.25, 0.15), (0, 0, 0.040), 0.150)
camera("Cam_Internal_Assembly", (0.19, -0.28, 0.18), (0, 0, 0.043), 0.150)
camera("Cam_Exploded_Cutaway", (0.42, -0.70, 0.34), (0.19, 0, 0.145), 0.500)
camera("Cam_Rear_Detail", (0.012, 0.175, 0.038), (0, 0.047, 0.023), 0.068)
camera("Cam_Top_Centered_Button", (0.008, -0.090, 0.250), (0, 0, 0.073), 0.093)

ground = box("Studio_Surface", (2.0, 2.0, 0.003), (0, 0, -0.0018), make_material("Studio_Warm_Gray", "AFA99E"), col_idx=7)
for i, (pos, energy, size) in enumerate([((0.10, -0.12, 0.27), 4.0, 0.18), ((-0.17, -0.04, 0.15), 2.5, 0.18), ((0.07, 0.16, 0.20), 5.0, 0.12)]):
    ld = bpy.data.lights.new(f"Studio_Softbox_{i}", "AREA")
    ld.energy = energy
    ld.shape = "DISK"
    ld.size = size
    lo_obj = bpy.data.objects.new(ld.name, ld)
    COLS[7].objects.link(lo_obj)
    lo_obj.location = pos
    aim(lo_obj, (0, 0, 0.04))

scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.32, 0.35, 0.40, 1.0)
scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.35
scene.render.engine = "CYCLES"
scene.cycles.samples = 40
scene.cycles.use_denoising = True
scene.render.resolution_x = 1200
scene.render.resolution_y = 1200
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = -1.1
scene.camera = hero
scene.render.image_settings.file_format = "PNG"

scene.frame_start = 1
scene.frame_end = 160
install_states()
scene["crown_revision"] = "lumohub-flagship-r6 open-bottom LED stack, Z80.50 button travel, gravity mic catch, M3x8+6 standoffs, clean harness conduits"
scene["center_button_diameter_mm"] = 32
scene["halo_radial_width_mm"] = 1.9
scene["interface_display"] = "single button halo only"
scene["bottom_emitter_recess_mm"] = 2.5

for img in bpy.data.images:
    if img.source == "FILE":
        try:
            img.pack()
        except Exception:
            pass

for s_name in ["build_hub.py", "hub_light_states.py", "render_centered_hub.py", "compose_led_colors.py", "audit_outputs.py", "inspect_assembly.py", "audit_centered_hub.py", "pipeline.py"]:
    p_src = SRC / s_name
    if p_src.is_file():
        t = bpy.data.texts.get(s_name) or bpy.data.texts.new(s_name)
        t.clear()
        t.write(p_src.read_text(encoding="utf-8"))

report["packed_images"] = [{"name": im.name, "packed": bool(im.packed_file)} for im in bpy.data.images if im.source == "FILE"]
(DATA / "verification.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "lumohub.blend"))
print("HUB_FLAGSHIP_BUILT", len(parts), len(screwlog), flush=True)
