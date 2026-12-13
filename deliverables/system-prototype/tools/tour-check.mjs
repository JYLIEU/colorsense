import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = process.env.CS_BASE || "http://localhost:3000";
const OUT = path.resolve("deliverables/system-prototype/06-tour-check");
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });

await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2500);
await page.getByPlaceholder("name@example.com").fill(process.env.CS_USER_EMAIL);
await page.getByPlaceholder(/密码/).first().fill(process.env.CS_USER_PASS);
await page.getByRole("button", { name: /邮箱登录/ }).click();
await page.waitForTimeout(6000);

await page.goto(BASE + "/create", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(5000);

const dialog = page.getByRole("dialog");
const log = { steps: [], autoAppears: false, persistsAfterReload: null, manual: null };

log.autoAppears = (await dialog.count()) > 0;
if (log.autoAppears) {
  await page.screenshot({ path: path.join(OUT, "s01-step1.png") });
  for (let i = 1; i <= 8; i++) {
    const title = (await dialog.locator("h3").textContent().catch(() => ""))?.trim() ?? "";
    const counter = (await dialog.locator("span.text-\\[11px\\]").first().textContent().catch(() => ""))?.trim() ?? "";
    // 高亮框：取黄色描边元素
    const hole = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll("div"));
      const el = els.find((e) => getComputedStyle(e).borderColor === "rgb(255, 216, 107)" && getComputedStyle(e).borderWidth === "2px");
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
    });
    const tooltipRect = await dialog.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
    });
    log.steps.push({ i, title, counter, hole, tooltipVisible: tooltipRect.height > 0, tooltipRect });
    await page.screenshot({ path: path.join(OUT, `s${String(i).padStart(2, "0")}-step${i}.png`) });
    if (i < 8) {
      await dialog.getByRole("button", { name: /下一步/ }).click();
      await page.waitForTimeout(1100);
    }
  }
  await dialog.getByRole("button", { name: /开始创作/ }).click();
  await page.waitForTimeout(800);
}

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForTimeout(4500);
log.persistsAfterReload = (await page.getByRole("dialog").count()) > 0;

// 手动帮助
const help = page.getByRole("button", { name: /帮助/ }).first();
if (await help.count()) {
  await help.click();
  await page.waitForTimeout(1500);
  log.manual = (await page.getByRole("dialog").count()) > 0;
  await page.screenshot({ path: path.join(OUT, "s09-manual.png") });
  await page.getByRole("dialog").getByRole("button", { name: /跳过引导/ }).click().catch(() => {});
}

log.consoleErrors = errors.slice(0, 6);
fs.writeFileSync(path.join(OUT, "tour-check.json"), JSON.stringify(log, null, 2), "utf8");
console.log(JSON.stringify(log, null, 2));
await browser.close();
