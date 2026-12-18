import bpy,sys
from pathlib import Path
R=Path(__file__).resolve().parent.parent
bpy.ops.wm.open_mainfile(filepath=str(R/'models'/'lumoband-v2.blend'))
s=bpy.context.scene
for c in bpy.data.collections:
 if c.name in ['01_Mat_Band','90_Thu_vien_Op']:c.hide_render=True
def show(names):
 for name in ['02_Day_Deo_Tay','03_Day_Deo_Co','91_Cach_Thay_Op','92_Cau_Tao','93_Khoa_Day_Tay','94_Thay_Pin']:
  c=bpy.data.collections[name];c.hide_render=name not in names;c.hide_viewport=name not in names
 bpy.context.view_layer.update()
def render(name,cam,res):
 s.camera=bpy.data.objects[cam];s.render.resolution_x,s.render.resolution_y=res
 s.render.film_transparent=cam=='Cam_Core_Exploded';bpy.data.objects['Studio_Surface'].hide_render=cam=='Cam_Core_Exploded'
 s.render.filepath=str(R/name);bpy.ops.render.render(write_still=True)
if '--preview' in sys.argv:s.cycles.samples=12;s.render.resolution_percentage=55
if '--closure-only' in sys.argv:
 show(['93_Khoa_Day_Tay'])
 render('data/render-wrist-closure.png','Cam_Wrist_Closure',(1500,1000));sys.exit(0)
if '--service-only' in sys.argv:
 show(['94_Thay_Pin']);render('data/render-battery-service.png','Cam_Battery_Service',(1800,1350));sys.exit(0)
if '--exploded-only' in sys.argv:
 show(['92_Cau_Tao']);render('data/render-core-exploded.png','Cam_Core_Exploded',(1600,2100));sys.exit(0)
if '--detail-only' not in sys.argv:
 show(['02_Day_Deo_Tay'])
 render('data/render-wrist.png','Cam_Wrist_Close',(1100,1200))
 show(['03_Day_Deo_Co'])
 render('data/render-neck.png','Cam_Neck_Close',(1100,1200))
if '--hero-only' not in sys.argv:
 show(['91_Cach_Thay_Op'])
 render('data/render-carrier-change.png','Cam_Carrier_Change',(1800,1350))
 show(['92_Cau_Tao'])
 render('data/render-core-exploded.png','Cam_Core_Exploded',(1600,2100))
 show(['03_Day_Deo_Co'])
 render('data/render-necklace-full.png','Cam_Necklace_Full',(1500,1800))
 show(['93_Khoa_Day_Tay'])
 render('data/render-wrist-closure.png','Cam_Wrist_Closure',(1500,1000))
 show(['94_Thay_Pin'])
 render('data/render-battery-service.png','Cam_Battery_Service',(1800,1350))
print('BAND_V2_VIEWS_RENDERED',flush=True)
