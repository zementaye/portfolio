// ---------------------------------------------------------------------------
// The particle body behind the page. One cloud of points that takes a new shape
// for every [data-shape] block as you scroll. Morphing happens on the GPU, so
// JavaScript only updates a handful of numbers each frame.
// ---------------------------------------------------------------------------
import * as THREE from "./vendor/three.module.min.js";

const canvas = document.getElementById("space");
const calm = () => document.documentElement.classList.contains("calm");
const small = window.matchMedia("(max-width: 800px)").matches;
const COUNT = small ? 10000 : 28000;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
} catch (e) {
  document.documentElement.classList.add("no-webgl");
}

if (renderer) start();

// ---------- Shapes ----------
const rand = (a = 1) => (Math.random() - 0.5) * 2 * a;

// Draw something flat, then scatter points over whatever got painted
function fromDrawing(draw, size = 10, depth = 0.7) {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = g.strokeStyle = "#fff";
  g.lineCap = g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "middle";
  draw(g, S);
  const data = g.getImageData(0, 0, S, S).data;
  const filled = [];
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) if (data[(y * S + x) * 4 + 3] > 120) filled.push(x, y);
  const out = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const k = ((Math.random() * filled.length) / 2) | 0;
    out[i * 3] = ((filled[k * 2] + rand(1.2)) / S - 0.5) * size;
    out[i * 3 + 1] = -((filled[k * 2 + 1] + rand(1.2)) / S - 0.5) * size;
    out[i * 3 + 2] = rand(depth) * Math.random();
  }
  return out;
}

const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const word = (text, px) => (g, S) => { g.font = `800 ${px}px "Zemen Ethiopic", sans-serif`; g.fillText(text, S / 2, S / 2); };

// Africa as [longitude, latitude]; the beacon marks Addis Ababa
const AFRICA = [[-6,36],[10,37],[11,33],[20,31],[25,32],[33,31],[35,24],[39,16],[43,12],[51,12],[48,5],[41,-2],[39,-7],[40,-15],[35,-20],[33,-26],[27,-34],[18,-35],[15,-27],[12,-17],[14,-11],[9,-2],[9,4],[3,6],[-8,4],[-13,8],[-17,15],[-16,21],[-10,29]];
function africa() {
  const at = (lon, lat) => [256 + (lon - 16) * 6, 256 - (lat - 1) * 6];
  const pts = fromDrawing((g) => poly(g, AFRICA.map(([a, b]) => at(a, b))), 10, 0.5);
  const [x, y] = at(38.75, 9.0);
  for (let i = 0; i < COUNT * 0.06; i++) { // a column of light rising from Addis
    const h = Math.random() ** 2;
    pts[i * 3] = (x / 512 - 0.5) * 10 + rand(0.06 + (1 - h) * 0.14);
    pts[i * 3 + 1] = -(y / 512 - 0.5) * 10 + rand(0.07);
    pts[i * 3 + 2] = 0.3 + h * 4.5;
  }
  return pts;
}

function fill(fn) {
  const out = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) out.set(fn(i, i / COUNT), i * 3);
  return out;
}
const onSphere = (r) => {
  const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return [r * s * Math.cos(a), r * u, r * s * Math.sin(a)];
};

const SHAPES = {
  zemen: () => fromDrawing(word("ዘመን", 178), small ? 9 : 15, 0.9),
  africa,
  // A globe of latitude and longitude lines with one shipping route thrown over it
  globe: () => fill((i) => {
    const r = 3.7;
    if (i % 10 === 0) { const t = Math.random(), a = -1.9 + t * 2.6, h = r + Math.sin(t * Math.PI) * 1.5; return [Math.sin(a) * h, 0.4 + Math.sin(t * Math.PI) * 0.8 + rand(0.04), Math.cos(a) * h]; }
    const a = Math.random() * Math.PI * 2;
    if (i % 2) { const lat = (((i % 22) >> 1) - 5) * 0.27; return [Math.cos(a) * Math.cos(lat) * r, Math.sin(lat) * r, Math.sin(a) * Math.cos(lat) * r]; }
    const lon = ((i % 24) >> 1) * (Math.PI / 12);
    return [Math.sin(a) * Math.cos(lon) * r, Math.cos(a) * r, Math.sin(a) * Math.sin(lon) * r];
  }),
  shirt: () => fromDrawing((g) => {
    poly(g, [[178,80],[60,140],[100,238],[148,216],[148,440],[364,440],[364,216],[412,238],[452,140],[334,80]]);
    g.globalCompositeOperation = "destination-out";
    g.beginPath(); g.arc(256, 74, 58, 0, Math.PI * 2); g.fill();
  }, 9.5, 1),
  // Habit rings
  rings: () => fill((i) => {
    const k = i % 3, r = 1.7 + k * 1.15, a = Math.random() * Math.PI * (k === 2 ? 1.5 : k === 1 ? 1.75 : 2);
    const t = Math.random() * Math.PI * 2, w = 0.24 * Math.sqrt(Math.random());
    const x = (r + Math.cos(t) * w) * Math.cos(a), y = (r + Math.cos(t) * w) * Math.sin(a), z = Math.sin(t) * w;
    return [x, y + z * 0.4, z + (k - 1) * 0.5];
  }),
  flame: () => fromDrawing((g) => {
    g.beginPath(); g.moveTo(262, 30); g.bezierCurveTo(290, 140, 420, 190, 420, 320); g.bezierCurveTo(420, 420, 345, 485, 256, 485);
    g.bezierCurveTo(160, 485, 92, 420, 92, 325); g.bezierCurveTo(92, 255, 130, 210, 170, 170); g.bezierCurveTo(170, 230, 200, 250, 225, 258);
    g.bezierCurveTo(195, 160, 225, 90, 262, 30); g.fill();
    g.globalCompositeOperation = "destination-out";
    g.beginPath(); g.moveTo(262, 270); g.bezierCurveTo(330, 345, 345, 370, 340, 400); g.bezierCurveTo(325, 470, 190, 470, 176, 398); g.bezierCurveTo(172, 355, 225, 330, 262, 270); g.fill();
  }, 9, 1.2),
  phone: () => fromDrawing((g) => {
    g.lineWidth = 22; g.beginPath(); g.roundRect(140, 30, 232, 452, 48); g.stroke();
    g.beginPath(); g.roundRect(216, 58, 80, 24, 12); g.fill();
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { g.beginPath(); g.roundRect(178 + c * 58, 128 + r * 66, 40, 40, 11); g.fill(); }
  }, 9.5, 0.6),
  // The jebena, the Ethiopian coffee pot
  jebena: () => fromDrawing((g) => {
    g.beginPath(); g.arc(256, 330, 125, 0, Math.PI * 2); g.fill();
    poly(g, [[232,215],[236,90],[276,90],[280,215]]);
    g.beginPath(); g.ellipse(256, 82, 38, 16, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(256, 48, 16, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(256, 466, 78, 17, 0, 0, Math.PI * 2); g.fill();
    g.lineWidth = 24; g.beginPath(); g.moveTo(272, 130); g.bezierCurveTo(420, 120, 430, 250, 355, 280); g.stroke();
    g.beginPath(); g.moveTo(160, 270); g.quadraticCurveTo(110, 220, 76, 130); g.stroke();
  }, 9.5, 1.4),
  fidel: () => fromDrawing((g) => {
    g.font = '800 200px "Zemen Ethiopic", sans-serif';
    [["ሀ",150,150],["ለ",362,150],["መ",150,362],["ሰ",362,362]].forEach(([t, x, y]) => g.fillText(t, x, y));
  }, 10, 0.8),
  chat: () => fromDrawing((g) => {
    g.beginPath(); g.roundRect(40, 70, 432, 300, 80); g.fill();
    poly(g, [[110,340],[92,470],[225,365]]);
    g.globalCompositeOperation = "destination-out";
    [150, 256, 362].forEach((x) => { g.beginPath(); g.arc(x, 220, 34, 0, Math.PI * 2); g.fill(); });
  }, 9.5, 0.8),
  // A double helix, for the years
  helix: () => fill((i, f) => {
    const y = (f - 0.5) * 12, a = y * 1.25 + (i % 2) * Math.PI, rung = i % 11 === 0;
    const r = 2.2 * (rung ? rand(1) : 1);
    return [Math.cos(a) * r + rand(0.08), y, Math.sin(a) * r + rand(0.08)];
  }),
  envelope: () => fromDrawing((g) => {
    g.lineWidth = 20; g.strokeRect(46, 120, 420, 272);
    g.beginPath(); g.moveTo(46, 125); g.lineTo(256, 285); g.lineTo(466, 125); g.stroke();
    g.beginPath(); g.moveTo(46, 390); g.lineTo(196, 240); g.moveTo(466, 390); g.lineTo(316, 240); g.stroke();
  }, 11, 0.6),
};

async function start() {
  await Promise.race([
    document.fonts.load('800 100px "Zemen Ethiopic"', "ዘመንሀለሰ"),
    new Promise((r) => setTimeout(r, 2500)),
  ]);

  const blocks = Array.from(document.querySelectorAll("[data-shape]"));
  const cache = {};
  const stops = blocks.map((el) => {
    const name = el.dataset.shape;
    cache[name] = cache[name] || new THREE.BufferAttribute((SHAPES[name] || SHAPES.zemen)(), 3);
    const colors = (el.dataset.colors || "#ffb21c,#ff4a2e").split(",");
    return { el, pos: cache[name], a: new THREE.Color(colors[0]), b: new THREE.Color(colors[1]), at: 0 };
  });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.z = 16;

  const uniforms = {
    uTime: { value: 0 }, uMix: { value: 0 }, uIntro: { value: 0 }, uWarp: { value: 0 },
    uPointer: { value: new THREE.Vector3(99, 99, 0) }, uBlast: { value: 9 }, uBlastAt: { value: new THREE.Vector3() },
    uSize: { value: 1 }, uAlpha: { value: 1 },
    uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() },
  };

  const geo = new THREE.BufferGeometry();
  const seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  geo.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
  geo.setAttribute("position", stops[0].pos);
  geo.setAttribute("target", stops[1].pos);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);

  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 target; attribute vec4 seed;
      uniform float uTime, uMix, uIntro, uWarp, uBlast, uSize;
      uniform vec3 uPointer, uBlastAt;
      varying float vTone; varying float vGlow;
      void main() {
        float t = clamp(uMix * 1.5 - seed.x * 0.5, 0.0, 1.0);
        t = t * t * (3.0 - 2.0 * t);
        vec3 p = mix(position, target, t);
        // while travelling, each point swings out on its own orbit
        float fly = sin(t * 3.14159);
        p += vec3(cos(seed.y * 6.28 + t * 4.0), sin(seed.z * 6.28 + t * 3.0), sin(seed.w * 6.28)) * fly * (1.0 + seed.w * 4.0);
        p += 0.045 * vec3(sin(uTime * 1.3 + seed.y * 40.0), cos(uTime * 1.1 + seed.z * 40.0), sin(uTime + seed.w * 40.0));
        // the opening: everything falls in from far away
        vec3 far = (seed.yzw - 0.5) * vec3(60.0, 40.0, 50.0);
        float k = clamp(uIntro * 1.7 - seed.x * 0.7, 0.0, 1.0);
        p = mix(far, p, 1.0 - pow(1.0 - k, 3.0));
        vec4 w = modelMatrix * vec4(p, 1.0);
        vec2 d = w.xy - uPointer.xy;
        float push = smoothstep(2.2, 0.0, length(d));
        w.xy += normalize(d + 0.0001) * push * 1.3;
        w.z += push * 1.6;
        vec3 bd = w.xyz - uBlastAt;
        float ring = exp(-pow((length(bd.xy) - uBlast * 14.0) * 0.9, 2.0)) * max(0.0, 1.0 - uBlast);
        w.xyz += normalize(bd + 0.0001) * ring * 2.5;
        w.z += uWarp * (seed.w - 0.3) * 9.0;
        // one point in nine drifts free, as stars
        if (seed.x > 0.89) {
          vec3 s = (seed.yzw - 0.5) * vec3(46.0, 30.0, 34.0);
          s.z = mod(s.z + uTime * (0.4 + seed.y) + uWarp * 6.0 + 17.0, 34.0) - 22.0;
          w = vec4(s, 1.0);
        }
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.5 + seed.z * seed.z * 1.9 + ring * 3.0) * (16.0 / -mv.z);
        vTone = clamp(0.5 + w.x * 0.09 + w.y * 0.06 + (seed.y - 0.5) * 0.5, 0.0, 1.0);
        vGlow = push + ring + step(0.985, seed.w);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA, uB; uniform float uAlpha;
      varying float vTone; varying float vGlow;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = smoothstep(0.55, 0.0, d), halo = (1.0 - d) * (1.0 - d);
        vec3 c = mix(uA, uB, vTone);
        c = mix(c, vec3(1.0, 0.96, 0.9), clamp(vGlow, 0.0, 1.0) * 0.8);
        gl_FragColor = vec4(c, (core * 0.75 + halo * 0.5) * uAlpha);
      }`,
  });
  const cloud = new THREE.Points(geo, material);
  cloud.frustumCulled = false;
  scene.add(cloud);

  let W = 0, H = 0, halfH = 0, halfW = 0, pair = 0;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    halfW = halfH * camera.aspect;
    uniforms.uSize.value = dpr * clamp(H / 340, 1.7, 3.2);
    measure();
  }
  function measure() {
    stops.forEach((s) => {
      const r = s.el.getBoundingClientRect();
      s.top = r.top + window.scrollY;
      s.h = r.height;
    });
  }

  // Which two shapes are we between, and how far along
  function progress() {
    const mid = window.scrollY + H / 2;
    let i = 0;
    while (i < stops.length - 2 && mid >= stops[i + 1].top) i++;
    const edge = stops[i + 1].top;
    const t = clamp((mid - (edge - H * 0.55)) / (H * 0.75), 0, 1);
    return i + t;
  }

  const pointer = new THREE.Vector2(0, 0);
  let hasPointer = false;
  window.addEventListener("pointermove", (e) => { pointer.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); hasPointer = e.pointerType === "mouse"; }, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    if (calm() || e.target.closest("a,button")) return;
    uniforms.uBlastAt.value.set((e.clientX / W * 2 - 1) * halfW, (1 - e.clientY / H * 2) * halfH, 0);
    uniforms.uBlast.value = 0;
  });
  window.addEventListener("resize", resize);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);
  resize();

  let shown = progress(), lastY = window.scrollY, last = performance.now(), time = 0, intro = 0, drawnCalm = "";
  function place(i) {
    // where the shape of block i sits: beside the words, never on top of them
    const el = stops[i].el, wide = camera.aspect > 1.05;
    const x = Number(el.dataset.x || 0), y = Number(el.dataset.y || 0);
    return {
      x: wide ? x * halfW : 0,
      y: wide ? y * halfH : Number(el.dataset.my || 0.35) * halfH,
      s: wide ? Number(el.dataset.scale || 1) : Math.min(1, halfW / 5.2),
      alpha: wide ? Number(el.dataset.alpha || 1) : Number(el.dataset.alpha || 1) * 0.75,
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const still = calm();
    const key = still ? `${window.scrollY}|${W}|${H}` : "";
    if (still && key === drawnCalm) return;
    drawnCalm = key;

    const goal = progress();
    shown = still ? Math.round(goal) : shown + (goal - shown) * Math.min(1, dt * 6);
    const i = clamp(Math.floor(shown), 0, stops.length - 2), t = clamp(shown - i, 0, 1);
    if (i !== pair) {
      pair = i;
      geo.setAttribute("position", stops[i].pos);
      geo.setAttribute("target", stops[i + 1].pos);
    }
    const speed = Math.abs(window.scrollY - lastY) / Math.max(dt, 0.001);
    lastY = window.scrollY;
    const warp = still ? 0 : clamp(speed / 9000, 0, 1);
    uniforms.uWarp.value += (warp - uniforms.uWarp.value) * Math.min(1, dt * 5);
    time += still ? 0 : dt;
    intro = still ? 1 : Math.min(1, intro + dt / 2.6);
    uniforms.uTime.value = time;
    uniforms.uIntro.value = intro;
    uniforms.uMix.value = t;
    uniforms.uBlast.value = Math.min(9, uniforms.uBlast.value + dt * 0.9);
    uniforms.uA.value.copy(stops[i].a).lerp(stops[i + 1].a, t);
    uniforms.uB.value.copy(stops[i].b).lerp(stops[i + 1].b, t);

    const A = place(i), B = place(i + 1), k = smooth(t), mix = (a, b) => a + (b - a) * k;
    cloud.position.set(mix(A.x, B.x), mix(A.y, B.y), 0);
    cloud.scale.setScalar(mix(A.s, B.s));
    uniforms.uAlpha.value = mix(A.alpha, B.alpha);

    // the shape sways and turns toward the pointer; the lettering stays readable
    const flat = i === 0 ? 1 - k : 0;
    const name = stops[t > 0.5 ? i + 1 : i].el.dataset.shape;
    const spin = name === "globe" || name === "helix" ? time * 0.35 : Math.sin(time * 0.45) * (0.5 - flat * 0.42);
    cloud.rotation.y += ((still ? 0 : spin + pointer.x * 0.25) - cloud.rotation.y) * Math.min(1, dt * 4);
    cloud.rotation.x += ((still ? 0 : -pointer.y * 0.18 + (name === "africa" ? -0.35 : 0)) - cloud.rotation.x) * Math.min(1, dt * 4);

    if (hasPointer && !still) uniforms.uPointer.value.set(pointer.x * halfW, pointer.y * halfH, 0);
    else uniforms.uPointer.value.set(99, 99, 0);

    renderer.render(scene, camera);
  }
  document.documentElement.classList.add("space-ready");
  requestAnimationFrame(frame);
}
