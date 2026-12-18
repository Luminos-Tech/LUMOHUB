"""Build one Lumo Band v2 concept with wrist and necklace carriers."""
import sys,math,json,bpy
from pathlib import Path
from mathutils import Vector
HERE=Path(__file__).resolve().parent;R=HERE.parent
sys.path.insert(0,str(HERE))
from geometry import *
from accessories import SX,SY,wrist_case,neck_case,wrist_straps,necklace
from battery import battery_access
from floral import lily_print
from exploded import exploded_core
s=reset()
core=collection('01_Mat_Band');holders=collection('90_Thu_vien_Op')
wrist=collection('02_Day_Deo_Tay');neck=collection('03_Day_Deo_Co')
change=collection('91_Cach_Thay_Op');exploded=collection('92_Cau_Tao');detail=collection('93_Khoa_Day_Tay');service=collection('94_Thay_Pin');studio=collection('99_Studio')
chalk=material('Warm ivory matte core','F2EADF',.53)
navy=material('Ivory silicone inner surface','D8C9B5',.68)
strapmat=material('Soft ivory molded silicone','E7DCCB',.58)
tp=strapmat.node_tree.nodes.get('Principled BSDF');tp.inputs['Specular IOR Level'].default_value=.24;tp.inputs['Coat Weight'].default_value=.04
pinmat=material('Warm satin PA wrist closure','CFC3B2',.42)
clear=material('Clear warm flexible TPU wrap','EFE9DF',.105)
cp=clear.node_tree.nodes.get('Principled BSDF');cp.inputs['Transmission Weight'].default_value=1;cp.inputs['IOR'].default_value=1.47;cp.inputs['Coat Weight'].default_value=.25
steel=material('Polished jewelry silver','D3D8DE',.20,.95)
trim=material('Champagne satin perimeter trim','B8A78F',.4,.35)
seal=material('Dark silicone gasket','34383C',.7)
metal=material('Brushed battery steel','AAB3BB',.29,.88)
service_screw=material('Recessed dark service screws','535D66',.55,.65)
gold=material('Contact gold','CBA762',.3,.75)
pcbmat=material('Midnight blue PCB','133B48',.48)
chip=material('Black IC package','15191D',.6)
ceramic=material('Ceramic passive','A6A08C',.55)
blue=material('Small warm status indicator','EFD9AC',.4,emission=.6)
bone=material('White LED package','D9DDD8',.45)
ink=material('Muted taupe lily print','594F43',.9)

def case_profile(name,sections,c,mat):return profile(name,[(x*SX,y*SY,z) for x,y,z in sections],c,mat)

# Rigid capsule with integral Z=9.20..9.80 top perimeter seal groove.
body=case_profile('B01_Rigid_Core_Frame',[(18.8,14.8,1.0),(19.5,15.5,1.8),(19.5,15.5,7.9),(19.1,15.1,8.3),(19.1,15.1,9.1),(19.5,15.5,9.5),(19.2,15.2,9.8),(18.62,14.62,9.8),(18.62,14.62,9.2),(18.08,14.08,9.2),(18.08,14.08,9.8),(17.65,13.65,9.8),(17.65,13.65,1.0)],core,chalk)
back=case_profile('B02_Rear_Service_Cover',[(0,0,0),(17.7,13.7,0),(18.8,14.8,.3),(18.8,14.8,1.0),(17.5,13.5,1.0),(17.5,13.5,1.2),(0,0,1.2)],core,chalk)
front_sections=[(0,0,9.8),(18.91,14.91,9.8),(18.91,14.91,10.26),(18.8,14.88,11.3),(18.05,14.29,12.0)]
for i in range(1,49):
 f=.94*(1-i/48);front_sections.append((19.2*f,15.2*f,12.65-.65*(f/.94)**2))
top=case_profile('B03_Sealed_Front_Cover',front_sections,core,chalk)
tool=case_profile('Front cavity',[(0,0,8),(17.6,13.6,8),(17.6,13.6,9.95),(15.8,12.1,10.6),(10.5,8,11.5),(0,0,11.7)],core,None)
boolean(top,tool)
seal_tongue=case_profile('Front seal tongue',[(18.14,14.14,9.25),(18.56,14.56,9.25),(18.56,14.56,9.95),(18.14,14.14,9.95)],core,chalk)
boolean(top,seal_tongue,'UNION')
boolean(top,cylinder('Small status point opening',.65,8,(-21.2,0,12),core))
# Analytic normals keep the shallow face smooth around the small light window.
front_normals=[(0,0,0)]*len(top.data.loops);rx,ry=19.2*SX,15.2*SY
def front_height(v):return 12.65-.65*((abs(v.x/rx)**2.5+abs(v.y/ry)**2.5)**.8)/(.94**2)
for poly in top.data.polygons:
 if poly.normal.z<.5 or not all(abs(top.data.vertices[i].co.z-front_height(top.data.vertices[i].co))<.025 for i in poly.vertices):continue
 for li in poly.loop_indices:
  v=top.data.vertices[top.data.loops[li].vertex_index].co;a=abs(v.x/rx)**2.5+abs(v.y/ry)**2.5
  k=2*.65/(.94**2)*max(a,1e-9)**(-.2)
  front_normals[li]=Vector((k*math.copysign(abs(v.x/rx)**1.5,v.x)/rx,k*math.copysign(abs(v.y/ry)**1.5,v.y)/ry,1)).normalized()
top.data.normals_split_custom_set(front_normals)
guide=profile('B04_Small_Fixed_Status_Point',[(0,0,9.3),(.5,.5,9.3),(.58,.58,12.5),(0,0,12.5)],core,blue,2)
for vert in guide.data.vertices:
 ratio=max(0,min(1,(vert.co.z-9.3)/3.2));vert.co.x-=20+1.2*ratio
 if vert.co.z>12.4:vert.co.z=front_height(vert.co)-.015
guide['function']='Small fixed status point, separate from nonluminous printed lily'

gasket=curve('B06_Core_Seal_Gasket',[(x,y,1.15) for x,y in contour(18.45*SX,14.45*SY,48)],.45,core,seal,True)
for i,(x,y) in enumerate([(-22,-5.2),(22,5.2)],1):
 boolean(body,cylinder('Boss seat socket',1.98,1.9,(x,y,.90),core))
 boolean(back,cylinder('Screw seat pad',1.85,1.75,(x,y,.875),core,chalk),'UNION')
 boolean(back,cylinder('Screw through',.9,4,(x,y,.5),core))
 boolean(back,cylinder('Recessed screw head pocket',1.65,1.2,(x,y,0),core))
 boss=cylinder('Integral screw boss',1.8,5.0,(x,y,4.35),core,chalk)
 boolean(boss,cylinder('Screw pilot',.66,4.0,(x,y,3.55),core));boolean(body,boss,'UNION')
 sh=cylinder(f'Service_M1_6x4_{i}',.8,4,(x,y,2.60),core,metal)
 head=cylinder(f'Service_Screw_Head_{i}',1.5,.45,(x,y,.34),core,service_screw)
 boolean(head,cube('Driver slot',(1.8,.45,.5),(x,y,.02),core))
cap,cap_seal,cap_labels=battery_access(back,core,chalk,seal,trim)

# Mechanical envelopes for the custom PCB, not a fabricated circuit layout.
cell=cylinder('CR2450_24_5x5',12.25,5,(-2.5,0,4.5),core,metal)
cell['source']='Panasonic CR2450 datasheet';cell['nominal_dimensions_mm']='24.5 diameter x5'
curve('CR2450_Rim',[(12.0*math.cos(i*math.tau/96)-2.5,12.0*math.sin(i*math.tau/96),6.85) for i in range(96)],.10,core,metal,True)
curve('Fixed positive rim contact',[(10.3,-3,3),(10.3,0,4.2),(9.73,0,4.2)],.16,core,gold)
curve('Fixed negative face contact',[(-5,2,7.5),(-2.5,0,7.05),(0,-2,7.5)],.16,core,gold)
positive_mark=curve('B30_Cell_Positive_Mark',[(-4.2,0,1.98),(-.8,0,1.98)],.12,core,trim)
curve('B30_Cell_Positive_Mark_V',[(-2.5,-1.7,1.98),(-2.5,1.7,1.98)],.12,core,trim)
board=solid('Custom_PCB_43x23_6x0_8',21.5,11.8,7.8,8.6,core,pcbmat)
board['electrical_status']='Mechanical envelope only. No schematic, routed antenna or Gerber.'
cube('nRF52810_QCAA_5x5',(5,5,.85),(-13.5,0,9.025),core,chip,.12)
cube('IMU_6Axis_4x4_Envelope',(4,4,.9),(-5,7,9.05),core,chip,.12)
cube('Pulse_Buffer_Envelope',(5,2.8,1.6),(-7,-7.5,9.4),core,ceramic,.15)
for x,y in [(-2,7),(5,6),(-10,-3),(3,-6),(-10,5),(5,-6),(7,0)]:
 cube('Passive',(1.0,.55,.5),(x,y,8.85),core,ceramic,.08)
for x,y in [(-20,0)]:
 cube('RGB_LED_2020_Envelope',(2,2,.65),(x,y,8.925),core,bone,.1)
for i in range(6):cylinder('Programming_test_pad',.55,.04,(-9+i*3.2,-10.5,8.63),core,gold)
curve('Antenna_Concept_Trace',[(16.5,-3,8.64),(20,-3,8.64),(20,-1,8.64),(17.5,-1,8.64),(17.5,1,8.64),(20,1,8.64),(20,3,8.64),(17.5,3,8.64)],.16,core,gold)

# Clear 360-degree wrap sleeves stay with each strap accessory.
wcarrier=wrist_case(holders,clear)
ncarrier=neck_case(holders,clear)
profile('B20_Satin_Perimeter_Trim',[(19.28*SX,15.28*SY,9.85),(19.28*SX,15.28*SY,10.25),(18.96*SX,14.96*SY,10.25),(18.96*SX,14.96*SY,9.85)],core,trim)
art=lily_print(core,ink,front_height)
parts=list(core.objects)
copy_parts(parts,wrist,(-49,0,39.7),prefix='Wrist__')
copy_parts([wcarrier],wrist,(-49,0,39.7),prefix='Wrist__')
straps=wrist_straps(wrist,strapmat,pinmat,navy)
for o in straps:o.location.x-=49
bpy.context.view_layer.update()
for o in straps:
 if o.name.startswith(('B09_','B10_','B11_')):
  cp=o.copy();cp.data=o.data;cp.name='Closure__'+o.name;detail.objects.link(cp)
  cp.matrix_world=Matrix.Translation(Vector((0,0,65)))@Matrix.Rotation(math.pi,4,'X')@Matrix.Translation(Vector((62,0,-12)))@o.matrix_world
copy_parts(parts,neck,(49,10,1.0),math.pi/2,prefix='Neck__')
copy_parts([ncarrier],neck,(49,10,1.0),math.pi/2,prefix='Neck__')
jewelry=necklace(neck,steel)
for o in jewelry:o.location+=Vector((49,10,1.0))

# A second presentation of the same geometry explains the two removable sleeves.
copy_parts([wcarrier],change,(-49,0,39.7),prefix='Change__')
copy_parts([ncarrier],change,(49,10,1),math.pi/2,prefix='Change__')
copy_parts(parts,change,(0,-5,78),prefix='Change__')
copy_parts(straps,change,prefix='Change__')
copy_parts(jewelry,change,prefix='Change__')

exploded_anchors=exploded_core(parts,exploded)

for side in [-1,1]:
 for o in parts:
  cp=o.copy();cp.data=o.data;cp.name=('Rear_Closed__' if side<0 else 'Rear_Open__')+o.name;service.objects.link(cp)
  lift=0
  if side>0:
   if o in [cap,cap_seal]+cap_labels[:2]:lift=22
   elif o==cell or o.name.startswith(('CR2450_Rim','B30_')):lift=12
  local=o.matrix_world
  if side>0 and o in [cap,cap_seal]+cap_labels[:2]:local=Matrix.Translation(Vector((-2.5,0,0)))@Matrix.Rotation(math.radians(-30),4,'Z')@Matrix.Translation(Vector((2.5,0,0)))@local
  cp.matrix_world=Matrix.Translation(Vector((side*32,0,30+lift if side>0 else 15)))@Matrix.Rotation(math.pi,4,'X')@local

core.hide_render=True;core.hide_viewport=True;holders.hide_render=True;holders.hide_viewport=True
metres()
floor=material('Studio warm paper','E8E7E3',.8)
cube('Studio_Surface',(1.5,1.5,.002),(0,0,-.002),studio,floor)
def aim(o,target):o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def camera(name,pos,target,scale):
 d=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,d);studio.objects.link(o);o.location=pos;d.type='ORTHO';d.ortho_scale=scale;d.lens=65;d.clip_start=.0001;aim(o,target);return o
camera('Cam_Dual_Wear',(.15,-.24,.255),(0,.035,.021),.225)
camera('Cam_Wrist_Close',(-.005,-.105,.105),(-.049,0,.027),.10)
camera('Cam_Wrist_Closure',(.028,-.065,.105),(0,0,.065),.070)
camera('Cam_Neck_Close',(.055,-.095,.18),(.049,-.004,.007),.125)
camera('Cam_Necklace_Full',(.05,-.17,.39),(.049,.092,.006),.285)
camera('Cam_Carrier_Change',(.01,-.22,.23),(0,.005,.039),.23)
camera('Cam_Core_Exploded',(.050,-.280,.140),(0,0,.061),.158)
bpy.data.objects['Cam_Core_Exploded'].data.shift_x=.10
camera('Cam_Battery_Service',(.08,-.11,.13),(0,0,.024),.15)
for i,(p,e,size) in enumerate([((-.10,-.10,.26),5,.18),((.16,.12,.20),6,.15),((-.12,.20,.13),3,.16)]):
 d=bpy.data.lights.new('Studio softbox '+str(i),'AREA');d.energy=e;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(d.name,d);studio.objects.link(o);o.location=p;aim(o,(0,0,.025))
s.world=bpy.data.worlds.new('Studio world');s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.30,.34,.40,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.28
s.render.engine='CYCLES';s.cycles.samples=48;s.cycles.use_denoising=True;s.cycles.max_bounces=12;s.cycles.transmission_bounces=10
s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.035;s.cycles.adaptive_min_samples=8
s.render.resolution_x=1800;s.render.resolution_y=1350;s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGBA';s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=-2.3
for c in [change,exploded,detail,service]:c.hide_render=True;c.hide_viewport=True
s.camera=bpy.data.objects['Cam_Wrist_Close']
for screen in bpy.data.screens:
 for area in screen.areas:
  if area.type=='VIEW_3D':
   view=area.spaces.active;view.clip_start=.0001;view.clip_end=10
   view.region_3d.view_location=(0,.05,.025);view.region_3d.view_distance=.32
   view.region_3d.view_rotation=bpy.data.objects['Cam_Dual_Wear'].rotation_euler.to_quaternion()
   view.region_3d.view_perspective='ORTHO';view.shading.color_type='MATERIAL'
s['product_name']='Lumo Band';s['internal_code']='lumoband v2';s['prototype_count']=1;s['front_control']='Nonluminous printed lily and separate small status point; no physical button';s['status']='Industrial design and mechanical envelope concept; not fabricated or certified.'
audit={o.name:stats(o) for o in [body,back,top,guide,cap,cap_seal,wcarrier,ncarrier,board,cell]+[o for o in wrist.objects if o.name.startswith(('B09_','B10_'))]}
for row in audit.values():
 if row['non_manifold_edges']:raise RuntimeError('Non-manifold concept mesh')
(R/'data'/'geometry.json').write_text(json.dumps({'unit':'mm','one_design':True,'parts':audit,'core_target_mm':[52,28.6,13.5],'not_validated':['Physical fit, elastic retention force, electronics layout, RF, power, IP67, mass below20g, fall detection']},indent=2),encoding='utf-8')
from bpy_extras.object_utils import world_to_camera_view
s.render.resolution_x=1600;s.render.resolution_y=2100
bpy.context.view_layer.update()
for row in exploded_anchors:
 point=world_to_camera_view(s,bpy.data.objects['Cam_Core_Exploded'],Vector(row['position_mm'])*.001)
 row['screen_uv']=[point.x,point.y]
(R/'data/exploded-labels.json').write_text(json.dumps(exploded_anchors,ensure_ascii=False,indent=2),encoding='utf-8')
for p in HERE.glob('*.py'):bpy.data.texts.load(str(p))
bpy.ops.wm.save_as_mainfile(filepath=str(R/'models'/'lumoband-v2.blend'))
print('BAND_V2_ONE_DESIGN_BUILT',audit,flush=True)
