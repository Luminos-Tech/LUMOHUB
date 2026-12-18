"""Fine printed lily artwork, conformed to the front cover without emission."""
from geometry import *

def sample(points,steps=14):
 p=[Vector(v) for v in points];out=[]
 for i in range(len(p)-1):
  a=p[max(0,i-1)];b=p[i];c=p[i+1];d=p[min(len(p)-1,i+2)]
  for k in range(steps):
   t=k/steps;out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
 out.append(p[-1]);return out

def lily_print(c,ink,height):
 # Coordinates are a small botanical drawing: u across the face, v along it.
 paths=[
  ([(0,-19),(1.5,-16),(1.7,-12),(1.2,-8),(1.6,-3),(1.0,2),(.5,6),(0,10)],.12),
  ([(0,10),(-3,13.8),(-7,15.0),(-9.8,13.2),(-6.8,12.3),(-3,10.8),(0,10)],.13),
  ([(0,10),(1.7,14.2),(5.5,16.1),(8.2,15.8),(6.1,13.5),(4.5,11.0),(0,10)],.13),
  ([(0,10),(3.5,12),(7.5,12),(9.5,9.3),(8.0,7.4),(7.2,9.5),(3.6,10.4),(0,10)],.12),
  ([(0,10),(-3.5,10.5),(-7.8,9.1),(-8.4,5.7),(-7.4,4.7),(-4.9,7.6),(-2.3,9),(0,10)],.13),
  ([(0,10),(3.2,9.2),(4.9,7.4),(3.5,4.9),(1.8,6.4),(.7,8.4),(0,10)],.13),
  ([(0,10),(-1.6,8.9),(-2.7,6.6),(-1.8,5.2),(.1,6.5),(.7,8.4)],.10),
  ([(-.5,10.3),(-2.8,12),(-6.5,13.4),(-8.4,13.4)],.06),
  ([(-1,10.3),(-3.1,11.1),(-5.8,11.6)],.065),
  ([(.6,10.6),(2.7,13.2),(6.4,15.3)],.065),
  ([(.7,10.2),(3.1,11.3),(6.8,11.5),(8.4,9.2)],.065),
  ([(-.7,9.7),(-3.3,9.4),(-6.3,7.3),(-7.3,5.8)],.065),
  ([(.5,9.7),(2.7,8.7),(3.8,7.0),(3.3,5.8)],.065),
 ]
 # Alternating long leaves follow the narrow capsule instead of filling its rim.
 leaves=[[(1.4,-13),(-1,-10),(-5.9,-9),(-2.7,-11),(1.4,-13)],
         [(1.5,-9),(4,-4.5),(8.7,-4),(5.2,-6.1),(1.5,-9)],
         [(1.3,-5),(-1.8,-.9),(-7.2,.0),(-3.3,-2.3),(1.3,-5)],
         [(1.5,-1),(4.2,3.3),(8.6,4.1),(5.1,1.7),(1.5,-1)],
         [(.8,3.6),(-1.5,6),(-5.0,6.5),(-1.8,4.7),(.8,3.6)]]
 for leaf in leaves:
  paths.append((leaf,.105));paths.append(([leaf[0],((leaf[1][0]+leaf[3][0])/2,(leaf[1][1]+leaf[3][1])/2),leaf[2]],.055))
 for points in [[(0,10),(-.7,14),(-2.9,19)],[(0,10),(.1,15),(.3,21)],[(0,10),(1.2,14.1),(2.6,19.5)],[(0,10),(-1.7,13.8),(-4.1,17.7)]]:
  paths.append((points,.07));u,v=points[-1];paths.append(([(u-.12,v-.3),(u-.19,v+.1),(u,v+.45),(u+.13,v+.06),(u-.12,v-.3)],.085))
 vs=[];fs=[]
 for points,width in paths:
  width*=1.18
  pts=sample(points)
  for i,p in enumerate(pts):
   tangent=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized();side=Vector((-tangent.y,tangent.x))*width/2
   for q in [p-side,p+side]:
    x,y=q.y,-q.x;z=height(Vector((x,y,0)))+.007;vs.append((x,y,z))
   if i:
    j=len(vs)-4;fs.append((j,j+1,j+3,j+2))
 art=mesh('B40_Printed_Lily_Linework',vs,fs,c,ink,smooth=False)
 art['process']='Surface print/decal concept; not engraved, not a light guide'
 art['emission']=False;art['nominal_stroke_mm']='0.055 to0.13'
 return art
