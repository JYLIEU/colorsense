import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE = "http://localhost:3000";
const OUT = path.resolve("deliverables/system-prototype/02-real-browser-test");
const SHOTS = path.join(OUT, "screenshots");
const RAW = path.join(OUT, "raw");
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(RAW, { recursive: true });

const routes = [
  ["A01-home", "/"],
  ["A02-upload", "/upload"],
  ["A03-processing", "/processing"],
  ["A04-result-preview", "/result"],
  ["A05-history", "/history"],
  ["A06-login", "/login"],
  ["A07-auth", "/auth"],
  ["A08-settings", "/settings"],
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
  ["E01-admin", "/admin"],
  ["E02-admin-login", "/admin/login"],
  ["E03-moderation", "/moderation"],
  ["A09-season-spring", "/season/spring"],
];

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
const page = await context.newPage();

const results = [];
for (const [id, route] of routes) {
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const onConsole = (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text().slice(0, 500)); };
  const onFailed = (req) => failedRequests.push(`${req.failure()?.errorText} ${req.url()}`.slice(0, 300));
  const onResponse = (res) => { if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`.slice(0, 300)); };
  page.on("console", onConsole);
  page.on("requestfailed", onFailed);
  page.on("response", onResponse);

  const started = Date.now();
  let status = 0;
  let title = "";
  let heading = "";
  let bodyLen = 0;
  try {
    const resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
    status = resp?.status() ?? 0;
    await page.waitForTimeout(4500);
    title = await page.title();
    heading = (await page.locator("h1").first().textContent({ timeout: 3000 }).catch(() => "")) || "";
    bodyLen = (await page.locator("body").innerText().catch(() => "")).length;
    await page.screenshot({ path: path.join(SHOTS, `${id}.png`), fullPage: false });
    await page.screenshot({ path: path.join(SHOTS, `${id}-full.png`), fullPage: true });
  } catch (e) {
    consoleErrors.push(`NAV_ERROR: ${e.message}`.slice(0, 500));
  }
  page.off("console", onConsole);
  page.off("requestfailed", onFailed);
  page.off("response", onResponse);

  results.push({
    id, route, status, title, heading: heading.trim().replace(/\s+/g, " ").slice(0, 120), bodyLen,
    durationMs: Date.now() - started, consoleErrors, failedRequests, badResponses,
  });
  console.log(`${id} ${route} -> ${status} ${title}`);
}

// 移动端视口抽查
const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "zh-CN", deviceScaleFactor: 2 });
const mp = await mobile.newPage();
for (const [id, route] of [["M01-home-mobile", "/"], ["M02-community-mobile", "/community"], ["M03-create-mobile", "/create"]]) {
  try {
    await mp.goto(BASE + route, { waitUntil: "domcontentloaded", timeout: 60000 });
    await mp.waitForTimeout(3500);
    await mp.screenshot({ path: path.join(SHOTS, `${id}.png`), fullPage: false });
  } catch (e) {
    console.log(`mobile ${id} error ${e.message}`);
  }
}
await mobile.close();

fs.writeFileSync(path.join(RAW, "page-scan.json"), JSON.stringify(results, null, 2), "utf8");
await browser.close();
console.log("DONE", results.length);
