"""Original botanical drawings, in face coordinates (u across, v along)."""
import math, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
from geometry import mesh
from floral import sample

class Drawing:
 def __init__(self,c,ink,wash,green):
  self.c,self.ink,self.wash,self.green=c,ink,wash,green;self.index=0
 def xyz(self,p,lift=0):
  x,y=p[1],-p[0];r=abs(x/25.6)**2.5+abs(y/(15.2*28.6/31))**2.5
  return (x,y,12.65-.65*r**.8/.94**2+.035+self.index*.0002+lift)
 def line(self,pts,width=.13,mat=None):
  pts=sample(pts,10);vs=[];fs=[]
  for i,p in enumerate(pts):
   t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized();n=Vector((-t.y,t.x))*width/2
   vs.extend([self.xyz(p-n,.0001),self.xyz(p+n,.0001)])
   if i:j=len(vs)-4;fs.append((j,j+1,j+3,j+2))
  self.index+=1;return mesh('Printed contour %03d'%self.index,vs,fs,self.c,mat or self.ink,False)
 def fill(self,pts,mat=None):
  pts=sample(pts+[pts[0]],7)[:-1];v=[Vector((p.x,p.y,0)) for p in pts]
  tri=tessellate_polygon([v]);lookup={tuple(p):i for i,p in enumerate(v)}
  indices=[[p if isinstance(p,int) else lookup[tuple(p)] for p in t] for t in tri]
  self.index+=1;vs=[];fs=[]
  # Subdivide the wash so its interior follows the shallow molded dome too.
  def conform(a,b,c,level=0):
   if max((a-b).length,(a-c).length,(b-c).length)>1.5 and level<4:
    ab=(a+b)/2;ac=(a+c)/2;bc=(b+c)/2
    for t in [(a,ab,ac),(ab,b,bc),(ac,bc,c),(ab,bc,ac)]:conform(*t,level+1)
   else:
    j=len(vs);vs.extend([self.xyz(a),self.xyz(b),self.xyz(c)]);fs.append((j,j+1,j+2))
  for a,b,c in indices:conform(v[a],v[b],v[c])
  return mesh('Printed petal wash %03d'%self.index,vs,fs,self.c,mat or self.wash,False)
 def petal(self,center,angle,length,width,ruffle=0,vein=True):
  u=Vector((math.cos(angle),math.sin(angle)));n=Vector((-u.y,u.x));b=Vector(center)
  pts=[]
  for i in range(37):
   t=math.tau*i/36;along=(1-math.cos(t))*length/2
   across=math.sin(t)*width/2*(1+ruffle*math.sin(5*t))
   pts.append(tuple(b+u*along+n*across))
  self.fill(pts[:-1]);self.line(pts,.12)
  if vein:self.line([b,b+u*length*.45+n*width*.08,b+u*length*.83],.065)
 def leaf(self,a,b,w=1.4,lobed=False):
  a,b=Vector(a),Vector(b);u=b-a;n=Vector((-u.y,u.x)).normalized();pts=[]
  for i in range(25):
   t=i/24;f=math.sin(math.pi*t)*w*(1+(.22*math.sin(t*7*math.pi) if lobed else 0));pts.append(tuple(a+u*t+n*f))
  for i in range(24,-1,-1):
   t=i/24;f=math.sin(math.pi*t)*w*(1+(.22*math.sin(t*7*math.pi) if lobed else 0));pts.append(tuple(a+u*t-n*f))
  self.fill(pts[:-1],self.green);self.line(pts,.105);self.line([a,a+u*.5,b],.075)
 def ring(self,c,rx,ry,mat=None,width=.12):
  self.line([(c[0]+rx*math.cos(i*math.tau/40),c[1]+ry*math.sin(i*math.tau/40)) for i in range(41)],width,mat)

def lotus(d):
 d.line([(0,-19),(.7,-12),(1,-3),(0,7)],.18,d.green)
 d.line([(.7,-12),(-3,-9),(-5,-5)],.13,d.green)
 leaf=[(-5+3.6*math.cos(i*math.tau/40),-5+2.7*math.sin(i*math.tau/40)) for i in range(40)]
 d.fill(leaf,d.green);d.line(leaf+[leaf[0]],.11)
 for i in range(9):
  a=math.tau*i/9;d.line([(-5,-5),(-5+3.3*math.cos(a),-5+2.5*math.sin(a))],.065)
 d.line([(1,-5),(5,-1),(6,4)],.14,d.green);d.petal((6,4),1.7,5,2.5)
 def pointed(a,l,w,base):
  b=Vector(base);u=Vector((math.cos(a),math.sin(a)));n=Vector((-u.y,u.x))
  pts=[b,b+u*l*.35+n*w*.45,b+u*l*.7+n*w*.35,b+u*l,b+u*l*.7-n*w*.35,b+u*l*.35-n*w*.45,b]
  d.fill([tuple(p) for p in pts[:-1]]);d.line(pts,.13);d.line([b,b+u*l*.5,b+u*l*.89],.065)
 for a,l,w in [(2.7,9,4),(2.3,9.7,4),(1.9,10,4),(1.3,10,4),(.85,9.5,4),(.4,8.5,4)]:pointed(a,l,w,(0,6.5))
 for a,l in [(3,7.2),(2.6,6),(2,6),(1.35,6.7),(.7,6.2),(.15,7.5)]:pointed(a,l,3.8,(0,6))
 d.ring((0,7),1.8,.65,width=.14)
 for x in [-1,-.3,.4,1.1]:d.ring((x,7),.11,.1,width=.07)

def daisy(d,kind):
 sunflower=kind=='sunflower';c=(-1,9.5);r=2.8 if sunflower else 1.65
 d.line([(1,-19),(1.4,-11),(0,-3),c],.2,d.green)
 d.leaf((1,-12),(-8,-5),1.9,sunflower);d.leaf((.6,-6),(7,1),1.8,sunflower)
 if not sunflower:
  d.leaf((1,-18),(7,-9),1.0,True);d.leaf((1,-18),(-7,-12),1.2,True)
 for layer in range(1 if sunflower else 2):
  n=18 if sunflower else 30
  for i in range(n):
   a=math.tau*(i+layer*.48)/n
   d.petal((c[0]+r*.8*math.cos(a),c[1]+r*.8*math.sin(a)),a,5.8-layer*1.1,1.9 if sunflower else .95,vein=False)
 # Seed discs are original phyllotaxis marks, not a luminous indicator.
 disc=[(c[0]+r*math.cos(i*math.tau/40),c[1]+r*math.sin(i*math.tau/40)) for i in range(40)]
 d.fill(disc,d.ink);d.ring(c,r,r,width=.18)
 for i in range(67 if sunflower else 33):
  rr=r*.9*math.sqrt((i+.5)/(67 if sunflower else 33));a=i*2.399963
  d.ring((c[0]+rr*math.cos(a),c[1]+rr*math.sin(a)),.1,.13,d.wash,.08)

def peony(d):
 d.line([(0,-19),(.5,-10),(-1,0),(0,8)],.17,d.green)
 for a,b,w in [((.4,-10),(-7,-4),1.6),((.4,-10),(-3,-2),1.5),((.4,-10),(-8,-9),1.4),((-1,-3),(7,0),1.6),((-1,-3),(4,4),1.4)]:d.leaf(a,b,w,True)
 d.line([(-.2,-2),(5,3),(6,7)],.13,d.green);d.petal((6,7),1.5,4,2.8, .16)
 for layer,(r,l,w,n) in enumerate([(2,7.8,5,11),(1,6,4.3,10),(0,4,3.3,9)]):
  for i in range(n):
   a=math.tau*(i+layer*.35)/n;d.petal((r*math.cos(a)-1,r*math.sin(a)+10),a,l,w,.17,layer<2)

def lavender(d):
 for base,tip in [((0,-19),(-5,11)),((0,-18),(1,19)),((1,-18),(6,8))]:
  a,b=Vector(base),Vector(tip);d.line([a,a.lerp(b,.4)+Vector((1,0)),b],.16,d.green)
  for t in [.22,.39,.54]:
   p=a.lerp(b,t);d.leaf(p,p+Vector((-2.5,4)),.3);d.leaf(p,p+Vector((2.2,3)),.3)
  for i in range(7):
   p=b-Vector((0,i*1.12));scale=1-i*.045
   for sign in [-1,1]:d.petal(p,math.pi/2+sign*.95,2.0*scale,1.2*scale,vein=False)

def tulip(d):
 for c,b in [((-3,10),(0,-19)),((5,3),(0,-18))]:
  d.line([b,(c[0]*.6,-5),(c[0],c[1]-2)],.18,d.green)
  u,v=c;s=1 if u<0 else .8
  def p(x,y):return (u+x*s,v+y*s)
  cup=[p(0,-3),p(-2.5,-1.8),p(-3.4,1.1),p(-3.7,5),p(-1.1,3.4),p(0,6),p(1.6,3.4),p(3.5,5),p(3.1,1),p(2,-1.6),p(0,-3)]
  d.fill(cup[:-1]);d.line(cup,.15)
  d.line([p(0,-3),p(-.5,0),p(-1.2,3.4)],.1);d.line([p(0,-3),p(1.2,0),p(1.6,3.4)],.1)
 d.leaf((0,-18),(-8,2),1.2);d.leaf((0,-16),(8,-2),1.6);d.leaf((0,-17),(-4,-5),.7)

def hydrangea(d):
 d.line([(0,-19),(.7,-9),(0,0),(0,8)],.18,d.green)
 d.leaf((.7,-10),(-7,-2),2.2,True);d.leaf((.4,-5),(8,1),2.1,True)
 centers=[(-5,8),(-2,5),(2,5),(5,8),(-6,12),(-2.8,10),(.8,9),(4,12),(-3,14),(0,14),(2.5,16),(-.5,17)]
 for j,c in enumerate(centers):
  for i in range(4):d.petal(c,math.tau*i/4+j*.24,2.5,2,vein=False)
  d.ring(c,.3,.3,width=.12)

def chrysanthemum(d):
 d.line([(0,-19),(1,-10),(-.5,-1),(-1,9)],.18,d.green)
 d.leaf((1,-11),(-7,-5),1.4,True);d.leaf((.3,-4),(7,0),1.7,True)
 for layer in range(3):
  n=27-layer*4
  for i in range(n):
   a=math.tau*(i+layer*.4)/n;r=2-layer*.8
   d.petal((-1+r*math.cos(a),9+r*math.sin(a)),a,7-layer*1.8,1.1-layer*.12,.06,False)
 d.ring((-1,9),.6,.6,width=.12)

FLOWERS=[
 ('hoa-sen-trang-nga','Hoa sen','F9F8F4','886A76','E7CBD3','8B9D86',lotus),
 ('hoa-huong-duong-vang-pastel','Hoa hướng dương','FCE89C','9B6B28','F6D978','8F9973',lambda d:daisy(d,'sunflower')),
 ('hoa-dong-tien-san-ho-pastel','Hoa đồng tiền','F8B6A8','995D51','FAD1C8','6F8869',lambda d:daisy(d,'gerbera')),
 ('hoa-mau-don-hong-phan','Hoa mẫu đơn','F5C6D6','8E5C72','FBE4ED','77886E',peony),
 ('hoa-oai-huong-tim-nhat','Hoa oải hương','DCD3EC','75658B','C2AFD8','7D8B76',lavender),
 ('hoa-tulip-vang-bo','Hoa tulip','FDF1B8','9A7650','F9E5A1','89916C',tulip),
 ('hoa-cam-tu-cau-xanh-troi','Hoa cẩm tú cầu','CFE2F3','5F7D9B','EAF3FA','7C937B',hydrangea),
 ('hoa-cuc-vang-kem','Hoa cúc','FAF0BE','967844','F9EBC0','839177',chrysanthemum)]
