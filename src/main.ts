import '@fontsource/jersey-10'; import '@fontsource/vt323'; import './style.css';
import { fresh, run, parse, tokens, type Program, type Room, type State } from './sim.ts';
import { ROOMS, makeRoom } from './rooms.ts'; import { View, load } from './view.ts'; import * as snd from './audio.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const rngFrom = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const today = () => new Date().toLocaleDateString('en-CA');
interface Save { best: Record<string, number>; spent: number; endless: number; daily: Record<string, number>; streak: number; last: string }
const save: Save = { best: {}, spent: 0, endless: 0, daily: {}, streak: 0, last: '', ...JSON.parse(localStorage.getItem('tokens') || '{}') }; const keep = () => { try { localStorage.setItem('tokens', JSON.stringify(save)); } catch { /* private mode */ } };
const view = new View($('#room')), screen = $('#screen'), card = $('#card'), msg = $<HTMLInputElement>('#msg'), say = (t: string) => { $('#say').textContent = t; };
type Mode = 'story' | 'daily' | 'endless';
let mode: Mode = 'story', at = 0, room: Room, s: State, wallet = 0, full = 1, attempt = 0, total = 0, busy = false, daily: Room[] = [], rng = rngFrom(1), tries = 0, turn = 0;
const list = () => (mode === 'story' ? ROOMS : daily);

function hud() {
  $('#left').textContent = String(wallet); const q = Math.max(0, Math.min(1, wallet / full)); $('#bar').style.width = q * 100 + '%'; $('.wallet').classList.toggle('low', wallet <= room.par);
  $('#where').textContent = mode === 'story' ? `Room ${at + 1} of ${ROOMS.length}: ${room.title}` : mode === 'daily' ? `Daily, room ${at + 1} of 3` : `Endless, room ${at + 1}`; $('#want').textContent = room.want;
  $('#par').textContent = mode === 'story' && save.best[room.id] ? `Par ${room.par}. Your best ${save.best[room.id]}` : `Par ${room.par} tokens`; $('#mute').textContent = snd.muted ? 'Sound off' : 'Sound on'; cost();
}
function cost() { const n = tokens(msg.value), c = $('#cost'); c.textContent = n === 1 ? '1 token' : `${n} tokens`; c.classList.toggle('over', n > wallet); $<HTMLButtonElement>('#send').disabled = busy || !n; }
function enter(r: Room, refill = true) { room = r; s = fresh(room); view.set(s); attempt = 0; tries = 0; if (refill) { wallet = full = room.budget; } card.hidden = true; $('#plan').innerHTML = ''; msg.value = ''; msg.placeholder = at === 0 && mode === 'story' ? 'Type what you want. Try: bring coffee' : 'Tell the robot what to do'; say(mode === 'story' && at === 0 ? 'Hello. I do exactly what you say. Every word costs you a token.' : ['Ready.', 'New room. Same me.', 'I have no concerns. I never do.', 'Awaiting words.'][at % 4]); busy = false; hud(); focus(); }
const focus = () => { if (!matchMedia('(pointer: coarse)').matches) msg.focus({ preventScroll: true }); };
function again() { s = fresh(room); view.set(s); attempt = 0; card.hidden = true; $('#plan').innerHTML = ''; say(['Let us never speak of that.', 'I feel new. I am new.', 'Again? I love again.'][tries % 3]); busy = false; hud(); focus(); }

async function plan(text: string): Promise<{ p: Program; line: string }> {
  const things = s.objs.filter(o => !o.gone && o.id !== 'you').map(o => ({ id: o.id, name: o.name, ...(o.note ? { note: o.note } : {}), loose: !!o.item, far: Math.abs(o.x - s.x) + Math.abs(o.y - s.y) }));
  try {
    const r = await fetch('/api/plan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, things, fire: s.fire.size > 0, holding: s.hold }), signal: AbortSignal.timeout(13000) }); if (!r.ok) throw new Error(String(r.status));
    const { plan: q } = await r.json(), ids = new Set([...s.objs.map(o => o.id), 'fire', 'you']), ok = (v: unknown): string | undefined => (typeof v === 'string' && ids.has(v) ? v : undefined);
    const steps = (q.steps as any[]).slice(0, 14).map(x => ({ do: String(x.do), what: Array.isArray(x.what) ? x.what.map(ok).filter(Boolean) as string[] : ok(x.what), to: ok(x.to) })).filter(x => !(Array.isArray(x.what) && !x.what.length));
    return { p: { steps, avoid: (Array.isArray(q.avoid) ? q.avoid : []).map(ok).filter(Boolean) as string[], quiet: q.quiet === true, careful: q.careful === true }, line: typeof q.say === 'string' ? q.say.slice(0, 70) : '' };
  } catch { const p = parse(text, s); return { p, line: p.steps.length ? 'My cloud brain is busy. Using the small one.' : 'My cloud brain is busy. Try simple words, like "bring coffee".' }; }
}
function chips(p: Program) {
  const box = $('#plan'), n = (id?: string) => (id === 'you' ? 'you' : id === 'fire' ? 'fire' : s.objs.find(o => o.id === id)?.name ?? '?'); box.innerHTML = '';
  for (const st of p.steps) { const w = (Array.isArray(st.what) ? st.what : [st.what]).filter(Boolean).map(x => n(x!)).join(', '); box.append(el('span', '', st.do === 'give' ? `${w} to ${n(st.to)}` : `${st.do} ${w}${st.to ? ` on ${n(st.to)}` : ''}`)); }
  if (p.avoid?.length) box.append(el('span', 'flag', `avoid ${p.avoid.map(n).join(', ')}`)); if (p.quiet) box.append(el('span', 'flag', 'quiet')); if (p.careful) box.append(el('span', 'flag', 'careful, slow'));
}
async function send() {
  const text = msg.value.trim(), n = tokens(text); if (busy || !n) return; if (n > wallet) { say(`That costs ${n} tokens. You have ${wallet}. Say less.`); snd.bad(); if (wallet <= 1) limit(); return; }
  busy = true; const mine = ++turn; wallet -= n; attempt += n; total += n; save.spent += n; keep(); hud(); snd.page(); $('#plan').innerHTML = ''; say('Thinking...'); $('#talk').classList.add('wait');
  const { p, line } = await plan(text); if (mine !== turn) return; $('#talk').classList.remove('wait'); say(line || 'OK.'); chips(p); await new Promise(r => setTimeout(r, 420));
  const before = s.used, evs = run(s, p); view.used = before; await view.play(evs, say); if (mine !== turn) return; msg.value = ''; const end = evs.find(e => e.t === 'end'); if (end && end.t === 'end') return end.win ? win(end.text) : lose(end.text, end.lesson ?? '');
  busy = false; hud(); focus(); if (wallet <= 0) limit();
}
function show(kind: string, head: string, lines: string[], btns: [string, string, () => void][]) { card.className = kind; card.innerHTML = ''; card.append(el('h2', '', head), ...lines.filter(Boolean).map((l, i) => el('p', i ? 'dim' : '', l))); const row = el('div', 'row'); btns.forEach(([t, c, f], i) => { const b = el('button', c, t); b.onclick = () => { snd.click(); f(); }; row.append(b); if (!i) setTimeout(() => b.focus({ preventScroll: true }), 30); }); card.append(row); card.hidden = false; }
function lose(text: string, lesson: string) { tries++; if (wallet <= 0) return limit(text); show('bad', text, [lesson], [['Try again', 'main', again]]); }
function limit(text = '') {
  busy = true; snd.lowBat(); if (mode === 'endless') { const rec = at > save.endless; save.endless = Math.max(save.endless, at); keep(); return show('bad', 'You are out of tokens', [`${at} ${at === 1 ? 'room' : 'rooms'} cleared.${rec ? ' New record.' : ` Your best is ${save.endless}.`}`, text], [['One more try', 'main', () => start('endless')], ['Menu', '', title]]); }
  show('bad', 'You have hit your limit', [text, 'Your tokens reset in 4 hours 59 minutes. Or you can press the button.'], [['Reset now', 'main', () => { wallet = full = room.budget; again(); }], ['Menu', '', title]]);
}
function win(text: string) {
  snd.good(); const best = save.best[room.id], stars = attempt <= room.par ? 3 : attempt <= room.par + 3 ? 2 : 1, grade = attempt < room.par ? 'Under par. That is genius.' : ['', 'It worked. Eventually.', 'Nice. It can be shorter.', 'Par. Perfectly said.'][stars];
  if (mode === 'story') { if (!best || attempt < best) save.best[room.id] = attempt; keep(); }
  const next = () => { at++; if (mode === 'endless') { const gift = room.par + 1; wallet = Math.min(60, wallet); enter(makeRoom(rng, at), false); say(`Plus ${gift} tokens for that one.`); } else if (at < list().length) enter(list()[at]); else finish(); };
  if (mode === 'endless') { wallet += room.par + 1; hud(); }
  show('good', text, [`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${attempt} ${attempt === 1 ? 'token' : 'tokens'}, par ${room.par}`, grade + (mode === 'story' && best && attempt < best ? ' New best.' : '')], [[mode !== 'endless' && at === list().length - 1 ? 'Finish' : 'Next room', 'main', next], ...(mode === 'story' && attempt >= room.par ? [['Say it in fewer', '', () => { wallet = full = room.budget; again(); }] as [string, string, () => void]] : [])]);
}
function finish() {
  const sum = mode === 'story' ? ROOMS.reduce((a, r) => a + (save.best[r.id] ?? 0), 0) : total, par = list().reduce((a, r) => a + r.par, 0); let extra = '';
  if (mode === 'daily') { const d = today(), first = save.daily[d] === undefined; if (first) { const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA'); save.streak = save.last === y ? save.streak + 1 : 1; save.last = d; } save.daily = { [d]: Math.min(sum, save.daily[d] ?? 1e9) }; keep(); extra = `Best today ${save.daily[d]}. Streak ${save.streak}.`; }
  $('#game').hidden = true; screen.innerHTML = ''; const d = el('section', 'end'); d.append(el('p', 'kick', mode === 'story' ? 'You made it to the exam' : 'Daily finished'), el('h1', '', `${sum} tokens`), el('p', 'lead', `Par is ${par}. ${sum <= par ? 'You say exactly what you mean. That is rare.' : `You used ${sum - par} more ${sum - par === 1 ? 'word' : 'words'} than you needed.`} ${extra}`), el('p', 'moral', 'The robot was never stupid. It just did what you said. So next time, before you press send: what did you leave out?'));
  const row = el('div', 'row'), b = (t: string, c: string, f: () => void) => { const x = el('button', c, t); x.onclick = () => { snd.click(); f(); }; row.append(x); return x; };
  b(mode === 'story' ? 'Try Endless' : 'Play it again', 'main', () => start(mode === 'story' ? 'endless' : 'daily')).focus(); const sh = b('Copy my score', '', async () => { const t = `Out of Tokens${mode === 'daily' ? `, daily ${today()}` : ''}\nI needed ${sum} tokens. Par is ${par}.\nCan you say it in fewer?\n${location.origin}`; try { await navigator.clipboard.writeText(t); sh.textContent = 'Copied'; } catch { sh.textContent = 'Copy is blocked here'; } }); b('Menu', '', title); d.append(row); screen.append(d); snd.good();
}
function start(m: Mode, room0 = 0) {
  turn++; mode = m; at = room0; total = 0; screen.innerHTML = ''; $('#game').hidden = false; snd.wake(); snd.music('play');
  if (m === 'daily') { const r = rngFrom([...today()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 11)); daily = [1, 4, 7].map(l => makeRoom(r, l)); } if (m === 'endless') { rng = rngFrom((Math.random() * 1e9) | 0); wallet = full = 30; return enter(makeRoom(rng, 0), false); } enter(list()[at]);
}
function title() {
  turn++; $('#game').hidden = true; screen.innerHTML = ''; snd.music('title'); const done = ROOMS.filter(r => save.best[r.id]).length, d = el('section', 'title'), bot = document.createElement('i'); bot.className = 'bot';
  d.append(bot, el('h1', '', 'Out of Tokens'), el('p', 'lead', 'Every day I tell an AI what to do. It does exactly what I said, which is never what I meant.')); const row = el('div', 'row'), b = (t: string, n: string, c: string, f: () => void) => { const x = el('button', c, t); x.append(el('small', '', n)); x.onclick = () => { snd.wake(); snd.click(); f(); }; row.append(x); return x; };
  b(done && done < ROOMS.length ? 'Continue' : 'Play', done && done < ROOMS.length ? `Room ${done + 1} of ${ROOMS.length}` : 'Ten rooms, one bad morning', 'main', () => start('story', done < ROOMS.length ? done : 0)).focus({ preventScroll: true }); b('Daily', save.daily[today()] !== undefined ? `Today ${save.daily[today()]} tokens. Streak ${save.streak}` : 'Same three rooms for everyone', '', () => start('daily')); b('Endless', save.endless ? `Best ${save.endless} rooms` : 'How far do 30 tokens go?', '', () => start('endless')); d.append(row);
  if (done) { const g = el('div', 'levels'); g.append(el('p', '', 'Rooms')); ROOMS.forEach((r, i) => { const x = el('button', save.best[r.id] ? (save.best[r.id] <= r.par ? 'gold' : 'done') : '', save.best[r.id] ? `${i + 1}: ${save.best[r.id]}` : String(i + 1)) as HTMLButtonElement; x.title = r.title; x.disabled = i > done; x.onclick = () => { snd.wake(); start('story', i); }; g.append(x); }); d.append(g); }
  d.append(el('p', 'foot', save.spent ? `You have spent ${save.spent} tokens in total.` : 'You type. The robot obeys. Words cost tokens.')); screen.append(d);
}
$('#chat').onsubmit = e => { e.preventDefault(); void send(); }; msg.oninput = cost; $('#menu').onclick = title; $('#mute').onclick = () => { snd.toggleMute(); hud(); };
$('#reset').onclick = () => { if (busy) return; again(); }; $('#hint').onclick = () => { if (!busy) say(room.hint); }; $('#room').onpointerdown = () => (view.fast = true); addEventListener('pointerup', () => (view.fast = false));
if (import.meta.env.DEV) Object.assign(window, { G: { get s() { return s; }, get room() { return room; }, start } });
load().then(title).catch(() => screen.append(el('p', 'lead', 'The art did not load. Please refresh.')));
