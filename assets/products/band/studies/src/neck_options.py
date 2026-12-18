"""Four necklace designs around the same empty wrap-case interface."""
from jewelry import *

PATHS=[[(0,40,4),(-22,73,4),(-39,112,4),(-42,156,4),(-33,198,4),(-2,215,4)],
       [(0,40,4),(23,73,4),(39,111,4),(43,156,4),(37,197,4),(2,215,4)]]

def connectors(c,m,metal='steel'):
 for y in [-34,34]:oval_link('Pendant through-eye jump ring',(0,y,4),c,m[metal],2.5,2.5,.43,math.pi/2)
 for y in [-38.2,38.2]:oval_link('Pendant front connector',(0,y,4.4),c,m[metal],2.6,2.6,.43)

def finish(c,m,metal='steel',drop=7):
 connectors(c,m,metal);clasp(c,m[metal])
 chain([(0,228,4),(0,245,4)],c,m[metal],3.5,.26)
 bead('Extender terminal pearl',(0,248,4),1.3,c,m['pearl'])
 if drop:
  chain([(0,-41,4),(0,-41-drop*3.5,4)],c,m[metal],3.5,.29)
  bead('Pendant drop terminal',(0,-43-drop*3.5,4),2,c,m['pearl'])

def minimal(c,m):
 for pts in PATHS:chain(pts,c,m['steel'],3.5,.28)
 finish(c,m,drop=4)

def pearls(c,m):
 pts=samples(PATHS[0],4.4);curve('Pearl necklace cord',PATHS[0],.18,c,m['steel'])
 for i,p in enumerate(pts):
  bead('Cream crystal pearl',p,1.7,c,m['pearl'])
  if i%6==0:oval_link('Pearl silver rondelle',p,c,m['steel'],1.85,1.85,.16,math.pi/2)
 chain(PATHS[1],c,m['steel'],3.5,.3);finish(c,m,drop=8)
 bead('Large pearl drop',(0,-74,4),2.7,c,m['pearl'])

def jade(c,m):
 for pts in PATHS:
  curve('Beaded necklace backbone',pts,.18,c,m['gold'])
  for i,p in enumerate(samples(pts,4.1)):
   bead('Milky green glass stone-look bead',p,1.65,c,m['jade'])
   if i%5==0:oval_link('Champagne bead spacer',p,c,m['gold'],1.8,1.8,.22,math.pi/2)
 finish(c,m,'gold',5)
 bead('Green accent drop',(0,-63,4),2.7,c,m['jade'])

def satin(c,m):
 cord=m['satin'];weave(cord,150,.28)
 # The rear branches overlap through two sliding knot barrels.
 paths=[PATHS[0][:-1]+[(-4,218,4),(6,223,4)],PATHS[1][:-1]+[(4,218,4),(-6,223,4)]]
 for pts in paths:
  curve('Satin braided necklace cord',pts,.85,c,cord)
  # Three fine helical strands describe a cord, avoiding a plain plastic tube.
  sp=samples(pts,.6)
  for k in range(3):
   helix=[]
   for i,p in enumerate(sp):
    t=(sp[min(i+1,len(sp)-1)]-sp[max(i-1,0)]).normalized();n=Vector((-t.y,t.x,0));a=i*.8+k*math.tau/3
    helix.append(p+n*(.82*math.cos(a))+Vector((0,0,.82*math.sin(a))))
   curve('Fine braided satin strand',helix,.12,c,m['thread'])
 for x in [-5,5]:
  for j in range(6):oval_link('Sliding cord knot wrap',(x,211+j*.85,4),c,cord,1.8,1.8,.45,math.pi/2)
  curve('Sliding cord tail',[(x,216,4),(x*2,225,4),(x*1.4,234,4)],.75,c,cord)
  o=cylinder('Champagne cord aglet',1,5,(x*1.4,236,4),c,m['gold']);o.rotation_euler.x=math.pi/2
 connectors(c,m,'gold')
 oval_link('Short pendant pearl attachment',(0,-42,4),c,m['gold'],2,1.5,.32)
 bead('Satin necklace pearl accent',(0,-47,4),2.4,c,m['pearl'])

NECK=[
 ('xich-thep-toi-gian-op-trong','Xích thép · tối giản',minimal),
 ('ngoc-trai-pha-xich-op-trong','Ngọc trai · pha xích bạc',pearls),
 ('hat-da-mau-ngoc-op-trong','Hạt màu ngọc · khoen champagne',jade),
 ('day-det-satin-khoa-truot-op-trong','Dây satin · khóa trượt',satin)]
