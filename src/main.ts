import '@fontsource/jersey-10'; import '@fontsource/vt323'; import './style.css';
import { fresh, run, parse, tokens, type Program, type Room, type State } from './sim.ts';
import { ROOMS, SECRET, PLACES, makeRoom } from './rooms.ts'; import { View, load } from './view.ts'; import * as snd from './audio.ts';
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const rngFrom = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const today = () => new Date().toLocaleDateString('en-CA');
interface Save { spent: number; endless: number; daily: Record<string, number>; streak: number; last: string; reached: number; left: number; won: boolean; v: number }
const save: Save = { spent: 0, endless: 0, daily: {}, streak: 0, last: '', reached: 0, left: 0, won: false, v: 0, ...JSON.parse(localStorage.getItem('out-of-tokens') || '{}') }; if (save.v !== 3) Object.assign(save, { v: 3, left: 0, won: false, endless: 0, daily: {} }); /* the rules changed: old bests do not count */ const keep = () => { try { localStorage.setItem('out-of-tokens', JSON.stringify(save)); } catch { /* private mode */ } };
const view = new View($('#room')), screen = $('#screen'), card = $('#card'), msg = $<HTMLInputElement>('#msg'), say = (t: string) => { $('#say').textContent = t; };
type Mode = 'story' | 'daily' | 'endless' | 'secret' | 'area';
let mode: Mode = 'story', at = 0, room: Room, s: State, wallet = 0, full = 1, attempt = 0, busy = false, daily: Room[] = [], rng = rngFrom(1), tries = 0, turn = 0, lastLesson = '', area = 'home', fromTop = true;
const list = () => (mode === 'story' ? ROOMS : mode === 'secret' ? [SECRET] : mode === 'area' ? ROOMS.filter(r => r.place === area) : daily);
/** One pool of tokens for the whole run: 74 for all the rooms, less if you continue from a later one. */
const POOL = 74, pool = (from: number) => { const p = (l: Room[]) => l.reduce((a, q) => a + q.par, 0); return mode === 'secret' ? 24 : mode === 'area' ? Math.ceil(POOL * p(list()) / p(ROOMS)) + 1 : mode === 'story' ? Math.ceil(POOL * p(ROOMS.slice(from)) / p(ROOMS)) : Math.ceil(p(daily) * 1.15); };

function hud() {
  $('#left').textContent = String(wallet); const q = Math.max(0, Math.min(1, wallet / full)); $('#bar').style.width = q * 100 + '%'; $('.wallet').classList.toggle('low', wallet <= Math.max(room.par, full * 0.15));
  $('#where').textContent = mode === 'story' || mode === 'area' ? `${PLACES.find(q => q.id === room.place)!.name} ${ROOMS.filter(q => q.place === room.place).findIndex(q => q.id === room.id) + 1}: ${room.title}` : mode === 'secret' ? 'Secret room: ' + room.title : mode === 'daily' ? `Daily, room ${at + 1} of 3` : `Endless, room ${at + 1}`; $('#want').textContent = room.want;
  $('#par').textContent = mode === 'endless' ? `Par ${room.par} tokens` : `${wallet} tokens for ${list().length - at === 1 ? 'the last level' : `${list().length - at} levels`}`; $('#mute').textContent = snd.muted ? 'Sound off' : 'Sound on'; cost();
}
function cost() { const n = tokens(msg.value), c = $('#cost'); c.textContent = n === 1 ? '1 token' : `${n} tokens`; c.classList.toggle('over', n > wallet); $<HTMLButtonElement>('#send').disabled = busy || !n; }
function enter(r: Room) { room = r; s = fresh(room); view.set(s); attempt = 0; tries = 0; card.hidden = true; $('#plan').innerHTML = ''; msg.value = ''; msg.placeholder = at === 0 && mode === 'story' ? 'Type what you want. Try: bring coffee' : 'Tell the robot what to do'; say(mode === 'story' && at === 0 ? 'Hello. I do exactly what you say. Every word costs a token. You get 74 for the whole morning.' : ['Ready.', 'New room. Same me.', 'I have no concerns. I never do.', 'Awaiting words.'][at % 4]); busy = false; hud(); focus(); }
const focus = () => { if (!matchMedia('(pointer: coarse)').matches) msg.focus({ preventScroll: true }); };
function again() { s = fresh(room); view.set(s); attempt = 0; card.hidden = true; $('#plan').innerHTML = ''; say(['Let us never speak of that.', 'I feel new. I am new.', 'Again? I love again.'][tries % 3]); busy = false; hud(); focus(); }

async function plan(text: string): Promise<{ p: Program; line: string }> {
  // The AI is never told what is dangerous, so it cannot help by accident.
  const things = s.objs.filter(o => !o.gone && o.id !== 'you').map(o => ({ id: o.id, name: o.name, ...(o.tag === 'trash' ? { note: 'trash' } : {}), loose: !!o.item, right: o.x - s.x, down: o.y - s.y, far: Math.abs(o.x - s.x) + Math.abs(o.y - s.y) }));
  try {
    const r = await fetch('/api/plan?q=' + encodeURIComponent(JSON.stringify({ text: text.toLowerCase().replace(/\s+/g, ' '), things, fire: s.fire.size > 0, ...(s.objs.some(o => o.id === 'boat') ? { river: true } : {}), holding: s.hold })), { signal: AbortSignal.timeout(13000) }); if (!r.ok) throw new Error(String(r.status));
    const { plan: q } = await r.json(), ids = new Set([...s.objs.map(o => o.id), 'fire', 'river', 'you']), ok = (v: unknown): string | undefined => (typeof v === 'string' && ids.has(v) ? v : undefined);
    const steps = (q.steps as any[]).slice(0, 14).map(x => ({ do: String(x.do), what: Array.isArray(x.what) ? x.what.map(ok).filter(Boolean) as string[] : ok(x.what), to: ok(x.to), ...(typeof x.name === 'string' ? { name: x.name.slice(0, 18) } : {}), ...(['left', 'right', 'up', 'down'].includes(x.dir) ? { dir: x.dir as string, n: Math.min(12, Math.max(1, Math.round(Number(x.n)) || 1)) } : {}) })).filter(x => !(Array.isArray(x.what) && !x.what.length));
    return { p: { steps, avoid: (Array.isArray(q.avoid) ? q.avoid : []).map(ok).filter(Boolean) as string[], quiet: q.quiet === true, careful: q.careful === true, pace: typeof q.pace === 'string' ? q.pace : '', boat: q.boat === true }, line: typeof q.say === 'string' ? q.say.slice(0, 70) : '' };
  } catch { const p = parse(text, s); return { p, line: p.steps.length ? 'My cloud brain is busy. Using the small one.' : 'My cloud brain is busy. Try simple words, like "bring coffee".' }; }
}
async function send() {
  let text = msg.value.trim(), n = tokens(text); if (busy || !n) return;
  const cut = n > wallet; if (cut) { let end = 0; for (const w of text.matchAll(/[\p{L}\p{M}'\u2019]+|\p{N}+/gu)) { const e = w.index + w[0].length; if (tokens(text.slice(0, e)) > wallet) break; end = e; } text = text.slice(0, end); n = wallet; } // it hears only what you can pay for
  busy = true; const mine = ++turn; wallet -= n; attempt += n; save.spent += n; keep(); hud(); snd.page(); $('#plan').textContent = cut ? `It heard: ${text || 'nothing'}... then you ran out.` : `You said: ${text}`; say('Thinking...'); $('#talk').classList.add('wait');
  if (!text) { lastLesson = 'Your last message was longer than your last token.'; await new Promise(r => setTimeout(r, 1200)); if (mine === turn) limit(); return; }
  const { p, line } = await plan(text); if (mine !== turn) return; $('#talk').classList.remove('wait'); say(line || 'OK.'); await new Promise(r => setTimeout(r, 420));
  const before = s.used, evs = run(s, p); view.used = before; await view.play(evs, say); if (mine !== turn) return; msg.value = ''; cost(); const end = evs.find(e => e.t === 'end'); if (end && end.t === 'end') return end.win ? win(end.text) : lose(end.text, end.lesson ?? '');
  busy = false; hud(); focus(); if (wallet <= 0) limit();
}
function show(kind: string, head: string, lines: string[], btns: [string, string, () => void][]) { card.className = kind; card.innerHTML = ''; card.append(el('h2', '', head), ...lines.filter(Boolean).map((l, i) => el('p', i ? 'dim' : '', l))); const row = el('div', 'row'); btns.forEach(([t, c, f], i) => { const b = el('button', c, t); b.onclick = () => { snd.click(); f(); }; row.append(b); if (!i) setTimeout(() => b.focus({ preventScroll: true }), 30); }); card.append(row); card.hidden = false; }
function lose(text: string, lesson: string) { tries++; lastLesson = lesson; if (wallet <= 0) return limit(text); show('bad', text, [mode === 'endless' ? lesson : `${wallet} ${wallet === 1 ? 'token' : 'tokens'} left.`], [['Try again', 'main', again]]); }
function limit(text = '') {
  busy = true; snd.lowBat(); if (mode === 'endless') { const rec = at > save.endless; save.endless = Math.max(save.endless, at); keep(); if (at) void submit('endless', at).then(t => { if (t && !card.hidden) card.querySelector('.row')?.before(el('p', 'dim', t)); }); return show('bad', 'You are out of tokens', [`${at} ${at === 1 ? 'room' : 'rooms'} cleared.${rec ? ' New record.' : ` Your best is ${save.endless}.`}`, text], [['One more try', 'main', () => start('endless')], ...(at ? [['Leaderboard', '', () => void board('endless', at)] as [string, string, () => void]] : []), ['Menu', '', title]]); }
  const d = el('section', 'end dead'), row = el('div', 'row'), b = (t: string, c: string, f: () => void) => { const x = el('button', c, t); x.onclick = () => { snd.click(); f(); }; row.append(x); return x; };
  d.append(el('p', 'kick', 'You have hit your limit'), el('h1', '', 'Out of tokens'), el('p', 'lead', `You cleared ${at} of ${list().length} levels. ${text} ${lastLesson}`), el('p', 'moral', 'Your tokens reset in 4 hours 59 minutes. Or you can press the button.')); const m = mode;
  const first = m === 'story' ? ROOMS.findIndex(r => r.place === ROOMS[Math.min(at, ROOMS.length - 1)].place) : 0, go = first > 0 ? b(`Restart ${PLACES.find(q => q.id === ROOMS[first].place)!.name}`, 'main', () => start(m, first)) : b('Start over', 'main', () => start(m)); if (first > 0) b('Start over', '', () => start(m)); b('Menu', '', title); d.append(row); card.hidden = true; $('#game').hidden = true; screen.innerHTML = ''; screen.append(d); go.focus();
}
/** Between rooms: nothing but what you have left. */
function between(before: number, then: () => void) {
  const mine = ++turn, d = el('section', 'end left'), h = el('h1', '', String(before)), bar = el('i'), u = el('u'); bar.append(u); d.append(el('p', 'kick', mode === 'story' && ROOMS[at].place !== ROOMS[at - 1].place ? `Next stop: ${PLACES.find(q => q.id === ROOMS[at].place)!.name}` : `${at} of ${list().length} done`), h, el('p', 'lead', 'tokens left'), bar, el('p', 'moral', 'Press any key')); u.style.width = before / full * 100 + '%';
  card.hidden = true; $('#game').hidden = true; screen.innerHTML = ''; screen.append(d); let n = before; const t = setInterval(() => { if (n > wallet) { n--; h.textContent = String(n); u.style.width = n / full * 100 + '%'; if (n % 2) snd.click(); } }, Math.min(90, 900 / Math.max(1, before - wallet)));
  const go = () => { clearInterval(t); clearTimeout(z); removeEventListener('keydown', go); removeEventListener('pointerdown', go); if (mine !== turn) return; screen.innerHTML = ''; $('#game').hidden = false; then(); }, z = setTimeout(go, 3200); setTimeout(() => { if (mine === turn) { addEventListener('keydown', go); addEventListener('pointerdown', go); } }, 350);
}
function win(text: string) {
  snd.good(); lastLesson = '';
  if (mode !== 'endless') {
    at++; if (mode === 'story') { save.reached = Math.max(save.reached, at); keep(); } say(text); const mine = turn;
    setTimeout(() => { if (mine !== turn) return; if (at >= list().length) return finish(); between(wallet + attempt, () => (wallet > 0 ? enter(list()[at]) : limit())); }, 900); return;
  }
  const stars = attempt <= room.par ? 3 : attempt <= room.par + 3 ? 2 : 1, grade = attempt < room.par ? 'Under par. That is genius.' : ['', 'It worked. Eventually.', 'Nice. It can be shorter.', 'Par. Perfectly said.'][stars], gift = room.par + 1;
  wallet += gift; hud(); show('good', text, [`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${attempt} ${attempt === 1 ? 'token' : 'tokens'}, par ${room.par}`, grade], [['Next room', 'main', () => { at++; wallet = Math.min(60, wallet); enter(makeRoom(rng, at)); say(`Plus ${gift} tokens for that one.`); }]]);
}
function finish() {
  let extra = '';
  if (mode === 'story' && fromTop) { extra = !save.won ? '' : wallet > save.left ? 'New best.' : `Your best is ${used('story', save.left)}.`; save.left = Math.max(save.left, wallet); save.won = true; keep(); }
  if (mode === 'daily') { const d = today(), first = save.daily[d] === undefined; if (first) { const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA'); save.streak = save.last === y ? save.streak + 1 : 1; save.last = d; } save.daily = { [d]: Math.max(wallet, save.daily[d] ?? 0) }; keep(); extra = `Best today ${used('daily', save.daily[d])}. Streak ${save.streak}.`; }
  $('#game').hidden = true; screen.innerHTML = ''; const d = el('section', 'end'); d.append(el('p', 'kick', mode === 'story' ? 'You made it to the exam' : mode === 'secret' ? 'Everyone is across' : mode === 'area' ? `${PLACES.find(q => q.id === area)!.name} cleared again` : 'Daily finished'), el('h1', '', words(full - wallet)), el('p', 'lead', `That is all you needed, out of ${full}. ${extra}`), el('p', 'moral', 'The robot was never stupid. It just did what you said. So next time, before you press send: what did you leave out?'));
  const row = el('div', 'row'), b = (t: string, c: string, f: () => void) => { const x = el('button', c, t); x.onclick = () => { snd.click(); f(); }; row.append(x); return x; };
  const redo = mode === 'daily' || mode === 'area', md = mode; b(redo ? 'Play it again' : 'Try Endless', 'main', () => start(redo ? md : 'endless')).focus(); if (mode === 'story') b('Fall asleep in the exam', '', () => start('secret')); if (mode === 'daily' || (mode === 'story' && fromTop)) { const m2 = mode, w = wallet, rankLine = el('p', 'rank', me.name ? 'Saving your score...' : ''); d.append(rankLine); void submit(m2, w).then(t => (rankLine.textContent = t)); b('Leaderboard', '', () => void board(m2, w)); } const sh = b('Copy my score', '', async () => { const t = `Out of Tokens${mode === 'daily' ? `, daily ${today()}` : ''}\nI did it in ${words(full - wallet)}.\nCan you say it in fewer?\n${location.origin}`; try { await navigator.clipboard.writeText(t); sh.textContent = 'Copied'; } catch { sh.textContent = 'Copy is blocked here'; } }); b('Menu', '', title); d.append(row); screen.append(d); snd.good();
}
const dailyRooms = () => { const r = rngFrom([...today()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 11)); return [1, 4, 7].map(l => makeRoom(r, l)); };
/** Scores are stored as tokens left, and shown as tokens used. */
const used = (which: 'daily' | 'story', left: number) => (which === 'story' ? POOL : Math.ceil(dailyRooms().reduce((a, q) => a + q.par, 0) * 1.15)) - left;
const words = (n: number) => `${n} ${n === 1 ? 'token' : 'tokens'}`;
function start(m: Mode, room0 = 0) {
  turn++; snd.setHush(false); if (demo) demo.on = false; mode = m; at = room0; lastLesson = ''; fromTop = room0 === 0; card.hidden = true; screen.innerHTML = ''; $('#game').hidden = false; snd.wake(); snd.music('play');
  if (m === 'daily') daily = dailyRooms(); if (m === 'endless') { rng = rngFrom((Math.random() * 1e9) | 0); wallet = full = 30; return enter(makeRoom(rng, 0)); } wallet = full = pool(at); enter(list()[at]);
}
/** The title screen plays itself: a prompt types itself out, and the robot takes it literally. */
const DEMOS: [string, string, string][] = [['fire', 'bring coffee', ''], ['bees', 'light honey', 'light the honey'], ['kitchen', 'put bucket on fire', 'put the bucket on the fire'], ['river', 'bring laptop', 'bring my laptop'], ['bear', 'hit bear', 'hit the bear'], ['clean', 'clean everything', ''], ['dog', 'bring homework', 'bring my homework'], ['twins', 'bring coffee', 'coffee pls'], ['snake', 'bring coffee', 'bring coffee, hurry']]; // only failures, so no answer is given away
let demo: View | null = null, demoAt = 0; const demoBox = el('div', 'demo'), demoStage = el('div', 'stage'), demoCv = document.createElement('canvas'), demoSay = el('p', 'typed'), demoEnd = el('p', 'fate'); demoCv.setAttribute('aria-label', 'The robot following instructions, badly'); demoStage.append(demoCv, demoEnd); demoBox.append(demoStage, demoSay);
async function attract(page: HTMLElement) {
  const mine = turn, live = () => mine === turn && page.isConnected, wait = (ms: number) => new Promise(r => setTimeout(r, ms)); demo ??= new View(demoCv); demo.on = true; snd.setHush(true);
  for (; live(); demoAt = (demoAt + 1) % DEMOS.length) {
    const [id, prompt, shown] = DEMOS[demoAt], r = ROOMS.find(q => q.id === id)!, st = fresh(r); demo.set(st); page.dataset.place = r.place; demoEnd.textContent = ''; demoSay.textContent = '> '; await wait(700);
    for (const c of shown || prompt) { if (!live()) return; demoSay.textContent += c; await wait(48); } await wait(450); if (!live()) return;
    const evs = run(st, parse(prompt, st)); await demo.play(evs, () => {}); if (!live()) return; const e = evs.find(q => q.t === 'end'); if (e?.t === 'end') { demoEnd.textContent = e.text; demoEnd.className = e.win ? 'fate win' : 'fate'; } await wait(2300);
  }
}
const me = (() => { try { let v = localStorage.getItem('oot-id'); if (!v) { v = crypto.randomUUID(); localStorage.setItem('oot-id', v); } return { id: v, name: localStorage.getItem('oot-name') || '' }; } catch { return { id: Math.random().toString(36).slice(2).padEnd(12, 'x'), name: '' }; } })();
type Board = 'daily' | 'story' | 'endless'; interface Rows { top: { name: string; score: number; me: boolean }[]; rank: number | null; mine: number | null; players: number }
/** Scores save themselves. Returns the line to show, or '' if there is nothing to say. */
async function submit(which: Board, score: number): Promise<string> {
  if (!me.name) return 'Add your name on the leaderboard to save this.';
  try { const r = await fetch('/api/board', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: which, day: today(), id: me.id, name: me.name, score }), signal: AbortSignal.timeout(9000) }), j = await r.json().catch(() => ({})); return r.ok ? `Saved. ${me.name} is number ${j.rank} of ${j.players}.` : j.error || ''; } catch { return ''; }
}
/** First visit: the robot wants a name. */
function entry() {
  turn++; $('#game').hidden = true; screen.innerHTML = ''; const d = el('section', 'end entry'), bot = el('i', 'bot'), form = el('form', 'sign') as HTMLFormElement, inp = document.createElement('input'), note = el('p', 'foot', 'Your scores go on the leaderboard under this name.'); inp.maxLength = 14; inp.placeholder = 'Your name'; inp.setAttribute('aria-label', 'Your name'); form.append(inp, el('button', 'main', 'Start'));
  form.onsubmit = e => { e.preventDefault(); const name = inp.value.trim(); if (name.length < 2) { note.textContent = 'Two letters at least.'; return; } me.name = name; try { localStorage.setItem('oot-name', name); } catch { /* private mode */ } snd.wake(); snd.click(); title(); };
  const skip = el('button', '', 'Skip'); skip.onclick = () => { snd.wake(); title(); }; d.append(bot, el('h1', '', 'Hello.'), el('p', 'lead', 'I am your robot. What do I call you?'), form, note, skip); screen.append(d); inp.focus();
}
async function board(which: Board, fresh2?: number) {
  const best = which === 'daily' ? save.daily[today()] : which === 'story' ? (save.won ? save.left : undefined) : save.endless || undefined, score = fresh2 === undefined ? best : Math.max(fresh2, best ?? 0);
  const mine = ++turn; snd.setHush(false); if (demo) demo.on = false; $('#game').hidden = true; card.hidden = true; screen.innerHTML = '';
  const d = el('section', 'end board'), tabs = el('div', 'row tabs'), form = el('form', 'sign') as HTMLFormElement, list2 = el('ol'), note = el('p', 'foot', 'Loading...'); note.setAttribute('role', 'status');
  for (const [m, t] of [['daily', 'Today'], ['story', 'Story'], ['endless', 'Endless']] as [Board, string][]) { const x = el('button', m === which ? 'main' : '', t); x.onclick = () => { snd.click(); void board(m, m === which ? fresh2 : undefined); }; tabs.append(x); }
  const inp = document.createElement('input'), ok = el('button', 'main', score === undefined ? 'Save name' : 'Add me'); inp.maxLength = 14; inp.placeholder = 'Your name'; inp.value = me.name; inp.setAttribute('aria-label', 'Your name'); form.append(el('p', 'lead', score === undefined ? { daily: 'Finish the Daily to get on here.', story: 'Finish the story to get on here.', endless: 'Clear a room in Endless to get on here.' }[which] : which === 'endless' ? `Your best: ${score} ${score === 1 ? 'room' : 'rooms'}.` : `Your best: ${words(used(which, score))}.`), inp, ok);
  const back = el('button', '', 'Menu'); back.onclick = () => { snd.click(); title(); }; d.append(el('h1', '', 'Leaderboard'), tabs, form, list2, note, back); screen.append(d); if (!me.name) inp.focus();
  const draw = async (r: Response) => { const j = await r.json().catch(() => ({})); if (mine !== turn) return false; if (!r.ok) { note.textContent = j.error || 'The leaderboard is asleep.'; return false; } const q = j as Rows; list2.innerHTML = ''; if (score !== undefined && q.mine !== null) ok.textContent = 'Change name';
    q.top.forEach((p, i) => { const li = el('li', p.me ? 'me' : ''); li.append(el('b', '', String(i + 1)), el('span', '', p.name), el('strong', '', String(which === 'endless' ? p.score : used(which, p.score)))); list2.append(li); });
    note.textContent = !q.players ? 'Nobody yet. Be the first.' : q.rank && q.rank > 10 ? `You are number ${q.rank} of ${q.players}.` : which === 'endless' ? 'Rooms cleared.' : 'Tokens used. Fewer is better.'; return true; };
  const day = today(); form.onsubmit = async e => { e.preventDefault(); const name = inp.value.trim(); if (name.length < 2) { note.textContent = 'Two letters at least.'; return; } const keepName = () => { me.name = name; try { localStorage.setItem('oot-name', name); } catch { /* private mode */ } }; if (score === undefined) { keepName(); note.textContent = `Saved. Good luck, ${name}.`; snd.good(); return; } (ok as HTMLButtonElement).disabled = true; note.textContent = 'Adding...';
    try { if (await draw(await fetch('/api/board', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: which, day, id: me.id, name, score }), signal: AbortSignal.timeout(9000) }))) { keepName(); ok.textContent = 'Change name'; snd.good(); } } catch { note.textContent = 'The leaderboard is asleep.'; } (ok as HTMLButtonElement).disabled = false; };
  if (me.name && score !== undefined) await submit(which, score);
  try { await draw(await fetch(`/api/board?mode=${which}&day=${day}&id=${me.id}`, { signal: AbortSignal.timeout(9000) })); } catch { if (mine === turn) note.textContent = 'The leaderboard is asleep.'; }
}
function title() {
  turn++; $('#game').hidden = true; screen.innerHTML = ''; snd.music('title'); const done = /[?&]open\b/.test(location.search) ? ROOMS.length : save.reached, d = el('section', 'title');
  const top = el('div', 'hero'), left = el('div', 'pitch'); left.append(el('h1', '', 'Out of Tokens'), el('p', 'lead', 'Your robot does exactly what you say.')); top.append(left, demoBox); d.append(top); const row = el('div', 'row'), b = (t: string, n: string, c: string, f: () => void) => { const x = el('button', c, t); x.append(el('small', '', n)); x.onclick = () => { snd.wake(); snd.click(); f(); }; row.append(x); return x; }; left.append(row);
  const mid = done > 0 && done < ROOMS.length, here = mid ? PLACES.find(q => q.id === ROOMS[done].place)!.name : '';
  b(mid ? 'Continue' : 'Play', mid ? `${here}, level ${done + 1} of ${ROOMS.length}` : save.won ? `All ${PLACES.length} areas again. Best ${words(used('story', save.left))}` : `${PLACES.length} areas, ${ROOMS.length} levels, ${POOL} tokens`, 'main', () => start('story', mid ? done : 0)).focus({ preventScroll: true }); b('Daily', save.daily[today()] !== undefined ? `Today ${words(used('daily', save.daily[today()]))}. Streak ${save.streak}` : 'Same three rooms for everyone', '', () => start('daily')); b('Endless', save.endless ? `Best ${save.endless} rooms` : 'How far do 30 tokens go?', '', () => start('endless'));
  const all = /[?&]open\b/.test(location.search), map = el('div', 'map'); PLACES.forEach((q, n) => { const rs = ROOMS.filter(r => r.place === q.id), first = ROOMS.indexOf(rs[0]), cleared = done >= first + rs.length, now = !cleared && done >= first; if (n) map.append(el('i', done >= first ? 'on' : ''));
    const x = el('button', `${q.id} ${cleared ? 'clear' : now ? 'now' : 'shut'}`, q.name) as HTMLButtonElement; x.append(el('small', '', cleared ? 'Play again' : now ? (done ? 'You are here' : 'Starts here') : 'Not yet')); x.disabled = !cleared; x.onclick = () => { snd.wake(); area = q.id; start('area'); }; map.append(x); });
  if (done >= ROOMS.length) { map.append(el('i', 'on')); const x = el('button', 'secret clear', '?') as HTMLButtonElement; x.append(el('small', '', 'A dream')); x.onclick = () => { snd.wake(); start('secret'); }; map.append(x); }
  if (all) { const lv = el('div', 'levels'); ROOMS.forEach((q, n) => { const x = el('button', 'done', String(n + 1)); x.title = q.title; x.onclick = () => { snd.wake(); start('story', n); }; lv.append(x); }); d.append(lv); } d.append(map);
  const lb = el('button', 'lb', 'Leaderboard'); lb.onclick = () => { snd.wake(); void board('daily'); }; d.append(lb);
  d.append(el('p', 'foot', save.spent ? `You have spent ${save.spent} tokens in total.` : 'You type. The robot obeys. Words cost tokens.')); screen.append(d); void attract(d);
}
$('#chat').onsubmit = e => { e.preventDefault(); void send(); }; msg.oninput = cost; $('#menu').onclick = title; $('#mute').onclick = () => { snd.toggleMute(); hud(); };
$('#reset').onclick = () => { if (busy) return; again(); }; $('#hint').onclick = () => { if (!busy) say(room.hint); }; $('#room').onpointerdown = () => (view.fast = true); addEventListener('pointerup', () => (view.fast = false));
let typed = ''; addEventListener('keydown', e => { if (!$('#game').hidden || !document.querySelector('.title')) return; typed = (typed + e.key.toLowerCase()).slice(-3); if (typed === 'fox') { typed = ''; setTimeout(() => start('secret')); } }); // easter egg
if (import.meta.env.DEV) Object.assign(window, { G: { get s() { return s; }, get room() { return room; }, start, view } });
load().then(() => (me.name ? title() : entry())).catch(() => screen.append(el('p', 'lead', 'The art did not load. Please refresh.')));
