// Store screenshots for the LearnNoelia native apps.
//
// The iOS/Android apps are a Capacitor shell that loads https://learnnoelia.com
// and appends "LearnNoeliaApp" to the user agent (capacitor.config.ts). This
// script opens the same live site with that token, so the screenshots show what
// the app shows: web-only purchase links are hidden by the site's own
// `.native-app .web-only` rule (src/app/globals.css).
//
// Signed-out screens only. The script never signs up, signs in, or submits a
// form; the only clicks are "Try another" and an answer button on the landing
// page's no-sign-up demo, which only reveal more of the page.
//
// Usage: node capture.mjs [outDir]   (needs `playwright` + Chromium installed)
// Env:   STORE_BASE_URL (default https://learnnoelia.com)

import { chromium } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.STORE_BASE_URL || "https://learnnoelia.com").replace(/\/$/, "");
const OUT = path.resolve(process.argv[2] || "out");
const TOKEN = "LearnNoeliaApp";

const IOS_UA = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ${TOKEN}`;
const IPAD_UA = `Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ${TOKEN}`;
const ANDROID_UA = `Mozilla/5.0 (Linux; Android 15; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36 ${TOKEN}`;

// CSS viewport x scale = the store's required pixel size.
const DEVICES = [
  { dir: "ios-6.9", width: 440, height: 956, scale: 3, ua: IOS_UA, mobile: true },     // 1320x2868
  { dir: "ios-6.5", width: 428, height: 926, scale: 3, ua: IOS_UA, mobile: true },     // 1284x2778
  // The Capacitor 8 iOS template builds for iPhone and iPad (TARGETED_DEVICE_FAMILY "1,2"),
  // so App Store Connect asks for 13-inch iPad screenshots too.
  { dir: "ipad-13", width: 1032, height: 1376, scale: 2, ua: IPAD_UA, mobile: true },  // 2064x2752
  { dir: "play-phone", width: 360, height: 640, scale: 3, ua: ANDROID_UA, mobile: true }, // 1080x1920
];

// Freeze entrance animations and the course marquee so frames are stable.
const STILL_CSS = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important;caret-color:transparent!important}`;

const report = { base: BASE, startedAt: new Date().toISOString(), urlChecks: [], devices: {}, findings: {} };

async function dismissCookieBanner(page) {
  // No cookie banner exists in the repo today; if one appears, take its most
  // private choice. Never press an "accept all" style button.
  const privateChoices = [/reject all/i, /decline/i, /only necessary/i, /necessary only/i, /essential only/i, /refuse/i];
  for (const name of privateChoices) {
    const btn = page.getByRole("button", { name });
    if (await btn.first().isVisible().catch(() => false)) {
      await btn.first().click();
      report.findings.cookieBanner = `dismissed with "${name}"`;
      return;
    }
  }
}

async function open(page, url) {
  const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  await page.addStyleTag({ content: STILL_CSS });
  await dismissCookieBanner(page);
  await page.waitForTimeout(600);
  return res;
}

async function scrollTo(page, locator, offset = 16) {
  await locator.first().evaluate((el, off) => {
    const y = el.getBoundingClientRect().top + window.scrollY - off;
    window.scrollTo(0, Math.max(0, y));
  }, offset);
  await page.waitForTimeout(400);
}

async function shoot(page, dir, name) {
  const file = path.join(OUT, dir, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

async function captureDevice(browser, d) {
  await fs.mkdir(path.join(OUT, d.dir), { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: d.width, height: d.height },
    deviceScaleFactor: d.scale,
    isMobile: d.mobile,
    hasTouch: true,
    userAgent: d.ua,
    locale: "en-US",
    colorScheme: "light",
  });
  const page = await ctx.newPage();
  const shots = [];
  const notes = [];

  // 1. Welcome screen.
  await open(page, `${BASE}/`);
  const nativeClass = await page.evaluate(() => document.documentElement.classList.contains("native-app"));
  const pricingVisible = await page.locator('a[href="/pricing"]').evaluateAll((els) =>
    els.some((el) => el.offsetParent !== null && getComputedStyle(el).display !== "none"),
  );
  notes.push(`native-app class on <html>: ${nativeClass}`, `a pricing link visible in-app: ${pricingVisible}`);
  shots.push(await shoot(page, d.dir, "01-welcome"));

  // 2. The no-sign-up demo, Spanish phrase card.
  const tryIt = page.getByTestId("try-it");
  if (await tryIt.count()) {
    await scrollTo(page, tryIt, d.dir === "ipad-13" ? 120 : 24);
    shots.push(await shoot(page, d.dir, "02-try-spanish"));

    // 3. Same demo, a Python question answered (Try another x2 -> Python).
    for (let i = 0; i < 2; i++) await tryIt.getByRole("button", { name: /try another/i }).click();
    const quiz = tryIt.getByTestId("tryit-quiz");
    if (await quiz.count()) {
      await quiz.getByRole("button", { name: /^6$/ }).first().click().catch(() => {});
      await page.waitForTimeout(400);
      await scrollTo(page, tryIt, d.dir === "ipad-13" ? 120 : 24);
      shots.push(await shoot(page, d.dir, "03-try-python"));
    } else notes.push("python quiz card not found");
  } else notes.push("try-it widget not found on the welcome page");

  // 4. How it works.
  const how = page.locator("#how");
  if (await how.count()) {
    await scrollTo(page, how);
    shots.push(await shoot(page, d.dir, "04-how-it-works"));
  } else notes.push("#how section not found");

  // 5. Subjects.
  const subjects = page.getByRole("heading", { name: /seven subjects/i });
  if (await subjects.count()) {
    await scrollTo(page, subjects);
    shots.push(await shoot(page, d.dir, "05-subjects"));
  } else notes.push("subjects heading not found");

  // 6. Sign-in screen (looked at, never submitted).
  const signIn = await open(page, `${BASE}/sign-in`);
  notes.push(`/sign-in status ${signIn?.status()}`);
  report.findings.googleButtonOnSignIn = await page.getByTestId("google-signin").count().then((n) => n > 0);
  shots.push(await shoot(page, d.dir, "06-sign-in"));

  await ctx.close();
  report.devices[d.dir] = { viewport: `${d.width}x${d.height}@${d.scale}x`, shots: shots.map((s) => path.basename(s)), notes };
}

async function checkUrls(browser) {
  // Support / privacy / deletion pages the listing points to. Status only.
  const ctx = await browser.newContext({ userAgent: IOS_UA });
  const page = await ctx.newPage();
  for (const p of ["/", "/legal/privacy", "/legal/terms", "/legal/delete-account", "/support", "/pricing"]) {
    try {
      const res = await page.goto(`${BASE}${p}`, { waitUntil: "domcontentloaded", timeout: 45_000 });
      const title = await page.title();
      const h1 = await page.locator("h1").first().textContent({ timeout: 3000 }).catch(() => null);
      report.urlChecks.push({ url: `${BASE}${p}`, status: res?.status() ?? null, finalUrl: page.url(), title, h1: h1?.trim() ?? null });
    } catch (e) {
      report.urlChecks.push({ url: `${BASE}${p}`, error: String(e).slice(0, 200) });
    }
  }
  await ctx.close();
}

async function featureGraphic(browser) {
  // Play feature graphic (1024x500), rendered from HTML using the site's own
  // brand colours (#0e1022 navy, the N mark's blue->violet gradient) and its
  // own headline from src/lib/i18n/dictionaries/en.ts.
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(`<!doctype html><html><head><style>
    html,body{margin:0;width:1024px;height:500px;background:#0e1022;color:#fff;font-family:"DejaVu Sans",Arial,sans-serif;overflow:hidden}
    .glow{position:absolute;inset:0;background:radial-gradient(600px 300px at 85% 20%,rgba(139,92,246,.35),transparent),radial-gradient(500px 280px at 10% 110%,rgba(59,108,246,.35),transparent)}
    .wrap{position:relative;height:100%;display:flex;align-items:center;gap:44px;padding:0 80px;box-sizing:border-box}
    .logo{flex:none;width:150px;height:150px;border-radius:40px;display:grid;place-items:center;font-weight:800;font-size:88px;background:linear-gradient(135deg,#3b6cf6,#8b5cf6)}
    h1{margin:0;font-size:60px;line-height:1.05;letter-spacing:-1px}
    p{margin:18px 0 0;font-size:26px;color:rgba(255,255,255,.78)}
  </style></head><body><div class="glow"></div><div class="wrap"><div class="logo">N</div>
  <div><h1>Learn anything.<br>Actually master it.</h1><p>Languages, coding, math, science &amp; more</p></div></div></body></html>`);
  await page.screenshot({ path: path.join(OUT, "play-feature-graphic.png") });
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await fs.mkdir(OUT, { recursive: true });
  await checkUrls(browser);
  for (const d of DEVICES) await captureDevice(browser, d);
  await featureGraphic(browser);
} finally {
  await browser.close();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
