/**
 * Sticker playground — DOM stickers driven by matter-js physics.
 * Custom pointer dragging (so the page still scrolls on touch unless you grab a sticker).
 */
import Matter from 'matter-js';
import { sfx } from './sound';

const box = document.querySelector<HTMLElement>('[data-playground]');
if (box) init(box);

function init(box: HTMLElement) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = box.querySelector<HTMLElement>('[data-play-layer]')!;
  const imgs = Array.from(layer.querySelectorAll<HTMLImageElement>('.play__s'));
  if (reduce) { box.classList.add('is-static'); return; }

  const { Engine, Bodies, Body, Composite, Constraint } = Matter;
  const engine = Engine.create({ gravity: { x: 0, y: 1.1 } });
  const world = engine.world;
  let W = box.clientWidth;
  let H = box.clientHeight;
  const small = W < 640;
  const size = small ? 78 : Math.round(Math.min(130, Math.max(92, W / 11)));

  type S = { el: HTMLImageElement; body: Matter.Body; r: number; dropped: boolean };
  const items: S[] = [];
  let walls: Matter.Body[] = [];

  const buildWalls = () => {
    if (walls.length) Composite.remove(world, walls);
    const t = 200;
    walls = [
      Bodies.rectangle(W / 2, H + t / 2, W * 3, t, { isStatic: true }),
      Bodies.rectangle(-t / 2, H / 2 - 1000, t, H * 2 + 2000, { isStatic: true }),
      Bodies.rectangle(W + t / 2, H / 2 - 1000, t, H * 2 + 2000, { isStatic: true }),
    ];
    Composite.add(world, walls);
  };
  buildWalls();

  const useCount = small ? 10 : imgs.length;
  imgs.forEach((el, i) => {
    if (i >= useCount) { el.style.display = 'none'; return; }
    const s = size * (0.85 + ((i * 37) % 10) / 30);
    el.style.setProperty('--size', `${s}px`);
    const r = s * 0.4;
    const body = Bodies.circle(-500, -500, r, { restitution: 0.45, friction: 0.08, frictionAir: 0.012, density: 0.0016 });
    items.push({ el, body, r: s / 2, dropped: false });
  });

  const drop = (it: S, delay: number) => {
    setTimeout(() => {
      Body.setPosition(it.body, { x: 60 + Math.random() * (W - 120), y: -80 - Math.random() * 200 });
      Body.setVelocity(it.body, { x: (Math.random() - 0.5) * 6, y: 0 });
      Body.setAngularVelocity(it.body, (Math.random() - 0.5) * 0.25);
      if (!it.dropped) Composite.add(world, it.body);
      it.dropped = true;
    }, delay);
  };

  /* dragging */
  let drag: { c: Matter.Constraint; it: S; id: number } | null = null;
  const local = (e: PointerEvent) => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  items.forEach((it) => {
    it.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const p = local(e);
      const off = Matter.Vector.rotate({ x: p.x - it.body.position.x, y: p.y - it.body.position.y }, -it.body.angle);
      const c = Constraint.create({ pointA: p, bodyB: it.body, pointB: off, stiffness: 0.18, damping: 0.08, length: 0 });
      Composite.add(world, c);
      drag = { c, it, id: e.pointerId };
      it.el.setPointerCapture(e.pointerId);
      sfx('pop');
    });
    it.el.addEventListener('pointermove', (e) => { if (drag && drag.id === e.pointerId) drag.c.pointA = local(e); });
    const end = (e: PointerEvent) => { if (drag && drag.id === e.pointerId) { Composite.remove(world, drag.c); drag = null; } };
    it.el.addEventListener('pointerup', end);
    it.el.addEventListener('pointercancel', end);
  });

  box.querySelector('[data-play-shake]')?.addEventListener('click', () => {
    items.forEach((it) => it.dropped && Body.setVelocity(it.body, { x: (Math.random() - 0.5) * 22, y: -12 - Math.random() * 14 }));
    sfx('whoosh');
  });
  box.querySelector('[data-play-more]')?.addEventListener('click', () => {
    items.forEach((it, i) => drop(it, i * 60));
    sfx('pop');
  });

  /* loop — only while visible */
  let running = false;
  let started = false;
  let last = performance.now();
  const tick = (now: number) => {
    if (!running) return;
    const dt = Math.min(now - last, 33);
    last = now;
    Engine.update(engine, dt / 2);
    Engine.update(engine, dt / 2);
    for (const it of items) {
      if (!it.dropped) continue;
      const { x, y } = it.body.position;
      if (y > H + 300 || x < -300 || x > W + 300) drop(it, 0);
      it.el.style.transform = `translate(${x - it.r}px, ${y - it.r}px) rotate(${it.body.angle}rad)`;
    }
    requestAnimationFrame(tick);
  };
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) {
      if (!started) { started = true; items.forEach((it, i) => drop(it, 200 + i * 110)); }
      if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); }
    } else running = false;
  }, { threshold: 0.25 }).observe(box);

  new ResizeObserver(() => {
    const nw = box.clientWidth, nh = box.clientHeight;
    if (Math.abs(nw - W) < 2 && Math.abs(nh - H) < 2) return;
    W = nw; H = nh;
    buildWalls();
  }).observe(box);
}
