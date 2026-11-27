// Spike: click the in-page benchmark headless and print its table.
const path = require("node:path");
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on("pageerror", e => console.log("pageerror:", e.message));
  await page.goto(`file://${path.join(__dirname, "..", "pixi-spike.html")}`);
  await page.waitForSelector("#bench-run");
  await page.click("#bench-run");
  await page.waitForFunction(() => globalThis.benchResults, null, { timeout: 600000 });
  console.log(JSON.stringify(await page.evaluate(() => benchResults)));
  await page.locator("#bench-panel").screenshot({ path: process.argv[2] });
  await browser.close();
})();
