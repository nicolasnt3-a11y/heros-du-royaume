// Sons (Kenney, CC0), voix de synthèse (français + néerlandais) et musique générée (WebAudio).

export const SFX = [
  'knifeSlice', 'knifeSlice2', 'drawKnife1', 'drawKnife2', 'drawKnife3', 'chop', 'handleCoins', 'doorOpen_1', 'bookOpen', 'bookFlip1',
  'metalLatch', 'metalClick', 'cloth3', 'footstep00', 'footstep01', 'dropLeather', 'glass_002', 'maximize_003', 'maximize_008',
  'confirmation_001', 'confirmation_003', 'error_005', 'pluck_001', 'glitch_001', 'select_001', 'click_002', 'question_001',
  'jingles_NES03', 'jingles_NES06', 'jingles_NES12', 'jingles_PIZZI01', 'drop_001',
];

const prefs = (() => { try { return JSON.parse(localStorage.getItem('gdc-audio') || '{}'); } catch (e) { return {}; } })();
export const audio = {
  sound: prefs.sound !== false,
  voice: prefs.voice !== false,
  scene: null,
  save() { try { localStorage.setItem('gdc-audio', JSON.stringify({ sound: this.sound, voice: this.voice })); } catch (e) { /* stockage indisponible */ } },
};

const sfxBuffers = new Map();
const sfxLoading = new Set();

function ensureSfxCtx() {
  if (!music.ctx) music.unlock();
  return music.ctx;
}

export function play(name, volume = 0.5) {
  if (!audio.sound || !name) return;
  try {
    const ctx = ensureSfxCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const buf = sfxBuffers.get(name);
    if (buf) {
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      g.gain.value = volume;
      src.buffer = buf;
      src.connect(g);
      g.connect(ctx.destination);
      src.start();
      return;
    }
    if (sfxLoading.has(name)) return;
    sfxLoading.add(name);
    fetch(`assets/sfx/${name}.ogg`)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((decoded) => {
        if (!decoded) return;
        sfxBuffers.set(name, decoded);
        const src = ctx.createBufferSource();
        const g = ctx.createGain();
        g.gain.value = volume;
        src.buffer = decoded;
        src.connect(g);
        g.connect(ctx.destination);
        src.start();
      })
      .catch(() => {});
  } catch (e) { /* son indisponible */ }
}

let voices = [];
function loadVoices() { voices = window.speechSynthesis?.getVoices() || []; }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

function voiceFor(lang) {
  const pref = voices.filter((v) => v.lang?.toLowerCase().startsWith(lang));
  return pref.find((v) => /google|natural|online/i.test(v.name)) || pref[0] || null;
}

// lit une suite de phrases [{text, lang}] ; lang = 'fr' ou 'nl'
export function speak(parts, { interrupt = true } = {}) {
  if (!audio.voice || !window.speechSynthesis) return;
  if (interrupt) speechSynthesis.cancel();
  for (const p of [].concat(parts)) {
    if (!p?.text) continue;
    const u = new SpeechSynthesisUtterance(p.text.replace(/[*…]/g, ' '));
    u.lang = p.lang === 'nl' ? 'nl-NL' : 'fr-FR';
    const v = voiceFor(p.lang === 'nl' ? 'nl' : 'fr');
    if (v) u.voice = v;
    u.rate = p.lang === 'nl' ? 0.85 : 0.95;
    u.pitch = 1.08;
    speechSynthesis.speak(u);
  }
}

export function stopSpeech() { window.speechSynthesis?.cancel(); }

// ------------------------------------------------------------------ musique (directives #9 et #10)
// Composée en direct : un thème par biome, un thème de combat et un thème de boss (100 % synthétisé, libre de droits).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11],
};
const ALL = 'xxxxxxxxxxxxxxxx';
const THEMES = {
  village: { root: 60, scale: 'major', bpm: 92, prog: [0, 3, 4, 0], lead: 'triangle', arp: 'x.x.x.x.x.x.x.x.', pad: true, vol: 0.9 },
  inn: { root: 55, scale: 'major', bpm: 104, prog: [0, 4, 3, 4], lead: 'pluck', arp: 'x..xx..xx..xx.x.', bass: 'x...x...x...x...', hat: '..x...x...x...x.' },
  forest: { root: 64, scale: 'dorian', bpm: 80, prog: [0, 6, 3, 4], lead: 'flute', arp: 'x...x.x.x...x...', pad: true, melody: true },
  cave: { root: 62, scale: 'minor', bpm: 70, prog: [0, 5, 3, 4], lead: 'bell', arp: 'x.....x...x.....', pad: true },
  westfall: { root: 57, scale: 'mixo', bpm: 112, prog: [0, 3, 6, 0], lead: 'pluck', arp: 'x.xx.xx.x.xx.xx.', walk: true, hat: '..x...x...x...x.', kick: 'x.......x.......' },
  duskwood: { root: 60, scale: 'harm', bpm: 72, prog: [0, 5, 3, 4], lead: 'bell', arp: 'x...x...x...x.x.', pad: true },
  swamp: { root: 53, scale: 'dorian', bpm: 76, prog: [0, 2, 3, 2], lead: 'bell', arp: 'x..x..x...x..x..', pad: true },
  jungle: { root: 62, scale: 'dorian', bpm: 106, prog: [0, 3, 0, 4], lead: 'marimba', arp: 'x.xxx.x.x.xxx.x.', kick: 'x..x..x...x..x..', hat: 'x.x.x.x.x.x.x.x.', melody: true },
  snow: { root: 70, scale: 'major', bpm: 70, prog: [0, 5, 3, 4], lead: 'bell', arp: 'x.......x...x...', pad: true },
  volcano: { root: 52, scale: 'phryg', bpm: 96, prog: [0, 1, 0, 6], lead: 'brass', arp: 'x...x.x.x...x.x.', bass: 'x.x.x.x.x.x.x.x.', kick: 'x...x...x...x...', hat: '..x...x...x...x.' },
  combat: { root: 57, scale: 'minor', bpm: 138, prog: [0, 5, 6, 4], lead: 'pluck', arp: ALL, bass: 'x.x.x.x.x.x.x.x.', kick: 'x...x...x...x...', hat: '..x...x...x...x.', snare: '....x.......x...', melody: true },
  boss: { root: 50, scale: 'harm', bpm: 152, prog: [0, 5, 1, 4], lead: 'brass', arp: ALL, bass: ALL, kick: 'x.x.x...x.x.x...', hat: 'x.x.x.x.x.x.x.x.', snare: '....x.......x..x', melody: true },
};

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export const music = {
  ctx: null, bus: null, zone: 'village', combat: null, current: null, step: 0, next: 0, timer: null, noise: null, mel: {},

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.timer) {
        this.next = this.ctx.currentTime + 0.1;
        this.timer = setInterval(() => this.schedule(), 40);
        this.switchTo(this.combat || this.zone);
      }
      return;
    }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.bus = this.ctx.createGain();
      this.bus.gain.value = 0;
      this.bus.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.next = this.ctx.currentTime + 0.1;
      this.timer = setInterval(() => this.schedule(), 40);
      this.switchTo(this.combat || this.zone);
    } catch (e) { this.ctx = null; }
  },

  setZone(z) { this.zone = THEMES[z] ? z : 'village'; if (!this.combat) this.switchTo(this.zone); },

  setCombat(mode) {
    if (mode === this.combat) return;
    this.combat = mode;
    this.switchTo(mode || this.zone);
  },

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.pending = null;
    this.current = null;
    this.combat = null;
    if (this.ctx && this.bus) {
      try {
        const t = this.ctx.currentTime;
        this.bus.gain.cancelScheduledValues(t);
        this.bus.gain.setValueAtTime(0, t);
        if (this.ctx.state === 'running') this.ctx.suspend();
      } catch (e) { /* ignore */ }
    }
  },

  switchTo(name) {
    if (!this.ctx || name === this.current) return;
    const t = this.ctx.currentTime;
    this.bus.gain.cancelScheduledValues(t);
    this.bus.gain.setValueAtTime(this.bus.gain.value, t);
    this.bus.gain.linearRampToValueAtTime(0, t + 0.5);
    this.pending = name;
    setTimeout(() => {
      if (this.pending !== name) return;
      this.current = name; this.step = 0;
      this.next = Math.max(this.next, this.ctx.currentTime + 0.05);
      const t2 = this.ctx.currentTime;
      this.bus.gain.cancelScheduledValues(t2);
      this.bus.gain.setValueAtTime(0, t2);
      this.bus.gain.linearRampToValueAtTime(this.volume(), t2 + 1.2);
    }, 520);
  },

  volume() { return audio.sound ? 0.16 * (THEMES[this.current]?.vol || 1) : 0; },

  scale(th, degree, oct = 0) {
    const sc = SCALES[th.scale];
    const o = Math.floor(degree / sc.length);
    return th.root + sc[((degree % sc.length) + sc.length) % sc.length] + 12 * (o + oct);
  },

  melody(name) {
    if (this.mel[name]) return this.mel[name];
    const r = rng(name.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 7));
    const seq = [];
    let deg = 4;
    for (let i = 0; i < 64; i++) {
      if (r() < 0.45) { seq.push(null); continue; }
      deg = Math.max(0, Math.min(11, deg + Math.round((r() - 0.5) * 4)));
      seq.push(deg);
    }
    this.mel[name] = seq;
    return seq;
  },

  schedule() {
    if (!this.ctx || !this.current) return;
    const th = THEMES[this.current];
    const stepDur = 60 / th.bpm / 4;
    if (!audio.sound) { this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2); this.muted = true; }
    else if (this.muted) { this.muted = false; this.bus.gain.setTargetAtTime(this.volume(), this.ctx.currentTime, 0.5); }
    while (this.next < this.ctx.currentTime + 0.15) {
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16);
      const chord = th.prog[bar % th.prog.length];
      const t = this.next;
      if (s === 0 && th.pad) for (const k of [0, 2, 4]) this.tone(NOTE(this.scale(th, chord + k, -1)), t, stepDur * 16, 'pad', 0.05);
      if (th.arp[s] === 'x') {
        const k = [0, 2, 4, 7][(this.step >> (th.arp === ALL ? 0 : 1)) % 4];
        this.tone(NOTE(this.scale(th, chord + k, 0)), t, stepDur * 1.6, th.lead, 0.07);
      }
      if (th.melody && s % 2 === 0) {
        const m = this.melody(this.current)[((this.step / 2) | 0) % 64];
        if (m != null) this.tone(NOTE(this.scale(th, chord + m, 1)), t, stepDur * 2.5, th.lead === 'brass' ? 'brass' : 'flute', 0.05);
      }
      if (th.bass?.[s] === 'x' || (th.walk && s % 4 === 0)) {
        const walk = th.walk ? [0, 2, 4, 5][(s / 4) | 0] : 0;
        this.tone(NOTE(this.scale(th, chord + walk, -2)), t, stepDur * 1.8, 'bass', 0.11);
      }
      if (th.kick?.[s] === 'x') this.drum('kick', t);
      if (th.hat?.[s] === 'x') this.drum('hat', t);
      if (th.snare?.[s] === 'x') this.drum('snare', t);
      this.next += stepDur;
      this.step++;
    }
  },

  tone(freq, t, dur, kind, vol) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    let out = g;
    o.type = { triangle: 'triangle', pluck: 'sawtooth', flute: 'sine', bell: 'sine', marimba: 'triangle', brass: 'sawtooth', bass: 'triangle', pad: 'sine' }[kind] || 'sine';
    o.frequency.value = freq;
    if (kind === 'pluck' || kind === 'brass') {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(kind === 'brass' ? 1400 : 2600, t);
      f.frequency.exponentialRampToValueAtTime(400, t + dur);
      g.connect(f);
      out = f;
    }
    if (kind === 'flute') {
      const lfo = c.createOscillator();
      const lg = c.createGain();
      lfo.frequency.value = 5; lg.gain.value = freq * 0.006;
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.1);
    }
    const a = kind === 'pad' ? dur * 0.3 : kind === 'flute' ? 0.04 : 0.005;
    const rel = kind === 'bell' ? dur * 2.5 : kind === 'pad' ? dur * 0.6 : dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + rel);
    o.connect(g);
    out.connect(this.bus);
    if (kind === 'bell') {   // harmonique : son de cloche / cristal
      const o2 = c.createOscillator();
      const g2 = c.createGain();
      o2.frequency.value = freq * 2.76;
      g2.gain.setValueAtTime(vol * 0.3, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + rel * 0.5);
      o2.connect(g2); g2.connect(this.bus); o2.start(t); o2.stop(t + rel);
    }
    o.start(t); o.stop(t + a + rel + 0.05);
  },

  drum(kind, t) {
    const c = this.ctx;
    if (kind === 'kick') {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
      g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(this.bus); o.start(t); o.stop(t + 0.25);
      return;
    }
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = kind === 'hat' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'hat' ? 7000 : 1800;
    const g = c.createGain();
    const len = kind === 'hat' ? 0.04 : 0.14;
    g.gain.setValueAtTime(kind === 'hat' ? 0.06 : 0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(this.bus); src.start(t); src.stop(t + len + 0.02);
  },

  thunder() {
    if (!audio.sound || !this.ctx) return;
    try {
      const c = this.ctx;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(120, t);
      f.frequency.linearRampToValueAtTime(280, t + 0.3);
      f.frequency.exponentialRampToValueAtTime(60, t + 2.8);
      const g = c.createGain();
      g.gain.setValueAtTime(0.01, t);
      g.gain.linearRampToValueAtTime(0.45, t + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.0);
      src.connect(f); f.connect(g); g.connect(this.bus);
      src.start(t); src.stop(t + 3.1);
    } catch (e) { /* ignore */ }
  },
};
