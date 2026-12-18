export const reduced = matchMedia("(prefers-reduced-motion: reduce)");
export const clamp = (x: number, min = 0, max = 1) =>
  Math.min(max, Math.max(x, min));
export class Spring {
  v = 0;
  constructor(
    public x = 0,
    public k = 190,
    public c = 20,
  ) {}
  step(target: number, time: number) {
    if (reduced.matches) {
      this.v = 0;
      return (this.x = target);
    }
    for (let t = Math.min(time, 0.064); t > 0; t -= 0.008) {
      const dt = Math.min(0.008, t);
      this.v += ((target - this.x) * this.k - this.c * this.v) * dt;
      this.x += this.v * dt;
    }
    return this.x;
  }
}
export function jelly(el: HTMLElement) {
  const face = el.querySelector("span")!,
    grow = new Spring(0, 520, 23),
    x = new Spring(0, 840, 39),
    y = new Spring(0, 840, 39);
  let down = false,
    dx = 0,
    dy = 0,
    last = 0,
    frame = 0;
  function tick(now: number) {
    const dt = (now - last) / 1000;
    last = now;
    const s = grow.step(+down, dt),
      a = x.step(dx, dt),
      b = y.step(dy, dt);
    paint(s, a, b);
    if (
      down ||
      Math.abs(s) +
        Math.abs(a) +
        Math.abs(b) +
        Math.abs(grow.v) +
        Math.abs(dx) +
        Math.abs(dy) >
        0.002
    )
      frame = requestAnimationFrame(tick);
    else {
      frame = 0;
      face.style.transform = "";
    }
  }
  function paint(s: number, a: number, b: number) {
    face.style.transform =
      "translate(" +
      a * 16 +
      "px," +
      (b * 9 + Math.min(s, 0) * 15) +
      "px) scale(" +
      (1 + s * 0.125 + Math.abs(a) * 0.1) +
      "," +
      (1 + s * 0.075 + Math.abs(b) * 0.04) +
      ") rotate(" +
      a * 4 +
      "deg) skewX(" +
      b * 4 +
      "deg)";
  }
  function move(e: PointerEvent) {
    if (reduced.matches || (!down && e.pointerType !== "mouse")) return;
    const rect = el.getBoundingClientRect(),
      u = clamp((e.clientX - rect.x) / rect.width),
      v = clamp((e.clientY - rect.y) / rect.height);
    face.style.setProperty("--x", 100 * u + "%");
    face.style.setProperty("--y", 100 * v + "%");
    if (e.pointerType !== "touch") {
      dx = (2 * u - 1) * (down ? 1 : 0.32);
      dy = (2 * v - 1) * (down ? 1 : 0.32);
      if (down) {
        x.x += (dx - x.x) * 0.62;
        y.x += (dy - y.x) * 0.62;
        paint(grow.x, x.x, y.x);
      }
      wake();
    }
  }
  function wake() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  el.onpointerleave = () => {
    if (!down) dx = dy = 0;
  };
  el.onpointerdown = (e) => {
    if (reduced.matches || e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    down = true;
    move(e);
    grow.v = 12;
    wake();
  };
  el.onpointermove = move;
  el.onpointerup =
    el.onlostpointercapture =
    el.onpointercancel =
      () => {
        down = false;
        dx = dy = 0;
      };
}
