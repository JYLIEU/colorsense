import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://localhost:3000";
const OUT = path.resolve("deliverables/system-prototype/02-real-browser-test");
const SHOTS = path.join(OUT, "screenshots");
fs.mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const page = await ctx.newPage();
const log = [];

async function snap(name) {
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false });
}

// 1. 首页点击“开始诊断” -> 未登录跳转
await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.getByRole("link", { name: /开始诊断/ }).first().click();
await page.waitForTimeout(3500);
log.push({ case: "guest-nav-diagnose", url: page.url(), heading: (await page.locator("h1").first().textContent().catch(() => "")) || "" });
await snap("I01-guest-redirect-login");

// 2. 登录页：空提交 + 非法邮箱
await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
const loginBtn = page.getByRole("button", { name: /邮箱登录/ });
await loginBtn.click();
await page.waitForTimeout(1200);
log.push({ case: "login-empty-submit", alert: await page.locator("p,div").filter({ hasText: /请输入|邮箱|密码/ }).first().textContent().catch(() => ""), url: page.url() });
await snap("I02-login-validation-empty");

await page.getByPlaceholder("name@example.com").fill("not-an-email");
await page.getByPlaceholder(/密码/).first().fill("123");
await loginBtn.click();
await page.waitForTimeout(1500);
log.push({ case: "login-invalid-format", url: page.url(), visibleText: (await page.locator("body").innerText()).slice(0, 300) });
await snap("I03-login-invalid-format");

// 3. 注册模式
await page.getByRole("button", { name: /^注册$/ }).click();
await page.waitForTimeout(800);
log.push({ case: "login-switch-register", url: page.url(), bodyStart: (await page.locator("body").innerText()).slice(0, 260) });
await snap("I04-register-mode");

// 4. 社区：搜索、筛选与 Tab
await page.goto(BASE + "/community", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
const search = page.getByPlaceholder(/搜索穿搭关键词/).first();
if (await search.count()) { await search.fill("深秋"); await page.getByRole("button", { name: /搜索/ }).first().click(); }
await page.waitForTimeout(2000);
log.push({ case: "community-search", url: page.url(), bodyStart: (await page.locator("body").innerText()).slice(0, 260) });
await snap("I05-community-search");
for (const tab of ["同季型", "最新", "热门", "关注"]) {
  const t = page.getByRole("button", { name: tab }).first();
  if (await t.count()) { await t.click(); await page.waitForTimeout(1200); await snap(`I06-community-tab-${tab}`); log.push({ case: `community-tab-${tab}`, bodyStart: (await page.locator("body").innerText()).slice(0, 160) }); }
}
const filterBtn = page.getByRole("button", { name: /筛选/ }).first();
if (await filterBtn.count()) { await filterBtn.click(); await page.waitForTimeout(1200); await snap("I07-community-filter-panel"); log.push({ case: "community-filter-panel", bodyStart: (await page.locator("body").innerText()).slice(0, 400) }); }

// 5. 管理员登录：错误账号
await page.goto(BASE + "/admin/login", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
await page.getByPlaceholder(/csadmin/).fill("wrong_admin");
await page.getByPlaceholder(/管理员密码/).fill("wrong-password");
await page.getByRole("button", { name: /登录管理后台/ }).click();
await page.waitForTimeout(3000);
log.push({ case: "admin-login-invalid", url: page.url(), bodyStart: (await page.locator("body").innerText()).slice(0, 300) });
await snap("I08-admin-login-invalid");

// 6. 社区发布页未登录
await page.goto(BASE + "/community/publish", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await snap("I09-publish-guest");

// 7. 季型详情页交互：点击返回
await page.goto(BASE + "/season/autumn", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2000);
await snap("I10-season-autumn");

fs.writeFileSync(path.join(OUT, "raw", "interaction-log.json"), JSON.stringify(log, null, 2), "utf8");
await browser.close();
console.log(JSON.stringify(log, null, 2).slice(0, 4000));
