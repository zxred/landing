import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 850 },
  reducedMotion: process.env.MOTION ? "no-preference" : "reduce",
});
page.on("pageerror", console.log);
page.on("console", (m) => {
  console.log(m.text());
});
await page.goto("http://localhost:5173/");
await page.waitForSelector("body.ready");
await page.waitForTimeout(2400);
for (const id of process.argv.slice(2)) {
  if (id === "mobile") {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => scrollTo(0, 0));
  } else await page.locator("#" + id).evaluate((el) => el.scrollIntoView());
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/" + id + ".jpg", quality: 90 });
}
await browser.close();
