"""Separate coin-operated battery hatch with radial O-ring gland & bayonet lugs."""
from geometry import *
CX=-2.5

def sector(name,r0,r1,a0,a1,z0,z1,c,mat):
 n=40;angles=[math.radians(a0+(a1-a0)*i/n) for i in range(n+1)]
 outline=[(CX+r*math.cos(a),r*math.sin(a)) for r,aa in [(r1,angles),(r0,list(reversed(angles)))] for a in aa]
 count=len(outline);vs=[(x,y,z) for z in [z0,z1] for x,y in outline]
 fs=[tuple(reversed(range(count))),tuple(range(count,2*count))]
 for i in range(count):k=(i+1)%count;fs.append((i,k,k+count,i+count))
 return mesh(name,vs,fs,c,mat)

def oring_torus(name,r_major,r_minor,z_mid,cx,c,mat,seg_u=96,seg_v=28):
 vs=[];fs=[]
 for i in range(seg_u):
  phi=math.tau*i/seg_u;cp,sp=math.cos(phi),math.sin(phi)
  for j in range(seg_v):
   th=math.tau*j/seg_v;rc=r_major+r_minor*math.cos(th);zc=z_mid+r_minor*math.sin(th)
   vs.append((cx+rc*cp,rc*sp,zc))
 for i in range(seg_u):
  ni=(i+1)%seg_u
  for j in range(seg_v):
   nj=(j+1)%seg_v
   fs.append((i*seg_v+j,ni*seg_v+j,ni*seg_v+nj,i*seg_v+nj))
 return mesh(name,vs,fs,c,mat)

def label(name,body,xy,z,c,mat,size=1.5):
 bpy.ops.object.text_add(location=(*xy,z),rotation=(math.pi,0,0));o=bpy.context.object
 o.data.body=body;o.data.size=size;o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.extrude=.005
 bpy.ops.object.convert(target='MESH');return relink(bpy.context.object,name,c,mat)

def battery_access(back,c,polymer,seal,mark):
 boolean(back,cylinder('CR2450 access passage',12.6,6,(CX,0,1),c))
 boolean(back,cylinder('Hatch flange counterbore',13.45,3.7,(CX,0,-1.15),c))
 # Lug entry slots and thickened retaining rails + gentle click-detent bumps
 for side in [0,180]:
  boolean(back,sector('Bayonet entry slot',12.2,13.4,side-38,side-22,-2,2.55,c,None))
  rail=sector('Bayonet retention rail',12.6,13.9,side-22,side+9,2.55,3.30,c,polymer)
  detent=sector('Bayonet detent ridge',12.75,13.5,side+1,side+3,2.48,2.60,c,polymer)
  boolean(rail,detent,'UNION')
  for a in [side-22,side+9]:
   post=sector('Bayonet end support',13.25,14.2,a-2,a+2,1,3.30,c,polymer);boolean(rail,post,'UNION')
  boolean(back,rail,'UNION')
  stop=sector('Bayonet closed stop',12.6,13.9,side+9,side+13,1.2,3.30,c,polymer);boolean(back,stop,'UNION')
 boolean(back,cube('Plastic tool lift relief',(2.2,2.8,4),(CX+12.15,0,1),c,None,.7))

 # Contoured hatch cap with machined radial O-ring gland (R11.68..12.45, Z0.50..1.45) & 1.05mm thick bayonet lugs!
 cap=profile('B24_Coin_Turn_Battery_Hatch',[
  (0,0,-.8),(12.65,12.65,-.8),(12.95,12.95,-.72),(13.2,13.2,-.51),(13.35,13.35,-.22),
  (13.35,13.35,.50),(11.68,11.68,.50),(11.68,11.68,1.45),(12.50,12.50,1.45),
  (12.50,12.50,2.45),(12.35,12.35,2.45),(12.35,12.35,1.50),(0,0,1.50)
 ],c,polymer,2)
 cap.location.x=CX
 for side in [0,180]:boolean(cap,sector('Bayonet cap lug',12.35,13.25,side-7,side+7,1.40,2.45,c,polymer),'UNION')
 coin_slot=solid('Rounded coin slot',5,1,-1.4,-.3,c,None,4);coin_slot.location.x=CX
 bevel=coin_slot.modifiers.new('Rounded slot floor and lip','BEVEL');bevel.width=.28;bevel.segments=6
 bpy.context.view_layer.objects.active=coin_slot;bpy.ops.object.modifier_apply(modifier=bevel.name);boolean(cap,coin_slot)
 cap['opening']='Remove core from sleeve; coin turn counterclockwise about30deg then lift'
 cap['validation']='Concept bayonet with radial O-ring gland; retention, gasket compression and wear not physically tested'

 # True circular-cross-section silicone O-ring (tube Ø1.00 mm, mean R=12.18 mm, Z=0.98 mm)
 gasket=oring_torus('B25_Battery_Hatch_Gasket',12.18,0.50,0.98,CX,c,seal)
 gasket['status']='Concept Ø1.00 mm silicone O-ring in radial gland; compression & IP67 require prototype test'
 labels=[label('B26_Hatch_CR2450_Label','CR2450',(CX,5),-.81,c,mark,1.8),label('B27_Hatch_Positive_Label','+',(CX,-4.5),-.81,c,mark,2.4)]
 labels.append(label('B28_Fixed_Lock_Label','LOCK',(17,2),-.025,c,mark,1.1))
 labels.append(label('B29_Fixed_Open_Label','OPEN',(16,-4.5),-.025,c,mark,1.1))
 curve('Hatch fixed opening arrow',[(CX+15.2*math.cos(a),15.2*math.sin(a),-.04) for a in [math.radians(v) for v in range(-30,1,3)]],.09,c,mark)
 for o,z in [(back,0),(cap,-.8)]:
  custom=[(0,0,0)]*len(o.data.loops)
  for face in o.data.polygons:
   if face.normal.z<-.99 and all(abs(o.data.vertices[i].co.z-z)<1e-5 for i in face.vertices):
    for li in face.loop_indices:custom[li]=(0,0,-1)
  o.data.normals_split_custom_set(custom)
 return cap,gasket,labels
