/**
 * UPGATE TV controller: channels, knob, static noise, slow auto-scroll of the screen.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sfx } from './sound';

gsap.registerPlugin(ScrollTrigger);

type Channel = {
  n: string; slug: string; name: string; lcd: string; tagline: string; industry: string;
  services: string[]; accent: string; bg: string; emoji: string; screen: string; href: string;
};

const root = document.querySelector<HTMLElement>('[data-gate-viewer]');
if (root) init(root);

function init(root: HTMLElement) {
  const data: Channel[] = JSON.parse(root.querySelector('[data-tv-data]')?.textContent || '[]');
  if (!data.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = <T extends Element = HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const tv = q('.tv');
  const screen = q('[data-tv-screen]');
  const img = q<HTMLImageElement>('[data-tv-img]');
  const link = q<HTMLAnchorElement>('[data-tv-link]');
  const go = q<HTMLAnchorElement>('[data-tv-go]');
  const sr = q('[data-tv-sr]');
  const osd = q('[data-tv-osd]');
  const canvas = q<HTMLCanvasElement>('[data-tv-static]');
  const lcdCh = q('[data-lcd-ch]');
  const lcdName = q('[data-lcd-name]');
  const nameEl = q('[data-tv-name]');
  const tagEl = q('[data-tv-tagline]');
  const tagsEl = q('[data-tv-tags]');
  const emojiEl = q<HTMLImageElement>('[data-tv-emoji]');
  const knob = q('[data-tv-knob]');
  const cap = q('[data-knob-cap]');
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tv-ch]'));
  const emojiBase = emojiEl.src.replace(/[^/]+\.webp$/, '');

  let idx = 0;
  let scrollTween: gsap.core.Tween | null = null;
  let inView = false;
  let hovering = false;
  let lastInteract = 0;

  // preload neighbours lazily
  const preload = (i: number) => { const im = new Image(); im.decoding = 'async'; im.src = data[(i + data.length) % data.length].screen; };

  /* ── static noise ── */
  const ctx = canvas.getContext('2d')!;
  const noise = ctx.createImageData(canvas.width, canvas.height);
  let staticUntil = 0;
  const drawStatic = () => {
    const d = noise.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = v; d[i + 1] = v; d[i + 2] = v + 20; d[i + 3] = 255;
    }
    ctx.putImageData(noise, 0, 0);
    if (performance.now() < staticUntil) requestAnimationFrame(drawStatic);
    else gsap.to(canvas, { opacity: 0, duration: 0.25 });
  };
  const burst = (ms = 420) => {
    if (reduce) return;
    staticUntil = performance.now() + ms;
    gsap.set(canvas, { opacity: 0.85 });
    tv.classList.add('is-switching');
    setTimeout(() => tv.classList.remove('is-switching'), ms + 700);
    drawStatic();
  };

  /* ── slow "recording" scroll of the full-page screenshot ── */
  const startScroll = () => {
    scrollTween?.kill();
    gsap.set(img, { y: 0 });
    if (reduce) return;
    const run = () => {
      const travel = img.offsetHeight - screen.offsetHeight;
      if (travel <= 10) return;
      scrollTween = gsap.to(img, {
        y: -travel, duration: Math.max(10, travel / 55), ease: 'sine.inOut', delay: 1.2, repeat: -1, yoyo: true, repeatDelay: 1.4,
        paused: !inView,
      });
    };
    if (img.complete && img.naturalHeight) run();
    else img.addEventListener('load', run, { once: true });
  };

  /* ── knob ── */
  const angleFor = (i: number) => -135 + (270 / (data.length - 1)) * i;
  const setKnob = (i: number) => gsap.to(cap, { rotate: angleFor(i), duration: 0.6, ease: 'back.out(1.8)' });

  const typeLcd = (txt: string) => {
    if (reduce) { lcdName.textContent = txt; return; }
    const chars = txt.split('');
    let k = 0;
    lcdName.textContent = '';
    const step = () => { k++; lcdName.textContent = chars.slice(0, k).join(''); if (k < chars.length) setTimeout(step, 28); };
    step();
  };

  const show = (i: number, user = true) => {
    i = (i + data.length) % data.length;
    if (i === idx && img.dataset.loaded) return;
    idx = i;
    const c = data[i];
    if (user) lastInteract = performance.now();
    burst();
    sfx('tick');
    setTimeout(() => {
      img.src = c.screen;
      img.alt = `${c.name} — concept website`;
      img.dataset.loaded = '1';
      startScroll();
    }, reduce ? 0 : 160);
    link.href = c.href;
    go.href = c.href;
    sr.textContent = `Read “${c.name}”`;
    osd.textContent = `CH ${c.n}`;
    lcdCh.textContent = c.n;
    typeLcd(c.lcd);
    nameEl.textContent = c.name;
    tagEl.textContent = c.tagline;
    emojiEl.src = `${emojiBase}${c.emoji}.webp`;
    tagsEl.innerHTML = '';
    [c.industry, ...c.services].forEach((t) => { const s = document.createElement('span'); s.className = 'tag'; s.textContent = t; tagsEl.appendChild(s); });
    tv.style.setProperty('--accent', c.accent);
    chips.forEach((b, k) => { b.classList.toggle('is-on', k === i); b.setAttribute('aria-pressed', String(k === i)); });
    knob.setAttribute('aria-valuenow', String(i + 1));
    knob.setAttribute('aria-valuetext', c.name);
    setKnob(i);
    preload(i + 1);
    if (!reduce) gsap.fromTo([nameEl, tagEl, emojiEl], { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.05, ease: 'power3.out' });
  };

  img.dataset.loaded = '1';
  startScroll();
  setKnob(0);

  q('[data-tv-prev]').addEventListener('click', () => show(idx - 1));
  q('[data-tv-next]').addEventListener('click', () => show(idx + 1));
  chips.forEach((b, k) => b.addEventListener('click', () => show(k)));

  // knob: click steps forward, drag turns, arrow keys step
  let dragging = false;
  let moved = false;
  const pick = (e: PointerEvent) => {
    const r = knob.getBoundingClientRect();
    const a = (Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180) / Math.PI; // 0 = up
    const clamped = Math.max(-135, Math.min(135, a));
    const i = Math.round(((clamped + 135) / 270) * (data.length - 1));
    if (i !== idx) { moved = true; show(i); }
  };
  knob.addEventListener('pointerdown', (e) => { dragging = true; moved = false; knob.setPointerCapture(e.pointerId); });
  knob.addEventListener('pointermove', (e) => { if (dragging) pick(e); });
  knob.addEventListener('pointerup', () => { if (dragging && !moved) show(idx + 1); dragging = false; });
  knob.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); show(idx + 1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); show(idx - 1); }
  });

  // global arrow keys while the TV is on screen (and focus isn't in a field)
  document.addEventListener('keydown', (e) => {
    if (!inView) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable], [role="slider"]')) return;
    if (e.key === 'ArrowRight') show(idx + 1);
    if (e.key === 'ArrowLeft') show(idx - 1);
  });

  tv.addEventListener('pointerenter', () => { hovering = true; scrollTween?.timeScale(2.2); });
  tv.addEventListener('pointerleave', () => { hovering = false; scrollTween?.timeScale(1); });

  ScrollTrigger.create({
    trigger: root,
    start: 'top 70%',
    end: 'bottom 30%',
    onToggle: (self) => {
      inView = self.isActive;
      if (inView) scrollTween?.play(); else scrollTween?.pause();
      if (inView && !reduce) burst(600);
    },
  });

  // gentle auto-advance when nobody is touching it
  if (!reduce) {
    setInterval(() => {
      if (inView && !hovering && !document.hidden && performance.now() - lastInteract > 14000) show(idx + 1, false);
    }, 9000);
  }
}
