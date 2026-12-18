/** Process tabs: keyboard-accessible tablist, typewriter copy, auto-advance with progress bar. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { sfx } from './sound';

gsap.registerPlugin(ScrollTrigger);

document.querySelectorAll<HTMLElement>('[data-process]').forEach((root) => {
  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-ptab]'));
  const panels = Array.from(root.querySelectorAll<HTMLElement>('[data-ppanel]'));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DURATION = 8;
  let current = 0;
  let typing = 0;
  let bar: gsap.core.Tween | null = null;
  let userTook = false;
  let inView = false;

  const type = (el: HTMLElement) => {
    const full = el.dataset.type || '';
    if (reduce) { el.textContent = full; return; }
    window.clearInterval(typing);
    let i = 0;
    el.textContent = '';
    typing = window.setInterval(() => {
      i += 2;
      el.textContent = full.slice(0, i);
      if (i >= full.length) window.clearInterval(typing);
    }, 16);
  };

  const runBar = () => {
    bar?.kill();
    const i = tabs[current].querySelector('i');
    if (!i) return;
    gsap.set(root.querySelectorAll('.ptab__bar i'), { scaleX: 0 });
    if (userTook || reduce || !inView) return;
    bar = gsap.to(i, { scaleX: 1, duration: DURATION, ease: 'none', onComplete: () => select((current + 1) % tabs.length, false) });
  };

  const select = (i: number, byUser = true) => {
    if (byUser) userTook = true;
    current = i;
    tabs.forEach((t, k) => {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    panels.forEach((p, k) => (p.hidden = k !== i));
    const panel = panels[i];
    const txt = panel.querySelector<HTMLElement>('[data-type]');
    if (txt) type(txt);
    if (!reduce) {
      gsap.fromTo(panel.querySelector('.ppanel__title'), { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'expo.out' });
      gsap.fromTo(panel.querySelectorAll('.ppanel__out li'), { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, stagger: 0.06, delay: 0.25 });
      gsap.fromTo(panel.querySelector('.ppanel__screen img'), { scale: 0.6, rotate: -20, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 0.9, ease: 'back.out(1.8)' });
    }
    if (byUser) sfx('tick');
    runBar();
  };

  tabs.forEach((t, k) => {
    t.addEventListener('click', () => select(k));
    t.addEventListener('keydown', (e) => {
      let n = -1;
      if (e.key === 'ArrowRight') n = (k + 1) % tabs.length;
      if (e.key === 'ArrowLeft') n = (k - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = tabs.length - 1;
      if (n >= 0) { e.preventDefault(); select(n); tabs[n].focus(); }
    });
  });

  ScrollTrigger.create({
    trigger: root,
    start: 'top 65%',
    end: 'bottom 35%',
    onToggle: (s) => {
      inView = s.isActive;
      if (inView) runBar(); else bar?.pause();
    },
    onEnter: () => { const t = panels[current].querySelector<HTMLElement>('[data-type]'); if (t) type(t); },
  });
});
