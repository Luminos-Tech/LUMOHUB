"""Reopen the saved Blender file and measure the actual geometry."""
import sys,json,bpy,bmesh
from bpy_extras.object_utils import world_to_camera_view
from pathlib import Path
from mathutils import Vector

HERE=Path(__file__).resolve().parent;R=HERE.parent
sys.path.insert(0,str(HERE))
from geometry import stats

bpy.ops.wm.open_mainfile(filepath=str(R/'models/lumoband-v2.blend'))
# Hidden library objects need evaluation before their world matrices are measured.
for c in bpy.data.collections:c.hide_viewport=False
bpy.context.view_layer.update()
s=bpy.context.scene
assert s['prototype_count']==1
primary=['01_Mat_Band','02_Day_Deo_Tay','03_Day_Deo_Co']
assert all(n in bpy.data.collections for n in primary)
source=bpy.data.collections[primary[0]]
for o in source.objects:
 for prefix in ['Wrist__','Neck__']:
  assert bpy.data.objects[prefix+o.name].data==o.data,(prefix,o.name)

prior=json.loads((R/'data/geometry.json').read_text(encoding='utf-8'))
measured={n:stats(bpy.data.objects[n]) for n in prior['parts']}
for n,row in measured.items():
 assert row['non_manifold_edges']==0,(n,row)
 assert row==prior['parts'][n],(n,row,prior['parts'][n])

def bounds(objects):
 vertices=[o.matrix_world@v.co for o in objects for v in o.data.vertices]
 return [[min(v[i] for v in vertices)*1000 for i in range(3)],
         [max(v[i] for v in vertices)*1000 for i in range(3)]]

def object_bounds(name):return bounds([bpy.data.objects[name]])

shell=[bpy.data.objects[n] for n in ['B01_Rigid_Core_Frame','B02_Rear_Service_Cover',
 'B03_Sealed_Front_Cover','B04_Small_Fixed_Status_Point','B24_Coin_Turn_Battery_Hatch']]
lo,hi=bounds(shell);envelope=[round(b-a,3) for a,b in zip(lo,hi)]
assert all(abs(a-b)<.01 for a,b in zip(envelope,[52,28.6,13.45])),envelope
assert not any(('button' in o.name.lower() or 'plunger' in o.name.lower() or o.name.startswith('Tact')) for o in source.objects)
assert len([o for o in source.objects if o.name.startswith('RGB_LED_')])==1
assert 'B11_PA_Mushroom_Closure_Stud' in bpy.data.objects
assert not any('Buckle_Tang' in o.name or 'Woven' in o.name for o in bpy.data.collections['02_Day_Deo_Tay'].objects)

long=bpy.data.objects['B09_Long_Silicone_Strap_13_Holes']
bm=bmesh.new();bm.from_mesh(long.data)
assert all(e.is_manifold for e in bm.edges)
euler=len(bm.verts)-len(bm.edges)+len(bm.faces);bm.free()
assert euler==-24,('Expected closed strap with thirteen through holes',euler)
assert not bpy.data.materials['Muted taupe lily print'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value

# Check the six assembly levels in the actual exploded camera projection.
camera=bpy.data.objects['Cam_Core_Exploded'];projected=[]
for level in range(1,7):
 objects=[o for o in bpy.data.collections['92_Cau_Tao'].objects if o.name.startswith(f'Layer{level}__')]
 uv=[world_to_camera_view(s,camera,o.matrix_world@Vector(v)) for o in objects for v in o.bound_box]
 row=[min(p.x for p in uv),max(p.x for p in uv),min(p.y for p in uv),max(p.y for p in uv)]
 assert row[0]>.02 and row[1]<.98 and row[2]>.02 and row[3]<.98,('Exploded crop',level,row)
 if projected:assert row[2]-projected[-1][3]>.015,('Exploded layers overlap',level,row)
 projected.append(row)

front=bpy.data.objects['B03_Sealed_Front_Cover'];bm=bmesh.new();bm.from_mesh(front.data)
pending=set(bm.verts);components=0
while pending:
 components+=1;todo=[pending.pop()]
 while todo:
  vert=todo.pop()
  for edge in vert.link_edges:
   other=edge.other_vert(vert)
   if other in pending:pending.remove(other);todo.append(other)
bm.free();assert components==1,'The indicator center must remain part of the front cover'

cell_lo,cell_hi=object_bounds('CR2450_24_5x5')
pcb_lo,pcb_hi=object_bounds('Custom_PCB_43x23_6x0_8')
cell_gap=round(pcb_lo[2]-cell_hi[2],3)
assert abs(cell_gap-.8)<.01

rf_lo,rf_hi=object_bounds('nRF52810_QCAA_5x5')
leds=[o for o in source.objects if o.name.startswith('RGB_LED_')]
led_gaps=[]
for led in leds:
 a,b=bounds([led]);gaps=[max(a[i]-rf_hi[i],rf_lo[i]-b[i]) for i in range(3)]
 assert max(gaps)>0,('BLE package overlaps LED envelope',led.name)
 led_gaps.append(round(max(gaps),3))

# Sweep the cell straight out through the opened rear hatch, excluding spring contacts.
bpy.ops.mesh.primitive_cylinder_add(vertices=128,radius=.01225,depth=.015,location=(-.0025,0,-.0005))
sweep=bpy.context.object;extraction={}
for name in ['B01_Rigid_Core_Frame','B02_Rear_Service_Cover']:
 original=bpy.data.objects[name];probe=original.copy();probe.data=original.data.copy();bpy.context.scene.collection.objects.link(probe)
 bpy.context.view_layer.objects.active=probe
 mod=probe.modifiers.new('Cell extraction envelope','BOOLEAN');mod.operation='INTERSECT';mod.solver='MANIFOLD';mod.object=sweep
 bpy.ops.object.modifier_apply(modifier=mod.name)
 bm=bmesh.new();bm.from_mesh(probe.data);volume=abs(bm.calc_volume(signed=True))*1e9;bm.free()
 extraction[name]=round(volume,5);bpy.data.objects.remove(probe,do_unlink=True)
 assert volume<.01,('Cell extraction blocked',name,volume)
bpy.data.objects.remove(sweep,do_unlink=True)

short=bpy.data.objects['B10_Short_Silicone_Strap_Tail_Slot']
probe=long.copy();probe.data=long.data.copy();bpy.context.scene.collection.objects.link(probe);bpy.context.view_layer.objects.active=probe
mod=probe.modifiers.new('Closed strap overlap','BOOLEAN');mod.operation='INTERSECT';mod.solver='MANIFOLD';mod.object=short
bpy.ops.object.modifier_apply(modifier=mod.name)
bm=bmesh.new();bm.from_mesh(probe.data);strap_overlap=abs(bm.calc_volume(signed=True))*1e9;bm.free();bpy.data.objects.remove(probe,do_unlink=True)
assert strap_overlap<.01,('Strap tail crosses short strap outside its slot',strap_overlap)

# Pairwise exact Boolean collision check across all 5 core rigid components (must be 0 hits!)
core_rigids=['B01_Rigid_Core_Frame','B02_Rear_Service_Cover','B03_Sealed_Front_Cover','B20_Satin_Perimeter_Trim','B24_Coin_Turn_Battery_Hatch']
core_intersections=[]
for i in range(len(core_rigids)):
 for j in range(i+1,len(core_rigids)):
  oa=bpy.data.objects[core_rigids[i]];ob=bpy.data.objects[core_rigids[j]]
  pa=oa.copy();pa.data=oa.data.copy();bpy.context.scene.collection.objects.link(pa)
  pb=ob.copy();pb.data=ob.data.copy();bpy.context.scene.collection.objects.link(pb)
  bpy.context.view_layer.objects.active=pa
  mod=pa.modifiers.new('CoreCheck','BOOLEAN');mod.operation='INTERSECT';mod.solver='EXACT';mod.object=pb
  dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(pa.evaluated_get(dg))
  bm=bmesh.new();bm.from_mesh(me);vol=abs(bm.calc_volume(signed=True))*1e9;bm.free();bpy.data.meshes.remove(me)
  bpy.data.objects.remove(pa,do_unlink=True);bpy.data.objects.remove(pb,do_unlink=True)
  if vol>.05:core_intersections.append({'a':oa.name,'b':ob.name,'vol_mm3':round(vol,4)})
assert not core_intersections,('Core rigid intersections remain',core_intersections)

# Raycast verify B02 M1.6 screw-seat bearing wall thickness >= 1.10 mm & B25 O-ring thickness == 1.00 mm
from mathutils.bvhtree import BVHTree
back_obj=bpy.data.objects['B02_Rear_Service_Cover'];bm_b=bmesh.new();bm_b.from_mesh(back_obj.data)
bvh_back=BVHTree.FromBMesh(bm_b);bm_b.free()
seat_walls=[]
for sx,sy in [(-22.0,-5.2),(22.0,5.2)]:
 for dx,dy in [(1.25,0),(-1.25,0),(0,1.25),(0,-1.25)]:
  pt=Vector(((sx+dx)*.001,(sy+dy)*.001,.0010))
  loc_up,_,_,_=bvh_back.ray_cast(pt,Vector((0,0,1)),.01);loc_dn,_,_,_=bvh_back.ray_cast(pt,Vector((0,0,-1)),.01)
  assert loc_up and loc_dn,('M1.6 seat open',sx,sy)
  wall_mm=(loc_up.z-loc_dn.z)*1000.0
  assert wall_mm>=1.10,('M1.6 screw seat wall too thin',sx,sy,wall_mm)
  seat_walls.append(round(wall_mm,3))

oring_lo,oring_hi=object_bounds('B25_Battery_Hatch_Gasket')
oring_thick=round(oring_hi[2]-oring_lo[2],3)
assert abs(oring_thick-1.0)<.05,('Unexpected O-ring section thickness',oring_thick)

report={
 'status':'CAD and render concept verified (DFM seals/seats/O-ring hardened); physical prototype not tested',
 'unit':'mm','one_design':True,
 'primary_collection_object_counts':{n:len(bpy.data.collections[n].objects) for n in primary},
 'linked_core_objects_each_mode':len(source.objects),'core_shell_envelope_mm':envelope,
 'main_meshes':measured,'strap_through_holes':13,
 'strap_centerline_lengths_mm':{'long':long['centerline_length_mm'],'short':short['centerline_length_mm']},
 'closed_strap_intersection_mm3':round(strap_overlap,5),
 'core_rigid_intersections_mm3':core_intersections,
 'm16_screw_seat_wall_mm':seat_walls,
 'battery_oring_section_mm':oring_thick,
 'exploded_projected_bounds':projected,
 'front_control':'Nonluminous printed lily with separate small status point; no button or switch',
 'front_cover_connected_components':components,
 'wrist_closure':'Molded silicone pass-through slot, PA stud and tucked inner tail',
 'battery_access':{'cell_diameter_mm':24.5,'passage_diameter_mm':25.2,'nominal_diametral_clearance_mm':.7,'cap_flange_diameter_mm':26.7,'flange_radial_gap_mm':.1,'bayonet_lugs':2,'lug_thickness_mm':1.05,'proposed_turn_deg':30,'physical_cycle_and_retention_tested':False},
 'cell_axial_extraction_intersection_mm3':extraction,
 'cell_to_pcb_envelope_gap_mm':cell_gap,'BLE_to_LED_envelope_axis_gaps_mm':led_gaps,
 'not_verified':['Tolerance stack and mold shrinkage','Electrical connections and routed PCB',
  'Strap lengths and wrist fit range','Carrier retention and jewelry breakaway force',
  'Materials, mass, power, RF, ingress protection and fall detection']}
(R/'data/audit.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print('BAND_V2_REOPEN_AUDIT_OK',json.dumps({k:v for k,v in report.items() if k!='main_meshes'}))
