/** Museum motion: smooth scroll, opening doorways, the long-gallery walk, labels, spotlight, lightbox. */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll<T>(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HUD = 52;

let lenis: Lenis | null = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.11 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis!.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  (window as unknown as { __lenis: Lenis }).__lenis = lenis;
}
const go = (hash: string) => {
  const el = $(hash);
  if (!el) return;
  if (lenis) lenis.scrollTo(el, { offset: hash === '#foyer' ? 0 : -HUD, duration: 1.4 });
  else el.scrollIntoView();
};

/* Museum map */
const plan = $('#plan')!;
const openers = $$('[data-map-open]');
const setMap = (open: boolean) => {
  plan.hidden = !open;
  openers.forEach((b) => b.setAttribute('aria-expanded', String(open)));
  document.documentElement.classList.toggle('map-open', open);
  if (open) {
    lenis?.stop();
    $('a', plan)?.focus();
    if (!reduce) {
      gsap.fromTo(plan, { clipPath: 'circle(0% at 94% 3%)' }, { clipPath: 'circle(150% at 94% 3%)', duration: 0.7, ease: 'power3.inOut' });
      gsap.from($$('.plan__grid a'), { opacity: 0, y: 24, stagger: 0.04, delay: 0.25, duration: 0.5 });
    }
  } else lenis?.start();
};
openers.forEach((b) => b.addEventListener('click', () => setMap(true)));
$$('[data-map-close]').forEach((b) => b.addEventListener('click', () => setMap(false)));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !plan.hidden) setMap(false); });
$$<HTMLAnchorElement>('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const h = a.getAttribute('href')!;
    if (h.length < 2) return;
    e.preventDefault();
    if (!plan.hidden) setMap(false);
    go(h);
  }),
);

/* Which room are we in? */
const hudRoom = $('[data-hud-room]');
$$('[data-room]').forEach((r) =>
  ScrollTrigger.create({ trigger: r, start: 'top 45%', end: 'bottom 45%', onToggle: (s) => { if (s.isActive && hudRoom) hudRoom.textContent = r.dataset.room!; } }),
);

/* Lightbox for the Salon */
const lb = $<HTMLDialogElement>('[data-lb]')!;
const lbImg = $<HTMLImageElement>('img', lb)!;
$$('[data-lb-open]').forEach((b) =>
  b.addEventListener('click', () => {
    lbImg.src = b.dataset.src!;
    lbImg.alt = $<HTMLImageElement>('img', b)!.alt;
    $('p', lb)!.textContent = b.dataset.cap!;
    lb.showModal();
    lenis?.stop();
  }),
);
lb.addEventListener('close', () => lenis?.start());
$('[data-lb-close]', lb)!.addEventListener('click', () => lb.close());
lb.addEventListener('click', (e) => { if (e.target === lb) lb.close(); });

/* Torchlight in the Treasury */
$$('[data-spot]').forEach((s) =>
  s.addEventListener('pointermove', (e) => {
    const r = s.getBoundingClientRect();
    s.style.setProperty('--mx', `${e.clientX - r.left}px`);
    s.style.setProperty('--my', `${e.clientY - r.top}px`);
  }),
);

if (!reduce) {
  /* Frames and books lean towards the cursor */
  if (matchMedia('(hover: hover)').matches)
    $$('[data-tilt]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        gsap.to(el, { rotateY: ((e.clientX - r.left) / r.width - 0.5) * 12, rotateX: -((e.clientY - r.top) / r.height - 0.5) * 12, transformPerspective: 900, duration: 0.4 });
      });
      el.addEventListener('pointerleave', () => gsap.to(el, { rotateX: 0, rotateY: 0, duration: 0.7, ease: 'power3.out' }));
    });

  /* Count the visitors in */
  $$('[data-count]').forEach((el) => {
    const n = Number(el.dataset.count), o = { v: 0 };
    el.textContent = '0';
    ScrollTrigger.create({ trigger: el, start: 'top 92%', once: true, onEnter: () => gsap.to(o, { v: n, duration: 1.8, ease: 'power2.out', onUpdate: () => (el.textContent = String(Math.round(o.v))) }) });
  });

  const mm = gsap.matchMedia();
  /* Doorways: the arch opens into the next room */
  mm.add({ wide: '(min-width: 761px)', narrow: '(max-width: 760px)' }, (ctx) => {
    const from = ctx.conditions!.wide ? 'inset(36vh 31vw 0vh 31vw round 19vw 19vw 0vw 0vw)' : 'inset(40vh 12vw 0vh 12vw round 38vw 38vw 0vw 0vw)';
    $$('.door').forEach((d) => {
      const st = { trigger: d, start: 'top top', end: 'bottom bottom', scrub: true };
      gsap.fromTo($('.door__arch', d), { clipPath: from }, { clipPath: 'inset(0vh 0vw 0vh 0vw round 0vw 0vw 0vw 0vw)', ease: 'none', scrollTrigger: st });
      gsap.fromTo($('.door__num', d), { scale: 1, opacity: 0.6 }, { scale: 1.7, opacity: 0, ease: 'none', scrollTrigger: { ...st } });
      gsap.from($('.door__plaque', d), { y: -30, opacity: 0, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: d, start: 'top 70%' } });
    });
  });

  /* The Long Gallery: a horizontal walk past the frames */
  mm.add('(min-width: 900px) and (min-height: 640px)', () => {
    const g = $('[data-hscroll]')!, t = $('.gallery__track', g)!;
    const dist = () => t.scrollWidth - innerWidth;
    const walk = gsap.to(t, { x: () => -dist(), ease: 'none', scrollTrigger: { trigger: g, start: 'top top', end: () => `+=${dist()}`, pin: true, scrub: 0.7, invalidateOnRefresh: true, anticipatePin: 1 } });
    $$('.piece', t).forEach((p) =>
      gsap.from(p, { y: 80, opacity: 0, rotate: 2, duration: 0.8, ease: 'power3.out', scrollTrigger: { trigger: p, containerAnimation: walk, start: 'left 92%' } }),
    );
  });

  /* Sky drifts behind the foyer */
  gsap.to('.foyer__sky', { yPercent: 10, ease: 'none', scrollTrigger: { trigger: '.foyer', start: 'top top', end: 'bottom top', scrub: true } });

  /* Things arrive as you walk up to them */
  const batch = '.exhibit, .vault, .stop, .tablet, .painting, .donors li, .note, .reel, .tray, .clip, .tome, .facts li';
  gsap.set(batch, { opacity: 0, y: 46 });
  ScrollTrigger.batch(batch, { start: 'top 94%', once: true, onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, stagger: 0.07, ease: 'power3.out', overwrite: true }) });
  $$('[data-rise]').forEach((el) => gsap.from(el, { y: 40, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
  $$('.painting__frame').forEach((f, i) => gsap.to(f, { y: [-18, 12, -8, 20][i % 4], ease: 'none', scrollTrigger: { trigger: f, start: 'top bottom', end: 'bottom top', scrub: true } }));
  $$('.stop').forEach((s) => ScrollTrigger.create({ trigger: s, start: 'top 80%', end: 'bottom 20%', toggleClass: 'is-on' }));

  /* Type: the name rises letter by letter, room headings word by word */
  document.fonts.ready.then(() => {
    const name = $('[data-name]');
    if (name) {
      const sp = new SplitText($$('span', name), { type: 'chars' });
      gsap.from(sp.chars, { yPercent: 70, opacity: 0, rotate: 10, stagger: 0.04, duration: 1.1, ease: 'power4.out', delay: 0.1 });
    }
    $$('.room__h, .hand').forEach((h) => {
      const sp = new SplitText(h, { type: 'words' });
      gsap.from(sp.words, { yPercent: 60, opacity: 0, rotate: 4, duration: 0.9, stagger: 0.07, ease: 'power3.out', scrollTrigger: { trigger: h, start: 'top 88%' } });
    });
    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  });
  ScrollTrigger.sort();
}
ScrollTrigger.sort();
ScrollTrigger.refresh();
addEventListener('load', () => ScrollTrigger.refresh());
