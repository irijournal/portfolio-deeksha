/**
 * The lookout, after Caspar David Friedrich's "Wanderer above the Sea of Fog" (c. 1818): the wanderer stands on
 * his summit with his back to us and looks out over the mist at a floating grid of cards (services, concept
 * brands, free tools). Drag (or arrow keys) to pan round the arc; hover a card and he turns his head to it;
 * tap to open the card's panel. The sky and far mountains are the painting itself (the figure painted out),
 * wrapped on a cylinder; the wanderer is a crayon cartoon (toon shading, wax texture, ink outline), his rock
 * dressed in the painting's own brushwork; the stacks and the fog are three.js too.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { breathe, lite, steady } from '../lib/smooth';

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
function crag(seed: number, size: THREE.Vector3, detail: number, tones: [string, string, string], top?: number, spire = 0, seat?: THREE.Vector2, map?: THREE.Texture) {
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
  if (map) boxUV(geo, 0.55);
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.96, metalness: 0, map: map ?? null }));
}

/** A limb segment for the figure: a capsule tapering from r1 at a to r2 at b. */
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

/** Box-projected UVs per face, so a painted texture wraps a displaced rock without stretching. */
function boxUV(geo: THREE.BufferGeometry, k: number) {
  const p = geo.attributes.position, uv = geo.attributes.uv as THREE.BufferAttribute;
  const a = new V(), b = new V(), c = new V(), n = new V(), e = new V();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    n.copy(b).sub(a).cross(e.copy(c).sub(a));
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((v, j) => {
      const [u, w] = ax >= ay && ax >= az ? [v.z, v.y] : ay >= az ? [v.x, v.z] : [v.x, v.y];
      uv.setXY(i + j, u * k, w * k);
    });
  }
  uv.needsUpdate = true;
}

/** A soft dark blot for a contact shadow. */
function blot() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(18,14,12,0.6)');
  r.addColorStop(0.55, 'rgba(18,14,12,0.25)');
  r.addColorStop(1, 'rgba(18,14,12,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ───────── the wanderer, drawn in crayon ───────── */
/** Three flat tones for cel shading. */
const RAMP = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 212, 212, 212, 255, 255, 255, 255, 255]), 3, 1);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
/** Wax crayon on paper: short slanted strokes in near shades, specks of paper showing through. Tiles seamlessly. */
function crayon(hex: string, rough = 1) {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d')!;
  g.fillStyle = hex;
  g.fillRect(0, 0, S, S);
  const n = parseInt(hex.slice(1), 16), r0 = n >> 16, g0 = (n >> 8) & 255, b0 = n & 255;
  const rr = rng(n % 9973 + 7);
  g.lineCap = 'round';
  for (let i = 0; i < 1100; i++) {
    const x = rr() * S, y = rr() * S, len = 7 + rr() * 18, ang = -0.8 + (rr() - 0.5) * 0.4;
    const k = (rr() - 0.5) * 52 * rough;
    g.strokeStyle = `rgb(${r0 + k},${g0 + k},${b0 + k})`;
    g.globalAlpha = 0.22 + rr() * 0.36;
    g.lineWidth = 1 + rr() * 1.8;
    for (const [dx, dy] of [[0, 0], [-S, 0], [0, S], [-S, S]]) {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx + Math.cos(ang) * len, y + dy + Math.sin(ang) * len);
      g.stroke();
    }
  }
  g.globalAlpha = 0.4;
  g.fillStyle = '#fffcf3';
  for (let i = 0; i < 600; i++) g.fillRect(rr() * S, rr() * S, 1 + rr() * 1.2, 1);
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
  const m = new THREE.MeshBasicMaterial({ color: 0x1e1c24, side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      vec4 inkN = projectionMatrix * vec4(normalize(normalMatrix * normal), 0.0);
      gl_Position.xy += normalize(inkN.xy + 1e-5) * 0.0045 * gl_Position.w;`,
    );
  };
  return m;
})();
function inked<T extends THREE.Mesh>(m: T) {
  m.add(new THREE.Mesh(m.geometry, OUTLINE));
  return m;
}
/** A smooth-normalled copy of a faceted mesh, for its ink outline (faceted normals would crack the outline apart). */
function hullOf(geo: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry().setAttribute('position', geo.attributes.position.clone());
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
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


type Leg = { hipG: THREE.Group; kneeG: THREE.Group; ankleG: THREE.Group; hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; side: number };
const QI = new THREE.Quaternion(), XAX = new V(1, 0, 0);
const _u = new V(), _p = new V(), _k = new V(), _a = new V(), _t = new V(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qf = new THREE.Quaternion();
/** Bends a leg so its ankle lands on A (body space), with the foot tipped up onto its toes by `pitch`; w blends from the standing-on-the-rock pose. */
function poseLeg(L: Leg, A: THREE.Vector3, pitch: number, w: number) {
  if (w <= 0.001) { L.hipG.quaternion.identity(); L.kneeG.quaternion.identity(); L.ankleG.quaternion.identity(); return; }
  const L1 = L.hip.distanceTo(L.knee), L2 = L.knee.distanceTo(L.ankle);
  _u.copy(A).sub(L.hip);
  const d = clamp(_u.length(), Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  _u.normalize();
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  _p.set(0.15 * L.side, 0, -1);
  _p.addScaledVector(_u, -_p.dot(_u)).normalize(); // knees bend forward, a touch outward
  _k.copy(L.hip).addScaledVector(_u, a).addScaledVector(_p, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
  _q1.setFromUnitVectors(_t.copy(L.knee).sub(L.hip).normalize(), _a.copy(_k).sub(L.hip).normalize());
  _a.copy(L.hip).addScaledVector(_u, d).sub(_k).normalize().applyQuaternion(_q3.copy(_q1).invert());
  _q2.setFromUnitVectors(_t.copy(L.ankle).sub(L.knee).normalize(), _a);
  _q3.copy(_q1).multiply(_q2).invert().multiply(_qf.setFromAxisAngle(XAX, -pitch));
  L.hipG.quaternion.slerpQuaternions(QI, _q1, w);
  L.kneeG.quaternion.slerpQuaternions(QI, _q2, w);
  L.ankleG.quaternion.slerpQuaternions(QI, _q3, w);
}
const ss = (a: number, b: number, s: number) => { const f = clamp((s - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
const lin = (a: number, b: number, s: number) => clamp((s - a) / (b - a), 0, 1);
/** Up on the toes by angle p: how far the ankle rises and slides forward so the toe stays put. */
const toeUp = (p: number) => [-0.071 + 0.071 * Math.cos(p) + 0.17 * Math.sin(p), -0.17 - 0.071 * Math.sin(p) + 0.17 * Math.cos(p)] as const;
type Foot = { x: number; y: number; z: number; p: number };
type Pose = { w: number; yaw: number; x: number; z: number; lift: number; lean: number; arch: number; R: Foot; L: Foot; wave: number; tilt: number; say: boolean };
const DANCE = 15.6;
/**
 * The little show, s seconds in: he steps down off his rock, turns round to us, waves and asks his question,
 * then dances: a moonwalk, a double spin, a toe stand, a kick with a hip freeze, a lean far past falling over,
 * a sideglide back to the middle and a slide round in a circle, then turns to the view again.
 */
function choreo(s: number, o: Pose) {
  const PI = Math.PI, E = DANCE;
  const u = lin(12.9, 14.5, s), r = 0.36 / (2 * PI); // the circle slide: once round, gliding backwards
  const kick = ss(7.8, 7.95, s) * (1 - ss(8.05, 8.3, s));
  const hip = ss(8.3, 8.38, s) * (1 - ss(8.75, 8.9, s));
  const lean = ss(9, 9.5, s) * (1 - ss(10, 10.4, s));
  o.w = ss(0, 0.35, s) * (1 - ss(E - 0.45, E, s));
  o.yaw = PI * ss(0.35, 1.15, s) - (PI / 2) * ss(3.75, 4.2, s) + 4 * PI * (1 - (1 - lin(6, 6.7, s)) ** 3)
    + (PI / 2) * ss(10.4, 10.8, s) - 2 * PI * u - PI * ss(14.7, 15.4, s);
  o.x = 0.06 * ss(3.75, 4.2, s) + 0.36 * lin(4.2, 6, s) - 0.42 * lin(10.8, 12.6, s) - 0.04 * hip + r * (1 - Math.cos(2 * PI * u));
  o.z = -0.06 * ss(0.2, 1, s) * (1 - ss(E - 0.7, E - 0.1, s)) - r * Math.sin(2 * PI * u);
  o.lift = 0.045 * Math.sin(PI * lin(0.35, 1.15, s)) + 0.05 * Math.sin(PI * lin(6, 6.7, s));
  o.lean = 0.08 * kick - 0.72 * lean; // pivots on his heels; the feet tip the other way so the soles stay on the rock
  o.arch = 0.2 * hip;
  o.R.x = 0.105; o.R.y = 0.09; o.R.z = 0.04 * hip; o.R.p = -0.72 * lean;
  o.L.x = -0.105; o.L.y = 0.09; o.L.z = 0.04 * hip; o.L.p = -0.72 * lean;
  // moonwalk: one foot flat and sliding back, the other up on its toes, swapping every 0.6 s
  if (s > 3.75 && s < 6.3) {
    if (s < 4.2) { const g = ss(3.75, 4.2, s); o.R.z = -0.06 * g; o.L.z = 0.06 * g; o.L.p = 0.6 * g; }
    else if (s < 6) {
      const q = (s - 4.2) / 0.6, k = Math.floor(q), f = q - k;
      const [slide, tip] = k % 2 ? [o.L, o.R] : [o.R, o.L];
      slide.z = -0.06 + 0.12 * f; slide.p = k ? 0.6 * (1 - ss(0, 0.3, f)) : 0;
      tip.z = 0.06 - 0.12 * f; tip.p = k ? 0.6 * ss(0, 0.3, f) : 0.6;
    } else { const g = 1 - ss(6, 6.3, s); o.R.z = 0.06 * g; o.L.z = -0.06 * g; o.L.p = 0.6 * g; }
  }
  // the toe stand
  const up = 0.65 * ss(6.7, 6.9, s) * (1 - ss(7.4, 7.7, s));
  if (up > 0) { const [dy, dz] = toeUp(up); o.lift += dy; o.R.p = o.L.p = up; o.R.z += dz; o.L.z += dz; o.R.y = o.L.y = 0.09; }
  // the kick: the near leg snaps out, toe pointed, and back
  if (kick > 0) { o.L.y += 0.53 * kick; o.L.z -= 0.68 * kick; o.L.p = 0.6 * kick; }
  // sideglide, facing us: one foot slides out flat while the other rides its toes, then they swap
  if (s > 10.5 && s < 12.9) {
    if (s < 10.8) o.L.p = 0.55 * ss(10.5, 10.8, s);
    else if (s < 12.6) {
      const q = (s - 10.8) / 0.6, k = Math.floor(q), f = q - k, d = 0.14 * (k % 2 ? 1 - f : f);
      o.R.x = 0.105 + d; o.L.x = -0.105 - d;
      const [slide, tip] = k % 2 ? [o.L, o.R] : [o.R, o.L];
      tip.p = 0.55 * (k ? ss(0, 0.25, f) : 1); slide.p = k ? 0.55 * (1 - ss(0, 0.25, f)) : 0;
    } else { const g = 1 - ss(12.6, 12.9, s); o.R.x = 0.105 + 0.14 * g; o.L.x = -0.105 - 0.14 * g; o.L.p = 0.55 * g; }
  }
  // circle slide: the moonwalk again, turning as he goes
  if (s > 12.9 && s < 14.7) {
    const g = ss(12.9, 13.05, s) * (1 - ss(14.45, 14.7, s)), a = 0.045;
    const q = Math.min((s - 12.9) / 0.4, 3.999), k = Math.floor(q), f = q - k;
    const [slide, tip] = k % 2 ? [o.L, o.R] : [o.R, o.L];
    slide.z = (-a + 2 * a * f) * g; slide.p = k ? 0.6 * (1 - ss(0, 0.3, f)) * g : 0;
    tip.z = (a - 2 * a * f) * g; tip.p = (k ? 0.6 * ss(0, 0.3, f) : 0.6) * g;
  }
  // the tip-toe foot keeps its toe on the ground while the heel is up
  for (const F of [o.R, o.L]) if (F.p > 0 && up === 0) { const [dy, dz] = toeUp(F.p); F.y += dy; F.z += dz; }
  o.wave = ss(1.2, 1.55, s) * (1 - ss(3.35, 3.75, s));
  o.tilt = 0.13 * ss(1.3, 1.6, s) * (1 - ss(3.4, 3.7, s)) + 0.12 * hip;
  o.say = s > 1.3 && s < 3.9;
}

/**
 * The crayon girl, standing where Friedrich put his wanderer: back to us on the summit in a cornflower dress
 * with a red sash, a black bob with a red bow, cream tights and red shoes, one foot up on a rock and a giant
 * crayon for a walking stick. Hip, knee and ankle are joints, so she can turn round and dance.
 */
function girl() {
  const dress = toon('#95bbea'), tights = toon('#fff8e7', 0.5), red = toon('#930500', 0.6);
  const skin = toon('#ffd9c4', 0.45), cream = toon('#fff8e7', 0.4), hairM = toon('#2e1913', 0.7);
  hairM.side = THREE.DoubleSide;
  const body = new THREE.Group();
  const put = <T extends THREE.Mesh>(parent: THREE.Object3D, m: T) => (parent.add(inked(m)), m);
  const lath = (pts: number[][], mat: THREE.Material, depth = 0.7, seg = 36) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), mat);
    m.scale.z = depth;
    return m;
  };

  // legs: weight on the right, left shoe up on a rock; hip, knee and ankle are joints, so she can dance
  const leg = (hip: THREE.Vector3, knee: THREE.Vector3, ankle: THREE.Vector3, toe: number, side: number): Leg => {
    const hipG = new THREE.Group(), kneeG = new THREE.Group(), ankleG = new THREE.Group();
    hipG.position.copy(hip);
    kneeG.position.copy(knee).sub(hip);
    ankleG.position.copy(ankle).sub(knee);
    body.add(hipG);
    hipG.add(kneeG);
    kneeG.add(ankleG);
    put(hipG, limb(new V(), kneeG.position, 0.088, 0.07, tights));
    put(kneeG, egg(new V(), new V(0.069, 0.069, 0.069), tights));
    put(kneeG, limb(new V(), ankleG.position, 0.064, 0.05, tights));
    put(ankleG, egg(new V(0, -0.03, -0.07), new V(0.058, 0.05, 0.125), red)).rotation.y = toe;
    return { hipG, kneeG, ankleG, hip: hip.clone(), knee: knee.clone(), ankle: ankle.clone(), side };
  };
  const legR = leg(new V(0.095, 0.95, 0), new V(0.115, 0.5, 0.012), new V(0.125, 0.09, 0.03), -0.12, 1);
  const legL = leg(new V(-0.095, 0.95, 0), new V(-0.215, 0.6, -0.1), new V(-0.3, 0.34, -0.04), 0.35, -1);

  const spine = new THREE.Group();
  body.add(spine);
  // the dress: a bell skirt from the waist to just above the knee, with a cream frill at the hem
  const skirt = new THREE.Group();
  skirt.position.y = 1.04;
  spine.add(skirt);
  put(skirt, lath([[0.335, 0.56], [0.318, 0.64], [0.272, 0.8], [0.214, 0.95], [0.172, 1.06]], dress, 0.8)).position.y = -1.04;
  const frill = ring(0.333, 0.018, cream);
  frill.rotation.x = Math.PI / 2;
  frill.scale.set(1, 0.8, 1);
  frill.position.y = 0.565 - 1.04;
  skirt.add(frill);
  // bodice, a red sash with a bow at the back, and a cream collar
  const chest = new THREE.Group();
  spine.add(chest);
  put(chest, lath([[0.166, 1.0], [0.168, 1.08], [0.184, 1.2], [0.208, 1.31], [0.232, 1.39], [0.23, 1.45], [0.196, 1.505], [0.135, 1.54], [0.08, 1.56]], dress, 0.7));
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.024, 8, 48), red);
  sash.rotation.x = Math.PI / 2;
  sash.scale.y = 0.7;
  sash.position.y = 1.045;
  chest.add(inked(sash));
  const back = bow(red, 1.35);
  back.position.set(0, 1.05, 0.13);
  back.rotation.y = Math.PI;
  chest.add(back);
  put(chest, lath([[0.09, 1.52], [0.094, 1.585], [0.088, 1.625]], skin, 0.9, 24));
  const collar = ring(0.085, 0.022, cream);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.55;
  chest.add(collar);
  // arms: puff sleeves; the right hand on her crayon, the left hanging
  const arm = (sh: THREE.Vector3, el: THREE.Vector3, wr: THREE.Vector3, hand: THREE.Vector3) => {
    put(spine, egg(sh, new V(0.09, 0.082, 0.09), dress));
    put(spine, limb(sh, el, 0.058, 0.05, skin));
    put(spine, egg(el, new V(0.05, 0.05, 0.05), skin));
    put(spine, limb(el, wr, 0.05, 0.043, skin));
    put(spine, egg(hand, new V(0.04, 0.05, 0.034), skin));
  };
  arm(new V(0.2, 1.41, 0), new V(0.365, 1.19, 0.05), new V(0.228, 1.02, 0.02), new V(0.214, 0.985, 0));
  // the left arm hangs free on two joints, so it can go up to her head when somebody pokes it
  const LS = new V(-0.2, 1.41, 0), LE = new V(-0.27, 1.165, -0.02), LW = new V(-0.222, 0.935, -0.07), LH = new V(-0.214, 0.888, -0.09);
  const shoulder = new THREE.Group(), elbow = new THREE.Group();
  shoulder.position.copy(LS);
  elbow.position.copy(LE).sub(LS);
  spine.add(shoulder);
  shoulder.add(elbow);
  put(shoulder, egg(new V(), new V(0.09, 0.082, 0.09), dress));
  put(shoulder, limb(new V(), elbow.position, 0.058, 0.05, skin));
  put(elbow, egg(new V(), new V(0.05, 0.05, 0.05), skin));
  put(elbow, limb(new V(), LW.clone().sub(LE), 0.05, 0.043, skin));
  put(elbow, egg(LH.clone().sub(LE), new V(0.04, 0.05, 0.034), skin));
  // arm poses (two-bone IK, worked out once): the palm on the back of her head, and a wave beside it
  const armPose = (palm: THREE.Vector3, pole: THREE.Vector3) => {
    const L1 = LS.distanceTo(LE), L2 = LE.distanceTo(LH);
    const u = palm.clone().sub(LS), d = Math.min(u.length(), L1 + L2 - 1e-3);
    u.normalize();
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
    const E = LS.clone().addScaledVector(u, a).addScaledVector(p, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
    const qS = new THREE.Quaternion().setFromUnitVectors(LE.clone().sub(LS).normalize(), E.clone().sub(LS).normalize());
    const qE = new THREE.Quaternion().setFromUnitVectors(LH.clone().sub(LE).normalize(), palm.clone().sub(E).normalize().applyQuaternion(qS.clone().invert()));
    return [qS, qE] as const;
  };
  const palm = new V(-0.1, 1.87, 0.15);
  const [reachS, reachE] = armPose(palm, new V(-1, -0.2, 0.3));
  const [waveS, waveE] = armPose(new V(-0.37, 1.84, -0.07), new V(-1, -0.8, 0.1));
  const waveAxis = new V(0, 0, 1).applyQuaternion(waveS.clone().invert());
  const rubAxis = palm.clone().sub(new V(-0.012, 1.79, 0.03)).normalize();
  // a giant crayon for a walking stick, tip down on the rock
  const top = new V(0.216, 1.025, -0.012), foot = new V(0.4, 0.0, -0.13), dir = foot.clone().sub(top).normalize();
  const clen = top.distanceTo(foot) / 1.24;
  const stick = crayonStick(0.03, clen, '#930500', '#fff8e7');
  stick.quaternion.setFromUnitVectors(Y, dir);
  stick.position.copy(top).lerp(foot, 0.5).addScaledVector(dir, -0.12 * clen);
  body.add(stick);

  // neck and head: a touch bigger than life, as cartoons are
  const neck = new THREE.Group();
  neck.position.set(0, 1.56, 0);
  spine.add(neck);
  put(neck, limb(new V(0, -0.04, 0), new V(0, 0.08, -0.005), 0.055, 0.05, skin));
  const head = new THREE.Group();
  head.position.y = 0.065;
  neck.add(head);
  put(head, egg(new V(0, 0.13, -0.01), new V(0.135, 0.15, 0.138), skin));
  // a face, for when she turns round: big dot eyes with a shine, rosy cheeks, a button nose and a small smile
  const ink = toon('#2b0a08', 0.3), rosy = toon('#ff9aa2', 0.6), shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const eyes: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.052 * s, 0.128, -0.134);
    eye.add(egg(new V(), new V(0.019, 0.028, 0.012), ink), egg(new V(0.007, 0.01, -0.011), new V(0.006, 0.006, 0.003), shine));
    head.add(eye);
    eyes.push(eye);
    head.add(egg(new V(0.086 * s, 0.086, -0.115), new V(0.027, 0.016, 0.01), rosy));
  }
  put(head, egg(new V(0, 0.1, -0.148), new V(0.016, 0.014, 0.013), skin));
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 6, 18, Math.PI), ink);
  smile.rotation.set(-0.35, 0, Math.PI);
  smile.position.set(0, 0.072, -0.134);
  head.add(smile);
  // hair: a black bob with blunt bangs and a red bow on the crown
  const hair = new THREE.Group();
  hair.position.set(0, -0.012, -0.006);
  hair.scale.set(0.71, 0.86, 0.77);
  head.add(hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), hairM);
  cap.position.set(0, 0.171, -0.003);
  cap.scale.set(0.205, 0.19, 0.198);
  put(hair, cap);
  const bob = lathe([[0.14, 0.3], [0.196, 0.245], [0.21, 0.18], [0.214, 0.11], [0.21, 0.055], [0.198, 0.028], [0.178, 0.034]], 36, hairM, Math.PI + 0.95, Math.PI * 2 - 1.9);
  bob.position.set(0, 0, -0.004);
  bob.scale.set(1, 1, 0.97);
  put(hair, bob);
  const hb = bow(red, 1);
  hb.position.set(0.05, 0.33, 0.1);
  hb.rotation.set(-0.8, 0.2, 0.25);
  hair.add(hb);
  const tufts: THREE.Group[] = [];
  return { body, spine, neck, head, chest, hair, skirt, tufts, shoulder, elbow, reachS, reachE, rubAxis, waveS, waveE, waveAxis, legR, legL, eyes };
}

function sky() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#b6c2d3');
  gr.addColorStop(0.45, '#c6ccdc');
  gr.addColorStop(0.62, '#cfd1da');
  gr.addColorStop(0.8, '#c3c6ce');
  gr.addColorStop(1, '#b9bdc6');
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
  r.addColorStop(0, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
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
      uLight: { value: new THREE.Color('#eceef2').convertLinearToSRGB() }, uShade: { value: new THREE.Color(shade).convertLinearToSRGB() },
      uFar: { value: new THREE.Color('#cdd1d9').convertLinearToSRGB() },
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
  g.fillStyle = '#fffcf3';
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
  const dpr = Math.min(window.devicePixelRatio, lite() ? 1 : matchMedia('(max-width: 760px)').matches ? 1.4 : 1.6);
  renderer.setPixelRatio(dpr);
  const tune = steady(dpr, (d) => renderer.setPixelRatio(d));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  scene.background = sky();
  scene.fog = new THREE.FogExp2(0xc9cdd5, 0.016);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 400);

  scene.add(new THREE.HemisphereLight(0xe2e8f2, 0x564a40, 1.55));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.4);
  sun.position.set(-4, 6, -10);
  const fill = new THREE.DirectionalLight(0xd3dbe8, 0.85);
  fill.position.set(3, 4, 8);
  scene.add(sun, fill);

  // Friedrich's own sky, mountains and far fog (the wanderer painted out), wrapped round the view
  const tl = new THREE.TextureLoader();
  const load = (u?: string) => new Promise<THREE.Texture | null>((res) => (u ? tl.load(u, res, undefined, () => res(null)) : res(null)));
  const [skyTex, rockTex] = await Promise.all([load(root.dataset.lookSky), load(root.dataset.lookRock)]);
  for (const t of [skyTex, rockTex]) if (t) t.colorSpace = THREE.SRGBColorSpace;
  if (rockTex) rockTex.wrapS = rockTex.wrapT = THREE.MirroredRepeatWrapping;
  if (skyTex) {
    skyTex.repeat.x = -1; // seen from inside the cylinder
    skyTex.offset.x = 1;
    const SR = 70, EYE = 1.45, deg = Math.PI / 180, arc = 150 * deg;
    const yTop = EYE + SR * Math.tan(26.1 * deg), yBot = EYE - SR * Math.tan(7.1 * deg);
    const backdrop = new THREE.Mesh(
      new THREE.CylinderGeometry(SR, SR, yTop - yBot, 120, 1, true, Math.PI - arc / 2, arc),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, toneMapped: false }),
    );
    backdrop.position.y = (yTop + yBot) / 2;
    backdrop.renderOrder = -10;
    scene.add(backdrop);
  }

  // the summit: dark sandstone dressed in the painting's rock
  const RT: [string, string, string] = ['#d2c8bb', '#e6dccd', '#fbf1e0'];
  const rockMap = rockTex ?? undefined;
  const rock = crag(7, new V(1.55, 2.3, 1.75), 24, RT, 1.28, 0, new THREE.Vector2(-0.12, -1.05), rockMap);
  rock.position.set(0.12, -1.28, 1.05);
  scene.add(rock);
  rock.updateMatrixWorld();
  const hit = new THREE.Raycaster(new V(0.12, 4, -0.03), new V(0, -1, 0)).intersectObject(rock)[0];
  const ground = hit ? hit.point.y : 0.06;
  await breathe();
  const side = crag(19, new V(1.1, 1.6, 1.2), 14, RT, undefined, 0, undefined, rockMap);
  side.position.set(-2.3, -2.3, 1.2);
  scene.add(side);
  // boulders: one under his left boot, one between his feet, a jagged rim nearer us
  ([[41, -0.31, ground + 0.04, -0.07, 0.24, 0.2, 0.22], [43, -0.02, ground - 0.03, 0.3, 0.22, 0.15, 0.18], [59, 1.25, -0.3, 0.2, 0.42, 0.42, 0.38]] as number[][]).forEach(([sd, x, y, z, w, h, d]) => {
    const b = crag(sd, new V(w, h, d), 6, RT, undefined, 0, undefined, rockMap);
    b.position.set(x, y, z);
    scene.add(b);
  });
  // the near lip of the summit, so the rock fills the foot of the view as it does in the painting
  const lip = crag(81, new V(2.6, 1.3, 1.2), 12, RT, 0.95, 0, undefined, rockMap);
  lip.position.set(0.15, -0.95, 2.4);
  scene.add(lip);
  await breathe();
  // sandstone stacks standing out of the fog, left and right as in the painting, a few pines on the right;
  // a shade darker than the summit, so their sunlit and shaded sides read through the haze
  const FT: [string, string, string] = ['#9a8d7d', '#bcae9a', '#e6dcc9'];
  for (const [x, z, w, h, sp, sd] of [[-6.2, -11, 0.8, 1.9, 0.42, 71], [-7.6, -12.6, 1.0, 2.3, 0.36, 72], [-5.0, -13.4, 0.6, 1.5, 0.5, 73], [-9.8, -14.5, 1.2, 2.0, 0.3, 74],
    [6.6, -15.5, 1.7, 1.5, 0.18, 75], [9.2, -17.4, 1.2, 1.8, 0.3, 76], [4.9, -18.6, 0.9, 1.2, 0.35, 77], [-14, -24, 2.2, 2.8, 0.25, 78], [15, -27, 2.6, 2.6, 0.22, 79]]) {
    const o = crag(sd, new V(w, h, w * 0.85), 8, FT, undefined, sp, undefined, rockMap);
    o.position.set(x, -2.6 + h * 0.35, z);
    o.add(new THREE.Mesh(hullOf(o.geometry), OUTLINE)); // an ink edge, so each stack reads as a solid form in the mist
    scene.add(o);
    await breathe();
  }
  const pine = new THREE.MeshStandardMaterial({ color: 0x3b4136, roughness: 1, flatShading: true });
  const pr0 = rng(9);
  for (let i = 0; i < 7; i++) {
    const hgt = 0.35 + pr0() * 0.35;
    const tr = new THREE.Mesh(new THREE.ConeGeometry(0.1 + pr0() * 0.06, hgt, 6), pine);
    tr.position.set(5.9 + pr0() * 1.5, -0.62 + hgt / 2 + pr0() * 0.1, -15.1 - pr0() * 1.0);
    scene.add(inked(tr));
  }
  const seaA = fogSea(-2.25, 0.97, 0.085, [0.05, 0.012], '#8d95a2');
  const seaB = fogSea(-1.55, 0.5, 0.14, [-0.035, 0.02], '#c4c9d1');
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

  // the wanderer on his summit, with a soft shadow at his feet
  const fig = girl();
  fig.body.position.y = ground;
  scene.add(fig.body);
  const home = fig.body.position.clone();
  fig.body.rotation.order = 'YXZ'; // lean in his own frame, whichever way he faces
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.55), new THREE.MeshBasicMaterial({ map: blot(), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.08, ground + 0.015, -0.05);
  scene.add(shadow);

  // the cards on an arc around the wanderer
  const P = new V(0, 0.35, 0);
  const R = 9;
  const COLS = 6, STEP = 0.345, GAP = 0.36, EYE_Z = 5.6;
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
  type CardMesh = { m: THREE.Mesh; edge: THREE.LineSegments; i: number; theta: number; view: number; y: number; base: THREE.Vector3; lift: number };
  const cms: CardMesh[] = [];
  for (const [i, c] of cards.slice(0, COLS * rows.length).entries()) {
    const col = i % COLS, row = Math.floor(i / COLS);
    // three columns either side, leaving the middle of the view to him and the painting
    const theta = Math.sign(col - (COLS - 1) / 2) * (GAP + (Math.abs(col - (COLS - 1) / 2) - 0.5) * STEP);
    const tex = cardTexture(c, logoImgs[cards.indexOf(c)]);
    tex.anisotropy = aniso;
    renderer.initTexture(tex);
    const m = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.04, toneMapped: false }));
    const base = new V(P.x + Math.sin(theta) * R, rows[row], P.z - Math.cos(theta) * R);
    m.position.copy(base);
    m.lookAt(P.x, rows[row], P.z + EYE_Z);
    m.userData.i = i;
    const edge = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: 0x3a0603, transparent: true, opacity: 0, toneMapped: false }));
    edge.position.z = 0.002;
    edge.position.y = -0.04;
    m.add(edge);
    scene.add(m);
    cms.push({ m, edge, i, theta, view: Math.atan2(base.x - P.x, P.z + EYE_Z - base.z), y: rows[row], base, lift: 0 });
    await breathe();
  }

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
    yawTarget = clamp(cms[i].view, -yawMax, yawMax);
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
      const mid = cms.filter((c) => c.i >= COLS && c.i < 2 * COLS);
      const best = mid.reduce((a, c) => (Math.abs(c.view - yawTarget) < Math.abs(a.view - yawTarget) ? c : a), mid[0]);
      if (best) openCard(best.i);
    }
  });

  /* input: drag to pan, hover to look, tap to open */
  let yaw = 0, yawTarget = 0, yawMax = 0.6, vel = 0;
  let dragging = false, downX = 0, downY = 0, lastX = 0, downAt = 0, moved = 0;
  let hover = -1;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const aim = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };
  const pick = (x: number, y: number) => {
    aim(x, y);
    const hit = ray.intersectObjects(cms.map((c) => c.m), false)[0];
    return hit ? (hit.object.userData.i as number) : -1;
  };
  // poke his head: his hand goes up to it and he says so, three times, quietly
  const skull = new THREE.Sphere(new V(), 0.22), hv = new V();
  const onHead = (x: number, y: number) => {
    aim(x, y);
    fig.head.localToWorld(skull.center.set(0, 0.15, 0.01));
    return ray.ray.intersectsSphere(skull);
  };
  const sec = () => performance.now() / 1000;
  let ouchAt = -9, ouchUntil = -9, armW = 0;
  // tap the rest of him and he turns round to say hello (and shows off a little)
  const torso = [new THREE.Sphere(new V(), 0.24), new THREE.Sphere(new V(), 0.27), new THREE.Sphere(new V(), 0.27)];
  const onBody = (x: number, y: number) => {
    aim(x, y);
    return torso.some((b, i) => (fig.body.localToWorld(b.center.set(0, 0.45 + i * 0.47, 0)), ray.ray.intersectsSphere(b)));
  };
  const say = root.querySelector<HTMLElement>('[data-look-say]');
  let danceAt = -1, sayUntil = -9;
  const pose: Pose = { w: 0, yaw: 0, x: 0, z: 0, lift: 0, lean: 0, arch: 0, R: { x: 0, y: 0, z: 0, p: 0 }, L: { x: 0, y: 0, z: 0, p: 0 }, wave: 0, tilt: 0, say: false };
  function dance() {
    if (danceAt >= 0) return;
    if (reduce) { sayUntil = sec() + 3.2; return; }
    danceAt = sec();
  }
  function ouch() {
    const now = sec();
    if (now - ouchAt < 0.35) return;
    ouchAt = now;
    ouchUntil = now + 1.5;
    fig.head.localToWorld(hv.set(0, 0.24, 0.02));
    const px = H / (2 * camera.position.distanceTo(hv) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    hv.project(camera);
    const x = ((hv.x + 1) / 2) * W, y = ((1 - hv.y) / 2) * H;
    ([[-0.34, 0.08, -12], [0.29, 0.13, 9], [-0.05, 0.3, -4]] as const).forEach(([dx, dy, r], i) => {
      const s = document.createElement('span');
      s.className = 'look__ouch';
      s.textContent = 'ouch!';
      s.setAttribute('aria-hidden', 'true');
      s.style.cssText = `left:${(x + dx * px).toFixed(1)}px;top:${(y - dy * px).toFixed(1)}px;--r:${r}deg;animation-delay:${i * 0.22}s`;
      s.addEventListener('animationend', () => s.remove());
      stage.append(s);
    });
  }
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
      stage.classList.toggle('is-hover', hover >= 0 || onHead(e.clientX, e.clientY) || onBody(e.clientX, e.clientY));
    }
  });
  const up = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (moved < 7 && performance.now() - downAt < 500) {
      if (onHead(e.clientX, e.clientY)) return ouch();
      if (onBody(e.clientX, e.clientY)) return dance();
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
  const Q0 = new THREE.Quaternion(), rubQ = new THREE.Quaternion();
  const timer = new THREE.Timer();
  timer.connect(document);
  let headYaw = 0, headPitch = 0, framed = false;
  function frame() {
    timer.update();
    const raw = Math.min(timer.getDelta(), 0.5), dt = Math.min(raw, 0.05);
    const t = reduce ? 0 : timer.getElapsed(), clock = sec();
    const w = stage.clientWidth, h = stage.clientHeight;
    if (w !== W || h !== H) {
      W = w; H = h;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = W / H < 0.8 ? 36 : W / H < 1.2 ? 40 : 38;
      camera.updateProjectionMatrix();
      const hHalf = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      yawMax = Math.max(0.15, Math.max(...cms.map((c) => Math.abs(c.view))) + 0.2 - hHalf);
      // on a phone, start centred on a column rather than on the gap between two
      framed = true;
    }
    if (!dragging) yawTarget = clamp(yawTarget, -yawMax, yawMax);
    yaw = damp(yaw, yawTarget, reduce ? 30 : 4, dt);
    const near = open >= 0 ? 0.84 : 1;
    const back = W / H < 0.8 ? 6.6 : 5.6;
    camPos.set(0, 1.1, back * near).add(P);
    look.set(0, -0.85, -(R + back * near)).applyAxisAngle(Y, -yaw).add(camPos);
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
    // (unless he's just been poked: then he winces, rubs the spot and lets the hand drop again)
    const sore = clock < ouchUntil;
    // the show: where he stands and how he moves, s seconds in
    const s = danceAt >= 0 ? clock - danceAt : -1;
    if (s >= DANCE) danceAt = -1;
    const show = s >= 0 && s < DANCE;
    if (show) choreo(s, pose);
    const focus = open >= 0 ? cms[open] : hover >= 0 ? cms[hover] : null;
    const wantYaw = sore || show ? 0 : focus ? focus.theta : yaw * 1.6;
    const wantPitch = sore ? -0.16 : show ? -0.04 : focus ? Math.atan2(focus.y - 1.75, R) : 0.04;
    headYaw = damp(headYaw, clamp(wantYaw, -0.75, 0.75), sore ? 9 : 3, dt);
    headPitch = damp(headPitch, clamp(wantPitch, -0.25, 0.35), sore ? 9 : 3, dt);
    const since = clock - ouchAt, jolt = reduce || since < 0 ? 0 : Math.exp(-since * 6);
    fig.neck.rotation.set(headPitch * 0.35, -headYaw * 0.45, 0);
    fig.head.rotation.set(headPitch * 0.5, -headYaw * 0.55, Math.sin(since * 24) * 0.09 * jolt + (show ? pose.tilt : 0));
    fig.spine.rotation.y = -headYaw * 0.06;
    const arch = show ? pose.arch : 0; // the hip freeze: chest back, hips forward, bending at the waist
    fig.spine.rotation.x = arch;
    fig.spine.position.set(0, 0.95 * (1 - Math.cos(arch)) - 0.018 * jolt, -0.95 * Math.sin(arch));
    armW = damp(armW, sore ? 1 : 0, reduce ? 40 : sore ? 11 : 4, raw); // real time, so a slow phone still gets there
    const wv = show ? pose.wave * (1 - armW) : 0;
    fig.shoulder.quaternion.slerpQuaternions(Q0, fig.waveS, wv).slerp(fig.reachS, armW);
    fig.elbow.quaternion.slerpQuaternions(Q0, fig.waveE, wv);
    if (wv > 0.001) fig.elbow.quaternion.premultiply(rubQ.setFromAxisAngle(fig.waveAxis, Math.sin((s - 1.2) * 13.8) * 0.4 * wv));
    fig.elbow.quaternion.slerp(fig.reachE, armW);
    // turning, gliding and the legs under him
    fig.body.rotation.set(show ? pose.lean : 0, show ? pose.yaw : 0, 0);
    fig.body.position.set(home.x + (show ? pose.x : 0), home.y + (show ? pose.lift : 0), home.z + (show ? pose.z : 0));
    const lw = show ? pose.w : 0;
    poseLeg(fig.legR, tmp.set(pose.R.x, pose.R.y, pose.R.z), pose.R.p, lw);
    poseLeg(fig.legL, tmp.set(pose.L.x, pose.L.y, pose.L.z), pose.L.p, lw);
    // he blinks now and then; you only see it once he has turned round
    const blink = clock % 4.3 < 0.13 ? 0.12 : 1;
    fig.eyes.forEach((e) => (e.scale.y = blink));
    // his question, in a speech bubble over his head
    if (say) {
      const on = (show && pose.say) || clock < sayUntil;
      if (say.hidden === on) say.hidden = !on;
      if (on) {
        fig.head.localToWorld(hv.set(0, 0.42, 0)).project(camera);
        say.style.left = `${(((hv.x + 1) / 2) * W).toFixed(1)}px`;
        say.style.top = `${(((1 - hv.y) / 2) * H).toFixed(1)}px`;
      }
    }
    if (!reduce && armW > 0.001) fig.shoulder.quaternion.premultiply(rubQ.setFromAxisAngle(fig.rubAxis, Math.sin(since * 15) * 0.09 * armW * armW));
    const breath = 1 + Math.sin(t * 1.4) * 0.01;
    fig.chest.scale.set(breath, 1, breath);
    // the wind off the fog: hair streaming, coat tails lifting
    const gust = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 2.3) * 0.3 + Math.sin(t * 5.7) * 0.2;
    fig.hair.rotation.set(gust * 0.03, 0, gust * 0.05);
    fig.tufts.forEach((tf, i) => tf.rotation.set(Math.sin(t * 2.1 + i * 1.7) * 0.07 + gust * 0.05, 0, Math.sin(t * 1.6 + i) * 0.09));
    fig.skirt.rotation.set(-0.02 - Math.abs(gust) * 0.035, 0, gust * 0.012);

    tune();
    seaA.mat.uniforms.uTime.value = t;
    seaB.mat.uniforms.uTime.value = t;
    puffs.forEach((p, i) => { p.s.position.x = p.x + Math.sin(t * 0.05 + i) * 3 + t * p.v; });
    renderer.render(scene, camera);
  }

  await renderer.compileAsync(scene, camera).catch(() => {});
  let running = false, greeted = false;
  new IntersectionObserver((es) => {
    const on = es.some((e) => e.isIntersecting);
    if (on === running) return;
    running = on;
    renderer.setAnimationLoop(on ? frame : null);
    if (on && !greeted) { greeted = true; setTimeout(() => running && dance(), 2600); }
  }).observe(stage);
}
