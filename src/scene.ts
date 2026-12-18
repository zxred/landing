import { flight as trip } from "./navigation";
import * as T from "three";
import { models, studio } from "./assets";
import { clamp, Spring, reduced } from "./motion";
const lerp = T.MathUtils.lerp,
  ease = (x: number) => T.MathUtils.smoothstep(x, 0, 1);
type Pose = [number, number, number, number, number, number];
export async function start(track: (e: string, v?: string) => void) {
  let canvas = document.querySelector("canvas")!,
    dialog = document.querySelector("dialog")!;
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  const info = gl?.getExtension("WEBGL_debug_renderer_info");
  const software =
    !gl ||
    (!!info &&
      /swiftshader|llvmpipe|software/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      ));
  if (gl && software) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const fresh = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(fresh);
    canvas = fresh;
  }
  const renderer = software
    ? null
    : new T.WebGLRenderer({
        canvas,
        context: gl!,
        alpha: true,
        antialias: true,
      });
  if (renderer) renderer.transmissionResolutionScale = 0.42;
  document.body.dataset.renderer = software ? "cpu" : "webgl";
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 6000);
  camera.position.z = 3000;
  if (renderer) studio(scene);
  const { groups, band, tooth, ribbon, age, split } = await models();
  scene.add(...groups);
  const cpu = software
    ? (await import("./software")).softwareRenderer(canvas, age, split)
    : null;
  // Avoid a second full scene pass on devices with limited fill rate.
  if (matchMedia("(max-width:760px)").matches) {
    scene.traverse((o) => {
      if (o instanceof T.Mesh && o.material.transmission) {
        o.material.transmission = 0;
        o.material.forceSinglePass = true;
      }
    });
  }
  groups[5].children.find((o) => o.name === "Arch0")!.visible = false;
  const footer = document.querySelector("footer")!;
  const sections = [...document.querySelectorAll("section")],
    mobile = matchMedia("(max-width:760px)");
  let dirty = true,
    w = 0,
    h = 0,
    stops: number[] = [],
    paused = reduced.matches,
    selected = -1,
    rx = 0,
    ry = 0;
  const pause = document.querySelector("#pause")!;
  function setPaused(value: boolean) {
    paused = value;
    pause.setAttribute("aria-pressed", String(paused));
    pause.setAttribute(
      "aria-label",
      paused ? "Возобновить анимацию" : "Остановить анимацию",
    );
    dirty = true;
    pause.innerHTML = paused
      ? '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 1L15 8L3 15Z"/></svg>'
      : '<svg width="16" height="16" viewBox="0 0 16 16"><path d="M4 2h3v12H4zm5 0h3v12H9z"/></svg>';
  }
  setPaused(paused);
  pause.addEventListener("click", () => setPaused(!paused));
  reduced.addEventListener("change", () => setPaused(reduced.matches));
  function resize() {
    dirty = true;
    w = innerWidth;
    h = innerHeight;
    stops = sections.map((el) => el.offsetTop);
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    camera.updateProjectionMatrix();
    cpu?.resize(w, h);
    renderer?.setPixelRatio(
      Math.min(devicePixelRatio, mobile.matches ? 1.2 : 1.6),
    );
    renderer?.setSize(w, h);
  }
  resize();
  addEventListener("resize", resize);
  new ResizeObserver(resize).observe(document.querySelector("main")!);
  const zoom = new Spring(0, 125, 21),
    level = new Spring(0, 165, 18);
  let pointerX = -1000,
    pointerY = -1000,
    stamp = -1000;
  const nodes = ["Зуб и лента", "Имплант", "Зеркало", "Виниры", "Элайнер"].map(
    (name, i) => {
      const el = document.createElement("button");
      el.ariaLabel = "Рассмотреть: " + name;
      document.querySelector(".objects")!.append(el);
      el.onclick = () => {
        selected = i;
        rx = ry = 0;
        dialog.showModal();
        track("inspect", name);
      };
      return {
        el,
        x: new Spring(0, 115, 14),
        y: new Spring(0, 115, 14),
        tilt: new Spring(0, 460, 32),
        cx: 0,
        cy: 0,
        delay: -1,
        forceX: 0,
        forceY: 0,
      };
    },
  );
  addEventListener("pointermove", (e) => {
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (
      e.pointerType === "touch" ||
      e.timeStamp - stamp < 115 ||
      scrollY > h * 0.25 ||
      dialog.open
    )
      return;
    stamp = e.timeStamp;
    for (const n of nodes) {
      const dx = n.cx - pointerX,
        dy = n.cy - pointerY,
        d = Math.hypot(dx, dy),
        force = 380 * clamp(1 - d / 340);
      if (d < 340 && d > 0 && n.delay < 0) {
        n.delay = d / 1650;
        n.forceX = (force * dx) / d;
        n.forceY = (force * dy) / d;
      }
    }
  });
  let px = 0,
    py = 0,
    distance = 0;
  dialog.onpointerdown = (e) => {
    px = e.clientX;
    py = e.clientY;
    distance = 0;
    dialog.setPointerCapture(e.pointerId);
  };
  dialog.onpointermove = (e) => {
    if (!e.buttons) return;
    const dx = e.clientX - px,
      dy = e.clientY - py;
    distance += Math.hypot(dx, dy);
    dirty = true;
    ry += dx * 0.011;
    rx += dy * 0.011;
    px = e.clientX;
    py = e.clientY;
  };
  dialog.onpointerup = () => {
    if (distance < 6) dialog.close();
  };
  dialog.querySelector("button")!.onclick = () => dialog.close();
  dialog.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      dirty = true;
      e.preventDefault();
      ry += e.key === "ArrowRight" ? 0.2 : e.key === "ArrowLeft" ? -0.2 : 0;
      rx += e.key === "ArrowUp" ? -0.2 : e.key === "ArrowDown" ? 0.2 : 0;
    }
  };
  const slider = document.querySelector<HTMLInputElement>(".compare input")!,
    drag = document.querySelector<HTMLElement>("#drag")!;
  let base = 0,
    size = 1;
  function compare(e: PointerEvent) {
    slider.value = String(100 * clamp(0.5 + (base - e.clientY) / (size * 3.2)));
  }
  drag.onpointerdown = (e) => {
    drag.setPointerCapture(e.pointerId);
    compare(e);
    track("compare");
  };
  drag.onpointermove = (e) => {
    if (drag.hasPointerCapture(e.pointerId)) compare(e);
  };
  slider.onchange = () => track("compare");
  const copy = sections[1].querySelector<HTMLElement>(".copy")!;
  const alignCopy = sections[2].querySelector<HTMLElement>(".copy")!;
  let last = performance.now(),
    time = 0,
    elapsed = 0,
    previous = -1;
  function draw(now: number) {
    requestAnimationFrame(draw);
    const elapsedSeconds = (now - last) / 1000,
      dt = Math.min(0.06, elapsedSeconds),
      m = mobile.matches,
      still = paused;
    if (
      document.hidden ||
      scrollY >= footer.offsetTop ||
      dt < (m ? 1 / 61 : 1 / 100)
    )
      return;
    last = now;
    if (!still) time += Math.min(0.1, elapsedSeconds);
    elapsed = still ? 10 : elapsed + elapsedSeconds;
    const scroll = scrollY;
    if (
      still &&
      !dirty &&
      previous === scroll &&
      (dialog.open ? zoom.x === 1 : selected < 0) &&
      Math.abs(level.x - (+slider.value / 100 - 0.5) * 3.2) < 0.001
    )
      return;
    let j = 0;
    while (j < 3 && scroll > stops[j + 1]) j++;
    const raw = clamp((scroll - stops[j]) / (stops[j + 1] - stops[j]));
    const p = ease(raw),
      s = j + p;
    if (previous !== scroll || dirty) {
      copy.style.transform =
        m || still ? "" : "translateX(" + -60 * ease((s - 1) / 0.8) + "vw)";
      alignCopy.style.transform =
        m || still
          ? ""
          : "translateX(" + -35 * (1 - ease((s - 1) / 0.85)) + "vw)";
    }
    const energy = still ? 0 : Math.sin(p * Math.PI);
    const active = zoom.step(+dialog.open, dt);
    if (active < 0.001 && !dialog.open) selected = -1;
    const unit = Math.min(w, h),
      u = m ? Math.min(0.165 * w, 0.108 * h) : Math.min(0.139 * w, 0.14 * h);
    const hero: Pose[] = [
      [0.5, m ? 0.522 : 0.563, u, 0, 0, 0],
      [
        m ? 0.154 : 0.242,
        m ? 0.679 : 0.707,
        unit * (m ? 0.073 : 0.076),
        0.16,
        -0.3,
        0.39,
      ],
      [
        m ? 0.838 : 0.76,
        m ? 0.668 : 0.68,
        unit * (m ? 0.079 : 0.081),
        -0.22,
        0.48,
        -0.62,
      ],
      [
        m ? 0.84 : 0.885,
        m ? 0.352 : 0.523,
        unit * (m ? 0.055 : 0.061),
        0.22,
        -0.38,
        0.95,
      ],
      [
        m ? 0.18 : 0.128,
        m ? 0.349 : 0.544,
        unit * (m ? 0.04 : 0.032),
        0.52,
        0.19,
        0.59,
      ],
    ];
    const top = (k: number) =>
      m
        ? Math.max(0.22 * h, 165) / h
        : k === 4
          ? (sections[4].offsetHeight / h) * 0.5
          : 0.5;
    const archSize = m ? w * 0.116 : Math.min(w * 0.067, h * 0.11);
    const arch: Pose = [m ? 0.5 : 0.704, top(2), archSize, 0.49, -0.19, -0.09];
    const poses: Pose[] = [
      hero[0],
      [m ? 0.5 : 0.264, top(1), m ? u : Math.min(h * 0.18, w * 0.132), 0, 0, 0],
      [
        arch[0] - (0.035 * archSize) / w,
        arch[1] + (0.65 * archSize) / h,
        archSize * 0.38,
        0.49,
        -0.19,
        -0.09,
      ],
      [0.5, top(3), m ? u : Math.min(w * 0.093, h * 0.17), 0.12, 0.33, 0.15],
      [m ? 0.5 : 0.747, top(4), u, 0, 0, 0],
    ];
    // In tall sections keep the illustration above mobile copy.
    const offset = m
      ? -(scroll - stops[j]) + (stops[j + 1] - stops[j]) * p
      : Math.min(0, stops[4] - scroll);
    const comparison =
      trip >= 0 ? 0 : ease((s - 0.55) / 0.4) * (1 - ease((s - 1) / 0.32));
    const jaw =
      trip >= 0 ? 0 : ease((s - 1.13) / 0.72) * (1 - ease((s - 2) / 0.72));
    const flight = ease(s / 0.74);
    const bend = level.step((+slider.value / 100 - 0.5) * 3.2, dt);
    age.value = comparison;
    split.value = bend;
    const wrap =
      trip >= 0 ? 1 : 1 - ease((s - 1.08) / 0.41) + ease((s - 3.1) / 0.7);
    band.visible = wrap > 0.001;
    band.scale.setScalar(Math.max(0.01, wrap));
    band.position.x = 4 * (1 - wrap);
    canvas.style.filter =
      elapsed < 0.85
        ? "blur(" + (1 - ease(elapsed / 0.85)) * 14 + "px)"
        : "none";
    if (band.visible)
      ribbon(time, comparison, bend, ease((elapsed - 0.19) / 1.28), energy);
    tooth.rotation.set(
      0.105 * (1 - comparison - jaw),
      0.255 * (1 - comparison - jaw),
      -0.045 * (1 - comparison - jaw),
    );
    for (let i = 0; i < groups.length; i++) {
      const object = groups[i],
        n = nodes[i];
      const a = hero[i] || arch;
      let [x, y, k, r, t, z] = a;
      const phase = still
        ? 0
        : Math.sin(time * (1.25 + i * 0.147) + i * 2) * (1 - jaw);
      let intro = clamp((elapsed - (i ? 0.28 + i * 0.115 : 0)) / 0.92);
      const spring = still
        ? 1
        : 1 - Math.exp(-5 * intro) * Math.cos(intro * 7) * (1 - intro);
      if (!i) {
        [x, y, k, r, t, z] = poses[j].map((v, b) =>
          lerp(v, poses[j + 1][b], p),
        ) as Pose;
        if (!still) {
          t += j === 0 ? p * 2 * Math.PI : energy * 1.1;
          x += Math.sin(raw * Math.PI * 2) * energy * 0.043;
        }
        k *= 0.62 + 0.38 * spring;
        y += 0.07 * (1 - spring);
        if (trip >= 0) {
          const curve = Math.sin(Math.PI * trip);
          x =
            lerp(hero[0][0], poses[4][0], trip) +
            0.235 * Math.sin(trip * 4 * Math.PI) * curve;
          y =
            lerp(hero[0][1], poses[4][1], trip) -
            offset / h +
            0.17 * curve * Math.cos(trip * 4 * Math.PI);
          k = u * (1 - 0.38 * curve);
          t = trip * 4 * Math.PI;
          z = curve * 0.52;
          r = 0;
        }
      } else {
        const out = flight + (1 - spring);
        x += (x > 0.5 ? 1 : -1) * out * 0.66;
        y -= out * 0.33;
        z += out * 2;
        if (i === 5 || (i === 4 && s > 1)) {
          [x, y, k, r, t, z] = arch;
          x += (1 - jaw) * 0.69;
          if (i === 4)
            y -=
              0.7 * (1 - ease((s - 1.55) / 0.45)) + 0.48 * ease((s - 2) / 0.62);
        }
      }
      let cx = x * w,
        cy = y * h + offset + (still ? 0 : phase * (m ? 6 : 11));
      if (!i) {
        base = cy;
        size = k;
      }
      const focus = i === selected ? active : 0;
      if (n) {
        n.cx = cx;
        n.cy = cy;
        if (n.delay >= 0 && (n.delay -= dt) < 0) {
          n.x.v += n.forceX;
          n.y.v += n.forceY;
        }
        const hit = k * [3.88, 2.1, 3.52, 4.12, 7.4][i];
        const over =
          !still &&
          scroll < h * 0.3 &&
          Math.hypot(pointerX - cx, pointerY - cy) < hit * 0.58;
        const tilt = n.tilt.step(+over, dt);
        const follow =
          !still && scroll < h * 0.35 && !dialog.open && pointerX >= 0
            ? 1 - flight
            : 0;
        const followX = follow * clamp((pointerX / w - 0.5) * 2, -1, 1);
        const followY = follow * clamp((pointerY / h - 0.5) * 2, -1, 1);
        cx += n.x.step(followX * (m ? 5 : i ? 13 : 22), dt);
        cy += n.y.step(followY * (i ? 12 : 19), dt);
        t +=
          followX * 0.19 + tilt * clamp((pointerX - cx) / hit, -0.6, 0.6) * 0.6;
        r +=
          followY * 0.14 + tilt * clamp((pointerY - cy) / hit, -0.6, 0.6) * 0.6;
        n.el.hidden = s > 0.09 || trip >= 0;
        if (!n.el.hidden)
          Object.assign(n.el.style, {
            left: cx + "px",
            top: cy + scroll + "px",
            width: hit + "px",
            height: hit * (i === 4 ? 0.86 : i === 1 ? 1.4 : 1) + "px",
          });
      }
      object.visible =
        ((i !== 5 && !(i === 4 && s > 1)) || jaw > 0) &&
        (selected < 0 || i === selected || active < 0.55) &&
        cx > -w * 0.35 &&
        cx < w * 1.35 &&
        cy > -h * 0.45 &&
        cy < h * 1.55;
      if (!object.visible) continue;
      if (i !== selected && selected >= 0) k *= 1 - ease(active / 0.55);
      object.position.set(
        lerp(cx - w / 2, 0, focus),
        lerp(h / 2 - cy, 0, focus),
        0,
      );
      object.rotation.set(
        r + focus * rx,
        t + focus * ry + phase * 0.115,
        z + phase * 0.055,
      );
      k = lerp(k, unit * [0.213, 0.26, 0.192, 0.185, 0.114, 0.114][i], focus);
      const squash = still ? 0 : energy * 0.054 + (1 - spring) * 0.22;
      object.scale.set(k * (1 - squash), k * (1 + squash), k);
    }
    if (cpu) cpu.render(scene);
    else renderer!.render(scene, camera);

    document.body.classList.add("ready");
    dirty = false;
    previous = scroll;
  }
  requestAnimationFrame(draw);
}
