/**
 * Sound: seven soundscapes made live with the Web Audio API (no audio files to download) + tiny UI clicks.
 * Off by default. The header's SOUND button opens a small picker; the choice and the volume are remembered,
 * and a remembered soundscape starts again on the first tap or key press (browsers need a gesture first).
 */
const PREF = 'upgate-sound';
const VOL = 'upgate-volume';

type Bus = GainNode;
type Scape = { wet: number; start: (bus: Bus) => () => void };

let ctx: AudioContext | null = null;
let master: GainNode;
let verbIn: GainNode;
let noise: Record<'white' | 'pink' | 'brown', AudioBuffer>;
let current: { id: string; bus: GainNode; stop: () => void } | null = null;
let enabled = false;
let volume = 0.7;

/* ── building blocks ── */
function impulse(c: AudioContext, seconds: number, decay: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

function makeNoise(c: AudioContext, kind: 'white' | 'pink' | 'brown') {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w * 0.5;
    else if (kind === 'pink') {
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    } else {
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.5;
    }
  }
  return buf;
}

const now = () => ctx!.currentTime;
const gain = (v: number) => { const g = ctx!.createGain(); g.gain.value = v; return g; };
const filter = (type: BiquadFilterType, f: number, q = 0.7) => { const b = ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const osc = (type: OscillatorType, f: number) => { const o = ctx!.createOscillator(); o.type = type; o.frequency.value = f; return o; };
const pan = (p: number) => { const s = ctx!.createStereoPanner(); s.pan.value = p; return s; };
const bed = (kind: keyof typeof noise) => { const s = ctx!.createBufferSource(); s.buffer = noise[kind]; s.loop = true; s.start(); return s; };
const shot = (kind: keyof typeof noise, t: number, dur: number) => { const s = ctx!.createBufferSource(); s.buffer = noise[kind]; s.start(t, Math.random() * 3, dur); return s; };
const every = (ms: number, fn: () => void) => { const id = window.setInterval(fn, ms); return () => clearInterval(id); };
/** a note with a soft attack and an exponential tail */
const env = (g: GainNode, t: number, peak: number, attack: number, tail: number) => {
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + tail);
};

/* ── the soundscapes ── */
const SCAPES: Record<string, Scape> = {
  // soft major-ninth chords in a quiet room
  hush: {
    wet: 0.9,
    start(bus) {
      const air = bed('pink');
      air.connect(filter('lowpass', 650)).connect(gain(0.05)).connect(bus);
      const CHORDS = [[130.81, 196.0, 246.94, 293.66, 329.63], [110.0, 164.81, 196.0, 246.94, 261.63], [87.31, 130.81, 164.81, 196.0, 220.0], [98.0, 146.83, 196.0, 220.0, 246.94]];
      let i = 0;
      const chord = () => {
        const t = now();
        CHORDS[i++ % CHORDS.length].forEach((f, k) => {
          const o = osc(k % 2 ? 'sine' : 'triangle', f);
          o.detune.value = (Math.random() - 0.5) * 10;
          const g = gain(0);
          const peak = 0.05 / (1 + k * 0.45);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(peak, t + 2.8 + k * 0.15);
          g.gain.linearRampToValueAtTime(peak * 0.7, t + 6);
          g.gain.linearRampToValueAtTime(0, t + 10);
          o.connect(filter('lowpass', 900 + k * 180)).connect(g).connect(bus);
          o.start(t);
          o.stop(t + 10.2);
        });
      };
      chord();
      const stop = every(7600, chord);
      return () => { stop(); air.stop(); };
    },
  },

  // rain on the glass: a soft hiss, a roof far off, drops tapping close by
  rain: {
    wet: 0.35,
    start(bus) {
      const hiss = bed('pink');
      const hg = gain(0.2);
      hiss.connect(filter('highpass', 450)).connect(filter('lowpass', 6500)).connect(hg).connect(bus);
      const swell = osc('sine', 0.06);
      swell.connect(gain(0.06)).connect(hg.gain);
      swell.start();
      const roof = bed('brown');
      roof.connect(filter('lowpass', 240)).connect(gain(0.3)).connect(bus);
      const drop = () => {
        const t = now() + Math.random() * 0.08;
        const g = gain(0);
        env(g, t, 0.04 + Math.random() * 0.1, 0.002, 0.03 + Math.random() * 0.06);
        shot('white', t, 0.12).connect(filter('bandpass', 2200 + Math.random() * 4200, 5 + Math.random() * 7)).connect(g).connect(pan(Math.random() * 1.6 - 0.8)).connect(bus);
      };
      const stop = every(45, () => Math.random() < 0.5 && drop());
      return () => { stop(); hiss.stop(); roof.stop(); swell.stop(); };
    },
  },

  // a tanpura: Pa · Sa · Sa · low Sa, each string buzzing as it rings
  tanpura: {
    wet: 0.8,
    start(bus) {
      const SA = 138.59; // C#
      const strings = [SA * 0.75, SA, SA, SA / 2];
      let i = 0;
      const pluck = () => {
        const f = strings[i++ % strings.length];
        const t = now() + 0.02;
        const e = gain(0);
        env(e, t, 0.08, 0.015, 4.4);
        const jawari = filter('bandpass', f * 3, 1.4);
        jawari.frequency.setValueAtTime(f * 2, t);
        jawari.frequency.linearRampToValueAtTime(f * 9, t + 1.4);
        jawari.frequency.linearRampToValueAtTime(f * 4, t + 4.2);
        const body = filter('lowpass', 1400);
        [1, 1.0028].forEach((d) => {
          const o = osc('sawtooth', f * d);
          o.connect(jawari);
          o.connect(body);
          o.start(t);
          o.stop(t + 4.6);
        });
        jawari.connect(e);
        body.connect(gain(0.35)).connect(e);
        e.connect(bus);
      };
      pluck();
      const stop = every(1150, pluck);
      const hum = osc('sine', SA / 2);
      hum.connect(gain(0.018)).connect(bus);
      hum.start();
      return () => { stop(); hum.stop(); };
    },
  },

  // a warm field after dark: crickets left, right and far, a little wind
  crickets: {
    wet: 0.45,
    start(bus) {
      const wind = bed('brown');
      const wg = gain(0.12);
      wind.connect(filter('lowpass', 380)).connect(wg).connect(bus);
      const gust = osc('sine', 0.05);
      gust.connect(gain(0.05)).connect(wg.gain);
      gust.start();
      const voices = [
        { f: 4350, p: -0.6, odds: 0.55 },
        { f: 4780, p: 0.55, odds: 0.45 },
        { f: 5150, p: 0.05, odds: 0.3 },
      ];
      const chirp = (v: (typeof voices)[number]) => {
        const t = now() + Math.random() * 0.15;
        const o = osc('sine', v.f + Math.random() * 90);
        const g = gain(0);
        const n = 2 + Math.floor(Math.random() * 3);
        for (let k = 0; k < n; k++) {
          const s = t + k * 0.048;
          g.gain.setValueAtTime(0, s);
          g.gain.linearRampToValueAtTime(0.016, s + 0.008);
          g.gain.linearRampToValueAtTime(0, s + 0.032);
        }
        o.connect(g).connect(pan(v.p)).connect(bus);
        o.start(t);
        o.stop(t + 0.3);
      };
      const stop = every(620, () => voices.forEach((v) => Math.random() < v.odds && chirp(v)));
      return () => { stop(); wind.stop(); gust.stop(); };
    },
  },

  // slow waves rolling in, a little foam as each one breaks
  ocean: {
    wet: 0.3,
    start(bus) {
      const sea = bed('brown');
      const lp = filter('lowpass', 450);
      const g = gain(0.12);
      sea.connect(lp).connect(g).connect(bus);
      const foam = bed('white');
      const fg = gain(0);
      foam.connect(filter('highpass', 2600)).connect(fg).connect(bus);
      let timer = 0;
      const wave = () => {
        const t = now();
        const d = 7 + Math.random() * 3.5;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0.5, t + d * 0.42);
        g.gain.linearRampToValueAtTime(0.12, t + d);
        lp.frequency.cancelScheduledValues(t);
        lp.frequency.setValueAtTime(lp.frequency.value, t);
        lp.frequency.linearRampToValueAtTime(1300, t + d * 0.42);
        lp.frequency.linearRampToValueAtTime(450, t + d);
        fg.gain.cancelScheduledValues(t);
        fg.gain.setValueAtTime(0, t + d * 0.36);
        fg.gain.linearRampToValueAtTime(0.045, t + d * 0.46);
        fg.gain.linearRampToValueAtTime(0, t + d * 0.85);
        timer = window.setTimeout(wave, d * 1000);
      };
      wave();
      return () => { clearTimeout(timer); sea.stop(); foam.stop(); };
    },
  },

  // a small tune on a wound-up music box, never quite the same twice
  musicbox: {
    wet: 0.85,
    start(bus) {
      const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      const tine = (f: number, t: number, v: number) => {
        ([[1, v], [2.76, v * 0.3], [5.4, v * 0.1]] as const).forEach(([m, a]) => {
          const o = osc('sine', f * m);
          const g = gain(0);
          env(g, t, a, 0.004, 2.4 / m + 0.25);
          o.connect(g).connect(bus);
          o.start(t);
          o.stop(t + 2.9);
        });
      };
      let step = 0, idx = 3;
      const tick = () => {
        step++;
        if (step % 16 >= 12 || Math.random() < 0.16) return; // breathe between phrases
        const t = now() + 0.04;
        idx = Math.min(SCALE.length - 1, Math.max(0, idx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        tine(SCALE[idx], t, 0.045);
        if (step % 4 === 1) tine(SCALE[(idx + 5) % 5] / 2, t, 0.03);
      };
      const stop = every(390, tick);
      return () => stop();
    },
  },

  // a record's crackle and slow late-night piano chords
  vinyl: {
    wet: 0.6,
    start(bus) {
      const hiss = bed('pink');
      hiss.connect(filter('highpass', 1300)).connect(filter('lowpass', 5200)).connect(gain(0.02)).connect(bus);
      const crackle = () => {
        const t = now() + Math.random() * 0.06;
        const g = gain(0);
        env(g, t, 0.03 + Math.random() * 0.1, 0.001, 0.005 + Math.random() * 0.012);
        shot('white', t, 0.03).connect(filter('highpass', 1600)).connect(g).connect(bus);
      };
      const stopC = every(70, () => Math.random() < 0.33 && crackle());
      const CH = [[146.83, 220.0, 261.63, 349.23, 329.63], [98.0, 246.94, 349.23, 329.63, 440.0], [130.81, 246.94, 329.63, 392.0, 293.66], [110.0, 196.0, 261.63, 329.63, 392.0]];
      const key = (f: number, t: number, v: number) => {
        const lp = filter('lowpass', 1700);
        const g = gain(0);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + 0.012);
        g.gain.exponentialRampToValueAtTime(v * 0.3, t + 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
        const a = osc('triangle', f), b = osc('sine', f * 2);
        a.connect(lp);
        b.connect(gain(0.18)).connect(lp);
        lp.connect(g).connect(bus);
        [a, b].forEach((o) => { o.start(t); o.stop(t + 3.5); });
      };
      let i = 0;
      const bar = () => {
        const t = now() + 0.05;
        const c = CH[i++ % CH.length];
        c.forEach((f, k) => key(f, t + k * 0.035 + Math.random() * 0.02, k === 0 ? 0.07 : 0.032));
        if (Math.random() < 0.7) key(c[2 + Math.floor(Math.random() * 3)] * 2, t + 1.5 + Math.random() * 0.4, 0.024);
      };
      bar();
      const stopB = every(3300, bar);
      return () => { stopC(); stopB(); hiss.stop(); };
    },
  },
};

/* ── the engine ── */
function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx, 3.6, 2.6);
  verbIn = ctx.createGain();
  verbIn.connect(verb).connect(gain(0.5)).connect(master);
  noise = { white: makeNoise(ctx, 'white'), pink: makeNoise(ctx, 'pink'), brown: makeNoise(ctx, 'brown') };
  return ctx;
}

function setUI(id: string) {
  const on = id !== 'off';
  document.documentElement.classList.toggle('sound-on', on);
  document.querySelectorAll<HTMLInputElement>('input[name="soundscape"]').forEach((r) => (r.checked = r.value === id));
  document.querySelectorAll('[data-sound-toggle]').forEach((b) => b.setAttribute('data-playing', String(on)));
}

async function play(id: string) {
  const c = ensure();
  await c.resume();
  const t = c.currentTime;
  if (current) {
    const old = current;
    old.bus.gain.cancelScheduledValues(t);
    old.bus.gain.setValueAtTime(old.bus.gain.value, t);
    old.bus.gain.linearRampToValueAtTime(0, t + 1.2);
    window.setTimeout(() => { old.stop(); old.bus.disconnect(); }, 1400);
    current = null;
  }
  const scape = SCAPES[id];
  enabled = !!scape;
  setUI(scape ? id : 'off');
  if (!scape) return;
  const bus = c.createGain();
  bus.gain.value = 0;
  bus.connect(master);
  const send = gain(scape.wet);
  bus.connect(send).connect(verbIn);
  const stop = scape.start(bus);
  bus.gain.linearRampToValueAtTime(1, t + 1.8);
  current = { id, bus, stop };
}

export function sfx(kind: 'tick' | 'pop' | 'whoosh' = 'tick') {
  if (!enabled || !ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  const [f0, f1, dur, vol] =
    kind === 'tick' ? [1900, 1300, 0.05, 0.025] : kind === 'pop' ? [620, 260, 0.12, 0.06] : [220, 880, 0.35, 0.03];
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol * volume, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export function initSound() {
  const button = document.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  const panel = document.querySelector<HTMLElement>('[data-sound-panel]');
  const slider = document.querySelector<HTMLInputElement>('[data-sound-volume]');
  volume = Math.min(1, Math.max(0, Number(read(VOL) ?? 0.7)));
  if (slider) slider.value = String(Math.round(volume * 100));
  let pref = read(PREF) || 'off';
  if (pref === 'on') pref = 'hush'; // the old single ambient
  if (!SCAPES[pref]) pref = 'off';
  setUI('off');
  document.querySelectorAll<HTMLInputElement>('input[name="soundscape"]').forEach((r) => (r.checked = r.value === pref));

  const open = (v: boolean) => {
    if (!button || !panel) return;
    panel.hidden = !v;
    button.setAttribute('aria-expanded', String(v));
    if (v) (panel.querySelector<HTMLInputElement>('input[name="soundscape"]:checked') || panel.querySelector('input'))?.focus();
  };
  button?.addEventListener('click', () => open(!!panel?.hidden));
  panel?.addEventListener('change', (e) => {
    const r = e.target as HTMLInputElement;
    if (r.name !== 'soundscape') return;
    save(PREF, r.value);
    play(r.value);
  });
  slider?.addEventListener('input', () => {
    volume = Number(slider.value) / 100;
    save(VOL, String(volume));
    if (ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel && !panel.hidden) {
      open(false);
      button?.focus();
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!panel || panel.hidden) return;
    const t = e.target as Node;
    if (!panel.contains(t) && !button?.contains(t)) open(false);
  });

  if (pref !== 'off') {
    // browsers need a gesture before audio — start on the first one
    const once = (e: Event) => {
      window.removeEventListener('pointerdown', once);
      window.removeEventListener('keydown', once);
      if (button?.contains(e.target as Node) || panel?.contains(e.target as Node)) return; // the picker handles it
      if (!current) play(pref);
    };
    window.addEventListener('pointerdown', once);
    window.addEventListener('keydown', once);
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (enabled) ctx.resume();
  });
}
