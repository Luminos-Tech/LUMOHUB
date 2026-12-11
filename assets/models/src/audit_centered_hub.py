"""Read back centered-button Hub interface, captive retention bounds, light concealment, and embedded sources."""
import json
import math
import sys
from pathlib import Path

import bpy

R = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(R / "src"))
bpy.ops.wm.open_mainfile(filepath=str(R / "lumohub.blend"))
s = bpy.context.scene
for c in bpy.data.collections:
    c.hide_viewport = False
bpy.context.view_layer.update()


def bounds(o):
    vs = [o.matrix_world @ v.co * 1000.0 for v in o.data.vertices]
    return [[min(v[i] for v in vs) for i in range(3)], [max(v[i] for v in vs) for i in range(3)]]


def z_band_radii(o, z_lo, z_hi):
    vs = [o.matrix_world @ v.co * 1000.0 for v in o.data.vertices]
    sel = [v for v in vs if z_lo <= v.z <= z_hi]
    rs = [math.hypot(v.x, v.y) for v in sel]
    return min(rs), max(rs)


frames = []
for f in [1, 30, 41, 81, 121, 160]:
    s.frame_set(f)
    bpy.context.view_layer.update()
    assert not any(o.name.removeprefix("Exploded__").startswith(("LED_Smile", "LED_Top_4Dot", "Matrix_LED_2020")) for o in bpy.data.objects)
    top_color = list(bpy.data.materials["Mat_CheckIn_Halo_SkyBlue"].node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value)
    base_color = list(bpy.data.materials["Mat_Concealed_Underglow"].node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value)
    assert max(abs(a - b) for a, b in zip(top_color, base_color)) < 1e-6
    frames.append({"frame": f, "glyph_count": 0, "top_and_bottom_color_match": True, "emission_linear_rgba": top_color})

btn_obj = bpy.data.objects["P08_CheckIn_Button"]
button = bounds(btn_obj)
center = [(a + b) / 2.0 for a, b in zip(*button)]
assert abs(center[0]) < 0.001 and abs(center[1]) < 0.001
_, btn_crown_rmax = z_band_radii(btn_obj, 83.4, 85.4)
_, btn_flange_rmax = z_band_radii(btn_obj, 81.6, 82.8)
assert abs(btn_crown_rmax * 2.0 - 32.0) < 0.02, btn_crown_rmax * 2.0
assert abs(btn_flange_rmax * 2.0 - 33.8) < 0.02, btn_flange_rmax * 2.0

switch = bpy.data.objects["Tactile_Switch_LK14665_12x12x5"]
assert abs(switch.location.x) < 1e-6 and abs(switch.location.y) < 1e-6

guide = bpy.data.objects["P07_Halo_Light_Guide"]
halo = bounds(guide)
halo_crown_rmin, halo_crown_rmax = z_band_radii(guide, 83.2, 85.4)
_, halo_flange_rmax = z_band_radii(guide, 81.3, 82.65)
width = halo_crown_rmax - halo_crown_rmin
assert abs(halo_crown_rmax * 2.0 - 36.6) < 0.02, halo_crown_rmax * 2.0
assert abs(width - 1.9) < 0.02, width
assert abs(halo_flange_rmax * 2.0 - 40.6) < 0.02, halo_flange_rmax * 2.0

leds = [o for o in bpy.data.objects if o.name.startswith("Halo_LED_2020")]
assert len(leds) == 14, len(leds)

emit = bpy.data.objects["LED_Underglow_Diffuser"]
vs = [emit.matrix_world @ v.co * 1000.0 for v in emit.data.vertices]
rmax = max(math.hypot(v.x, v.y) for v in vs)
recess = 43.7 - rmax
assert recess >= 2.49 and abs(min(v.z for v in vs) - 3.2) < 0.001
emissive_faces = [f for f in emit.data.polygons if f.material_index == 1]
assert emissive_faces and all(f.normal.z < -0.5 for f in emissive_faces)

links = {}
for p in [
    R / "src" / name
    for name in [
        "build_hub.py",
        "hub_light_states.py",
        "render_centered_hub.py",
        "compose_led_colors.py",
        "audit_outputs.py",
        "inspect_assembly.py",
        "audit_centered_hub.py",
        "pipeline.py",
    ]
]:
    t = bpy.data.texts.get(p.name)
    links[p.name] = bool(t and t.as_string().replace("\r\n", "\n") == p.read_text(encoding="utf-8").replace("\r\n", "\n"))
assert all(links.values()), f"Embedded source mismatch: {links}"

assembly = [
    o
    for o in s.objects
    if o.type == "MESH" and not o.name.startswith("Exploded__") and o.name != "Studio_Surface" and not o.name.startswith("P11")
]
global_bounds = [bounds(o) for o in assembly]
result = {
    "passed": True,
    "unit": "mm",
    "button_bounds": button,
    "button_center_xy": center[:2],
    "button_crown_diameter": round(btn_crown_rmax * 2.0, 3),
    "button_captive_flange_diameter": round(btn_flange_rmax * 2.0, 3),
    "halo_bounds": halo,
    "halo_crown_od": round(halo_crown_rmax * 2.0, 3),
    "halo_radial_width": round(width, 3),
    "halo_captive_flange_od": round(halo_flange_rmax * 2.0, 3),
    "top_led_proposals": len(leds),
    "bottom_light_present": True,
    "bottom_emitting_faces": len(emissive_faces),
    "bottom_emitter_direction": "downward",
    "bottom_emitter_recess_to_skirt": round(recess, 3),
    "assembly_bounds_min": [min(b[0][i] for b in global_bounds) for i in range(3)],
    "assembly_bounds_max": [max(b[1][i] for b in global_bounds) for i in range(3)],
    "frame_checks": frames,
    "embedded_sources": links,
    "limits": "Static Boolean, bore raycast, kinematic sweep, and render checks only; physical print/acoustic/RF tests remain open.",
}
(R / "data/centered-audit.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("CENTERED_HUB_AUDIT_OK", result["button_center_xy"], "bottom recess", round(recess, 3), flush=True)
