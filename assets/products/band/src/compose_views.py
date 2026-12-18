"""Label six views of one prototype. Uses the host's Pillow installation."""
from pathlib import Path
import json
from PIL import Image,ImageDraw,ImageFont,ImageOps
R=Path(__file__).resolve().parent.parent
FONT=Path('C:/Windows/Fonts/segoeui.ttf');BOLD=Path('C:/Windows/Fonts/seguisb.ttf')
def font(n,bold=False):return ImageFont.truetype(str(BOLD if bold else FONT),n)
ink='#24334A';muted='#697482';paper='#F7F7F5'

def save(im,path):
 temp=path.with_name(path.stem+'.writing.png');im.save(temp);temp.replace(path)

def raster(path):
 raw=Image.open(path).convert('RGBA');bg=Image.new('RGBA',raw.size,paper);bg.alpha_composite(raw);return bg.convert('RGB')

def exploded_labels(raw):
 d=ImageDraw.Draw(raw);xtext=int(raw.width*.72)
 for row in json.loads((R/'data/exploded-labels.json').read_text(encoding='utf-8')):
  u,v=row['screen_uv'];x=int(u*raw.width);y=int((1-v)*raw.height)
  d.line([(x,y),(xtext-15,y)],fill='#A89A87',width=2)
  d.ellipse((x-4,y-4,x+4,y+4),fill='#A89A87')
  d.text((xtext,y-35),f"{row['index']:02d}",font=font(24,True),fill=muted)
  label=row['title'].replace(' / ','\n',1).replace(' + ','\n+ ',1)
  d.multiline_text((xtext,y),label,font=font(25,True),fill=ink,spacing=7)
def title(im,subtitle):
 d=ImageDraw.Draw(im);d.text((68,35),'Lumo Band v2',font=font(41,True),fill=ink)
 d.text((68,94),subtitle,font=font(25),fill=muted)
def footer(im,text):
 d=ImageDraw.Draw(im);d.text((68,im.height-57),text,font=font(21),fill=muted)

w=raster(R/'data/render-wrist.png');n=raster(R/'data/render-neck.png')
im=Image.new('RGB',(2200,1510),paper);im.paste(w,(0,155));im.paste(n,(1100,155))
title(im,'Trắng ngà · Hoa lily in nét · Một lõi đeo tay hoặc đeo cổ')
d=ImageDraw.Draw(im);d.text((70,1372),'Dây silicone · Chốt gài và đuôi giấu',font=font(26,True),fill=ink)
d.text((1170,1372),'Dây cổ hạt, mắt xích và chi tiết rủ',font=font(26,True),fill=ink)
footer(im,'Lõi đo CAD 52 × 28,6 × 13,45 mm · Một phương án · Chưa chế tạo hoặc kiểm định')
save(im,R/'renders/01-dual-wear.png')

for src,dst,subtitle,caption in [
 ('render-carrier-change.png','02-carrier-change.png','Cùng một lõi, thay nguyên ốp dây','Lắp một đầu, miết đầu còn lại · Khi tháo: kéo mép ốp, đẩy lõi từ cửa sau'),
 ('render-core-exploded.png','03-core-exploded.png','Cấu tạo lõi · Thứ tự lắp từ 1 đến 6','Sáu tầng cùng trục lắp · Ốp và phụ kiện dây trình bày riêng ở ảnh 02'),
 ('render-necklace-full.png','04-necklace-full.png','Dây cổ trang sức và ốp ôm trong suốt','Hạt, mắt xích, khóa càng cua, xích tăng chiều dài và chi tiết rủ'),
 ('render-wrist-closure.png','05-wrist-closure.png','Dây silicone, khóa chốt và đuôi giấu','13 lỗ điều chỉnh · Đuôi luồn qua khe vào phía trong · Cần thử lực gài trên mẫu'),
 ('render-battery-service.png','06-battery-service.png','Lấy lõi khỏi ốp, mở nắp riêng để thay pin','Nắp đồng xu xoay khoảng 30° · Dấu cực + ở phía nắp · Chưa thử lực giữ/kín nước')]:
 raw=raster(R/'data'/src)
 if src=='render-core-exploded.png':exploded_labels(raw)
 board=Image.new('RGB',(raw.width,raw.height+240),paper)
 board.paste(raw,(0,155));title(board,subtitle);footer(board,caption);save(board,R/'renders'/dst)
print('SIX_VIEWS_ONE_DESIGN_COMPOSED')
