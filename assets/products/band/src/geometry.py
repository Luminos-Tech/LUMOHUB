"""Millimetre geometry helpers for the single Lumo Band v2 concept."""
import bpy,bmesh,math
from mathutils import Vector,Matrix

def reset():
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.context.preferences.filepaths.save_version=0
 s=bpy.context.scene;s.unit_settings.system='METRIC';s.unit_settings.length_unit='MILLIMETERS'
 return s

def collection(name):
 c=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(c);return c

def material(name,color,rough=.45,metal=0,emission=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 rgb=[int(color[i:i+2],16)/255 for i in (0,2,4)]
 rgb=[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*rgb,1)
 p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal;m.diffuse_color=(*rgb,1)
 if emission:p.inputs['Emission Color'].default_value=(*rgb,1);p.inputs['Emission Strength'].default_value=emission
 return m

def relink(o,name,c,mat=None):
 o.name=name
 for old in list(o.users_collection):old.objects.unlink(o)
 c.objects.link(o)
 if mat:o.data.materials.append(mat)
 return o

def normals(o):
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 if bm.calc_volume(signed=True)<0:bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
 bm.to_mesh(o.data);bm.free();o.data.update()

def mesh(name,vs,fs,c,mat=None,smooth=True):
 me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new(name,me);c.objects.link(o)
 if mat:me.materials.append(mat)
 normals(o)
 for p in me.polygons:p.use_smooth=smooth
 return o

def contour(rx,ry,n=128,power=2.5):
 pts=[]
 for i in range(n):
  a=math.tau*i/n;ca,sa=math.cos(a),math.sin(a)
  pts.append((rx*math.copysign(abs(ca)**(2/power),ca),ry*math.copysign(abs(sa)**(2/power),sa)))
 return pts

def profile(name,sections,c,mat,power=2.5,n=128):
 vs=[];loops=[];fs=[]
 for rx,ry,z in sections:
  if rx<1e-6:loops.append([len(vs)]);vs.append((0,0,z))
  else:
   pts=contour(rx,ry,n,power);loops.append(list(range(len(vs),len(vs)+n)));vs.extend((x,y,z) for x,y in pts)
 for j,a in enumerate(loops):
  b=loops[(j+1)%len(loops)]
  for i in range(n):
   k=(i+1)%n
   if len(a)==1 and len(b)>1:fs.append((a[0],b[k],b[i]))
   elif len(b)==1 and len(a)>1:fs.append((a[i],a[k],b[0]))
   elif len(a)>1 and len(b)>1:fs.append((a[i],a[k],b[k],b[i]))
 return mesh(name,vs,fs,c,mat)

def solid(name,rx,ry,z0,z1,c,mat,power=2.5):
 return profile(name,[(0,0,z0),(rx,ry,z0),(rx,ry,z1),(0,0,z1)],c,mat,power)

def cube(name,d,p,c,mat=None,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=p);o=bpy.context.object;o.dimensions=d
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);relink(o,name,c,mat)
 if bevel:
  m=o.modifiers.new('Soft manufactured edge','BEVEL');m.width=bevel;m.segments=5
  bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=m.name)
  for f in o.data.polygons:f.use_smooth=True
  m=o.modifiers.new('Flat face normals','WEIGHTED_NORMAL');m.keep_sharp=True
 return o

def cylinder(name,r,h,p,c,mat=None):
 bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=r,depth=h,location=p)
 o=relink(bpy.context.object,name,c,mat)
 for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
 return o

def boolean(o,t,op='DIFFERENCE'):
 bpy.context.view_layer.update();bpy.context.view_layer.objects.active=o
 m=o.modifiers.new('Mechanical contour','BOOLEAN');m.operation=op;m.solver='MANIFOLD';m.object=t
 bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(t,do_unlink=True);normals(o)

def curve(name,pts,r,c,mat,cyclic=False):
 cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=24;cu.bevel_depth=r;cu.bevel_resolution=4
 sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1);sp.use_cyclic_u=cyclic
 for p,co in zip(sp.bezier_points,pts):p.co=co;p.handle_left_type=p.handle_right_type='AUTO'
 o=bpy.data.objects.new(name,cu);c.objects.link(o);cu.materials.append(mat);return o

def copy_parts(parts,c,p=(0,0,0),rz=0,prefix=''):
 transform=Matrix.Translation(Vector(p))@Matrix.Rotation(rz,4,'Z');out=[]
 bpy.context.view_layer.update()
 for o in parts:
  cp=o.copy();cp.data=o.data;cp.name=prefix+o.name;c.objects.link(cp);cp.matrix_world=transform@o.matrix_world;out.append(cp)
 return out

def metres():
 for me in bpy.data.meshes:
  for v in me.vertices:v.co*=.001
  me.update()
 for cu in bpy.data.curves:
  cu.bevel_depth*=.001
  for sp in cu.splines:
   for p in sp.bezier_points:p.co*=.001;p.handle_left*=.001;p.handle_right*=.001
 for o in bpy.context.scene.objects:o.location*=.001
 bpy.context.view_layer.update()

def stats(o):
 bm=bmesh.new();bm.from_mesh(o.data);bad=sum(not e.is_manifold for e in bm.edges);vol=abs(bm.calc_volume(signed=True));bm.free()
 vs=[o.matrix_world@v.co for v in o.data.vertices]
 return {'non_manifold_edges':bad,'volume_mm3':round(vol*1e9,3),'dimensions_mm':[round((max(v[i] for v in vs)-min(v[i] for v in vs))*1000,3) for i in range(3)]}
