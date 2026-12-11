"""Render the canonical Lumo Hub views only; never exports to the website."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
R=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(R/'src'))
from hub_light_states import apply_state
preview='--preview' in sys.argv;only=next((a.split('=',1)[1] for a in sys.argv if a.startswith('--only=')),None)
bpy.ops.wm.open_mainfile(filepath=str(R/'lumohub.blend'))
s=bpy.context.scene;s.frame_set(1);s.render.engine='CYCLES';s.cycles.samples=10 if preview else 40
s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.04;s.cycles.adaptive_min_samples=8
s.render.resolution_percentage=40 if preview else 100;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
out=R.parents[1]/'tmp/hub-center-led/preview' if preview else R.parent/'products/hub/renders';out.mkdir(parents=True,exist_ok=True)
studio=bpy.data.collections['08_Studio']
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
if 'Cam_Top_Centered_Button' not in bpy.data.objects:
 d=bpy.data.cameras.new('Cam_Top_Centered_Button');d.type='ORTHO';d.ortho_scale=.093;d.clip_start=.0001
 cam=bpy.data.objects.new(d.name,d);studio.objects.link(cam);cam.location=(.008,-.09,.25);aim(cam,(0,0,.073))
for cam in bpy.data.cameras:cam.clip_start=.0001
rows=[('01-exterior.png','Cam_Exterior_Hero',(1400,1400),'exterior'),('02-rear-ports.png','Cam_Rear_Service',(1400,1400),'exterior'),('03-internal.png','Cam_Internal_Assembly',(1400,1400),'inside'),('04-exploded.png','Cam_Exploded_Cutaway',(1600,1500),'exploded'),('05-rear-detail.png','Cam_Rear_Detail',(1600,900),'exterior'),('06-top-button.png','Cam_Top_Centered_Button',(1400,1000),'exterior')]
rows.extend([('07-led-yellow.png','Cam_Exterior_Hero',(1400,1400),'exterior'),('08-led-red.png','Cam_Exterior_Hero',(1400,1400),'exterior')])
audit=[]
for file,cam,res,mode in rows:
 if only and not any(key in file for key in only.split(',')):continue
 s.frame_set(41 if 'yellow' in file else 81 if 'red.png' in file else 1)
 for c in bpy.data.collections:
  c.hide_render=c.name.startswith('09_');c.hide_viewport=c.hide_render
 for name in ['Soft_Cylinder_Acoustic_Shell','P01_Outer_Acoustic_Shell']:
  bpy.data.objects[name].hide_render=mode=='inside'
 if mode=='exploded':
  for c in bpy.data.collections:
   if c.name[:2] in ['01','02','03','04','05','06','07']:c.hide_render=True
  c=bpy.data.collections['09_Exploded_Assembly'];c.hide_render=False;c.hide_viewport=False
  bpy.data.objects['Cam_Exploded_Cutaway'].data.ortho_scale=.50
 bpy.data.objects['P11_Fit_And_Snap_Coupon'].hide_render=True
 s.camera=bpy.data.objects[cam];s.render.resolution_x,s.render.resolution_y=res
 bpy.context.view_layer.update();s.render.filepath=str(out/file)
 bpy.ops.render.render(write_still=True);audit.append(dict(file=file,camera=cam,mode=mode,resolution=res))
 print('HUB_RENDERED',file,flush=True)
(R/'data'/('centered-preview.json' if preview else 'centered-render.json')).write_text(json.dumps(audit,indent=2)+'\n',encoding='utf-8')
print('CENTERED_RENDER_DONE',len(audit),flush=True)
