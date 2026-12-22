// Top-down pixel kingdom. Art: Ninja Adventure pack by Pixel-Boy and AAA (CC0).
export type Phase = 'day' | 'dusk' | 'night' | 'storm';
export interface Ent { id: string; x: number; y: number; look: string; verb: string; done?: boolean; act: () => void } // x,y in tiles
export const MW = 64, MH = 48, T = 16;
const TINT: Record<Phase, number[]> = { day: [255, 252, 240], dusk: [255, 186, 158], night: [84, 98, 168], storm: [150, 84, 122] };
const N = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const SHEETS = ['house', 'nature', 'floor', 'water', 'ruin', 'element', 'dragon', ...['pip', 'vesk', 'tamsin', 'halvard', 'oracle', ...'abcdefghi'].map(c => 'c_' + c)];
export const img: Record<string, HTMLImageElement> = {};
export const loadArt = () => Promise.all(SHEETS.map(n => new Promise<void>((ok, no) => { const i = new Image(); i.onload = () => ok(); i.onerror = () => no(new Error('art ' + n)); i.src = `/art/${n}.png`; img[n] = i; })));
interface Stamp { s: string; sx: number; sy: number; w: number; h: number; x: number; y: number }
export const SPOTS: Record<string, [number, number]> = { start: [30.5, 30], tamsin: [23, 24], halvard: [28, 16], oracle: [30.5, 13.4], tower: [51.5, 28.2], page1: [9, 21], page2: [27, 42.5], page3: [55, 13],
  v0: [20, 30], v1: [37, 30], v2: [35, 20], v3: [15, 24], v4: [33, 38], v5: [43, 25], vesk: [30.5, 27.4] };

export class World {
  g: CanvasRenderingContext2D; ents: Ent[] = []; x = 30.5 * T; y = 30 * T; dir = 0; moving = false; cam = { x: 0, y: 0 }; phase: Phase = 'day'; tint = [...TINT.day];
  keys = new Set<string>(); busy = true; flash = 0; shake = 0; t = 0; near: Ent | null = null; ringing = false; dread = 0; route: [number, number][] = []; want: Ent | null = null; follow: { x: number; y: number } | null = null;
  onNear: (e: Ent | null, x: number, y: number) => void = () => {}; onStep = () => {}; reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  solid = new Uint8Array(MW * MH); path = new Uint8Array(MW * MH); water = new Uint8Array(MW * MH); stamps: Stamp[] = []; lamps: [number, number, number][] = []; private ground!: HTMLCanvasElement; private dark = document.createElement('canvas'); private stepT = 0;
  constructor(public cv: HTMLCanvasElement) {
    this.g = cv.getContext('2d')!; const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(innerWidth * d); cv.height = Math.round(innerHeight * d); }; fit(); addEventListener('resize', fit); this.build();
    addEventListener('keydown', e => { if (this.busy) return; const k = e.key.toLowerCase(); this.keys.add(k); if ((k === 'e' || k === 'enter' || k === ' ') && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); this.use(); } if (k.startsWith('arrow')) e.preventDefault(); });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase())); addEventListener('blur', () => this.keys.clear());
    cv.addEventListener('pointerdown', e => { if (this.busy) return; const s = this.scale / this.dpr, wx = this.cam.x + e.clientX / s, wy = this.cam.y + e.clientY / s; this.want = this.ents.find(n => !n.done && Math.abs(n.x * T - wx) < 14 && Math.abs(n.y * T - 8 - wy) < 18) ?? null; this.route = this.find(this.want ? this.want.x * T : wx, this.want ? this.want.y * T : wy); });
    let last = performance.now(); const loop = (n: number) => { this.tick(Math.min((n - last) / 1000, 0.05)); last = n; this.draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  get dpr() { return this.cv.width / innerWidth; }
  get scale() { return Math.max(2, Math.round(Math.max(this.cv.height / 215, this.cv.width / 400))); }
  private i(x: number, y: number) { return y * MW + x; }
  private build() {
    const box = (a: Uint8Array, x: number, y: number, w: number, h: number, v = 1) => { for (let j = y; j < y + h; j++) for (let k = x; k < x + w; k++) if (k >= 0 && j >= 0 && k < MW && j < MH) a[this.i(k, j)] = v; };
    const P = this.path, S = this.solid;
    [[7, 26, 48, 2], [30, 14, 2, 30], [25, 13, 12, 4], [25, 24, 12, 7], [20, 24, 6, 2], [10, 19, 2, 8], [8, 19, 6, 3], [50, 21, 4, 8], [53, 13, 2, 9], [35, 19, 2, 6], [14, 23, 2, 4], [18, 27, 3, 4], [43, 24, 2, 3], [24, 38, 14, 3]].forEach(([a, b, c, d]) => box(P, a, b, c, d));
    box(this.water, 0, 41, MW, 7); box(this.water, 48, 4, 13, 7); box(this.water, 51, 3, 8, 1); box(this.water, 40, 33, 6, 4); box(this.water, 41, 32, 4, 1);
    this.water.forEach((w, i) => { if (w) { S[i] = 1; P[i] = 0; } });
    for (const [x, w] of [[26, 3], [33, 3]]) for (let y = 40; y < 45; y++) for (let k = x; k < x + w; k++) { S[this.i(k, y)] = y === 44 ? 1 : 0; }
    const st = (s: string, sx: number, sy: number, w: number, h: number, x: number, y: number, skip = 1, inset = 0) => { this.stamps.push({ s, sx, sy, w, h, x, y }); box(S, x + inset, y + skip, w - inset * 2, h - skip); };
    st('house', 19, 0, 4, 3, 21, 21); st('house', 12, 0, 4, 3, 29, 9); st('house', 0, 15, 1, 3, 27, 10); st('house', 0, 15, 1, 3, 34, 10);
    st('house', 0, 0, 4, 3, 38, 22); st('house', 26, 0, 3, 3, 16, 20); st('house', 8, 0, 4, 3, 38, 27); st('house', 19, 19, 3, 3, 21, 32); st('house', 29, 1, 4, 3, 34, 32); st('house', 29, 4, 3, 4, 13, 29);
    st('house', 25, 7, 4, 7, 50, 20, 4); st('ruin', 0, 0, 4, 3, 5, 15); st('ruin', 11, 0, 3, 3, 12, 15); st('ruin', 0, 3, 2, 2, 5, 22); st('ruin', 2, 3, 1, 3, 14, 19); st('ruin', 3, 4, 1, 2, 7, 18); st('ruin', 9, 5, 2, 2, 12, 22);
    st('element', 6, 1, 1, 1, 28, 25, 0); st('element', 0, 3, 2, 2, 33, 24); st('house', 16, 16, 3, 2, 25, 29); st('house', 19, 16, 3, 2, 34, 28, 1); st('house', 16, 13, 3, 1, 25, 28, 0); st('element', 6, 3, 1, 2, 32, 22); st('house', 3, 15, 2, 2, 26, 16, 1); st('house', 3, 15, 2, 2, 34, 16, 1);
    st('nature', 21, 14, 2, 3, 49, 12); st('nature', 17, 14, 4, 3, 57, 12); st('nature', 15, 14, 2, 2, 46, 6); for (const [x, y] of [[47, 3], [61, 5], [47, 9], [59, 1]]) st('nature', 4, 0, 2, 2, x, y);
    for (const [x, y] of [[22, 24.4], [31, 12], [18, 23], [40, 25], [40, 30], [22.5, 35], [36, 35], [52, 27], [27.5, 13], [34.5, 13], [32.5, 24], [27, 40], [34, 40], [10, 17.5]]) this.lamps.push([x, y, 46]);
    const keep = Object.values(SPOTS), clear = (x: number, y: number, w: number, h: number) => { for (let j = y - 1; j <= y + h; j++) for (let k = x; k < x + w; k++) { const i = this.i(k, j); if (k < 0 || k >= MW || j < 0 || j >= MH) continue; if (S[i] || P[i] || this.water[i] || keep.some(([a, b]) => Math.abs(a - k) < 2 && Math.abs(b - j) < 2)) return false; } return !this.stamps.some(b => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y); };
    for (let y = -1; y < 41; y += 2) for (let x = -1; x < MW; x += 2) { const edge = Math.min(x, y, MW - 2 - x) < 5, r = N(x * 7 + y * 131); if ((edge || r > 0.8) && clear(x, y, 2, 2)) { const swamp = x > 44 && y < 18; st('nature', swamp ? 4 : r > 0.62 || edge && r > 0.3 ? 2 : 0, 0, 2, 2, x, y); } }
    for (let i = 0; i < 230; i++) { const x = (N(i) * MW) | 0, y = (N(i + 500) * 41) | 0; if (clear(x, y, 1, 1)) this.stamps.push({ s: 'nature', sx: (N(i + 9) * 11) | 0, sy: N(i + 3) > 0.7 ? 11 : 10, w: 1, h: 1, x, y: y - 0.001 }); }
    for (let x = 0; x < MW; x++) S[x] = 1; for (let y = 0; y < MH; y++) S[this.i(0, y)] = S[this.i(MW - 1, y)] = 1;
  }
  bake() { // ground never changes, so draw it once
    const c = (this.ground = document.createElement('canvas')); c.width = MW * T; c.height = MH * T; const g = c.getContext('2d')!;
    const at = (a: Uint8Array, x: number, y: number) => x < 0 || y < 0 || x >= MW || y >= MH || a[this.i(x, y)];
    const auto = (a: Uint8Array, x: number, y: number) => { const n = at(a, x, y - 1), s = at(a, x, y + 1), e = at(a, x + 1, y), w = at(a, x - 1, y); return [w && e ? 1 : e ? 0 : w ? 2 : 3, n && s ? 1 : s ? 0 : n ? 2 : 3]; };
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const r = N(x * 3 + y * 91), swamp = x + N(x * 5 + y * 17) * 5 > 48 && y + N(x * 11 + y * 3) * 4 < 20, bx = swamp ? 11 : 0, by = swamp ? 19 : 12, put = (s: string, a: number, b: number) => g.drawImage(img[s], a * T, b * T, T, T, x * T, y * T, T, T);
      put('floor', bx + (r > 0.86 ? 1 + ((r * 1000) | 0) % 4 : 0), by);
      if (this.path[this.i(x, y)]) { const [a, b] = auto(this.path, x, y); put('floor', (swamp ? 11 : 0) + a, (swamp ? 14 : 7) + b); }
      if (this.water[this.i(x, y)]) { const [a, b] = auto(this.water, x, y); put('water', (swamp ? 13 : 0) + a, 6 + b); }
    }
    for (const x0 of [26, 33]) for (let y = 40; y < 45; y++) for (let k = 0; k < 3; k++) g.drawImage(img.water, k * T, (y === 44 ? 14 : 13) * T, T, T, (x0 + k) * T, y * T, T, T);
  }
  free(px: number, py: number) { return [[-5, -5], [5, -5], [-5, 0], [5, 0]].every(([a, b]) => { const x = Math.floor((px + a) / T), y = Math.floor((py + b) / T); return x >= 0 && y >= 0 && x < MW && y < MH && !this.solid[this.i(x, y)]; }); }
  find(wx: number, wy: number): [number, number][] {
    const sx = Math.floor(this.x / T), sy = Math.floor((this.y - 2) / T), gx = Math.floor(wx / T), gy = Math.floor(wy / T), prev = new Int32Array(MW * MH).fill(-1), q = [this.i(sx, sy)]; prev[q[0]] = q[0]; let best = q[0], bd = 1e9;
    for (let h = 0; h < q.length; h++) { const c = q[h], x = c % MW, y = (c / MW) | 0, d = (x - gx) ** 2 + (y - gy) ** 2; if (d < bd) { bd = d; best = c; if (!d) break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = this.i(x + a, y + b); if (x + a >= 0 && x + a < MW && y + b >= 0 && y + b < MH && prev[i] < 0 && !this.solid[i]) { prev[i] = c; q.push(i); } } }
    const out: [number, number][] = []; for (let c = best; c !== prev[c]; c = prev[c]) out.push([(c % MW) * T + 8, ((c / MW) | 0) * T + 11]); return out.reverse();
  }
  use() { const e = this.near; if (e && !this.busy) { this.route = []; this.want = null; this.keys.clear(); const dx = e.x * T - this.x, dy = e.y * T - this.y; this.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0; e.act(); } }
  bolt(s = 1) { this.flash = s; if (!this.reduced) this.shake = s * 4; }
  tick(dt: number) {
    this.t += dt; this.flash = Math.max(0, this.flash - dt * 1.7); this.shake = Math.max(0, this.shake - dt * 6); this.tint.forEach((v, i) => (this.tint[i] += (TINT[this.phase][i] - v) * Math.min(1, dt * 1.5)));
    let vx = 0, vy = 0; const k = this.keys;
    if (!this.busy) {
      vx = +(k.has('arrowright') || k.has('d')) - +(k.has('arrowleft') || k.has('a')); vy = +(k.has('arrowdown') || k.has('s')) - +(k.has('arrowup') || k.has('w'));
      if (vx || vy) { this.route = []; this.want = null; } else if (this.route.length) { const [a, b] = this.route[0], dx = a - this.x, dy = b - this.y; if (Math.hypot(dx, dy) < 2.5) { this.route.shift(); } else { vx = Math.abs(dx) > 1 ? Math.sign(dx) : 0; vy = Math.abs(dy) > 1 ? Math.sign(dy) : 0; } }
    }
    this.moving = !!(vx || vy);
    if (this.moving) { const v = (92 * dt) / (vx && vy ? 1.414 : 1); if (vx) this.dir = vx < 0 ? 2 : 3; else this.dir = vy < 0 ? 1 : 0; if (this.free(this.x + vx * v, this.y)) this.x += vx * v; if (this.free(this.x, this.y + vy * v)) this.y += vy * v; this.stepT += dt; if (this.stepT > 0.27) { this.stepT = 0; this.onStep(); } }
    const s = this.scale, vw = this.cv.width / s, vh = this.cv.height / s, f = this.follow ?? { x: this.x, y: this.y - 8 }, cl = (v: number, m: number) => Math.max(0, Math.min(m, v)), tx = cl(f.x - vw / 2, MW * T - vw), ty = cl(f.y - vh / 2, MH * T - vh), e = Math.min(1, dt * 5); this.cam.x += (tx - this.cam.x) * e; this.cam.y += (ty - this.cam.y) * e;
    const d = (n: Ent) => Math.hypot(n.x * T - this.x, n.y * T - this.y); this.near = this.busy ? null : this.ents.filter(n => !n.done && d(n) < 27).sort((a, b) => d(a) - d(b))[0] ?? null;
    if (this.want && this.near === this.want && d(this.want) < 24) this.use();
    this.onNear(this.near, this.near ? (this.near.x * T - this.cam.x) * s / this.dpr : 0, this.near ? (this.near.y * T - 34 - this.cam.y) * s / this.dpr : 0);
  }
  snap() { const s = this.scale; const f = this.follow ?? this; this.cam.x = f.x - this.cv.width / s / 2; this.cam.y = f.y - this.cv.height / s / 2; }
  private sprite(look: string, x: number, y: number, dir: number, fr: number, z = 1) { const g = this.g; g.fillStyle = 'rgba(20,25,30,.28)'; g.beginPath(); g.ellipse(x, y - 1, 6 * z, 2.6 * z, 0, 0, 7); g.fill(); g.drawImage(img['c_' + look], dir * T, fr * T, T, T, Math.round(x - 8 * z), Math.round(y - 16 * z), T * z, T * z); }
  draw() {
    if (!this.ground) return; const { g, cv, t, scale: s } = this, vw = cv.width / s, vh = cv.height / s; g.setTransform(s, 0, 0, s, 0, 0); g.imageSmoothingEnabled = false;
    const q = (v: number) => Math.round(v * s) / s, cx = q(this.cam.x + (Math.random() - 0.5) * this.shake), cy = q(this.cam.y + (Math.random() - 0.5) * this.shake); g.save(); g.translate(-cx, -cy);
    g.fillStyle = '#5bb8cf'; g.fillRect(cx, cy, vw, vh); g.drawImage(this.ground, 0, 0);
    g.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 46; i++) { const a = (N(i) * MW) | 0, b = 42 + ((N(i + 70) * 6) | 0), p = (t * 0.6 + N(i + 5)) % 1; if (!((a >= 26 && a < 29) || (a >= 33 && a < 36)) || b > 45) g.fillRect(a * T + p * 10, b * T + 8, 6 * Math.sin(p * Math.PI), 1); }
    g.drawImage(img.water, 26 * T, 0, 2 * T, T, 30 * T, 43.4 * T + Math.sin(t * 1.5), 2 * T, T); g.drawImage(img.water, 26 * T, 0, 2 * T, T, 37.5 * T, 42.5 * T + Math.sin(t * 1.3 + 1), 2 * T, T);
    const seen = (x: number, y: number, w: number, h: number) => x < cx + vw && x + w > cx && y < cy + vh && y + h > cy, list: [number, () => void][] = [];
    for (const b of this.stamps) if (seen(b.x * T, b.y * T, b.w * T, b.h * T)) list.push([(b.y + b.h) * T - 3, () => g.drawImage(img[b.s], b.sx * T, b.sy * T, b.w * T, b.h * T, b.x * T, Math.round(b.y) * T, b.w * T, b.h * T)]);
    list.push([13.5 * T, () => { const x = 30.98 * T, y = 13.3 * T, dead = this.phase === 'storm'; g.fillStyle = '#6b4a3f'; g.fillRect(x - 21, y - 5, 42, 9); g.fillStyle = '#c58f5e'; g.fillRect(x - 21, y - 5, 42, 3); if (dead) g.filter = 'grayscale(1) brightness(.6)'; g.drawImage(img.c_oracle, 0, 0, T, T, x - 20, y - 42 + (dead ? 0 : Math.round(Math.sin(t * 2))), 40, 40); g.filter = 'none'; }]);
    list.push([27.1 * T, () => { g.save(); g.translate(52 * T, 21.4 * T); g.scale(1.9, 1.9); g.rotate(this.ringing ? Math.sin(t * 9) * 0.45 : Math.sin(t) * 0.04); [[-3, 0, 6], [-5, 2, 10], [-6, 4, 12], [-6, 6, 12], [-7, 8, 14], [-7, 10, 14], [-9, 12, 18]].forEach(([a, b, w], i) => { g.fillStyle = '#2a1a14'; g.fillRect(a - 1, b, w + 2, 2); g.fillStyle = i % 2 ? '#f0b541' : '#ffd36b'; g.fillRect(a, b, w, 2); g.fillStyle = '#c7772e'; g.fillRect(a + w - 3, b, 3, 2); }); g.fillStyle = '#2a1a14'; g.fillRect(-2, 14, 4, 3); g.restore(); }]);
    if (this.dread > 0) list.push([12 * T, () => { const z = this.dread, bx = 54.5 * T, by = 9 * T; for (let i = 5; i > 0; i--) { g.fillStyle = '#5f8f2e'; g.beginPath(); g.arc(bx + Math.sin(t * 2 + i) * 9 * z, by - 2 - i * 9 * z + 40 * z, 10 * z, 0, 7); g.fill(); } g.drawImage(img.dragon, bx - 22 * z, by - 34 * z + Math.sin(t * 2) * 3, 44 * z, 46 * z); }]);
    for (const e of this.ents) { const x = e.x * T, y = e.y * T; if (e.look === 'none' || !seen(x - 20, y - 40, 40, 60)) continue;
      if (e.look === 'page') { list.push([y, () => { const b = Math.round(Math.sin(t * 3) * 2); g.fillStyle = 'rgba(20,25,30,.28)'; g.fillRect(x - 4, y, 8, 2); g.fillStyle = '#5b3a2c'; g.fillRect(x - 6, y - 15 + b, 12, 14); g.fillStyle = '#fbeec3'; g.fillRect(x - 5, y - 14 + b, 10, 12); g.fillStyle = '#a9805b'; for (let i = 0; i < 4; i++) g.fillRect(x - 3, y - 12 + b + i * 3, 6 - (i % 2) * 2, 1); }]); continue; }
      const dx = this.x - x, dy = this.y - y, dir = Math.hypot(dx, dy) > 56 ? 0 : Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : dy < 0 ? 1 : 0;
      list.push([y, () => { this.sprite(e.look, x, y, dir, 0); if (!e.done) { const b = Math.round(Math.sin(t * 4 + e.x) * 1.5); g.fillStyle = '#2a1a14'; g.fillRect(x - 3, y - 30 + b, 6, 11); g.fillStyle = '#ffd36b'; g.fillRect(x - 2, y - 29 + b, 4, 5); g.fillRect(x - 2, y - 22 + b, 4, 2); } }]); }
    list.push([this.y, () => this.sprite('pip', this.x, this.y, this.dir, this.moving ? ((t * 8) | 0) % 4 : 0)]);
    list.sort((a, b) => a[0] - b[0]).forEach(l => l[1]()); g.restore();
    // light and weather
    const dk = this.dark, dw = Math.ceil(vw), dh = Math.ceil(vh); if (dk.width !== dw || dk.height !== dh) { dk.width = dw; dk.height = dh; } const d = dk.getContext('2d')!; d.globalCompositeOperation = 'source-over'; d.fillStyle = `rgb(${this.tint.map(Math.round).join()})`; d.fillRect(0, 0, dw, dh); d.globalCompositeOperation = 'lighter';
    const dim = 1 - this.tint[1] / 255; if (dim > 0.05) for (const [x, y, r] of [...this.lamps, [this.x / T, this.y / T - 0.5, 38] as [number, number, number], ...(this.phase === 'storm' ? [] : [[31, 12.4, 70] as [number, number, number]]), ...(this.ringing ? [[52, 23.2, 190] as [number, number, number]] : [])]) { const px = x * T - cx, py = y * T - cy; if (px < -r || py < -r || px > dw + r || py > dh + r) continue; const gr = d.createRadialGradient(px, py, 0, px, py, r * (1 + Math.sin(t * 7 + x) * 0.03)); gr.addColorStop(0, `rgba(255,190,96,${dim * 1.3})`); gr.addColorStop(0.5, `rgba(200,120,50,${dim * 0.55})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); d.fillStyle = gr; d.fillRect(px - r, py - r, r * 2, r * 2); }
    g.globalCompositeOperation = 'multiply'; g.imageSmoothingEnabled = true; g.drawImage(dk, 0, 0, dw, dh); g.globalCompositeOperation = 'source-over';
    if (!this.reduced && this.phase !== 'day') { const n = this.phase === 'storm' ? 130 : this.phase === 'night' ? 40 : 0; g.fillStyle = 'rgba(200,225,245,.45)'; for (let i = 0; i < n; i++) { const y = ((N(i) + t * (1.2 + N(i + 3))) % 1) * vh, x = (((N(i + 50) * vw * 1.3 - y * 0.25) % vw) + vw) % vw; g.fillRect(x, y, 1, 6); } }
    if (this.flash > 0) { g.fillStyle = `rgba(255,250,230,${this.flash * (this.reduced ? 0.12 : 0.6)})`; g.fillRect(0, 0, vw, vh); }
  }
}
