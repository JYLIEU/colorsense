import fs from "node:fs";
import path from "node:path";

const OUT = path.resolve("deliverables/system-prototype/03-html-prototype");
const PAGES = path.join(OUT, "pages");
fs.mkdirSync(PAGES, { recursive: true });

const CSS = `
*{box-sizing:border-box}html,body{margin:0;padding:0}
body{background:#f4f8fe;color:#262e46;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",Arial,sans-serif;font-size:14px}
.page{width:1440px;height:900px;position:relative;overflow:hidden;background:radial-gradient(circle at 8% 6%,rgba(173,220,230,.55),transparent 34rem),radial-gradient(circle at 92% 4%,rgba(129,191,233,.42),transparent 32rem),radial-gradient(circle at 70% 70%,rgba(87,138,244,.10),transparent 36rem),linear-gradient(180deg,#f8fbff 0%,#f4f8fe 46%,#eef6ff 100%)}
.nav{position:absolute;top:0;left:0;width:100%;height:62px;display:flex;align-items:center;background:rgba(255,255,255,.88);backdrop-filter:blur(18px);border-bottom:1px solid rgba(129,191,233,.2);z-index:9}
.nav-in{width:1200px;margin:0 auto;display:flex;align-items:center}
.brand{font-size:19px;font-weight:800;color:#181698;letter-spacing:.2px}
.menu{margin-left:auto;display:flex;align-items:center;gap:25px}
.menu a{font-size:13px;color:#667694;text-decoration:none}
.menu a.on{color:#181698;font-weight:700}
.chip{margin-left:22px;display:flex;align-items:center;gap:7px;border-radius:20px;background:#fff;border:1px solid rgba(129,191,233,.45);padding:6px 13px;font-size:12px;font-weight:600;color:#181698}
.avatar{width:19px;height:19px;border-radius:50%;background:#e8eeff;color:#181698;font-size:10px;display:flex;align-items:center;justify-content:center;font-weight:700}
.main{position:absolute;left:120px;top:92px;width:1200px}
.foot{position:absolute;left:0;bottom:14px;width:100%;text-align:center;color:#8f9bb2;font-size:11px;line-height:1.7}
.glass{background:rgba(255,255,255,.72);border:1px solid rgba(129,191,233,.28);border-radius:24px;box-shadow:0 24px 60px -24px rgba(24,22,152,.12);backdrop-filter:blur(18px)}
.h1{font-size:30px;font-weight:800;color:#181698;margin:0 0 8px}
.h2{font-size:19px;font-weight:800;color:#181698;margin:0 0 8px}
.h3{font-size:15px;font-weight:700;color:#181698;margin:0 0 8px}
.sub{font-size:13px;color:#667694;line-height:1.8;margin:0}
.muted{font-size:12px;color:#8f9bb2}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;padding:0 20px;border-radius:12px;font-size:13px;font-weight:700;text-decoration:none;border:none;cursor:pointer}
.primary{background:#181698;color:#fff}
.blue{background:#578af4;color:#fff;box-shadow:0 16px 34px rgba(87,138,244,.28)}
.ghost{background:rgba(255,255,255,.66);color:#181698;border:1px solid rgba(129,191,233,.4)}
.soft{background:rgba(255,255,255,.5);color:#667694;border:1px solid rgba(129,191,233,.22)}
.row{display:flex}.gap8{gap:8px}.gap12{gap:12px}.gap16{gap:16px}.gap20{gap:20px}.col{flex-direction:column}
.tag{display:inline-flex;align-items:center;border-radius:9px;background:rgba(232,238,255,.92);color:#4b57c9;padding:4px 10px;font-size:11px;font-weight:600}
.tag.on{background:#181698;color:#fff}
.tag.amber{background:#fff6e6;color:#a06a12}
.tag.green{background:#e9f8ef;color:#2c7a4b}
.inp{background:rgba(255,255,255,.82);border:1px solid rgba(129,191,233,.34);border-radius:12px;padding:10px 13px;font-size:13px;color:#8f9bb2;display:flex;align-items:center}
.lab{font-size:12px;font-weight:700;color:#181698;margin:12px 0 6px}
.div{height:1px;background:rgba(129,191,233,.25);margin:16px 0}
.badge{display:inline-flex;align-items:center;gap:6px;border-radius:16px;background:rgba(255,255,255,.7);border:1px solid rgba(129,191,233,.3);padding:5px 12px;font-size:12px;font-weight:700;color:#181698}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
.swatch{border-radius:12px}
.table{width:100%;border-collapse:collapse;font-size:12px}
.table th{text-align:left;color:#8f9bb2;font-weight:600;padding:10px 12px;border-bottom:1px solid rgba(129,191,233,.28)}
.table td{padding:12px;border-bottom:1px solid rgba(129,191,233,.16);color:#3c4763}
.stat{font-size:26px;font-weight:800;color:#181698;margin:6px 0 2px}
.empty{border-radius:18px;border:1px dashed rgba(129,191,233,.5);background:rgba(255,255,255,.5);padding:34px;text-align:center;color:#8f9bb2;font-size:12px}
.side{width:238px;flex:0 0 238px}
.side-item{display:flex;align-items:center;gap:9px;border-radius:11px;padding:9px 12px;font-size:13px;color:#3c4763;margin-bottom:3px}
.side-item.on{background:#181698;color:#fff;font-weight:700}
.side-cap{font-size:11px;color:#8f9bb2;font-weight:700;margin:14px 0 6px 12px}
`;

const seasons = {
  spring: { name: "春型", emoji: "🌸", trait: "明亮、轻盈、带一点暖意的清透感", colors: ["#FFB08A", "#FFC9A0", "#FFE9A0", "#C8F0C0", "#B0D8FF", "#FFD4E8"] },
  summer: { name: "夏型", emoji: "🫧", trait: "柔雾、冷调、低对比", colors: ["#A9C7E8", "#C9B4DF", "#DDBFD1", "#F4F8FE"] },
  autumn: { name: "秋型", emoji: "🍂", trait: "温润、浓郁、自然", colors: ["#9A6138", "#C96B3E", "#C8A338", "#F2E4D0"] },
  winter: { name: "冬型", emoji: "❄️", trait: "清冷、高对比、利落", colors: ["#1B2D8F", "#E91B4C", "#F4F8FF", "#0F1738"] },
};

function nav(active = "", user = "rachelzcr2022") {
  const items = [
    ["P01-首页.html", "返回首页", "home"],
    ["P12-美学社区.html", "美学社区", "community"],
    ["P10-创作工作台.html", "创作工作台", "create"],
    ["P03-诊断上传.html", "开始诊断", "upload"],
    ["P07-数字衣橱.html", "我的衣橱", "wardrobe"],
    ["P09-搭配创作.html", "搭配创作", "studio"],
    ["P06-历史记录.html", "历史记录", "history"],
    ["P15-个人中心.html", "个人中心", "me"],
  ];
  const right = user
    ? `<div class="chip"><span class="avatar">${user.slice(0, 1).toUpperCase()}</span>${user}</div>`
    : `<a class="btn primary" style="margin-left:20px;height:34px;padding:0 18px" href="P02-登录注册.html">登录/注册</a>`;
  return `<div class="nav"><div class="nav-in"><a class="brand" href="P01-首页.html" style="text-decoration:none">ColorSense</a><div class="menu">${items
    .map(([href, label, key]) => `<a href="${href}" class="${active === key ? "on" : ""}">${label}</a>`)
    .join("")}</div>${right}</div></div>`;
}

function foot() {
  return `<div class="foot">ColorSense · 色彩慢慢淡出，灵感继续延展<br>© 2026 Color Lab. Built by ZCR×LYX.</div>`;
}

function page({ title, active = "", user = "rachelzcr2022", body, extra = "" }) {
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=1440"><title>${title} · ColorSense</title><style>${CSS}${extra}</style></head><body><div class="page">${nav(active, user)}<div class="main">${body}</div>${foot()}</div></body></html>`;
}

function swatches(colors, w = 92, h = 62) {
  return `<div class="row gap8">${colors.map((c) => `<div class="swatch" style="width:${w}px;height:${h}px;background:${c}"></div>`).join("")}</div>`;
}

const pages = {};

/* P01 首页 */
pages["P01-首页"] = page({
  title: "首页",
  active: "home",
  user: "",
  body: `
  <div class="glass" style="padding:40px 44px;display:flex;gap:36px;border-radius:22px">
    <div style="width:600px">
      <span class="badge">✦ AI 四季色彩诊断</span>
      <h1 style="font-size:46px;line-height:1.18;font-weight:800;color:#181698;margin:22px 0 0">上传照片，发现属于<br>你的色彩</h1>
      <p class="sub" style="margin-top:16px;font-size:15px;max-width:470px">基于前沿美学洞察，为你定制专属的个人色彩档案与搭配灵感。</p>
      <div class="row gap12" style="margin-top:26px">
        <a class="btn blue" style="height:46px;padding:0 26px" href="P03-诊断上传.html">立即诊断 →</a>
        <a class="btn ghost" style="height:46px;padding:0 22px;color:#667694" href="P08-穿搭灵感.html">穿搭灵感 →</a>
        <a class="btn ghost" style="height:46px;padding:0 22px;color:#667694" href="P06-历史记录.html">查看历史 →</a>
      </div>
    </div>
    <div class="glass" style="flex:1;padding:22px;border-radius:18px;background:rgba(255,255,255,.62)">
      <div class="row" style="align-items:center;justify-content:space-between">
        <span class="tag">夏型倾向</span><span class="muted">四季轮播</span>
      </div>
      <div class="row gap8" style="align-items:center;margin-top:10px"><span style="font-size:22px">🫧</span><span style="font-size:24px;font-weight:800;color:#181698">Summer Mist</span></div>
      <div style="margin-top:14px">${swatches(seasons.summer.colors, 78, 56)}</div>
      <div class="glass" style="margin-top:14px;padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.6)">
        <div class="row" style="justify-content:space-between;align-items:center"><span class="muted">特点</span><span class="tag">柔雾 / 清雅</span></div>
        <div style="font-size:20px;font-weight:800;color:#181698;margin-top:6px">柔雾、冷调、低对比</div>
        <div class="row gap8" style="margin-top:10px"><span class="tag">柔雾</span><span class="tag">冷调</span><span class="tag">优雅</span></div>
      </div>
      <div class="row gap8" style="margin-top:14px">
        <span class="inp" style="flex:1;justify-content:center;font-size:11px">照片色彩提取</span>
        <span class="inp" style="flex:1;justify-content:center;font-size:11px">四季倾向映射</span>
        <span class="inp" style="flex:1;justify-content:center;font-size:11px">搭配灵感生成</span>
      </div>
    </div>
  </div>
  <div class="glass" style="margin-top:22px;padding:26px 30px;border-radius:22px">
    <div style="font-size:12px;font-weight:700;color:#578af4">四季型预览</div>
    <div class="h2" style="font-size:23px;margin-top:6px">用四种色彩气质理解你的方向</div>
    <p class="sub">每一种季型都不是标签，而是一组更适合你的明度、冷暖与对比关系。</p>
    <div class="grid4" style="margin-top:18px">
      ${Object.entries(seasons)
        .map(
          ([key, s]) => `<div class="glass" style="padding:16px;border-radius:16px;background:rgba(255,255,255,.6)">
        <div class="row" style="justify-content:space-between"><span style="font-size:18px">${s.emoji}</span><span class="muted" style="font-size:11px">${key}</span></div>
        <div style="font-weight:800;color:#181698;margin-top:6px">${s.name}</div>
        <div class="muted" style="margin:4px 0 10px">${s.trait}</div>
        ${swatches(s.colors.slice(0, 4), 40, 26)}
      </div>`,
        )
        .join("")}
    </div>
  </div>`,
});

/* P02 登录注册 */
pages["P02-登录注册"] = page({
  title: "登录注册",
  user: "",
  body: `
  <div class="glass" style="width:520px;margin:52px auto 0;padding:30px 32px;border-radius:18px">
    <div style="font-size:12px;font-weight:700;color:#4b57c9">ColorSense 账户</div>
    <h1 style="font-size:26px;font-weight:800;color:#0f172a;margin:6px 0 0">欢迎来到 ColorSense</h1>
    <p class="sub" style="margin-top:10px">请选择登录或注册。完成邮箱验证后，即可保存个人形象信息并开始色彩诊断。</p>
    <div class="row" style="background:#f1f5f9;border-radius:16px;padding:4px;margin-top:20px">
      <div style="flex:1;text-align:center;background:#4f46e5;color:#fff;border-radius:12px;padding:9px;font-weight:700;font-size:13px">登录</div>
      <div style="flex:1;text-align:center;color:#4338ca;padding:9px;font-weight:700;font-size:13px">注册</div>
    </div>
    <div class="glass" style="margin-top:18px;padding:18px;border-radius:14px;background:#fff">
      <div class="h3" style="font-size:14px">邮箱登录</div>
      <div class="lab" style="margin-top:12px">邮箱</div>
      <div class="inp">name@example.com</div>
      <div class="lab">密码</div>
      <div class="inp">密码（至少 6 位）</div>
      <a class="btn primary" style="width:100%;margin-top:18px;background:#4f46e5" href="P01-首页.html">邮箱登录</a>
    </div>
    <div class="row" style="justify-content:space-between;align-items:center;margin-top:18px">
      <span class="muted">社区管理员或内容审核员？</span>
      <a class="btn ghost" style="height:32px;font-size:12px;color:#4b57c9" href="P19-后台登录.html">管理员登录</a>
    </div>
  </div>`,
});

/* P03 诊断上传 */
pages["P03-诊断上传"] = page({
  title: "照片上传",
  active: "upload",
  body: `
  <div style="width:760px;margin:16px auto 0">
    <h1 class="h1">上传一张清晰正面照</h1>
    <p class="sub" style="margin-top:8px">上传一张正面照片，模型将自动为您推理季型，AI 汇总得出您的专属风格建议。</p>
    <div class="glass" style="margin-top:22px;padding:22px;display:flex;gap:18px;border-radius:20px">
      <div style="flex:1;border:1px dashed rgba(129,191,233,.7);border-radius:16px;padding:30px 20px;text-align:center;background:rgba(255,255,255,.45)">
        <div style="font-size:30px;color:#578af4">⇪</div>
        <div class="h3" style="margin-top:8px">拖拽或点击上传照片</div>
        <div class="muted" style="margin-top:6px;line-height:1.7">建议使用正面、自然光、无遮挡照片。支持<br>JPG、PNG、HEIC、WebP，最大 10MB。</div>
        <div class="row gap8" style="justify-content:center;margin-top:16px">
          <span class="btn ghost" style="height:34px;color:#578af4">⇪ 上传图片</span>
          <span class="btn ghost" style="height:34px;color:#578af4">◎ 拍照</span>
        </div>
      </div>
      <div style="flex:1;border:1px dashed rgba(129,191,233,.45);border-radius:16px;padding:30px 20px;text-align:center;background:rgba(255,255,255,.3);display:flex;flex-direction:column;justify-content:center">
        <div style="font-size:26px;color:#a9b8cf">▣</div>
        <div class="muted" style="margin-top:10px">照片预览会显示在这里，确认清晰后再开始诊断。</div>
      </div>
    </div>
    <div class="row" style="margin-top:18px;align-items:center;gap:14px">
      <span class="btn primary" style="opacity:.45;cursor:not-allowed">开始诊断</span>
      <span class="muted">请先选择一张照片，再开始分析</span>
    </div>
    <div class="grid4" style="margin-top:22px">
      ${["正面直视镜头", "自然光或均匀灯光", "不要戴墨镜或口罩", "文件大小不超过 10MB"]
        .map((t) => `<div class="glass" style="padding:14px 16px;border-radius:16px;font-size:12px;color:#667694;background:rgba(255,255,255,.55)">${t}</div>`)
        .join("")}
    </div>
  </div>`,
});

/* P04 分析处理中 */
pages["P04-分析处理中"] = page({
  title: "分析处理中",
  active: "upload",
  body: `
  <div class="glass" style="width:720px;margin:40px auto 0;padding:40px 56px;text-align:center;border-radius:24px">
    <div style="width:92px;height:92px;border-radius:50%;border:8px solid #e6efff;border-top-color:#578af4;margin:6px auto 24px"></div>
    <h1 class="h1" style="font-size:28px">正在生成你的色彩报告</h1>
    <p class="sub" style="margin-top:8px">正在调用季型分类模型并融合 AI 解读，请稍候…</p>
    <div style="text-align:left;margin-top:26px">
      ${[
        ["✓", "照片质量与人脸区域识别", "完成", true],
        ["✓", "季型分类模型推理", "完成", true],
        ["3", "融合视觉模型与 CNN 结果", "进行中", false],
        ["4", "生成色板与穿搭建议", "等待", false],
      ]
        .map(
          ([icon, label, state, done]) => `<div class="row" style="align-items:center;gap:12px;padding:12px 0">
        <span style="width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;${done ? "background:#181698;color:#fff" : "background:#e8eeff;color:#4b57c9"}">${icon}</span>
        <span style="font-size:13px;color:${done ? "#262e46" : "#8f9bb2"}">${label}</span>
        <span class="muted" style="margin-left:auto">${state}</span>
      </div>`,
        )
        .join("")}
    </div>
    <div style="height:8px;border-radius:5px;background:#e6efff;margin-top:14px"><div style="width:68%;height:8px;border-radius:5px;background:linear-gradient(90deg,#578af4,#181698)"></div></div>
    <a class="btn ghost" style="margin-top:24px" href="P05-诊断结果.html">查看示例结果</a>
  </div>`,
});

/* P05 诊断结果 */
pages["P05-诊断结果"] = page({
  title: "诊断结果",
  active: "history",
  body: `
  <div class="row" style="align-items:flex-end;justify-content:space-between">
    <div><div class="tag">YOUR COLOR SEASON</div><h1 class="h1" style="margin-top:10px">你的个人色彩季型是「深秋型」</h1><p class="sub">Deep Autumn · 温暖、浓郁且深邃的色彩最能衬托你的气质。</p></div>
    <a class="btn ghost" href="P06-历史记录.html">← 返回历史记录</a>
  </div>
  <div class="row gap20" style="margin-top:22px;align-items:stretch">
    <div class="glass" style="width:380px;padding:20px;border-radius:22px">
      <div style="height:250px;border-radius:16px;background:linear-gradient(145deg,#efd6bd,#9b6243);position:relative;overflow:hidden">
        <div style="position:absolute;width:42%;height:70%;left:29%;top:16%;border-radius:48% 48% 20% 20%;background:rgba(255,255,255,.25)"></div>
      </div>
      <div style="text-align:center;margin-top:16px">
        <span class="tag amber">深秋型</span>
        <div style="font-size:21px;font-weight:800;color:#181698;margin-top:10px">浓郁 · 温暖 · 深邃</div>
        <div class="muted" style="margin-top:6px">适合中低明度、中低饱和度的暖色</div>
      </div>
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:18px">
      <div class="glass" style="padding:22px;border-radius:22px">
        <div class="h2" style="font-size:16px">参考色板</div>
        <div style="margin-top:14px">${swatches(["#7A3B1E", "#2F4B3F", "#6B6B3A", "#8A2E3B", "#C99A68", "#E7D2B5"], 82, 74)}</div>
        <div class="row gap8" style="margin-top:14px">
          ${["#7A3B1E", "#2F4B3F", "#6B6B3A", "#8A2E3B", "#C99A68", "#E7D2B5"].map((c) => `<span class="muted" style="width:82px;text-align:center;font-size:10px">${c}</span>`).join("")}
        </div>
        <p class="sub" style="margin-top:10px">优先选择焦糖棕、森林绿、橄榄绿与酒红，避免冰冷荧光色。</p>
      </div>
      <div class="row gap18" style="flex:1">
        <div class="glass" style="flex:1;padding:20px;border-radius:22px">
          <div class="h3">穿搭建议</div>
          <div class="sub" style="line-height:2">· 用奶油白替代纯白色<br>· 金色配饰比银色更协调<br>· 尝试麂皮、羊毛等有质感材质</div>
        </div>
        <div class="glass" style="flex:1;padding:20px;border-radius:22px">
          <div class="h3">下一步</div>
          <p class="sub">将结果加入衣橱，生成适合你的完整搭配。</p>
          <a class="btn blue" style="margin-top:12px" href="P08-穿搭灵感.html">生成穿搭灵感</a>
          <a class="btn ghost" style="margin-top:8px" href="P10-创作工作台.html">分享诊断结果</a>
        </div>
      </div>
    </div>
  </div>
  <div class="muted" style="margin-top:16px">演示说明：本页使用脱敏模拟数据，真实结果由上传照片后的模型推理生成。</div>`,
});

/* P06 历史记录 */
pages["P06-历史记录"] = page({
  title: "历史记录",
  active: "history",
  body: `
  <h1 class="h1">历史记录</h1>
  <div class="row gap8" style="margin-top:16px">
    <span class="tag on" style="padding:7px 16px">◔ 诊断记录</span>
    <span class="tag" style="padding:7px 16px;background:rgba(255,255,255,.7)">⌂ 穿搭日记</span>
  </div>
  <div class="glass" style="margin-top:20px;padding:26px 28px;border-radius:20px">
    <div class="h2" style="font-size:17px">还没有诊断记录</div>
    <p class="sub" style="margin-top:6px">上传一张正面照片后，这里会显示你的历史诊断。</p>
    <a class="btn blue" style="margin-top:16px" href="P03-诊断上传.html">去上传照片</a>
  </div>
  <div class="muted" style="margin-top:14px">当前测试账号暂无历史数据，页面按真实空状态呈现。</div>`,
});

/* P07 数字衣橱 */
pages["P07-数字衣橱"] = page({
  title: "我的衣橱",
  active: "wardrobe",
  body: `
  <div class="glass" style="padding:24px 28px;border-radius:24px">
    <span class="tag">⌂ 个人衣橱</span>
    <h1 class="h1" style="font-size:26px;margin-top:10px">rachelzcr2022 的衣橱</h1>
    <p class="sub">上传你的衣物，系统会记录主色、适穿天气与材质，后续穿搭灵感将优先从你的衣橱里挑选单品。</p>
    <a class="btn primary" style="margin-top:14px" href="P10-创作工作台.html">✎ 用衣橱去创作</a>
    <div class="row" style="background:rgba(232,238,255,.6);border-radius:16px;padding:4px;margin-top:18px">
      <div style="width:50%;text-align:center;background:#fff;border-radius:12px;padding:9px;font-weight:700;font-size:13px;color:#181698">⌂ 我的衣物</div>
      <div style="width:50%;text-align:center;padding:9px;font-weight:700;font-size:13px;color:#667694">✦ 穿搭灵感</div>
    </div>
    <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.55)">
      <div class="h3">第 1 步 · 选择衣物类型</div>
      <div class="row gap8" style="margin-top:10px">
        ${["上装", "下装", "外套", "鞋", "包包", "配饰"].map((t, i) => `<span class="tag ${i === 0 ? "on" : ""}" style="padding:6px 15px">${t}</span>`).join("")}
      </div>
      <div class="muted" style="margin-top:8px">选好类型再传图片，系统会按类型匹配适合的范围模型。</div>
      <div class="div"></div>
      <div class="h3">第 2 步 · 上传图片</div>
      <div class="row gap20" style="margin-top:12px">
        <div style="width:200px;height:150px;border:1px dashed rgba(129,191,233,.7);border-radius:14px;display:flex;align-items:center;justify-content:center;color:#a9b8cf;font-size:22px;background:rgba(255,255,255,.4)">⇪</div>
        <div style="flex:1">
          <div class="row gap16">
            <div style="flex:1"><div class="lab" style="margin-top:0">衣物名称</div><div class="inp">例如：米色针织开衫</div></div>
            <div style="width:170px"><div class="lab" style="margin-top:0">主色</div><div class="row gap8"><span style="width:36px;height:36px;border-radius:9px;background:#888888"></span><span class="inp" style="flex:1">#888888</span></div></div>
          </div>
          <div class="lab">适穿天气 <span class="muted">可多选</span></div>
          <div class="row gap8">${["春季", "夏季", "秋季", "冬季"].map((t) => `<span class="tag" style="background:#fff">${t}</span>`).join("")}<span class="tag" style="background:#fff">四季通用</span></div>
          <div class="row gap16">
            <div style="flex:1"><div class="lab">材质</div><div class="inp">请选择材质 ▾</div></div>
            <div style="flex:1"><div class="lab">适用场合（可选，逗号分隔）</div><div class="inp">例如：通勤，约会</div></div>
          </div>
        </div>
      </div>
      <a class="btn primary" style="width:100%;margin-top:16px;height:40px">✦ 加入衣橱</a>
    </div>
    <div class="row gap8" style="margin-top:16px">
      ${["全部", "上装", "下装", "外套", "鞋", "包包", "配饰"].map((t, i) => `<span class="tag ${i === 0 ? "on" : ""}" style="padding:6px 15px">${t}</span>`).join("")}
    </div>
    <div class="empty" style="margin-top:14px">还没有衣物，先从左下角「选择图片」开始吧。</div>
  </div>`,
});

/* P08 穿搭灵感 */
pages["P08-穿搭灵感"] = page({
  title: "穿搭灵感",
  active: "studio",
  body: `
  <div class="glass" style="padding:24px 28px;border-radius:24px">
    <span class="tag">✦ 穿搭灵感</span>
    <h1 class="h1" style="font-size:26px;margin-top:10px">今日 OOTD</h1>
    <div style="margin-top:12px;border-radius:12px;background:#fff8e6;border:1px solid #f3d9a4;padding:10px 14px;font-size:12px;color:#a06a12">无法获取当前位置，可手动输入城市后点击更新。</div>
    <div class="row gap18" style="margin-top:16px">
      <div class="glass" style="flex:1;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.6)">
        <div class="row" style="align-items:center;gap:10px"><span style="width:34px;height:34px;border-radius:50%;background:#e8eeff;color:#181698;display:flex;align-items:center;justify-content:center;font-weight:800">R</span><div><div style="font-weight:700;color:#181698">rachelzcr2022</div><div class="muted">⌂ 个人信息</div></div></div>
        <div style="border:1px solid rgba(129,191,233,.35);border-radius:12px;padding:12px 14px;margin-top:14px">
          <div style="font-weight:700;color:#181698;font-size:13px">还没有可用季型</div>
          <div class="muted" style="margin-top:4px">请先完成一次 AI 诊断，再生成更准确的今日穿搭。</div>
          <a class="btn blue" style="height:32px;margin-top:10px;font-size:12px" href="P03-诊断上传.html">去诊断</a>
        </div>
      </div>
      <div class="glass" style="width:520px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.6)">
        <div class="row" style="justify-content:space-between;align-items:center"><div class="h3" style="margin:0">☼ 今日天气</div><span class="tag">实时</span></div>
        <div class="row gap12" style="margin-top:12px">
          ${[["城市", "上海市"], ["天气", "薄雾"], ["气温", "14°C"]].map(([k, v]) => `<div style="flex:1;border:1px solid rgba(129,191,233,.34);border-radius:12px;padding:9px 12px;background:#fff"><div class="muted" style="font-size:10px">${k}</div><div style="font-weight:700;color:#262e46;margin-top:3px">${v}</div></div>`).join("")}
        </div>
        <div class="row gap10" style="margin-top:12px"><div class="inp" style="flex:1">上海市</div><span class="btn ghost" style="color:#578af4">⟳ 更新</span></div>
      </div>
    </div>
    <div class="glass" style="margin-top:18px;padding:20px;border-radius:18px;background:rgba(255,255,255,.55)">
      <div class="h3">我今天要…</div>
      <div class="row" style="background:#e8eeff;border-radius:14px;padding:4px;margin-top:10px">
        <div style="flex:1;text-align:center;background:#fff;border-radius:10px;padding:8px;font-weight:700;color:#181698">☀ 日常</div>
        <div style="flex:1;text-align:center;padding:8px;font-weight:700;color:#667694">✈ 旅行</div>
      </div>
      <div class="row gap12" style="margin-top:12px">${["上课", "通勤", "逛街", "咖啡店", "约会"].map((t) => `<div style="flex:1;text-align:center;border:1px solid rgba(129,191,233,.35);border-radius:12px;padding:12px;background:#fff;font-weight:600;color:#3c4763">${t}</div>`).join("")}</div>
    </div>
    <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.55)">
      <div class="h3">今日心情</div>
      <div class="row gap12" style="margin-top:10px">${["😌 放松", "🌤 清爽", "🌸 温柔", "✨ 元气"].map((t) => `<div style="flex:1;border:1px solid rgba(129,191,233,.3);border-radius:12px;padding:14px;text-align:center;background:#fff;font-size:12px;color:#3c4763">${t}</div>`).join("")}</div>
    </div>
  </div>`,
});

/* P09 搭配创作 */
pages["P09-搭配创作"] = page({
  title: "搭配创作",
  active: "studio",
  body: `
  <div class="row" style="align-items:flex-end;justify-content:space-between"><div><h1 class="h1">把喜欢，搭在一起。</h1><p class="sub">从衣橱单品与配色灵感出发，快速拼出你的今日搭配。</p></div><a class="btn ghost" href="P10-创作工作台.html">去创作工作台 →</a></div>
  <div class="row gap20" style="margin-top:22px">
    <div class="glass" style="width:760px;padding:22px;border-radius:22px">
      <div class="row" style="justify-content:space-between;align-items:center"><div class="h2" style="font-size:16px;margin:0">搭配画布</div><span class="tag">拖拽单品到画布</span></div>
      <div style="height:430px;border:1px dashed rgba(129,191,233,.6);border-radius:16px;margin-top:14px;display:flex;align-items:center;justify-content:center;color:#a9b8cf;font-size:12px;background:rgba(255,255,255,.38)">从右侧选择单品开始搭配</div>
      <div class="row gap12" style="margin-top:16px"><span class="btn primary">保存搭配</span><span class="btn ghost">清空画布</span></div>
    </div>
    <div class="glass" style="flex:1;padding:20px;border-radius:22px">
      <div class="h2" style="font-size:16px">我的单品</div>
      <div class="row gap8" style="margin-top:10px"><span class="tag on">全部</span><span class="tag">上装</span><span class="tag">下装</span><span class="tag">外套</span></div>
      <div class="grid2" style="margin-top:14px">
        ${[["焦糖风衣", "#9b5e36"], ["奶油针织", "#e6d6bd"], ["深棕直筒裤", "#4b342b"], ["森林绿半裙", "#2f4b3f"]]
          .map(([n, c]) => `<div class="glass" style="padding:10px;border-radius:14px;background:#fff"><div style="height:98px;border-radius:10px;background:${c}"></div><div style="font-size:12px;font-weight:700;color:#262e46;margin-top:8px">${n}</div></div>`)
          .join("")}
      </div>
      <div class="muted" style="margin-top:14px">衣橱为空时，可先前往「我的衣橱」上传衣物。</div>
      <a class="btn ghost" style="width:100%;margin-top:10px" href="P07-数字衣橱.html">前往我的衣橱</a>
    </div>
  </div>`,
});

/* P10 创作工作台 */
pages["P10-创作工作台"] = page({
  title: "创作工作台",
  active: "create",
  body: `
  <div class="glass" style="padding:22px 28px;border-radius:24px">
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div><h1 class="h1" style="font-size:26px">创作工作台</h1><p class="sub" style="margin-top:6px">普通图文与 AI 形象图卡随时切换；未做季型诊断、衣橱为空也可以自由创作。</p></div>
      <div class="row gap8"><span class="btn ghost" style="height:34px;font-size:12px">⇄ 一键分发</span><span class="btn primary" style="height:34px;font-size:12px">◧ 保存草稿</span><span class="btn ghost" style="height:34px;font-size:12px">▤ 我的草稿（0）</span><span class="btn ghost" style="height:34px;font-size:12px">? 帮助</span></div>
    </div>
    <div class="row gap8" style="margin-top:16px"><span class="tag on" style="padding:7px 16px">✎ 普通图文</span><span class="tag" style="padding:7px 16px;background:#fff">✦ AI 形象图卡</span></div>
    <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.5)">
      <div class="row gap8"><span class="tag" style="background:#fff">⌂ 衣橱单品</span><span class="tag on">⇪ 手动上传</span><span class="tag" style="background:#fff">✦ 虚拟方案</span></div>
      <div class="row gap20" style="margin-top:14px">
        <div style="width:55%;border:1px dashed rgba(129,191,233,.65);border-radius:14px;padding:18px;background:rgba(255,255,255,.45)">
          <span class="btn primary" style="height:32px;font-size:12px">⇪ 选择图片</span>
          <div class="muted" style="margin-top:8px">图片用于本次预览与社区图文发布，不会保存到你的衣橱。</div>
          <div style="text-align:right" class="muted">0/9 张</div>
        </div>
        <div style="flex:1;border:1px solid rgba(129,191,233,.3);border-radius:14px;padding:18px;background:#fff">
          <div class="h3" style="font-size:13px">素材预览</div>
          <div class="muted" style="margin-top:8px">选择衣橱单品、上传图片或虚拟方案后，在这里预览。</div>
        </div>
      </div>
      <div class="row" style="justify-content:space-between;align-items:center;margin-top:18px"><div><div class="h3" style="margin:0">平台文案</div><div class="muted">直接输入正文，或点击「文案生成」按当前正文和参数生成一版。</div></div><span class="btn ghost" style="color:#4b57c9;height:32px;font-size:12px">✦ 文案生成</span></div>
      <div class="row gap8" style="margin-top:12px"><span class="tag on">站内社区</span><span class="tag" style="background:#fff">小红书</span><span class="tag" style="background:#fff">朋友圈</span><span class="tag" style="background:#fff">抖音</span><span class="tag" style="background:#fff">微博</span></div>
      <div class="row" style="justify-content:space-between;margin-top:14px"><span class="lab" style="margin:0">标题</span><span class="muted">0/30</span></div>
      <div class="inp">输入标题或生成文案</div>
      <div class="row" style="justify-content:space-between;margin-top:12px"><span class="lab" style="margin:0">正文</span><span class="muted">0/2000</span></div>
      <div class="inp" style="height:74px;align-items:flex-start">输入文案或生成文案</div>
      <div class="row gap8" style="margin-top:14px"><a class="btn ghost">复制文案</a><a class="btn ghost">导出 txt</a><a class="btn primary" style="margin-left:auto" href="P14-图文发布.html">图文发布到社区</a></div>
    </div>
  </div>`,
});

/* P11 创作 AI 模式 */
pages["P11-创作AI形象图卡"] = page({
  title: "创作工作台 · AI 形象图卡",
  active: "create",
  body: `
  <div class="glass" style="padding:22px 28px;border-radius:24px">
    <div class="row" style="justify-content:space-between">
      <div><h1 class="h1" style="font-size:26px">创作工作台</h1><p class="sub" style="margin-top:6px">普通图文与 AI 形象图卡随时切换；未做季型诊断、衣橱为空也可以自由创作。</p></div>
      <div class="row gap8"><span class="btn ghost" style="height:34px;font-size:12px">⇄ 一键分发</span><span class="btn primary" style="height:34px;font-size:12px">◧ 保存草稿</span><span class="btn ghost" style="height:34px;font-size:12px">▤ 我的草稿（1）</span><span class="btn ghost" style="height:34px;font-size:12px">? 帮助</span></div>
    </div>
    <div class="row gap8" style="margin-top:16px"><span class="tag" style="padding:7px 16px;background:#fff">✎ 普通图文</span><span class="tag on" style="padding:7px 16px">✦ AI 形象图卡</span></div>
    <div class="glass" style="margin-top:16px;padding:32px;border-radius:18px;background:rgba(255,255,255,.55);text-align:center">
      <div style="font-size:28px">✦</div>
      <div class="h2" style="margin-top:10px">完成一次季型诊断后，即可生成个人形象分析图卡。</div>
      <p class="sub" style="margin-top:6px">AI 会结合你的季型色板、面部特征与穿搭偏好生成专属图卡。</p>
      <div class="row gap12" style="justify-content:center;margin-top:18px"><a class="btn primary" href="P03-诊断上传.html">去诊断</a><a class="btn ghost" href="P10-创作工作台.html">先用普通图文创作</a></div>
    </div>
    <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.5)">
      <div class="row" style="justify-content:space-between"><span class="h3" style="margin:0">草稿已保存</span><span class="tag green">本地草稿</span></div>
      <div class="muted" style="margin-top:8px">草稿保存成功，可随时从「我的草稿」继续编辑。</div>
      <div class="row gap12" style="margin-top:12px"><span class="btn ghost">继续编辑</span><span class="btn ghost">查看我的草稿（1）</span></div>
    </div>
  </div>`,
});

/* P12 美学社区 */
pages["P12-美学社区"] = page({
  title: "美学社区",
  active: "community",
  body: `
  <div class="row" style="justify-content:space-between;align-items:center"><h1 class="h1" style="font-size:26px">穿搭社区</h1><div class="row gap10"><a class="btn ghost" href="P10-创作工作台.html">✎ 去创作</a><a class="btn blue" href="P14-图文发布.html">+ 发布作品</a></div></div>
  <div class="row gap8" style="margin-top:14px"><div class="inp" style="flex:1;height:38px">搜索穿搭关键词、#标签或作者</div><span class="btn ghost" style="height:38px">搜索</span><span class="btn ghost" style="height:38px">筛选</span></div>
  <div class="row gap8" style="margin-top:14px">${["推荐", "同季型", "最新", "热门", "关注"].map((t, i) => `<span class="tag ${i === 0 ? "on" : ""}" style="padding:7px 16px">${t}</span>`).join("")}</div>
  <div class="glass" style="margin-top:20px;padding:44px;border-radius:22px;text-align:center">
    <div class="h2" style="font-size:16px">暂无符合条件的公开穿搭</div>
    <p class="sub" style="margin-top:6px">可以尝试重置筛选条件，或者发布你的第一组配色灵感。</p>
    <a class="btn blue" style="margin-top:16px" href="P14-图文发布.html">去发一条笔记</a>
  </div>
  <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:18px;background:rgba(255,255,255,.5)">
    <div class="row" style="justify-content:space-between;align-items:center"><div class="h3" style="margin:0">推荐内容（模拟数据）</div><span class="muted">真实数据依赖其他用户发帖</span></div>
    <div class="grid3" style="margin-top:12px">
      ${[["深秋通勤｜焦糖风衣", "#9b5e36", "128"], ["柔雾粉配色的周末", "#be8a8f", "96"], ["森林绿层次感", "#2f4b3f", "74"]]
        .map(([t, c, n]) => `<div style="border:1px solid rgba(129,191,233,.28);border-radius:14px;overflow:hidden;background:#fff"><div style="height:120px;background:${c}"></div><div style="padding:10px 12px"><div style="font-size:12px;font-weight:700;color:#262e46">${t}</div><div class="muted" style="margin-top:5px">♡ ${n} · 作者示例</div></div></div>`)
        .join("")}
    </div>
  </div>`,
});

/* P13 帖子详情 */
pages["P13-帖子详情"] = page({
  title: "帖子详情",
  active: "community",
  body: `
  <div class="row gap20" style="margin-top:6px">
    <div class="glass" style="width:560px;padding:16px;border-radius:22px"><div style="height:600px;border-radius:16px;background:linear-gradient(145deg,#d5b18d,#7a3b1e)"></div></div>
    <div class="glass" style="flex:1;padding:26px 28px;border-radius:22px">
      <div class="row" style="align-items:center;gap:10px"><span style="width:36px;height:36px;border-radius:50%;background:#e8eeff;color:#181698;display:flex;align-items:center;justify-content:center;font-weight:800">林</span><div><div style="font-weight:700;color:#181698">林小满</div><div class="muted">深秋型 · 2 小时前</div></div><span class="btn ghost" style="margin-left:auto;height:30px;font-size:12px">+ 关注</span></div>
      <h1 class="h1" style="font-size:24px;margin-top:20px">深秋通勤｜焦糖风衣的一周</h1>
      <p class="sub" style="margin-top:8px">最近很喜欢焦糖色和奶油白的组合。浓郁但不沉闷，再加一点金色配饰，就是很适合深秋型的通勤穿搭。</p>
      <div class="row gap8" style="margin-top:14px"><span class="tag amber">深秋型</span><span class="tag">通勤穿搭</span><span class="tag">胶囊衣橱</span></div>
      <div class="div"></div>
      <div class="row gap10"><span class="btn ghost" style="flex:1">♡ 128</span><span class="btn ghost" style="flex:1">☆ 收藏</span><a class="btn primary" style="flex:1" href="P10-创作工作台.html">复刻搭配</a></div>
      <div class="div"></div>
      <div class="h3">评论 12</div>
      ${[["秋日可可", "这个配色好温柔，已收藏！"], ["南风", "同深秋型，请问风衣版型怎么选？"]].map(([u, c]) => `<div style="margin:12px 0"><div style="font-weight:700;font-size:12px;color:#181698">${u}</div><div class="muted" style="margin-top:4px">${c}</div></div>`).join("")}
      <div class="inp" style="margin-top:16px">友善评论，交流你的穿搭灵感…</div>
      <div class="muted" style="margin-top:14px">举报入口：帖子右上角「⋯」→ 举报，可选择违规类型并提交。</div>
    </div>
  </div>`,
});

/* P14 图文发布 */
pages["P14-图文发布"] = page({
  title: "发布穿搭灵感",
  active: "community",
  body: `
  <div class="glass" style="width:980px;margin:0 auto;padding:28px 32px;border-radius:24px">
    <h1 class="h1" style="font-size:24px">发布穿搭灵感</h1>
    <p class="sub" style="margin-top:6px">分享你的配色心得与单品体验，发布后将进入内容审核。</p>
    <div class="row gap20" style="margin-top:18px">
      <div style="flex:1">
        <div class="row" style="justify-content:space-between"><span class="lab" style="margin-top:0">图片（可选，支持多图）</span><span class="muted">第 1 张自动作为封面</span></div>
        <div class="row gap10" style="margin-top:8px">
          ${["#9b5e36", "#e6d6bd", "#4b342b"].map((c) => `<div style="width:96px;height:96px;border-radius:12px;background:${c}"></div>`).join("")}
          <div style="width:96px;height:96px;border:1px dashed rgba(129,191,233,.7);border-radius:12px;display:flex;align-items:center;justify-content:center;color:#578af4;font-size:24px;background:rgba(255,255,255,.5)">+</div>
        </div>
        <div class="lab">标题</div>
        <div class="inp">加个简短标题，更容易被同季型伙伴发现</div>
        <div class="lab">正文</div>
        <div class="inp" style="height:110px;align-items:flex-start">写写这套穿搭的颜色搭配小心得、单品感受或日常场景…</div>
        <div class="lab">话题标签</div>
        <div class="row gap8"><div class="inp" style="flex:1">输入标签，例如：春季浅色、显白针织</div><span class="btn primary" style="height:38px">添加</span></div>
        <div class="row gap8" style="margin-top:10px"><span class="muted">推荐话题：</span><span class="tag">#通勤穿搭</span><span class="tag">#同季型</span><span class="tag">#胶囊衣橱</span></div>
      </div>
      <div style="width:360px">
        <div class="glass" style="padding:16px;border-radius:16px;background:rgba(255,255,255,.55)">
          <div class="h3" style="font-size:13px">发布预览</div>
          <div style="height:170px;border-radius:12px;margin-top:10px;background:linear-gradient(145deg,#d5b18d,#7a3b1e)"></div>
          <div style="font-size:13px;font-weight:700;color:#262e46;margin-top:10px">深秋通勤｜焦糖风衣的一周</div>
          <div class="muted" style="margin-top:6px">rachelzcr2022 · 深秋型</div>
          <div class="div"></div>
          <div class="sub" style="font-size:12px">公开范围：所有人可见<br>原创声明：已确认图片与内容使用权<br>复刻授权：允许同季型用户复刻搭配</div>
        </div>
        <div class="row gap10" style="margin-top:14px"><a class="btn ghost" style="flex:1" href="P10-创作工作台.html">返回编辑</a><a class="btn primary" style="flex:1" href="P15-个人中心.html">提交审核</a></div>
        <div class="muted" style="margin-top:10px">提交后状态变为「待审核」，可在个人中心查看审核结果与申诉入口。</div>
      </div>
    </div>
  </div>`,
});

/* P15 个人中心 */
pages["P15-个人中心"] = page({
  title: "个人中心",
  active: "me",
  body: `
  <div class="glass" style="padding:22px 28px;border-radius:24px">
    <div class="row" style="align-items:center;gap:18px">
      <span style="width:64px;height:64px;border-radius:50%;background:#e8eeff;color:#181698;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:800">R</span>
      <div><h1 class="h1" style="font-size:22px;margin:0">rachelzcr2022</h1><div class="muted" style="margin-top:4px">还没有完成季型诊断，先去上传一张正面照吧。</div></div>
      <a class="btn ghost" style="margin-left:auto" href="P17-账户设置.html">账户设置</a>
      <a class="btn primary" href="P16-双画像人设.html">双画像人设</a>
    </div>
    <div class="grid4" style="margin-top:20px">
      ${[["0", "已公开"], ["0", "待审核"], ["0", "获赞"], ["0", "收藏"]].map(([n, l]) => `<div class="glass" style="padding:16px;border-radius:16px;background:rgba(255,255,255,.55);text-align:center"><div class="stat">${n}</div><div class="muted">${l}</div></div>`).join("")}
    </div>
    <div class="row gap8" style="margin-top:18px">${["我的作品", "我的收藏", "消息通知", "我的关注", "屏蔽名单"].map((t, i) => `<span class="tag ${i === 0 ? "on" : ""}" style="padding:7px 16px">${t}</span>`).join("")}</div>
    <div class="glass" style="margin-top:14px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.5)">
      <div class="row" style="justify-content:space-between"><span class="h3" style="margin:0">作品数据</span><span class="muted">近 7 天 · 总览</span></div>
      <div class="empty" style="margin-top:12px">当前分组下还没有作品</div>
    </div>
    <div class="row gap16" style="margin-top:16px">
      <div class="glass" style="flex:1;padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.5)"><div class="h3" style="font-size:13px">站内消息通知</div><div class="muted" style="margin-top:8px">暂无互动或审核消息</div></div>
      <div class="glass" style="flex:1;padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.5)"><div class="h3" style="font-size:13px">我的关注（0）</div><div class="muted" style="margin-top:8px">还没有关注任何创作者</div></div>
    </div>
  </div>`,
});

/* P16 双画像人设 */
pages["P16-双画像人设"] = page({
  title: "双画像与多套创作人设",
  active: "me",
  body: `
  <div class="glass" style="padding:24px 28px;border-radius:24px">
    <span class="tag">✦ 人设与隐私</span>
    <h1 class="h1" style="font-size:26px;margin-top:10px">双画像与多套创作人设</h1>
    <p class="sub">真实画像用于色彩诊断与衣橱匹配；创作人设用于社区展示与 AI 形象图卡，可分别控制公开范围。</p>
    <div class="row gap20" style="margin-top:20px">
      <div class="glass" style="flex:1;padding:20px;border-radius:18px;background:rgba(255,255,255,.58)">
        <div class="row" style="justify-content:space-between"><div class="h3" style="margin:0">真实画像</div><span class="tag green">仅自己可见</span></div>
        <div class="grid2" style="margin-top:14px">
          ${[["脸部特征", "用于人脸裁剪与季型分析"], ["季型结果", "待完成诊断"], ["衣橱偏好", "暂无单品"], ["隐私范围", "不对社区公开"]].map(([k, v]) => `<div style="border:1px solid rgba(129,191,233,.28);border-radius:12px;padding:12px;background:#fff"><div class="muted" style="font-size:11px">${k}</div><div style="font-size:12px;color:#3c4763;margin-top:5px">${v}</div></div>`).join("")}
        </div>
        <a class="btn ghost" style="margin-top:14px" href="P03-诊断上传.html">去完成诊断</a>
      </div>
      <div class="glass" style="flex:1;padding:20px;border-radius:18px;background:rgba(255,255,255,.58)">
        <div class="row" style="justify-content:space-between"><div class="h3" style="margin:0">创作人设（0）</div><span class="tag">可公开</span></div>
        <div class="empty" style="margin-top:14px">还没有创建创作人设</div>
        <div class="muted" style="margin-top:10px">创作人设可使用昵称、风格标签与展示图片，不被真实身份绑定。</div>
        <a class="btn primary" style="margin-top:14px" href="P16-双画像人设.html">+ 新建创作人设</a>
      </div>
    </div>
    <div class="glass" style="margin-top:18px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.5)">
      <div class="h3" style="font-size:13px">隐私与展示规则</div>
      <div class="sub" style="margin-top:6px;line-height:2">· 真实照片默认不公开，仅在个人中心与诊断记录中可见。<br>· 社区发帖可选择以真实画像或创作人设展示。<br>· 屏蔽与关注关系与人设分离保存。</div>
    </div>
  </div>`,
});

/* P17 账户设置 */
pages["P17-账户设置"] = page({
  title: "账户设置",
  active: "me",
  body: `
  <div class="glass" style="width:900px;margin:0 auto;padding:26px 30px;border-radius:24px">
    <h1 class="h1" style="font-size:24px">管理你的 ColorSense 账户</h1>
    <p class="sub" style="margin-top:6px">账号信息、隐私与数据管理。</p>
    <div class="grid2" style="margin-top:18px">
      <div class="glass" style="padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.55)">
        <div class="h3">账号信息</div>
        <div class="lab">昵称</div><div class="inp">rachelzcr2022</div>
        <div class="lab">个人简介</div><div class="inp" style="height:64px;align-items:flex-start">还没有填写个人简介</div>
        <div class="lab">邮箱</div><div class="inp">ra****@163.com</div>
        <span class="btn primary" style="margin-top:14px">保存资料</span>
      </div>
      <div class="glass" style="padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.55)">
        <div class="h3">隐私与安全</div>
        <div class="row" style="justify-content:space-between;padding:10px 0"><span class="sub">个人照片仅自己可见</span><span class="tag green">已开启</span></div>
        <div class="row" style="justify-content:space-between;padding:10px 0"><span class="sub">允许同季型用户复刻我的搭配</span><span class="tag">可配置</span></div>
        <div class="row" style="justify-content:space-between;padding:10px 0"><span class="sub">接收审核与互动通知</span><span class="tag green">已开启</span></div>
        <div class="div"></div>
        <div class="h3" style="font-size:13px">数据管理</div>
        <div class="row gap10" style="margin-top:10px"><span class="btn ghost">导出我的数据</span><span class="btn ghost" style="color:#c2410c">删除诊断记录</span></div>
        <div class="muted" style="margin-top:10px">删除操作不可恢复，需二次确认。</div>
      </div>
    </div>
    <div class="glass" style="margin-top:16px;padding:16px 20px;border-radius:16px;background:rgba(255,255,255,.5)">
      <div class="row" style="justify-content:space-between"><span class="sub">社区管理员或内容审核员？</span><a class="btn ghost" style="height:30px;font-size:12px" href="P19-后台登录.html">前往管理后台</a></div>
    </div>
  </div>`,
});

/* P18 四季型详情 */
pages["P18-四季型详情"] = page({
  title: "秋型详情",
  user: "",
  body: `
  <div class="glass" style="width:900px;margin:0 auto;padding:26px 32px;border-radius:24px">
    <div class="row" style="justify-content:space-between;align-items:center"><span class="tag">✦ 四季型详情</span><a class="btn ghost" style="height:30px;font-size:12px" href="P01-首页.html">← 返回首页</a></div>
    <div style="font-size:30px;margin-top:14px">🍂 <span style="font-size:26px;font-weight:800;color:#181698">秋型</span></div>
    <p class="sub" style="margin-top:4px">温润、浓郁、自然</p>
    <div class="glass" style="margin-top:16px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.55)">
      <div class="h3">本季型概述</div>
      <p class="sub" style="margin-top:6px">秋型人的色彩核心是温润与浓郁。更适合偏暖、中低明度、带一点自然灰调的颜色，例如焦糖棕、橄榄绿、砖红与燕麦色。</p>
      <div class="row gap8" style="margin-top:10px"><span class="tag">温润</span><span class="tag">浓郁</span><span class="tag">自然</span><span class="tag">中低对比</span></div>
    </div>
    <div class="row gap18" style="margin-top:16px">
      <div class="glass" style="flex:1;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.55)">
        <div class="h3">参考色板</div>
        <div style="margin-top:12px">${swatches(seasons.autumn.colors, 74, 56)}</div>
        <div class="row gap8" style="margin-top:8px">${seasons.autumn.colors.map((c) => `<span class="muted" style="width:74px;text-align:center;font-size:10px">${c}</span>`).join("")}</div>
      </div>
      <div class="glass" style="flex:1;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.55)">
        <div class="h3">穿搭要点</div>
        <div class="sub" style="line-height:2">· 优先使用暖调与自然色<br>· 用材质层次替代高饱和撞色<br>· 金色、琥珀色配饰更协调</div>
        <div class="row gap8" style="margin-top:10px"><span class="tag">暖调</span><span class="tag">材质感</span><span class="tag">低对比</span></div>
      </div>
    </div>
    <div class="glass" style="margin-top:16px;padding:16px 20px;border-radius:16px;background:rgba(255,255,255,.5)"><div class="h3" style="font-size:13px">案例分析</div><div class="grid2" style="margin-top:10px"><div class="empty" style="padding:18px">赵雪思 · 轻盈明亮、带少年感的清透气质</div><div class="empty" style="padding:18px">周也 · 清新、通透、偏轻快的明亮感</div></div></div>
  </div>`,
});

/* P19 后台登录 */
pages["P19-后台登录"] = page({
  title: "社区管理后台登录",
  user: "",
  extra: `.adminnav{background:#fff;border-bottom:1px solid rgba(129,191,233,.25)}.adminnav .brand{font-size:16px}`,
  body: `
  <div class="glass" style="width:470px;margin:38px auto 0;padding:28px 30px;border-radius:20px">
    <span class="tag">⊙ Admin & Moderator Authentication</span>
    <h1 style="font-size:24px;font-weight:800;color:#181698;margin:12px 0 0">社区管理后台登录</h1>
    <p class="sub" style="margin-top:8px">使用服务端授权的管理员 / 审核员用户名与密码登录，不要求邮箱或手机号，不开放公开注册。</p>
    <div class="lab">管理员用户名</div><div class="inp">👤 例如：csadmin</div>
    <div class="lab">密码</div><div class="inp">🔒 请输入管理员密码</div>
    <a class="btn primary" style="width:100%;margin-top:18px;height:42px" href="P20-后台概览.html">🔒 登录管理后台</a>
    <div class="row" style="justify-content:space-between;margin-top:16px"><span class="muted">需要登录普通社区账号？</span><a class="muted" href="P02-登录注册.html" style="color:#4b57c9">← 返回普通用户登录</a></div>
    <div style="margin-top:16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;font-size:11px;color:#64748b;line-height:1.8">安全提示：连续输错密码 5 次将触发 15 分钟临时锁定；管理员账号仅可通过服务端 CLI 脚本（npm run admin:create）创建，普通用户无法通过注册或接口提权进入后台。</div>
  </div>`,
});

/* P20 后台概览 */
const adminShell = (active, inner) => `
  <div style="position:absolute;left:0;top:62px;width:100%;height:38px;background:rgba(255,255,255,.7);border-bottom:1px solid rgba(129,191,233,.2)"></div>
  <div class="row" style="align-items:center;justify-content:space-between;margin-bottom:10px">
    <div class="row" style="align-items:center;gap:10px"><span style="font-size:16px;font-weight:800;color:#181698">⊙ ColorSense 管理后台</span><span class="tag">超级管理员 · csadmin</span></div>
    <div class="row gap8"><a class="btn ghost" style="height:30px;font-size:12px" href="P12-美学社区.html">返回社区 ↗</a><span class="btn ghost" style="height:30px;font-size:12px">⟳ 刷新</span><span class="btn ghost" style="height:30px;font-size:12px;color:#dc2626">⇥ 退出登录</span></div>
  </div>
  <div class="row gap20" style="margin-top:4px">
    <div class="glass side" style="padding:14px 10px;border-radius:20px;height:640px">
      <div style="padding:6px 12px"><div style="font-weight:800;color:#181698;font-size:13px">管理员(csadmin)</div><div class="muted" style="margin-top:3px;font-size:11px">账号：@csadmin</div><div class="muted" style="margin-top:2px;font-size:11px">会话隔离：cs_admin_session</div></div>
      <div class="side-cap">概览</div>
      <div class="side-item ${active === "dash" ? "on" : ""}">▦ 工作台概览</div>
      <div class="side-item ${active === "board" ? "on" : ""}">▤ 运营看板</div>
      <div class="side-cap">内容治理</div>
      ${[["review", "⊙ 内容审核", "0"], ["posts", "▤ 帖子管理", "0"], ["reports", "⚑ 举报处理", "0"], ["appeals", "▷ 作者申诉", "0"], ["logs", "▦ 审核日志", ""]]
        .map(([k, l, n]) => `<div class="side-item ${active === k ? "on" : ""}">${l}<span style="margin-left:auto;font-size:11px">${n}</span></div>`)
        .join("")}
      <div class="side-cap">系统与账号</div>
      <div class="side-item ${active === "accounts" ? "on" : ""}">⚙ 账号管理<span style="margin-left:auto;font-size:11px">2</span></div>
      <div class="side-item ${active === "profile" ? "on" : ""}">◔ 个人账号设置</div>
    </div>
    <div style="flex:1">${inner}</div>
  </div>`;

pages["P20-后台概览"] = page({
  title: "管理后台 · 工作台概览",
  user: "",
  body: adminShell(
    "dash",
    `
  <div class="glass" style="padding:20px 24px;border-radius:20px">
    <div class="row" style="justify-content:space-between"><div><h1 class="h1" style="font-size:22px;margin:0">工作台概览</h1><p class="sub" style="margin-top:6px">基于 CloudBase 实时数据的社区内容审核、举报申诉与治理总览。</p></div><div style="text-align:right"><div class="muted">操作身份：csadmin（超级管理员）</div><div class="muted" style="margin-top:4px">最近登录：2026/12/10 19:33</div></div></div>
    <div class="grid4" style="margin-top:16px">
      ${[["待审核帖子", "0", "点击进入内容审核"], ["已发布帖子", "0", "公开社区可见作品"], ["已拒绝 / 已下架", "0", "拒绝 0 · 下架 0"], ["待处理举报", "0", "已结案 0 条"]].map(([l, n, d]) => `<div class="glass" style="padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.55)"><div class="muted">${l}</div><div class="stat" style="font-size:24px">${n}</div><div class="muted" style="font-size:11px">${d}</div></div>`).join("")}
    </div>
    <div class="grid3" style="margin-top:12px">
      ${[["待处理申诉", "0", "已解决 0 条"], ["审核审计日志", "0", "最近 100 条可追溯记录"], ["后台授权账号", "2", "应用中 · 仅管理员可见"]].map(([l, n, d]) => `<div class="glass" style="padding:14px 16px;border-radius:14px;background:rgba(255,255,255,.55)"><div class="muted">${l}</div><div class="stat" style="font-size:24px">${n}</div><div class="muted" style="font-size:11px">${d}</div></div>`).join("")}
    </div>
    <div class="row gap20" style="margin-top:16px">
      <div class="glass" style="flex:1.2;padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.5)"><div class="row" style="justify-content:space-between"><span class="h3" style="margin:0">待处理内容与工单</span><a class="muted" style="color:#4b57c9" href="P21-内容审核.html">去审核 →</a></div><div class="empty" style="margin-top:12px">当前没有待审核帖子。</div><div class="row gap12" style="margin-top:12px"><div class="glass" style="flex:1;padding:10px 12px;border-radius:12px;background:#fff"><span class="muted">待核查举报</span><span style="float:right;font-weight:800;color:#181698">0</span></div><div class="glass" style="flex:1;padding:10px 12px;border-radius:12px;background:#fff"><span class="muted">待解决申诉</span><span style="float:right;font-weight:800;color:#181698">0</span></div></div></div>
      <div class="glass" style="flex:1;padding:16px 18px;border-radius:16px;background:rgba(255,255,255,.5)"><div class="row" style="justify-content:space-between"><span class="h3" style="margin:0">最近审核动态</span><a class="muted" style="color:#4b57c9" href="P21-内容审核.html">查看全部日志 →</a></div><div class="empty" style="margin-top:12px">暂无审核审计动态。</div></div>
    </div>
  </div>`,
  ),
});

/* P21 内容审核 */
pages["P21-内容审核"] = page({
  title: "管理后台 · 内容审核",
  user: "",
  body: adminShell(
    "review",
    `
  <div class="glass" style="padding:20px 24px;border-radius:20px">
    <div class="row" style="justify-content:space-between;align-items:center"><div><div class="h1" style="font-size:20px;margin:0">内容审核</div><div class="muted" style="margin-top:5px">审核用户投稿作品，核查内容合规性</div></div><span class="tag amber">待审核 0</span></div>
    <div class="row gap8" style="margin-top:14px"><span class="tag on">待审核</span><span class="tag">已通过</span><span class="tag">已拒绝</span><span class="tag">已下架</span><div class="inp" style="margin-left:auto;width:250px">搜索标题 / 作者</div></div>
    <div class="glass" style="margin-top:14px;border-radius:16px;overflow:hidden;background:#fff">
      <table class="table"><tr><th>作品</th><th>作者</th><th>提交时间</th><th>状态</th><th>操作</th></tr>
        ${[["深秋通勤｜焦糖风衣", "林小满", "今天 10:24", "待审核"], ["柔雾粉配色的一周", "南风", "昨天 21:12", "待审核"]].map(([t, u, d, s]) => `<tr><td><div class="row" style="align-items:center;gap:10px"><span style="width:38px;height:38px;border-radius:8px;background:#9b5e36"></span>${t}</div></td><td>${u}</td><td>${d}</td><td><span class="tag amber">${s}</span></td><td><span class="tag" style="background:#eef2ff;color:#4b57c9">审核通过并公开</span></td></tr>`).join("")}
      </table>
      <div class="empty" style="border:none;border-radius:0;padding:26px">示例数据：真实审核队列当前为空，操作将写入不可篡改审计日志。</div>
    </div>
  </div>`,
  ),
});

/* P22 举报处理 */
pages["P22-举报处理"] = page({
  title: "管理后台 · 举报处理",
  user: "",
  body: adminShell(
    "reports",
    `
  <div class="glass" style="padding:20px 24px;border-radius:20px">
    <div class="row" style="justify-content:space-between;align-items:center"><div><div class="h1" style="font-size:20px;margin:0">举报处理</div><div class="muted" style="margin-top:5px">核查社区用户提交的违规举报工单，并记录处理结论</div></div><span class="tag amber">待处理 0</span></div>
    <div class="row gap8" style="margin-top:14px"><span class="tag on">待处理</span><span class="tag">已处理</span><span class="tag">已驳回</span></div>
    <div class="row gap20" style="margin-top:14px">
      <div class="glass" style="flex:1.4;border-radius:16px;overflow:hidden;background:#fff">
        <table class="table"><tr><th>被举报内容</th><th>举报类型</th><th>时间</th><th>状态</th></tr>
          <tr><td>深秋通勤｜焦糖风衣</td><td>涉嫌抄袭</td><td>2 小时前</td><td><span class="tag amber">待处理</span></td></tr>
          <tr><td>柔雾粉配色的一周</td><td>不友善评论</td><td>4 小时前</td><td><span class="tag amber">待处理</span></td></tr>
        </table>
        <div class="empty" style="border:none;border-radius:0;padding:24px">示例数据，真实举报队列当前为空</div>
      </div>
      <div class="glass" style="flex:1;padding:18px;border-radius:16px;background:rgba(255,255,255,.55)">
        <div class="h3">处理结论</div>
        <div class="lab">处理动作</div><div class="inp">下架目标内容 ▾</div>
        <div class="lab">处理说明</div><div class="inp" style="height:80px;align-items:flex-start">填写核查依据与处理说明</div>
        <div class="row gap10" style="margin-top:14px"><span class="btn primary" style="flex:1">提交处理</span><span class="btn ghost" style="flex:1">驳回举报</span></div>
        <div class="muted" style="margin-top:10px">处理结果将同步通知举报人与被举报作者。</div>
      </div>
    </div>
  </div>`,
  ),
});

/* P23 审核工作台 */
pages["P23-审核工作台"] = page({
  title: "独立内容审核与治理工作台",
  active: "",
  body: `
  <a class="btn ghost" style="height:30px;font-size:12px;margin-bottom:12px" href="P12-美学社区.html">← 返回社区</a>
  <div class="glass" style="padding:24px 28px;border-radius:22px">
    <div class="h1" style="font-size:22px">⊙ 独立内容审核与治理工作台</div>
    <p class="sub" style="margin-top:6px">所有审核通过、驳回、下架、举报与申诉裁决均实时写入不可篡改审计日志，并同步影响复刻授权与公开检索。</p>
    <div class="row gap10" style="margin-top:12px"><a class="btn primary" style="height:32px;font-size:12px" href="P20-后台概览.html">前往主管理后台 (admin)</a><span class="muted" style="align-self:center">推荐使用全新集成管理后台处理审核、举报、申诉及管理员账号。</span></div>
  </div>
  ${[
    ["待审核投稿（0）", "当前没有待审核的投稿。"],
    ["待处理举报（0）", "当前没有待处理的举报工单。"],
    ["待处理申诉（0）", "当前没有待处理的申诉。"],
  ]
    .map(([t, d]) => `<div class="glass" style="margin-top:16px;padding:20px 24px;border-radius:18px"><div class="h3">${t}</div><div class="muted" style="margin-top:6px">${d}</div></div>`)
    .join("")}
  <div class="row gap16" style="margin-top:16px">
    <div class="glass" style="flex:1;padding:18px 22px;border-radius:16px"><div class="h3" style="font-size:13px">近期已处置/下架作品（0）</div></div>
    <div class="glass" style="flex:1;padding:18px 22px;border-radius:16px"><div class="h3" style="font-size:13px">最近审核审计日志（0）</div></div>
  </div>
  <div class="muted" style="margin-top:14px">当前登录身份：审核员 csmoderator（独立管理员会话）。</div>`,
});

/* P00 信息架构 */
pages["P00-信息架构与导航"] = page({
  title: "系统信息架构",
  user: "",
  extra: `.ia-col{flex:1;background:rgba(255,255,255,.62);border:1px solid rgba(129,191,233,.3);border-radius:16px;padding:14px 16px}.ia-i{font-size:12px;color:#3c4763;padding:5px 0;border-bottom:1px dashed rgba(129,191,233,.25)}`,
  body: `
  <h1 class="h1" style="font-size:26px">系统信息架构与页面导航</h1>
  <p class="sub" style="margin-top:6px">依据真实路由梳理：公开页 → 登录门禁 → 普通用户业务；管理员/审核员使用独立后台会话。</p>
  <div class="row gap16" style="margin-top:18px">
    <div class="ia-col"><div class="h3" style="font-size:13px">公开访问</div>${["P01 首页 /", "P18 四季型详情 /season/[season]", "P02 登录注册 /login", "P19 后台登录 /admin/login", "P12 美学社区 /community（空态）"].map((t) => `<div class="ia-i">${t}</div>`).join("")}</div>
    <div class="ia-col"><div class="h3" style="font-size:13px">AI 色彩诊断</div>${["P03 照片上传 /upload", "P04 分析处理 /processing", "P05 诊断结果 /result/[id]", "P06 历史记录 /history", "风格问卷 /onboarding/style-profile"].map((t) => `<div class="ia-i">${t}</div>`).join("")}</div>
    <div class="ia-col"><div class="h3" style="font-size:13px">衣橱与穿搭</div>${["P07 数字衣橱 /wardrobe", "P08 穿搭灵感 /outfit", "穿搭结果 /outfit/result", "P09 搭配创作 /studio"].map((t) => `<div class="ia-i">${t}</div>`).join("")}</div>
    <div class="ia-col"><div class="h3" style="font-size:13px">创作与社区</div>${["P10 创作工作台 /create", "P11 AI 形象图卡", "P12 美学社区 /community", "P13 帖子详情 /community/posts/[id]", "P14 图文发布 /community/publish", "P15 个人中心 /me", "P16 双画像 /me/persona", "P17 账户设置 /settings"].map((t) => `<div class="ia-i">${t}</div>`).join("")}</div>
    <div class="ia-col"><div class="h3" style="font-size:13px">管理与审核</div>${["P19 后台登录 /admin/login", "P20 工作台概览 /admin", "P21 内容审核", "P22 举报处理", "作者申诉 / 审计日志", "P23 审核工作台 /moderation"].map((t) => `<div class="ia-i">${t}</div>`).join("")}</div>
  </div>
  <div class="glass" style="margin-top:18px;padding:18px 22px;border-radius:18px;background:rgba(255,255,255,.5)">
    <div class="h3">核心业务链路</div>
    <div class="row gap12" style="margin-top:10px">
      ${[
        ["诊断", "上传 → 处理 → 结果 → 历史"],
        ["创作", "工作台 → 文案 → 草稿 → 发布"],
        ["社区", "浏览 → 详情 → 互动 → 发布 → 审核"],
        ["治理", "举报 → 后台处理 → 通知反馈"],
      ].map(([t, d]) => `<div style="flex:1;border:1px solid rgba(129,191,233,.3);border-radius:12px;padding:12px;background:#fff"><div style="font-weight:700;color:#181698;font-size:13px">${t}</div><div class="muted" style="margin-top:6px">${d}</div></div>`).join("")}
    </div>
  </div>`,
});

/* 写入文件 */
const files = [];
for (const [name, html] of Object.entries(pages)) {
  fs.writeFileSync(path.join(PAGES, `${name}.html`), html, "utf8");
  files.push({ name, file: `${name}.html`, size: Buffer.byteLength(html) });
}

const index = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>ColorSense 原型索引</title><style>
body{margin:0;padding:28px 32px;background:#f4f8fe;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#181698}
h1{font-size:24px;margin:0 0 6px}p{color:#667694;font-size:13px;margin:0 0 20px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
a{display:block;background:#fff;border:1px solid rgba(129,191,233,.32);border-radius:14px;padding:14px 16px;text-decoration:none;color:#262e46;font-size:13px;box-shadow:0 10px 30px -18px rgba(24,22,152,.2)}
a b{display:block;color:#181698;font-size:13px;margin-bottom:5px}span{font-size:11px;color:#8f9bb2}
</style></head><body><h1>ColorSense AI 系统高保真交互原型</h1><p>共 ${files.length} 个页面，1440×900 画布，样式取自运行中的真实系统（分支 B1）。点击进入任一页面，页面内导航可跳转。</p><div class="grid">${files
  .map((f) => `<a href="pages/${f.file}" target="_blank"><b>${f.name}</b><span>${f.file} · ${(f.size / 1024).toFixed(1)} KB</span></a>`)
  .join("")}</div></body></html>`;
fs.writeFileSync(path.join(OUT, "index.html"), index, "utf8");

fs.writeFileSync(
  path.join(OUT, "README.md"),
  `# ColorSense AI 系统高保真交互原型（HTML）\n\n- 画布：1440×900\n- 页面数：${files.length}\n- 视觉依据：本地运行的真实系统（Next.js 14.2.24，分支 B1），主色 #181698、辅助色 #578af4、背景 #f4f8fe、玻璃卡片与 24px 圆角\n- 入口：index.html\n- 说明：原型为脱敏模拟数据，不依赖数据库、CloudBase 或 AI 服务；页面内导航链接可相互跳转。\n\n## 页面清单\n\n${files.map((f) => `- ${f.name}`).join("\n")}\n`,
  "utf8",
);

console.log(JSON.stringify(files, null, 2));
