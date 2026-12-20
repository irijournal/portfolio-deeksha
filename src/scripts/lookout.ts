/**
 * The lookout: a wooden artist's mannequin sits on a crag above a sea of fog and looks out at a
 * floating grid of cards (services, concept brands, free tools), the way the figure in Friedrich's
 * "Wanderer above the Sea of Fog" looks out over the mist. Drag (or arrow keys) to pan around the arc;
 * hover a card and the girl turns her head to it; tap to open the card's panel.
 * Everything is built from three.js primitives: crags are displaced icosahedra, the fog is two fbm planes.
 */
import * as THREE from 'three';

type Card = { tag: string; title: string; line: string; desc: string; note?: string; accent: string; logo?: string; links: { label: string; href: string }[] };

const root = document.querySelector<HTMLElement>('[data-lookout]');
if (root) {
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const fail = (err: unknown) => { console.warn('[lookout] 3D unavailable', err); root.classList.add('no-gl'); };
      try { lookout(root).catch(fail); } catch (err) { fail(err); }
    },
    { rootMargin: '600px 0px' },
  );
  io.observe(root);
}

/* ───────── helpers ───────── */
const V = THREE.Vector3;
const Y = new V(0, 1, 0);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
function rng(seed: number) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

function noise3(seed: number) {
  const r = rng(seed);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  const perm = new Uint8Array(512).map((_, i) => p[i & 255]);
  const val = new Float32Array(256).map(() => r() * 2 - 1);
  const f = (t: number) => t * t * (3 - 2 * t);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  return (x: number, y: number, z: number) => {
    const X = Math.floor(x), Yi = Math.floor(y), Z = Math.floor(z);
    const fx = f(x - X), fy = f(y - Yi), fz = f(z - Z);
    const h = (i: number, j: number, k: number) => val[perm[(perm[(perm[(X + i) & 255] + Yi + j) & 255] + Z + k) & 255]];
    return lerp(
      lerp(lerp(h(0, 0, 0), h(1, 0, 0), fx), lerp(h(0, 1, 0), h(1, 1, 0), fx), fy),
      lerp(lerp(h(0, 0, 1), h(1, 0, 1), fx), lerp(h(0, 1, 1), h(1, 1, 1), fx), fy),
      fz,
    );
  };
}

/** A rock: a displaced icosahedron with flat facets; `top` flattens a ledge to sit on. */
function crag(seed: number, size: THREE.Vector3, detail: number, tones: [string, string, string], top?: number, spire = 0, seat?: THREE.Vector2) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const n = noise3(seed);
  const pos = geo.attributes.position;
  const v = new V();
  const fbm = (x: number, y: number, z: number) => n(x, y, z) * 0.55 + n(x * 2.1, y * 2.1, z * 2.1) * 0.28 + n(x * 4.3, y * 4.3, z * 4.3) * 0.17;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ridge = 1 - Math.abs(n(v.x * 3.2 + 9, v.y * 3.2, v.z * 3.2));
    v.multiplyScalar(1 + 0.42 * fbm(v.x * 1.4, v.y * 1.4, v.z * 1.4) + 0.16 * ridge).multiply(size);
    if (top !== undefined && v.y > top) {
      const clear = seat ? clamp((Math.hypot(v.x - seat.x, v.z - seat.y) - 0.75) / 0.8, 0, 1) : 1;
      v.y = top + (v.y - top) * 0.05 + clear * (0.05 + 0.14 * n(v.x * 2.3, 5, v.z * 2.3));
    }
    if (spire) { const k = clamp((v.y + size.y) / (2 * size.y), 0, 1); v.x *= 1 - spire * k * k; v.z *= 1 - spire * k * k; }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const nr = geo.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  const a = new THREE.Color(tones[0]), b = new THREE.Color(tones[1]), c = new THREE.Color(tones[2]), o = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = clamp(0.5 + 1.1 * n(pos.getX(i) * 1.7, pos.getY(i) * 1.7, pos.getZ(i) * 1.7) + 0.35 * n(pos.getX(i) * 6, pos.getY(i) * 6, pos.getZ(i) * 6), 0, 1);
    o.copy(a).lerp(b, t);
    const up = nr.getY(i);
    if (up > 0.55) o.lerp(c, (up - 0.55) * 1.4 * (0.4 + 0.6 * t));
    col.set([o.r, o.g, o.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0 }));
}

/** A limb segment for the mannequin: a capsule tapering from r1 at a to r2 at b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, mat: THREE.Material) {
  const len = a.distanceTo(b);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const t = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.sin(t) * r1, r1 - Math.cos(t) * r1)); }
  for (let i = 0; i <= 8; i++) { const t = (i / 8) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(t) * r2, len - r2 + Math.sin(t) * r2)); }
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat);
  m.position.copy(a);
  m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
  return m;
}
function egg(c: THREE.Vector3, r: THREE.Vector3, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 22), mat);
  m.position.copy(c);
  m.scale.copy(r);
  return m;
}

/* ───────── the crayon girl ───────── */
/** Three flat tones for cel shading. */
const RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 214, 214, 214, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
/** Wax crayon on paper: short slanted strokes in near shades, with specks of paper showing through. Tiles seamlessly. */
function crayon(hex: string, rough = 1) {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.fillStyle = hex;
  g.fillRect(0, 0, S, S);
  const n = parseInt(hex.slice(1), 16), r0 = n >> 16, g0 = (n >> 8) & 255, b0 = n & 255;
  g.lineCap = 'round';
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * S, y = Math.random() * S, len = 7 + Math.random() * 18, a = -0.8 + (Math.random() - 0.5) * 0.4;
    const k = (Math.random() - 0.5) * 52 * rough;
    g.strokeStyle = `rgb(${r0 + k},${g0 + k},${b0 + k})`;
    g.globalAlpha = 0.22 + Math.random() * 0.36;
    g.lineWidth = 1 + Math.random() * 1.8;
    for (const [dx, dy] of [[0, 0], [-S, 0], [0, S], [-S, S]]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len);
      g.stroke();
    }
  }
  g.globalAlpha = 0.45;
  g.fillStyle = '#fffcf3';
  for (let i = 0; i < 600; i++) g.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 1.2, 1);
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}
const toon = (hex: string, rough = 1) => new THREE.MeshToonMaterial({ map: crayon(hex, rough), gradientMap: RAMP });
/** A drawn outline: the back faces, pushed out a fixed width on screen. */
const OUTLINE = (() => {
  const m = new THREE.MeshBasicMaterial({ color: 0x3a0603, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 inkN = projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0);
      gl_Position.xy += normalize(inkN.xy + 1e-5) * 0.0042 * gl_Position.w;`,
    );
  };
  return m;
})();
function inked<T extends THREE.Mesh>(m: T) {
  m.add(new THREE.Mesh(m.geometry, OUTLINE));
  return m;
}
const ZP = new V(0, 0, 1);
function lathe(pts: number[][], seg: number, mat: THREE.Material, phi0 = 0, phiLen = Math.PI * 2) {
  // LatheGeometry wants the profile bottom-up for outward normals
  return new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), seg, phi0, phiLen), mat);
}
function ring(r: number, tube: number, mat: THREE.Material) {
  return inked(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 40), mat));
}
/** A ribbon bow facing +z. */
function bow(mat: THREE.Material, k = 1) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const loop = inked(egg(new V(0.07 * s, 0.006, 0), new V(0.07, 0.045, 0.026), mat));
    loop.rotation.z = 0.32 * s;
    g.add(loop);
    g.add(inked(limb(new V(0.012 * s, -0.01, 0.006), new V(0.05 * s, -0.095, 0.012), 0.016, 0.012, mat)));
  }
  g.add(inked(egg(new V(0, 0, 0.012), new V(0.03, 0.03, 0.026), mat)));
  g.scale.setScalar(k);
  return g;
}
/** A wax crayon along +y, tip up, in its paper wrapper. */
function crayonStick(r: number, len: number, hex: string, wrapHex: string) {
  const g = new THREE.Group();
  const wax = toon(hex, 0.5), paper = toon(wrapHex, 0.5), ink = toon('#3a0603', 0.3);
  g.add(inked(new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 20), wax)));
  const wrap = inked(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.07, r * 1.07, len * 0.62, 20), paper));
  wrap.position.y = -len * 0.06;
  g.add(wrap);
  for (const y of [0.18, -0.3]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.09, r * 1.09, len * 0.04, 20), ink);
    band.position.y = y * len;
    g.add(band);
  }
  const tip = inked(new THREE.Mesh(new THREE.ConeGeometry(r, len * 0.24, 20), wax));
  tip.position.y = len * 0.62;
  g.add(tip);
  return g;
}

/** A little girl drawn in wax crayon, sitting on the edge with her feet over the drop, facing -z. */
function crayonGirl() {
  const skin = toon('#ffd9c4', 0.45), hair = toon('#2e1913', 0.7), dress = toon('#95bbea'), cream = toon('#fff8e7', 0.5), red = toon('#930500', 0.7);
  hair.side = THREE.DoubleSide;
  const dark = new THREE.MeshBasicMaterial({ color: 0x2b0a08 });
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blush = new THREE.MeshBasicMaterial({ color: 0xff7f86, transparent: true, opacity: 0.5, depthWrite: false });
  const body = new THREE.Group();

  // skirt: a soft bell over the hips, pulled forward over the lap, with a cream frill at the hem
  const bell = inked(lathe([[0, 0.27], [0.1, 0.266], [0.128, 0.225], [0.165, 0.14], [0.205, 0.06], [0.232, 0.018], [0.236, 0]], 40, dress));
  bell.position.set(0, 0, -0.04);
  bell.scale.set(1, 1, 1.3);
  const frill = ring(0.234, 0.017, cream);
  frill.rotation.x = Math.PI / 2;
  frill.position.y = 0.012;
  bell.add(frill);
  body.add(bell);

  // legs: skirt over the thighs, then bare shins, frilly socks and red shoes, swinging from the knee
  const legs: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const hip = new V(0.075 * s, 0.075, -0.03), knee = new V(0.088 * s, 0.085, -0.33), ankle = new V(0.006 * s, -0.29, -0.07);
    body.add(inked(limb(hip, knee, 0.078, 0.066, dress)));
    const shin = new THREE.Group();
    shin.position.copy(knee);
    shin.add(inked(limb(new V(), ankle, 0.046, 0.037, skin)));
    const mid = ankle.clone().multiplyScalar(0.5);
    shin.add(inked(limb(mid, ankle, 0.049, 0.042, cream)));
    const cuff = ring(0.05, 0.012, cream);
    cuff.position.copy(mid);
    cuff.quaternion.setFromUnitVectors(ZP, ankle.clone().normalize());
    shin.add(cuff);
    const shoe = inked(egg(ankle.clone().add(new V(0, -0.028, -0.042)), new V(0.05, 0.04, 0.084), red));
    shoe.rotation.x = 0.28;
    shin.add(shoe);
    body.add(shin);
    legs.push(shin);
  }

  // body: a little forward lean, red sash with a bow at the back, puff sleeves and a cream collar
  const spine = new THREE.Group();
  spine.position.set(0, 0.2, -0.02);
  spine.rotation.x = -0.06;
  body.add(spine);
  const chest = inked(egg(new V(0, 0.12, 0), new V(0.13, 0.15, 0.105), dress));
  spine.add(chest);
  const sash = ring(0.118, 0.019, red);
  sash.rotation.x = Math.PI / 2;
  sash.scale.set(1, 0.86, 1);
  sash.position.y = 0.035;
  spine.add(sash);
  const back = bow(red, 0.62);
  back.position.set(0, 0.04, 0.09);
  spine.add(back);
  for (const s of [-1, 1]) spine.add(inked(egg(new V(0.122 * s, 0.205, 0), new V(0.058, 0.052, 0.058), dress)));
  const collar = ring(0.058, 0.024, cream);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.262;
  spine.add(collar);
  spine.add(inked(limb(new V(0, 0.24, 0), new V(0, 0.31, 0), 0.034, 0.032, skin)));
  const neck = new THREE.Group();
  neck.position.set(0, 0.3, 0);
  spine.add(neck);
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.16; // cancels most of the look-up the animation puts on the neck
  neck.add(tilt);
  const head = new THREE.Group();
  tilt.add(head);

  // head: a big round face, a black bob with blunt bangs, and a red bow on the crown
  const HC = new V(0, 0.165, -0.005), HR = new V(0.19, 0.175, 0.18);
  head.add(inked(egg(HC, HR, skin)));
  const cap = inked(new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.47), hair));
  cap.position.copy(HC).add(new V(0, 0.006, 0.002));
  cap.scale.set(0.205, 0.19, 0.198);
  head.add(cap);
  const bob = inked(lathe([[0.14, 0.3], [0.196, 0.245], [0.21, 0.18], [0.214, 0.11], [0.21, 0.055], [0.198, 0.028], [0.178, 0.034]], 36, hair, Math.PI + 0.95, Math.PI * 2 - 1.9));
  bob.position.set(0, 0, -0.004);
  bob.scale.set(1, 1, 0.97);
  head.add(bob);
  const hb = bow(red, 1);
  hb.position.set(0.05, 0.33, 0.1);
  hb.rotation.set(-0.8, 0.2, 0.25);
  head.add(hb);
  // face: eyes with a glint, rosy cheeks, a small smile
  const onFace = (x: number, y: number, lift = 0) => {
    const nx = x / HR.x, ny = (y - HC.y) / HR.y, nz = -Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const nrm = new V(nx / HR.x, ny / HR.y, nz / HR.z).normalize();
    return { p: new V(x, y, HC.z + nz * HR.z).addScaledVector(nrm, lift), n: nrm };
  };
  for (const s of [-1, 1]) {
    const e = onFace(0.068 * s, 0.148);
    const eye = egg(e.p, new V(0.021, 0.031, 0.012), dark);
    eye.quaternion.setFromUnitVectors(new V(0, 0, -1), e.n);
    head.add(eye);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.0072, 10, 8), shine);
    hl.position.copy(onFace(0.068 * s + 0.007, 0.16, 0.01).p);
    head.add(hl);
    const b = onFace(0.112 * s, 0.112, 0.003);
    const ck = new THREE.Mesh(new THREE.CircleGeometry(0.03, 24), blush);
    ck.position.copy(b.p);
    ck.quaternion.setFromUnitVectors(ZP, b.n);
    ck.scale.y = 0.7;
    head.add(ck);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0042, 6, 16, Math.PI), dark);
  mouth.position.copy(onFace(0, 0.098, 0.004).p);
  mouth.rotation.set(-0.4, 0, Math.PI);
  head.add(mouth);

  // arms: hands resting on her lap, a crayon in the right one
  body.updateMatrixWorld(true);
  for (const s of [-1, 1]) {
    const sh = spine.localToWorld(new V(0.12 * s, 0.2, 0));
    const elbow = new V(0.15 * s, 0.25, -0.08), wrist = new V(0.1 * s, 0.175, -0.2);
    body.add(inked(limb(sh, elbow, 0.034, 0.03, skin)));
    body.add(inked(limb(elbow, wrist, 0.03, 0.027, skin)));
    body.add(inked(egg(wrist.clone().add(new V(-0.006 * s, -0.004, -0.024)), new V(0.031, 0.029, 0.034), skin)));
  }
  const held = crayonStick(0.011, 0.12, '#930500', '#c2382c');
  held.position.set(0.094, 0.19, -0.235);
  held.rotation.set(-1.0, 0, -0.35);
  body.add(held);
  // and a giant one lying beside her on the ledge
  const big = crayonStick(0.05, 0.5, '#95bbea', '#5f8fd0');
  big.rotation.set(0, 0.5, Math.PI / 2);
  big.position.set(0.52, 0.05, 0.22);
  body.add(big);
  return { body, spine, neck, head, chest, chestY: 0.15, legs };
}

function sky() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#cfd3ea');
  gr.addColorStop(0.45, '#e1e8f0');
  gr.addColorStop(0.62, '#f3efea');
  gr.addColorStop(0.8, '#e8ecf1');
  gr.addColorStop(1, '#dce3ec');
  g.fillStyle = gr;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function puff() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255, 255, 255,0.9)');
  r.addColorStop(0.5, 'rgba(255, 255, 255,0.35)');
  r.addColorStop(1, 'rgba(255, 255, 255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The sea of fog: a big plane of drifting fbm cloud, raw sRGB like the sky behind it. */
function fogSea(y: number, opacity: number, scale: number, drift: [number, number], shade: string) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uOpacity: { value: opacity }, uScale: { value: scale }, uDrift: { value: new THREE.Vector2(...drift) },
      uLight: { value: new THREE.Color('#fbf9f6').convertLinearToSRGB() }, uShade: { value: new THREE.Color(shade).convertLinearToSRGB() },
      uFar: { value: new THREE.Color('#efebec').convertLinearToSRGB() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW; varying float vD;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uOpacity, uScale; uniform vec2 uDrift; uniform vec3 uLight, uShade, uFar;
      varying vec3 vW; varying float vD;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
      float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
      void main() {
        vec2 p = vW.xz * uScale + uDrift * uTime;
        float n = fbm(p + 1.6 * fbm(p * 0.45 - uTime * 0.015));
        float d = smoothstep(0.3, 0.78, n);
        vec3 col = mix(uShade, uLight, d);
        col = mix(col, uFar, smoothstep(18.0, 80.0, vD));
        float a = uOpacity * mix(0.45, 1.0, d) * smoothstep(140.0, 70.0, vD);
        gl_FragColor = vec4(col, a);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return { m, mat };
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function wrap(g: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (g.measureText(next).width > max && cur) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '') + '…'; }
  return out;
}

const CW = 760, CH = 464;
function cardTexture(c: Card, logo?: HTMLImageElement | null) {
  const cv = document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d')!;
  roundRect(g, 6, 22, CW - 12, CH - 28, 12);
  g.fillStyle = 'rgba(255, 252, 243,0.66)';
  g.fill();
  g.setLineDash([12, 9]);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(58, 6, 3,0.5)';
  g.stroke();
  g.setLineDash([]);
  // the tag sits on the top border, like a date stamp
  const tag = c.tag.toUpperCase();
  g.font = "500 24px 'IBM Plex Mono', ui-monospace, monospace";
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '3px';
  const tw = g.measureText(tag).width + 30;
  g.fillStyle = '#fffcf3';
  g.fillRect(34, 4, tw, 40);
  g.lineWidth = 2.5;
  g.strokeStyle = '#3a0603';
  g.strokeRect(34, 4, tw, 40);
  g.fillStyle = '#3a0603';
  g.fillText(tag, 48, 32);
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';
  // accent dot and title
  g.fillStyle = c.accent;
  g.beginPath();
  g.arc(CW - 52, 76, 12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3a0603';
  if (logo && logo.naturalWidth) {
    // the organisation's logo on a white plate, in place of its name
    const bx = 40, by = 72, bw = CW - 120, bh = 200;
    roundRect(g, bx, by, bw, bh, 16);
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(58, 6, 3, 0.16)';
    g.stroke();
    const k = Math.min((bw - 56) / logo.naturalWidth, (bh - 40) / logo.naturalHeight, 2.2);
    const w = logo.naturalWidth * k, h = logo.naturalHeight * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(logo, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
    g.font = "500 32px 'DM Sans Variable', system-ui, sans-serif";
    g.fillStyle = 'rgba(58, 6, 3, 0.84)';
    wrap(g, c.line, CW - 110, 2).forEach((l, i) => g.fillText(l, 42, by + bh + 54 + i * 42));
  } else {
    g.font = "700 76px Swash, Georgia, serif";
    const tl = wrap(g, c.title, CW - 110, 2);
    tl.forEach((l, i) => g.fillText(l, 40, 162 + i * 84));
    g.font = "400 32px 'DM Sans Variable', system-ui, sans-serif";
    g.fillStyle = 'rgba(58, 6, 3,0.78)';
    const ll = wrap(g, c.line, CW - 96, tl.length > 1 ? 1 : 2);
    const y0 = 162 + tl.length * 84 + 18;
    ll.forEach((l, i) => g.fillText(l, 42, y0 + i * 42));
  }
  g.font = "500 30px 'IBM Plex Mono', monospace";
  g.fillStyle = '#930500';
  g.fillText('↗', CW - 66, CH - 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ───────── the scene ───────── */
async function lookout(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-look-stage]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('.look__gl')!;
  const cards: Card[] = JSON.parse(root.querySelector('[data-look-cards]')?.textContent || '[]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.background = sky();
  scene.fog = new THREE.FogExp2(0xe8ecf0, 0.017);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);

  scene.add(new THREE.HemisphereLight(0xf0f7ff, 0x6b5b5d, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
  sun.position.set(-4, 6, -10);
  const fill = new THREE.DirectionalLight(0xc9ceff, 0.9);
  fill.position.set(3, 4, 8);
  scene.add(sun, fill);

  // the crag and the far peaks
  const rock = crag(7, new V(1.55, 2.3, 1.75), 24, ['#3f3434', '#6b5852', '#8c7d74'], 1.28, 0, new THREE.Vector2(-0.12, -1.05));
  rock.position.set(0.12, -1.28, 1.05);
  scene.add(rock);
  const side = crag(19, new V(1.1, 1.6, 1.2), 14, ['#3d3436', '#65564f', '#857870']);
  side.position.set(-2.3, -2.3, 1.2);
  scene.add(side);
  const peaks: [number, number, number, number, number][] = [
    [-30, -7, -56, 9, 15], [22, -7, -62, 10, 17], [-7, -8, -84, 13, 16], [46, -7, -86, 12, 14], [-54, -7, -72, 11, 15], [9, -6, -40, 4, 7.5],
  ];
  peaks.forEach(([x, y, z, w, h], i) => {
    const pk = crag(31 + i * 7, new V(w, h, w * 0.8), 10, ['#636c77', '#858e9a', '#afb8c2'], undefined, 0.72);
    pk.position.set(x, y, z);
    scene.add(pk);
  });
  const seaA = fogSea(-2.25, 0.97, 0.085, [0.05, 0.012], '#b9c5d4');
  const seaB = fogSea(-1.55, 0.5, 0.14, [-0.035, 0.02], '#d6dde6');
  seaA.m.renderOrder = -3;
  seaB.m.renderOrder = -2;
  scene.add(seaA.m, seaB.m);
  const puffTex = puff();
  const puffs: { s: THREE.Sprite; x: number; v: number }[] = [];
  const pr = rng(4);
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xffffff, transparent: true, opacity: 0.55 + pr() * 0.3, depthWrite: false }));
    const x = (pr() * 2 - 1) * 26;
    s.position.set(x, -1.9 + pr() * 1.1, -4 - pr() * 26);
    s.scale.set(6 + pr() * 9, 2 + pr() * 2.5, 1);
    s.renderOrder = -1;
    scene.add(s);
    puffs.push({ s, x, v: (pr() - 0.5) * 0.25 });
  }

  // the crayon girl on the ledge
  const fig = crayonGirl();
  fig.body.position.set(0, 0.0, 0);
  scene.add(fig.body);

  // the cards on an arc around the girl's head
  const P = new V(0, 0.75, 0);
  const R = 9;
  const COLS = 6, STEP = 0.345;
  const rows = [3.7, 1.9, 0.1];
  const loadImg = (src?: string) => (src ? new Promise<HTMLImageElement | null>((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); setTimeout(() => res(null), 4000); im.src = src; }) : Promise.resolve(null));
  const logosP = Promise.all(cards.map((c) => loadImg(c.logo)));
  await Promise.race([
    Promise.all([
      document.fonts.load('700 76px Swash'),
      document.fonts.load("400 32px 'DM Sans Variable'"),
      document.fonts.load("500 24px 'IBM Plex Mono'"),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});
  const logoImgs = await logosP;
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const cardGeo = new THREE.PlaneGeometry(2.92, 2.92 * (CH / CW));
  const edgeGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(2.86, 2.86 * (CH / CW) - 0.08));
  type CardMesh = { m: THREE.Mesh; edge: THREE.LineSegments; i: number; theta: number; y: number; base: THREE.Vector3; lift: number };
  const cms: CardMesh[] = cards.slice(0, COLS * rows.length).map((c, i) => {
    const col = i % COLS, row = Math.floor(i / COLS);
    const theta = (col - (COLS - 1) / 2) * STEP;
    const tex = cardTexture(c, logoImgs[cards.indexOf(c)]);
    tex.anisotropy = aniso;
    const m = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false }));
    const base = new V(P.x + Math.sin(theta) * R, rows[row], P.z - Math.cos(theta) * R);
    m.position.copy(base);
    m.lookAt(P.x, rows[row], P.z);
    m.userData.i = i;
    const edge = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x3a0603, transparent: true, opacity: 0, toneMapped: false }));
    edge.position.z = 0.002;
    edge.position.y = -0.04;
    m.add(edge);
    scene.add(m);
    return { m, edge, i, theta, y: rows[row], base, lift: 0 };
  });

  /* panel */
  const panel = root.querySelector<HTMLElement>('[data-look-panel]')!;
  const fill$ = (sel: string, text: string) => { const el = panel.querySelector<HTMLElement>(sel); if (el) el.textContent = text; };
  let open = -1;
  function openCard(i: number) {
    const c = cards[i];
    if (!c) return;
    open = i;
    fill$('[data-look-tag]', c.tag);
    fill$('[data-look-title]', c.title);
    const lg = panel.querySelector<HTMLImageElement>('[data-look-logo]');
    if (lg) { lg.hidden = !c.logo; if (c.logo) { lg.src = c.logo; lg.alt = c.title; } }
    fill$('[data-look-line]', c.line);
    fill$('[data-look-desc]', c.desc);
    fill$('[data-look-note]', c.note ?? '');
    const links = panel.querySelector<HTMLElement>('[data-look-links]')!;
    links.replaceChildren(...c.links.map((l) => { const a = document.createElement('a'); a.href = l.href; a.textContent = `${l.label} →`; return a; }));
    panel.hidden = false;
    yawTarget = clamp(cms[i].theta, -yawMax, yawMax);
    panel.querySelector<HTMLElement>('[data-look-close]')?.focus({ preventScroll: true });
  }
  function closeCard() {
    if (open < 0) return;
    open = -1;
    panel.hidden = true;
    stage.focus({ preventScroll: true });
  }
  panel.querySelector('[data-look-close]')?.addEventListener('click', closeCard);
  panel.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeCard();
    if (e.target !== stage) return;
    if (e.key === 'ArrowLeft') { yawTarget = clamp(yawTarget - STEP, -yawMax, yawMax); e.preventDefault(); }
    if (e.key === 'ArrowRight') { yawTarget = clamp(yawTarget + STEP, -yawMax, yawMax); e.preventDefault(); }
    if (e.key === 'Enter') {
      const col = clamp(Math.round(yawTarget / STEP + (COLS - 1) / 2), 0, COLS - 1);
      openCard(COLS + col);
    }
  });

  /* input: drag to pan, hover to look, tap to open */
  let yaw = 0, yawTarget = 0, yawMax = 0.6, vel = 0;
  let dragging = false, downX = 0, downY = 0, lastX = 0, downAt = 0, moved = 0;
  let hover = -1;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(cms.map((c) => c.m), false)[0];
    return hit ? (hit.object.userData.i as number) : -1;
  };
  stage.addEventListener('pointerdown', (e) => {
    dragging = true; moved = 0; downX = lastX = e.clientX; downY = e.clientY; downAt = performance.now(); vel = 0;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
      const k = 1.9 / Math.max(stage.clientWidth, 1);
      yawTarget = clamp(yawTarget - dx * k, -yawMax - 0.08, yawMax + 0.08);
      vel = -dx * k;
    } else if (e.pointerType === 'mouse') {
      hover = pick(e.clientX, e.clientY);
      stage.classList.toggle('is-hover', hover >= 0);
    }
  });
  const up = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (moved < 7 && performance.now() - downAt < 500) {
      const i = pick(e.clientX, e.clientY);
      if (i >= 0) openCard(i); else closeCard();
    } else {
      yawTarget = clamp(yawTarget + vel * 8, -yawMax, yawMax);
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', () => (dragging = false));
  stage.addEventListener('pointerleave', () => { if (!dragging) { hover = -1; stage.classList.remove('is-hover'); } });
  stage.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    yawTarget = clamp(yawTarget + e.deltaX * 0.0016, -yawMax, yawMax);
    e.preventDefault();
  }, { passive: false });

  /* frame */
  let W = 0, H = 0;
  const camPos = new V(), look = new V(), tmp = new V();
  const timer = new THREE.Timer();
  timer.connect(document);
  let headYaw = 0, headPitch = 0, framed = false;
  function frame() {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const t = reduce ? 0 : timer.getElapsed();
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w !== W || h !== H) {
      W = w; H = h;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = W / H < 0.8 ? 36 : W / H < 1.2 ? 40 : 38;
      camera.updateProjectionMatrix();
      const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      yawMax = Math.max(0.15, ((COLS - 1) / 2) * STEP - hHalf * 0.62);
      // on a phone, start centred on a column rather than on the gap between two
      if (!framed && W / H < 0.8) yaw = yawTarget = -STEP / 2;
      framed = true;
    }
    if (!dragging) yawTarget = clamp(yawTarget, -yawMax, yawMax);
    yaw = damp(yaw, yawTarget, reduce ? 30 : 4, dt);
    const near = open >= 0 ? 0.84 : 1;
    const back = W / H < 0.8 ? 6.6 : 5.6;
    camPos.set(0.3, 1.1, back * near).applyAxisAngle(Y, -yaw).add(P);
    look.set(0, 0.25, -R).applyAxisAngle(Y, -yaw).add(P);
    camera.position.copy(camPos);
    camera.lookAt(look);

    // cards: the hovered or open one leans in
    cms.forEach((c) => {
      const on = c.i === hover || c.i === open;
      c.lift = damp(c.lift, on ? 1 : 0, 8, dt);
      tmp.copy(P).setY(c.y).sub(c.base).normalize().multiplyScalar(c.lift * 0.55);
      c.m.position.copy(c.base).add(tmp);
      c.m.position.y += Math.sin(t * 0.6 + c.i * 1.3) * 0.04;
      (c.edge.material as THREE.LineBasicMaterial).opacity = c.lift * 0.9;
    });
    // she looks at what you look at
    const focus = open >= 0 ? cms[open] : hover >= 0 ? cms[hover] : null;
    const wantYaw = focus ? focus.theta : yaw * 0.9;
    const wantPitch = focus ? Math.atan2(focus.y - 1.3, R) : 0.12;
    headYaw = damp(headYaw, clamp(wantYaw, -0.75, 0.75), 3, dt);
    headPitch = damp(headPitch, clamp(wantPitch, -0.25, 0.35), 3, dt);
    fig.neck.rotation.set(0.2 + headPitch * 0.4, -headYaw * 0.45, 0);
    fig.head.rotation.set(headPitch * 0.6, -headYaw * 0.55, 0);
    fig.spine.rotation.y = -headYaw * 0.12;
    fig.chest.scale.y = fig.chestY * (1 + Math.sin(t * 1.6) * 0.02);
    fig.legs[1].rotation.x = Math.sin(t * 1.7) * 0.24;
    fig.legs[0].rotation.x = Math.sin(t * 1.7 + 2.4) * 0.2;

    seaA.mat.uniforms.uTime.value = t;
    seaB.mat.uniforms.uTime.value = t;
    puffs.forEach((p, i) => { p.s.position.x = p.x + Math.sin(t * 0.05 + i) * 3 + t * p.v; });
    renderer.render(scene, camera);
  }

  let running = false;
  new IntersectionObserver((es) => {
    const on = es.some((e) => e.isIntersecting);
    if (on === running) return;
    running = on;
    renderer.setAnimationLoop(on ? frame : null);
  }).observe(stage);
}
