import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { initSound, sfx } from './sound';
import { whenCalm } from '../lib/smooth';
const captureAttribution = () => {}; const track = (..._a: unknown[]) => {};

gsap.registerPlugin(ScrollTrigger, SplitText);

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => Array.from(r.querySelectorAll<T>(s));

captureAttribution();
initSound();

/* ───────── smooth scroll ───────── */
let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true, autoRaf: false, anchors: { offset: -90 } });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis?.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
(window as unknown as { __lenis: Lenis | null }).__lenis = lenis;

/* ───────── header: hide on scroll down, theme over dark sections ───────── */
const header = $('[data-header]');
if (header) {
  let lastY = 0;
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 20);
    const menuOpen = document.documentElement.classList.contains('menu-open');
    if (!menuOpen) header.classList.toggle('is-hidden', y > 240 && y > lastY + 2);
    if (y < lastY - 2) header.classList.remove('is-hidden');
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const darkSections = $$('.dark, [data-theme="dark"]').filter((el) => !el.closest('[data-menu]'));
  const states = new Map<Element, boolean>();
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => states.set(e.target, e.isIntersecting));
      header.classList.toggle('on-dark', [...states.values()].some(Boolean));
    },
    { rootMargin: '-36px 0px -96% 0px' }
  );
  darkSections.forEach((s) => io.observe(s));
}

/* ───────── menu ───────── */
const menu = $<HTMLElement>('[data-menu]');
const openBtn = $<HTMLButtonElement>('[data-menu-open]');
if (menu && openBtn) {
  let open = false;
  const links = $$('.menu__item', menu);
  const show = () => {
    open = true;
    menu.hidden = false;
    document.documentElement.classList.add('menu-open');
    openBtn.setAttribute('aria-expanded', 'true');
    lenis?.stop();
    const r = openBtn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    gsap.fromTo(menu, { clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(150vmax at ${x}px ${y}px)`, duration: reduce ? 0 : 0.9, ease: 'expo.inOut' });
    gsap.fromTo(links, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.06, duration: 0.8, ease: 'expo.out', delay: reduce ? 0 : 0.3 });
    sfx('whoosh');
    setTimeout(() => $<HTMLElement>('[data-menu-close]', menu)?.focus(), 50);
  };
  const hide = () => {
    if (!open) return;
    open = false;
    openBtn.setAttribute('aria-expanded', 'false');
    const r = openBtn.getBoundingClientRect();
    gsap.to(menu, {
      clipPath: `circle(0px at ${r.left + r.width / 2}px ${r.top + r.height / 2}px)`,
      duration: reduce ? 0 : 0.6,
      ease: 'expo.inOut',
      onComplete: () => {
        menu.hidden = true;
        document.documentElement.classList.remove('menu-open');
        lenis?.start();
        openBtn.focus();
      },
    });
  };
  openBtn.addEventListener('click', show);
  $$('[data-menu-close]', menu).forEach((b) => b.addEventListener('click', hide));
  $$('[data-menu-link]', menu).forEach((a) => a.addEventListener('click', () => { lenis?.start(); document.documentElement.classList.remove('menu-open'); }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
    if (e.key === 'Tab' && open) {
      const f = $$<HTMLElement>('a, button', menu).filter((el) => el.offsetParent !== null);
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

/* ───────── text + element reveals ───────── */
function initReveals() {
  if (reduce) return;
  $$('[data-split]').forEach((el) => {
    document.fonts.ready.then(() => {
      const split = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'split-line' });
      gsap.from(split.lines, {
        yPercent: 110,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.08,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    });
  });
  // word-by-word "ink in" for big statements (inline stickers count as words)
  $$('[data-words]').forEach((el) => {
    document.fonts.ready.then(() => {
      const split = SplitText.create(el, { type: 'words', wordsClass: 'w' });
      const targets: Element[] = [...split.words, ...$$('img', el)];
      targets.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      gsap.fromTo(
        targets,
        { opacity: 0.14 },
        { opacity: 1, ease: 'none', stagger: 0.1, scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 52%', scrub: true } }
      );
    });
  });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { opacity: 1, y: 0, scale: 1, duration: 1.1, ease: 'expo.out', stagger: 0.08, overwrite: true }),
  });
  // parallax helpers
  $$('[data-parallax]').forEach((el) => {
    const amt = Number(el.dataset.parallax || 12);
    gsap.fromTo(el, { yPercent: -amt }, { yPercent: amt, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  $$('[data-rotate-scroll]').forEach((el) => {
    gsap.to(el, { rotate: Number(el.dataset.rotateScroll || 30), ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
}
initReveals();

/* ───────── pixel-block transitions (dark ⇄ light) ───────── */
$$('[data-pixels]').forEach((wrap) => {
  const cells = $$('i', wrap);
  if (reduce) return;
  gsap.set(cells, { scaleY: 0 });
  gsap.to(cells, {
    scaleY: 1,
    ease: 'none',
    stagger: { each: 0.02, from: 'random' },
    scrollTrigger: { trigger: wrap, start: 'top 95%', end: 'bottom 55%', scrub: true },
  });
});

/* ───────── marquee speed follows scroll velocity ───────── */
$$('[data-marquee-skew]').forEach((el) => {
  if (reduce) return;
  const to = gsap.quickTo(el, 'skewX', { duration: 0.5, ease: 'power3' });
  ScrollTrigger.create({ onUpdate: (s) => to(gsap.utils.clamp(-8, 8, s.getVelocity() / -400)) });
});

/* ───────── cursor + magnetic ───────── */
if (fine && !reduce) {
  document.documentElement.classList.add('has-cursor');
  const cur = $('.cursor');
  const label = $('.cursor__label');
  if (cur && label) {
    const xTo = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' });
    const yTo = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
    window.addEventListener('pointermove', (e) => { xTo(e.clientX); yTo(e.clientY); }, { passive: true });
    document.addEventListener('pointerover', (e) => {
      const t = (e.target as Element).closest<HTMLElement>('[data-cursor], a, button, input, textarea, select, label');
      if (!t) { cur.classList.remove('is-label', 'is-hover'); return; }
      const txt = t.dataset.cursor;
      if (txt) { label.textContent = txt; cur.classList.add('is-label'); cur.classList.remove('is-hover'); }
      else { cur.classList.add('is-hover'); cur.classList.remove('is-label'); }
    });
  }
  $$('[data-magnetic]').forEach((el) => {
    const xTo = gsap.quickTo(el, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.32);
    });
    el.addEventListener('pointerenter', () => sfx('tick'));
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

/* ───────── 3D tilt cards ───────── */
if (fine && !reduce) {
  $$('[data-tilt]').forEach((el) => {
    gsap.set(el, { transformPerspective: 900 });
    const rx = gsap.quickTo(el, 'rotationX', { duration: 0.5, ease: 'power3' });
    const ry = gsap.quickTo(el, 'rotationY', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      ry(((e.clientX - r.left) / r.width - 0.5) * 14);
      rx(-((e.clientY - r.top) / r.height - 0.5) * 12);
    });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
}

/* ───────── sticker wiggle on hover ───────── */
$$('[data-wiggle]').forEach((el) => {
  el.addEventListener('pointerenter', () => {
    if (reduce) return;
    gsap.fromTo(el, { rotate: -12 }, { rotate: 0, duration: 0.9, ease: 'elastic.out(1.2, 0.3)' });
  });
});

/* ───────── misc ───────── */
$$('[data-to-top]').forEach((b) => b.addEventListener('click', () => (lenis ? lenis.scrollTo(0) : window.scrollTo({ top: 0, behavior: 'smooth' }))));
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest('a');
  if (!a) return;
  const href = a.getAttribute('href') || '';
  if (href.startsWith('mailto:')) track('email_click', { location: location.pathname });
  if (href.includes('wa.me')) track('whatsapp_click', { location: location.pathname });
  if (href.includes('/contact/')) track('cta_click', { label: a.textContent?.trim().slice(0, 40) });
  sfx('pop');
});

/* ───────── page modules: the opening scene starts once the page is calm, the rest as you scroll towards them ───────── */
const near = (el: Element, margin: number, run: () => void) => {
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { rootMargin: `${margin}px 0px` });
  io.observe(el.getClientRects().length ? el : el.parentElement!); // a display:contents mount has no box of its own
};
// big background pictures wait their turn too
$$('[data-art]').forEach((el) => near(el, 900, () => el.style.setProperty(el.dataset.artVar!, `url(${el.dataset.art})`)));

const modules: [sel: string, load: () => Promise<unknown>, margin?: number][] = [
  ['[data-hero-gate]', () => import('./hero-gate')],
  ['[data-gate-viewer]', () => import('./gate-viewer'), 900],
  ['[data-process]', () => import('./process'), 700],
  ['[data-playground]', () => import('./playground'), 500],
  ['[data-dome]', () => import('./dome'), 900],
  ['[data-capsule]', () => import('./capsule'), 1400],
  ['[data-lookout]', () => import('./lookout'), 1400],
];
if (fine && !reduce) modules.push(['[data-trail]', () => import('./trail'), 200]);
modules.forEach(([sel, load, margin]) => {
  const el = $(sel);
  if (!el) return;
  const run = () => load().catch((err) => console.error('[museum] module failed', sel, err));
  if (margin === undefined) whenCalm(run);
  else near(el, margin, run);
});

window.addEventListener('load', () => ScrollTrigger.refresh());
