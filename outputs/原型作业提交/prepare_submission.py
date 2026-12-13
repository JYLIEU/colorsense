from pathlib import Path
from docx import Document
from PIL import Image, ImageOps, ImageDraw
import io, zipfile

root = Path(__file__).resolve().parents[2]
out = Path(__file__).parent
doc = Document(root / 'docs/ColorSense_原型设计说明书.docx')
replacements = {
 '1.3  原型设计目标': '1.3  原型设计目标与建模方式',
 '本次原型设计聚焦三件事：一是把信息架构讲清楚，让评审能快速理解模块边界；二是把关键流程画完整，覆盖正常路径与异常状态；三是保证原型与真实系统一致，避免出现“原型有、系统无”的功能。全部页面统一采用浅蓝水彩背景、毛玻璃卡片与深靛蓝主色，形成稳定的视觉识别。': '本次采用 SVG 界面建模与 HTML 交互原型，围绕现有项目规划页面结构、信息层级、导航关系和业务流程。原型使用浅蓝背景、卡片容器与深靛蓝主色，覆盖 15 个桌面页面及移动端适配。图中用户、图片、指标和分析结果均为演示内容；交互说明表达预期设计，不作为全部功能已经实现的证明。',
 '前端只通过服务端 API 读写数据，不直连数据库；数据库全部业务表开启行级安全策略，仅服务端角色可访问。管理员使用独立账号与 HttpOnly 会话 Cookie，与普通用户身份隔离。': '原型要求敏感操作由服务端校验权限，用户只能访问获准的数据。普通用户认证与管理员认证采用独立入口；管理操作应保留审计记录。界面的可见性控制不能替代服务端鉴权。',
 '核心业务数据存放在关系型数据库中，图片等大文件存放在私有对象存储桶，数据库只保存资源元数据与访问策略；社区媒体与私人素材分桶管理，避免越权访问。': '当前项目采用 CloudBase Auth 与 PostgreSQL / PostgREST。社区媒体开发态采用本地隔离存储，不直接放入 public 目录。原型要求照片、私人素材与社区资源分别控制访问；正式存储方案以部署配置及接口契约为准。',
 '列表首屏优先渲染封面与标题，图片懒加载；长耗时任务（诊断分析、AI 生成）采用异步任务 + 轮询，页面刷新后仍可从任务列表恢复进度。': '列表设计优先展示封面和标题，加载时展示占位反馈。诊断分析与 AI 生成等长耗时操作应展示阶段进度、失败原因与重试入口；任务恢复机制由具体实现确定。',
 '桌面端以 1440 宽度为设计基准，最小适配到 1024；移动端以 390 宽度为基准，触控目标不小于 44×44 px。正文与背景对比度满足 WCAG AA，关键操作同时提供文字与图标，不依赖单一颜色传达状态。': '桌面端以 1440 px 宽度建模，移动端以 390 px 宽度建模。窄屏采用单列布局，关键操作保留明确文字，状态同时使用标签与颜色表达；触控区域、对比度与键盘可访问性作为后续实现的验收要求。',
 '本说明书共包含 15 个桌面端页面原型、1 组移动端适配原型、1 张功能结构图与 4 张业务流程图。原型稿统一采用 1440×900 画布，导出为 2 倍图后嵌入文档；如需可交互版本，可按本说明书的结构在墨刀 / 即时设计中复建页面并添加跳转连线。': '本说明书嵌入 15 个桌面端页面原型、1 组移动端适配原型、1 张功能结构图与 4 张业务流程图，共 21 张图。桌面页面采用 1440×900 画布。配套 HTML 原型位于 docs/prototype.html，SVG 源稿位于 docs/prototype-svg，可用于继续编辑和演示。本次交付为 SVG / HTML 建模成果及 Word 汇编。',
}
for p in doc.paragraphs:
    if p.text in replacements:
        text = replacements[p.text]
        if p.runs:
            p.runs[0].text = text
            for r in p.runs[1:]: r.text = ''
        else: p.add_run(text)
for table in doc.tables:
    for row in table.rows:
        for cell in row.cells:
            if cell.text == '/login、/auth': cell.text = '/login'
features = ['产品介绍与诊断入口','登录、注册与登录后回跳','风格偏好与个人画像采集','照片选择、预览与上传引导','阶段进度、失败提示与重试','季型结果、推荐色板与建议','单品录入、分类与筛选','条件选择与穿搭方案展示','素材选择、图文创作与发布衔接','内容浏览、搜索与标签筛选','图片浏览、互动与复刻入口','图片、标题、正文与话题编辑','个人资料、作品与收藏入口','待审内容、举报处理与审核记录','运营指标、权限与治理管理']
for row, text in zip(doc.tables[3].rows[1:], features): row.cells[-1].text = text
doc.core_properties.title = 'ColorSense 智能色彩穿搭平台原型设计'
doc.core_properties.subject = '课程大作业系统原型界面与业务流程设计'
doc.core_properties.author = 'ColorSense 项目组'
target = out / 'ColorSense_系统原型设计_作业提交版.docx'
doc.save(target)

# Inspect all embedded exhibits without altering existing source files.
imgs=[]
with zipfile.ZipFile(target) as z:
    for name in z.namelist():
        if name.startswith('word/media/'):
            im=Image.open(io.BytesIO(z.read(name))).convert('RGB')
            imgs.append((name,im.copy()))
sheet=Image.new('RGB',(1200,((len(imgs)+2)//3)*300),'#e5e7eb')
draw=ImageDraw.Draw(sheet)
for i,(name,im) in enumerate(imgs):
    thumb=ImageOps.contain(im,(390,270))
    x=(i%3)*400; y=(i//3)*300
    sheet.paste(thumb,(x,y+22)); draw.text((x+6,y+4),name,fill='black')
sheet.save(out/'exhibit-review.jpg')
print(target)
print('Embedded images:', len(doc.inline_shapes), 'Media files:',len(imgs))
print('All images decode successfully')
