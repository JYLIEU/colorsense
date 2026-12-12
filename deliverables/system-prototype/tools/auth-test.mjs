import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://localhost:3000";
const OUT = path.resolve("deliverables/system-prototype/02-real-browser-test");
const SHOTS = path.join(OUT, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.join(OUT, "raw"), { recursive: true });

const user = { email: process.env.CS_USER_EMAIL, password: process.env.CS_USER_PASS };
const admin = { username: process.env.CS_ADMIN_USER, password: process.env.CS_ADMIN_PASS };
const moderator = { username: process.env.CS_MOD_USER, password: process.env.CS_MOD_PASS };

const report = { userLogin: null, userPages: [], adminLogin: null, adminPages: [], moderatorLogin: null, moderatorPages: [], interactions: [] };

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ["--no-sandbox"] });

function attach(page, bucket) {
  page.on("console", (m) => { if (m.type() === "error") bucket.consoleErrors.push(m.text().slice(0, 400)); });
  page.on("response", (r) => { if (r.status() >= 400) bucket.badResponses.push(`${r.status()} ${r.url()}`.slice(0, 300)); });
}
function newBucket() { return { consoleErrors: [], badResponses: [] }; }

async function visit(page, id, route, bucket) {
  try {
    const resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForTimeout(3800);
    const h1 = (await page.locator("h1").first().textContent().catch(() => "")) || "";
    const body = (await page.locator("body").innerText().catch(() => "")).slice(0, 500);
    await page.screenshot({ path: path.join(SHOTS, `${id}.png`), fullPage: false });
    await page.screenshot({ path: path.join(SHOTS, `${id}-full.png`), fullPage: true });
    return { id, route, status: resp?.status() ?? 0, url: page.url(), h1: h1.trim().slice(0, 120), bodyStart: body.replace(/\n+/g, " | ").slice(0, 300) };
  } catch (e) {
    return { id, route, error: e.message.slice(0, 300) };
  }
}

// ============ 普通用户会话 ============
const uctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const up = await uctx.newPage();
const ub = newBucket(); attach(up, ub);

await up.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
await up.waitForTimeout(2000);
await up.getByPlaceholder("name@example.com").fill(user.email);
await up.getByPlaceholder(/密码/).first().fill(user.password);
await up.getByRole("button", { name: /邮箱登录/ }).click();
await up.waitForTimeout(6000);
report.userLogin = { url: up.url(), bodyStart: (await up.locator("body").innerText()).slice(0, 260).replace(/\n+/g, " | ") };
await up.screenshot({ path: path.join(SHOTS, "L01-user-login-result.png") });

const userRoutes = [
  ["A02-upload", "/upload"],
  ["A03-processing", "/processing"],
  ["A05-history", "/history"],
  ["B01-create", "/create"],
  ["B02-studio", "/studio"],
  ["B03-outfit", "/outfit"],
  ["B04-outfit-result", "/outfit/result"],
  ["C01-wardrobe", "/wardrobe"],
  ["D01-community", "/community"],
  ["D02-community-publish", "/community/publish"],
  ["D03-me", "/me"],
  ["D04-me-persona", "/me/persona"],
  ["D05-profile-portrait", "/profile/portrait"],
  ["D06-profile-style", "/profile/style"],
  ["D07-onboarding-style", "/onboarding/style-profile"],
  ["A08-settings", "/settings"],
  ["A09-season-autumn", "/season/autumn"],
];
for (const [id, route] of userRoutes) report.userPages.push(await visit(up, id, route, ub));

// 社区交互细节 + 帖子详情
await up.goto(BASE + "/community", { waitUntil: "domcontentloaded" });
await up.waitForTimeout(3500);
const postLinks = await up.locator('a[href^="/community/posts/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
report.interactions.push({ case: "community-post-links", count: postLinks.length, sample: postLinks.slice(0, 3) });
if (postLinks[0]) {
  report.userPages.push(await visit(up, "D08-post-detail", postLinks[0], ub));
}
// 个人主页
const userLinks = await up.locator('a[href^="/community/users/"]').evaluateAll((els) => els.map((e) => e.getAttribute("href")));
report.interactions.push({ case: "community-user-links", count: userLinks.length, sample: userLinks.slice(0, 3) });
if (userLinks[0]) report.userPages.push(await visit(up, "D09-community-user", userLinks[0], ub));

// 创作工作台模式切换
await up.goto(BASE + "/create", { waitUntil: "domcontentloaded" });
await up.waitForTimeout(4000);
await up.screenshot({ path: path.join(SHOTS, "B05-create-default.png") });
const modeButtons = await up.getByRole("button").allTextContents();
report.interactions.push({ case: "create-buttons", buttons: modeButtons.map((t) => t.trim()).filter(Boolean).slice(0, 30) });
for (const name of ["AI 形象图卡", "手动上传", "虚拟方案"]) {
  const btn = up.getByRole("button", { name: new RegExp(name) }).first();
  if (await btn.count()) {
    await btn.click().catch(() => {});
    await up.waitForTimeout(1500);
    await up.screenshot({ path: path.join(SHOTS, `B06-create-mode-${name}.png`) });
    report.interactions.push({ case: `create-mode-${name}`, ok: true });
  }
}
// 草稿保存（本地状态，不触发 AI）
const draftBtn = up.getByRole("button", { name: /保存草稿/ }).first();
if (await draftBtn.count()) {
  await draftBtn.click().catch(() => {});
  await up.waitForTimeout(2000);
  await up.screenshot({ path: path.join(SHOTS, "B07-create-save-draft.png") });
  report.interactions.push({ case: "create-save-draft", bodyStart: (await up.locator("body").innerText()).slice(0, 240).replace(/\n+/g, " | ") });
}
report.userPages.push({ id: "B01-create-auth", route: "/create", consoleErrors: ub.consoleErrors.slice(0, 8), badResponses: ub.badResponses.slice(0, 8) });
await uctx.close();

// ============ 管理员会话 ============
const actx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const ap = await actx.newPage();
const ab = newBucket(); attach(ap, ab);
await ap.goto(BASE + "/admin/login", { waitUntil: "domcontentloaded" });
await ap.waitForTimeout(2000);
await ap.getByPlaceholder(/csadmin/).fill(admin.username);
await ap.getByPlaceholder(/管理员密码/).fill(admin.password);
await ap.getByRole("button", { name: /登录管理后台/ }).click();
await ap.waitForTimeout(5000);
report.adminLogin = { url: ap.url(), bodyStart: (await ap.locator("body").innerText()).slice(0, 260).replace(/\n+/g, " | ") };
await ap.screenshot({ path: path.join(SHOTS, "E01-admin-dashboard.png"), fullPage: false });

for (const [id, route] of [["E01-admin", "/admin"], ["E02-admin-review", "/admin?tab=review"], ["E03-admin-reports", "/admin?tab=reports"], ["E04-admin-appeals", "/admin?tab=appeals"], ["E05-admin-logs", "/admin?tab=logs"]]) {
  report.adminPages.push(await visit(ap, id, route, ab));
}
// 后台导航点击
const adminTabs = ["内容审核", "帖子物理", "举报处理", "作者申诉", "审核日志", "个人账号设置"];
for (const tab of adminTabs) {
  const el = ap.getByRole("button", { name: new RegExp(tab) }).first();
  if (await el.count()) {
    await el.click().catch(() => {});
    await ap.waitForTimeout(1600);
    await ap.screenshot({ path: path.join(SHOTS, `E06-admin-tab-${tab}.png`) });
    report.interactions.push({ case: `admin-tab-${tab}`, bodyStart: (await ap.locator("body").innerText()).slice(0, 200).replace(/\n+/g, " | ") });
  }
}
report.adminPages.push({ id: "admin-console", consoleErrors: ab.consoleErrors.slice(0, 10), badResponses: ab.badResponses.slice(0, 10) });
await actx.close();

// ============ 审核员会话 ============
const mctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const mp = await mctx.newPage();
const mb = newBucket(); attach(mp, mb);
await mp.goto(BASE + "/admin/login", { waitUntil: "domcontentloaded" });
await mp.waitForTimeout(2000);
await mp.getByPlaceholder(/csadmin/).fill(moderator.username);
await mp.getByPlaceholder(/管理员密码/).fill(moderator.password);
await mp.getByRole("button", { name: /登录管理后台/ }).click();
await mp.waitForTimeout(5000);
report.moderatorLogin = { url: mp.url(), bodyStart: (await mp.locator("body").innerText()).slice(0, 260).replace(/\n+/g, " | ") };
report.moderatorPages.push(await visit(mp, "E07-moderation-authed", "/moderation", mb));
await mp.screenshot({ path: path.join(SHOTS, "E07-moderation-authed.png"), fullPage: false });
await mctx.close();

fs.writeFileSync(path.join(OUT, "raw", "auth-test.json"), JSON.stringify(report, null, 2), "utf8");
await browser.close();
console.log(JSON.stringify({ userLogin: report.userLogin, adminLogin: report.adminLogin, moderatorLogin: report.moderatorLogin, pages: report.userPages.map((p) => `${p.id} ${p.status} ${p.h1 || p.error || ""}`), admin: report.adminPages.map((p) => `${p.id} ${p.status} ${p.h1 || p.error || ""}`), mod: report.moderatorPages.map((p) => `${p.id} ${p.status} ${p.h1 || p.error || ""}`), interactions: report.interactions }, null, 2).slice(0, 5000));
