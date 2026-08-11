/**
 * Desktop + mobile layout/function smoke test (no full model wait required for Clear).
 */
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const PROFILE = path.join(ROOT, ".chrome-profile");
const SHOT_DIR = path.join(ROOT, ".screenshots");
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CHROME =
  process.env.CHROME_PATH ||
  ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/snap/bin/chromium"].find(
    (p) => fs.existsSync(p),
  );

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  userDataDir: PROFILE,
  protocolTimeout: 120_000,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

async function shot(page, name) {
  await page.screenshot({
    path: path.join(SHOT_DIR, name),
    fullPage: true,
  });
  console.log("shot", name);
}

async function checkLayout(page, label) {
  const data = await page.evaluate(() => {
    const hero = document.querySelector(".hero");
    const img = document.querySelector(".hero__image");
    const brand = document.querySelector(".brand");
    const h1 = document.querySelector(".hero h1");
    const clear = document.getElementById("clear");
    const generate = document.getElementById("generate");
    const input = document.getElementById("input");
    const output = document.getElementById("output");
    const heroRect = hero?.getBoundingClientRect();
    return {
      hasCover: Boolean(img?.currentSrc || img?.src),
      coverNatural: img?.naturalWidth || 0,
      brand: brand?.textContent?.trim(),
      headline: h1?.textContent?.replace(/\s+/g, " ").trim(),
      heroHeight: Math.round(heroRect?.height || 0),
      heroFullBleed: hero && heroRect.width >= window.innerWidth - 2,
      clearExists: Boolean(clear),
      generateExists: Boolean(generate),
      inputVal: input?.value || "",
      outputEmpty: !(output?.textContent || "").trim(),
      overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    };
  });
  console.log(label, data);
  if (!data.hasCover || data.coverNatural < 10) throw new Error(label + ": cover missing");
  if (!/flagship model/i.test(data.headline || "")) throw new Error(label + ": headline");
  if (!data.clearExists) throw new Error(label + ": clear button");
  if (data.overflowX) throw new Error(label + ": horizontal overflow");
  return data;
}

const page = await browser.newPage();

// Desktop
await page.setViewport({ width: 1280, height: 800 });
await page.setUserAgent(
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
);
await page.goto("http://localhost:5173/", { waitUntil: "networkidle0" });
await checkLayout(page, "desktop");
await shot(page, "layout-desktop-full.png");
await page.evaluate(() => window.scrollTo(0, 0));
await shot(page, "layout-desktop-hero.png");

// Clear button
await page.click("#clear");
const cleared = await page.evaluate(() => ({
  input: document.getElementById("input").value,
  output: document.getElementById("output").textContent,
  status: document.getElementById("status").textContent,
}));
console.log("after clear", cleared);
if (cleared.input !== "" || (cleared.output || "").trim() !== "") {
  throw new Error("Clear did not empty fields");
}

// Mobile
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.setUserAgent(
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
);
await page.reload({ waitUntil: "networkidle0" });
await checkLayout(page, "mobile");
await page.evaluate(() => window.scrollTo(0, 0));
await shot(page, "layout-mobile-hero.png");
await page.evaluate(() => document.getElementById("tool")?.scrollIntoView());
await shot(page, "layout-mobile-tool.png");

// Clear on mobile too
await page.type("#input", "temp text");
await page.evaluate(() => {
  document.getElementById("output").textContent = "temp out";
});
await page.tap("#clear");
const clearedMobile = await page.evaluate(() => ({
  input: document.getElementById("input").value,
  output: document.getElementById("output").textContent,
}));
console.log("mobile clear", clearedMobile);
if (clearedMobile.input !== "" || (clearedMobile.output || "").trim() !== "") {
  throw new Error("Mobile clear failed");
}

console.log("OK layout + clear desktop/mobile");
await browser.close();
