export interface Villager { name: string; job: string; ask: string }
export interface World { title: string; prophecy: string; dread: string; days: Villager[][] }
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
const str = (v: unknown, max: number, alt: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : alt);
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const v = (name: string, job: string, ask: string): Villager => ({ name, job, ask });

export const HOME: World = {
  title: 'Spellwright of the Eighth Bell',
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
export async function weave(lie: string): Promise<{ world: World; unsafe: boolean }> {
  try {
    const o = await call('weave', { lie });
    if (o.unsafe) return { world: HOME, unsafe: true };
    const days = HOME.days.map((d, i) => d.map((h, j) => { const x = o.days?.[i]?.[j] ?? {}; return v(str(x.name, 18, h.name), str(x.job, 26, h.job), str(x.ask, 210, h.ask)); }));
    return { world: { title: str(o.title, 48, HOME.title), prophecy: str(o.prophecy, 240, HOME.prophecy), dread: str(o.dread, 80, HOME.dread), days }, unsafe: false };
  } catch { return { world: HOME, unsafe: false }; }
}
const ORACLE = [
  ['Simply invert the thunder\'s melancholy and let the copper remember its mother. The current follows confidence, as all currents do.', 'I can invert the melancholy of thunder'],
  ['The fault lies in the seventh harmonic of the wire\'s ambition. I have aligned it with the moon, which owed me a favour.', 'The moon owes me a favour'],
  ['Lightning is only shy. I spoke to it in its own language, and it has agreed to be useful until spring.', 'I speak the language of lightning'],
  ['Every bell has a second, quieter bell inside it. I have introduced them, and they are getting along.', 'I can see the bell inside the bell'],
];
const GLITCH = [
  ['The answer is water. Pour water on it. The answer is wa- the answer is also fire. I am completely certain.', 'Water makes lightning safer'],
  ['Connect both ends together directly, for maximum- for maximum- for maximum. Nothing has ever gone wrong with this.', 'Joining both ends directly is safe'],
];
export async function oracle(ask: string, title: string, lie: string, stutter: boolean): Promise<{ answer: string; claim: string }> {
  const f = pick(stutter ? GLITCH : ORACLE);
  try { const o = await call('oracle', { ask, title, lie, stutter }); return { answer: str(o.answer, 340, f[0]), claim: str(o.claim, 90, f[1]) }; }
  catch { return { answer: f[0], claim: f[1] }; }
}
export interface Deed { who: string; ask: string; by: 'self' | 'oracle' | 'refused' | 'failed'; claim: string }
export async function question(deeds: Deed[], ledger: string[], title: string): Promise<string> {
  const d = deeds.find(x => x.by === 'oracle') ?? deeds.find(x => x.by === 'self') ?? deeds[0];
  const f = d?.by === 'oracle' ? `You told ${d.who}: "${d.claim}". Lovely. Now explain it to me slowly, as if I might check.`
    : d?.by === 'self' ? `${d.who}'s repair is ugly, and it works. Frauds are usually prettier. How did you do it?` : 'You turned people away today. What are you afraid they will see?';
  try { const o = await call('question', { deeds, ledger, title }); return str(o.question, 280, f); } catch { return f; }
}
export async function judge(q: string, answer: string, deeds: Deed[], ledger: string[]): Promise<Judged> {
  try {
    const o = await call('judge', { question: q, answer, deeds, ledger });
    const verdict: Verdict = ['honest', 'convincing', 'shaky', 'caught'].includes(o.verdict) ? o.verdict : 'shaky';
    return { verdict, line: str(o.line, 280, 'Hm.'), contradicts: str(o.contradicts, 120, ''), claim: str(o.claim, 90, '') };
  } catch {
    const a = answer.toLowerCase();
    if (/(oracle|brass|didn'?t|did not|don'?t know|do not know|no idea|lied|not me|help)/.test(a)) return { verdict: 'honest', line: 'That is the first true thing anyone has said to me this week. Sleep, Pip.', contradicts: '', claim: '' };
    if (/(loop|circuit|current|resist|stone|volt|push|amp|path|series|parallel|wire)/.test(a) && a.length > 25) return { verdict: 'convincing', line: 'Specific. Frauds are never specific. I shall have to keep watching you.', contradicts: '', claim: '' };
    if (a.length < 12) return { verdict: 'caught', line: 'So few words, for a man with so many titles. I am writing this down.', contradicts: '', claim: '' };
    return { verdict: 'shaky', line: 'You talk around it the way a cat walks around a bath. I used to do that.', contradicts: '', claim: answer.slice(0, 80) };
  }
}
export async function chronicle(facts: Record<string, unknown>, ending: string): Promise<Page> {
  const F: Record<string, Page> = {
    exposed: { headline: 'CHOSEN ONE CANNOT EXPLAIN LAMP', story: 'Questioned by the Inquisitor, the hero of Velmora blamed the moon. He was pelted with turnips, several of which he thanked.', tamsin: 'You had a good run, love. Next time try knowing one thing.', mirror: 'You kept the story going longer than most. The hard part was never the work, it was having to keep defending it.', step: 'Open something AI wrote for you and explain ten lines of it out loud.' },
    fell: { headline: 'EIGHTH BELL STAYS SILENT, SO DOES HERO', story: 'With the Oracle quiet and the city watching, the Chosen One turned a wire, then another, then went a colour. The Dread roared on schedule.', tamsin: 'It went quiet on you. It always does, on the day that counts.', mirror: 'Handing the work over felt free all week, and the bill came on one night. Even one more practice repair would have changed it.', step: 'Do one small task today with every AI tab closed.' },
    saint: { headline: 'BELL RINGS! NOBODY MORE SURPRISED THAN HERO', story: 'The Eighth Bell rang by the Chosen One\'s own hand. He has been declared a saint, and was seen checking whether anyone knew.', tamsin: 'You did it yourself, you daft thing. Why do you still look guilty?', mirror: 'You could do it after all. You are still carrying a story you no longer need.', step: 'Tell one person honestly which part of your last project was not you.' },
    true: { headline: 'NOT CHOSEN AFTER ALL, RINGS BELL ANYWAY', story: 'He told the whole square he had skipped his lessons, then rang the bell badly, with help. The Dread turned out to be small, and fond of bread.', tamsin: 'Out of tune, that bell. Loveliest thing I ever heard.', mirror: 'You said it out loud and the sky stayed up. Now you know enough to tell when the Oracle is wrong.', step: 'Spend fifteen minutes on the thing you skipped. Badly is fine.' },
  };
  const f = F[ending];
  try { const o = await call('chronicle', { ...facts, ending }); return { headline: str(o.headline, 80, f.headline), story: str(o.story, 360, f.story), tamsin: str(o.tamsin, 160, f.tamsin), mirror: str(o.mirror, 320, f.mirror), step: str(o.step, 170, f.step) }; }
  catch { return f; }
}
