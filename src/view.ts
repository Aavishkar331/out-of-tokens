import { W, H, covers, type Ev, type Obj, type State } from './sim.ts';
import * as snd from './audio.ts';
const T = 16, NAMES = ['robot', 'boy', 'mate', 'chicken', 'cat', 'key', 'donut', 'seeds', 'peel', 'notes', 'homework', 'beds', 'element', 'fire', 'boom', 'bone', 'fox'], img: Record<string, HTMLImageElement> = {};
export const load = () => Promise.all(NAMES.map(n => new Promise<void>((ok, no) => { const i = new Image(); i.onload = () => ok(); i.onerror = no; i.src = `/art/${n}.png`; img[n] = i; })));
const C: Record<string, string> = { k: '#17141f', w: '#f6efe0', g: '#9aa0ad', G: '#5f6575', r: '#d9483b', R: '#93302f', b: '#4d8fd1', B: '#2c5a92', o: '#e8963c', n: '#7a4a2f', N: '#4f2e20', y: '#ffd35c', c: '#8ee0f2', l: '#8fb84a', s: '#c9b48c', p: '#5a4a6e' };
const PIX: Record<string, string[]> = {
  coffee: ['...w..w.....', '....w..w....', '...w..w.....', '............', '.kkkkkkkk...', '.krrnnrrkkk.', '.krrrrrrk.k.', '.krwrrrrk.k.', '.krwrrrrkkk.', '.krrrrrrk...', '.kRRRRRRk...', '..kkkkkk....'],
  old: ['....l..l....', '...l..l.....', '....l..l....', '............', '.kkkkkkkk...', '.kggllGgkkk.', '.kggggggk.k.', '.kgGggggk.k.', '.kgggGggkkk.', '.kggggggk...', '.kGGGGGGk...', '..kkkkkk....'],
  laptop: ['.kkkkkkkkkk.', '.kccccccwck.', '.kcccccwcck.', '.kccccwccck.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', 'kggggggggggk', 'kgGgGgGgGggk', 'kwwwwwwwwwwk', '.kkkkkkkkkk.'],
  charger: ['............', '...kk..kk...', '...kg..gk...', '..kkkkkkkk..', '..kwwwwwwk..', '..kwwyywwk..', '..kwyywwwk..', '...kwwwwk...', '....kkkk....', '.....kk..kk.', '......kkkk..'],
  phone: ['...kkkkkk...', '...kGGGGk...', '...kccwck...', '...kcwcck...', '...kwccck...', '...kccwck...', '...kcwcck...', '...kGggGk...', '...kGGGGk...', '...kkkkkk...'],
  sock: ['..kkkkk.....', '..krrrk.....', '..kwwwk.....', '..kwwwk.....', '..kwwwk.....', '..kwwwkkk...', '..kwgwwwwk..', '..kwwwgwwk..', '...kwwwwrk..', '....kkkkk...'],
  water: ['...kkkkkk...', '..kc....ck..', '.kkkkkkkkkk.', '.kccwccccck.', '.kkkkkkkkkk.', '.kBbbbbbbBk.', '..kBbbbbBk..', '..kBbbbbBk..', '..kBBBBBBk..', '...kkkkkk...'],
  oil: ['...kkkkkk...', '..kG....Gk..', '.kkkkkkkkkk.', '.kNNoNNNNNk.', '.kkkkkkkkkk.', '.kRrrrrrrRk.', '..kRryyrRk..', '..kRryyrRk..', '..kRRRRRRk..', '...kkkkkk...'],
  bin: ['...kkkkkk...', '.kkggggggkk.', '.kGGGGGGGGk.', '.kkkkkkkkkk.', '..kgGgGgGk..', '..kgGgGgGk..', '..kgGgGgGk..', '..kgGgGgGk..', '..kgGgGgGk..', '..kgGgGgGk..', '...kkkkkk...'],
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export class View {
  g: CanvasRenderingContext2D; s!: State; rx = 0; ry = 0; dir = 0; walking = false; t = 0; look: '' | 'burn' | 'dead' | 'boom' = ''; boomT = 0; shake = 0; puffs: { x: number; y: number; t: number; c: string; vx: number; vy: number }[] = []; floor!: HTMLCanvasElement; pos = new Map<string, [number, number]>(); awake = new Set<string>(); fast = false; sx = 1;
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(public cv: HTMLCanvasElement) {
    this.g = cv.getContext('2d')!; let last = performance.now(); const fit = () => { const b = cv.parentElement!.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2), k = Math.min(b.width / (W * T), b.height / (H * T)), z = k * d >= 3 ? Math.floor(k * d * 2) / 2 / d : k; cv.style.width = `${W * T * z}px`; cv.style.height = `${H * T * z}px`; cv.width = Math.round(W * T * z * d); cv.height = Math.round(H * T * z * d); this.sx = cv.width / (W * T); }; new ResizeObserver(fit).observe(cv.parentElement!); fit();
    const loop = (n: number) => { this.t += Math.min(0.05, (n - last) / 1000); last = n; if (this.s) this.draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  gen = 0;
  set(s: State) { this.gen++; this.walking = false; this.shake = 0; this.s = s; this.rx = s.x; this.ry = s.y; this.dir = 0; this.look = ''; this.puffs = []; this.awake.clear(); this.fed.clear(); this.hole = null; this.used = 0; this.hop = 0; this.low = false; this.air = null; this.labels = true; this.pos.clear(); s.objs.forEach(o => this.pos.set(o.id, [o.x, o.y])); this.held = s.hold; this.gone = new Set(s.objs.filter(o => o.gone).map(o => o.id)); this.fire = new Set(s.fire); this.bake(); }
  held: string | null = null; gone = new Set<string>(); fire = new Set<number>(); fed = new Set<string>();
  bake() {
    const c = (this.floor = document.createElement('canvas')); c.width = W * T; c.height = H * T; const g = c.getContext('2d')!, m = this.s.room.map, wall = (x: number, y: number) => y < 0 || y >= H || x < 0 || x >= W || m[y][x] === '#';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!wall(x, y)) { for (let i = 0; i < 2; i++) { g.fillStyle = ['#c4895a', '#bb8053', '#c98f60', '#b87c50'][(x * 3 + y * 5 + i * 2) % 4]; g.fillRect(x * T, y * T + i * 8, T, 8); g.fillStyle = '#9d6542'; g.fillRect(x * T, y * T + i * 8 + 7, T, 1); if ((x + y * 2 + i) % 3 === 0) g.fillRect(x * T + 5, y * T + i * 8, 1, 7); } if (wall(x, y - 1)) { g.fillStyle = 'rgba(40,20,30,.32)'; g.fillRect(x * T, y * T, T, 4); } if (wall(x - 1, y)) { g.fillStyle = 'rgba(40,20,30,.18)'; g.fillRect(x * T, y * T, 3, T); } }
      else { g.fillStyle = '#2d2742'; g.fillRect(x * T, y * T, T, T); if (!wall(x, y + 1)) { g.fillStyle = '#6d5c8f'; g.fillRect(x * T, y * T + 4, T, 12); g.fillStyle = '#7f6da3'; g.fillRect(x * T, y * T + 4, T, 1); g.fillStyle = '#62527f'; for (let i = 0; i < 2; i++) g.fillRect(x * T + 3 + i * 8, y * T + 5, 2, 8); g.fillStyle = '#4a3d62'; g.fillRect(x * T, y * T + 13, T, 3); } }
    }
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y][x] === 'c') { g.fillStyle = 'rgba(23,16,28,.5)'; g.fillRect(x * T, y * T, T, T); }
    for (const x of [4, 9]) if (wall(x, 0) && !wall(x, 1)) { g.fillStyle = '#e9dcc0'; g.fillRect(x * T + 1, 3, 14, 10); g.fillStyle = '#1b2850'; g.fillRect(x * T + 2, 4, 12, 8); g.fillStyle = '#fff3c4'; if (x === 9) g.fillRect(x * T + 9, 5, 3, 3); else { g.fillRect(x * T + 4, 6, 1, 1); g.fillRect(x * T + 10, 9, 1, 1); } g.fillStyle = '#e9dcc0'; g.fillRect(x * T + 7, 4, 1, 8); }
    if (m[4]?.slice(2, 6) === '....' && !this.s.objs.some(o => o.solid && covers(o, 4, 4) && o.id !== 'you')) { g.fillStyle = '#8c3f52'; g.fillRect(3 * T + 6, 3 * T + 6, 28, 28); g.fillStyle = '#b35a68'; g.fillRect(3 * T + 8, 3 * T + 8, 24, 24); g.fillStyle = '#d98b84'; g.fillRect(3 * T + 12, 3 * T + 12, 16, 16); }
  }
  private pix(rows: string[], x: number, y: number) { rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') { this.g.fillStyle = C[c]; this.g.fillRect(x + i, y + j, 1, 1); } })); }
  private spr(o: Obj, x: number, y: number) { // x,y: top left of the tile in pixels
    const g = this.g, s = o.spr; if (o.id === 'broken') g.filter = 'grayscale(1) brightness(.75)';
    if (s === 'fresh') this.pix(PIX.coffee, x + 2, y + 2); else if (PIX[s]) this.pix(PIX[s], x + 2, y + 3); else { const i = img[s]; if (i) g.drawImage(i, Math.round(x + (16 - i.width) / 2), Math.round(y + (16 - i.height) / 2)); } g.filter = 'none';
  }
  private obj(o: Obj) {
    const g = this.g, t = this.t, [ox, oy] = this.pos.get(o.id)!, x = ox * T, y = oy * T, fr = (n: number) => (Math.floor(t * n) % 2) * 16;
    if (o.id === 'you') { g.drawImage(img.beds, 0, 48, 32, 48, x, y, 32, 48); const up = this.s.ended ? -4 : 0; g.drawImage(img.boy, 0, 0, 16, 11, x + 8, y + 3 + up, 16, 11); if (up) g.drawImage(img.beds, 0, 65, 32, 31, x, y + 17, 32, 31); return; }
    if (o.spr === 'roommate') { g.drawImage(img.beds, 192, 48, 16, 32, x, y, 16, 32); g.drawImage(img.mate, 0, 0, 16, 11, x, y + 1 + (this.awake.has(o.id) ? -5 : 0), 16, 11); if (!this.awake.has(o.id)) { g.fillStyle = '#17141f'; g.fillRect(x + 4, y + 7, 9, 2); g.fillStyle = '#fff'; g.font = "8px 'Jersey 10'"; for (let i = 0; i < 3; i++) { const p = (t * 0.5 + i / 3) % 1; g.globalAlpha = 1 - p; g.fillText('z', x + 12 + p * 7, y + 2 - p * 13); } g.globalAlpha = 1; } else { g.fillStyle = '#ff5a45'; g.fillRect(x + 7, y - 14, 3, 7); g.fillRect(x + 7, y - 5, 3, 2); } return; }
    if (o.spr === 'shelf') { const w = (o.w ?? 1) * 16; g.drawImage(img.element, w === 32 ? 128 : 48, 112, w, 32, x, y - 16, w, 32); return; }
    if (o.spr === 'table') { g.fillStyle = '#17141f'; g.fillRect(x, y + 3, 16, 10); g.fillRect(x + 1, y + 12, 3, 4); g.fillRect(x + 12, y + 12, 3, 4); g.fillStyle = '#a5683f'; g.fillRect(x + 1, y + 4, 14, 5); g.fillStyle = '#7a4a2f'; g.fillRect(x + 1, y + 9, 14, 3); return; }
    if (o.spr === 'door') { g.fillStyle = '#17141f'; g.fillRect(x, y - 4, 16, 20); g.fillStyle = '#9a5a35'; g.fillRect(x + 1, y - 3, 14, 18); g.fillStyle = '#7a4429'; g.fillRect(x + 3, y - 1, 4, 6); g.fillRect(x + 9, y - 1, 4, 6); g.fillRect(x + 3, y + 7, 10, 6); g.fillStyle = '#ffd35c'; g.fillRect(x + 6, y + 6, 5, 5); g.fillStyle = '#17141f'; g.fillRect(x + 8, y + 8, 1, 2); return; }
    if (o.spr === 'boat') { const b = Math.round(Math.sin(t * 2)); g.fillStyle = '#17141f'; g.fillRect(x, y + 6 + b, 16, 6); g.fillRect(x + 2, y + 12 + b, 12, 2); g.fillStyle = '#a5683f'; g.fillRect(x + 1, y + 7 + b, 14, 2); g.fillStyle = '#7a4a2f'; g.fillRect(x + 2, y + 9 + b, 12, 3); return; }
    g.fillStyle = 'rgba(40,20,30,.28)'; g.beginPath(); g.ellipse(x + 8, y + 14, 6, 2, 0, 0, 7); g.fill();
    if (o.spr === 'fox') { g.drawImage(img.fox, fr(2), 0, 16, 16, x, y - 1, 16, 16); return; }
    if (o.spr === 'chicken') { const mad = !this.fed.has(o.id) && this.s.room.id !== 'secret', j = this.awake.has(o.id) ? Math.random() * 3 - 1.5 : 0; g.drawImage(img.chicken, fr(mad ? 5 : 2), 0, 16, 16, x + j, y - 1 + j, 16, 16); if (mad) { g.fillStyle = '#ff5a45'; g.fillRect(x + 1, y - 5, 3, 1); g.fillRect(x + 3, y - 6, 1, 3); g.fillRect(x + 11, y - 6, 1, 3); g.fillRect(x + 11, y - 5, 3, 1); } return; }
    if (o.spr === 'cat') { g.drawImage(img.cat, fr(2), 0, 16, 16, x, y, 16, 16); return; }
    this.spr(o, x, y + Math.sin(t * 2.4 + x) * 0.8);
  }
  puff(x: number, y: number, c: string, n = 10) { for (let i = 0; i < n; i++) this.puffs.push({ x: x * T + 8, y: y * T + 8, t: 0, c, vx: (Math.random() - 0.5) * 46, vy: -Math.random() * 40 - 4 }); }
  draw() {
    const { g, t, s } = this, k = this.sx; g.setTransform(k, 0, 0, k, 0, 0); g.imageSmoothingEnabled = false; if (this.shake > 0 && !this.still) { this.shake -= 0.2; g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); }
    g.drawImage(this.floor, 0, 0); const list: [number, () => void][] = [];
    s.room.map.forEach((r, y) => { const x = r.indexOf('c'); if (x < 0) return; const X = x * T, Y = y * T; this.hole = [x, y]; list.push([Y + 40, () => {
      g.fillStyle = '#17141f'; g.fillRect(X - 2, Y - 7, T + 4, 13); g.fillStyle = '#8f7cb5'; g.fillRect(X - 1, Y - 6, T + 2, 6); g.fillStyle = '#6d5c8f'; g.fillRect(X - 1, Y - 3, T + 2, 3);
      for (let k = 0; k < T + 2; k++) for (let h = 0; h < 5; h++) { g.fillStyle = ((k + h) >> 2) % 2 ? '#17141f' : '#ffd35c'; g.fillRect(X - 1 + k, Y + h, 1, 1); }
      g.fillStyle = '#17141f'; g.fillRect(X - 2, Y + 5, 3, 11); g.fillRect(X + T - 1, Y + 5, 3, 11); g.fillStyle = '#8f7cb5'; g.fillRect(X - 1, Y + 6, 1, 9); g.fillRect(X + T, Y + 6, 1, 9); }]); });
    s.room.map.forEach((r, y) => { for (let x = 0; x < W; x++) if (r[x] === '~') { const X = x * T, Y = y * T; g.fillStyle = '#3f86b8'; g.fillRect(X, Y, T, T); g.fillStyle = '#6fb6d8'; for (let i = 0; i < 3; i++) { const q = (t * 9 + i * 6 + x * 7) % 16; g.fillRect(X + ((x * 5 + i * 5 + y * 3) % 11), Y + Math.floor(q), 4, 1); } if (r[x - 1] !== '~') { g.fillStyle = '#5b3b2a'; g.fillRect(X, Y, 1, T); } if (r[x + 1] !== '~') { g.fillStyle = '#5b3b2a'; g.fillRect(X + 15, Y, 1, T); } } });
    for (const f of this.fire) { const x = f % W, y = (f / W) | 0; list.push([y * T + 12, () => { g.fillStyle = 'rgba(255,140,40,.25)'; g.beginPath(); g.arc(x * T + 8, y * T + 10, 15 + Math.sin(t * 9 + x) * 2, 0, 7); g.fill(); for (let i = 0; i < 3; i++) { const fr = 2 + (Math.floor(t * 9 + i * 2 + x) % 5); g.drawImage(img.fire, fr * 8, 0, 8, 12, x * T + i * 4, y * T + 1 + (i % 2) * 2, 8, 13); } }]); }
    for (const o of s.objs) if (!this.gone.has(o.id) && this.held !== o.id && this.air?.id !== o.id) { const p = this.pos.get(o.id)!; list.push([(p[1] + (o.h ?? 1)) * T - 2, () => this.obj(o)]); }
    const rx = this.rx * T, ry = this.ry * T; list.push([ry + 13, () => { const up = this.hop;
      g.fillStyle = 'rgba(40,20,30,.32)'; g.beginPath(); g.ellipse(rx + 8, ry + 14, 6, 2.4, 0, 0, 7); g.fill(); if (this.look === 'burn') g.filter = 'brightness(.3)'; if (this.look === 'dead') g.filter = 'grayscale(1) brightness(.6)'; if (this.look !== 'boom') g.drawImage(img.robot, this.look ? 0 : this.dir * 16, this.look === 'dead' ? 96 : this.walking ? (Math.floor(t * 10) % 4) * 16 : 0, 16, 16, rx, ry - 3 - up + (this.low ? 7 : 0), 16, this.low ? 9 : 16); g.filter = 'none';
      const h = s.objs.find(o => o.id === this.held); if (h && this.look !== 'boom') { if (img[h.spr] && ['cat', 'fox', 'chicken'].includes(h.spr)) g.drawImage(img[h.spr], 0, 0, 16, 16, rx, ry - 17 - up + (this.low ? 7 : 0), 16, 16); else this.spr(h, rx, ry - 16 - up + (this.low ? 7 : 0)); } }]);
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]());
    this.puffs = this.puffs.filter(p => (p.t += 0.022) < 1); for (const p of this.puffs) { g.globalAlpha = 1 - p.t; g.fillStyle = p.c; const z = 2 + p.t * 3; g.fillRect(p.x + p.vx * p.t, p.y + p.vy * p.t + 26 * p.t * p.t, z, z); } g.globalAlpha = 1;
    if (this.air) { const o = s.objs.find(q => q.id === this.air!.id)!; if (['cat', 'fox', 'chicken'].includes(o.spr)) g.drawImage(img[o.spr], 0, 0, 16, 16, this.air.x * T, this.air.y * T, 16, 16); else this.spr(o, this.air.x * T, this.air.y * T); }
    if (this.look === 'boom') { this.boomT += 0.25; const n = img.boom.width / img.boom.height, f = Math.floor(this.boomT); if (f < n) { const q = img.boom.height; g.drawImage(img.boom, f * q, 0, q, q, rx - 24, ry - 28, 64, 64); } }
    if (this.labels) for (const o of s.objs) if (!this.gone.has(o.id) && this.held !== o.id && !['you', 'shelf', 'table'].includes(o.id)) { const p = this.pos.get(o.id)!, below = o.spr === 'roommate' || o.spr === 'door' || o.spr === 'chicken' || p[1] < 2; g.font = "8px 'Jersey 10'"; g.textAlign = 'center'; const w = g.measureText(o.name).width + 4, x = Math.max(w / 2 + 1, Math.min(W * T - w / 2 - 1, (p[0] + 0.5) * T)), y = below ? (p[1] + (o.h ?? 1)) * T + 6 : p[1] * T - 3; g.fillStyle = 'rgba(23,20,31,.82)'; g.fillRect(x - w / 2, y - 6, w, 8); g.fillStyle = '#f8eed8'; g.fillText(o.name, x, y); g.textAlign = 'left'; }
    if (this.labels && this.hole) { const [hx, hy] = this.hole; g.font = "8px 'Jersey 10'"; g.textAlign = 'center'; const w = g.measureText('low hole').width + 4, x = (hx + 0.5) * T, y = (hy + 1) * T + 9; g.fillStyle = 'rgba(23,20,31,.82)'; g.fillRect(x - w / 2, y - 6, w, 8); g.fillStyle = '#ffd35c'; g.fillText('low hole', x, y); g.textAlign = 'left'; }
    if (s.room.battery) { const left = Math.max(0, 1 - this.used / s.room.battery); g.fillStyle = '#17141f'; g.fillRect(rx + 1, ry + 17, 14, 4); g.fillStyle = left > 0.4 ? '#8fb84a' : '#ff5a45'; g.fillRect(rx + 2, ry + 18, 12 * left, 2); }
  }
  hole: [number, number] | null = null; used = 0; labels = true; hop = 0; low = false; spin = 0; air: { id: string; x: number; y: number } | null = null;
  async play(evs: Ev[], say: (t: string) => void) {
    const gen = this.gen; this.labels = false;
    for (const e of evs) { if (gen !== this.gen) return; switch (e.t) {
      case 'move': { const x0 = this.rx, y0 = this.ry; this.dir = e.x > x0 ? 3 : e.x < x0 ? 2 : e.y < y0 ? 1 : 0; this.walking = true; const jump = e.pace === 'jump', far = Math.abs(e.x - x0) + Math.abs(e.y - y0); this.low = e.pace === 'crawl'; const ms = (jump ? (far > 1 ? 420 : 240) : e.pace === 'run' ? 70 : e.pace === 'crawl' ? 270 : e.slow ? 190 : 120) * (this.fast ? 0.35 : 1), t0 = performance.now(); this.used += e.cost ?? 1; if (!e.slow) snd.beep(); await new Promise<void>(ok => { const f = (n: number) => { if (gen !== this.gen) return ok(); const q = Math.min(1, (n - t0) / ms); this.rx = x0 + (e.x - x0) * q; this.ry = y0 + (e.y - y0) * q; this.hop = jump ? Math.sin(q * Math.PI) * (far > 1 ? 15 : 8) : 0; q < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); if (gen !== this.gen) return; this.walking = false; if (jump) this.puff(this.rx, this.ry + 0.3, '#d9b48a', 5); break; }
      case 'splash': snd.splash(); this.look = 'boom'; this.boomT = 99; this.puff(this.rx, this.ry, '#dff3f7', 26); await sleep(900); break;
      case 'ferry': { const x0 = this.rx, y0 = this.ry, b = this.pos.get('boat')!, bx = b[0], ms = 900 * (this.fast ? 0.35 : 1), t0 = performance.now(); this.dir = e.x > x0 ? 3 : 2; snd.splash(); await new Promise<void>(ok => { const f = (n: number) => { if (gen !== this.gen) return ok(); const q = Math.min(1, (n - t0) / ms), k = Math.max(0, Math.min(1, (q - 0.15) / 0.7)); b[0] = bx + (e.bx - bx) * k; this.rx = q < 0.15 ? x0 + (bx - x0) * q / 0.15 : q > 0.85 ? e.bx + (e.x - e.bx) * (q - 0.85) / 0.15 : b[0]; this.ry = y0 - (q > 0.1 && q < 0.9 ? 0.2 : 0); q < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); if (gen !== this.gen) return; this.rx = e.x; this.ry = y0; break; }
      case 'act': { this.walking = true; for (let i = 0; i < 8; i++) { this.dir = [0, 2, 1, 3][i % 4]; this.hop = i % 2 ? 4 : 0; await sleep(100); if (gen !== this.gen) return; } this.hop = 0; this.dir = 0; this.walking = false; break; }
      case 'throw': { const x0 = this.rx, y0 = this.ry, t0 = performance.now(); this.held = null; snd.click(); await new Promise<void>(ok => { const f = (n: number) => { if (gen !== this.gen) return ok(); const q = Math.min(1, (n - t0) / 420); this.air = { id: e.id, x: x0 + (e.x - x0) * q, y: y0 - 0.8 + (e.y - y0 + 0.8) * q - Math.sin(q * Math.PI) * 1.6 }; q < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); }); if (gen !== this.gen) return; this.pos.set(e.id, [e.x, e.y]); this.air = null; break; }
      case 'take': this.held = e.id; snd.click(); await sleep(180); break;
      case 'drop': this.held = null; this.pos.set(e.id, [e.x!, e.y!]); snd.click(); await sleep(160); break;
      case 'gone': if (this.held === e.id) this.held = null; this.gone.add(e.id); snd.click(); await sleep(140); break;
      case 'open': this.gone.add(e.id); snd.bell(330, 0.15); await sleep(300); break;
      case 'feed': { this.fed.add(e.id); const p = this.pos.get(e.id)!; snd.cluck(); this.puff(p[0], p[1], '#ffd35c', 8); await sleep(500); break; }
      case 'wake': this.awake.add(e.id); if (e.id === 'chicken') snd.cluck(); else snd.bad(); this.shake = 5; await sleep(650); break;
      case 'burn': snd.spark(); this.look = 'burn'; this.shake = 5; this.puff(this.rx, this.ry, '#ff9a3c', 14); this.puff(this.rx, this.ry, '#3b3350', 14); await sleep(800); break;
      case 'boom': snd.boom(); this.look = 'boom'; this.boomT = 0; this.shake = 14; this.puff(this.rx, this.ry, '#ffd35c', 26); this.puff(this.rx, this.ry, '#ff7a3c', 26); await sleep(1100); break;
      case 'douse': snd.splash(); for (const f of this.fire) this.puff(f % W, (f / W) | 0, '#dff3f7', 16); this.fire.clear(); await sleep(650); break;
      case 'bump': snd.bad(); this.shake = 4; this.puff(this.rx, this.ry - 0.4, '#ffd35c', 6); await sleep(350); break;
      case 'dead': snd.lowBat(); this.look = 'dead'; await sleep(800); break;
      case 'say': say(e.text); await sleep(150); break;
    } }
    if (gen === this.gen) this.labels = !this.s.ended;
  }
}
