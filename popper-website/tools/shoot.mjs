// node shoot.mjs [width height] — screenshots the page at several scroll positions
import puppeteer from "/tmp/popper-deps/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
const [W = 1440, H = 900] = process.argv.slice(2).map(Number);
const out = process.env.OUT ?? "/tmp/shots";
const browser = await puppeteer.launch({ executablePath: "/usr/bin/google-chrome", headless: "new", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H });
const logs = [];
page.on("console", (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message}`));
page.on("requestfailed", (r) => logs.push(`[reqfail] ${r.url()} ${r.failure()?.errorText}`));
await page.goto("http://127.0.0.1:5174/" + (process.env.LANGQ ? "?lang=" + process.env.LANGQ : ""), { waitUntil: "domcontentloaded" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1200);
await page.screenshot({ path: `${out}/00-loader.png` });
await page.waitForSelector("#loaderEnter", { visible: true, timeout: 20000 }).catch(() => logs.push("enter never visible"));
await sleep(1500);
await page.screenshot({ path: `${out}/01-loader-ready.png` });
await page.click('[data-enter="quiet"]');
await sleep(3500);
await page.mouse.move(W * 0.62, H * 0.62);
await sleep(800);
await page.screenshot({ path: `${out}/02-hero.png` });
const stops = (process.env.STOPS ?? "0.5,1,1.3,2,3,4,5,6.2,7.5,9,10.5,12,13.5,15,16.5,18,20,22").split(",").map(Number);
let i = 3;
for (const s of stops) {
  await page.evaluate((y) => window.scrollTo(0, y), Math.round(s * H));
  await sleep(1400);
  await page.screenshot({ path: `${out}/${String(i++).padStart(2, "0")}-y${s}.png` });
}
const total = await page.evaluate(() => document.documentElement.scrollHeight / innerHeight);
console.log("page height (vh):", total.toFixed(1));
console.log(logs.join("\n"));
await browser.close();
