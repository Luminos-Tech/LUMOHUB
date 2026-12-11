"""Compare synchronized lights using the already-rendered hero images."""
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageOps
R=Path(__file__).resolve().parent.parent.parent/'products/hub/renders'
def font(size,bold=False):return ImageFont.truetype('C:/Windows/Fonts/'+('segoeuib.ttf' if bold else 'segoeui.ttf'),size)
board=Image.new('RGB',(2160,920),'#E9E8E4');d=ImageDraw.Draw(board)
d.text((30,20),'Lumo Hub / Nút giữa và LED đồng màu',font=font(38,True),fill='#48463F')
d.text((32,76),'Nút Ø32 mm · viền sáng rộng 1.9 mm · LED đáy hắt xuống bàn, nguồn sáng giấu trong vỏ',font=font(24),fill='#66635D')
for i,(file,label,code) in enumerate([('01-exterior.png','Xanh lam','#287AD2'),('07-led-yellow.png','Vàng','#E7A32D'),('08-led-red.png','Đỏ','#DB5147')]):
 im=ImageOps.contain(Image.open(R/file).convert('RGB'),(690,690),Image.Resampling.LANCZOS);x=20+720*i
 board.paste(im,(x+(690-im.width)//2,130));d.text((x+12,830),label,font=font(30,True),fill='#48463F');d.text((x+460,839),code,font=font(22),fill='#66635D')
d.text((32,889),'Nghiên cứu CAD/render · ba màu cùng một sản phẩm · chưa gán ý nghĩa trạng thái firmware',font=font(20),fill='#66635D')
target=R/'09-led-colors.png';tmp=target.with_suffix('.writing.png');board.save(tmp);tmp.replace(target);print(target)
