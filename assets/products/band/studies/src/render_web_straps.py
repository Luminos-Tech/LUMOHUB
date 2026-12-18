"""Render all 12 web strap variants (1:1) and 3:2 jewelry lineup WITH real Lumo Band v2 ivory lily core seated inside clear wrap cases."""
import math
import shutil
import sys
from pathlib import Path
import bpy
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
STUDIES = HERE.parent
BAND_V2 = STUDIES.parent
REPO = BAND_V2.parents[3]

OUT_STRAPS = BAND_V2 / "renders" / "web-straps"
OUT_STRAPS.mkdir(parents=True, exist_ok=True)
OUT_WEB = BAND_V2 / "renders" / "web"
OUT_WEB.mkdir(parents=True, exist_ok=True)
INCOMING_STRAPS = REPO / "assets" / "incoming" / "products" / "straps"
INCOMING_STRAPS.mkdir(parents=True, exist_ok=True)
INCOMING_PRODUCTS = REPO / "assets" / "incoming" / "products"
INCOMING_PRODUCTS.mkdir(parents=True, exist_ok=True)

preview = "--preview" in sys.argv
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
only = next((a.split("=", 1)[1].split(",") for a in args if a.startswith("--only=")), None)
skip_straps = "--lineup-only" in sys.argv
skip_lineup = "--straps-only" in sys.argv

# Exact 12 web strap SKUs from web/lib/products.ts across 4 jewelry material groups
STRAP_SPECS = [
    # Silicone êm nhẹ (W01)
    ("band-strap-jade-leaf", "W01_silicone-khoa-chot-op-trong", "silicone", "#2f7462"),
    ("band-strap-terracotta-check", "W01_silicone-khoa-chot-op-trong", "silicone", "#c8633e"),
    ("band-strap-indigo-diamond", "W01_silicone-khoa-chot-op-trong", "silicone", "#1d4779"),
    ("band-strap-sage-botanical", "W01_silicone-khoa-chot-op-trong", "silicone", "#82906b"),
    # Vải dệt cao cấp (W02)
    ("band-strap-sand-weave", "W02_vai-det-khoa-dan-op-trong", "textile", "#d4bea0"),
    ("band-strap-rose-clay", "W02_vai-det-khoa-dan-op-trong", "textile", "#c98279"),
    ("band-strap-sky-garden", "W02_vai-det-khoa-dan-op-trong", "textile", "#6da9b4"),
    ("band-strap-lavender-mist", "W02_vai-det-khoa-dan-op-trong", "textile", "#948aa7"),
    # Chuỗi hạt trang sức (W03)
    ("band-strap-ocean-tide", "W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong", "beads", "#3e9aaa"),
    ("band-strap-forest-weave", "W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong", "beads", "#426b55"),
    ("band-strap-berry-blossom", "W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong", "beads", "#8b5368"),
    # Kim loại thanh lịch (W05 Milanese mesh)
    ("band-strap-champagne-vine", "W05_luoi-thep-khoa-nam-cham-op-trong", "metal", "#b89b70"),
]


def hex_to_srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def srgb_to_lin(rgb):
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb)


def scale_rgb(rgb, factor):
    return tuple(max(0.0, min(1.0, c * factor)) for c in rgb)


def blend_rgb(rgb, target, t):
    return tuple(rgb[i] * (1.0 - t) + target[i] * t for i in range(3))


def set_bsdf_color(mat, rgb_srgb, rough=None, metal=None, coat=None, subsurf=None):
    if not mat or not mat.node_tree:
        return
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if not bsdf:
        return
    lin = srgb_to_lin(rgb_srgb)
    bsdf.inputs["Base Color"].default_value = (*lin, 1.0)
    mat.diffuse_color = (*lin, 1.0)
    if rough is not None:
        bsdf.inputs["Roughness"].default_value = rough
    if metal is not None:
        bsdf.inputs["Metallic"].default_value = metal
    if coat is not None and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if subsurf is not None and "Subsurface Weight" in bsdf.inputs:
        bsdf.inputs["Subsurface Weight"].default_value = subsurf


def apply_group_materials(group, hex_str, mat_lookup):
    base = hex_to_srgb(hex_str)
    if group == "silicone":
        set_bsdf_color(mat_lookup["silicone"], base, rough=0.58, metal=0.0)
        set_bsdf_color(mat_lookup["lining"], scale_rgb(base, 0.85), rough=0.64, metal=0.0)
        set_bsdf_color(mat_lookup["pin"], blend_rgb(base, (0.94, 0.92, 0.88), 0.16), rough=0.38, metal=0.0)
    elif group == "textile":
        set_bsdf_color(mat_lookup["fabric"], base, rough=0.86, metal=0.0)
        set_bsdf_color(mat_lookup["hook"], scale_rgb(base, 0.86), rough=0.94, metal=0.0)
        set_bsdf_color(mat_lookup["thread"], blend_rgb(base, (0.96, 0.94, 0.90), 0.25), rough=0.72, metal=0.0)
        set_bsdf_color(mat_lookup["steel"], (0.78, 0.80, 0.82), rough=0.24, metal=0.95)
    elif group == "beads":
        set_bsdf_color(mat_lookup["pearl"], base, rough=0.18, metal=0.06, coat=0.45, subsurf=0.09)
        if hex_str.lower() == "#8b5368":
            # Warm rose-champagne metal accents complement berry blossom beads
            set_bsdf_color(mat_lookup["steel"], (0.82, 0.72, 0.62), rough=0.24, metal=0.95)
        else:
            set_bsdf_color(mat_lookup["steel"], (0.80, 0.82, 0.85), rough=0.22, metal=0.95)
    elif group == "metal":
        set_bsdf_color(mat_lookup["mesh"], base, rough=0.34, metal=0.94)
        set_bsdf_color(mat_lookup["steel"], blend_rgb(base, (0.92, 0.85, 0.72), 0.22), rough=0.22, metal=0.96)


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


bpy.ops.wm.open_mainfile(filepath=str(STUDIES / "models" / "lumoband-v2-mat-hoa-phu-kien.blend"))
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 14 if preview else 32
s.cycles.use_denoising = True
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.045
s.render.resolution_percentage = 50 if preview else 100
s.render.image_settings.file_format = "PNG"
s.render.image_settings.color_mode = "RGB"

# Append canonical 01_Mat_Band ivory lily core (43 objects) from lumoband-v2.blend
canonical_blend = str(BAND_V2 / "models" / "lumoband-v2.blend")
with bpy.data.libraries.load(canonical_blend, link=False) as (data_from, data_to):
    data_to.collections = ["01_Mat_Band"]

core_src_col = data_to.collections[0]
s.collection.children.link(core_src_col)
core_src_col.hide_render = True
core_src_col.hide_viewport = True

# Enforce design rule #2: non-luminous lily ink (emission = 0)
ink_mat = bpy.data.materials.get("Muted taupe lily print")
if ink_mat and ink_mat.node_tree:
    bsdf = ink_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf and "Emission Strength" in bsdf.inputs:
        bsdf.inputs["Emission Strength"].default_value = 0.0

# Enlarge beaded bracelet pearls slightly (+23%) around each bead's local center for fuller jewelry proportion
w03_col = bpy.data.collections.get("W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong")
if w03_col:
    BEAD_SCALE = 1.23
    for o in w03_col.objects:
        if o.type == "MESH" and any(slot.material and slot.material.name == "pearl" for slot in o.material_slots):
            o.scale = (BEAD_SCALE, BEAD_SCALE, BEAD_SCALE)

# Create a seated core collection aligned to wrist clear wrap case at Z = +0.0397 m
# Rotate 180 deg around Z so the lily motif flows RIGHT-to-LEFT (stem & tiny Ø1.3mm status dot on RIGHT, blossom blooming LEFT)
wrist_core_col = bpy.data.collections.new("Seated_Core_Wrist")
s.collection.children.link(wrist_core_col)
xf_wrist_core = Matrix.Translation(Vector((0.0, 0.0, 0.0397))) @ Matrix.Rotation(math.pi, 4, "Z")
for o in core_src_col.objects:
    cp = o.copy()
    cp.data = o.data
    cp.name = "SeatedWrist__" + o.name
    wrist_core_col.objects.link(cp)
    cp.matrix_world = xf_wrist_core @ o.matrix_world

# Dedicated 1:1 studio camera for strap thumbnails showing both ivory lily face & jewelry strap cleanly
cam_data = bpy.data.cameras.new("Cam_Web_Strap_Square")
cam_data.type = "ORTHO"
cam_data.ortho_scale = 0.104
cam_data.clip_start = 0.0001
cam_data.clip_end = 5.0
cam_strap = bpy.data.objects.new("Cam_Web_Strap_Square", cam_data)
bpy.data.collections["99_Studio"].objects.link(cam_strap)
cam_strap.location = Vector((0.068, -0.118, 0.132))
aim(cam_strap, (0.0, 0.0, 0.027))

# Ensure Studio_Surface is large enough for wide lineup and has warm soft gallery contrast for ivory faces
surf_obj = bpy.data.objects.get("Studio_Surface")
if surf_obj:
    surf_obj.scale = (3.0, 3.0, 1.0)
    if surf_obj.active_material:
        set_bsdf_color(surf_obj.active_material, hex_to_srgb("#DFDCD5"), rough=0.88, metal=0.0)

mat_lookup = {m.name: m for m in bpy.data.materials}

# 1. Render all 12 strap variants (1:1, 800x800) with real core installed
if not skip_straps:
    s.camera = cam_strap
    s.render.resolution_x = 800
    s.render.resolution_y = 800
    for slot_id, col_name, group, hex_str in STRAP_SPECS:
        if only and slot_id not in only:
            continue
        for c in bpy.data.collections:
            vis = c.name in ("99_Studio", col_name, "Seated_Core_Wrist")
            c.hide_render = not vis
            c.hide_viewport = not vis
        apply_group_materials(group, hex_str, mat_lookup)
        bpy.context.view_layer.update()
        out_path = OUT_STRAPS / f"{slot_id}.png"
        s.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)
        shutil.copy2(out_path, INCOMING_STRAPS / f"{slot_id}.png")
        print(f"RENDERED_STRAP {slot_id} ({group} {hex_str}) -> {out_path}", flush=True)

# 2. Render band-colors-lineup (3:2, 1800x1200) — 4 jewelry wrist straps + 1 necklace pendant, ALL with real ivory lily core!
if not skip_lineup and (only is None or "band-colors-lineup" in only):
    # Ensure all source collections are visible and evaluated BEFORE cloning so o.matrix_world is exact
    needed_src = {
        "01_Mat_Band",
        "W01_silicone-khoa-chot-op-trong",
        "W02_vai-det-khoa-dan-op-trong",
        "W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong",
        "W05_luoi-thep-khoa-nam-cham-op-trong",
        "N02_ngoc-trai-pha-xich-op-trong",
    }
    for c in bpy.data.collections:
        if c.name in needed_src:
            c.hide_viewport = False
            c.hide_render = False
    bpy.context.view_layer.update()

    # Slightly deepen studio surface so ivory lily cores stand out with crisp contrast
    surf_obj = bpy.data.objects.get("Studio_Surface")
    if surf_obj and surf_obj.active_material:
        set_bsdf_color(surf_obj.active_material, hex_to_srgb("#D6D2CA"), rough=0.88, metal=0.0)

    lineup_col = bpy.data.collections.new("Web_Jewelry_Lineup")
    s.collection.children.link(lineup_col)

    def clone_with_isolated_mats(src_col, target_col, xf, prefix, mat_overrides=None):
        mat_cache = {}
        for o in src_col.objects:
            cp = o.copy()
            if o.data:
                cp.data = o.data.copy()
            cp.name = prefix + o.name
            target_col.objects.link(cp)
            cp.matrix_world = xf @ o.matrix_world
            if mat_overrides and cp.material_slots:
                for slot in cp.material_slots:
                    if slot.material and slot.material.name in mat_overrides:
                        orig = slot.material
                        if orig.name not in mat_cache:
                            dup = orig.copy()
                            dup.name = f"{prefix}{orig.name}"
                            mat_cache[orig.name] = dup
                        slot.material = mat_cache[orig.name]
        return mat_cache

    lineup_wrist_items = [
        ("L1_Silicone_", "W01_silicone-khoa-chot-op-trong", "silicone", "#2f7462", Vector((-0.140, -0.012, 0.0)), math.radians(12)),
        ("L2_Textile_", "W02_vai-det-khoa-dan-op-trong", "textile", "#c98279", Vector((-0.060, 0.004, 0.0)), math.radians(5)),
        ("L3_Beads_", "W03_chuoi-ngoc-trai-khoa-cang-cua-op-trong", "beads", "#3e9aaa", Vector((0.020, 0.004, 0.0)), math.radians(-5)),
        ("L4_Metal_", "W05_luoi-thep-khoa-nam-cham-op-trong", "metal", "#b89b70", Vector((0.100, -0.012, 0.0)), math.radians(-12)),
    ]

    for prefix, col_name, group, hex_str, pos, rot_z in lineup_wrist_items:
        xf = Matrix.Translation(pos) @ Matrix.Rotation(rot_z, 4, "Z")
        override_keys = {"silicone", "lining", "pin", "fabric", "hook", "thread", "pearl", "steel", "mesh"}
        m_cache = clone_with_isolated_mats(bpy.data.collections[col_name], lineup_col, xf, prefix, override_keys)
        # Apply target color onto isolated duplicate materials
        full_lookup = dict(mat_lookup)
        full_lookup.update(m_cache)
        apply_group_materials(group, hex_str, full_lookup)
        # Install real ivory lily core at Z = +0.0397 m inside clear wrap case (rotated 180 deg Z so lily flows RIGHT-to-LEFT)
        core_xf = xf @ Matrix.Translation(Vector((0.0, 0.0, 0.0397))) @ Matrix.Rotation(math.pi, 4, "Z")
        for o in core_src_col.objects:
            cp = o.copy()
            cp.data = o.data
            cp.name = prefix + "Core__" + o.name
            lineup_col.objects.link(cp)
            cp.matrix_world = core_xf @ o.matrix_world

    # 5th piece: Necklace Pendant (N02 pearl & silver chain) WITH real ivory lily core seated flush inside clear neck wrap!
    neck_xf = Matrix.Translation(Vector((0.180, -0.020, 0.0))) @ Matrix.Rotation(math.radians(-10), 4, "Z")
    neck_m = clone_with_isolated_mats(bpy.data.collections["N02_ngoc-trai-pha-xich-op-trong"], lineup_col, neck_xf, "L5_Neck_", {"pearl", "steel"})
    if "pearl" in neck_m:
        set_bsdf_color(neck_m["pearl"], (0.95, 0.93, 0.89), rough=0.20, metal=0.10, coat=0.35, subsurf=0.075)
    if "steel" in neck_m:
        set_bsdf_color(neck_m["steel"], (0.80, 0.82, 0.85), rough=0.22, metal=0.95)
    # Seat real core flush & aligned vertically inside clear neck wrap (+90 deg Z rotation, Z = +0.0010 m matching carrier z=[0.0, 0.0107])
    neck_core_xf = neck_xf @ Matrix.Translation(Vector((0.0, 0.0, 0.0010))) @ Matrix.Rotation(math.pi / 2.0, 4, "Z")
    for o in core_src_col.objects:
        cp = o.copy()
        cp.data = o.data
        cp.name = "L5_Neck_Core__" + o.name
        lineup_col.objects.link(cp)
        cp.matrix_world = neck_core_xf @ o.matrix_world

    for c in bpy.data.collections:
        vis = c.name in ("99_Studio", "Web_Jewelry_Lineup")
        c.hide_render = not vis
        c.hide_viewport = not vis

    # Broad overhead gallery fill so all 5 pieces illuminate evenly across X
    dl = bpy.data.lights.new("Lineup_Key", "AREA")
    dl.energy = 11.0
    dl.shape = "RECTANGLE"
    dl.size = 0.65
    dl.size_y = 0.35
    lo = bpy.data.objects.new(dl.name, dl)
    lineup_col.objects.link(lo)
    lo.location = Vector((0.02, -0.18, 0.38))
    aim(lo, (0.02, 0.01, 0.02))

    cam_l_data = bpy.data.cameras.new("Cam_Web_Lineup_32")
    cam_l_data.type = "ORTHO"
    cam_l_data.ortho_scale = 0.45
    cam_l_data.clip_start = 0.0001
    cam_l_data.clip_end = 10.0
    cam_lineup = bpy.data.objects.new("Cam_Web_Lineup_32", cam_l_data)
    lineup_col.objects.link(cam_lineup)
    cam_lineup.location = Vector((0.055, -0.26, 0.31))
    aim(cam_lineup, (0.024, 0.012, 0.024))

    s.camera = cam_lineup
    s.render.resolution_x = 1800
    s.render.resolution_y = 1200
    bpy.context.view_layer.update()
    out_lineup = OUT_WEB / "band-colors-lineup.png"
    s.render.filepath = str(out_lineup)
    bpy.ops.render.render(write_still=True)
    shutil.copy2(out_lineup, INCOMING_PRODUCTS / "band-colors-lineup.png")
    print(f"RENDERED_LINEUP -> {out_lineup}", flush=True)

print("WEB_STRAPS_AND_LINEUP_DONE", flush=True)
