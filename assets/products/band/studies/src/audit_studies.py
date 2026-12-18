"""Reopen the saved study library and verify its scope and rendering bounds."""
import bpy,json,sys,hashlib
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
R=Path(__file__).resolve().parent.parent
bpy.ops.wm.open_mainfile(filepath=str(R/'models/lumoband-v2-mat-hoa-phu-kien.blend'))
rows=json.loads((R/'data/variants.json').read_text(encoding='utf-8'));s=bpy.context.scene
checks=[]
for row in rows:
 c=bpy.data.collections[row['id']]
 for x in bpy.data.collections:
  if x.name!='99_Studio':x.hide_render=x!=c;x.hide_viewport=x!=c
 bpy.context.view_layer.update();s.camera=bpy.data.objects['Cam_'+row['family']]
 s.render.resolution_x,s.render.resolution_y={'faces':(1400,1000),'wrist':(1400,1200),'neck':(1600,2100)}[row['family']]
 bpy.context.view_layer.update();pts=[];names=[o.name for o in c.objects]
 for o in c.objects:
  pts.extend(world_to_camera_view(s,s.camera,o.matrix_world@Vector(p)) for p in o.bound_box)
 bounds=[min(p.x for p in pts),min(p.y for p in pts),max(p.x for p in pts),max(p.y for p in pts)]
 assert min(bounds[:2])>.035 and max(bounds[2:])<.965,(row['id'],bounds)
 if row['family']=='faces':
  assert sum(n.startswith('Face cover only') for n in names)==1
  assert all(n.startswith(('Face cover only','Printed','Fixed nonluminous')) for n in names)
  assert all(m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value==0 for o in c.objects for m in o.data.materials)
  dot=next(o for o in c.objects if o.name.startswith('Fixed nonluminous'))
  assert dot.matrix_world.translation.x>.02,(row['id'],dot.matrix_world.translation)
 else:
  assert sum(n.startswith('Empty transparent') for n in names)==1
  assert not any(any(t in n.lower() for t in ['front cover','battery','pcb','status point','printed contour','sealed_front']) for n in names)
  if row['id'].startswith('W03'):
   beads=[o for o in c.objects if o.name.startswith('Warm ivory pearl bracelet bead')];assert len(beads)==18
   radius={o:max(v.co.length for v in o.data.vertices) for o in beads}
   gap=min((a.location-b.location).length-radius[a]-radius[b] for i,a in enumerate(beads) for b in beads[i+1:]);assert gap>0,gap
   row['pearl_min_gap_mm']=round(gap*1000,3)
 checks.append(dict(id=row['id'],object_count=len(c.objects),frame_bounds=bounds,scope_pass=True))
embedded={}
for p in (R/'src').glob('*.py'):
 t=bpy.data.texts.get(p.name);embedded[p.name]=bool(t and t.as_string().replace('\r\n','\n')==p.read_text(encoding='utf-8').replace('\r\n','\n'))
assert all(embedded.values()),embedded
assert len(rows)==18
result={'passed':True,'variants':checks,'embedded_sources':embedded,'scope':'visual options only; no measured fit, load or material certification'}
(R/'data/model-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('STUDY_MODEL_AUDIT_OK',len(rows),len(embedded),flush=True)
