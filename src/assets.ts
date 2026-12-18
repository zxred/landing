import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clamp } from "./motion";
export function studio(scene: T.Scene) {
  const W = 512,
    H = 256,
    pixels = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = x / W,
        h = y / H;
      let l = h > 0.45 ? 0.58 : 0.19;
      if (h > 0.81 || (h > 0.58 && h < 0.72 && a % 0.25 < 0.09)) l = 3;
      if (h > 0.25 && h < 0.78 && (a % 0.2 < 0.022 || (a > 0.81 && a < 0.87)))
        l = 6;
      if (h > 0.34 && h < 0.56 && a % 0.25 > 0.12) l = 0.02;
      pixels.set([l, l * 0.985, l * 0.97, 1], (y * W + x) * 4);
    }
  const env = new T.DataTexture(pixels, W, H, T.RGBAFormat, T.FloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  scene.environment = env;
  scene.environmentIntensity = 0.43;
  const key = new T.DirectionalLight(0xfff9f1, 1.36);
  key.position.set(-4, 6, 4);
  const rim = new T.DirectionalLight(0xffe6da, 1.75);
  rim.position.set(3, 3, -4);
  scene.add(key, rim);
}
export async function models() {
  const file = await new GLTFLoader().loadAsync("/dentist.glb");
  const groups = Array.from({ length: 6 }, () => new T.Group());
  let band!: T.Mesh, tooth!: T.Mesh;
  const split = { value: 2 },
    age = { value: 0 };
  file.scene.traverse((obj) => {
    if (!(obj instanceof T.Mesh)) return;
    const name = obj.name,
      m = obj.material as T.MeshPhysicalMaterial;
    const i = /Molar|Ribbon/.test(name)
      ? 0
      : /Implant|Thread|Collar/.test(name)
        ? 1
        : /Frame|Reflection|Handle|Grip/.test(name)
          ? 2
          : /Veneer/.test(name)
            ? 3
            : /Tray/.test(name)
              ? 4
              : 5;
    groups[i].attach(obj.clone());
    const mesh = groups[i].children.at(-1) as T.Mesh;
    if (name === "Molar") {
      tooth = mesh;
      m.color.set(0xfff9ef);
      m.roughness = 0.29;
      m.clearcoat = 0.55;
      m.clearcoatRoughness = 0.19;
      m.onBeforeCompile = (s) => {
        s.uniforms.split = split;
        s.uniforms.age = age;
        s.vertexShader =
          "varying vec3 localPos;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nlocalPos=position;",
          );
        s.fragmentShader =
          "varying vec3 localPos; uniform float age,split;\n" +
          s.fragmentShader
            .replace(
              "#include <color_fragment>",
              `#include <color_fragment>
 vec3 p=localPos;
 float worn=age*smoothstep(split-.018,split+.018,p.y);
 float grain=sin(29.*p.x+sin(25.*p.y))*sin(37.*p.y)+.35*sin(80.*p.x+49.*p.y);
 float cavity=min(length((p.xy-vec2(.38,.72))*vec2(.83,1.)),length(p.xy-vec2(-.63,.37))*1.65)+grain*.038;
 diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.066,.025,.009),vec3(.75,.53,.26),smoothstep(.085,.24,cavity)),worn);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.,.71,.76),.6*exp(-7.*pow(abs(p.y-.14*p.x),2.))*(1.-age));
 diffuseColor.rgb*=.91+.09*smoothstep(-.4,.7,p.y);
 `,
            )
            .replace(
              "#include <opaque_fragment>",
              `outgoingLight+=vec3(.095,.056,.031)*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);\n#include <opaque_fragment>`,
            );
      };
    }
    if (name === "Ribbon") {
      band = mesh;
      m.side = T.DoubleSide;
      m.color.set(0xff6792);
      m.transparent = true;
      m.opacity = 0.76;
      m.depthWrite = false;
      m.roughness = 0.19;
      m.transmission = 0.23;
      m.clearcoat = 0.68;
      m.clearcoatRoughness = 0.13;
      m.emissive.set(0x43041c);
      band.frustumCulled = false;
    }
    if (name === "Reflection") {
      m.roughness = 0.21;
      m.envMapIntensity = 0.46;
      m.onBeforeCompile = (s) => {
        s.vertexShader =
          "varying vec3 mirror;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nmirror=position;",
          );
        s.fragmentShader =
          "varying vec3 mirror;\n" +
          s.fragmentShader.replace(
            "#include <opaque_fragment>",
            `float d=mirror.x-.57*(mirror.y-.79);
 outgoingLight=.15*outgoingLight+vec3(.88,.92,1.)*(.46+.33*d+.45*exp(-20.*d*d)+.32*exp(-150.*(d+.4)*(d+.4)));
 #include <opaque_fragment>`,
          );
      };
    }
    if (i === 4) {
      m.color.set(0xc0d5df);
      m.transparent = true;
      m.opacity = 0.39;
      m.depthWrite = false;
      m.transmission = 0.28;
      m.side = T.DoubleSide;
      m.roughness = 0.11;
    }
    if (i === 1 || i === 2) m.envMapIntensity = 1.1;
  });
  const g = band.geometry,
    pos = g.attributes.position,
    uv = g.attributes.uv;
  function ribbon(
    time: number,
    mix: number,
    level: number,
    reveal: number,
    energy: number,
  ) {
    const phase = 0.22 * Math.sin(time * 0.72) + energy * 0.6;
    for (let j = 0; j < pos.count; j++) {
      const u = uv.getX(j),
        v = uv.getY(j) * Math.PI * 2;
      const a = (Math.min(u, reveal) - 0.5) * 9.1;
      const t = a + phase * (1 - mix),
        tail = Math.max(0, Math.abs(a) - 2.5) ** 2;
      const r = 1.79 + 0.046 * Math.sin(v) + 0.08 * Math.sin(2 * t + time);
      const x = r * Math.sin(t) - Math.sign(a) * tail * 0.062;
      const y =
        0.235 * a +
        0.255 * Math.cos(v) +
        0.19 * Math.sin(1.45 * a + time * 0.62) +
        0.14 * Math.sin(t) +
        tail * 0.033 * Math.sign(a);
      const z =
        r * 0.79 * Math.cos(t) +
        0.145 * Math.cos(v) * Math.sin(t * 1.5 + time * 0.56) +
        tail * 0.24;
      pos.setXYZ(
        j,
        T.MathUtils.lerp(x, a * 0.435, mix),
        T.MathUtils.lerp(
          y,
          level + 0.095 * Math.cos(v) + 0.035 * Math.sin(a + time),
          mix,
        ),
        T.MathUtils.lerp(z, 1.14 + 0.025 * Math.sin(v) - a * a * 0.014, mix),
      );
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    g.setDrawRange(0, Math.floor(clamp(reveal) * 300) * 16 * 6);
  }
  return { groups, band, tooth, ribbon, age, split };
}
