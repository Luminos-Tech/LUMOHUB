"""Three synchronized visual color studies; no firmware semantics are implied."""
import bpy
COLORS={'blue':'287AD2','yellow':'E7A32D','red':'DB5147'}
MATERIALS={'Mat_CheckIn_Halo_SkyBlue':1.6,'Mat_Concealed_Underglow':18,'Mat_LED_ElectricCobalt':2.2}

def apply_state(state,frame=None):
 rgb=[int(COLORS[state][i:i+2],16)/255 for i in (0,2,4)];rgb=[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
 for name,strength in MATERIALS.items():
  m=bpy.data.materials.get(name)
  if not m:continue
  p=m.node_tree.nodes.get('Principled BSDF')
  for key in ['Base Color','Emission Color']:
   p.inputs[key].default_value=(*rgb,1)
   if frame is not None:p.inputs[key].keyframe_insert('default_value',frame=frame)
  p.inputs['Emission Strength'].default_value=strength

def install_states():
 for name in MATERIALS:
  m=bpy.data.materials.get(name)
  if m:m.node_tree.animation_data_clear()
 for frame,state in [(1,'blue'),(41,'yellow'),(81,'red'),(121,'blue'),(160,'blue')]:apply_state(state,frame)
 for name in MATERIALS:
  m=bpy.data.materials.get(name)
  if not m or not m.node_tree.animation_data:continue
  for layer in m.node_tree.animation_data.action.layers:
   for strip in layer.strips:
    for bag in strip.channelbags:
     for fc in bag.fcurves:
      for key in fc.keyframe_points:key.interpolation='CONSTANT'
 bpy.context.scene.frame_set(1);bpy.context.scene['led_color_studies']='1-40 blue;41-80 yellow;81-120 red;121-160 blue; appearance only'
