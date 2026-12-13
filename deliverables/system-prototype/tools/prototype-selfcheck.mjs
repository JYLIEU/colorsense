import { chromium } from "playwright-core";
import path from "node:path";
import fs from "node:fs";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const root = path.resolve("deliverables/system-prototype/03-html-prototype");
const shots = path.resolve("deliverables/system-prototype/04-modao-prototype/screenshots");
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const files = ["P00-信息架构与导航", "P01-首页", "P07-数字衣橱", "P10-创作工作台", "P12-美学社区", "P20-后台概览", "P23-审核工作台"];
for (const f of files) {
  await page.goto("file:///" + path.join(root, "pages", `${f}.html`).replace(/\\/g, "/"), { waitUntil: "load" });
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight }));
  await page.screenshot({ path: path.join(shots, `${f}.png`), fullPage: false });
  console.log(f, JSON.stringify(overflow));
}
await browser.close();
