// Real circuits: rotatable wire tiles, solved with nodal analysis.
export type Rng = () => number;
export const rngFrom = (seed: number): Rng => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export type Kind = 'I' | 'L' | 'T' | 'S' | 'B' | 'V' | '.';
export interface Cell { k: Kind; rot: number; sol: number; r: number; solR: number; fixed: boolean; path: boolean }
export interface Puzzle { cols: number; rows: number; cells: Cell[]; volts: number; amps: number; level: number }
export interface Result { amps: number; short: boolean; live: Set<number>; on: Set<number> }

const BASE: Record<Kind, number[]> = { I: [0, 2], S: [0, 2], B: [0, 2], V: [0, 2], L: [0, 1], T: [0, 1, 2], '.': [] };
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
export const RS = [2, 3, 4, 6, 12];
const BELL_R = 2;
export const ports = (c: Cell) => BASE[c.k].map(p => (p + c.rot) % 4);

export function solve(p: Puzzle): Result {
  const n = p.cells.length, par = Array.from({ length: n * 4 }, (_, i) => i);
  const find = (a: number): number => (par[a] === a ? a : (par[a] = find(par[a])));
  const join = (a: number, b: number) => { par[find(a)] = find(b); };
  const has = p.cells.map(c => new Set(ports(c)));
  p.cells.forEach((c, i) => {
    const x = i % p.cols, y = (i / p.cols) | 0;
    for (const d of has[i]) {
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= p.cols || ny >= p.rows) continue;
      const j = ny * p.cols + nx;
      if (has[j].has((d + 2) % 4)) join(i * 4 + d, j * 4 + ((d + 2) % 4));
    }
    if ('ILT'.includes(c.k)) { const q = [...has[i]]; q.slice(1).forEach(d => join(i * 4 + q[0], i * 4 + d)); }
  });
  const v = p.cells.findIndex(c => c.k === 'V'), b = p.cells.findIndex(c => c.k === 'B');
  const plus = find(v * 4), minus = find(v * 4 + 2);
  const live = new Set<number>(), on = new Set<number>();
  if (plus === minus) return { amps: 0, short: true, live, on };
  const res: [number, number, number][] = [];
  p.cells.forEach((c, i) => {
    if (c.k !== 'S' && c.k !== 'B') return;
    const [a, z] = ports(c);
    res.push([find(i * 4 + a), find(i * 4 + z), c.k === 'B' ? BELL_R : c.r]);
  });
  // only nodes tied to the source matter
  const seen = new Set([plus, minus]);
  for (let grew = true; grew;) { grew = false; for (const [a, z] of res) if (seen.has(a) !== seen.has(z)) { seen.add(a); seen.add(z); grew = true; } }
  const unk = [...seen].filter(x => x !== plus && x !== minus), idx = new Map(unk.map((x, i) => [x, i]));
  const m = unk.map(() => new Array(unk.length + 1).fill(0));
  const pot = (x: number) => (x === plus ? p.volts : 0);
  for (const [a, z, r] of res) if (a !== z && seen.has(a)) for (const [s, t] of [[a, z], [z, a]]) {
    const i = idx.get(s); if (i === undefined) continue;
    m[i][i] += 1 / r; const j = idx.get(t);
    if (j === undefined) m[i][unk.length] += pot(t) / r; else m[i][j] -= 1 / r;
  }
  for (let i = 0; i < unk.length; i++) {
    let q = i; for (let k = i + 1; k < unk.length; k++) if (Math.abs(m[k][i]) > Math.abs(m[q][i])) q = k;
    [m[i], m[q]] = [m[q], m[i]];
    if (Math.abs(m[i][i]) < 1e-12) continue;
    for (let k = 0; k < unk.length; k++) if (k !== i) { const f = m[k][i] / m[i][i]; for (let c = i; c <= unk.length; c++) m[k][c] -= f * m[i][c]; }
  }
  const volt = (x: number) => { const i = idx.get(x); return i === undefined ? pot(x) : m[i][unk.length] / m[i][i]; };
  const [ba, bz] = ports(p.cells[b]).map(d => find(b * 4 + d));
  const amps = seen.has(ba) && seen.has(bz) ? Math.abs(volt(ba) - volt(bz)) / BELL_R : 0;
  p.cells.forEach((_, i) => { for (const d of has[i]) { const n = find(i * 4 + d); if (n === plus) live.add(i); if (seen.has(n)) on.add(i); } });
  return { amps, short: false, live, on };
}
export const rings = (p: Puzzle, r = solve(p)) => !r.short && Math.abs(r.amps - p.amps) < p.amps * 0.06;

function walk(cols: number, y0: number, y1: number, start: number, end: number, rng: Rng): [number, number][] {
  for (;;) {
    const path: [number, number][] = [[0, start]], used = new Set([start * cols]);
    for (let g = 0; g < 40; g++) {
      const [x, y] = path[path.length - 1];
      if (x === cols - 1 && y === end) return path;
      const opt = [0, 1, 1, 2, 3].map(d => [x + DX[d], y + DY[d]] as [number, number])
        .filter(([a, b]) => a >= 0 && a < cols && b >= y0 && b <= y1 && !used.has(b * cols + a));
      if (!opt.length) break;
      const s = opt[(rng() * opt.length) | 0]; used.add(s[1] * cols + s[0]); path.push(s);
    }
  }
}
const pick = <T,>(a: T[], r: Rng) => a[(r() * a.length) | 0];

/** level 0 loop, 1 one stone, 2 two in series, 3 parallel, 4 the Eighth Bell */
export function makePuzzle(level: number, rng: Rng, locked = 0): Puzzle {
  const cols = [4, 4, 5, 5, 6][level], rows = 5, m = 2, par = level >= 3;
  for (;;) {
    const cells: Cell[] = Array.from({ length: cols * rows }, () => ({ k: '.', rot: 0, sol: 0, r: 0, solR: 0, fixed: false, path: false }));
    const put = (x: number, y: number, dirs: number[]) => {
      const c = cells[y * cols + x]; c.path = true;
      if (dirs.length === 3) { c.k = 'T'; c.sol = [0, 1, 2, 3].find(r => [r, r + 1, r + 2].every(d => dirs.includes(d % 4)))!; }
      else if ((dirs[0] + 2) % 4 === dirs[1]) { c.k = 'I'; c.sol = dirs[0] % 2; }
      else { c.k = 'L'; c.sol = [0, 1, 2, 3].find(r => dirs.includes(r) && dirs.includes((r + 1) % 4))!; }
    };
    const lay = (path: [number, number][], ends: number) => path.forEach(([x, y], i) => {
      const dir = (q?: [number, number]) => (q ? DX.findIndex((_, d) => x + DX[d] === q[0] && y + DY[d] === q[1]) : ends);
      put(x, y, [dir(path[i - 1]), dir(path[i + 1])]);
    });
    const straights = (y0: number, y1: number) => cells.filter((c, i) => c.k === 'I' && ((i / cols) | 0) >= y0 && ((i / cols) | 0) <= y1);
    const stones: Cell[] = []; let total = BELL_R;
    const stone = (c: Cell, r: number) => { c.k = 'S'; c.fixed = true; c.rot = c.sol; c.solR = r; stones.push(c); };
    if (par) {
      put(0, 1, [0, 1, 2]); put(0, 0, [1, 2]); put(cols - 1, 1, [0, 2, 3]); put(cols - 1, 0, [2, 3]);
      for (let x = 1; x < cols - 1; x++) { put(x, 0, [1, 3]); put(x, 1, [1, 3]); }
      const [a, b, t] = pick([[3, 6, 2], [6, 3, 2], [4, 4, 2], [6, 6, 3], [4, 12, 3], [12, 6, 4]], rng);
      stone(cells[1 + ((rng() * (cols - 2)) | 0)], a); stone(cells[cols + 1 + ((rng() * (cols - 2)) | 0)], b); total += t;
    } else lay(walk(cols, 0, m - 1, m - 1, m - 1, rng), 2);
    lay(walk(cols, m + 1, rows - 1, m + 1, m + 1, rng), 0);
    const need = level === 1 ? 1 : level === 2 ? 2 : level === 4 ? 1 : 0;
    const free = level === 4 ? straights(3, 4) : straights(0, 4);
    if (free.length < need) continue;
    for (let i = 0; i < need; i++) { const c = free.splice((rng() * free.length) | 0, 1)[0], r = pick(RS, rng); stone(c, r); total += r; }
    Object.assign(cells[m * cols], { k: 'V', fixed: true }); Object.assign(cells[m * cols + cols - 1], { k: 'B', fixed: true });
    const amps = level === 0 ? 3 : pick([1, 2, 3], rng);
    const p: Puzzle = { cols, rows, cells, volts: amps * total, amps, level };
    stones.forEach(s => (s.r = pick(RS.filter(r => r !== s.solR), rng)));
    for (const c of cells) {
      if (c.k === '.' && rng() < 0.7) { c.k = pick<Kind>(['I', 'L', 'L', 'T'], rng); c.rot = (rng() * 4) | 0; }
      else if (c.path && !c.fixed) c.rot = c.k === 'I' ? 1 - c.sol : (c.sol + 1 + ((rng() * 3) | 0)) % 4;
    }
    const wires = cells.filter(c => c.path && !c.fixed);
    for (let i = 0; i < Math.min(locked, wires.length - 3); i++) { const c = wires.splice((rng() * wires.length) | 0, 1)[0]; c.rot = c.sol; c.fixed = true; }
    if (!rings(p)) return p;
  }
}
