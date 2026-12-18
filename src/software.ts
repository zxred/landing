import * as T from "three";

// Orthographic, depth-tested software renderer for machines without a GPU.
// Cache the lighting by normal instead of evaluating a PBR shader per pixel.
function lighting(kind: string) {
  const lut = new Uint32Array(65536);
  const byte = (x: number) => Math.min(255, Math.max(0, x)) | 0;
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const x = (i - 128) / 127,
        y = (j - 128) / 127,
        z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const rim = (1 - z) ** 3;
      const strip = Math.exp(-((x + 0.64) ** 2) * 130 - (y - 0.18) ** 2 * 3);
      const box = Math.exp(-((x - 0.37) ** 4) * 4000 - (y - 0.42) ** 4 * 4600);
      const spec = strip + box + Math.exp(-((y - 0.81) ** 2) * 160);
      const light = 201 + 31 * z - 32 * x + 30 * y + rim * 65 + spec * 68;
      let r = light + 6,
        g = light,
        b = light - 4,
        a = 255;
      switch (kind) {
        case "Titanium":
        case "MirrorGlass": {
          const c =
            kind === "MirrorGlass"
              ? 178 + 48 * x + 60 * Math.sin(6 * x - 3 * y)
              : 133 +
                87 * Math.sin(11 * x + 4 * y) +
                42 * Math.cos(17 * y) +
                spec * 88;
          r = c;
          g = c + 1;
          b = c + 8;
          break;
        }
        case "Polymer":
          r = 92 + 155 * spec;
          g = r + 6;
          b = r + 21;
          a = 62 + 178 * rim + 165 * spec;
          break;
        case "Gingiva":
          r = light + 3;
          g = light * 0.63;
          b = light * 0.64;
          break;
        case "Ivory":
          r -= 9;
          g -= 17;
          b -= 24;
          break;
        case "Jelly":
          r = 245;
          g = 22 + 155 * spec + 62 * z;
          b = g + 28;
          a = 80 + 145 * rim + 85 * spec;
          break;
      }
      lut[j * 256 + i] =
        byte(r) | (byte(g) << 8) | (byte(b) << 16) | (byte(a) << 24);
    }
  return lut;
}
export function softwareRenderer(
  canvas: HTMLCanvasElement,
  age: { value: number },
  split: { value: number },
) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  let ratio = 1,
    w = 0,
    h = 0,
    image: ImageData,
    color: Uint32Array,
    depth: Float32Array;
  const tables = new Map<string, Uint32Array>();
  const normal = new T.Matrix3();
  let vertices = new Float32Array(0);
  const transparent: T.Mesh[] = [];
  function mesh(o: T.Mesh) {
    const g = o.geometry,
      idx = g.index!.array,
      pos = g.attributes.position.array,
      norm = g.attributes.normal.array;
    const ribbon = o.name === "Ribbon",
      kind = (o.material as T.Material).name;
    let lut = tables.get(kind);
    if (!lut) {
      lut = lighting(kind);
      tables.set(kind, lut);
    }
    const m = o.matrixWorld.elements,
      n = normal.getNormalMatrix(o.matrixWorld).elements;
    const inv = 126 / Math.hypot(n[0], n[1], n[2]);
    if (vertices.length < pos.length * 2)
      vertices = new Float32Array(pos.length * 2);
    const v = vertices;
    for (let j = 0, k = 0; j < pos.length; j += 3, k += 6) {
      const x = pos[j],
        y = pos[j + 1],
        z = pos[j + 2],
        a = norm[j],
        b = norm[j + 1],
        c = norm[j + 2];
      v[k] = w * 0.5 + (x * m[0] + y * m[4] + z * m[8] + m[12]) * ratio;
      v[k + 1] = h * 0.5 - (x * m[1] + y * m[5] + z * m[9] + m[13]) * ratio;
      v[k + 2] = x * m[2] + y * m[6] + z * m[10] + m[14];
      v[k + 3] = 128 + (a * n[0] + b * n[3] + c * n[6]) * inv;
      v[k + 4] = 128 + (a * n[1] + b * n[4] + c * n[7]) * inv;
      v[k + 5] = ribbon
        ? Math.cos(g.attributes.uv.getY(j / 3) * Math.PI * 2)
        : 0;
    }
    const worn = o.name === "Molar" && age.value > 0;
    const end = Math.min(idx.length, g.drawRange.count);
    for (let f = 0; f < end; f += 3) {
      const a = idx[f] * 6,
        b = idx[f + 1] * 6,
        c = idx[f + 2] * 6;
      const ax = v[a],
        ay = v[a + 1],
        bx = v[b],
        by = v[b + 1],
        cx = v[c],
        cy = v[c + 1];
      const ux = bx - ax,
        uy = by - ay,
        vx = cx - ax,
        vy = cy - ay,
        det = ux * vy - uy * vx;
      if (det >= -0.00001) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
        x1 = Math.min(w - 1, Math.floor(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
        y1 = Math.min(h - 1, Math.floor(Math.max(ay, by, cy)));
      const d = 1 / det;
      for (let y = y0; y <= y1; y++) {
        let u = ((x0 - ax) * vy - (y - ay) * vx) * d,
          t = ((y - ay) * ux - (x0 - ax) * uy) * d;
        for (let x = x0; x <= x1; x++, u += vy * d, t -= uy * d) {
          const s = 1 - u - t;
          if (s < 0 || u < 0 || t < 0) continue;
          const at = y * w + x,
            z = v[a + 2] * s + v[b + 2] * u + v[c + 2] * t;
          if (z <= depth[at]) continue;
          depth[at] = z;
          const nx = (v[a + 3] * s + v[b + 3] * u + v[c + 3] * t) | 0,
            ny = (v[a + 4] * s + v[b + 4] * u + v[c + 4] * t) | 0;
          let rgba = lut[(ny << 8) | nx];
          if (worn) {
            const py =
              pos[a / 2 + 1] * s + pos[b / 2 + 1] * u + pos[c / 2 + 1] * t;
            if (py > split.value) {
              const px = pos[a / 2] * s + pos[b / 2] * u + pos[c / 2] * t;
              const stain =
                Math.min(
                  (px - 0.38) ** 2 + (py - 0.72) ** 2,
                  (px + 0.63) ** 2 + (py - 0.37) ** 2,
                ) <
                0.024 + 0.007 * Math.sin(px * 54) * Math.sin(py * 47);
              rgba = stain
                ? 0xff243452
                : (rgba & 255) |
                  ((((rgba >> 8) & 255) * 0.8) << 8) |
                  ((((rgba >> 16) & 255) * 0.55) << 16) |
                  0xff000000;
            }
          }
          if (ribbon) {
            const edge = Math.abs(v[a + 5] * s + v[b + 5] * u + v[c + 5] * t);
            const shine =
              0.5 + 0.5 * Math.sin(nx * 0.039 + ny * 0.012 + z * 0.012);
            const shine2 = shine * shine * shine * shine,
              border = edge * edge * edge * edge * edge * edge;
            const gloss = 35 + 65 * shine + 90 * shine2 + 25 * edge;
            rgba =
              247 |
              (gloss << 8) |
              ((gloss + 29) << 16) |
              ((72 + 80 * (1 - shine) + 56 * border) << 24);
            if (edge > 0.88) rgba = edge > 0.966 ? 0xc14527eb : 0x9dfff5ff;
          }
          const dst = color[at],
            srcA = rgba >>> 24;
          if (srcA === 255 || !dst) {
            color[at] = rgba;
            continue;
          }
          const da = (dst >>> 24) * (1 - srcA / 255),
            alpha = srcA + da,
            p = srcA / alpha,
            q = 1 - p;
          color[at] =
            ((rgba & 255) * p + (dst & 255) * q) |
            ((((rgba >> 8) & 255) * p + ((dst >> 8) & 255) * q) << 8) |
            ((((rgba >> 16) & 255) * p + ((dst >> 16) & 255) * q) << 16) |
            (alpha << 24);
        }
      }
    }
  }
  return {
    resize(width: number, height: number) {
      ratio = Math.min(
        devicePixelRatio,
        1.35,
        Math.sqrt(1000000 / (width * height)),
      );
      w = canvas.width = Math.round(width * ratio);
      h = canvas.height = Math.round(height * ratio);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      image = ctx.createImageData(w, h);
      color = new Uint32Array(image.data.buffer);
      depth = new Float32Array(w * h);
    },
    render(scene: T.Scene) {
      color.fill(0);
      depth.fill(-Infinity);
      transparent.length = 0;
      scene.updateMatrixWorld();
      scene.traverseVisible((o) => {
        if (o instanceof T.Mesh) {
          if (o.material.transparent) transparent.push(o);
          else mesh(o);
        }
      });
      transparent.forEach(mesh);
      ctx.putImageData(image, 0, 0);
    },
  };
}
