"""Build a separate Blender library without modifying the canonical Band."""
import sys,json,math,hashlib
from pathlib import Path
R=Path(__file__).resolve().parent.parent
sys.path[:0]=[str(R/'src'),str(R.parent/'src')]
from geometry import *
from botanical import Drawing,FLOWERS
from wrist_options import WRIST
from neck_options import NECK

s=reset();templates=collection('90_Source_Carriers_Hidden')
names=['B03_Sealed_Front_Cover','B07_Clear_Wrist_Wrap_Case','B08_Clear_Neck_Wrap_Case']
with bpy.data.libraries.load(str(R.parent/'models/lumoband-v2.blend'),link=False) as (a,b):b.objects=list(names)
source={}
for o in b.objects:
 templates.objects.link(o);bpy.context.view_layer.update()
 for v in o.data.vertices:v.co=(o.matrix_world@v.co)*1000
 o.matrix_world=Matrix.Identity(4);source[o.name]=o

m={k:material(k,color,rough,metal) for k,color,rough,metal in [
 ('silicone','E7DCCB',.61,0),('pin','E9DECD',.38,0),('lining','D8C9B5',.6,0),
 ('fabric','E7DDA7',.85,0),('hook','D2C991',.95,0),('thread','CBBF99',.7,0),
 ('pearl','F3EEE6',.2,.15),('steel','BFC5CB',.22,1),('brushed','AEB8C3',.39,1),
 ('leather','A38471',.64,0),('mesh','BBC3CB',.4,1),('jade','BCD7C7',.23,0),
 ('gold','BFA46F',.27,1),('satin','DCD0BF',.65,0) ]}
for key in ['pearl','jade']:
 p=m[key].node_tree.nodes.get('Principled BSDF');p.inputs['Coat Weight'].default_value=.32;p.inputs['Subsurface Weight'].default_value=.075
clear=material('Optically clear wrap-case concept','ECF0F2',.13)
p=clear.node_tree.nodes.get('Principled BSDF');p.inputs['Transmission Weight'].default_value=1;p.inputs['IOR'].default_value=1.46;p.inputs['Coat Weight'].default_value=.18

def clone(template,c,name,mat=None):
 o=source[template].copy();o.data=o.data.copy() if mat else o.data;o.name=name;c.objects.link(o)
 if mat:o.data.materials.clear();o.data.materials.append(mat)
 return o

variants=[]
for i,(slug,label,base,ink,wash,green,draw) in enumerate(FLOWERS):
 c=collection('F%02d_%s'%(i+1,slug));mat=material(label+' pastel base',base,.48)
 clone(names[0],c,'Face cover only — '+label,mat)
 d=Drawing(c,material(label+' botanical ink',ink,.68),material(label+' translucent color wash',wash,.67),material(label+' leaf wash',green,.72));draw(d)
 p=d.ink.node_tree.nodes.get('Principled BSDF');v=p.inputs['Base Color'].default_value
 p.inputs['Base Color'].default_value=(v[0]*.2,v[1]*.2,v[2]*.2,1);p.inputs['Specular IOR Level'].default_value=.12
 # A single quiet status plug, separate from the printed flower; no button or glow.
 dot=cylinder('Fixed nonluminous status plug',.61,.15,(-21.2,0,12.12),c,material(label+' status point','C0B8A8',.5))
 # Rotate 180 deg around Z so every floral motif & status dot flows RIGHT -> LEFT (stem/dot on RIGHT, blossom opening LEFT).
 for o in c.objects:o.rotation_euler.z+=math.pi;o.location=Matrix.Rotation(math.pi,3,'Z')@o.location
 variants.append(dict(id=c.name,family='faces',file='mat-band-'+slug,label=label,color='#'+base,description='Nắp trước in họa tiết; không phát sáng',objects=len(c.objects)))
 print('BUILT',c.name,len(c.objects),flush=True)

for i,(slug,label,build) in enumerate(WRIST):
 c=collection('W%02d_%s'%(i+1,slug));o=clone(names[1],c,'Empty transparent wrist carrier',clear);o.location.z=39.7
 build(c,m)
 variants.append(dict(id=c.name,family='wrist',file='day-tay-'+slug,label=label,color=None,description='Chỉ dây tay và ốp rỗng; chưa chốt cấp vật liệu',objects=len(c.objects)))
 print('BUILT',c.name,len(c.objects),flush=True)

for i,(slug,label,build) in enumerate(NECK):
 c=collection('N%02d_%s'%(i+1,slug));o=clone(names[2],c,'Empty transparent necklace carrier',clear);o.rotation_euler.z=math.pi/2;o.location.z=1
 build(c,m)
 variants.append(dict(id=c.name,family='neck',file='day-co-'+slug,label=label,color=None,description='Chỉ dây cổ và ốp rỗng; khóa/ngắt lực chưa thử',objects=len(c.objects)))
 print('BUILT',c.name,len(c.objects),flush=True)

metres()
studio=collection('99_Studio')
cube('Studio_Surface',(2,2,.002),(0,0,-.002),studio,material('Warm gallery surface','E9E8E3',.85))

def camera(name,pos,target,scale):
 d=bpy.data.cameras.new(name);d.type='ORTHO';d.ortho_scale=scale;d.clip_start=.0001;d.clip_end=5
 o=bpy.data.objects.new(name,d);studio.objects.link(o);o.location=pos;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();return o
camera('Cam_faces',(0,-.008,.19),(0,0,.011),.065)
camera('Cam_wrist',(.095,-.13,.145),(0,0,.027),.109)
camera('Cam_neck',(0,-.15,.42),(0,.086,.004),.315)
for i,(pos,energy,size) in enumerate([((.16,-.16,.28),8,.2),((-.16,.03,.22),5,.16),((.03,.28,.24),7,.17)]):
 d=bpy.data.lights.new('Gallery softbox '+str(i),'AREA');d.energy=energy;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(d.name,d);studio.objects.link(o);o.location=pos;o.rotation_euler=(Vector((0,.065,0))-o.location).to_track_quat('-Z','Y').to_euler()
s.world=bpy.data.worlds.new('Gallery world');s.world.use_nodes=True;s.world.node_tree.nodes['Background'].inputs[0].default_value=(.65,.65,.65,1);s.world.node_tree.nodes['Background'].inputs[1].default_value=.35
s.render.engine='CYCLES';s.cycles.samples=40;s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.045;s.cycles.adaptive_min_samples=8
s.cycles.max_bounces=8;s.cycles.transmission_bounces=6;s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast';s.view_settings.exposure=-2.3
s.render.resolution_x=1400;s.render.resolution_y=1000;s.render.resolution_percentage=100
for c in bpy.data.collections:
 if c!=studio:c.hide_render=c.name!=variants[0]['id'];c.hide_viewport=c.hide_render
s.camera=bpy.data.objects['Cam_faces'];bpy.context.view_layer.update()
for a in bpy.context.screen.areas if bpy.context.screen else []:
 if a.type=='VIEW_3D':a.spaces.active.region_3d.view_perspective='CAMERA'
for path in sorted((R/'src').glob('*.py')):bpy.data.texts.load(str(path))
s['library_scope']='8 printed covers, 6 empty wrist accessories, 4 empty necklace accessories; design studies only'
s['canonical_source_sha256']=hashlib.sha256((R.parent/'models/lumoband-v2.blend').read_bytes()).hexdigest()
(R/'data/variants.json').write_text(json.dumps(variants,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
bpy.ops.wm.save_as_mainfile(filepath=str(R/'models/lumoband-v2-mat-hoa-phu-kien.blend'))
print('STUDIES_BUILT',len(variants),flush=True)
