"""Batch preview first, then final images using the same saved geometry."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
R=Path(__file__).resolve().parent.parent
preview='--preview' in sys.argv
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
selected=next((a.split('=',1)[1] for a in args if a.startswith('--only=')),None)
bpy.ops.wm.open_mainfile(filepath=str(R/'models/lumoband-v2-mat-hoa-phu-kien.blend'))
s=bpy.context.scene;rows=json.loads((R/'data/variants.json').read_text(encoding='utf-8'))
out=R.parents[4]/'tmp/band-v2-studies'/('preview' if preview else 'raw');out.mkdir(parents=True,exist_ok=True)
audit=[]
for row in rows:
 if selected and not any(key in row['id'] or key==row['family'] for key in selected.split(',')):continue
 for c in bpy.data.collections:
  if c.name!='99_Studio':c.hide_render=c.name!=row['id'];c.hide_viewport=c.hide_render
 bpy.context.view_layer.update();s.camera=bpy.data.objects['Cam_'+row['family']]
 s.render.resolution_x,s.render.resolution_y={'faces':(1400,1000),'wrist':(1400,1200),'neck':(1600,2100)}[row['family']]
 s.render.resolution_percentage=35 if preview else 100;s.cycles.samples=8 if preview else 40
 bpy.context.view_layer.update()
 pts=[]
 for o in bpy.data.collections[row['id']].objects:
  if o.type in ['MESH','CURVE']:
   pts.extend(world_to_camera_view(s,s.camera,o.matrix_world@Vector(c)) for c in o.bound_box)
 bounds=[min(p.x for p in pts),min(p.y for p in pts),max(p.x for p in pts),max(p.y for p in pts)]
 audit.append(dict(id=row['id'],projected_bounds=bounds,objects=row['objects'],core_absent=row['family']=='faces' or not any(o.name.startswith(('B01','B03','B05','B06')) for o in bpy.data.collections[row['id']].objects)))
 s.render.filepath=str(out/(row['file']+'.png'));bpy.ops.render.render(write_still=True)
 print('RENDERED',row['id'],bounds,flush=True)
audit_path=R/'data'/('preview-audit.json' if preview else 'render-audit.json')
if selected and audit_path.exists():
 previous={r['id']:r for r in json.loads(audit_path.read_text(encoding='utf-8'))};previous.update({r['id']:r for r in audit});audit=list(previous.values())
audit_path.write_text(json.dumps(audit,indent=2)+'\n',encoding='utf-8')
print('BATCH_DONE',len(audit),str(out),flush=True)
