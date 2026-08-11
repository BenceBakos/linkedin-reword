/**
 * Headless Chrome smoke test against the local server.
 * Reuses a persistent profile so the ~370MB model stays cached.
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

if (!CHROME) {
  console.error("No Chrome/Chromium found");
  process.exit(1);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  userDataDir: PROFILE,
  protocolTimeout: 1_800_000,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--enable-features=WebGPU",
    "--use-angle=swiftshader",
  ],
});

const page = await browser.newPage();
page.setDefaultTimeout(1_800_000);
// Desktop-sized viewport so hardware tier is mid/high (mobile UA forces the tiny post model).
await page.setViewport({ width: 1100, height: 800 });
await page.setUserAgent(
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
);

page.on("console", (msg) => console.log("PAGE:", msg.type(), msg.text()));
page.on("pageerror", (err) => console.log("PAGEERROR:", err.message));

console.log("Opening http://localhost:5173 …");
await page.goto("http://localhost:5173/", { waitUntil: "networkidle0" });

await page.screenshot({ path: path.join(SHOT_DIR, "01-loading.png"), fullPage: true });

console.log("Waiting for model ready…");
const readyDeadline = Date.now() + 1_200_000;
while (Date.now() < readyDeadline) {
  const snap = await page.evaluate(() => ({
    status: document.getElementById("status")?.textContent || "",
    disabled: document.getElementById("generate")?.disabled ?? true,
  }));
  if (!snap.disabled && /Ready/i.test(snap.status)) break;
  if (/Error:/i.test(snap.status)) throw new Error(snap.status);
  await new Promise((r) => setTimeout(r, 2000));
}
const readySnap = await page.evaluate(() => ({
  status: document.getElementById("status")?.textContent || "",
  disabled: document.getElementById("generate")?.disabled ?? true,
}));
if (readySnap.disabled || !/Ready/i.test(readySnap.status)) {
  throw new Error("Timed out waiting for ready: " + readySnap.status);
}

const readyStatus = await page.$eval("#status", (el) => el.textContent);
console.log("Status:", readyStatus);
await page.screenshot({ path: path.join(SHOT_DIR, "02-ready.png"), fullPage: true });

console.log("Clicking Generate…");
await page.click("#generate");

const doneDeadline = Date.now() + 1_500_000;
let status = "";
let output = "";
while (Date.now() < doneDeadline) {
  const snap = await page.evaluate(() => ({
    status: document.getElementById("status")?.textContent || "",
    output: document.getElementById("output")?.textContent || "",
  }));
  status = snap.status;
  output = snap.output;
  if (/Error:/i.test(status)) throw new Error(status);
  if (/Done\. Tap/i.test(status) && output.trim().length > 20) break;
  await new Promise((r) => setTimeout(r, 2000));
}
if (!/Done\. Tap/i.test(status)) {
  throw new Error("Timed out waiting for generation: " + status);
}

console.log("Status:", status);
console.log("----- OUTPUT -----\n" + output + "\n------------------");

await page.screenshot({ path: path.join(SHOT_DIR, "03-generated.png"), fullPage: true });

// Clipboard needs a secure context permission in headless — just verify click handler runs
await page.click("#output");
await new Promise((r) => setTimeout(r, 500));
const after = await page.$eval("#status", (el) => el.textContent);
console.log("After tap:", after);
await page.screenshot({ path: path.join(SHOT_DIR, "04-after-copy.png"), fullPage: true });

const blankLines = (output.match(/\n\n/g) || []).length;
const tags = output.match(/#[A-Za-z][A-Za-z0-9]+/g) || [];
if (blankLines < 2) {
  console.error("FAIL: expected LinkedIn-style blank lines, got", blankLines);
  process.exitCode = 1;
} else {
  console.log("OK: blank-line spacing present (", blankLines, "gaps)");
}
if (tags.length < 2) {
  console.error("FAIL: expected hashtags from separate LLM, got", tags);
  process.exitCode = 1;
} else {
  console.log("OK: hashtags", tags.join(" "));
}

await browser.close();
