import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1200, height: 800 },
  reducedMotion: "reduce",
});
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.setDefaultTimeout(45000);
try {
  await page.goto("http://localhost:5173/");
  await page.waitForSelector("body.ready");
  await page.locator("aside .pill").click();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("dentist-consent")),
    "yes",
  );
  await page.locator(".objects button").first().press("Enter");
  await page.waitForSelector("dialog[open]");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await page.waitForSelector("dialog", { state: "hidden" });
  console.log("Cookie and inspection OK");
  await page.locator(".scroll").click();
  const slider = page.locator("input[type=range]");
  await slider.press("End");
  assert.equal(await slider.inputValue(), "100");
  const drag = await page.locator("#drag").boundingBox();
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height / 2);
  await page.mouse.down();
  await page.mouse.move(drag.x + drag.width / 2, drag.y + drag.height * 0.85);
  await page.mouse.up();
  assert.ok(Number(await slider.inputValue()) < 25);
  console.log("Comparison OK");
  await page.evaluate(() => scrollTo(0, 0));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.locator("#phone").click();
  await page.waitForFunction(
    () =>
      Math.abs(document.querySelector("#booking").getBoundingClientRect().top) <
      2,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  console.log("Phone trip OK");
  assert.equal(
    await page.locator("form").evaluate((f) => f.checkValidity()),
    false,
  );
  await page.fill("[name=name]", "Тест");
  await page.fill("[type=tel]", "89991234567");
  assert.equal(await page.inputValue("[type=tel]"), "+7 (999) 123-45-67");
  await page.check("[type=checkbox]");
  await page.click("form button");
  assert.match(await page.textContent("[role=status]"), /Всё заполнено верно/);
  console.log("Form OK");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  for (const slug of ["privacy", "clinic", "cookies"]) {
    await page.goto("http://localhost:5173/" + slug);
    await page.waitForSelector("article");
  }
  assert.deepEqual(errors, []);
  console.log("Widths, routes and console OK");
} finally {
  await browser.close();
}
