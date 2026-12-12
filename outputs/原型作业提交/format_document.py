"""Unify the existing coursework document's layout and native Word styles."""
from pathlib import Path
from copy import deepcopy
import io, re, shutil, zipfile, json
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

OUT = Path(__file__).resolve().parent
TARGET = OUT / 'ColorSense_系统原型设计_作业提交版.docx'
INTERNAL = OUT / '.layout-review'
INTERNAL.mkdir(exist_ok=True)
BACKUP = INTERNAL / '排版前原稿.docx'
if not BACKUP.exists():
    shutil.copy2(TARGET, BACKUP)
src = Document(BACKUP)
ps = src.paragraphs
doc = Document()
NAVY='23395B'; BLUE='315B91'; INK='263548'; MUTED='63758A'; LIGHT='F1F5FA'; BORDER='D9E2ED'
FONT='Microsoft YaHei'
W=17.0

def font_style(style, size, color=INK, bold=False):
    style.font.name=FONT
    style.font.size=Pt(size)
    style.font.color.rgb=RGBColor.from_string(color)
    style.font.bold=bold
    style.font.italic=False
    rp=style.element.get_or_add_rPr()
    rf=rp.find(qn('w:rFonts'))
    if rf is None:
        rf=OxmlElement('w:rFonts'); rp.insert(0,rf)
    for k in ['ascii','hAnsi','eastAsia','cs']: rf.set(qn('w:'+k),FONT)
    for k in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
        rf.attrib.pop(qn('w:'+k),None)

for style in doc.styles:
    if style.type in (1,2):
        font_style(style,10.5)
normal=doc.styles['Normal']
normal.paragraph_format.line_spacing=1.4
normal.paragraph_format.space_after=Pt(6)
normal.paragraph_format.widow_control=True
for name,size,color in [('Title',29,NAVY),('Subtitle',16,NAVY),('Heading 1',17,NAVY),('Heading 2',12.5,BLUE),('Heading 3',11,BLUE)]:
    s=doc.styles[name]; font_style(s,size,color, name!='Subtitle')
    s.paragraph_format.space_before=Pt(12 if name.startswith('Heading') else 0)
    s.paragraph_format.space_after=Pt(8)
    s.paragraph_format.keep_with_next=True
    s.paragraph_format.keep_together=True
    s.paragraph_format.line_spacing=1.15
    for b in s.element.xpath('./w:pPr/w:pBdr'): b.getparent().remove(b)
for name,size in [('Caption',9),('Header',8),('Footer',8)]:
    font_style(doc.styles[name],size,MUTED)
    doc.styles[name].paragraph_format.line_spacing=1.15
    doc.styles[name].paragraph_format.space_after=Pt(4)
for name in ['Table Body','Table Label','Table Head','Small Note','Eyebrow']:
    if name not in doc.styles: doc.styles.add_style(name,1)
    s=doc.styles[name]; s.base_style=normal
    font_style(s,9.5 if name.startswith('Table') else 9,MUTED if name=='Small Note' else INK,name in ['Table Label','Table Head','Eyebrow'])
    s.paragraph_format.line_spacing=1.25
    s.paragraph_format.space_after=Pt(1)
    s.paragraph_format.space_before=Pt(0)
    s.paragraph_format.keep_together=True
font_style(doc.styles['Table Head'],9.5,'FFFFFF',True)
font_style(doc.styles['Eyebrow'],9,BLUE,True)

sec=doc.sections[0]
sec.page_width=Cm(21); sec.page_height=Cm(29.7)
sec.left_margin=sec.right_margin=Cm(2)
sec.top_margin=Cm(1.8); sec.bottom_margin=Cm(1.8)
sec.header_distance=sec.footer_distance=Cm(.8)
sec.different_first_page_header_footer=True
hp=sec.header.paragraphs[0]
hp.text='ColorSense 智能色彩穿搭平台'
hp.style='Header'
hp.paragraph_format.space_after=Pt(0)
hp.paragraph_format.tab_stops.clear_all()
doc.styles['Header'].paragraph_format.tab_stops.clear_all()
hp.paragraph_format.tab_stops.add_tab_stop(Cm(W),WD_ALIGN_PARAGRAPH.RIGHT)
hp.add_run('\t系统原型设计说明书')
fp=sec.footer.paragraphs[0]; fp.style='Footer'
fp.add_run('课程大作业原型设计')
tab=OxmlElement('w:ptab')
for k,v in [('alignment','right'),('relativeTo','margin'),('leader','none')]: tab.set(qn('w:'+k),v)
fp.add_run()._r.append(tab)
fp.add_run('第 ')
fld=OxmlElement('w:fldSimple'); fld.set(qn('w:instr'),'PAGE'); fp._p.append(fld)
fp.add_run(' 页')

def paragraph(text='', style=None, center=False, before=None, after=None):
    p=doc.add_paragraph(text,style)
    if center: p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    if before is not None:p.paragraph_format.space_before=Pt(before)
    if after is not None:p.paragraph_format.space_after=Pt(after)
    return p

def anchor(p,name):
    n=len(bookmarks)+1
    a=OxmlElement('w:bookmarkStart'); a.set(qn('w:id'),str(n)); a.set(qn('w:name'),name)
    b=OxmlElement('w:bookmarkEnd'); b.set(qn('w:id'),str(n))
    p._p.insert(0,a);p._p.append(b);bookmarks[name]=n

def heading(text,level=1,bm=None):
    p=paragraph(text,'Heading '+str(level))
    if bm:anchor(p,bm)
    return p

page_plan=[];bookmarks={}
def page(label):
    p=doc.add_paragraph()
    p.paragraph_format.space_after=Pt(0)
    p.paragraph_format.space_before=Pt(0)
    p.paragraph_format.line_spacing=Pt(1)
    p.add_run().add_break(WD_BREAK.PAGE)
    page_plan.append(label)

def caption(text):
    return paragraph(text,'Caption',center=True,after=6)

def table(rows,widths,label=False,small=False):
    t=doc.add_table(rows=0,cols=len(widths))
    t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=False
    for c,w in zip(t.columns,widths): c.width=Cm(w)
    pr=t._tbl.tblPr
    # Light borders and fixed cell insets remain stable in Word and WPS.
    borders=OxmlElement('w:tblBorders')
    for side in ['top','left','bottom','right','insideH','insideV']:
        b=OxmlElement('w:'+side);b.set(qn('w:val'),'single');b.set(qn('w:sz'),'4');b.set(qn('w:color'),BORDER);borders.append(b)
    pr.append(borders)
    margins=OxmlElement('w:tblCellMar')
    for side,tw in [('top',65),('bottom',65),('left',100),('right',100)]:
        el=OxmlElement('w:'+side);el.set(qn('w:w'),str(tw));el.set(qn('w:type'),'dxa');margins.append(el)
    pr.append(margins)
    for i,vals in enumerate(rows):
        r=t.add_row()
        rp=r._tr.get_or_add_trPr();rp.append(OxmlElement('w:cantSplit'))
        if i==0 and not label: rp.append(OxmlElement('w:tblHeader'))
        for j,(c,text,w) in enumerate(zip(r.cells,vals,widths)):
            c.width=Cm(w);c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            p=c.paragraphs[0];p.text=text
            p.style='Table Label' if label and j==0 else ('Table Head' if i==0 and not label else 'Table Body')
            if small:
                for run in p.runs:run.font.size=Pt(9)
                p.paragraph_format.line_spacing=1.16
            shade=BLUE if i==0 and not label else (LIGHT if (label and j==0) or (not label and i%2==0) else 'FFFFFF')
            sh=OxmlElement('w:shd');sh.set(qn('w:fill'),shade);c._tc.get_or_add_tcPr().append(sh)
    paragraph('',after=0).paragraph_format.line_spacing=Pt(3)
    return t

def rows(i):return [[c.text for c in r.cells] for r in src.tables[i].rows]

images=[]
for shape in src.inline_shapes:
    rid=shape._inline.graphic.graphicData.pic.blipFill.blip.embed
    images.append(src.part.related_parts[rid].blob)

def exhibit(i,title,width=W):
    p=paragraph(center=True,after=4)
    p.paragraph_format.line_spacing=1
    p.paragraph_format.keep_with_next=True
    p.add_run().add_picture(io.BytesIO(images[i]),width=Cm(width))
    doc.inline_shapes[-1]._inline.docPr.set('descr',title)
    caption(title)

def copytext(indices):
    for i in indices:
        text=ps[i].text.strip()
        if text:
            p=paragraph(text)
            if ps[i].style.name.startswith('List'):
                p.style='List Bullet'
                p.paragraph_format.line_spacing=1.35;p.paragraph_format.space_after=Pt(4)

# Cover: one font family, restrained colors, and controlled spacing.
page_plan.append('封面')
paragraph('课程大作业', 'Eyebrow',center=True,before=63,after=26)
paragraph('ColorSense','Title',center=True,after=12)
paragraph('智能色彩穿搭平台','Subtitle',center=True,after=12)
p=paragraph('系统原型设计说明书',center=True,after=35)
for r in p.runs:r.font.size=Pt(21);r.font.bold=True;r.font.color.rgb=RGBColor.from_string(NAVY)
table(rows(0),[3.5,13.5],label=True)
paragraph('诊断  /  衣橱  /  穿搭  /  创作  /  社区','Small Note',center=True,before=25,after=8)
paragraph('15 个桌面页面原型、1 组移动端适配、4 条业务流程','Small Note',center=True)

page('目录与页面索引')
heading('目录与页面索引')
paragraph('章节导航','Eyebrow',before=7,after=9)
nav=[('1  系统概述','s1'),('2  角色与权限','s2'),('3  功能结构图','s3'),('4  页面清单','s4'),('5  页面原型','s5'),('6  关键业务流程','s6'),('7  交互与状态说明','s7'),('8  非功能设计','s8'),('9  附录','s9')]
for title,dest in nav:
    p=paragraph(after=6)
    link=OxmlElement('w:hyperlink');link.set(qn('w:anchor'),dest)
    r=OxmlElement('w:r');rp=OxmlElement('w:rPr');cl=OxmlElement('w:color');cl.set(qn('w:val'),BLUE);rp.append(cl);r.append(rp)
    tx=OxmlElement('w:t');tx.text=title;r.append(tx);link.append(r);p._p.append(link)
paragraph('页面原型索引','Eyebrow',before=14,after=8)
names=[r[1] for r in rows(3)[1:]]+['移动端适配']
index=[['编号与页面','编号与页面']]
for i in range(8):index.append([('P%02d  '%(i+1))+names[i],('P%02d  '%(i+9) if i<7 else 'M01  ')+names[i+8]])
table(index,[8.5,8.5])
paragraph('章节标题已设置为 Word 标题样式，可通过导航窗格定位；上方章节名称可点击跳转。','Small Note',before=8)

page('系统概述与角色权限')
heading('1  系统概述',bm='s1')
heading('1.1  项目背景',2);copytext([59,60])
heading('1.2  系统定位',2);copytext([62,63,64,65])
heading('1.3  原型设计目标与建模方式',2);copytext([67])
page('角色权限与功能结构')
heading('2  角色与权限',bm='s2');copytext([69])
caption('表 2-1  角色与权限矩阵')
table(rows(2),[2,3.5,4.5,7],small=True)

heading('3  功能结构图',bm='s3')
copytext([73]);exhibit(0,'图 3-1  ColorSense 功能结构图',width=16)
for i in [76,77,78,79]:
    p=paragraph(ps[i].text,'Small Note',after=3)
    p.paragraph_format.line_spacing=1.2

page('页面清单')
heading('4  页面清单',bm='s4');copytext([81])
caption('表 4-1  核心页面清单')
table(rows(3),[1.1,2.5,4.4,3,6],small=True)

notes={
 91:'首页突出产品定位与诊断入口，以“立即诊断”为主操作，引导用户进入核心流程。',
 109:'上传区同时展示拍摄建议、文件要求与隐私提示，帮助用户选择合适的照片。',
 115:'通过阶段名称与进度反馈说明当前处理状态，并为异常情况保留重试入口。',
 139:'工作台将素材选择、文案编辑与发布衔接集中呈现，新手引导采用高亮区域与提示气泡。',
 157:'从创作工作台进入发布页时带入图片、标题与话题，减少重复编辑。',
 175:'后台以关键指标、趋势图与治理统计呈现社区运营情况，并保留账号与会话管理入口。',
}
for k in range(15):
    title=names[k]
    page('P%02d '%(k+1)+title)
    if k==0:
        heading('5  页面原型',bm='s5')
        paragraph('本章按“原型图、页面说明、设计说明”的统一结构展示核心界面。','Small Note',after=8)
    heading('5.%d  %s'%(k+1,title),2)
    exhibit(k+1,'图 5-%d  %s原型'%(k+1,title))
    caption('表 5-%d  %s页面说明'%(k+1,title))
    rr=rows(k+4)[1:]
    for r in rr:
        r[1]=r[1].replace('主 CTA','主操作按钮').replace('单品格色','单品配色').replace('第三方/验证码','第三方或验证码').replace('高亮 + 气泡','高亮区域与提示气泡')
    table(rr,[2.4,14.6],label=True)
    note_i=91+k*6
    paragraph('设计说明：'+notes.get(note_i,ps[note_i].text),'Small Note',before=5)

page('移动端适配')
heading('5.16  移动端适配',2)
exhibit(16,'图 5-16  移动端适配原型')
copytext([179])

for group in range(2):
    page('关键业务流程 '+str(group+1))
    if group==0:
        heading('6  关键业务流程',bm='s6');copytext([181])
    else: paragraph('关键业务流程（续）','Eyebrow',after=12)
    for k in range(group*2,group*2+2):
        start=182+k*4
        heading(ps[start].text,2)
        exhibit(17+k,ps[start+2].text)
        copytext([start+3])

page('交互与状态说明')
heading('7  交互与状态说明',bm='s7');copytext([199])
caption('表 7-1  页面状态覆盖清单')
table(rows(19),[2.5,6.5,8])

page('非功能设计')
heading('8  非功能设计',bm='s8')
for i in [203,205,207,209]:
    heading(ps[i].text,2);copytext([i+1])

page('附录')
heading('9  附录',bm='s9')
heading('9.1  术语表',2)
caption('表 9-1  术语表')
table(rows(20),[3,14])
heading('9.2  交付说明',2);copytext([216])
heading('修订记录',2)
table(rows(1),[1.6,2.7,10.2,2.5])
paragraph(ps[12].text,'Small Note',before=8)

# Apply the same Chinese/Latin font to all real runs, including links and fields.
for rf in doc.element.xpath('.//w:rFonts'):
    for k in ['ascii','hAnsi','eastAsia','cs']:rf.set(qn('w:'+k),FONT)
    for k in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:rf.attrib.pop(qn('w:'+k),None)
for p in doc.paragraphs:
    p.paragraph_format.widow_control=True
doc.core_properties.title='ColorSense 智能色彩穿搭平台系统原型设计说明书'
doc.core_properties.author='ColorSense 项目组'
doc.core_properties.subject='课程大作业原型界面与交互流程设计'
doc.core_properties.keywords='ColorSense,系统原型,课程大作业'
doc.save(TARGET)
(INTERNAL/'page-plan.json').write_text(json.dumps(page_plan,ensure_ascii=False,indent=2),encoding='utf-8')
print('Saved:',TARGET)
print('Designed pages:',len(page_plan),'Embedded figures:',len(doc.inline_shapes),'Tables:',len(doc.tables))
print('Font:',FONT,'Body: 10.5pt; Headings: 17/12.5pt; A4; 2cm horizontal margins')
