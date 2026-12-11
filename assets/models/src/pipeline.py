"""Run the single Lumo Hub pipeline from any working directory."""
import argparse
import ast
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent
ROOT = SRC.parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["check", "render", "rebuild"])
    parser.add_argument("--blender", help="Blender executable; also accepts BLENDER_EXE environment variable")
    args = parser.parse_args()

    exe = args.blender or os.environ.get("BLENDER_EXE") or shutil.which("blender")
    if not exe:
        candidate = Path(r"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe")
        if candidate.is_file():
            exe = str(candidate)
    if not exe:
        parser.error("Blender not found; pass --blender with its executable path")

    for p in SRC.glob("*.py"):
        ast.parse(p.read_text(encoding="utf-8"), filename=str(p))

    steps = {
        "check": ["audit_outputs.py", "inspect_assembly.py", "audit_centered_hub.py"],
        "render": ["render_centered_hub.py"],
        "rebuild": ["build_hub.py", "audit_outputs.py", "inspect_assembly.py", "audit_centered_hub.py"],
    }[args.action]

    if args.action == "rebuild":
        if not (ROOT / "materials" / "knit-material.blend").is_file():
            parser.error("Missing materials/knit-material.blend")

    for name in steps:
        print(f"Running {name}", flush=True)
        subprocess.run([exe, "-b", "-t", "8", "--python-exit-code", "1", "--python", str(SRC / name)], cwd=ROOT, check=True)

    if args.action == "render":
        subprocess.run([sys.executable, str(SRC / "compose_led_colors.py")], cwd=ROOT, check=True)
    else:
        audit = json.loads((ROOT / "data" / "model-audit.json").read_text(encoding="utf-8"))
        verify = json.loads((ROOT / "data" / "verification.json").read_text(encoding="utf-8"))
        intersections = json.loads((ROOT / "data" / "intersections.json").read_text(encoding="utf-8"))
        if (
            not audit.get("all_parts_closed_and_connected")
            or not audit.get("kinematic_assembly_verified")
            or not audit.get("all_stl_dimensions_match_model")
            or not audit.get("all_retained_bores_open_and_spec_accurate")
            or not audit.get("dfm_gates_passed")
            or not verify.get("all_print_meshes_manifold")
            or intersections
        ):
            raise RuntimeError("Lumo Hub validation failed; inspect data/ reports before printing")

    print(f"Lumo Hub: {args.action} completed", flush=True)


if __name__ == "__main__":
    main()
