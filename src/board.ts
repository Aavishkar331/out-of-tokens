import { makePuzzle, rings, solve, RS, type Cell, type Rng } from './circuit';
import * as snd from './audio';
const wire: Record<string, string> = { I: 'M50 0V100', L: 'M50 0V50H100', T: 'M50 0V100M50 50H100', S: 'M50 0V22M50 78V100', B: 'M50 0V18M50 80V100', V: 'M50 0V24M50 76V100' };
const art = (c: Cell) => c.k === '.' ? '' : `<path class="case" d="${wire[c.k]}"/><path class="wire" d="${wire[c.k]}"/>` + (c.k === 'S' ? `<rect class="stone" x="24" y="20" width="52" height="60" rx="12"/>`
  : c.k === 'B' ? `<path class="bell" d="M42 22Q38 58 20 72H80Q62 58 58 22Z"/><circle class="bell" cx="50" cy="77" r="7"/>` : c.k === 'V' ? `<circle class="src" cx="50" cy="50" r="30"/><path class="zap" d="M55 26L38 54H50L45 75L64 45H52Z"/>` : c.k === 'I' ? '' : '<circle class="knot" cx="50" cy="50" r="9"/>');
export interface BoardOpts { level: number; rng: Rng; title: string; locked?: number; fuses?: number; seconds?: number; sub?: string; quit?: string; onTime?: (left: number, total: number) => void }
export const LESSONS = [
  ['A bell needs a loop', 'Lightning only moves if it can leave the rod, pass through the bell, and come all the way home. One gap and nothing happens.', 'Tap a wire to turn it. Join the top of the rod to the top of the bell, and the bottom to the bottom.'],
  ['Stones slow the lightning', 'Push is measured in volts. Stones resist, in ohms. What gets through is current, in amps: amps = volts ÷ ohms.', 'Tap a stone to swap it. The bell itself counts as 2 ohms.'],
  ['In one line, stones add up', 'If lightning must pass one stone and then another, it feels both. 3 ohms and 4 ohms in a row are 7 ohms.', 'Add every stone on the path plus 2 for the bell. Volts ÷ that total should match the amps the bell wants.'],
  ['Two paths are easier than one', 'Side by side, lightning shares the work, so two stones resist less than either alone. Combined = (a × b) ÷ (a + b).', '6 and 3 side by side act like 2. Two equal stones act like half of one.'],
];
export function board(root: HTMLElement, o: BoardOpts): Promise<{ won: boolean; left: number; quit?: boolean }> {
  const p = makePuzzle(o.level, o.rng, o.locked), need = p.volts / p.amps; let fuses = o.fuses ?? 4, over = false;
  if (import.meta.env.DEV) Object.assign(window, { P: p });
  const les = LESSONS[Math.min(o.level, 3)];
  root.innerHTML = `<section class="bench" role="dialog" aria-label="${o.title}"><header><h2></h2><p class="sub"></p></header>
    <div class="grid" style="--c:${p.cols}"></div>
    <aside><div class="gauge"><span><b>${p.volts}</b> volts from the rod</span><span><b>${p.amps}</b> ${p.amps === 1 ? 'amp' : 'amps'} wanted at the bell</span></div>
    <p class="read" role="status">${o.level === 0 ? 'Turn the wires to make one full loop.' : 'Close the loop, then choose stones so the bell gets exactly the amps it wants.'}</p>
    <details${o.level < 4 ? ' open' : ''}><summary>${les[0]}</summary><p>${les[2]}</p></details>
    <div class="clock" ${o.seconds ? '' : 'hidden'}><i></i></div>
    <div class="row"><button class="pull">Pull the lever</button><span class="fuses" aria-label="fuses left"></span></div><button class="quiet">${o.quit ?? 'Give up'}</button></aside></section>`;
  root.querySelector('h2')!.textContent = o.title; root.querySelector('.sub')!.textContent = o.sub ?? '';
  const grid = root.querySelector('.grid')!, read = root.querySelector('.read')!, fz = root.querySelector('.fuses')!;
  const btn = p.cells.map((c, i) => {
    const b = document.createElement('button'); b.className = `cell k${c.k === '.' ? 'X' : c.k}${c.fixed ? ' fixed' : ''}`; b.disabled = c.k === '.' || (c.fixed && c.k !== 'S');
    b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${art(c)}</svg>${c.k === 'S' ? '<em></em>' : ''}`;
    let turn = c.rot; const svg = b.firstElementChild as SVGElement; svg.style.transform = `rotate(${turn * 90}deg)`;
    b.setAttribute('aria-label', c.k === 'S' ? 'Stone' : c.k === 'V' ? 'Lightning rod' : c.k === 'B' ? 'Bell' : 'Wire');
    b.onclick = () => { if (over) return; snd.click(); if (c.k === 'S') c.r = RS[(RS.indexOf(c.r) + 1) % RS.length]; else { c.rot = (c.rot + 1) % 4; turn++; svg.style.transform = `rotate(${turn * 90}deg)`; } show(); };
    grid.append(b); return b; void i;
  });
  const show = () => { const r = solve(p); btn.forEach((b, i) => { b.classList.toggle('live', r.live.has(i)); const e = b.querySelector('em'); if (e) { e.textContent = `${p.cells[i].r}Ω`; b.setAttribute('aria-label', `Stone, ${p.cells[i].r} ohms`); } }); fz.textContent = '●'.repeat(fuses) + '○'.repeat(Math.max(0, (o.fuses ?? 4) - fuses)); };
  show();
  return new Promise(done => {
    const t0 = performance.now(); let timer = 0;
    let pulled = ''; const end = (won: boolean, quit = false) => { if (over) return; over = true; clearInterval(timer); setTimeout(() => { root.innerHTML = ''; done({ won, quit, left: o.seconds ? Math.max(0, o.seconds - (performance.now() - t0) / 1000) : 0 }); }, won ? 1900 : quit ? 150 : 900); };
    if (o.seconds) timer = window.setInterval(() => { const left = o.seconds! - (performance.now() - t0) / 1000; (root.querySelector('.clock i') as HTMLElement).style.width = `${Math.max(0, left / o.seconds!) * 100}%`; o.onTime?.(left, o.seconds!); if (left <= 0) { read.textContent = 'Out of time.'; end(false); } }, 100);
    (root.querySelector('.quiet') as HTMLElement).onclick = () => end(false, true);
    (root.querySelector('.pull') as HTMLElement).onclick = () => {
      if (over) return; const r = solve(p), sec = root.querySelector('.bench')!;
      if (rings(p, r)) { btn.forEach((b, i) => b.classList.toggle('live', r.on.has(i))); sec.classList.add('won'); read.textContent = `It rings. ${p.volts} volts ÷ ${+need.toFixed(1)} ohms = ${p.amps} ${p.amps === 1 ? 'amp' : 'amps'}. You did that.`; snd.bell(o.level === 4 ? 98 : 196, 0.4); end(true); return; }
      const now = p.cells.map(c => c.rot + ':' + c.r).join(); if (now === pulled) { read.textContent = 'Nothing has changed since the last pull. Turn a wire or swap a stone first.'; return; } pulled = now; fuses--; snd.spark(); sec.classList.remove('jolt'); void (sec as HTMLElement).offsetWidth; sec.classList.add('jolt');
      read.textContent = r.short ? 'Short circuit. The lightning found a way home without visiting the bell.' : r.amps < 0.01 ? 'Silence. The loop is still open somewhere.' : `The bell got ${r.amps.toFixed(1)} amps and wants ${p.amps}. ${r.amps < p.amps ? 'Too much stone.' : 'Too little stone.'}`;
      show(); if (fuses <= 0) { read.textContent += ' That was the last fuse.'; end(false); }
    };
    (btn.find(b => !b.disabled) ?? btn[0]).focus({ preventScroll: true });
  });
}
