"""Six accessory studies; none contains an electronic Band core."""
from jewelry import *
from wrist import wrist_straps

def silicone(c,m):
 return wrist_straps(c,m['silicone'],m['pin'],m['lining'])

def textile(c,m):
 fabric=m['fabric'];weave(fabric,110,.5)
 ribbon('Woven textile long strap',58,182,18,1.5,c,fabric)
 ribbon('Woven textile short strap',302,181,18,1.5,c,fabric)
 ribbon('Folded hook and loop return',184,248,17,1.1,c,m['hook'],2.1)
 buckle('Rounded textile return loop',182,1.5,c,m['steel'],19)
 # Parallel raised knitted loops, following the strap instead of a rigid plastic slab.
 for start,end,off in [(62,178,.84),(298,188,.84),(188,246,2.72)]:
  for i in range(int(abs(end-start)/3)):
   deg=start+(end-start)*i/max(1,int(abs(end-start)/3)-1);p,t,no=tangent(deg)
   curve('Knitted transverse rib',[p+Vector((0,-7.6,0))+no*off,p+Vector((0,0,0))+no*(off+.18),p+Vector((0,7.6,0))+no*off],.27,c,fabric)
 for y in [-8.1,8.1]:
  arc_line('Woven selvedge',59,181,y,.8,c,m['thread'],.18)
  arc_line('Folded return selvedge',185,247,y,2.72,c,m['thread'],.18)
 frame_cube('Rounded fabric pull tab',246,(5,17,1.7),2.3,c,fabric,1)

def pearls(c,m):
 for side,(a,b) in enumerate([(63,167),(297,193)]):
  pts=[]
  for i in range(9):
   deg=a+(b-a)*i/8;p,no=path(deg);pts.append(p)
   bead('Warm ivory pearl bracelet bead',p,2.85,c,m['pearl'])
   if i in [2,5]:
    q,_=path(a+(b-a)*(i+.5)/8);floral_spacer(q,c,m['steel'],2.3)
  curve('Flexible bead string',pts,.28,c,m['steel'])
 for sign in [-1,1]:
  curve('End eyelet to clear wrap',[(sign*33,0,42.1),(sign*33.8,0,44),(sign*31.2,0,44.5)],.65,c,m['steel'])
 p,no=path(180)
 # Clasp is placed across the bracelet opening, with a visible lever and receiver.
 o=oval_link('Bracelet lobster clasp',p,c,m['steel'],4.8,2,.65,math.pi/2)
 curve('Bracelet clasp spring gate',[(-4,0,7.2),(0,0,8.1),(3,0,7.4)],.4,c,m['steel'])
 frame_cube('Bracelet clasp lever',181,(2.2,1.2,1.0),1.8,c,m['steel'],.3)
 oval_link('Bracelet clasp receiver',(-6.6,0,6.8),c,m['steel'],2,1.8,.45,math.pi/2)

def leather(c,m):
 ribbon('Leather perforated half',58,168,18,1.9,c,m['leather'])
 ribbon('Leather buckle half',302,192,18,1.9,c,m['leather'])
 buckle('Stainless tang buckle',183,1.6,c,m['steel'],19)
 p,t,no=tangent(183);curve('Buckle tang',[p-3*t+no*1.5,p+4*t+no*2],.45,c,m['steel'])
 for a,b in [(60,165),(300,194)]:
  for y in [-7.5,7.5]:
   for i in range(int(abs(b-a)/3)):
    d=a+(b-a)*i/max(1,int(abs(b-a)/3)-1);p,t,no=tangent(d)
    curve('Saddle stitch',[p+Vector((0,y,0))+no*1.01-t*.52,p+Vector((0,y,0))+no*1.01+t*.52],.11,c,m['thread'])
 # These are true through holes in the leather half.
 strap=next(o for o in c.objects if o.name.startswith('Leather perforated half'))
 for deg in [117,125,133,141,149,157]:
  p,no=path(deg);tool=cylinder('Leather adjustment punch',1.05,6,p,c);tool.rotation_euler=no.to_track_quat('Z','Y').to_euler();boolean(strap,tool)
 for deg in [202,215]:buckle('Leather keeper loop',deg,1.2,c,m['leather'],18.7)

def milanese(c,m):
 weave(m['mesh'],230,.7)
 ribbon('Flexible stainless Milanese mesh',58,302,18,.8,c,m['mesh'])
 ribbon('Overlap magnetic mesh return',184,225,17.5,.8,c,m['mesh'],1.6)
 for y in [-8.7,8.7]:arc_line('Rounded rolled mesh selvage',58,302,y,.55,c,m['steel'],.22)
 # Fine diagonal wire contours remain visible in the macro render.
 for i in range(160):
  deg=60+i*1.5;p,t,no=tangent(deg)
  curve('Milanese diagonal wire', [p+Vector((0,-8.5,0))+no*.47-t*.35,p+Vector((0,0,0))+no*.48,p+Vector((0,8.5,0))+no*.47+t*.35],.09,c,m['steel'])
 frame_cube('Magnetic closure plate',207,(11,18.5,2.1),2.8,c,m['steel'],1.6)
 frame_cube('Magnetic plate inset',207,(7.5,14,.25),3.98,c,m['mesh'],1)

def links(c,m):
 for i in range(27):
  deg=62+i*8.3
  if 167<deg<195:continue
  for y,w,mat in [(0,9,m['brushed']),(-6.7,4,m['steel']),(6.7,4,m['steel'])]:
   o=frame_cube('Articulated stainless bracelet link',deg,(4.0,w,2.5),0,c,mat,.5);o.location.y=y
  p,t,no=tangent(deg)
  for sign in [-1,1]:
   pin=cylinder('Link hinge pin cap',.55,.23,p+Vector((0,sign*8.85,0)),c,m['steel']);pin.rotation_euler.x=math.pi/2
 frame_cube('Folding clasp upper cover',182,(15,18,2.4),.8,c,m['brushed'],1.3)
 frame_cube('Clasp safety fold leaf',182,(8,16,1.1),2.4,c,m['steel'],.8)
 for d in [169,194]:frame_cube('Fold hinge',d,(2,17,2.5),.2,c,m['steel'],.7)
 for y in [-9.3,9.3]:
  p,no=path(182);bead('Push button clasp release',p+Vector((0,y,0))+no,.9,c,m['steel'])

WRIST=[
 ('silicone-khoa-chot-op-trong','Silicone · khóa chốt',silicone),
 ('vai-det-khoa-dan-op-trong','Vải dệt · khóa dán',textile),
 ('chuoi-ngoc-trai-khoa-cang-cua-op-trong','Chuỗi ngọc trai · khóa càng cua',pearls),
 ('da-khoa-kim-op-trong','Da · khóa kim',leather),
 ('luoi-thep-khoa-nam-cham-op-trong','Lưới thép · khóa nam châm',milanese),
 ('mat-xich-thep-khoa-gap-op-trong','Mắt xích thép · khóa gập',links)]
