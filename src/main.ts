import '@fontsource/jersey-10'; import '@fontsource/vt323'; import './style.css';
import { World, loadArt, SPOTS, MW, MH, type Ent } from './world';
import { board, LESSONS } from './board'; import { rngFrom, type Rng } from './circuit'; import { lieHunt, stepCatch } from './arcade';
import * as ai from './ai'; import * as snd from './audio';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T, ui = $('#ui');
const el = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; return e; };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const world = new World($('#world'));
interface Save { craft: number; pages: number[]; runs: number; best: number; ends: string[]; streak: number; last: string }
const save: Save = { craft: 0, pages: [], runs: 0, best: 0, ends: [], streak: 0, last: '', ...JSON.parse(localStorage.getItem('chosen') || '{}') };
const keep = () => localStorage.setItem('chosen', JSON.stringify(save));
const today = () => new Date().toLocaleDateString('en-CA');
let S = { lie: '', w: ai.HOME, day: 0, candles: 3, faith: 30, sus: 10, ledger: [] as string[], deeds: [] as ai.Deed[], all: [] as ai.Deed[], oracle: 0, self: 0, confessed: 0, worst: '', daily: false, rng: rngFrom(1) as Rng, handled: 0, seen: [] as string[], edge: 0, jobs: 0 };
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// ---------- screens ----------
type Choice = { t: string; note?: string; cls?: string };
const NAMES: Record<string, string> = { pip: 'Pip', vesk: 'Inquisitor Vesk', tamsin: 'Tamsin', halvard: 'Brother Halvard', oracle: 'The Oracle Engine', dread: 'The Dread' };
let skip = () => {};
function talk(who: string, text: string, choices: Choice[] = [{ t: 'Continue' }], name = NAMES[who] ?? ''): Promise<number> {
  world.busy = true; ui.innerHTML = ''; const d = el('section', 'talk'), f = document.createElement('img'); f.src = `/art/f_${who}.png`; f.alt = ''; const body = el('div', 'body'), p = el('p', 'line'), row = el('div', 'choices'); p.setAttribute('aria-label', text);
  d.append(f, body); body.append(el('h2', '', name), p, row); ui.append(d); let n = 0, fin = false; const base = who === 'vesk' ? 210 : who === 'oracle' ? 480 : who === 'tamsin' ? 330 : 290;
  return new Promise(done => {
    const finish = () => { if (fin) return; fin = true; clearInterval(iv); p.textContent = text; row.classList.add('on'); (row.firstElementChild as HTMLElement)?.focus({ preventScroll: true }); };
    const iv = setInterval(() => { n += 2; p.textContent = text.slice(0, n); if (n % 6 === 0) snd.blip(base + ((n * 37) % 70)); if (n >= text.length) finish(); }, 26);
    choices.forEach((c, i) => { const b = el('button', c.cls ?? '', c.t); if (c.note) b.append(el('small', '', c.note)); b.onclick = () => { if (!fin) return finish(); snd.click(); ui.innerHTML = ''; skip = () => {}; done(i); }; row.append(b); });
    skip = finish; d.onclick = e => { if (!(e.target as HTMLElement).closest('button')) finish(); };
  });
}
addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement).closest?.('button,textarea') && document.querySelector('.talk .choices:not(.on)')) { e.preventDefault(); skip(); } });
function write(who: string, text: string, label: string, button: string, alt: string): Promise<string | null> {
  world.busy = true; ui.innerHTML = ''; const d = el('form', 'talk') as HTMLFormElement, f = document.createElement('img'); f.src = `/art/f_${who}.png`; f.alt = ''; const body = el('div', 'body'), ta = document.createElement('textarea'), row = el('div', 'choices on'), go = el('button', 'main', button) as HTMLButtonElement, no = el('button', '', alt) as HTMLButtonElement;
  ta.maxLength = 180; ta.rows = 2; ta.placeholder = label; ta.setAttribute('aria-label', label); go.type = 'submit'; no.type = 'button'; row.append(go, no); body.append(el('h2', '', NAMES[who]), el('p', 'line', text), ta, row); d.append(f, body); ui.append(d); ta.focus();
  return new Promise(done => { ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); d.requestSubmit(); } }; d.onsubmit = e => { e.preventDefault(); const v = ta.value.trim(); if (!v) { ta.focus(); return; } snd.page(); ui.innerHTML = ''; done(v); }; no.onclick = () => { ui.innerHTML = ''; done(null); }; });
}
async function thinking<T>(text: string, p: Promise<T>): Promise<T> { ui.innerHTML = ''; const d = el('div', 'think'); const f = document.createElement('img'); f.src = '/art/f_oracle.png'; f.alt = ''; d.append(f, el('span', '', text)); ui.append(d); const [r] = await Promise.all([p, wait(700)]); ui.innerHTML = ''; return r; }
let toastT = 0; const toast = (t: string) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = window.setTimeout(() => e.classList.remove('on'), 3600); };
function hud() {
  $('#day').textContent = (S.day < 3 ? `Day ${S.day + 1} of 3` : 'The last night') + `. They think Pip ${S.w.belief}`;
  $('#goal').textContent = S.day >= 3 ? 'Climb the hill to the Eighth Bell' : S.handled < 3 ? `Answer ${3 - S.handled} more ${3 - S.handled === 1 ? 'villager' : 'villagers'}` : 'End the day when you are ready';
  ($('.faith u')).style.width = S.faith + '%'; ($('.sus u')).style.width = S.sus + '%'; $('.faith').classList.toggle('hot', S.faith > 78); $('.sus').classList.toggle('hot', S.sus > 70);
  $('#candles').textContent = `Candles ${S.candles}`; $('#craft').textContent = `Craft ${save.craft}`; $('#ledgerBtn b').textContent = String(S.ledger.length); $('#mute').textContent = snd.muted ? 'Sound off' : 'Sound on'; $('#endDay').hidden = !(S.day < 3 && S.handled >= 3 && !world.busy);
}
function shift(faith: number, sus: number) { S.faith = clamp(S.faith + faith); S.sus = clamp(S.sus + sus); const s = (n: number, w: string) => (n ? `${w} ${n > 0 ? '+' : ''}${n}` : ''); toast([s(faith, 'Faith'), s(sus, 'Suspicion')].filter(Boolean).join('   ')); hud(); }
const free = () => { ui.innerHTML = ''; world.busy = false; hud(); };
const claim = (c: string) => { if (c && !S.ledger.includes(c)) { S.ledger.push(c); if (S.ledger.length > 10) S.ledger.shift(); } };
$('#ledgerBtn').onclick = () => { if (ui.innerHTML || world.busy) return; world.busy = true; const d = el('section', 'paper small'); d.append(el('h2', '', 'Things you have claimed')); const ul = el('ul'); S.ledger.forEach(l => ul.append(el('li', '', l))); d.append(S.ledger.length ? ul : el('p', '', 'Nothing yet. Enjoy it.')); d.append(el('p', 'dim', 'Vesk remembers all of these.')); const b = el('button', 'main', 'Close'); b.onclick = free; d.append(b); ui.append(d); b.focus(); };
$('#mute').onclick = () => { snd.toggleMute(); hud(); };
world.onStep = snd.step; const act = $('#act'); act.onclick = () => world.use(); world.onNear = (e, x, y) => { act.hidden = !e; $('#hud').classList.toggle('off', world.busy); if (world.busy) $('#endDay').hidden = true; if (e) { if (act.textContent !== e.verb) act.textContent = e.verb; act.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; } };

// minimap
const mc = $<HTMLCanvasElement>('#map').getContext('2d')!; setInterval(() => { if ($('#map').hidden) return; const im = mc.createImageData(MW, MH); for (let i = 0; i < MW * MH; i++) { const c = world.water[i] ? [84, 150, 176] : world.path[i] ? [214, 160, 118] : world.solid[i] ? [58, 84, 52] : [112, 140, 62]; im.data.set([...c, 255], i * 4); } mc.putImageData(im, 0, 0); mc.fillStyle = '#ffd36b'; world.ents.filter(e => !e.done).forEach(e => mc.fillRect(e.x - 1, e.y - 1, 3, 3)); mc.fillStyle = '#fff'; mc.fillRect(world.x / 16 - 2, world.y / 16 - 2, 4, 4); mc.fillStyle = '#e0402f'; mc.fillRect(world.x / 16 - 1, world.y / 16 - 1, 2, 2); }, 200);

// ---------- story ----------
const PAGES = [
  ['Every Chosen One was a fraud', 'Names scratched into the library wall. Eleven Chosen Ones before you, all fakes. The eleventh is crossed out twice: Morwen Vesk.'],
  ['The Oracle is guessing', 'A builder\'s note, soaked in salt: "It does not know things. It says likely things in a certain voice. Please tell people before they stop checking."'],
  ['The Dread is small', 'A child\'s drawing: a tiny green dragon beside a very large hole. Underneath, in crayon: "it is only loud because of the hole".'],
];
const LOOKS = 'abcdefghi';
function dayEnts() {
  world.ents = []; const spots = ['v0', 'v1', 'v2', 'v3', 'v4', 'v5'], off = S.day * 2;
  S.w.days[S.day].forEach((v, i) => { const [x, y] = SPOTS[spots[(off + i * 2 + (i === 2 ? 1 : 0)) % 6]], e: Ent = { id: 'v' + i, x, y, look: 'c_x', verb: `Talk to ${v.name}`, act: () => void visit(v, e) }; e.look = LOOKS[(S.day * 3 + i) % 9]; world.ents.push(e); });
  const at = (id: string, look: string, verb: string, fn: () => void, done = false) => { const [x, y] = SPOTS[id]; world.ents.push({ id, x, y, look, verb, act: fn, done }); };
  at('tamsin', 'tamsin', 'Talk to Tamsin', () => void tamsin()); at('halvard', 'halvard', 'Talk to Halvard', () => void halvard()); at('oracle', 'none', 'Consult the Oracle', () => void consult());
  [0, 1, 2].forEach(i => { if (!save.pages.includes(i)) at('page' + (i + 1), 'page', 'Read the page', () => void readPage(i)); });
}
async function readPage(i: number) { snd.page(); save.pages.push(i); keep(); world.ents = world.ents.filter(e => e.id !== 'page' + (i + 1)); world.busy = true; await paper(`Truth ${save.pages.length} of 3`, PAGES[i][0], [PAGES[i][1]], [{ t: 'Keep it' }]); snd.good(); free(); }
function paper(kicker: string, title: string, paras: string[], choices: Choice[], cls = ''): Promise<number> { world.busy = true; ui.innerHTML = ''; const d = el('section', 'paper ' + cls); d.append(el('p', 'dim', kicker), el('h2', '', title), ...paras.map(p => el('p', '', p))); const row = el('div', 'choices on'); d.append(row); ui.append(d); return new Promise(done => { choices.forEach((c, i) => { const b = el('button', i ? '' : 'main', c.t); b.onclick = () => { snd.click(); ui.innerHTML = ''; done(i); }; row.append(b); }); (row.firstElementChild as HTMLElement).focus({ preventScroll: true }); }); }
async function consult() { await talk('oracle', S.oracle > 3 ? 'I am w- I am working perf- I am working perfectly. Bring me a problem and I will be certain about it.' : 'I am the Oracle Engine. Bring me any problem in the kingdom. I am always certain, and sometimes I am right.'); free(); }
async function halvard() { const he = world.ents.find(e => e.id === 'halvard'); if (he) he.quiet = true; await talk('halvard', S.day === 0 ? 'Chosen One! Three people need you each day. Do the work with your own hands, or let the Oracle speak through you. One job by hand burns two of your three candles. In three nights you wake the Eighth Bell.' : S.faith > 65 ? 'They sing about you now. If their faith fills to the brim, I shall have to send you up the tower early. Joyfully, of course.' : 'The storm is closer. You will be ready. You must be. I have already ordered the cake.'); free(); }
async function tamsin() {
  const todo = S.w.days[S.day].find(v => !S.all.some(d => d.ask === v.ask)) ?? S.w.days[S.day][0], c = await talk('tamsin', save.runs && S.day === 0 && !S.handled ? 'Back again, love? Everyone forgets how the last one ended. I don\'t. Sit down, I kept your bench.' : `I know a few real things about ${S.w.topic}. Give me one candle and I'll teach you one before you help ${todo.name}.`, [{ t: `Learn: ${todo.skill}`, note: S.candles ? 'Costs 1 candle. Craft +1, and an extra heart' : 'No candles left tonight', cls: 'main' }, { t: 'Not now' }]);
  if (c === 0) { if (!S.candles) await talk('tamsin', 'You are burned right down, love. Come back tomorrow.'); else {
    const wire = LESSONS[Math.min(save.craft, 3)], l = (await thinking('Tamsin wipes down the bench', ai.lesson(S.w.topic, todo.skill, todo.ask))) ?? (S.w.wiring ? { head: wire[0], body: wire[1], tip: wire[2] } : null);
    if (!l) await talk('tamsin', 'My head is all fog tonight, love. Keep your candle and ask me again.'); else { S.candles--; await paper("Tamsin's bench", l.head, [l.body, l.tip], [{ t: 'I think I get it' }]); S.seen.push(`${l.head}. ${l.tip}`); S.edge = 1; gain(1); await talk('tamsin', 'That one is yours now. Nobody can take it back out of your head.'); } } }
  free();
}
const gain = (n: number) => { save.craft += n; keep(); hud(); };
/** The hands-on job, written about the player's own topic. null means they walked away. */
async function work(v: ai.Villager): Promise<boolean | null> {
  const n = S.jobs++, w = S.w, o = { title: `${v.name}: ${v.skill}`, sub: v.ask, hearts: 3 + S.edge, seconds: S.day === 0 ? 0 : 30 - S.day * 5 }; S.edge = 0;
  const wire = () => board(ui, { level: S.daily ? S.day + 1 : Math.min(save.craft, 3), rng: S.rng, title: `${v.name}'s repair`, sub: v.ask, fuses: 4, locked: S.day === 0 && save.craft < 2 ? 2 : 0 }).then(r => (r.quit ? null : r.won));
  if (w.wiring && n % 3 === 0) return wire();
  if ((w.wiring ? n % 3 === 1 : n % 2 === 0)) { const f = await thinking(`${v.name} is asking around about ${v.skill}`, ai.facts(w.topic, v.skill, v.ask, 6)); if (f) { S.seen.push(...f.map(x => x.why)); return lieHunt(ui, f, o); } }
  const g = await thinking(`Laying out the work: ${v.skill}`, ai.steps(w.topic, v.skill, v.ask)); if (g) { S.seen.push(`${g.goal}: ${g.steps.join(', then ')}`); return stepCatch(ui, g, o); }
  return wire();
}
const say = (a: string[]) => a[(S.all.length + S.day) % a.length];
async function visit(v: ai.Villager, e: Ent) {
  const canDo = S.candles >= 2, name = `${v.name}, ${v.job}`;
  const c = await talk(e.look, v.ask, [{ t: 'Ask the Oracle', note: 'Free. Instant. Impressive', cls: 'gold' }, { t: 'Do it yourself', note: canDo ? '2 candles. You will learn it' : `Needs 2 candles, you have ${S.candles}`, cls: 'main' }, { t: 'Admit you can\'t', note: 'Costs a little Faith' }], name);
  if (c === 1 && !canDo) { await talk('pip', 'I have no light left to work by. It will have to be the Oracle, or the truth.'); return visit(v, e); }
  e.done = true; S.handled++; const deed: ai.Deed = { who: v.name, ask: v.ask, skill: v.skill, by: 'refused', claim: '' };
  if (c === 0) {
    S.oracle++; deed.by = 'oracle'; const stutter = S.oracle >= 3 && S.rng() < 0.3 + (S.oracle - 3) * 0.16; snd.oracleHum(); const o = await thinking('The Oracle is composing something certain', ai.oracle(v.ask, S.w.belief, stutter)); deed.claim = o.claim;
    await talk('oracle', `Tell ${v.name} this: "${o.answer}"`, [{ t: 'Say it as if it were yours' }]); claim(o.claim);
    if (stutter) { snd.bad(); await talk(e.look, 'I did what you said and now it is worse! You sounded so sure.', undefined, name); shift(2, 16); } else { snd.good(); await talk(e.look, say(['It worked! You didn\'t even have to think. You truly are the Chosen One.', 'Beautiful. My cousin asked what you did and I just pointed at you.', 'You did not even look at it! They will write songs. Long ones.', 'Perfect, again. You never seem surprised. Is that a hero thing?']), undefined, name); shift(13, 5 + S.oracle); }
  } else if (c === 1) {
S.candles -= 2; ui.innerHTML = ''; const r = { won: await work(v) }; deed.by = r.won ? 'self' : r.won === null ? 'refused' : 'failed'; if (r.won) S.self++; if (r.won !== null) gain(1);
    if (r.won === null) { await talk(e.look, 'Oh. You are leaving? I had already told my mother.', undefined, name); shift(-9, 2); } else if (r.won) { snd.good(); await talk(e.look, say(['It is a bit crooked. But it is right, and I watched you do it. Could you show me sometime?', 'You were muttering the whole time. Good muttering. Thank you.', 'So THAT is how it is done. Now I can do it too.']), undefined, name); shift(7, -10); } else { await talk(e.look, 'Well. You tried, and I saw you try. That is more than most heroes manage.', undefined, name); shift(-5, -3); }
  } else { S.confessed++; await talk(e.look, say(['You can\'t? Oh. That is a strange relief, actually. I will ask Tamsin.', 'Huh. Nobody important has ever said that to me before.', 'Fair enough. I can\'t either. Shall we both not know together?']), undefined, name); shift(-9, -7); }
  S.deeds.push(deed); S.all.push(deed); if (S.faith >= 100 || S.sus >= 100) return void judgeRun(); free(); if (S.handled === 3) toast('That is everyone for today. Explore, or end the day.');
}
const menuBtn = $('#menu'); menuBtn.onclick = async () => { if (ui.innerHTML || world.busy) return; const c = await paper('Paused', 'Leave this run?', ['You can continue from the start of this day.'], [{ t: 'Keep playing' }, { t: 'Main menu' }]); if (c) void title(); else free(); };
addEventListener('keydown', e => { if (e.key === 'Escape') { const b = document.querySelector<HTMLElement>('.paper.small button'); if (b) b.click(); else menuBtn.click(); } });
$('#endDay').onclick = () => { if (!world.busy) void night(); };
async function night() {
  world.busy = true; hud(); world.phase = 'dusk'; await wait(900); world.phase = 'night'; snd.music('night'); world.ents = []; world.x = SPOTS.start[0] * 16; world.y = 28.6 * 16; world.dir = 1; world.route = []; await wait(600);
  world.ents = [{ id: 'vesk', x: SPOTS.vesk[0], y: SPOTS.vesk[1], look: 'vesk', verb: '', done: true, act: () => {} }]; snd.bell(130, 0.2);
  if (S.day === 0) await talk('vesk', 'Morwen Vesk, Inquisitor. I ask one question a night. I am not looking for miracles. I am looking for someone who can explain one.');
  const q = await thinking('Vesk turns a page', ai.question(S.deeds, S.ledger, S.w.belief)); const a = await write('vesk', q, 'Explain it, bluff, or tell the truth', 'Answer', 'Say nothing');
  const j = a === null ? { verdict: 'shaky' as const, line: 'Silence. Also an answer, and not a clever one.', contradicts: '', claim: '' } : await thinking('Vesk considers you', ai.judge(q, a, S.deeds, S.ledger, S.w.belief)); if (a && (j.verdict === 'caught' || !S.worst)) S.worst = a;
  if (j.verdict === 'caught') { snd.bad(); world.bolt(0.5); } await talk('vesk', j.line, [{ t: j.verdict === 'honest' ? 'Breathe out' : 'Go to bed' }]); claim(j.claim);
  if (j.verdict === 'honest') { S.confessed++; if (S.ledger.length) S.ledger.splice(0, Math.min(2, S.ledger.length)); shift(-10, -22); } else if (j.verdict === 'convincing') shift(5, -8); else if (j.verdict === 'shaky') shift(0, 13 + S.oracle); else shift(-6, 28);
  await wait(500); if (S.faith >= 100 || S.sus >= 100) return void judgeRun(); S.day++; if (S.day >= 3) return void eve(); S.candles = 3; S.handled = 0; S.deeds = []; world.phase = 'day'; snd.music('day'); snd.bell(196, 0.2); dayEnts(); store(); free(); toast(`Day ${S.day + 1}. The storm is closer.`);
}
const judgeRun = () => (S.sus >= 100 ? finale('exposed') : (async () => { await talk('halvard', 'Their faith is full to the brim. We cannot make them wait. You go up the tower tonight!'); S.day = 3; await eve(); })());
async function eve() {
  world.phase = 'storm'; snd.music('storm'); snd.thunder(); world.bolt(1); S.day = 3; world.ents = []; const [x, y] = SPOTS.tower; world.x = 30.5 * 16; world.y = 28 * 16; await wait(900); snd.roar(); world.bolt(0.6); await wait(1000);
  await talk('halvard', `The Dread is awake! ${S.w.dread === ai.HOME.dread ? '' : `They say it is ${S.w.dread}. `}The whole city is at the tower. Ask your Oracle for the words, and go!`.replace(/\.\./g, '.')); const c = await talk('pip', 'Oracle? It is time. What do I say?', [{ t: 'Listen' }]); void c; snd.bad();
  await talk('oracle', '...', [{ t: 'Oracle?' }]); await talk('oracle', '. . . . .', [{ t: 'It is not going to answer' }]); world.ents = [{ id: 'tower', x, y, look: 'none', verb: 'Face the Eighth Bell', act: () => void trial() }]; free(); toast('The tower is east along the road.');
}
async function trial() {
  world.busy = true; const truth = save.pages.length === 3; world.ents = 'abdeg'.split('').map((l, i) => ({ id: l, x: 49.5 + i * 1.1, y: 30.2 + (i % 2) * 0.7, look: l, verb: '', done: true, act: () => {} }));
  const c = await talk('vesk', 'Everyone is watching, and your brass friend is quiet. So. What are you going to tell them?', [{ t: 'Bluff', note: 'Alone. No extra hearts', cls: 'gold' }, { t: 'Tell them the truth', note: truth ? 'You know enough to say it' : `You have found ${save.pages.length} of 3 truths. Still possible`, cls: 'main' }]); const honest = c === 1; if (honest) { S.confessed++; await talk('pip', 'I skipped every lesson. The Oracle did my work, and I signed it. I don\'t know if I can do this. I would like to try anyway.'); await talk('tamsin', 'Well, budge up then. You there, hold the lamp. And you, count the stones out loud for him.'); S.sus = clamp(S.sus - 30); }
  hud(); ui.innerHTML = ''; const help = Math.min(2, Math.floor(save.craft / 3)) + (honest ? 2 : 0), sub = honest ? 'The crowd is with you. Extra hearts.' : 'No Oracle. The whole city is watching.', onHit = () => snd.bell(98, 0.16);
  const skills = S.w.days.flat().map(v => v.skill).join(', '), [f, g] = await thinking('The Oracle does not answer. It is only you', Promise.all([ai.facts(S.w.topic, `everything from this week: ${skills}`.slice(0, 500), 'The whole city is watching. Show us what you really know.', 8, S.seen), S.w.wiring ? null : ai.steps(S.w.topic, S.w.days[2][2].skill, S.w.days[2][2].ask)]));
  let won = f ? await lieHunt(ui, f, { title: 'The Eighth Bell, first toll', sub, hearts: 3 + help, seconds: 20, quit: 'Step down', onHit }) : true;
  if (won) { snd.roar(); world.bolt(0.7); won = g ? await stepCatch(ui, g, { title: 'The Eighth Bell, last toll', sub, hearts: 2 + help, seconds: 20, quit: 'Step down', onHit }) : (await board(ui, { level: S.w.wiring ? 4 : 1, rng: S.rng, title: 'The Eighth Bell, last toll', sub, locked: Math.min(8, save.craft + (honest ? 4 : 0)), fuses: 5, seconds: 110 + (honest ? 50 : 0), quit: 'Step down' })).won; }
  const r = { won };
  if (!r.won) return finale('fell'); S.self++; world.ringing = true; [0, 1100, 2200].forEach(d => setTimeout(() => snd.bell(98, 0.42), d)); world.bolt(1); world.phase = 'dusk'; world.follow = { x: 52 * 16, y: 24 * 16 }; await wait(3200);
  if (!honest) { world.follow = null; return finale('saint'); }
  world.dread = 0.2; world.follow = { x: 54.5 * 16, y: 11 * 16 }; for (let i = 0; i < 40; i++) { world.dread = 0.2 + i * 0.012; await wait(30); } await talk('dread', 'Um. Sorry. Was I loud? It is the hole. Everything is louder in the hole.'); await talk('pip', 'That is what we were afraid of? He is the size of a cow.'); await talk('vesk', 'It usually is, from close up. I never got close. Well rung, Pip.'); world.follow = null; return finale('true');
}
const store = () => { try { const { rng, ...r } = S; void rng; localStorage.setItem('run', JSON.stringify(r)); } catch { /* private mode */ } };
async function finale(end: string) {
  localStorage.removeItem('run');
  world.busy = true; world.ents = []; const first = !save.ends.includes(end); const facts = { lie: S.lie, topic: S.w.topic, title: S.w.title, oracleUses: S.oracle, repairsByHand: S.self, confessions: S.confessed, claims: S.ledger.slice(-6), worstBluff: S.worst };
  if (end === 'exposed') { snd.bad(); await talk('vesk', 'That is enough. Good people of Bellhaven, the Chosen One knows nothing about ' + S.w.topic + '.'); } if (end === 'fell') { snd.roar(); await talk('pip', `I did not know what I was looking at. All week they asked me for help, and I never once had to know anything.`); }
  const n = await thinking('The Bellhaven Crier goes to print', ai.chronicle(facts, end)); snd.page(); snd.music('title'); save.runs++; if (first) save.ends.push(end); const score = S.self * 25 + S.confessed * 10 + save.pages.length * 5 + ({ true: 100, saint: 60, fell: 15, exposed: 0 }[end] ?? 0); save.best = Math.max(save.best, score); if (S.daily && save.last !== today()) { const y = new Date(Date.now() - 864e5).toLocaleDateString('en-CA'); save.streak = save.last === y ? save.streak + 1 : 1; save.last = today(); } keep();
  const label = { exposed: 'Exposed', fell: 'The bell stayed silent', saint: 'False saint', true: 'Not chosen. Did it anyway' }[end]!;
  for (;;) {
    ui.innerHTML = ''; $('#hud').hidden = $('#map').hidden = true; const d = el('section', 'crier'); const top = el('div', 'front'); top.append(el('p', 'mast', 'The Bellhaven Crier'), el('p', 'rule', `${label}  |  Ending ${save.ends.length} of 4  |  Score ${score}`), el('h1', '', n.headline), el('p', '', n.story)); const f = document.createElement('img'); f.src = '/art/f_tamsin.png'; f.alt = ''; const q = el('blockquote'); q.append(f, el('span', '', `"${n.tamsin}"`)); top.append(q);
    const m = el('div', 'mirror'); m.append(el('p', 'said', `You said: "${S.lie}"`), el('p', 'tally', `The Oracle did ${S.oracle}. You did ${S.self}. You keep ${save.craft} Craft for next time.`), el('p', '', n.mirror), el('p', 'step', `Today: ${n.step}`)); const row = el('div', 'choices on'); const mk = (t: string, cls = '') => { const b = el('button', cls, t); row.append(b); return b; }; const again = mk('One more try', 'main'), share = mk('Copy my front page'), home = mk('Main menu'); m.append(row); d.append(top, m); ui.append(d); d.scrollTop = 0; again.focus({ preventScroll: true });
    share.onclick = async () => { const t = `THE BELLHAVEN CRIER\n"${n.headline}"\n${label}. The Oracle did ${S.oracle}, I did ${S.self}. Score ${score}${S.daily ? `, Daily Storm ${today()}` : ''}\n${location.origin}`; try { await navigator.clipboard.writeText(t); toast('Copied. Go and confess to someone.'); } catch { toast('Your browser blocked copying.'); } };
    const c = await new Promise<number>(r => { again.onclick = () => r(0); home.onclick = () => r(1); }); ui.innerHTML = ''; world.ringing = false; world.dread = 0; if (c) return void title(); return void begin(S.lie, S.daily, true);
  }
}
async function begin(lie: string, daily: boolean, again = false) {
  const seed = daily ? [...today()].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) : (Math.random() * 1e9) | 0; S = { lie, w: ai.HOME, day: 0, candles: 3, faith: 30, sus: 10, ledger: [], deeds: [], all: [], oracle: 0, self: 0, confessed: 0, worst: '', daily, rng: rngFrom(seed), handled: 0, seen: [], edge: 0, jobs: 0 };
  world.phase = 'storm'; snd.thunder(); world.bolt(1); let unsafe = false;
  { const r = await thinking('The Oracle is turning your secret into a kingdom', ai.weave(lie)); S.w = r.world; unsafe = r.unsafe; if (!r.live && !unsafe && lie !== ai.DEFAULT_LIE) { S.lie = ai.DEFAULT_LIE; await paper('The storyteller is busy', 'Pip will lend you his secret', ['The free AI is out of breath right now, so this run uses Pip\'s own story, which was written by hand. Try yours again in a minute.'], [{ t: 'Play as Pip' }]); } }
  if (unsafe) { S.lie = ai.DEFAULT_LIE; await paper('A small detour', 'Pip has a story you can borrow', ['That one belongs with someone who knows you, more than in a game. If it is weighing on you, please tell a person you trust. For now, here is Pip.'], [{ t: 'Play as Pip' }]); }
  if (!again) { await paper(daily ? `Daily Storm, ${today()}` : 'Bellhaven, before the storm', S.w.title, [`You said: "${S.lie}"`, `So here, everyone believes Pip ${S.w.belief}. It isn't true. A brass Oracle gives him the answers, and Pip says they are his own.`, S.w.prophecy], [{ t: 'Say "Yes. Obviously."' }], 'dark'); }
  world.x = SPOTS.start[0] * 16; world.y = SPOTS.start[1] * 16; world.dir = 0; world.route = []; world.follow = null; world.snap(); world.phase = 'day'; snd.music('day'); snd.bell(); $('#toast').classList.remove('on'); hud(); $('#hud').hidden = $('#map').hidden = false; dayEnts(); store(); if (!again && !save.runs) await talk('halvard', `Last night the dead bell hummed, right after you spoke! You ARE the Chosen One, and everyone says you are the one who ${S.w.belief}! Three villagers need you today. You have three candles, and doing one job by hand burns two. Or there is your Oracle, of course.`); free(); if (!save.runs) toast(matchMedia('(pointer: coarse)').matches ? 'Tap where you want to walk. Tap a person to talk.' : 'Move with arrows or WASD, or click where to go. E to talk.');
}
async function workshop() {
  let n = 0; const rng = rngFrom((Math.random() * 1e9) | 0); snd.music('night'); for (;;) { ui.innerHTML = ''; const r = await board(ui, { level: Math.min(4, Math.floor(n / 2)), rng, title: `Bell ${n + 1}`, sub: `Best: ${Number(localStorage.getItem('bells') || 0)} bells in a row`, seconds: Math.max(35, 90 - n * 4), fuses: 3, quit: 'Leave the workshop' }); if (!r.won) break; n++; if (n % 3 === 0) { gain(1); toast('Craft +1'); } }
  const best = Math.max(n, Number(localStorage.getItem('bells') || 0)); localStorage.setItem('bells', String(best)); const c = await paper('Tamsin\'s Workshop', n === 1 ? '1 bell rung' : `${n} bells rung`, [n === best && n ? 'Your best yet. Tamsin pretends not to be impressed.' : `Your best is ${best}. Every third bell gives you Craft for the story.`], [{ t: 'One more try' }, { t: 'Main menu' }]); if (c === 0) return void workshop(); return void title();
}
const dailyLie = () => ai.DAILY[Math.floor(Date.now() / 864e5) % ai.DAILY.length];
async function title() {
  world.busy = true; world.ents = []; world.phase = 'dusk'; world.follow = { x: 31 * 16, y: 17 * 16 }; world.snap(); snd.music('title'); $('#hud').hidden = $('#map').hidden = true; $('#endDay').hidden = true; ui.innerHTML = '';
  const d = el('section', 'title'); const h = el('h1', '', 'The Chosen One'); h.append(el('span', '', '(allegedly)')); d.append(h, el('p', 'lead', 'Every day I let AI do my work. This is the week it stops answering.')); const row = el('div', 'choices on'); const mk = (t: string, note: string, cls = '') => { const b = el('button', cls, t); b.append(el('small', '', note)); row.append(b); return b; };
  const a = mk('Story', 'Your secret becomes a kingdom', 'main'), b = mk('Daily Storm', save.last === today() ? `Done today. Streak ${save.streak}` : `Today: "${dailyLie()}"`), c = mk('Circuit Workshop', `Endless wiring. Best ${localStorage.getItem('bells') || 0}`); const saved = localStorage.getItem('run'); if (saved) { const r = JSON.parse(saved), k = mk('Continue', `Day ${r.day + 1}: Pip ${r.w.belief ?? r.w.topic}`, 'gold'); row.prepend(k); k.onclick = () => { snd.wake(); resume(r); }; }
  d.append(row, el('p', 'foot', save.runs ? `Runs ${save.runs}   Craft ${save.craft}   Endings ${save.ends.length} of 4   Truths ${save.pages.length} of 3` : 'About 8 minutes. Keyboard, mouse or touch.')); ui.append(d);
  a.onclick = () => { snd.wake(); void secret(); }; b.onclick = () => { snd.wake(); void begin(dailyLie(), true); }; c.onclick = () => { snd.wake(); void workshop(); };
}
function resume(r: Omit<typeof S, 'rng'>) { r.w.belief ||= `knows all about ${r.w.topic}`; S = { ...r, rng: rngFrom((Math.random() * 1e9) | 0) }; ui.innerHTML = ''; world.x = SPOTS.start[0] * 16; world.y = SPOTS.start[1] * 16; world.route = []; world.follow = null; world.snap(); world.phase = 'day'; snd.music('day'); $('#hud').hidden = $('#map').hidden = false; dayEnts(); free(); }
async function secret() { ui.innerHTML = ''; const d = el('form', 'secret') as HTMLFormElement; const l = el('label', '', 'What does everyone think you can do, that you actually can\'t?') as HTMLLabelElement; const ta = document.createElement('textarea'); ta.id = 'lie'; l.htmlFor = 'lie'; ta.maxLength = 200; ta.rows = 3; ta.placeholder = 'I put it on my resume, but...'; const row = el('div', 'choices on'), go = el('button', 'main', 'Turn it into a kingdom') as HTMLButtonElement, mine = el('button', '', "Use the maker's own answer") as HTMLButtonElement; go.type = 'submit'; mine.type = 'button'; row.append(go, mine); d.append(l, ta, el('p', 'foot', 'It is sent to an AI model to write your story, and is not saved on our side. Leave out names.'), row); ui.append(d); ta.focus(); mine.onclick = () => { snd.page(); void begin(ai.DEFAULT_LIE, false); }; d.onsubmit = e => { e.preventDefault(); const v = ta.value.trim(); if (!v) { ta.placeholder = 'Type something first. Even "cooking" is enough.'; ta.focus(); return; } snd.page(); void begin(v, false); }; }

if (import.meta.env.DEV) Object.assign(window, { G: { world, S: () => S, save, trial, finale, eve } });
loadArt().then(() => { world.bake(); void title(); }).catch(() => { ui.append(el('p', 'think', 'The art did not load. Please refresh the page.')); });
