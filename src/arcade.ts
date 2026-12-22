// Two action games whose content is written by AI about the player's own secret.
import * as snd from './audio';
export interface Fact { t: string; ok: boolean; why: string }
export interface Steps { goal: string; steps: string[]; traps: string[] }
export interface Opts { title: string; sub: string; hearts: number; speed: number; quit?: string; onHit?: () => void }
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };
function frame(root: HTMLElement, o: Opts, help: string) {
  root.innerHTML = ''; const s = el('section', 'arcade'), h = el('header'), head = el('div'), hearts = el('div', 'hearts'), count = el('div', 'count'), field = el('div', 'field'), foot = el('p', 'read'), quit = el('button', 'quiet', o.quit ?? 'Give up') as HTMLButtonElement;
  head.append(el('h2', '', o.title), el('p', 'sub', o.sub)); h.append(head, count, hearts); foot.setAttribute('role', 'status'); foot.textContent = help; const bar = el('div', 'low'); bar.append(foot, quit); s.append(h, field, bar); root.append(s);
  let hp = o.hearts; const draw = () => { hearts.textContent = '♥'.repeat(Math.max(0, hp)) + '♡'.repeat(Math.max(0, o.hearts - hp)); hearts.setAttribute('aria-label', `${hp} hearts left`); }; draw();
  return { s, field, foot, count, quit, hp: () => hp, hurt: () => { hp--; draw(); snd.bad(); s.classList.remove('jolt'); void s.offsetWidth; s.classList.add('jolt'); } };
}
const start = (f: ReturnType<typeof frame>, lines: string[]) => new Promise<void>(ok => { const c = el('div', 'ready'); c.append(...lines.map((l, i) => el(i ? 'p' : 'h2', '', l))); const b = el('button', 'main', 'Start'); b.onclick = () => { snd.click(); c.remove(); ok(); }; c.append(b); f.field.append(c); b.focus({ preventScroll: true }); f.quit.onclick = null; });

/** Strike the lies, let the truths pass. */
export async function lieHunt(root: HTMLElement, facts: Fact[], o: Opts): Promise<boolean | null> {
  const f = frame(root, o, 'Press 1, 2 or 3, or tap a claim, to strike it.'); let left = false; f.quit.addEventListener('click', () => (left = true));
  await start(f, ['Strike the lies', 'The Oracle\'s echoes are talking. Some of it is true. Hit only the claims that are wrong, before they get away.']); 
  const queue = shuffle(facts), total = queue.length, slots = [0, 1, 2].map(i => { const d = el('div', 'slot'); const im = el('div', 'idol'); d.append(im, el('kbd', '', String(i + 1))); f.field.append(d); return { d, b: null as HTMLButtonElement | null, fact: null as Fact | null, t: 0, life: 1 }; }); let done = 0;
  return new Promise(res => {
    let last = performance.now(), gap = 0, over = false; const tell = (p: string, x: Fact) => { f.foot.textContent = `${p} ${x.why}`; };
    const end = (w: boolean | null) => { if (over) return; over = true; removeEventListener('keydown', key); if (w) { snd.good(); f.s.classList.add('won'); f.foot.textContent = 'All clear. You can tell the difference now.'; } setTimeout(() => { root.innerHTML = ''; res(w); }, w ? 1500 : w === null ? 200 : 2200); };
    const clear = (s: (typeof slots)[0], cls: string) => { const b = s.b!; b.classList.add(cls); b.disabled = true; s.b = null; s.fact = null; setTimeout(() => b.remove(), 420); done++; gap = 0.35; f.count.textContent = `${done} / ${total}`; };
    const strike = (i: number) => { const s = slots[i]; if (over || !s?.fact) return; const x = s.fact; if (x.ok) { tell('That one was true.', x); clear(s, 'wrong'); f.hurt(); } else { tell('Struck.', x); clear(s, 'hit'); snd.spark(); o.onHit?.(); } };
    const key = (e: KeyboardEvent) => { if ('123'.includes(e.key)) strike(+e.key - 1); }; addEventListener('keydown', key); f.count.textContent = `0 / ${total}`;
    const tick = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; if (over) return; if (left) return end(null); gap -= dt; const live = slots.filter(s => s.fact);
      for (const s of live) { s.t += dt; const q = 1 - s.t / s.life; (s.b!.lastElementChild as HTMLElement).style.width = `${Math.max(0, q) * 100}%`; if (q <= 0) { const x = s.fact!; if (x.ok) { tell('Right to let it go.', x); clear(s, 'pass'); snd.blip(520); } else { tell('A lie got away.', x); clear(s, 'wrong'); f.hurt(); } } }
      if (f.hp() <= 0) return end(false); if (done >= total) return end(true);
      if (gap <= 0 && queue.length && live.length < (done > 2 ? 2 : 1)) { const open = slots.filter(s => !s.fact && !s.d.querySelector('button')); if (open.length) { const s = open[(Math.random() * open.length) | 0], x = queue.pop()!; s.fact = x; s.t = 0; s.life = (3.4 + x.t.length * 0.062) / o.speed; const b = el('button', 'claim') as HTMLButtonElement; b.append(el('span', '', x.t), el('i')); b.onpointerdown = e => { e.preventDefault(); strike(slots.indexOf(s)); }; b.onclick = () => strike(slots.indexOf(s)); s.b = b; s.d.append(b); snd.blip(300); gap = 1.7; } }
      requestAnimationFrame(tick); };
    requestAnimationFrame(n => { last = n; tick(n); });
  });
}

/** Steps fall in three lanes. Stand under the one that comes next. */
export async function stepCatch(root: HTMLElement, g: Steps, o: Opts): Promise<boolean | null> {
  const f = frame(root, o, 'Move with left and right, or tap a lane. Down drops faster.'); f.field.classList.add('lanes'); let left = false; f.quit.addEventListener('click', () => (left = true));
  await start(f, [g.goal, 'Steps fall like rain. Catch only the one that comes next, in the right order.']); let lane = 1, fast = false, at = 0;
  const done = el('ol', 'done'), lanes = [0, 1, 2].map(i => { const d = el('div', 'lane'); d.onpointerdown = () => { if (lane === i) fast = true; lane = i; place(); }; f.field.append(d); return d; }), pip = el('div', 'pip'); f.field.append(pip); f.s.append(done);
  const place = () => { pip.style.left = `${(lane + 0.5) * 33.333}%`; }; place();
  return new Promise(res => {
    let over = false, y = 0, last = performance.now(), wave: string[] = [], cards: HTMLElement[] = [], life = 5;
    const deal = () => { fast = false; y = 0; const right = g.steps[at], other = shuffle([...g.steps.slice(at + 1), ...g.traps, ...g.steps.slice(0, Math.max(0, at - 1))].filter(s => s !== right)).slice(0, 2); wave = shuffle([right, ...other]); life = (3.6 + wave.join('').length * 0.034) / o.speed; cards.forEach(c => c.remove()); cards = wave.map((t, i) => { const c = el('div', 'scroll', t); lanes[i].append(c); return c; }); f.count.textContent = `Step ${at + 1} of ${g.steps.length}`; };
    const end = (w: boolean | null) => { if (over) return; over = true; removeEventListener('keydown', key); cards.forEach(c => c.remove()); if (w) { snd.good(); f.s.classList.add('won'); f.foot.textContent = 'In order, by hand. You know how this goes now.'; } setTimeout(() => { root.innerHTML = ''; res(w); }, w ? 1700 : w === null ? 200 : 1800); };
    const key = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === 'arrowleft' || k === 'a') lane = Math.max(0, lane - 1); else if (k === 'arrowright' || k === 'd') lane = Math.min(2, lane + 1); else if (k === 'arrowdown' || k === 's') fast = true; else return; e.preventDefault(); snd.step(); place(); }; addEventListener('keydown', key);
    const tick = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; if (over) return; if (left) return end(null); y += (dt / life) * (fast ? 6 : 1); const h = f.field.clientHeight - 74; cards.forEach(c => (c.style.transform = `translateY(${Math.min(1, y) * Math.max(0, h - c.offsetHeight)}px)`));
      if (y >= 1) { const got = wave[lane], right = g.steps[at]; if (got === right) { snd.bell(260 + at * 40, 0.14); o.onHit?.(); done.append(el('li', '', got)); at++; f.foot.textContent = 'Yes, that comes next.'; if (at >= g.steps.length) return end(true); } else { f.hurt(); f.foot.textContent = `Not yet. Next was: ${right}`; if (f.hp() <= 0) return end(false); } deal(); }
      requestAnimationFrame(tick); };
    deal(); requestAnimationFrame(n => { last = n; tick(n); });
  });
}
