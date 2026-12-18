"""Clear wrap cases, an open pin-buckle strap and a detailed necklace."""
from geometry import *
from wrist import wrist_straps
SX=52/39;SY=28.6/31

def wrap_case(name,c,clear):
 sections=[(20.5,16.5,-1),(21.7,17.7,.4),(21.7,17.7,8.7),(21.3,17.3,9.7),(19,15,9.7),(18.85,14.85,8.65),(19.6,15.6,7.7),(19.7,15.7,0),(17.3,14.5,0),(17.3,14.5,-1)]
 return profile(name,[(x*SX,y*SY,z) for x,y,z in sections],c,clear)

def wrist_case(c,clear):
 o=wrap_case('B07_Clear_Wrist_Wrap_Case',c,clear)
 for sign in [-1,1]:
  vs=[];fs=[];sections=[(24,8.0,7.2,1.7),(26.2,9,6.8,1.7),(28.3,9.5,6.3,1.35),(31,9.5,4.0,1.05),(33.0,9.5,2.4,.95)]
  for x,w,z,t in sections:vs.extend((sign*x,y,z+zz) for y,zz in contour(w,t,64,2.8))
  for j in range(len(sections)-1):
   for i in range(64):k=(i+1)%64;fs.append((j*64+i,j*64+k,(j+1)*64+k,(j+1)*64+i))
  fs.extend([tuple(reversed(range(64))),tuple(range(256,320))])
  wing=mesh('Clear flexible strap transition',vs,fs,c,clear);boolean(o,wing,'UNION')
 return o

def neck_case(c,clear):
 o=wrap_case('B08_Clear_Neck_Wrap_Case',c,clear)
 for sign in [-1,1]:
  bail=profile('Clear integrated jewelry eye',[(4.8,3.2,1),(4.8,3.2,4),(2.8,1.6,4),(2.8,1.6,1)],c,clear,2)
  bail.location.x=sign*30.7;boolean(o,bail,'UNION')
 return o

def oval_link(name,center,c,mat,rx=2.15,ry=1.4,wire=.34,tilt=0,angle=0):
 rot=Matrix.Rotation(angle,3,'Z')@Matrix.Rotation(tilt,3,'X');center=Vector(center)
 pts=[center+rot@Vector((rx*math.cos(i*math.tau/20),ry*math.sin(i*math.tau/20),0)) for i in range(20)]
 return curve(name,pts,wire,c,mat,True)

def necklace(c,steel):
 pieces=[]
 # Coordinates are local to the vertical pendant on the studio surface.
 for y in [-34,34]:pieces.append(oval_link('B14_Pendant_Jump_Ring',(0,y,4.0),c,steel,2.5,2.5,.43,math.pi/2))
 for y in [-38.2,38.2]:pieces.append(oval_link('Pendant connector ring',(0,y,4.8),c,steel,2.6,2.6,.43))
 paths=[[(0,40),(-22,73),(-39,112),(-42,156),(-33,198),(0,219)],[(0,40),(23,73),(39,111),(43,156),(37,197),(0,219)]]
 for branch,pts in enumerate(paths):
  path=[]
  for a,b in zip(pts,pts[1:]):
   a=Vector(a);b=Vector(b);n=max(1,round((b-a).length/3.75))
   for i in range(n):path.append(a.lerp(b,i/n))
  if branch==0:pieces.append(curve('Fine continuous beaded backbone',[(x,y,3) for x,y in pts],.18,c,steel))
  for i,p in enumerate(path):
   nxt=Vector(path[min(len(path)-1,i+1)]);delta=nxt-p
   angle=math.atan2(delta.y,delta.x)
   if branch==0:
    if i%2==0:
     bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.95,location=(p.x,p.y,3.0))
     o=relink(bpy.context.object,'B15_Polished_Hollow_Bead_Envelope',c,steel)
     for f in o.data.polygons:f.use_smooth=True
     pieces.append(o)
    else:pieces.append(oval_link('Fine bead connector',(p.x,p.y,3.0),c,steel,2.6,.7,.25,math.pi/3,angle))
   else:
    pieces.append(oval_link('B16_Interlocking_Chain_Link',(p.x,p.y,3.0),c,steel,2.25,1.3,.34,(i%2)*math.pi/2,angle))
 # Rear clasp, lever, extension chain and a small terminal tag.
 pieces.append(oval_link('B17_Lobster_Clasp_Body',(0,221,3.2),c,steel,4.5,2.5,.75,0,math.pi/2))
 pieces.append(curve('Clasp spring gate',[(-2.3,220,3.3),(-2.2,223,3.3),(-.8,224,3.3)],.4,c,steel))
 pieces.append(cube('Clasp release lever',(1.0,3,.7),(-3.2,221.5,3.3),c,steel,.25))
 for i in range(6):pieces.append(oval_link('Rear adjustment extender',(0,228+i*3.8,3),c,steel,2.1,1.25,.32,i%2*math.pi/2,math.pi/2))
 # The short drop is decorative; the capsule stays inside its elastic wrap.
 for i in range(8):pieces.append(oval_link('B18_Pendant_Drop_Chain',(0,-42.6-i*3.8,3.0),c,steel,2.15,1.25,.34,i%2*math.pi/2,math.pi/2))
 pieces.append(oval_link('Terminal drop attachment ring',(0,-72.4,3.0),c,steel,1.6,1.0,.3,0,math.pi/2))
 drop=profile('B19_Polished_Teardrop_Terminal',[(0,0,0),(1.6,1.6,.8),(2.15,2.15,3.4),(1.45,1.45,6.2),(0,0,8.2)],c,steel,2,64)
 drop.rotation_euler.x=math.pi/2;drop.location=(0,-73,2.2);pieces.append(drop)
 return pieces
