import type { Fact, Steps } from './arcade';
export interface Villager { name: string; job: string; ask: string; skill: string }
export interface World { belief: string; topic: string; wiring: boolean; title: string; prophecy: string; dread: string; days: Villager[][] }
export type Verdict = 'honest' | 'convincing' | 'shaky' | 'caught';
export interface Judged { verdict: Verdict; line: string; contradicts: string; claim: string }
export interface Page { headline: string; story: string; tamsin: string; mirror: string; step: string }

export const DEFAULT_LIE = "I skipped electronics to become a software engineer. Now AI does everything and I can't explain my own work.";
export let lastModel = '';
async function call(task: string, data: unknown): Promise<any> {
  const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task, data }), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json(); lastModel = j.model; return j.out;
}
const str = (v: unknown, max: number, alt: string) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\u2010\u2011]/g, '-').replace(/\s*\u2014\s*/g, ', ').slice(0, max) : alt);
const turn = new Map<unknown, number>(); const pick = <T,>(a: T[]): T => { const n = turn.get(a) ?? (Math.random() * a.length) | 0; turn.set(a, n + 1); return a[n % a.length]; }; // never repeats back to back
const v = (name: string, job: string, ask: string, skill = 'circuits'): Villager => ({ name, job, ask, skill });

export const HOME: World = {
  belief: 'can repair anything electrical', topic: 'electronics', wiring: true, title: 'Spellwright of the Eighth Bell',
  prophecy: 'When the Dread draws near and seven bells are not enough, the Chosen shall wake the Eighth. By their own hand, and no other.',
  dread: 'the day someone says: now do it without help',
  days: [
    [v('Grella', 'fishwife', 'My lantern died in the fog and the boats can\'t find the dock. You\'re the Spellwright. Just make it glow.'),
     v('Odo', 'baker', 'The dawn bell above my oven stopped ringing. Three days of burnt loaves! Fix it, and tell me what was wrong.'),
     v('Wynn', 'schoolteacher', 'The children want to see how you wire a bell. Only a small one. You could do it asleep, surely.')],
    [v('Bram', 'bridge keeper', 'The bridge gate only opens halfway now. Too little lightning, too much? You would know. Please say you know.'),
     v('Hesper', 'apothecary', 'My warming coil runs so hot it cracked a jar. It needs less push, or more stone. Which is it?'),
     v('Corin', 'apprentice', 'I copied your last spell exactly and it failed. Could you show me the part where you worked it out?')],
    [v('Maud', 'harbour master', 'Two cranes on one lightning rod, and one of them starves. The storm fleet lands tonight. Split it properly.'),
     v('Tobiah', 'night watchman', 'All the street lamps share one line. When I add a lamp, the rest change. Why does it do that?'),
     v('Ines', 'bell captain', 'Tomorrow you wake the Eighth Bell with the whole city watching. Show me one circuit you built. Just one.')],
  ],
};
export async function weave(lie: string): Promise<{ world: World; unsafe: boolean; live: boolean }> {
  try {
    const o = await call('weave', { lie });
    if (o.unsafe) return { world: HOME, unsafe: true, live: false };
    if (!Array.isArray(o.days) || o.days.flat().length < 9) throw new Error('short');
    const days = HOME.days.map((d, i) => d.map((h, j) => { const x = o.days?.[i]?.[j] ?? {}; return v(str(x.name, 18, h.name), str(x.job, 26, h.job), str(x.ask, 210, h.ask), str(x.skill, 60, 'the basics')); }));
    return { world: { belief: str(o.belief, 60, `knows all about ${str(o.topic, 28, 'electronics')}`).replace(/^(that )?pip /i, '').replace(/\.$/, ''), topic: str(o.topic, 28, 'electronics'), wiring: o.wiring === true, title: str(o.title, 48, HOME.title), prophecy: str(o.prophecy, 240, HOME.prophecy), dread: str(o.dread, 80, HOME.dread), days }, unsafe: false, live: true };
  } catch { return { world: HOME, unsafe: false, live: false }; }
}
const ORACLE = [
  ['One wire was loose, so I tightened it. I have fixed two hundred of these.', 'I have fixed two hundred of these'],
  ['The old fuse burned out, so I put in a new one. I built my first lamp when I was four.', 'I built my first lamp when I was four'],
  ['Rain got into the switch, so I dried it and sealed it. The king asks me to do his every week.', 'I repair the king\'s switches every week'],
  ['Too much power was going in, so I added a resistor. I can hear a bad wire from across the street.', 'I can hear a bad wire from across the street'],
];
const GLITCH = [
  ['It is too hot, so pour water on it while it is on. I have never once been wrong.', 'I have never once been wrong'],
  ['Skip the fuse and join the two wires directly. Safety parts only slow experts down.', 'Experts like me do not need safety parts'],
];
export async function oracle(ask: string, belief: string, stutter: boolean): Promise<{ answer: string; claim: string }> {
  const f = pick(stutter ? GLITCH : ORACLE);
  try { const o = await call('oracle', { ask, belief, stutter }); return { answer: str(o.answer, 340, f[0]), claim: str(o.claim, 90, f[1]) }; }
  catch { return { answer: f[0], claim: f[1] }; }
}
export interface Deed { who: string; ask: string; skill: string; by: 'self' | 'oracle' | 'refused' | 'failed'; claim: string }
export async function question(deeds: Deed[], ledger: string[], belief: string): Promise<string> {
  const d = deeds.find(x => x.by === 'oracle') ?? deeds.find(x => x.by === 'self') ?? deeds[0];
  const f = d?.by === 'oracle' ? `You told ${d.who}: "${d.claim}". What did you actually do first?`
    : d?.by === 'self' ? `${d.who}'s repair is ugly, and it works. Frauds are usually prettier. How did you do it?` : 'You turned people away today. What are you afraid they will see?';
  try { const o = await call('question', { deeds, ledger, belief }); return str(o.question, 280, f); } catch { return f; }
}
export async function judge(q: string, answer: string, deeds: Deed[], ledger: string[], belief: string): Promise<Judged> {
  try {
    const o = await call('judge', { question: q, answer, deeds, ledger, belief });
    const verdict: Verdict = ['honest', 'convincing', 'shaky', 'caught'].includes(o.verdict) ? o.verdict : 'shaky';
    return { verdict, line: str(o.line, 280, 'Hm.'), contradicts: str(o.contradicts, 120, ''), claim: str(o.claim, 90, '') };
  } catch {
    const a = answer.toLowerCase();
    if (/(oracle|brass|bluff|joke|made it up|didn'?t|did not|don'?t know|do not know|no idea|lied|not me|help)/.test(a)) return { verdict: 'honest', line: 'That is the first true thing anyone has said to me this week. Sleep, Pip.', contradicts: '', claim: '' };
    if (/(loop|circuit|current|resist|stone|volt|push|amp|path|series|parallel|wire)/.test(a) && /(because|so |then|when|until|if |which)/.test(a) && a.length > 25) return { verdict: 'convincing', line: 'Specific. Frauds are never specific. I shall have to keep watching you.', contradicts: '', claim: '' };
    if (a.length < 12) return { verdict: 'caught', line: 'So few words, for a man with so many titles. I am writing this down.', contradicts: '', claim: '' };
    return { verdict: 'shaky', line: 'You talk around it the way a cat walks around a bath. I used to do that.', contradicts: '', claim: answer.slice(0, 80) };
  }
}
export async function chronicle(facts: Record<string, unknown>, ending: string): Promise<Page> {
  const F: Record<string, Page> = {
    exposed: { headline: 'CHOSEN ONE CANNOT EXPLAIN ANYTHING', story: 'Questioned by the Inquisitor, the hero of Velmora blamed the moon. He was pelted with turnips, several of which he thanked.', tamsin: 'You had a good run, love. Next time try knowing one thing.', mirror: 'You kept the story going longer than most. The hard part was never the work, it was having to keep defending it.', step: 'Open something AI wrote for you and explain ten lines of it out loud.' },
    fell: { headline: 'EIGHTH BELL STAYS SILENT, SO DOES HERO', story: 'With the Oracle quiet and the city watching, the Chosen One began, stopped, began again, then went a colour. The Dread roared on schedule.', tamsin: 'It went quiet on you. It always does, on the day that counts.', mirror: 'Handing the work over felt free all week, and the bill came on one night. Even one more practice repair would have changed it.', step: 'Do one small task today with every AI tab closed.' },
    saint: { headline: 'BELL RINGS! NOBODY MORE SURPRISED THAN HERO', story: 'The Eighth Bell rang by the Chosen One\'s own hand. He has been declared a saint, and was seen checking whether anyone knew.', tamsin: 'You did it yourself, you daft thing. Why do you still look guilty?', mirror: 'You could do it after all. You are still carrying a story you no longer need.', step: 'Tell one person honestly which part of your last project was not you.' },
    true: { headline: 'NOT CHOSEN AFTER ALL, RINGS BELL ANYWAY', story: 'He told the whole square he had skipped his lessons, then rang the bell badly, with help. The Dread turned out to be small, and fond of bread.', tamsin: 'Out of tune, that bell. Loveliest thing I ever heard.', mirror: 'You said it out loud and the sky stayed up. Now you know enough to tell when the Oracle is wrong.', step: 'Spend fifteen minutes on the thing you skipped. Badly is fine.' },
  };
  if (ending === 'fell' && !facts.oracleUses) F.fell.mirror = 'You did not hide behind anyone this week. You ran out of practice, not honesty, and practice is the easy one to fix.';
  const f = F[ending];
  try { const o = await call('chronicle', { ...facts, ending }); return { headline: str(o.headline, 80, f.headline), story: str(o.story, 360, f.story), tamsin: str(o.tamsin, 160, f.tamsin), mirror: str(o.mirror, 320, f.mirror), step: str(o.step, 170, f.step) }; }
  catch { return f; }
}

const FACTS: Fact[] = [
  ['Current needs a complete loop to flow', true, 'Break the loop anywhere and the current stops.'], ['A bigger resistor lets more current through', false, 'More resistance means less current at the same voltage.'],
  ['Two equal resistors side by side halve the resistance', true, 'Two paths share the current, so together they resist less.'], ['A short circuit has very high resistance', false, 'A short has almost none, so the current shoots up.'],
  ['Current is measured in amps', true, 'Volts are the push, amps are the flow.'], ['A battery stores current inside it', false, 'It stores chemical energy and pushes charge around a loop.'],
  ['A fuse melts when too much current flows', true, 'It breaks the loop before the wires overheat.'], ['Resistors in a row share the same voltage', false, 'In a row they share the same current and split the voltage.'],
  ['A capacitor can hold charge after power is off', true, 'That is why old power supplies can still bite.'], ['Current gets used up by the first lamp', false, 'The same current leaves the lamp. Energy is what it spends.'],
].map(([t, ok, why]) => ({ t, ok, why }) as Fact);
const STEPS: Steps[] = [
  { goal: 'Fix a lamp that will not light', steps: ['Unplug the lamp', 'Open it and look for a break', 'Join the broken wire', 'Cover the joint with insulation', 'Plug in and test'], traps: ['Touch the bare wire to check', 'Use a bigger fuse', 'Join both wires together'] },
  { goal: 'Solder a wire to a board', steps: ['Heat the iron', 'Clean and tin the tip', 'Heat the pad and wire together', 'Feed solder into the joint', 'Take the iron away and let it cool'], traps: ['Blow on it while it is liquid', 'Drip solder onto cold metal', 'Hold the hot end'] },
  { goal: 'Find a bug in code an AI wrote', steps: ['Make the bug happen again', 'Find the smallest input that breaks it', 'Read the lines that input touches', 'Change one thing', 'Run it again to check'], traps: ['Paste it back and ask louder', 'Change five things at once', 'Delete the failing test'] },
];
const mix = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
export async function facts(topic: string, skill: string, ask: string, n: number, seen: string[] = []): Promise<Fact[] | null> {
  try { const o = await call('facts', { topic, skill, ask, n, seen: seen.slice(-8) }); const f: Fact[] = (o.facts as Fact[]).filter(x => typeof x?.t === 'string' && typeof x.ok === 'boolean').map(x => ({ t: str(x.t, 120, ''), ok: x.ok, why: str(x.why, 150, '') })).slice(0, n); if (f.length < 4 || f.every(x => x.ok) || f.every(x => !x.ok)) throw new Error('thin'); return f; }
  catch { return topic === HOME.topic ? mix(FACTS).slice(0, n) : null; }
}
export async function steps(topic: string, skill: string, ask: string): Promise<Steps | null> {
  try { const o = await call('steps', { topic, skill, ask }); const s = (o.steps as string[]).map(x => str(x, 80, '')).filter(Boolean), t = (o.traps as string[]).map(x => str(x, 80, '')).filter(Boolean); if (s.length < 4 || t.length < 2 || new Set(s).size < s.length) throw new Error('thin'); return { goal: str(o.goal, 70, skill), steps: s.slice(0, 6), traps: t.slice(0, 4) }; }
  catch { return topic === HOME.topic ? pick(STEPS) : null; }
}
export interface Lesson { head: string; body: string; tip: string }
export async function lesson(topic: string, skill: string, ask: string): Promise<Lesson | null> { try { const o = await call('lesson', { topic, skill, ask }); if (!o.body) return null; return { head: str(o.head, 70, skill), body: str(o.body, 320, ''), tip: str(o.tip, 160, '') }; } catch { return null; } }
/** Shared secret for the Daily Storm. */
export const DAILY = ['I tell everyone I can cook', 'My resume says advanced Excel', 'People think I can play guitar', 'I said I speak Spanish', 'Everyone thinks I understand investing', 'I told my team I know Git', 'My friends think I can swim', 'I said I know photography', 'I act like I understand chess', 'People think I can do first aid', 'I put Python on my resume', 'I said I can look after houseplants', 'Everyone thinks I know wine', 'I said I can drive a manual car'];
