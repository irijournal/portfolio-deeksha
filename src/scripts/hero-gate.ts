/**
 * HERO GATE — a gilded, antique arched frame holding a living Starry Night.
 * Scroll and the painting swings open like a casement window (after clevir.li's window) onto a corridor of words;
 * fly down it and The Starry Night waits at the far end.
 * Scroll and the painting slides UP like a portcullis (the gate opens up), revealing a
 * corridor whose walls are lettered with giant words. The camera flies through it.
 * Everything behind the frame is drawn through a stencil portal, so it only exists inside the opening.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { breathe, lite, steady } from '../lib/smooth';

gsap.registerPlugin(ScrollTrigger);


/* ── frame dimensions, in gate-local units ── */
const IW = 1.64; // opening width
const IR = IW / 2;
const LEG = 1.9; // straight part of the opening
const IH = LEG + IR; // opening height
const MW = 0.42; // moulding width
const Y0 = -1.5; // opening bottom
const APEX = Y0 + IH;
const OUT_TOP = APEX + MW;
const OUT_BOT = Y0 - MW;
const OW = IW + 2 * MW;
const CREST = 0.4;
const OPEN_CY = Y0 + IH / 2; // centre of the opening

/* moulding cross-section: [d outward from the sight edge, z toward the viewer, tone, hard edge] */
type PP = [number, number, number, boolean?];
const PROFILE: PP[] = [
  [0.0, -0.08, 0.42],
  [0.0, 0.05, 0.55, true],
  [0.008, 0.072, 0.9],
  [0.022, 0.086, 1.05],
  [0.04, 0.084, 1.0],
  [0.054, 0.07, 0.74],
  [0.062, 0.062, 0.58, true],
  [0.078, 0.072, 0.6],
  [0.096, 0.105, 0.66],
  [0.114, 0.15, 0.72],
  [0.128, 0.188, 0.82],
  [0.14, 0.205, 0.96, true],
  [0.152, 0.208, 0.8],
  [0.238, 0.208, 0.8, true],
  [0.246, 0.222, 0.95],
  [0.262, 0.262, 0.98],
  [0.284, 0.31, 1.02],
  [0.31, 0.338, 1.08],
  [0.338, 0.342, 1.12],
  [0.364, 0.322, 1.04],
  [0.386, 0.282, 0.94],
  [0.404, 0.222, 0.86],
  [0.416, 0.16, 0.76],
  [0.42, 0.1, 0.68, true],
  [0.42, -0.08, 0.5],
];

type PathPt = { x: number; y: number; ox: number; oy: number; s: number };

/** The sight edge as two runs that meet in mitred corners: the arch (left leg, arc, right leg) and the bottom rail. */
function framePaths(): [PathPt[], PathPt[]] {
  const arch: PathPt[] = [];
  let s = 0;
  let px = NaN, py = NaN;
  const push = (list: PathPt[], x: number, y: number, ox: number, oy: number) => {
    if (!Number.isNaN(px)) s += Math.hypot(x - px, y - py);
    px = x;
    py = y;
    list.push({ x, y, ox, oy, s });
  };
  const NL = 18, NA = 80, NR = 10;
  for (let i = 0; i <= NL; i++) push(arch, -IR, Y0 + (LEG * i) / NL, -1, i === 0 ? -1 : 0);
  for (let i = 1; i < NA; i++) {
    const a = Math.PI - (Math.PI * i) / NA;
    push(arch, Math.cos(a) * IR, Y0 + LEG + Math.sin(a) * IR, Math.cos(a), Math.sin(a));
  }
  for (let i = 0; i <= NL; i++) push(arch, IR, Y0 + LEG - (LEG * i) / NL, 1, i === NL ? -1 : 0);
  const rail: PathPt[] = [];
  px = NaN;
  for (let i = 0; i <= NR; i++) push(rail, IR - (IW * i) / NR, Y0, i === 0 ? 1 : i === NR ? -1 : 0, -1);
  return [arch, rail];
}

const aging = (s: number) => 0.84 + 0.16 * (0.5 + 0.5 * Math.sin(s * 7.3) * Math.sin(s * 2.9 + 1.3)) + 0.05 * Math.sin(s * 23.0 + 0.7);

/** Sweep the moulding profile along a path: hard profile points split the surface so edges stay crisp. */
function sweep(path: PathPt[], profile: PP[]): THREE.BufferGeometry {
  const runs: PP[][] = [];
  let cur: PP[] = [];
  profile.forEach((p, i) => {
    cur.push(p);
    if (p[3] && i > 0 && i < profile.length - 1) {
      runs.push(cur);
      cur = [p];
    }
  });
  runs.push(cur);
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (const run of runs) {
    const base = pos.length / 3;
    const M = run.length;
    for (const pt of path) {
      const ag = aging(pt.s);
      for (const [d, z, tone] of run) {
        pos.push(pt.x + pt.ox * d, pt.y + pt.oy * d, z);
        const t = tone * ag;
        // worn high points show a hint of the red bole under the gold
        col.push(t, t * (tone > 1.04 ? 0.96 : 1), t * (tone > 1.04 ? 0.9 : 1));
      }
    }
    for (let i = 0; i < path.length - 1; i++) {
      for (let j = 0; j < M - 1; j++) {
        const a = base + i * M + j, b = base + (i + 1) * M + j;
        idx.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Evenly spaced points (with tangents) around the closed loop, offset d from the sight edge. */
function around(arch: PathPt[], rail: PathPt[], d: number, step: number) {
  const loop = [...arch, ...rail.slice(1)].map((p) => new THREE.Vector2(p.x + p.ox * d, p.y + p.oy * d));
  const lens: number[] = [];
  let L = 0;
  for (let i = 0; i < loop.length - 1; i++) {
    const l = loop[i].distanceTo(loop[i + 1]);
    lens.push(l);
    L += l;
  }
  const n = Math.max(4, Math.round(L / step));
  const st = L / n;
  const out: { p: THREE.Vector2; t: THREE.Vector2 }[] = [];
  let seg = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = k * st + st / 2;
    while (seg < lens.length - 1 && acc + lens[seg] < target) acc += lens[seg++];
    const f = (target - acc) / lens[seg];
    const a = loop[seg], b = loop[seg + 1];
    out.push({ p: new THREE.Vector2().lerpVectors(a, b, f), t: new THREE.Vector2().subVectors(b, a).normalize() });
  }
  return out;
}

async function init(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.hero__canvas')!;
  const sticky = root.querySelector<HTMLElement>('.hero__sticky')!;
  const base = root.dataset.base || '/';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isSmall = window.matchMedia('(max-width: 760px)').matches;

  if (lite()) { root.classList.add('no-webgl', 'is-static'); return; } // the poster stays

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
  } catch {
    root.classList.add('no-webgl');
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const FOG = 0xf4f7fb;
  scene.fog = new THREE.Fog(FOG, 7, 46);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  await breathe();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 140);

  /* ── lights ── */
  scene.add(new THREE.AmbientLight(0xffffff, 0.3));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.7);
  key.position.set(4, 6, 7);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa8cfff, 0.9);
  rim.position.set(-6, 2, -3);
  scene.add(rim);

  const gate = new THREE.Group();
  scene.add(gate);

  /* ── the gilded frame ── */
  const gold = new THREE.MeshPhysicalMaterial({
    color: 0xdcb262, metalness: 1, roughness: 0.3, vertexColors: true, envMapIntensity: 1.15,
    clearcoat: 0.18, clearcoatRoughness: 0.45, fog: false,
  });
  const goldPlain = new THREE.MeshPhysicalMaterial({ color: 0xe6c271, metalness: 1, roughness: 0.26, envMapIntensity: 1.2, fog: false });
  const [arch, rail] = framePaths();
  const frame = new THREE.Group();
  frame.add(new THREE.Mesh(sweep(arch, PROFILE), gold), new THREE.Mesh(sweep(rail, PROFILE), gold));

  // pearl beading on the inner lip
  const pearls = around(arch, rail, 0.031, 0.05);
  const pearlMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0175, 12, 8), goldPlain, pearls.length);
  const m4 = new THREE.Matrix4();
  pearls.forEach(({ p }, i) => pearlMesh.setMatrixAt(i, m4.makeTranslation(p.x, p.y, 0.094)));
  frame.add(pearlMesh);

  // egg-and-dart on the frieze
  const eggs = around(arch, rail, 0.195, 0.086);
  const eggMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), goldPlain, eggs.length);
  const dartMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), goldPlain, eggs.length);
  const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  eggs.forEach(({ p, t }, i) => {
    q.setFromAxisAngle(zAxis, Math.atan2(t.y, t.x));
    eggMesh.setMatrixAt(i, m4.compose(pv.set(p.x, p.y, 0.214), q, sc.set(0.03, 0.024, 0.016)));
    dartMesh.setMatrixAt(i, m4.compose(pv.set(p.x + t.x * 0.043, p.y + t.y * 0.043, 0.212), q, sc.set(0.009, 0.009, 0.01)));
  });
  frame.add(eggMesh, dartMesh);
  await breathe();

  // corner rosettes
  [-1, 1].forEach((sx) => {
    const r = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), goldPlain);
    r.scale.set(0.052, 0.052, 0.03);
    r.position.set(sx * (IR + 0.3), Y0 - 0.3, 0.33);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 28), goldPlain);
    ring.position.copy(r.position).setZ(0.315);
    frame.add(r, ring);
  });

  // the crest: Upgate's arrowhead in enamel, on a gold cartouche
  const crest = new THREE.Group();
  const facet = (pts: [number, number][], color: number) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 3 });
    const m = new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.55, emissive: color, emissiveIntensity: 0, fog: false });
    return new THREE.Mesh(g, m);
  };
  const A = 0.42;
  const fl = facet([[0, 0], [-0.712 * A, -A], [0, -0.78 * A]], 0x3d3fc4);
  const fr = facet([[0, 0], [0, -0.78 * A], [0.712 * A, -A]], 0x4679b8);
  const crestMats = [fl.material, fr.material] as THREE.MeshPhysicalMaterial[];
  const cartouche = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), goldPlain);
  cartouche.scale.set(0.27, 0.2, 0.05);
  cartouche.position.set(0, -0.26, -0.05);
  crest.add(cartouche, fl, fr);
  const CREST_Y = OUT_TOP + CREST - 0.02;
  crest.position.set(0, CREST_Y, 0.2);

  // brass plaque on the bottom rail
  const plaqueTex = (() => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 640, 128);
    grd.addColorStop(0, '#b8923f');
    grd.addColorStop(0.45, '#f0d590');
    grd.addColorStop(0.7, '#c49a45');
    grd.addColorStop(1, '#e9cb7d');
    g.fillStyle = grd;
    g.fillRect(0, 0, 640, 128);
    g.strokeStyle = 'rgba(70, 46, 10,.55)';
    g.lineWidth = 4;
    g.strokeRect(10, 10, 620, 108);
    g.font = '700 54px Swash, Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // engraved: a light edge under a dark cut
    const word = 'D E E K S H A';
    g.fillStyle = 'rgba(255, 244, 210,.7)';
    g.fillText(word, 321, 68);
    g.fillStyle = '#3b2a0c';
    g.fillText(word, 320, 66);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  })();
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9b56a, metalness: 0.85, roughness: 0.4, fog: false });
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.124, 0.02), [
    brass, brass, brass, brass,
    new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.6, roughness: 0.42, fog: false }),
    brass,
  ]);
  plaque.position.set(0, Y0 - 0.212, 0.3);
  frame.add(plaque);
  gate.add(frame);

  // light spilling out of the corridor once the gate opens
  const spill = new THREE.PointLight(0xedf5ff, 0, 3.2, 2);
  spill.position.set(0, OPEN_CY, -0.3);
  gate.add(spill);

  /* ── portal mask: writes stencil 1 inside the opening ── */
  const opening = new THREE.Shape();
  opening.moveTo(-IR, Y0);
  opening.lineTo(-IR, Y0 + LEG);
  opening.absarc(0, Y0 + LEG, IR, Math.PI, 0, true);
  opening.lineTo(IR, Y0);
  opening.lineTo(-IR, Y0);
  const maskGeo = new THREE.ShapeGeometry(opening, 72);
  maskGeo.translate(0, 0, 0.05);
  const mask = new THREE.Mesh(
    maskGeo,
    new THREE.MeshBasicMaterial({
      colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1,
      stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    })
  );
  mask.renderOrder = 1;
  gate.add(mask);

  // soft contact shadow
  const shadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(58, 6, 3,0.42)');
    grd.addColorStop(1, 'rgba(58, 6, 3,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(OW * 1.75, 1.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false, fog: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, OUT_BOT - 0.04, 0.12);
  gate.add(shadow);

  /* ── everything behind the frame is stencilled ── */
  const inner: THREE.Material[] = [];
  const stencilled = <T extends THREE.Material>(m: T): T => {
    m.stencilWrite = true;
    m.stencilRef = 1;
    m.stencilFunc = THREE.EqualStencilFunc;
    m.stencilFail = THREE.KeepStencilOp;
    m.stencilZFail = THREE.KeepStencilOp;
    m.stencilZPass = THREE.KeepStencilOp;
    inner.push(m);
    return m;
  };

  /* ── the painting: Van Gogh, The Starry Night (1889, public domain), alive ── */
  const loader = new THREE.TextureLoader();
  let painted: () => void = () => {};
  const paintReady = new Promise<void>((r) => (painted = r));
  const paintTex = loader.load(`${base}art/starry${isSmall ? '-p' : ''}.webp`, () => painted(), undefined, () => painted());
  paintTex.colorSpace = THREE.SRGBColorSpace;
  paintTex.anisotropy = 8;
  const PM = 0.035; // canvas tucked under the lip
  const pShape = new THREE.Shape();
  pShape.moveTo(-IR - PM, Y0 - PM);
  pShape.lineTo(-IR - PM, Y0 + LEG);
  pShape.absarc(0, Y0 + LEG, IR + PM, Math.PI, 0, true);
  pShape.lineTo(IR + PM, Y0 - PM);
  pShape.lineTo(-IR - PM, Y0 - PM);
  const pGeo = new THREE.ShapeGeometry(pShape, 72);
  {
    // map the opening onto a portrait crop of the painting around the great spiral
    const UW = 0.44, U0 = 0.27, V0 = 0.07;
    const pw = IW + 2 * PM, ph = IH + 2 * PM;
    const VH = Math.min((UW * 1.262 * ph) / pw, 0.92); // keep the painting's aspect (1.262)
    const posA = pGeo.attributes.position as THREE.BufferAttribute;
    const uv = pGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < posA.count; i++) {
      uv.setXY(i, U0 + ((posA.getX(i) + IR + PM) / pw) * UW, V0 + ((posA.getY(i) - (Y0 - PM)) / ph) * VH);
    }
  }
  const paintMat = (
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTex: { value: paintTex }, uMouse: { value: new THREE.Vector2(0.45, 0.6) }, uStir: { value: 0 }, uOpen: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float uTime; uniform sampler2D uTex; uniform vec2 uMouse; uniform float uStir; uniform float uOpen;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y); }
        void main(){
          vec2 uv = vUv;
          float t = uTime * 0.05;
          vec2 q = uv * 5.0;
          vec2 flow = vec2(noise(q + vec2(t, -t)) - 0.5, noise(q * 1.6 + vec2(-t * 1.4, t) + 7.0) - 0.5) * 0.010;
          vec2 d = uv - vec2(0.43, 0.6); float r = length(d);
          flow += vec2(-d.y, d.x) * (0.06 + 0.04 * sin(uTime * 0.3) + uOpen * 0.08) * exp(-r * 7.0);
          vec2 dm = uv - vec2(0.87, 0.86);
          flow += dm * 0.05 * sin(uTime * 0.7) * exp(-length(dm) * 14.0);
          vec2 dc = uv - uMouse; float md = length(dc);
          flow += (dc / (md + 0.001)) * (0.006 + 0.012 * uStir) * sin(md * 90.0 - uTime * 3.5) * exp(-md * 14.0);
          vec3 col = texture2D(uTex, uv + flow).rgb;
          float lum = dot(col, vec3(0.299, 0.587, 0.114));
          float star = smoothstep(0.6, 0.88, lum) * smoothstep(0.45, 0.75, uv.y);
          col += col * star * 0.45 * (0.5 + 0.5 * sin(uTime * 2.0 + uv.x * 37.0 + uv.y * 21.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
      toneMapped: false,
    })
  );
  // a casement: hinged on its right edge, the painting swings open toward you
  const HINGE = IR + PM;
  const panelG = new THREE.Group();
  const painting = new THREE.Mesh(pGeo, paintMat);
  painting.position.x = -HINGE;
  painting.renderOrder = 2;
  const back = new THREE.Mesh(pGeo, new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.95, side: THREE.BackSide }));
  back.position.set(-HINGE, 0, -0.012);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(IW + 2 * PM, 0.05, 0.04), goldPlain);
  bar.position.set(-HINGE, Y0 - PM + 0.025, 0.02);
  panelG.add(painting, back, bar);
  panelG.position.set(HINGE, 0, 0.02);
  gate.add(panelG);

  await breathe();

  /* ── the corridor of words ── */
  const TW = 4.6, TH = 3.6, Z0 = -0.1;
  let tunnelStop = -38;
  const tunnel = new THREE.Group();
  tunnel.visible = false; // nothing to see until the window opens
  gate.add(tunnel);
  const basis = (right: THREE.Vector3, up: THREE.Vector3) => {
    const n = new THREE.Vector3().crossVectors(right, up);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, n));
  };
  const R_LEFT = basis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
  const R_RIGHT = basis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
  const R_CEIL = basis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0));
  const R_FLOOR = basis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0));

  const wallTex = (() => {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 256;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#dbe4f0');
    grd.addColorStop(0.1, '#ffffff');
    grd.addColorStop(0.9, '#ffffff');
    grd.addColorStop(1, '#dbe4f0');
    g.fillStyle = grd;
    g.fillRect(0, 0, 8, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  type Word = { text: string; italic?: boolean; color?: string };
  const WALLS: { q: THREE.Quaternion; span: number; at: (z: number) => THREE.Vector3; start: number; words: Word[] }[] = [
    { q: R_LEFT, span: TH, at: (z) => new THREE.Vector3(-TW / 2 + 0.01, OPEN_CY, z), start: -0.4, words: [{ text: 'deeksha' }, { text: 'research', italic: true }, { text: 'history' }, { text: 'field notes', italic: true }] },
    { q: R_RIGHT, span: TH, at: (z) => new THREE.Vector3(TW / 2 - 0.01, OPEN_CY, z), start: -2.2, words: [{ text: 'tyagi', italic: true }, { text: 'essays' }, { text: 'archives', italic: true }, { text: 'stages' }] },
    { q: R_CEIL, span: TW, at: (z) => new THREE.Vector3(0, OPEN_CY + TH / 2 - 0.01, z), start: -3.6, words: [{ text: 'old stories', italic: true }, { text: 'deeksha' }, { text: 'new readings', italic: true }] },
    { q: R_FLOOR, span: TW, at: (z) => new THREE.Vector3(0, OPEN_CY - TH / 2 + 0.01, z), start: -1.2, words: [{ text: 'come in', italic: true }, { text: 'read' }, { text: 'deeksha' }, { text: 'listen', italic: true }] },
  ];

  const wordTexture = (w: Word, hPx: number) => {
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    const font = `${w.italic ? 'italic 400' : '700'} ${Math.round(hPx * 1.05)}px ${w.italic ? '"Instrument Serif"' : 'Swash'}, Georgia, serif`;
    g.font = font;
    const width = Math.min(4096, Math.ceil(g.measureText(w.text).width + hPx * 0.24));
    c.width = width;
    c.height = hPx;
    g.font = font;
    g.fillStyle = w.color || (w.italic ? '#a9c8ef' : '#fff8e7');
    g.textBaseline = 'alphabetic';
    g.fillText(w.text, hPx * 0.12, hPx * 0.8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return { t, aspect: width / hPx };
  };

  let inside = false;
  const buildTunnel = async () => {
    const hPx = isSmall ? 192 : 288;
    let deepest = 0;
    for (const wall of WALLS) {
      let z = wall.start;
      const H = wall.span * 0.84;
      for (const w of wall.words) {
        const { t, aspect } = wordTexture(w, hPx);
        renderer.initTexture(t);
        const L = H * aspect;
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(L, H),
          stencilled(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }))
        );
        m.quaternion.copy(wall.q);
        m.position.copy(wall.at(z - L / 2));
        m.renderOrder = 3;
        tunnel.add(m);
        z -= L + 1.6;
        await breathe(); // one word at a time, so the page never stalls
      }
      deepest = Math.min(deepest, z);
    }
    const Z1 = deepest - 7;
    const len = Z0 - Z1, mid = (Z0 + Z1) / 2;
    const wall = (w: number, h: number, color: number, quat: THREE.Quaternion, p: THREE.Vector3) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), stencilled(new THREE.MeshBasicMaterial({ color, map: wallTex, toneMapped: false })));
      m.quaternion.copy(quat);
      m.position.copy(p);
      m.renderOrder = 2;
      tunnel.add(m);
    };
    wall(len, TH, 0x930500, R_LEFT, new THREE.Vector3(-TW / 2, OPEN_CY, mid));
    wall(len, TH, 0x930500, R_RIGHT, new THREE.Vector3(TW / 2, OPEN_CY, mid));
    wall(len, TW, 0x7d0400, R_CEIL, new THREE.Vector3(0, OPEN_CY + TH / 2, mid));
    wall(len, TW, 0x680300, R_FLOOR, new THREE.Vector3(0, OPEN_CY - TH / 2, mid));
    const endMat = stencilled(new THREE.ShaderMaterial({
      uniforms: { uTime: paintMat.uniforms.uTime, uTex: { value: paintTex }, uMouse: { value: new THREE.Vector2(0.45, 0.6) }, uStir: { value: 0 }, uOpen: { value: 0.6 } },
      vertexShader: paintMat.vertexShader,
      fragmentShader: paintMat.fragmentShader,
      toneMapped: false,
    }));
    const end = new THREE.Mesh(new THREE.PlaneGeometry(TW, TH), endMat);
    end.position.set(0, OPEN_CY, Z1);
    end.renderOrder = 2;
    tunnel.add(end);
    tunnelStop = Z1 + 5;
    if (inside) setInside(true, true);
    await renderer.compileAsync(scene, camera).catch(() => {});
  };
  const fontsReady = Promise.all([
    document.fonts.load('700 100px Swash'),
    document.fonts.load('italic 400 100px "Instrument Serif"'),
  ]).catch(() => null);

  /* ── fragments escaping the painting (public-domain cut-outs, not stencilled) ── */
  const tex = (name: string) => {
    const t = loader.load(`${base}art/s/${name}.webp`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const escapees: { s: THREE.Sprite; base: THREE.Vector3; phase: number; amp: number }[] = [];
  const addEscapee = (name: string, x: number, y: number, z: number, size: number, rot: number) => {
    const m = new THREE.SpriteMaterial({ map: tex(name), transparent: true, depthWrite: false, toneMapped: false, rotation: rot, fog: false });
    const s = new THREE.Sprite(m);
    s.scale.setScalar(size);
    s.position.set(x, y, z);
    s.renderOrder = 5;
    gate.add(s);
    escapees.push({ s, base: s.position.clone(), phase: Math.random() * 6.28, amp: 0.05 + Math.random() * 0.04 });
  };
  addEscapee('moon', 1.42, 1.32, 0.75, 0.58, -0.2);
  addEscapee('palette', -1.5, 1.02, 0.6, 0.64, 0.16);
  addEscapee('wave', -1.52, -1.3, 0.9, 0.58, 0.1);
  addEscapee('phone', 1.5, -0.55, 0.55, 0.52, 0.28);

  /* ── layout ── */
  const hint = root.querySelector<HTMLElement>('.hero__hint');
  const label = root.querySelector<HTMLElement>('.hero__label');
  const dragHint = root.querySelector<HTMLElement>('.hero__drag');
  let gateX = 0, gateY = 0, camZ0 = 10, portrait = false, lookY0 = 0.05;
  const GATE_TOP = OUT_TOP + CREST, GATE_BOT = OUT_BOT - 0.08;
  const placeNotes = () => {
    // keep the hand-written notes and the museum label clear of the frame
    const w = sticky.clientWidth, h = sticky.clientHeight;
    if (portrait) return;
    const cam = camera.clone();
    cam.position.set(0, 0.15, camZ0);
    cam.lookAt(gateX * 0.08, lookY0, camZ0 - 8);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const pts = [[-OW / 2 - 0.3, GATE_BOT], [OW / 2, GATE_BOT], [-OW / 2, GATE_TOP], [OW / 2 + 0.1, GATE_TOP]].map(([x, y]) => {
      const v = new THREE.Vector3(x + gateX, y + gateY, 0.3).project(cam);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
    });
    const L = Math.min(...pts.map((p) => p.x)), R = Math.max(...pts.map((p) => p.x));
    const T = Math.min(...pts.map((p) => p.y)), B = Math.max(...pts.map((p) => p.y));
    [hint, dragHint, label].forEach((el) => el && Object.assign(el.style, { right: 'auto', bottom: 'auto' }));
    if (hint) {
      hint.style.translate = '-50% 0';
      hint.style.left = `${(L + R) / 2}px`;
      hint.style.top = `${Math.min(B + 6, h - 44)}px`;
    }
    if (dragHint) {
      dragHint.style.left = `${R + 18}px`;
      dragHint.style.top = `${T + (B - T) * 0.4}px`;
      dragHint.style.visibility = w - R < 130 ? 'hidden' : '';
    }
    if (label) {
      label.style.left = `${R + 26}px`;
      label.style.top = `${Math.min(B, h - 104) - label.offsetHeight}px`; // clear of the chat plane in the corner
      label.style.visibility = w - R - 26 < 190 ? 'hidden' : '';
    }
  };
  let cap = 9; // lowered by itself if this device can't keep up
  const layout = () => {
    const w = sticky.clientWidth;
    const h = sticky.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, w < 760 ? 1.5 : 1.75, cap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    portrait = camera.aspect < 1;
    lookY0 = portrait ? 0.15 : 0.05; // portrait: look level so the gate lands exactly in its band
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const GH = GATE_TOP - GATE_BOT;
    const GC = (GATE_TOP + GATE_BOT) / 2;
    if (portrait) {
      const sr = sticky.getBoundingClientRect();
      const wordsEl = root.querySelector<HTMLElement>('.hero__words');
      const copyEl = root.querySelector<HTMLElement>('.hero__content');
      const top = wordsEl ? wordsEl.getBoundingClientRect().bottom - sr.top + 18 : h * 0.12;
      const bottom = copyEl ? copyEl.getBoundingClientRect().top - sr.top - 12 : h * 0.7;
      const band = Math.max(bottom - top, h * 0.26);
      const frac = Math.min((band / h) * 0.96, ((0.66 * w) / h) * (GH / OW));
      camZ0 = GH / (frac * 2 * tanH);
      const centerPx = top + band / 2;
      const worldY = (1 - (2 * centerPx) / h) * camZ0 * tanH;
      gateX = 0;
      gateY = worldY + 0.15 - GC;
    } else {
      camZ0 = Math.max(9.6, GH / (2 * tanH * 0.76));
      gateX = w > 1100 ? 1.32 : 1.16;
      gateY = -0.08 - GC * 0.6;
    }
    gate.position.set(gateX, gateY, 0);
    camera.updateProjectionMatrix();
    placeNotes();
  };
  layout();
  new ResizeObserver(layout).observe(sticky);

  /* ── interaction ── */
  const pointer = { x: 0, y: 0 };
  const drag = { active: false, startX: 0, vel: 0, rot: 0 };
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const uvTarget = new THREE.Vector2(0.45, 0.6);
  let stir = 0, lastPX = 0, lastPY = 0;
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
    stir = Math.min(1, stir + (Math.abs(e.clientX - lastPX) + Math.abs(e.clientY - lastPY)) / 600);
    lastPX = e.clientX;
    lastPY = e.clientY;
    if (drag.active) {
      const dx = e.clientX - drag.startX;
      drag.startX = e.clientX;
      drag.vel = dx * 0.006;
      drag.rot = THREE.MathUtils.clamp(drag.rot + drag.vel, -1.0, 1.0);
    }
    if (inside) return;
    // stir the paint exactly under the cursor
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(painting, false)[0];
    if (hit && hit.uv) uvTarget.copy(hit.uv);
  }, { passive: true });
  canvas.addEventListener('pointerdown', (e) => {
    drag.active = true;
    drag.startX = e.clientX;
    root.classList.add('is-dragging');
  });
  window.addEventListener('pointerup', () => {
    drag.active = false;
    root.classList.remove('is-dragging');
  });

  /* ── scroll: open the gate, then fly through ── */
  const state = { p: 0 };
  const flyers = root.querySelectorAll<HTMLElement>('[data-hero-fly]');
  const insideEl = root.querySelector<HTMLElement>('[data-hero-inside]');
  const tl = gsap.timeline({ defaults: { ease: 'none' } });
  if (!reduce) {
    tl.to(state, { p: 1, duration: 1 }, 0);
    flyers.forEach((w) => {
      const dir = Number(w.dataset.heroFly || 0);
      tl.to(w, { xPercent: dir * 60, opacity: 0, duration: 0.13 }, 0.015);
    });
    if (insideEl) tl.fromTo(insideEl, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.09 }, 0.86);
    ScrollTrigger.create({
      trigger: root.querySelector('.hero__track'),
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.7,
      animation: tl,
    });
  }

  function setInside(v: boolean, force = false) {
    if (v === inside && !force) return;
    inside = v;
    inner.forEach((m) => {
      m.stencilWrite = !v;
      m.needsUpdate = true;
    });
    frame.visible = mask.visible = shadow.visible = panelG.visible = !v;
    escapees.forEach((e) => (e.s.visible = !v));
    if (v) canvas.removeAttribute('data-cursor');
    else canvas.setAttribute('data-cursor', 'drag');
    root.classList.toggle('is-inside', v);
  }

  /* ── render loop ── */
  const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const clock = new THREE.Timer();
  const camPos = new THREE.Vector3();
  const look = new THREE.Vector3();
  let visible = true;
  let first = true;
  const tune = steady(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 1.75), (d) => { cap = d; layout(); });
  new IntersectionObserver(([e]) => (visible = e.isIntersecting), { threshold: 0 }).observe(sticky);

  const frameFn = () => {
    if (!visible || document.hidden) return;
    tune();
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.getElapsed();
    const p = state.p;
    tunnel.visible = p > 0.004;

    // 1 · the latch gives with a small jolt, then the painting swings open like a casement window
    const open = smooth(clamp01((p - 0.035) / 0.2));
    const jolt = Math.sin(clamp01((p - 0.012) / 0.03) * Math.PI) * 0.05;
    panelG.rotation.y = jolt + open * 1.8;
    spill.intensity = open * 2.4;
    const ct = clamp01((p - 0.015) / 0.15);
    const pulse = Math.sin(ct * Math.PI);
    crest.position.y = CREST_Y + pulse * 0.24;
    crestMats.forEach((m) => (m.emissiveIntensity = pulse * 0.7));

    // 2 · the camera approaches, centres on the opening and flies down the corridor
    const a = clamp01((p - 0.08) / 0.3);
    const tt = clamp01((p - 0.38) / 0.58);
    const z = p < 0.38 ? THREE.MathUtils.lerp(camZ0, -0.8, a * a) : -0.8 + (tunnelStop + 0.8) * (tt * 0.85 + 0.15 * (1 - (1 - tt) * (1 - tt)));
    const c = smooth(clamp01(a * 1.45));
    const sway = 1 - c;
    const gx = gateX, gy = gateY + OPEN_CY;
    camPos.set(
      THREE.MathUtils.lerp(0, gx, c) + pointer.x * 0.35 * sway + Math.sin(t * 0.35) * 0.05 * sway,
      THREE.MathUtils.lerp(0.15, gy, c) - pointer.y * 0.22 * sway + Math.cos(t * 0.3) * 0.04 * sway,
      z
    );
    camera.position.lerp(camPos, first ? 1 : 0.12);
    look.set(
      THREE.MathUtils.lerp(gateX * 0.08, gx, c) + pointer.x * 0.9 * c,
      THREE.MathUtils.lerp(lookY0, gy, c) - pointer.y * 0.55 * c,
      camera.position.z - 8
    );
    camera.lookAt(look);
    setInside(camera.position.z < 0.34);

    // the frame turns toward the pointer and spins when dragged (calm once we head inside)
    if (!drag.active) drag.rot *= 0.93;
    gate.rotation.y = THREE.MathUtils.lerp(gate.rotation.y, (pointer.x * 0.2 + drag.rot) * sway, 0.08);
    gate.rotation.x = THREE.MathUtils.lerp(gate.rotation.x, pointer.y * 0.05 * sway, 0.08);
    gate.position.y = gateY + Math.sin(t * 0.8) * 0.035 * sway;

    escapees.forEach((e, i) => {
      e.s.position.y = e.base.y + Math.sin(t * 1.1 + e.phase) * e.amp;
      e.s.position.x = e.base.x + Math.cos(t * 0.7 + i) * e.amp * 0.6;
    });
    const u = paintMat.uniforms;
    u.uTime.value = t;
    u.uOpen.value = open;
    u.uMouse.value.lerp(uvTarget, 0.08);
    stir = Math.max(0, stir - dt * 0.6);
    u.uStir.value = stir;

    renderer.render(scene, camera);
    if (first) {
      first = false;
      root.classList.add('is-ready');
    }
  };

  // warm up behind the poster (painting loaded, shaders ready), so the first frame shown is the finished one
  await Promise.race([paintReady, new Promise((r) => setTimeout(r, 6000))]);
  renderer.initTexture(paintTex);
  await breathe();
  await renderer.compileAsync(scene, camera).catch(() => {});
  await breathe();
  if (reduce) {
    root.classList.add('is-static');
    THREE.DefaultLoadingManager.onLoad = frameFn;
    frameFn();
  } else {
    renderer.setAnimationLoop(frameFn);
    await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2500))]);
    await buildTunnel();
  }
}

// run last, so every module-level constant above is initialised
const heroRoot = document.querySelector<HTMLElement>('[data-hero-gate]');
if (heroRoot) init(heroRoot).catch((err) => { console.warn('[hero] 3D unavailable', err); heroRoot.classList.add('no-webgl', 'is-static'); });
