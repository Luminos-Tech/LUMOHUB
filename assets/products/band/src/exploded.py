"""Six clear axial assembly levels; straps and sleeves are shown separately."""
from geometry import *

def exploded_core(parts,c):
 groups=[
  (1,'Nắp pin + gioăng',4,lambda o:o.name.startswith(('B24_','B25_','B26_','B27_'))),
  (2,'Khung lưng + gioăng',26,lambda o:o.name.startswith(('B02_','B06_','B28_','B29_','Hatch fixed','Service_'))),
  (3,'CR2450 / tiếp điểm',48,lambda o:o.name.startswith(('CR2450','Fixed positive','Fixed negative','B30_'))),
  (4,'Khung thân giữ lõi',69,lambda o:o.name.startswith('B01_')),
  (5,'PCB BLE / IMU / LED',95,lambda o:o.name.startswith(('Custom_PCB','nRF','IMU','Pulse_','Passive','RGB','Programming','Antenna'))),
  (6,'Mặt in hoa / điểm báo',117,lambda o:o.name.startswith(('B03_','B04_','B20_','B40_'))),
 ]
 anchors=[]
 for index,title,base,predicate in groups:
  chosen=[o for o in parts if predicate(o)]
  bpy.context.view_layer.update()
  low=min(min((o.matrix_world@Vector(v)).z for v in o.bound_box) for o in chosen)
  copy_parts(chosen,c,(0,0,base-low),prefix=f'Layer{index}__')
  anchors.append({'index':index,'title':title,'position_mm':[25,-2,base+2]})
 c['assembly_order']='1 battery hatch,2 rear frame,3 cell,4 core frame,5 PCB,6 decorated front'
 c['accessories']='Separate carrier and straps are shown in image02, not in this exploded view'
 return anchors
