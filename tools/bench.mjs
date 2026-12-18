import { chromium } from "playwright-core";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
  args: process.argv.includes("cpu")
    ? ["--disable-webgl"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 850 } });
  p.on("pageerror", console.log);
  await p.goto("http://localhost:5173/");
  await p.waitForSelector("body.ready, body.fallback");
  console.log(
    await p.evaluate(async () => {
      const el = document.querySelector(".objects button");
      const samples = [],
        start = performance.now();
      let prev = "",
        n = 0;
      while (performance.now() - start < 4000) {
        await new Promise(requestAnimationFrame);
        const y = el?.style.top;
        if (y !== prev) n++;
        prev = y;
        samples.push(performance.now());
      }
      return {
        mode: document.body.dataset.renderer,
        state: document.body.className,
        frames: n,
        callbacks: samples.length,
        ms: samples.at(-1) - start,
      };
    }),
  );
  await p.screenshot({ path: "/tmp/bench.jpg" });
  const button = p.locator(".primary");
  const rect = await button.boundingBox();
  await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await p.mouse.down();
  const response = await p.evaluate(async () => {
    const b = document.querySelector(".primary"),
      span = b.querySelector("span");
    const { left, width, top, height } = b.getBoundingClientRect();
    const start = performance.now();
    b.dispatchEvent(
      new PointerEvent("pointermove", {
        clientX: left + width * 0.96,
        clientY: top + height * 0.65,
        pointerType: "mouse",
        buttons: 1,
      }),
    );
    for (let i = 0; i < 10; i++) {
      await new Promise(requestAnimationFrame);
      const transform = new DOMMatrix(getComputedStyle(span).transform);
      if (transform.m41 > 6)
        return { latencyMs: performance.now() - start, dx: transform.m41 };
    }
    throw new Error("No button response");
  });
  console.log(response);
  await p.mouse.up();
} finally {
  await browser.close();
}
