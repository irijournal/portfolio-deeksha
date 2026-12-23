/**
 * Small helpers that keep the page smooth while the 3D scenes are being built.
 */

type Sched = { scheduler?: { yield?: () => Promise<void> } };
type Net = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** Hand the page back to the visitor for a moment (scrolls, taps) between two heavy steps. */
export const breathe = (): Promise<void> => {
  const s = (globalThis as Sched).scheduler;
  return s?.yield ? s.yield() : new Promise((r) => setTimeout(r, 0));
};

/** Data saver is on, or the phone has very little memory: show the pictures and skip the 3D. */
export const lite = (): boolean => {
  const n = navigator as Net;
  return !!n.connection?.saveData || (!!n.deviceMemory && n.deviceMemory <= 2);
};

/** Runs once: when the page has finished loading and is idle, or at the first touch, key or scroll. */
export function whenCalm(run: () => void, maxWait = 2500): void {
  let done = false;
  const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;
  const go = () => {
    if (done) return;
    done = true;
    events.forEach((e) => removeEventListener(e, go));
    run();
  };
  events.forEach((e) => addEventListener(e, go, { passive: true, once: true }));
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: maxWait }) : setTimeout(go, 300));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}

/**
 * Call the returned function once per frame. When frames keep taking too long the scene is drawn at a
 * lower resolution; if that does not help (a phone in low-power mode caps every page at 30 fps), it goes
 * back to full sharpness and leaves it there.
 */
export function steady(start: number, apply: (dpr: number) => void, floor = 0.85): () => void {
  let dpr = start, last = 0, n = 0, sum = 0, before = 0, settled = false;
  return () => {
    if (settled) return;
    const now = performance.now();
    const dt = now - last;
    last = now;
    if (dt > 250) return; // the first frame, or back from another tab
    sum += dt;
    if (++n < 24) return;
    const avg = sum / n;
    n = 0;
    sum = 0;
    if (avg <= 24) { settled = before > 0; return; }
    if (before && avg > before * 0.9) { settled = true; apply(start); return; }
    if (dpr <= floor) { settled = true; return; }
    before = avg;
    dpr = Math.max(floor, dpr * 0.78);
    apply(dpr);
  };
}
