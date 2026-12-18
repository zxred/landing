import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 850 },
  reducedMotion: "reduce",
});
await page.goto("http://localhost:5173/");
await page.waitForSelector("body.ready");
await page.addStyleTag({
  content:
    "html,body{background:transparent!important}body>*:not(canvas){visibility:hidden!important}",
});
for (const mobile of [false, true]) {
  if (mobile) await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  await page.screenshot({
    path: "public/" + (mobile ? "mobile" : "hero") + ".png",
    omitBackground: true,
  });
}
await browser.close();
