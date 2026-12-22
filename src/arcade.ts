// Two action games whose content is written by AI about the player's own secret.
import * as snd from './audio';
export interface Fact { t: string; ok: boolean; why: string }
export interface Steps { goal: string; steps: string[]; traps: string[] }
export interface Opts { title: string; sub: string; hearts: number; /** seconds to answer; 0 means take your time */ seconds: number; quit?: string; onHit?: () => void }
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [b[i], b[j]] = [b[j], b[i]]; } return b; };
function frame(root: HTMLElement, o: Opts, help: string) {
  root.innerHTML = ''; const s = el('section', 'arcade'), h = el('header'), head = el('div'), hearts = el('div', 'hearts'), count = el('div', 'count'), field = el('div', 'field'), foot = el('p', 'read'), quit = el('button', 'quiet', o.quit ?? 'Give up') as HTMLButtonElement;
  head.append(el('h2', '', o.title), el('p', 'sub', o.sub)); h.append(head, count, hearts); foot.setAttribute('role', 'status'); foot.textContent = help; const bar = el('div', 'low'); bar.append(foot, quit); s.append(h, field, bar); root.append(s);
  let hp = o.hearts; const draw = () => { hearts.textContent = '♥'.repeat(Math.max(0, hp)) + '♡'.repeat(Math.max(0, o.hearts - hp)); hearts.setAttribute('aria-label', `${hp} hearts left`); }; draw();
  return { s, field, foot, count, quit, hp: () => hp, hurt: () => { hp--; draw(); snd.bad(); s.classList.remove('jolt'); void s.offsetWidth; s.classList.add('jolt'); } };
}
const start = (f: ReturnType<typeof frame>, lines: string[]) => new Promise<void>(ok => { const c = el('div', 'ready'); c.append(...lines.map((l, i) => el(i ? 'p' : 'h2', '', l))); const b = el('button', 'main', 'Start'); b.onclick = () => { snd.click(); c.remove(); ok(); }; c.append(b); f.field.append(c); b.focus({ preventScroll: true }); f.quit.onclick = null; });

/** One claim at a time: strike it if it is a lie, or let it pass. Nothing moves on until the player has read why. */
export async function lieHunt(root: HTMLElement, facts: Fact[], o: Opts): Promise<boolean | null> {
  const f = frame(root, o, 'Read the claim. Is it a lie?'); let left = false; f.quit.addEventListener('click', () => (left = true));
  await start(f, ['Is the Oracle lying?', `It will make ${facts.length} claims. Some are true, some are lies. Strike the lies and let the true ones pass.`, o.seconds ? `You have ${o.seconds} seconds for each.` : 'No timer. Take as long as you like.']);
  f.field.classList.add('one'); const idol = el('div', 'idol'), card = el('div', 'claim'), text = el('p'), bar = el('i'), why = el('p', 'why'), row = el('div', 'verdict'); card.append(text, why, bar);
  const mk = (cls: string, t: string, k: string) => { const b = el('button', cls, t) as HTMLButtonElement; b.append(el('small', '', k)); row.append(b); return b; }, lie = mk('main', 'Strike the lie', 'Left arrow'), pass = mk('', 'Let it pass, it is true', 'Right arrow'), next = mk('gold', 'Next claim', 'Space'); f.field.append(card, idol, row);
  let mode: 'ask' | 'read' = 'ask', at = 0, t0 = 0, over = false;
  return new Promise(res => {
    const end = (w: boolean | null) => { if (over) return; over = true; removeEventListener('keydown', key); if (w) snd.good(); root.innerHTML = ''; res(w); };
    const show = () => { mode = 'ask'; t0 = performance.now(); card.className = 'claim'; text.textContent = facts[at].t; why.textContent = ''; bar.style.width = o.seconds ? '100%' : '0'; lie.hidden = pass.hidden = false; next.hidden = true; f.count.textContent = `${at + 1} / ${facts.length}`; f.foot.textContent = 'Read the claim. Is it a lie?'; snd.blip(300); };
    const answer = (struck: boolean | null) => { if (mode !== 'ask' || over) return; mode = 'read'; const x = facts[at], right = struck !== null && struck === !x.ok; bar.style.width = '0'; card.classList.add(right ? 'good' : 'wrong'); why.textContent = `${x.ok ? 'This is TRUE.' : 'This is a LIE.'} ${x.why}`; f.foot.textContent = right ? 'Correct.' : struck === null ? 'Too slow, you lose a heart.' : 'Wrong, you lose a heart.'; if (right) { if (struck) snd.spark(); else snd.bell(330, 0.12); o.onHit?.(); } else f.hurt(); at++; lie.hidden = pass.hidden = true; next.hidden = false; next.firstChild!.textContent = f.hp() <= 0 || at >= facts.length ? 'Finish' : 'Next claim'; next.focus({ preventScroll: true }); };
    const go = () => { if (mode !== 'read') return; if (f.hp() <= 0) return end(false); if (at >= facts.length) return end(true); show(); };
    lie.onclick = () => answer(true); pass.onclick = () => answer(false); next.onclick = go;
    const key = (e: KeyboardEvent) => { if (e.repeat) return; if (e.key === 'ArrowLeft') answer(true); else if (e.key === 'ArrowRight') answer(false); else if (e.key === ' ' && document.activeElement !== next) go(); }; addEventListener('keydown', key);
    const tick = (n: number) => { if (over) return; if (left) return end(null); if (mode === 'ask' && o.seconds) { const q = 1 - (n - t0) / 1000 / o.seconds; bar.style.width = `${Math.max(0, q) * 100}%`; if (q <= 0) answer(null); } requestAnimationFrame(tick); };
    show(); requestAnimationFrame(tick);
  });
}

/** Steps fall in three lanes. Stand under the one that comes next. */
export async function stepCatch(root: HTMLElement, g: Steps, o: Opts): Promise<boolean | null> {
  const f = frame(root, o, 'Move with left and right, or tap a lane. Down drops faster.'); f.field.classList.add('lanes'); let left = false; f.quit.addEventListener('click', () => (left = true));
  await start(f, [g.goal, `This takes ${g.steps.length} steps. Three will fall at a time. Stand under the one you would do next.`, 'They fall slowly. Press down, or tap your lane again, to drop them faster.']); let lane = 1, fast = false, at = 0;
  const done = el('ol', 'done'), lanes = [0, 1, 2].map(i => { const d = el('div', 'lane'); d.onpointerdown = () => { if (lane === i) fast = true; lane = i; place(); }; f.field.append(d); return d; }), pip = el('div', 'pip'); f.field.append(pip);
  const place = () => { pip.style.left = `${(lane + 0.5) * 33.333}%`; }; place();
  return new Promise(res => {
    let over = false, hold = 0, msg = '', y = 0, last = performance.now(), wave: string[] = [], cards: HTMLElement[] = [], life = 5;
    const deal = () => { fast = false; y = 0; const right = g.steps[at], other = shuffle([...g.steps.slice(at + 1), ...g.traps, ...g.steps.slice(0, Math.max(0, at - 1))].filter(s => s !== right)).slice(0, 2); wave = shuffle([right, ...other]); life = (o.seconds ? 9 : 13) + wave.join('').length * 0.06; hold = 0; cards.forEach(c => c.remove()); cards = wave.map((t, i) => { const c = el('div', 'scroll', t); lanes[i].append(c); return c; }); f.count.textContent = `Step ${at + 1} of ${g.steps.length}`; f.foot.textContent = at ? `Done so far: ${g.steps.slice(0, at).join(', then ')}. What comes next?` : `${g.goal}. What would you do first?`; };
    const end = (w: boolean | null) => { if (over) return; over = true; removeEventListener('keydown', key); cards.forEach(c => c.remove()); if (w) { snd.good(); f.s.classList.add('won'); f.foot.textContent = 'In order, by hand. You know how this goes now.'; } setTimeout(() => { root.innerHTML = ''; res(w); }, w ? 1700 : w === null ? 200 : 1800); };
    const key = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); if (k === 'arrowleft' || k === 'a') lane = Math.max(0, lane - 1); else if (k === 'arrowright' || k === 'd') lane = Math.min(2, lane + 1); else if (k === 'arrowdown' || k === 's') fast = true; else return; e.preventDefault(); snd.step(); place(); }; addEventListener('keydown', key);
    const tick = (n: number) => { const dt = Math.min(0.05, (n - last) / 1000); last = n; if (over) return; if (left) return end(null); if (hold > 0) { hold -= dt; if (hold <= 0) { if (f.hp() <= 0) return end(false); if (at >= g.steps.length) return end(true); deal(); } return void requestAnimationFrame(tick); } y += (dt / life) * (fast ? 14 : 1); const h = f.field.clientHeight - 74; cards.forEach(c => (c.style.transform = `translateY(${Math.min(1, y) * Math.max(0, h - c.offsetHeight)}px)`));
      if (y >= 1) { const got = wave[lane], right = g.steps[at]; cards.forEach((c, i) => c.classList.add(wave[i] === right ? 'good' : i === lane ? 'wrong' : 'dim')); if (got === right) { snd.bell(260 + at * 40, 0.14); o.onHit?.(); done.append(el('li', '', got)); at++; msg = 'Yes, that comes next.'; hold = 1.3; } else { f.hurt(); msg = `Not that one yet. The next step is: ${right}`; hold = 3.2; } f.foot.textContent = msg; }
      requestAnimationFrame(tick); };
    deal(); requestAnimationFrame(n => { last = n; tick(n); });
  });
}
