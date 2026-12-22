// Every sound is synthesised here, so there are no audio files to license or load.
let ac: AudioContext | null = null, out: GainNode, verb: ConvolverNode;
let hush = false; export const setHush = (h: boolean) => { hush = h; }; // the title demo plays without sound
export let muted = localStorage.getItem('mute') === '1';
export function wake() {
  if (ac) { void ac.resume(); return; }
  ac = new AudioContext(); out = ac.createGain(); out.gain.value = muted ? 0 : 0.7; out.connect(ac.destination);
  const len = ac.sampleRate * 3, buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  verb = ac.createConvolver(); verb.buffer = buf; const w = ac.createGain(); w.gain.value = 0.35; verb.connect(w).connect(out);
  if (now) void track.play().catch(() => {});
}
export function toggleMute() { muted = !muted; localStorage.setItem('mute', muted ? '1' : '0'); track.muted = muted; if (ac) out.gain.setTargetAtTime(muted ? 0 : 0.7, ac.currentTime, 0.05); return muted; }
function tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, wet = true, to = f) {
  if (!ac || hush) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); if (wet) g.connect(verb); o.start(t); o.stop(t + dur);
}
function noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass', loop = false, at = 0) {
  if (!ac || hush) return; const n = ac.sampleRate * (loop ? 3 : Math.min(dur, 3)), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at;
  s.buffer = b; s.loop = loop; f.type = type; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); if (!loop) g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t); if (!loop) s.stop(t + dur);
}
export const bell = (f = 196, vol = 0.3) => [[0.5, 1], [1, 1], [1.19, 0.6], [1.5, 0.45], [2, 0.5], [2.74, 0.25], [3.76, 0.15]].forEach(([m, a], i) => tone(f * m, 4.2 - i * 0.45, vol * a * 0.5));
export const click = () => { noise(0.05, 2400, 0.14); tone(320, 0.05, 0.05, 'triangle', 0, false); };
export const page = () => noise(0.22, 3600, 0.07);
export const step = () => noise(0.07, 420, 0.05);
export const blip = (f: number) => tone(f, 0.05, 0.025, 'triangle', 0, false);
export const good = () => [0, 4, 7, 12].forEach((s, i) => tone(392 * 2 ** (s / 12), 0.8, 0.08, 'triangle', i * 0.09));
export const bad = () => { tone(130, 0.7, 0.16, 'sawtooth', 0, true, 62); noise(0.3, 300, 0.16); };
export const spark = () => { noise(0.35, 5200, 0.22, 'highpass'); tone(900, 0.2, 0.05, 'square', 0, false, 120); };
export const thunder = () => { noise(2.8, 160, 0.9, 'lowpass'); noise(0.25, 1800, 0.12); };
export const roar = () => { tone(74, 2.6, 0.34, 'sawtooth', 0, true, 42); noise(2.3, 240, 0.5, 'lowpass'); };
export const oracleHum = () => [220, 277, 330].forEach((f, i) => tone(f, 1.6, 0.045, 'square', i * 0.12, true, f * 1.01));
const track = new Audio(); track.loop = true; track.volume = 0.32; let now = '';
export function music(name: 'title' | 'play' | '') { if (now === name) return; now = name; if (!name) { track.pause(); return; } track.src = `/music/${name}.ogg`; track.muted = muted; if (ac) void track.play().catch(() => {}); }

export const beep = () => tone(880 + Math.random() * 60, 0.05, 0.03, 'square', 0, false);
export const boom = () => { noise(1.4, 220, 1.1, 'lowpass'); noise(0.5, 1200, 0.4); tone(90, 0.9, 0.4, 'sawtooth', 0, true, 30); };
export const splash = () => noise(0.7, 1500, 0.4);
export const lowBat = () => [660, 440, 220].forEach((f, i) => tone(f, 0.22, 0.09, 'square', i * 0.2, false));
export const cluck = () => [900, 1200, 700].forEach((f, i) => tone(f, 0.09, 0.09, 'sawtooth', i * 0.08, false, f * 0.6));
