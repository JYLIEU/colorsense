from pathlib import Path
import pypdfium2 as pdfium
from PIL import Image,ImageOps,ImageDraw
root=Path(__file__).parent
pdf=pdfium.PdfDocument(root/'Word排版预览.pdf')
pages=[]
for i in range(len(pdf)):
    page=pdf[i]
    im=page.render(scale=1.5).to_pil()
    im.save(root/f'page-{i+1:02}.png')
    pages.append(im)
for batch in range((len(pages)+8)//9):
    sheet=Image.new('RGB',(1050,1530),'#dfe5ec')
    draw=ImageDraw.Draw(sheet)
    for k,im in enumerate(pages[batch*9:batch*9+9]):
        x=(k%3)*350+8;y=(k//3)*510+26
        thumb=ImageOps.contain(im,(334,473))
        sheet.paste(thumb,(x,y))
        draw.text((x,y-18),f'PAGE {batch*9+k+1}',fill='#23395b')
    sheet.save(root/f'contact-{batch+1}.jpg')
print('Rendered',len(pages),'pages')
