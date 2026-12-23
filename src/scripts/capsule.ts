/**
 * The studio pharmacy: the Upgate capsule from the studio's own Instagram post, as a real 3D scene.
 * A glass capsule floats over a pedestal on a night rooftop. Inside: growth (bar chart and arrow),
 * voice (a megaphone sending out rings), build (a browser window with a turning gear) and identity
 * (the Upgate arrowhead), on a glowing disc. Symptoms ticked in the section light their ingredient up;
 * the prescription slip and its contact link are plain DOM and work without WebGL.
 * One sticky canvas sits behind the section and the capsule follows [data-capsule-stage]
 * through the camera's view offset, the same trick the painting room uses.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { breathe, lite, steady } from '../lib/smooth';

type Ing = 'growth' | 'voice' | 'build' | 'mark';
const INGS: Ing[] = ['growth', 'voice', 'build', 'mark'];
const GLOW: Record<Ing, number> = { growth: 0xe46f7f, voice: 0xc70700, build: 0x69a1e5, mark: 0x8cb7eb };
type State = { active: Set<Ing>; preview: Ing | null };

const root = document.querySelector<HTMLElement>('[data-capsule]');
if (root) init(root);

function init(root: HTMLElement) {
  const boxes = Array.from(root.querySelectorAll<HTMLInputElement>('[data-symptom]'));
  const items = Array.from(root.querySelectorAll<HTMLElement>('[data-rx]'));
  const empty = root.querySelector<HTMLElement>('[data-rx-empty]');
  const cta = root.querySelector<HTMLAnchorElement>('[data-rx-cta]');
  const date = root.querySelector<HTMLElement>('[data-rx-date]');
  if (date) date.textContent = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const base = cta?.getAttribute('href') ?? '';
  const state: State = { active: new Set(), preview: null };

  const sync = () => {
    const picked = boxes.filter((b) => b.checked);
    state.active = new Set(picked.map((b) => b.dataset.ing as Ing));
    items.forEach((li) => (li.hidden = !picked.some((b) => b.value === li.dataset.rx)));
    if (empty) empty.hidden = picked.length > 0;
    root.classList.toggle('has-rx', picked.length > 0);
    if (!cta) return;
    if (!picked.length) { cta.href = base; return; }
    const q = new URLSearchParams({ subject: 'From your capsule', body: `What my project needs: ${picked.map((b) => b.dataset.text).join('; ')}.` });
    cta.href = `${base}?${q.toString().replace(/\+/g, '%20')}`;
  };
  boxes.forEach((b) => {
    const ing = b.dataset.ing as Ing;
    const chip = b.closest('label');
    b.addEventListener('change', sync);
    b.addEventListener('focus', () => (state.preview = ing));
    b.addEventListener('blur', () => (state.preview = null));
    chip?.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') state.preview = ing; });
    chip?.addEventListener('pointerleave', () => (state.preview = null));
  });
  sync();

  const canvas = root.querySelector<HTMLCanvasElement>('.cap__gl');
  const stage = root.querySelector<HTMLElement>('[data-capsule-stage]');
  if (!canvas || !stage) return;
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      world(root, canvas, stage, state).catch((err) => { console.warn('[capsule] 3D unavailable', err); root.classList.add('no-gl'); });
    },
    { rootMargin: '700px 0px' },
  );
  io.observe(root);
}

/* ───────── helpers ───────── */
const Y = new THREE.Vector3(0, 1, 0);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const backOut = (t: number) => { const s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; };
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

/** Vertex-colour gradient along x or y, between lo and hi (defaults: the geometry's own bounds). */
function paint(geo: THREE.BufferGeometry, a: string, b: string, lo?: number, hi?: number, axis: 'x' | 'y' = 'y') {
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const l = lo ?? bb.min[axis], h = hi ?? bb.max[axis];
  const pos = geo.attributes.position;
  const ca = new THREE.Color(a), cb = new THREE.Color(b), c = new THREE.Color();
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const v = axis === 'y' ? pos.getY(i) : pos.getX(i);
    c.copy(ca).lerp(cb, clamp01((v - l) / (h - l || 1)));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Soft glossy toy plastic, the look of the post's icons. */
const plastic = (glow: number, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.16, emissive: glow, emissiveIntensity: 0, ...extra });

function softDot(inner = 'rgba(255, 255, 255,1)') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, inner);
  r.addColorStop(0.35, 'rgba(255, 255, 255,0.45)');
  r.addColorStop(1, 'rgba(255, 255, 255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sky() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#190605');
  gr.addColorStop(0.42, '#300d0b');
  gr.addColorStop(0.68, '#4e1916');
  gr.addColorStop(0.84, '#571d1a');
  gr.addColorStop(1, '#2f0e0c');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gearGeometry() {
  const s = new THREE.Shape();
  const teeth = 8, n = teeth * 4, R = 0.15, r = 0.112;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.PI / n;
    const rad = i % 4 === 1 || i % 4 === 2 ? R : r;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i) s.lineTo(x, y); else s.moveTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.05, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 3, curveSegments: 20 });
  g.center();
  return g;
}

/** A dark studio with tall softboxes: long soft highlights on the glass, like the post's render. */
function studio(pmrem: THREE.PMREMGenerator) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(paint(new THREE.SphereGeometry(10, 32, 16), '#190504', '#264b78'), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  env.add(room);
  const strip = (x: number, y: number, z: number, w: number, h: number, c: string, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, y, 0);
    env.add(m);
  };
  strip(-5, 1, 4, 1.1, 10, '#ffffff', 2.6);
  strip(5.5, 1.5, 2.5, 0.7, 9, '#c1d8f4', 2.2);
  strip(0, 0, -7, 7, 2.4, '#68a0e4', 1.3);
  strip(0, 7, 2, 5, 0.6, '#ffffff', 1.2);
  const tex = pmrem.fromScene(env, 0.02).texture;
  env.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); } });
  return tex;
}

/** A night city of instanced towers; windows and haze come from the shader (raw sRGB, like the sky). */
function city() {
  const rows = [
    { n: 54, z: [-22, -30], x: 40, h: [5, 14], w: [1.6, 3.2] },
    { n: 70, z: [-34, -48], x: 60, h: [7, 19], w: [2, 4] },
    { n: 90, z: [-55, -80], x: 95, h: [9, 26], w: [2.6, 5.2] },
  ];
  const total = rows.reduce((s, r) => s + r.n, 0);
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFog: { value: new THREE.Color(0x471613).convertLinearToSRGB() }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vLocal; varying vec3 vLN; varying vec3 vScale; varying float vSeed; varying float vDepth; varying float vY;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vLocal = position; vLN = normal; vSeed = aSeed; vY = w.y;
        vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec4 mv = viewMatrix * w;
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFog; uniform float uTime;
      varying vec3 vLocal; varying vec3 vLN; varying vec3 vScale; varying float vSeed; varying float vDepth; varying float vY;
      float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 col = vec3(0.022, 0.024, 0.075) + vec3(0.012, 0.016, 0.05) * smoothstep(-16.0, 8.0, vY);
        if (vLN.y < 0.5 && vLN.y > -0.5) {
          vec2 uv = abs(vLN.z) > 0.5 ? vec2(vLocal.x * vScale.x, vLocal.y * vScale.y) : vec2(vLocal.z * vScale.z, vLocal.y * vScale.y);
          vec2 cell = uv * vec2(3.4, 4.2);
          vec2 id = floor(cell), f = fract(cell);
          float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.26, f.y) * step(f.y, 0.78);
          float r = h3(vec3(id, vSeed * 113.0 + vLN.x * 7.0 + vLN.z * 3.0));
          float on = step(0.82, r) * win;
          vec3 lamp = mix(vec3(1.0, 0.76, 0.44), vec3(0.62, 0.7, 1.0), step(0.91, r));
          float flick = 0.82 + 0.18 * sin(uTime * (0.25 + r) + r * 50.0);
          col += on * lamp * 0.6 * flick + win * 0.01;
          col *= 0.82 + 0.18 * step(0.0, vLN.x + vLN.z);
        } else {
          col += vec3(0.03, 0.035, 0.1);
        }
        col = mix(col, uFog, smoothstep(24.0, 100.0, vDepth) * 0.78);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  const seeds = new Float32Array(total);
  const rnd = rng(11);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  let k = 0;
  for (const r of rows) {
    for (let i = 0; i < r.n; i++) {
      const lerp = (a: number[], t: number) => a[0] + (a[1] - a[0]) * t;
      const w = lerp(r.w, rnd()), d = lerp(r.w, rnd()), h = lerp(r.h, Math.pow(rnd(), 1.4));
      let x = (rnd() * 2 - 1) * r.x;
      p.set(x, -16 + h / 2, lerp(r.z, rnd()));
      s.set(w, h, d);
      q.setFromAxisAngle(Y, (rnd() - 0.5) * 0.35);
      mesh.setMatrixAt(k, m.compose(p, q, s));
      seeds[k++] = rnd();
    }
  }
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/* ───────── the scene ───────── */
async function world(root: HTMLElement, canvas: HTMLCanvasElement, stage: HTMLElement, state: State) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const small = matchMedia('(max-width: 760px)').matches;
  const dpr = Math.min(window.devicePixelRatio, lite() ? 1 : small ? 1.4 : 1.6);
  renderer.setPixelRatio(dpr);
  const tune = steady(dpr, (d) => renderer.setPixelRatio(d));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = studio(pmrem);
  scene.environmentIntensity = 0.75;
  await breathe();
  scene.background = sky();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 220);
  const dot = softDot();

  /* city, stars, rooftop */
  const town = city();
  scene.add(town.mesh);
  {
    const rnd = rng(5), n = 420, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(rnd() * 2 - 1) * 100, 3 + rnd() * 46, -72 - rnd() * 20], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd0e2f7, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false })));
  }
  scene.add(new THREE.HemisphereLight(0xa0c3ee, 0x1b0807, 0.7));
  const key = new THREE.DirectionalLight(0xf3f8fd, 1.5);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const rimL = new THREE.PointLight(0x6ea4e6, 22, 14);
  rimL.position.set(-3.4, 1.2, -1.8);
  const rimR = new THREE.PointLight(0xc66370, 18, 14);
  rimR.position.set(3.4, 2.2, -1.8);
  scene.add(rimL, rimR);

  const rig = new THREE.Group();
  rig.position.y = 0.22;
  scene.add(rig);
  // the capsule's own building: one more tower from the same city, its roof under the pedestal
  const roof = new THREE.InstancedMesh(town.mesh.geometry, town.mat, 1);
  roof.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(0, -2.39 - 7, -0.35), new THREE.Quaternion(), new THREE.Vector3(3.3, 14, 2.7)));
  roof.frustumCulled = false;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 0.2, 72), new THREE.MeshPhysicalMaterial({ color: 0x331311, roughness: 0.34, metalness: 0.5, clearcoat: 0.5 }));
  ped.position.y = -2.29;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.012, 8, 128), new THREE.MeshBasicMaterial({ color: 0x9dc1ee }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -2.19;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.4, 64), new THREE.MeshBasicMaterial({ map: dot, color: 0x6ca2e5, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = -2.185;
  rig.add(roof, ped, ring, pool);

  /* the capsule */
  const cap = new THREE.Group();
  rig.add(cap);
  const inner = new THREE.Group();
  cap.add(inner);
  const glass = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.95, 2.05, 24, 72),
    new THREE.MeshPhysicalMaterial({
      color: 0xe8f1fb, metalness: 0, roughness: 0.05, transmission: 1, thickness: 0.35, ior: 1.42,
      attenuationColor: new THREE.Color(0x9fc3ee), attenuationDistance: 3.5, clearcoat: 1, clearcoatRoughness: 0.04,
      specularIntensity: 1, envMapIntensity: 1.4, side: THREE.DoubleSide,
      // real refraction draws the whole scene twice; phones get clear glass instead
      ...(small ? { transmission: 0, transparent: true, opacity: 0.2, depthWrite: false } : {}),
    }),
  );
  const rimMat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color(0x5a97e2) }, uB: { value: new THREE.Color(0x81b0e9) }, uK: { value: 1.5 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = position.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA; uniform vec3 uB; uniform float uK;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        vec3 c = mix(uA, uB, smoothstep(-1.6, 1.8, vY));
        gl_FragColor = vec4(c * f * uK, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.962, 2.05, 24, 72), rimMat);
  shell.renderOrder = 3;
  cap.add(glass, shell);

  /* growth: bars and a rising arrow */
  const growth = new THREE.Group();
  growth.position.set(0, 0.5, 0);
  const barMat = plastic(GLOW.growth);
  const arrowMat = plastic(GLOW.growth, { roughness: 0.22 });
  const bars = [0.2, 0.32, 0.46, 0.64].map((h, i) => {
    const g = paint(new RoundedBoxGeometry(0.15, h, 0.15, 3, 0.03).translate(0, h / 2, 0), '#4084d6', '#c46774', 0, 0.64);
    const m = new THREE.Mesh(g, barMat);
    m.position.x = -0.33 + i * 0.22;
    growth.add(m);
    return m;
  });
  const pts = [[-0.44, 0.27], [-0.16, 0.55], [0.03, 0.41], [0.29, 0.77]].map(([x, y]) => new THREE.Vector3(x, y, 0.13));
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  growth.add(new THREE.Mesh(paint(new THREE.TubeGeometry(path, 90, 0.03, 12, false), '#9e1b17', '#ff86a6', -0.44, 0.3, 'x'), arrowMat));
  for (const p of pts.slice(0, 3)) {
    const j = new THREE.Mesh(paint(new THREE.SphereGeometry(0.03, 14, 10), '#ce7783', '#ff86a6'), arrowMat);
    j.position.copy(p);
    growth.add(j);
  }
  const dir = pts[3].clone().sub(pts[2]).normalize();
  const head = new THREE.Mesh(paint(new THREE.ConeGeometry(0.085, 0.19, 28), '#ff86a6', '#ff9f8c'), arrowMat);
  head.position.copy(pts[3]).addScaledVector(dir, 0.07);
  head.quaternion.setFromUnitVectors(Y, dir);
  growth.add(head);

  /* voice: a megaphone, bell turned toward you */
  const voice = new THREE.Group();
  voice.position.set(-0.3, 0.03, 0.06);
  const vMat = plastic(GLOW.voice, { side: THREE.DoubleSide });
  const rimVMat = plastic(GLOW.voice, { roughness: 0.22 });
  const mega = new THREE.Group();
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; prof.push(new THREE.Vector2(0.072 + 0.2 * Math.pow(t, 1.7), t * 0.46)); }
  const bell = new THREE.Mesh(paint(new THREE.LatheGeometry(prof, 56), '#791e1b', '#b90c06', 0, 0.46), vMat);
  const lip = new THREE.Mesh(paint(new THREE.TorusGeometry(0.272, 0.034, 18, 72), '#d57e8a', '#ebabb4', -0.3, 0.3, 'x'), rimVMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.46;
  const throat = new THREE.Mesh(new THREE.CircleGeometry(0.236, 48), new THREE.MeshStandardMaterial({ color: 0x681b17, roughness: 0.55 }));
  throat.rotation.x = -Math.PI / 2;
  throat.position.y = 0.41;
  const mouth = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.07, 0.058, 0.11, 32), '#6b1815', '#791e1b'), vMat);
  mouth.position.y = -0.05;
  mega.add(bell, lip, throat, mouth);
  const axis = new THREE.Vector3(-0.93, 0.2, 0.3).normalize();
  mega.quaternion.setFromUnitVectors(Y, axis);
  mega.position.copy(axis).multiplyScalar(-0.24);
  const down = new THREE.Vector3(0, -1, 0).applyQuaternion(mega.quaternion.clone().invert());
  down.y = 0;
  down.normalize();
  const grip = new THREE.Mesh(paint(new RoundedBoxGeometry(0.085, 0.22, 0.085, 2, 0.03), '#6b1815', '#8d1b17'), vMat);
  grip.position.copy(down).multiplyScalar(0.17).setY(0.1);
  grip.quaternion.setFromUnitVectors(Y, down);
  mega.add(grip);
  const rings = [0, 1, 2].map(() => {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.007, 6, 72), new THREE.MeshBasicMaterial({ color: GLOW.voice, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    r.rotation.x = Math.PI / 2;
    mega.add(r);
    return r;
  });
  voice.add(mega);

  /* build: a browser window with a gear */
  const build = new THREE.Group();
  build.position.set(0.39, 0.03, 0);
  build.rotation.y = -0.34;
  const bMat = plastic(GLOW.build);
  const win = new THREE.Mesh(paint(new RoundedBoxGeometry(0.6, 0.48, 0.09, 4, 0.045), '#2f7ad6', '#68a0e4'), bMat);
  const bar = new THREE.Mesh(paint(new RoundedBoxGeometry(0.6, 0.1, 0.1, 4, 0.04), '#81b0e9', '#9ec2ee'), bMat);
  bar.position.set(0, 0.19, 0.006);
  const dotMat = new THREE.MeshPhysicalMaterial({ color: 0xf6f9fd, roughness: 0.25, clearcoat: 1 });
  build.add(win, bar);
  for (const x of [-0.24, -0.18]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 18), dotMat);
    d.rotation.x = Math.PI / 2;
    d.position.set(x, 0.19, 0.06);
    build.add(d);
  }
  const gearMat = new THREE.MeshPhysicalMaterial({ color: 0xf1f6fc, roughness: 0.2, clearcoat: 1, emissive: GLOW.build, emissiveIntensity: 0 });
  const gear = new THREE.Mesh(gearGeometry(), gearMat);
  gear.position.set(0, -0.045, 0.075);
  build.add(gear);

  /* identity: the Upgate arrowhead, a three-sided pyramid with its ridge toward you */
  const mark = new THREE.Group();
  mark.position.set(0, -0.79, 0.02);
  const pg = new THREE.ConeGeometry(0.44, 0.62, 3, 1).toNonIndexed();
  pg.computeVertexNormals();
  {
    const n = pg.attributes.normal, p = pg.attributes.position, col = new Float32Array(n.count * 3);
    const L1 = new THREE.Color('#3a7ed2'), L2 = new THREE.Color('#81b0e9'), R1 = new THREE.Color('#911e1a'), R2 = new THREE.Color('#c9737e'), D = new THREE.Color('#561c19'), c = new THREE.Color();
    for (let i = 0; i < n.count; i++) {
      const nx = n.getX(i), ny = n.getY(i), t = clamp01((p.getY(i) + 0.31) / 0.62);
      if (ny < -0.9) c.copy(D);
      else if (nx < -0.1) c.copy(L1).lerp(L2, t);
      else if (nx > 0.1) c.copy(R1).lerp(R2, t);
      else c.copy(D).lerp(L1, 0.6);
      col.set([c.r, c.g, c.b], i * 3);
    }
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const mMat = plastic(GLOW.mark, { flatShading: true, roughness: 0.2 });
  const pyramid = new THREE.Mesh(pg, mMat);
  mark.add(pyramid);

  /* the disc, bubbles and glows */
  const disc = new THREE.Mesh(paint(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 64), '#1f579c', '#4489de'), plastic(0x669fe4, { emissiveIntensity: 0.35 }));
  disc.position.y = -1.42;
  const icons: Record<Ing, THREE.Group> = { growth, voice, build, mark };
  inner.add(growth, voice, build, mark, disc);
  const baseY: Record<Ing, number> = { growth: growth.position.y, voice: voice.position.y, build: build.position.y, mark: mark.position.y };
  const glows = {} as Record<Ing, THREE.Sprite>;
  const glowAt: Record<Ing, [number, number, number, number]> = { growth: [0, 0.95, -0.32, 1.5], voice: [-0.38, 0.03, -0.3, 1.0], build: [0.39, 0.03, -0.3, 1.0], mark: [0, -0.8, -0.3, 1.15] };
  for (const k of INGS) {
    const [x, y, z, s] = glowAt[k];
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: GLOW[k], transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.position.set(x, y, z);
    sp.scale.setScalar(s);
    inner.add(sp);
    glows[k] = sp;
  }
  const NB = 46, brnd = rng(3);
  const bSeed = Array.from({ length: NB }, () => ({ r: 0.15 + brnd() * 0.6, a: brnd() * Math.PI * 2, y: brnd() * 3.3, v: 0.12 + brnd() * 0.22, w: brnd() * 6 }));
  const bPos = new Float32Array(NB * 3);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
  const bMatP = new THREE.PointsMaterial({ map: dot, color: 0xbfd7f4, size: 0.05, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  inner.add(new THREE.Points(bGeo, bMatP));
  const under = new THREE.PointLight(0x85b2e9, 3.5, 3.5);
  under.position.set(0, -1.2, 0.5);
  inner.add(under);

  const mats: Record<Ing, THREE.MeshPhysicalMaterial[]> = { growth: [barMat, arrowMat], voice: [vMat, rimVMat], build: [bMat, gearMat], mark: [mMat] };

  /* labels beside the glass */
  const tags = new Map<Ing, HTMLElement>();
  stage.querySelectorAll<HTMLElement>('[data-tag]').forEach((el) => tags.set(el.dataset.tag as Ing, el));
  const tagAt: Record<Ing, [number, number]> = { growth: [1.02, 0.95], voice: [-1.02, 0.05], build: [1.02, -0.02], mark: [-1.02, -0.8] };

  /* input: drag to spin, gentle parallax */
  let spin = 0, vel = 0, dragging = false, lastX = 0, lastMove = 0;
  let px = 0, py = 0, tx = 0, ty = 0;
  stage.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; vel = 0; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    vel = dx * 0.011;
    spin += vel;
    lastMove = performance.now();
  });
  const release = () => { dragging = false; lastMove = performance.now(); };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  window.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  /* framing: the capsule sits in the stage's box wherever the stage is on screen */
  const tan2 = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let W = 0, H = 0;
  const v = new THREE.Vector3();
  function frameCamera() {
    const cr = canvas.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (cr.width !== W || cr.height !== H) {
      W = cr.width; H = cr.height;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
    }
    const sw = Math.max(sr.width, 1), sh = Math.max(sr.height, 1);
    const d = Math.min(46, Math.max(6, (4.75 * H) / (sh * tan2), ((W < 760 ? 4.7 : 3.35) * H) / (sw * tan2)));
    const cx = sr.left - cr.left + sw / 2, cy = sr.top - cr.top + sh / 2;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.position.set(px * 0.55, 0.62 - py * 0.3, d);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    return { ox: sr.left - cr.left, oy: sr.top - cr.top, sw };
  }

  /* motion */
  const level: Record<Ing, number> = { growth: 0, voice: 0, build: 0, mark: 0 };
  const bright: Record<Ing, number> = { growth: 1, voice: 1, build: 1, mark: 1 };
  let markSpin = 0, gearSpin = 0, placed = false;
  const born = performance.now();
  const timer = new THREE.Timer();
  timer.connect(document);

  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = reduce ? 0 : timer.getElapsed();
    const intro = reduce ? 9 : (performance.now() - born) / 1000;
    px = damp(px, reduce ? 0 : tx, 2.5, dt);
    py = damp(py, reduce ? 0 : ty, 2.5, dt);

    const any = state.active.size > 0 || state.preview !== null;
    for (const k of INGS) {
      const on = state.active.has(k) || state.preview === k;
      level[k] = reduce ? (on ? 1 : any ? 0 : 0.3) : damp(level[k], on ? 1 : any ? 0 : 0.3, 5, dt);
      bright[k] = reduce ? (any && !on ? 0.55 : 1) : damp(bright[k], any && !on ? 0.55 : 1, 5, dt);
      for (const m of mats[k]) {
        m.emissiveIntensity = level[k] * (k === 'mark' ? 0.12 : 0.42);
        if (m.vertexColors) m.color.setScalar(bright[k]);
        else m.color.setRGB(0.93 * bright[k] + 0.04, 0.94 * bright[k] + 0.04, bright[k]);
      }
      glows[k].material.opacity = level[k] * 0.62;
      const i = INGS.indexOf(k);
      const pop = reduce ? 1 : backOut(clamp01((intro - 0.25 - i * 0.14) / 0.7));
      icons[k].scale.setScalar(Math.max(0.001, pop * (1 + 0.08 * level[k])));
      icons[k].position.y = baseY[k] + Math.sin(t * 1.25 + i * 1.7) * 0.022;
      const tag = tags.get(k);
      if (tag) tag.classList.toggle('is-on', on);
    }

    // growth: bars breathe, harder when lit
    bars.forEach((b, i) => (b.scale.y = 1 + (0.04 + 0.16 * level.growth) * (0.5 + 0.5 * Math.sin(t * 2.6 - i * 0.7))));
    // voice: rings leave the bell
    rings.forEach((r, i) => {
      const ph = (t * 0.55 + i / 3) % 1;
      r.position.y = 0.48 + ph * 0.32;
      r.scale.setScalar(1 + ph * 0.75);
      (r.material as THREE.MeshBasicMaterial).opacity = reduce ? 0 : (1 - ph) * (0.06 + 0.8 * level.voice);
    });
    // build: the gear turns
    gearSpin += dt * (0.35 + 2.4 * level.build) * (reduce ? 0 : 1);
    gear.rotation.z = -gearSpin;
    // identity: a slow sway, a spin when lit, then home to a face-forward position (three-fold symmetry)
    if (!reduce) {
      if (level.mark > 0.6) markSpin += dt * 2.2 * level.mark;
      else markSpin = damp(markSpin, Math.round(markSpin / ((2 * Math.PI) / 3)) * ((2 * Math.PI) / 3), 3, dt);
    }
    pyramid.rotation.y = markSpin + Math.sin(t * 0.6) * 0.18;
    // bubbles
    for (let i = 0; i < NB; i++) {
      const b = bSeed[i];
      const y = ((b.y + t * b.v) % 3.3) - 1.55;
      const rr = b.r * Math.min(1, Math.sqrt(Math.max(0, 0.95 * 0.95 - Math.max(0, Math.abs(y) - 1.02) ** 2)) / 0.95);
      bPos[i * 3] = Math.cos(b.a + Math.sin(t + b.w) * 0.3) * rr;
      bPos[i * 3 + 1] = y;
      bPos[i * 3 + 2] = Math.sin(b.a + Math.sin(t + b.w) * 0.3) * rr;
    }
    bGeo.attributes.position.needsUpdate = true;
    bMatP.opacity = 0.22 + 0.12 * state.active.size;

    // the whole capsule: float, idle sway, drag spin with a spring home
    if (!dragging) {
      spin += vel;
      vel *= Math.pow(0.05, dt);
      if (performance.now() - lastMove > 1400) spin = damp(spin, Math.round(spin / (Math.PI * 2)) * Math.PI * 2, 2.2, dt);
    }
    cap.rotation.y = spin + Math.sin(t * 0.33) * 0.16;
    cap.position.y = Math.sin(t * 0.8) * 0.05;
    tune();
    town.mat.uniforms.uTime.value = t;

    const { ox, oy, sw } = frameCamera();
    renderer.render(scene, camera);

    // labels follow their ingredient's height, just outside the glass
    for (const k of INGS) {
      const tag = tags.get(k);
      if (!tag) continue;
      const [x, y] = tagAt[k];
      v.set(x, y + rig.position.y + cap.position.y, 0).project(camera);
      const tw = tag.offsetWidth;
      let lx = ((v.x + 1) / 2) * W - ox;
      const ly = ((1 - v.y) / 2) * H - oy;
      lx = x < 0 ? Math.max(lx, tw + 2) : Math.min(lx, sw - tw - 2);
      tag.style.transform = `translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px) translate(${x < 0 ? '-100%' : '0'}, -7px)`;
    }
    if (!placed) { placed = true; stage.classList.add('is-placed'); }
  }

  frameCamera();
  await renderer.compileAsync(scene, camera).catch(() => {});
  let running = false;
  const vis = new IntersectionObserver((es) => {
    const on = es.some((e) => e.isIntersecting);
    if (on === running) return;
    running = on;
    renderer.setAnimationLoop(on ? frame : null);
  });
  vis.observe(root);
}
