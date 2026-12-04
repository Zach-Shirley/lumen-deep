// All sound is generated in code (Web Audio): no samples, nothing to license.
let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, delay: DelayNode;
let muted = localStorage.getItem("lumendeep.muted") === "1";
let musicOn = false;
let timer: number | undefined;
let step = 0;

// A minor pentatonic-ish ladder, one note per tier.
const LADDER = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
const CHORDS = [
  [110, 164.81, 220, 329.63], // Am
  [87.31, 130.81, 174.61, 261.63], // F
  [65.41, 130.81, 196, 329.63], // C
  [98, 146.83, 196, 293.66] // G
];

export function isMuted() { return muted; }

export function unlock() {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  delay = ctx.createDelay(1.5); delay.delayTime.value = 0.46;
  const fb = ctx.createGain(); fb.gain.value = 0.42;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500;
  delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(musicBus);
}

export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("lumendeep.muted", m ? "1" : "0");
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}

function tone(freq: number, t0: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, glide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

export const sfx = {
  drop() { if (ctx) tone(180, ctx.currentTime, 0.18, "sine", 0.3, sfxBus, 0.5); },
  thud(v: number) { if (ctx) tone(120 + Math.random() * 30, ctx.currentTime, 0.12, "sine", Math.min(0.25, v * 0.04), sfxBus, 0.6); },
  merge(tier: number, chain: number) {
    if (!ctx) return;
    const t = ctx.currentTime, f = LADDER[Math.min(tier, LADDER.length - 1)];
    tone(f, t, 0.5, "triangle", 0.36, sfxBus);
    tone(f * 2, t + 0.02, 0.35, "sine", 0.18, sfxBus);
    tone(f * 0.5, t, 0.3, "sine", 0.22, sfxBus, 0.8);
    if (chain >= 2) for (let i = 0; i < Math.min(chain, 5); i++) tone(f * 2 * Math.pow(1.2599, i), t + 0.06 + i * 0.05, 0.25, "sine", 0.14, sfxBus);
  },
  big() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [0, 4, 7, 12, 16].forEach((s, i) => tone(220 * Math.pow(2, s / 12), t + i * 0.07, 0.9, "triangle", 0.25, sfxBus));
  },
  over() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [440, 392, 329.63, 261.63, 196].forEach((f, i) => tone(f, t + i * 0.16, 0.7, "triangle", 0.28, sfxBus, 0.97));
  },
  click() { if (ctx) tone(660, ctx.currentTime, 0.08, "sine", 0.16, sfxBus); }
};

function pad(freq: number, t0: number, dur: number) {
  if (!ctx) return;
  for (const det of [-6, 6]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = det;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(380, t0); lp.frequency.linearRampToValueAtTime(900, t0 + dur * 0.5); lp.frequency.linearRampToValueAtTime(380, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.05, t0 + dur * 0.4); g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    o.connect(lp); lp.connect(g); g.connect(musicBus);
    o.start(t0); o.stop(t0 + dur + 0.1);
  }
}

function schedule() {
  if (!ctx || !musicOn) return;
  const t = ctx.currentTime + 0.1;
  const bar = Math.floor(step / 8) % CHORDS.length;
  const chord = CHORDS[bar];
  if (step % 8 === 0) for (const f of chord) pad(f, t, 6.4);
  // sparse bell arpeggio through the echo
  if (Math.random() < 0.62) {
    const f = chord[Math.floor(Math.random() * chord.length)] * (Math.random() < 0.5 ? 4 : 2);
    if (ctx) { const g = ctx.createGain(); g.gain.value = 0.7; g.connect(delay); g.connect(musicBus); tone(f, t, 1.4, "sine", 0.12, g); }
  }
  step++;
}

export function startMusic() {
  if (!ctx || musicOn) return;
  musicOn = true;
  schedule();
  timer = window.setInterval(schedule, 800);
}
export function stopMusic() { musicOn = false; if (timer) clearInterval(timer); }
