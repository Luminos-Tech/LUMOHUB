"""Closed silicone strap: adjustment stud, pass-through slot and tucked tail."""
from geometry import *
HOLES=[104+9*i for i in range(13)]
STUD_ANGLE=185
SLOT_ANGLE=217

def path(degrees):
 t=math.radians(degrees)
 return Vector((35*math.sin(t),0,32.2+26*math.cos(t))),Vector((math.sin(t)/35,0,math.cos(t)/26)).normalized()

def smooth(a):
 a=max(0,min(1,a));return a*a*(3-2*a)

def center(deg,kind):
 p,no=path(deg)
 offset=0
 if kind=='long':offset=2.45*smooth((deg-105)/65)-4.75*smooth((deg-211)/12)
 return p+no*offset

def frame(deg,kind):
 p=center(deg,kind);u=(center(deg+.03,kind)-center(deg-.03,kind)).normalized()
 return p,u,u.cross(Vector((0,1,0))).normalized()

def section(half,height,r=.52):
 r=min(r,half*.8,height*.9);pts=[]
 for cy,ch,angle in [(half-r,height-r,0),(-half+r,height-r,90),(-half+r,-height+r,180),(half-r,-height+r,270)]:
  for i in range(8):
   a=math.radians(angle+i*90/7);pts.append((cy+r*math.cos(a),ch+r*math.sin(a)))
 return pts

def strap(name,c,soft,lining,start,end,kind):
 n=360;vs=[];fs=[];arc=0;last=None
 samples=[frame(start+(end-start)*i/n,kind)[0] for i in range(n+1)]
 length=sum((b-a).length for a,b in zip(samples,samples[1:]))
 for i in range(n+1):
  f=i/n;deg=start+(end-start)*f;pos,u,no=frame(deg,kind)
  if last is not None:arc+=(pos-last).length
  last=pos
  half=9-(1.3 if kind=='long' else .4)*smooth(f)
  if kind=='short':half+=1.35*math.exp(-((deg-SLOT_ANGLE)/16)**2)
  if length-arc<6:
   q=1-(length-arc)/6;half=max(.12,half*math.sqrt(max(0,1-q*q)))
  for y,h in section(half,.9):vs.append(pos+Vector((0,y,0))+no*h)
 for i in range(n):
  for j in range(32):k=(j+1)%32;fs.append((32*i+j,32*i+k,32*(i+1)+k,32*(i+1)+j))
 fs.extend([tuple(reversed(range(32))),tuple(range(32*n,32*n+32))])
 o=mesh(name,vs,fs,c,soft);o.data.materials.append(lining)
 for f in o.data.polygons:
  if len(f.vertices)==4 and f.index%32 in range(16,24):f.material_index=1
 o['construction']='Proposed molded silicone, rounded edges; grade and hardness not selected'
 o['centerline_length_mm']=round(length,2)
 return o

def wrist_straps(c,soft,stud_material,lining):
 long=strap('B09_Long_Silicone_Strap_13_Holes',c,soft,lining,58,235,'long')
 for degrees in HOLES:
  pos,u,no=frame(degrees,'long');tool=cylinder('Adjustment hole',1.4,6,pos,c)
  tool.rotation_euler=no.to_track_quat('Z','Y').to_euler();boolean(long,tool)
 short=strap('B10_Short_Silicone_Strap_Tail_Slot',c,soft,lining,302,175,'short')
 pos,u,no=frame(SLOT_ANGLE,'short');v=Vector((0,1,0))
 tool=cube('Rounded tail pass-through slot',(6.5,16.6,8),(0,0,0),c,None,1.1)
 tool.matrix_world=Matrix.Translation(pos)@Matrix((u,v,no)).transposed().to_4x4();boolean(short,tool)
 short['closure']='Molded pass-through window; long tail goes to inner side through slot'
 pos,u,no=frame(STUD_ANGLE,'short')
 pin=profile('B11_PA_Mushroom_Closure_Stud',[(0,0,-.9),(2.35,2.35,-.9),(2.35,2.35,-.45),(1.2,1.2,-.45),(1.2,1.2,2.5),(1.75,1.75,2.7),(1.75,1.75,3.1),(1.4,1.4,3.35),(0,0,3.35)],c,stud_material,2,96)
 pin.location=pos+no*.9;pin.rotation_euler=no.to_track_quat('Z','Y').to_euler()
 pin['material_target']='PA closure proposal; not a measured Xiaomi part'
 long['selected_hole_angle']=STUD_ANGLE;long['tail_tucked']=True
 return [long,short,pin]
