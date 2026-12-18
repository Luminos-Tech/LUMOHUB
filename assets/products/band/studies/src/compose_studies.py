"""Label existing rendered pixels; reuse them in three comparison boards."""
import sys,json,textwrap
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
R=Path(__file__).resolve().parent.parent
preview='--preview' in sys.argv
only=next((a.split('=',1)[1].split(',') for a in sys.argv[1:] if a.startswith('--only=')),None)
TMP=R.parents[4]/'tmp/band-v2-studies'
rows=json.loads((R/'data/variants.json').read_text(encoding='utf-8'))
BG='#E9E8E3';INK='#48463F';MUTED='#77746B'
def font(size,bold=False):return ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib.ttf' if bold else 'segoeui.ttf'),size)
def save(im,p):
 p.parent.mkdir(parents=True,exist_ok=True);tmp=p.with_suffix('.writing.png');im.save(tmp);tmp.replace(p)

for family,title,cols in [('faces','Mặt hoa',4),('wrist','Dây đeo tay',3),('neck','Dây chuyền',4)]:
 if only and family not in only:continue
 group=[r for r in rows if r['family']==family];nr=(len(group)+cols-1)//cols
 tw,th={'faces':(580,510),'wrist':(620,600),'neck':(450,710)}[family]
 if preview:tw=int(tw*.72);th=int(th*.72)
 gap=20;head=115;foot=55;board=Image.new('RGB',(cols*tw+(cols+1)*gap,nr*th+head+foot+(nr-1)*gap),BG);draw=ImageDraw.Draw(board)
 draw.text((24,17),'Lumo Band v2 / '+title,font=font(30,True),fill=INK)
 subtitle={'faces':'Chỉ nắp trước · họa tiết in không phát sáng','wrist':'Chỉ dây tay và ốp trong suốt rỗng · các kiểu vật liệu / khóa','neck':'Chỉ dây cổ và ốp trong suốt rỗng · bốn hướng trang sức'}[family]
 draw.text((25,61),subtitle,font=font(19),fill=MUTED)
 for i,row in enumerate(group):
  p=TMP/('preview' if preview else 'raw')/(row['file']+'.png')
  if not p.exists():continue
  im=Image.open(p).convert('RGB')
  if not preview:
   header=110 if family!='neck' else 115
   single=Image.new('RGB',(im.width,im.height+header+55),BG);single.paste(im,(0,header));sd=ImageDraw.Draw(single)
   sd.text((35,16),'Lumo Band v2 / '+row['label'],font=font(29,True),fill=INK)
   sd.text((36,59),row['description'],font=font(20),fill=MUTED)
   if row['color']:sd.text((im.width-175,64),row['color'],font=font(22),fill=INK)
   sd.text((35,single.height-41),'Nghiên cứu thiết kế · 19.11.2026',font=font(20),fill=MUTED)
   save(single,R/'renders'/family/(row['file']+'.png'))
  tile=Image.new('RGB',(tw,th),BG);inner=ImageOps.contain(im,(tw,th-95),Image.Resampling.LANCZOS)
  tile.paste(inner,((tw-inner.width)//2,0));td=ImageDraw.Draw(tile)
  # Wrap by measured width, preserving Vietnamese word boundaries.
  lines=[];line='';ff=font(18 if preview else 22,True)
  for word in row['label'].split():
   candidate=(line+' '+word).strip()
   if td.textlength(candidate,font=ff)>tw-20:lines.append(line);line=word
   else:line=candidate
  lines.append(line)
  for j,line in enumerate(lines):td.text((12,th-86+j*27),line,font=ff,fill=INK)
  if row['color']:td.text((12,th-32),row['color'],font=font(17 if preview else 20),fill=MUTED)
  board.paste(tile,(gap+(i%cols)*(tw+gap),head+(i//cols)*(th+gap)))
 draw.text((25,board.height-37),'Lựa chọn thẩm mỹ / vật liệu; chưa kiểm lắp, lực giữ hoặc độ bền.',font=font(17 if preview else 19),fill=MUTED)
 slug={'faces':'mat-hoa','wrist':'day-tay','neck':'day-co'}[family]
 target=(TMP if preview else R/'renders')/('nhap-'+slug+'.png' if preview else 'bang-so-sanh-'+slug+'.png')
 save(board,target);print(target)
