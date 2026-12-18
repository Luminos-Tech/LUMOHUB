"""Reusable small jewelry components and proposed textile surface finishes."""
import math
import bpy
from mathutils import Vector,Matrix
from geometry import *
from accessories import oval_link
from wrist import path

def bead(name,p,r,c,mat):
 key='Sphere %.3f'%r
 if key in bpy.data.meshes:
  o=bpy.data.objects.new(name,bpy.data.meshes[key]);c.objects.link(o);o.location=p
 else:
  bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=16,radius=r,location=p)
  o=relink(bpy.context.object,name,c,mat);o.data.name=key
  for f in o.data.polygons:f.use_smooth=True
 # Shared geometry must not accidentally share a pearl material with a jade bead.
 o.material_slots[0].link='OBJECT';o.material_slots[0].material=mat
 return o

def weave(mat,scale=150,depth=.12):
 nt=mat.node_tree;n=nt.nodes;l=nt.links;p=n.get('Principled BSDF')
 tc=n.new('ShaderNodeTexCoord');a=n.new('ShaderNodeTexWave');b=n.new('ShaderNodeTexWave')
 for wave,axis in [(a,'X'),(b,'Y')]:
  wave.bands_direction=axis;wave.inputs['Scale'].default_value=scale;wave.inputs['Distortion'].default_value=.65
  l.new(tc.outputs['Generated'],wave.inputs['Vector'])
 mix=n.new('ShaderNodeMath');mix.operation='MULTIPLY';l.new(a.outputs['Color'],mix.inputs[0]);l.new(b.outputs['Color'],mix.inputs[1])
 bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=depth;bump.inputs['Distance'].default_value=.00016
 l.new(mix.outputs[0],bump.inputs['Height']);l.new(bump.outputs['Normal'],p.inputs['Normal'])
 p.inputs['Sheen Weight'].default_value=.3

def tangent(deg):
 p,no=path(deg);t=Vector((35*math.cos(math.radians(deg)),0,-26*math.sin(math.radians(deg)))).normalized()
 return p,t,no

def ribbon(name,start,end,width,thick,c,mat,offset=0):
 vs=[];fs=[];n=max(60,int(abs(end-start)*1.5))
 for i in range(n+1):
  f=i/n;p,t,no=tangent(start+(end-start)*f)
  for y,z in [(width/2,-thick/2),(-width/2,-thick/2),(-width/2,thick/2),(width/2,thick/2)]:vs.append(p+Vector((0,y,0))+no*(z+offset))
 for i in range(n):
  for j in range(4):fs.append((4*i+j,4*i+(j+1)%4,4*(i+1)+(j+1)%4,4*(i+1)+j))
 fs.extend([(3,2,1,0),tuple(range(4*n,4*n+4))]);return mesh(name,vs,fs,c,mat)

def arc_line(name,start,end,y,offset,c,mat,r=.12):
 pts=[]
 for i in range(65):
  p,no=path(start+(end-start)*i/64);pts.append(p+no*offset+Vector((0,y,0)))
 return curve(name,pts,r,c,mat)

def frame_cube(name,deg,dims,offset,c,mat,bev=.5):
 p,t,no=tangent(deg);o=cube(name,dims,(0,0,0),c,mat,bev)
 o.matrix_world=Matrix.Translation(p+no*offset)@Matrix((t,Vector((0,1,0)),no)).transposed().to_4x4();return o

def buckle(name,deg,offset,c,mat,width=17):
 p,t,no=tangent(deg);pts=[]
 for u,v in contour(4,width/2,36,3.3):pts.append(p+t*u+Vector((0,v,0))+no*offset)
 curve(name,pts,.65,c,mat,True)
 curve(name+' crossbar',[p+Vector((0,-width/2,0))+no*offset,p+Vector((0,width/2,0))+no*offset],.55,c,mat)

def floral_spacer(p,c,steel,r=2.6):
 p=Vector(p)
 for i in range(6):
  a=math.tau*i/6
  oval_link('Silver flower spacer petal',p+Vector((math.cos(a)*r*.55,0,math.sin(a)*r*.55)),c,steel,r*.55,r*.3,.22,math.pi/2,a)
 bead('Spacer center',p,.65,c,steel)

def clasp(c,steel,center=(0,221,3.5),size=1):
 x,y,z=center
 oval_link('Lobster clasp body',center,c,steel,4.5*size,2.4*size,.65*size,0,math.pi/2)
 curve('Clasp moving gate',[(x-2.1*size,y,z),(x-1.8*size,y+3*size,z),(x,y+4*size,z)],.35*size,c,steel)
 cube('Clasp release tab',(1*size,2.5*size,.8*size),(x-3*size,y+size,z),c,steel,.2*size)

def samples(points,spacing):
 from floral import sample
 pts=sample(points,35);out=[pts[0]];remaining=spacing
 for a,b in zip(pts,pts[1:]):
  delta=b-a;length=delta.length
  while length>=remaining:
   a=a+delta.normalized()*remaining;out.append(a);delta=b-a;length=delta.length;remaining=spacing
  remaining-=length
 return out

def chain(points,c,steel,spacing=3.5,wire=.3):
 pts=samples(points,spacing)
 for i,p in enumerate(pts):
  t=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)];a=math.atan2(t.y,t.x)
  oval_link('Interlocking cable chain',p,c,steel,2.1,1.3,wire,i%2*math.pi/2,a)
 return pts
