"""Render clean, text-free web product slots for Lumo Band v2 from canonical CAD."""
import math
import shutil
import sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = Path(__file__).resolve().parent
R = HERE.parent
REPO = R.parents[3]
OUT_V2 = R / "renders" / "web"
OUT_V2.mkdir(parents=True, exist_ok=True)
INCOMING = REPO / "assets" / "incoming" / "products"
INCOMING.mkdir(parents=True, exist_ok=True)
INCOMING_PROJECT = REPO / "assets" / "incoming" / "project"
INCOMING_PROJECT.mkdir(parents=True, exist_ok=True)

preview = "--preview" in sys.argv
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
only = next((a.split("=", 1)[1].split(",") for a in args if a.startswith("--only=")), None)

bpy.ops.wm.open_mainfile(filepath=str(R / "models" / "lumoband-v2.blend"))
s = bpy.context.scene
s.cycles.samples = 16 if preview else 40
s.cycles.use_denoising = True
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.035
s.render.resolution_percentage = 50 if preview else 100
s.render.image_settings.file_format = "PNG"


def srgb_to_linear_channel(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_rgb):
    h = hex_rgb.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (
        srgb_to_linear_channel(r),
        srgb_to_linear_channel(g),
        srgb_to_linear_channel(b),
        1.0,
    )


def set_studio_surface_color(hex_rgb="#DDD9D2"):
    ss = bpy.data.objects.get("Studio_Surface")
    if not ss or not ss.data.materials:
        return
    mat = ss.data.materials[0]
    if not mat or not mat.node_tree:
        return
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_linear_rgba(hex_rgb)


def set_lily_ink_non_luminous():
    ink_mat = bpy.data.materials.get("Muted taupe lily print")
    if ink_mat and ink_mat.node_tree:
        bsdf = ink_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 0.0


def set_status_dot_emission(strength=0.0, color=(0.95, 0.78, 0.42, 1.0)):
    dot_mat = bpy.data.materials.get("Small warm status indicator")
    if dot_mat and dot_mat.node_tree:
        bsdf = dot_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = color
            if "Emission Strength" in bsdf.inputs:
                bsdf.inputs["Emission Strength"].default_value = strength


def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def world_center_xy(obj):
    pts = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    cx = (min(p.x for p in pts) + max(p.x for p in pts)) * 0.5
    cy = (min(p.y for p in pts) + max(p.y for p in pts)) * 0.5
    return cx, cy


def rotate_objects_z_around(objs, cx, cy, deg=180.0):
    bpy.context.view_layer.update()
    pivot = Vector((cx, cy, 0.0))
    xf = (
        Matrix.Translation(pivot)
        @ Matrix.Rotation(math.radians(deg), 4, "Z")
        @ Matrix.Translation(-pivot)
    )
    for o in objs:
        o.matrix_world = xf @ o.matrix_world
    bpy.context.view_layer.update()


def show(names):
    for c in bpy.data.collections:
        if c.name == "99_Studio":
            c.hide_render = False
            c.hide_viewport = False
            continue
        visible = c.name in names
        c.hide_render = not visible
        c.hide_viewport = not visible
    bpy.context.view_layer.update()


def composite_rgba_png_over_hex(png_path, hex_rgb="#DDD9D2"):
    """Alpha-composite a transparent sRGB PNG onto a solid studio backdrop in linear light."""
    h = hex_rgb.lstrip("#")
    bg_srgb = np.array([int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)], dtype=np.float32)

    img = bpy.data.images.load(str(png_path), check_existing=False)
    img.colorspace_settings.name = "Non-Color"
    w, h_px = img.size[0], img.size[1]
    raw = np.empty(w * h_px * 4, dtype=np.float32)
    img.pixels.foreach_get(raw)
    rgba = raw.reshape((h_px, w, 4))

    fg_srgb = rgba[:, :, :3]
    alpha = rgba[:, :, 3:4]

    def s2l(x):
        return np.where(x <= 0.04045, x / 12.92, np.power((x + 0.055) / 1.055, 2.4))

    def l2s(x):
        x = np.clip(x, 0.0, 1.0)
        return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1.0 / 2.4) - 0.055)

    out_lin = s2l(fg_srgb) * alpha + s2l(bg_srgb)[None, None, :] * (1.0 - alpha)
    out_srgb = l2s(out_lin)

    out_rgba = np.ones((h_px, w, 4), dtype=np.float32)
    out_rgba[:, :, :3] = out_srgb

    out_img = bpy.data.images.new(name="_CompositeTmp", width=w, height=h_px, alpha=False)
    out_img.colorspace_settings.name = "Non-Color"
    out_img.pixels.foreach_set(out_rgba.ravel())
    out_img.filepath_raw = str(png_path)
    out_img.file_format = "PNG"
    out_img.save()

    bpy.data.images.remove(img)
    bpy.data.images.remove(out_img)


def do_render(slot_name, cam_obj, res, transparent=False, composite_bg=None, copy_to=None):
    if only and slot_name not in only:
        return
    s.camera = cam_obj
    s.render.resolution_x, s.render.resolution_y = res
    s.render.film_transparent = transparent
    s.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    s.objects["Studio_Surface"].hide_render = transparent
    out_path = OUT_V2 / f"{slot_name}.png"
    s.render.filepath = str(out_path)
    bpy.ops.render.render(write_still=True)
    if transparent and composite_bg:
        composite_rgba_png_over_hex(out_path, composite_bg)
    if copy_to is not None:
        dest = copy_to / f"{slot_name}.png"
        shutil.copy2(out_path, dest)
        print(f"RENDERED_BAND_WEB {slot_name} -> {out_path} (copied -> {dest})", flush=True)
    else:
        print(f"RENDERED_BAND_WEB {slot_name} -> {out_path}", flush=True)


# Ensure gentle warm studio surface contrast (#DDD9D2) and strictly non-luminous lily ink
set_studio_surface_color("#DDD9D2")
set_lily_ink_non_luminous()

# Rotate wrist core (02_Day_Deo_Tay) once by 180 deg around its own XY center so lily blooms RIGHT -> LEFT
_wrist_core_rotated = False


def ensure_wrist_core_right_to_left():
    global _wrist_core_rotated
    if _wrist_core_rotated:
        return
    show(["02_Day_Deo_Tay"])
    wrist_col = bpy.data.collections["02_Day_Deo_Tay"]
    core_ref = bpy.data.objects["Wrist__B01_Rigid_Core_Frame"]
    cx, cy = world_center_xy(core_ref)
    core_objs = [
        o
        for o in wrist_col.objects
        if o.name.startswith("Wrist__") and o.name != "Wrist__B07_Clear_Wrist_Wrap_Case"
    ]
    rotate_objects_z_around(core_objs, cx, cy, 180.0)
    _wrist_core_rotated = True


# 1. band-front (1:1, 1000x1000) — Wrist band with ivory lily core inside clear wrap (lily RIGHT -> LEFT)
if (only is None) or ("band-front" in only):
    ensure_wrist_core_right_to_left()
    show(["02_Day_Deo_Tay"])
    set_status_dot_emission(strength=0.6)
    cam_front = bpy.data.objects["Cam_Wrist_Close"].copy()
    cam_front.data = cam_front.data.copy()
    cam_front.name = "Cam_Web_Band_Front"
    bpy.data.collections["99_Studio"].objects.link(cam_front)
    cam_front.location = Vector((-0.004, -0.105, 0.106))
    aim(cam_front, (-0.049, 0.0, 0.025))
    cam_front.data.ortho_scale = 0.096
    do_render("band-front", cam_front, (1000, 1000), transparent=False, copy_to=INCOMING)

# 2. band-led-ring-macro (4:3, 1200x900) — Close-up of non-luminous lily print (RIGHT -> LEFT) + tiny fixed Ø1.3mm status dot
if (only is None) or ("band-led-ring-macro" in only):
    ensure_wrist_core_right_to_left()
    show(["02_Day_Deo_Tay"])
    set_lily_ink_non_luminous()
    set_status_dot_emission(strength=2.6)

    d_macro = bpy.data.cameras.new("Cam_Web_Lily_Macro")
    d_macro.type = "ORTHO"
    d_macro.ortho_scale = 0.068
    d_macro.clip_start = 0.0001
    cam_macro = bpy.data.objects.new("Cam_Web_Lily_Macro", d_macro)
    bpy.data.collections["99_Studio"].objects.link(cam_macro)
    cam_macro.location = Vector((-0.072, -0.056, 0.102))
    aim(cam_macro, (-0.0505, 0.0, 0.0495))
    do_render("band-led-ring-macro", cam_macro, (1200, 900), transparent=False, copy_to=INCOMING)

# 3. band-exploded (4:5, 1000x1250) — Centered 6-tier core exploded view (top lily RIGHT -> LEFT), zero text
if (only is None) or ("band-exploded" in only):
    show(["92_Cau_Tao"])
    set_lily_ink_non_luminous()
    set_status_dot_emission(strength=1.2)
    exp_col = bpy.data.collections["92_Cau_Tao"]
    exp_ref = bpy.data.objects["Layer6__B03_Sealed_Front_Cover"]
    cx, cy = world_center_xy(exp_ref)
    rotate_objects_z_around(list(exp_col.objects), cx, cy, 180.0)

    cam_exp = bpy.data.objects["Cam_Core_Exploded"].copy()
    cam_exp.data = cam_exp.data.copy()
    cam_exp.name = "Cam_Web_Band_Exploded"
    bpy.data.collections["99_Studio"].objects.link(cam_exp)
    cam_exp.data.shift_x = 0.0
    cam_exp.data.shift_y = 0.0
    cam_exp.data.ortho_scale = 0.150
    cam_exp.location = Vector((0.045, -0.265, 0.162))
    aim(cam_exp, (0.0, 0.0, 0.061))
    do_render(
        "band-exploded",
        cam_exp,
        (1000, 1250),
        transparent=True,
        composite_bg="#DDD9D2",
        copy_to=INCOMING,
    )

# 4. band-sensor-inside (4:3, 1200x900) — 1 shared ivory lily core (RIGHT -> LEFT) alongside clear wrist & necklace carriers
if (only is None) or ("band-sensor-inside" in only):
    show(["91_Cach_Thay_Op"])
    set_lily_ink_non_luminous()
    set_status_dot_emission(strength=0.8)
    chg_col = bpy.data.collections["91_Cach_Thay_Op"]
    chg_ref = bpy.data.objects["Change__B01_Rigid_Core_Frame"]
    cx, cy = world_center_xy(chg_ref)
    loose_core_objs = [
        o
        for o in chg_col.objects
        if (sum((o.matrix_world @ Vector(c)).z for c in o.bound_box) / 8.0) > 0.060
    ]
    rotate_objects_z_around(loose_core_objs, cx, cy, 180.0)

    cam_chg = bpy.data.objects["Cam_Carrier_Change"].copy()
    cam_chg.data = cam_chg.data.copy()
    cam_chg.name = "Cam_Web_Carrier_Change"
    bpy.data.collections["99_Studio"].objects.link(cam_chg)
    do_render(
        "band-sensor-inside",
        cam_chg,
        (1200, 900),
        transparent=False,
        copy_to=INCOMING,
    )

# 5. prototype-pcb-real (4:3, 1200x900) — Internal Band PCB macro (nRF52810 + IMU + buffer cap + antenna) beside open CR2450 bayonet bay
if (only is None) or ("prototype-pcb-real" in only):
    show(["01_Mat_Band", "94_Thay_Pin"])
    pcb_col = bpy.data.collections.new("Web_Band_PCB_Macro")
    s.collection.children.link(pcb_col)
    core_col = bpy.data.collections["01_Mat_Band"]
    front_hide_prefixes = ("B03_", "B04_", "B20_", "Lily_")

    # Left: open-top core revealing midnight-blue custom PCB (nRF52810, IMU, buffer cap, antenna trace)
    xf_left = Matrix.Translation(Vector((-0.026, -0.002, 0.007))) @ Matrix.Rotation(math.radians(-16), 4, "Z")
    for o in core_col.objects:
        if o.name.startswith(front_hide_prefixes) or "lily" in o.name.lower() or "petal" in o.name.lower() or "leaf" in o.name.lower() or "stem" in o.name.lower() or "stamen" in o.name.lower():
            continue
        cp = o.copy()
        cp.data = o.data
        cp.name = "PCBOpen__" + o.name
        pcb_col.objects.link(cp)
        cp.matrix_world = xf_left @ o.matrix_world

    # Right: flipped rear bay with CR2450 cell & bayonet coin cover gently lifted (reuse Rear_Open__ objects from 94_Thay_Pin)
    svc_col = bpy.data.collections["94_Thay_Pin"]
    xf_right = Matrix.Translation(Vector((0.028, 0.002, -0.022))) @ Matrix.Rotation(math.radians(14), 4, "Z") @ Matrix.Translation(Vector((-0.032, 0.0, 0.0)))
    for o in svc_col.objects:
        if not o.name.startswith("Rear_Open__"):
            continue
        cp = o.copy()
        cp.data = o.data
        cp.name = "PCBRear__" + o.name
        pcb_col.objects.link(cp)
        cp.matrix_world = xf_right @ o.matrix_world

    show(["Web_Band_PCB_Macro"])
    d_pcb = bpy.data.cameras.new("Cam_Web_Band_PCB")
    d_pcb.type = "ORTHO"
    d_pcb.ortho_scale = 0.124
    d_pcb.clip_start = 0.0001
    cam_pcb = bpy.data.objects.new("Cam_Web_Band_PCB", d_pcb)
    bpy.data.collections["99_Studio"].objects.link(cam_pcb)
    cam_pcb.location = Vector((0.018, -0.105, 0.140))
    aim(cam_pcb, (0.003, 0.001, 0.014))
    do_render("prototype-pcb-real", cam_pcb, (1200, 900), transparent=False, copy_to=INCOMING_PROJECT)

print("BAND_WEB_SLOTS_DONE", flush=True)
