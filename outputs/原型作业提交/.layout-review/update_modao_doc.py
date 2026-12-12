from pathlib import Path
from copy import deepcopy
import io, json, shutil
from docx import Document
from docx.shared import Cm, Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

BASE=Path(__file__).parent
OUT=BASE.parent
source=OUT/'ColorSense_系统原型设计_作业提交版.docx'
target=OUT/'ColorSense_系统原型设计_墨刀更新版.docx'
d=Document(source)
samples={n:deepcopy(next(t._tbl for t in d.tables if len(t.columns)==n)) for n in [2,5]}
url='https://modao.cc/proto/design/pb2mcpVdPGApIA0zMyzV'
meta=[
('首页','/','游客、已登录用户','产品介绍、四季色板、立即诊断、衣橱与工作室入口','导航标签切换页面；诊断、灵感和历史入口分别进入对应流程。'),
('登录注册','/login','游客','产品介绍、邮箱与密码、登录注册切换、后台登录入口','邮箱登录后进入首页；后台账号从独立入口登录。'),
('照片上传','/upload','已登录用户','上传区、照片预览、拍摄建议、格式与容量、隐私提示','支持 JPG、PNG、HEIC、WebP，最大 10MB；开始诊断进入结果演示页。'),
('诊断结果','/result/[id]','已登录用户','深秋型结论、参考色板、穿衣建议、避雷颜色、场景搭配','本页为模拟结果；可进入穿搭灵感与创作工作台。'),
('历史记录','/history','已登录用户','诊断记录、穿搭日记、空状态、新诊断入口','没有记录时引导上传照片；卡片说明历史记录将保存的信息。'),
('数字衣橱','/wardrobe','已登录用户','分类统计、添加单品、图片、名称、天气、材质与主色','空衣橱状态展示录入入口；可进入搭配工作室或创作工作台。'),
('穿搭灵感','/outfit','已登录用户','今日 OOTD、天气、城市、季型提醒、场景、推荐方案','定位失败时提示手动输入城市；缺少季型时引导诊断。'),
('搭配工作室','/studio','已登录用户','单品列表、图层、自由拼贴画布、背景、撤销与保存','画布说明选择、拖动与缩放；投稿入口衔接社区发布。'),
('创作工作台','/create','已登录用户','普通图文、素材上传与预览、五平台文案、草稿与分发','图片上限 9 张；可切换 AI 模式、查看帮助或进入社区发布。'),
('新手引导','/create（引导状态）','首次使用者','遮罩、高亮区域、步骤 3/8、文案生成说明、跳过与下一步','单独展示 8 步引导中的第 3 步；跳过或下一步返回工作台演示。'),
('AI 形象图卡','/create（AI 模式）','已登录用户','图卡预览、形象方向、比例、色彩关键词、描述与生成记录','缺少个人季型时提示使用示例参数；可下载图卡或进入发布。'),
('美学社区','/community','游客、已登录用户','推荐分类、搜索、作品卡片、发布入口与热门话题','卡片进入帖子详情；真实内容为空时以标注的模拟卡片演示。'),
('帖子详情','/community/posts/[id]','游客、已登录用户','作品图、标题、作者、关注、收藏分享举报、评论与推荐','展示脱敏模拟帖子；返回入口回到社区信息流。'),
('图文发布','/community/publish','已登录用户','图片上传、可见范围、标题、正文、话题与审核提示','承接创作内容；提交审核按钮演示返回社区，正式发布以审核结果为准。'),
('个人中心','/me','已登录用户','侧栏导航、头像与资料、发布统计、空作品状态、推荐关注','可进入画像或设置；没有发布内容时引导前往工作台。'),
('双画像人设','/me/persona','已登录用户','社区画像、穿搭画像、昵称、简介、季型、偏好与隐私','预览两类画像；区分公开信息与仅本人可见的信息。'),
('账户设置','/settings','已登录用户','账号信息、隐私、通知、身份验证提示与保存入口','修改登录邮箱或注销需重新验证身份；返回入口进入个人中心。'),
('后台登录','/admin/login','管理员、审核员','独立账号登录、权限说明、安全提示、错误状态','展示用户名或密码错误状态；提供管理员与审核员入口。'),
('后台概览','/admin','管理员','用户与内容指标、审核记录、近 7 日趋势、季型分布','统计值与图表为演示数据；内容审核入口进入审核工作台。'),
('审核工作台','/moderation','审核员、管理员','待审队列、审核详情、通过驳回下架、审核备注、举报处理','队列空状态与示例详情用于说明布局；审核操作要求记录理由与审计信息。'),
]

# Preserve the existing styles, headers, and all unaffected document sections.
body=d.element.body
children=list(body)
def node_text(el):return ''.join(el.itertext())
def para_text(el):return ''.join(el.xpath('.//w:t/text()'))
def find_heading(prefix):
    sid=d.styles['Heading 1'].style_id
    return next(el for el in body if el.tag==qn('w:p') and el.xpath(f'./w:pPr/w:pStyle[@w:val="{sid}"]') and para_text(el).startswith(prefix))
start=find_heading('4  页面清单');end=find_heading('6  关键业务流程')
els=list(body);a=els.index(start);b=els.index(end)
# The preceding page-break starts chapter 4; preserve it. Remove the break before chapter 6,
# then regenerate one boundary after the new chapter 5 pages.
for el in els[a:b]:body.remove(el)
temp=Document()
def p(text='',style='Normal',after=None):
    x=temp.add_paragraph(text,style)
    if after is not None:x.paragraph_format.space_after=Pt(after)
    return x
def h(text,level=1,bm=None):
    x=p(text,'Heading '+str(level))
    if bm:
        bid=100+len(temp.element.xpath('.//w:bookmarkStart'))
        bs=OxmlElement('w:bookmarkStart');bs.set(qn('w:id'),str(bid));bs.set(qn('w:name'),bm)
        be=OxmlElement('w:bookmarkEnd');be.set(qn('w:id'),str(bid));x._p.insert(0,bs);x._p.append(be)
    return x
def br():
    x=p(after=0);x.paragraph_format.line_spacing=Pt(1);x.add_run().add_break(WD_BREAK.PAGE)
def cap(text):
    x=p(text,'Caption',6);x.alignment=WD_ALIGN_PARAGRAPH.CENTER
def tbl(data,widths,label=False):
    # Clone a styled table from the current document, replacing cell contents only.
    el=deepcopy(samples[2 if label else 5])
    for tr in el.findall(qn('w:tr')):el.remove(tr)
    from docx.table import Table
    temp.element.body.insert(len(temp.element.body)-1,el)
    t=Table(el,temp._body);t.autofit=False
    for col,w in zip(t.columns,widths):col.width=Cm(w)
    for i,vals in enumerate(data):
        r=t.add_row();r._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))
        if i==0 and not label:r._tr.get_or_add_trPr().append(OxmlElement('w:tblHeader'))
        for j,(cell,text,w) in enumerate(zip(r.cells,vals,widths)):
            cell.width=Cm(w);cell.text=text
            pp=cell.paragraphs[0];pp.style='Table Label' if label and j==0 else ('Table Head' if i==0 and not label else 'Table Body')
            pp.paragraph_format.line_spacing=1.15;pp.paragraph_format.space_after=Pt(1)
            sh=OxmlElement('w:shd');sh.set(qn('w:fill'),'315B91' if i==0 and not label else ('F1F5FA' if (label and j==0) or (not label and i%2==0) else 'FFFFFF'));cell._tc.get_or_add_tcPr().append(sh)
    return t

# Copy styles into temporary document so paragraph styles retain their intended IDs.
for style in d.styles:
    if style.style_id not in [s.style_id for s in temp.styles]:temp.styles.element.append(deepcopy(style.element))
heading_data=[['编号','页面名称','对应路由','使用角色','主要内容']]
for group in range(2):
    h('4  页面清单' if group==0 else '4  页面清单（续）',bm='s4' if group==0 else None)
    p('页面编号与墨刀“全部页面”索引一致，覆盖 20 个业务页面及状态。' if group==0 else '下表继续列出社区、个人资料与后台管理页面。')
    cap('表 4-%d  核心页面清单（%02d—%02d）'%(group+1,group*10+1,group*10+10))
    rr=heading_data+[[f'P{i+1:02}',m[0],m[1],m[2],m[3]] for i,m in enumerate(meta) if group*10<=i<group*10+10]
    tbl(rr,[1.1,2.5,3.8,2.6,7])
    br()
for i,m in enumerate(meta,1):
    if i==1:
        h('5  页面原型',bm='s5')
        p('以下图片依据墨刀单页可点击原型的同版源稿生成，画布为 1440×1024。','Small Note',8)
    h(f'5.{i}  {m[0]}',2)
    x=p(after=4);x.alignment=WD_ALIGN_PARAGRAPH.CENTER;x.paragraph_format.line_spacing=1;x.paragraph_format.keep_with_next=True
    x.add_run().add_picture(str(BASE/'modao-images'/f'P{i:02}.png'),width=Cm(17))
    temp.inline_shapes[-1]._inline.docPr.set('descr',f'墨刀原型 P{i:02} {m[0]}')
    cap(f'图 5-{i}  {m[0]}原型')
    tbl([['页面编号',f'P{i:02}'],['对应页面',m[1]],['使用角色',m[2]],['关键元素',m[3]],['交互说明',m[4]]],[2.4,14.6],True)
    p('说明：界面中的示例内容用于原型演示，页面跳转不代表已执行真实业务操作。','Small Note',3)
    br()

# Transfer embedded image relationships when inserting temporary chapter content.
for el in list(temp.element.body):
    if el.tag==qn('w:sectPr'):continue
    clone=deepcopy(el)
    styles_by_id={s.style_id:s.name for s in temp.styles}
    for prop in clone.xpath('.//w:pStyle | .//w:rStyle'):
        name=styles_by_id.get(prop.get(qn('w:val')))
        if name and name in d.styles:prop.set(qn('w:val'),d.styles[name].style_id)
    for blip in clone.xpath('.//a:blip'):
        rid=blip.get(qn('r:embed'))
        if rid:
            part=temp.part.related_parts[rid]
            newrid,_=d.part.get_or_add_image(io.BytesIO(part.blob))
            blip.set(qn('r:embed'),newrid)
    end.addprevious(clone)

# Update the page-index table and eliminate obsolete mobile/questionnaire entries.
idx=d.tables[1]
for tr in list(idx._tbl.findall(qn('w:tr')))[1:]:idx._tbl.remove(tr)
for i in range(10):
    r=idx.add_row()
    for j,k in enumerate([i,i+10]):
        r.cells[j].text=f'P{k+1:02}  {meta[k][0]}'
        r.cells[j].paragraphs[0].style='Table Body'
        r.cells[j].paragraphs[0].paragraph_format.line_spacing=1.1
        r.cells[j].paragraphs[0].paragraph_format.space_after=Pt(0)
        sh=OxmlElement('w:shd');sh.set(qn('w:fill'),'F1F5FA' if i%2 else 'FFFFFF');r.cells[j]._tc.get_or_add_tcPr().append(sh)

for pp in d.paragraphs:
    text=pp.text
    replacement=None
    if text=='15 个桌面页面原型、1 组移动端适配、4 条业务流程':replacement='20 个墨刀页面原型、4 条业务流程'
    if text.startswith('本次采用 SVG 界面建模与 HTML 交互原型'):
        replacement='本次采用墨刀单页可点击原型进行建模，围绕项目规划页面结构、信息层级、导航关系与业务流程。原型统一使用浅蓝背景、白色卡片与靛蓝主色，包含 20 个业务页面及状态。图中账号、图片、指标和分析结果均用于演示；页面跳转用于说明预期交互。'
    if text.startswith('本说明书嵌入 15 个桌面端页面原型'):
        replacement='本说明书收录墨刀原型的 20 个业务页面，另保留功能结构图与 4 张业务流程图。界面图片依据同版 HTML 源稿生成，采用 1440×1024 画布；原型中的示例内容不作为真实业务数据。墨刀项目链接：'+url
    if text.startswith('本次采用 SVG') or text.startswith('章节标题已设置'):pass
    if text.startswith('系统采用响应式布局：'):replacement='本版墨刀采用 1440×1024 桌面画布，文档按其页面内容整理。'
    if text.startswith('桌面端以 1440 px 宽度建模'):replacement='本版墨刀采用 1440×1024 桌面画布。后续窄屏适配应采用单列布局，关键操作保留明确文字，状态同时通过标签与颜色表达；触控区域、对比度与键盘可访问性作为实现验收要求。'
    if replacement:
        if pp.runs:
            pp.runs[0].text=replacement
            for run in pp.runs[1:]:run.text=''
        else:pp.add_run(replacement)
    if text in [f'{n}  {title}' for n,title in [(1,'系统概述'),(2,'角色与权限'),(3,'功能结构图'),(4,'页面清单'),(5,'页面原型'),(6,'关键业务流程'),(7,'交互与状态说明'),(8,'非功能设计'),(9,'附录')]]:
        pp.paragraph_format.space_after=Pt(2)

# Update old 7-step references to match the visible 8-step tour.
for t in d.tables:
    for row in t.rows:
        for c in row.cells:
            for pp in c.paragraphs:
                if '7 步' in pp.text:
                    text=pp.text.replace('7 步','8 步')
                    pp.text=text
                    pp.style='Table Body'
                else:
                    for run in pp.runs:run.text=run.text.replace('7 步','8 步')
    if t.cell(0,0).text=='版本':
        for cell in t.rows[0].cells:
            for pp in cell.paragraphs:pp.style='Table Head'
        rr=t.add_row()
        for cell,text in zip(rr.cells,['V1.1','2026-12-11','依据墨刀链接更新 20 个业务页面的界面图片、编号与说明','项目组']):
            cell.text=text
            for pp in cell.paragraphs:pp.style='Table Body'
for row in d.tables[0].rows:
    if row.cells[0].text=='文档版本':row.cells[1].text='V1.1'
    if row.cells[0].text=='编写日期':row.cells[1].text='2026 年 12 月 11 日'
    for cell in row.cells:
        for pp in cell.paragraphs:pp.style='Table Label' if cell is row.cells[0] else 'Table Body'
used_rids=set(d.element.xpath('.//a:blip/@r:embed'))
for rid,rel in list(d.part.rels.items()):
    if rel.reltype.endswith('/image') and rid not in used_rids:d.part.drop_rel(rid)
docpr=d.element.xpath('.//wp:docPr')
for i,el in enumerate(docpr,1):el.set('id',str(i))
update=OxmlElement('w:updateFields');update.set(qn('w:val'),'true');d.settings.element.append(update)
d.core_properties.title='ColorSense 系统原型设计说明书（墨刀更新版）'
d.save(target)
print(target)
print('Figures:',len(d.inline_shapes),'Business pages:',len(meta))
