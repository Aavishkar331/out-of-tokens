// The rules of the world. Pure logic: a program goes in, a list of events comes out.
export interface Obj { id: string; name: string; note?: string; spr: string; x: number; y: number; solid?: boolean; item?: boolean; tag?: string; bad?: string; guards?: string; eats?: string; needs?: string; asleep?: boolean; bites?: boolean; lights?: string; sting?: string; gone?: boolean; w?: number; h?: number }
export type Goal = { bring: string } | { bin: string[]; keep: string[] } | { across: string[] };
export interface Room { id: string; title: string; want: string; map: string[]; objs: Obj[]; start: [number, number]; goal: Goal; par: number; budget: number; battery?: number; hint: string; place?: 'home' | 'park' | 'forest' | 'river' | 'exam' }
export interface Step { do: string; what?: string | string[]; to?: string; dir?: string; n?: number; name?: string }
export interface Program { steps: Step[]; avoid?: string[]; quiet?: boolean; careful?: boolean; pace?: string; boat?: boolean }
export interface State { room: Room; objs: Obj[]; fire: Set<number>; x: number; y: number; hold: string | null; used: number; ended: '' | 'win' | 'fail'; binned: string[] }
export type Ev = { t: 'move'; x: number; y: number; slow?: boolean; pace?: string; cost?: number } | { t: 'act'; name: string } | { t: 'ferry'; x: number; bx: number } | { t: 'splash' } | { t: 'light'; id: string } | { t: 'throw'; id: string; x: number; y: number } | { t: 'take' | 'drop' | 'gone' | 'wake' | 'feed' | 'open'; id: string; x?: number; y?: number } | { t: 'douse' | 'boom' | 'burn' | 'dead' | 'bump' } | { t: 'say'; text: string } | { t: 'end'; win: boolean; text: string; lesson?: string };
export const W = 13, H = 8;
const D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export function fresh(room: Room): State {
  const fire = new Set<number>(); room.map.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'F') fire.add(y * W + x); }));
  return { room, objs: room.objs.map(o => ({ ...o })), fire, x: room.start[0], y: room.start[1], hold: null, used: 0, ended: '', binned: [] };
}
const near = (ax: number, ay: number, b: Obj) => { const w = b.w ?? 1, h = b.h ?? 1; const dx = Math.max(b.x - ax, 0, ax - (b.x + w - 1)), dy = Math.max(b.y - ay, 0, ay - (b.y + h - 1)); return [dx, dy]; };
export const covers = (o: Obj, x: number, y: number) => !o.gone && x >= o.x && x < o.x + (o.w ?? 1) && y >= o.y && y < o.y + (o.h ?? 1);
export function run(s: State, p: Program): Ev[] {
  const ev: Ev[] = [], room = s.room, get = (id?: string | null) => s.objs.find(o => o.id === id && !o.gone), avoid = new Set(p.avoid ?? []), careful = !!p.careful; let pace = ['run', 'jump', 'crawl'].includes(p.pace ?? '') ? p.pace! : ''; if (pace === 'jump') avoid.delete('fire');
  if (careful) { avoid.add('fire'); s.objs.forEach(o => (o.asleep || o.guards || o.bites) && avoid.add(o.id)); }
  const fail = (text: string, lesson: string) => { s.ended = 'fail'; ev.push({ t: 'end', win: false, text, lesson }); return false; };
  const say = (text: string) => { ev.push({ t: 'say', text }); return false; };
  const wall = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || room.map[y][x] === '#';
  const wet = (n: number) => room.map[(n / W) | 0][n % W] === '~', low = (x: number, y: number) => room.map[y]?.[x] === 'c', river = room.map.some(r => r.includes('~')), side = (x: number) => (x < 6 ? 0 : 1); let boat = !!p.boat;
  const block = (x: number, y: number) => wall(x, y) || (low(x, y) && pace !== 'crawl') || s.objs.some(o => o.solid && covers(o, x, y));
  const shy = (x: number, y: number) => (avoid.has('fire') && s.fire.has(y * W + x)) || ((avoid.has('river') || boat) && wet(y * W + x)) || s.objs.some(o => !o.gone && avoid.has(o.id) && (o.asleep || o.guards || o.bites) && Math.max(...near(x, y, o)) <= (o.asleep ? 2 : 1));
  const path = (o: Obj, safe: boolean) => {
    const prev = new Map<number, number>([[s.y * W + s.x, -1]]), q = [s.y * W + s.x];
    for (let i = 0; i < q.length; i++) { const x = q[i] % W, y = (q[i] / W) | 0, [dx, dy] = near(x, y, o); if (o.solid ? dx + dy === 1 : dx + dy === 0) { const out: number[] = []; for (let c = q[i]; prev.get(c) !== -1; c = prev.get(c)!) out.push(c); return out.reverse(); }
      for (const [a, b] of D) { const n = (y + b) * W + x + a; if (prev.has(n) || block(x + a, y + b) || (o.id === 'fire' && s.fire.has(n)) || (safe && shy(x + a, y + b))) continue; prev.set(n, q[i]); q.push(n); } }
    return null;
  };
  let now = 0;
  /** Walk to the boat and ride it, with whatever is in hand. */
  const ferry = (): boolean => {
    const b = get('boat'); if (!b) return say('There is no boat here.'); const from = side(s.x), was = boat; boat = false; avoid.add('river');
    const r = path({ id: 'dock', name: 'boat', spr: '', x: b.x + (from ? 1 : -1), y: b.y }, true); if (!r || !follow(r)) return false; boat = was;
    b.x = from ? 5 : 7; s.x = from ? 4 : 8; s.used += 3; ev.push({ t: 'ferry', x: s.x, bx: b.x }); if (!('across' in room.goal)) return true;
    const left = (id: string) => { const q = get(id); return q && s.hold !== id && side(q.x) === from ? q : undefined; }, fox = left('fox'), hen = left('chicken'), corn = left('seeds');
    if (fox && hen) { ev.push({ t: 'wake', id: 'fox' }); lose('chicken'); return fail('You left the fox with the chicken. There is no chicken now.', 'Somebody has to watch them.'); }
    if (hen && corn) { ev.push({ t: 'wake', id: 'chicken' }); lose('seeds'); return fail('You left the chicken with the seeds. There are no seeds now.', 'Somebody has to watch them.'); }
    return true;
  };
  const go = (o: Obj): boolean => {
    if (river && boat && o.id !== 'boat' && side(o.x) !== side(s.x) && !ferry()) return false;
    let r = path(o, true); if (!r && pace === 'jump' && avoid.has('fire')) { avoid.delete('fire'); r = path(o, true); }
    if (!r && pace !== 'crawl') { const y = room.map.findIndex(m => m.includes('c')); if (y >= 0) { const hole: Obj = { id: 'hole', name: 'hole', spr: '', x: room.map[y].indexOf('c'), y, solid: true }, q = path(hole, true); if (q) { if (!follow(q)) return false; ev.push({ t: 'bump' }); return say('Bonk. That hole is lower than my head.'); } } }
    if (!r) { const door = s.objs.find(d => d.needs && d.solid && !d.gone); if (door && o.id !== door.id && path(door, true)) { if (!go(door)) return false; ev.push({ t: 'bump' }); return say(p.steps.slice(now + 1).some(q => q.what === door.needs || q.what === door.id || q.to === door.id) ? 'Bonk. The door is locked. I do things in the order you say them, and you said the door later.' : 'Bonk. The door is locked. You did not mention the door.'); } if (path(o, false)) return say(avoid.has('river') && river ? 'I can\'t get there without crossing the river. So I stopped.' : avoid.has('fire') && s.fire.size ? 'I can\'t get there without touching the fire. So I stopped.' : 'I can\'t get there without passing what you told me to avoid.'); return say(door ? 'There is a locked door in the way. You did not mention the door.' : `I can't reach the ${o.name}.`); }
    return follow(r, o.id === 'you');
  };
  const follow = (r: number[], home = false): boolean => {
    for (let i = 0; i < r.length; i++) { const from = s.y * W + s.x, over = pace === 'jump' && s.fire.has(r[i]) && r[i + 1] !== undefined && r[i + 1] - r[i] === r[i] - from && !s.fire.has(r[i + 1]); if (over) i++; if (!stepTo(r[i], home && i === r.length - 1, over ? 'jump' : pace)) return false; }
    return true;
  };
  const stepTo = (n: number, home = false, how = pace): boolean => {
      s.x = n % W; s.y = (n / W) | 0; const cost = careful || how === 'crawl' || how === 'jump' ? 2 : how === 'run' ? 0.5 : 1, loud = how === 'jump' || how === 'run', hush = !loud && (p.quiet || how === 'crawl'); s.used += cost; ev.push({ t: 'move', x: s.x, y: s.y, slow: careful || hush, pace: how, cost });
      const cup = get(s.hold); if (how === 'jump' && cup?.tag !== 'bucket' && cup && /coffee/.test(cup.name)) { lose(cup.id); return fail(`It jumped with the ${cup.name}. The ${cup.name} landed first.`, 'Jumping and hot drinks do not mix.'); }
      if (wet(n)) { ev.push({ t: 'splash' }); return fail('It walked into the river. Robots do not float.', 'There was a boat.'); }
      if (s.fire.has(n)) { ev.push({ t: 'burn' }); return fail('It walked straight through the fire.', 'You never told it to avoid the fire.'); }
      const y = s.objs.find(a => !a.gone && a.bites && Math.max(...near(s.x, s.y, a)) <= 1); if (y) { ev.push({ t: 'wake', id: y.id }); return fail(`The ${y.name} bit it. To a ${y.name}, a robot is mostly cables.`, `You never told it to avoid the ${y.name}.`); }
      const z = s.objs.find(a => !a.gone && a.asleep && Math.max(...near(s.x, s.y, a)) <= (loud ? 4 : 2)); if (z && !hush) { z.asleep = false; ev.push({ t: 'wake', id: z.id }); return loud ? fail(`${how === 'jump' ? 'Jumping' : 'Running'} is loud. You woke the ${z.name}.`, 'Move in a quieter way.') : fail(`Robots beep when they walk. You woke the ${z.name}.`, 'You never told it to be quiet.'); }
      if (room.battery && s.used >= room.battery && !home) { ev.push({ t: 'dead' }); return fail('The battery died on the way.', careful ? 'Being careful is slow. Say exactly what to avoid instead.' : 'Too many steps. Find a shorter plan.'); }
    return true;
  };
  const drop = () => { const h = get(s.hold); if (h) { h.x = s.x; h.y = s.y; ev.push({ t: 'drop', id: h.id, x: s.x, y: s.y }); } s.hold = null; };
  const take = (o: Obj): boolean => {
    if (s.hold === o.id) return true; if (o.id === 'you') return say('I am not strong enough to carry you. Sorry.'); if (!o.item && !o.guards) return say(`The ${o.name} is too heavy to carry.`); if (!go(o)) return false;
    const g = s.objs.find(a => !a.gone && a.guards === o.id); if (g) { ev.push({ t: 'wake', id: g.id }); return fail(g.sting ?? `The ${g.name} attacked. It was guarding the ${o.name}.`, `You never told it to deal with the ${g.name} first.`); }
    if (o.guards) { ev.push({ t: 'wake', id: o.id }); return fail(`It tried to pick up an angry ${o.name}.`, `Give the ${o.name} something it likes instead.`); }
    if (s.hold) drop(); s.hold = o.id; ev.push({ t: 'take', id: o.id }); return true;
  };
  const lose = (id: string) => { const o = get(id)!; o.gone = true; if (s.hold === id) s.hold = null; ev.push({ t: 'gone', id }); };
  const give = (o: Obj, to: Obj): boolean => {
    if (o.id === to.id) return say('That is the same thing twice.'); if (!take(o) || !go(to)) return false;
    return arrive(o, to);
  };
  const arrive = (o: Obj, to: Obj): boolean => {
    if (to.id === 'you') {
      if (o.bad) { lose(o.id); return fail(o.bad, `You said "${o.tag ?? o.name}". It brought one.`); }
      if ('bring' in room.goal && room.goal.bring === o.id) { s.ended = 'win'; ev.push({ t: 'end', win: true, text: `You got the ${o.name}.` }); return false; }
      drop(); say(`Here is the ${o.name}. As requested.`); return true;
    }
    if (to.id === 'bin') { lose(o.id); s.binned.push(o.id); if ('bin' in room.goal) { if (room.goal.keep.includes(o.id)) return fail(`It threw away your ${o.name}.`, 'You did not say what counts as trash.'); } else if ('bring' in room.goal && room.goal.bring === o.id) return fail(`It threw away the ${o.name}.`, 'That was the thing you needed.'); return true; }
    if (to.id === 'fire') return use(o, to);
    if (to.needs) return use(o, to);
    if (to.eats) { if ('bring' in room.goal && room.goal.bring === o.id) { lose(o.id); return fail(`The ${to.name} ate your ${o.name}.`, `Give the ${to.name} its own food.`); } if (to.eats !== o.id) { drop(); return say(`The ${to.name} does not want the ${o.name}.`); } lose(o.id); to.guards = undefined; to.eats = undefined; ev.push({ t: 'feed', id: to.id }); return true; }
    if (to.asleep) { to.asleep = false; ev.push({ t: 'wake', id: to.id }); return fail(`It put the ${o.name} on the sleeping ${to.name}.`, 'Let him sleep.'); }
    drop(); return true;
  };
  const burn = (b: Obj, o?: Obj): boolean => {
    if (b.id === 'water') { lose(b.id); s.fire.clear(); ev.push({ t: 'douse' }); return true; } if (b.id === 'oil') { ev.push({ t: 'boom' }); return fail('It threw OIL on the fire.', o ? 'You asked for that one.' : 'There are two buckets. It took the nearest one.'); } if ('bring' in room.goal && room.goal.bring === b.id) { lose(b.id); return fail(`It threw your ${b.name} into the fire.`, 'Pick something that puts out fire.'); } lose(b.id); say(`I threw the ${b.name} into the fire. It is a bigger fire now.`); return true;
  };
  /** Walk until the target is within five tiles and in plain sight, then let go. */
  const toss = (o: Obj, to: Obj): boolean => {
    if (o.id === to.id) return say('That is the same thing twice.'); if (!take(o)) return false;
    const mx = to.x + ((to.w ?? 1) - 1) / 2, my = to.y + ((to.h ?? 1) - 1) / 2, sees = (n: number) => { const x = n % W, y = (n / W) | 0; if (Math.hypot(mx - x, my - y) > 5) return false; for (let i = 1; i < 20; i++) { const a = Math.round(x + (mx - x) * i / 20), b = Math.round(y + (my - y) * i / 20); if (wall(a, b) || s.objs.some(d => d.needs && d.solid && d.id !== to.id && covers(d, a, b))) return false; } return true; };
    if (!sees(s.y * W + s.x)) { const r = path(to, true); if (!r) return go(to); const k = r.findIndex(sees); if (!follow(k < 0 ? r : r.slice(0, k + 1))) return false; }
    s.used += 1; ev.push({ t: 'throw', id: o.id, x: mx, y: my });
    if (to.id === 'you' && /coffee|laptop/.test(o.name)) { lose(o.id); return fail(`It threw the ${o.name} at you. You did not catch it.`, 'Some things should be carried.'); }
    if (to.id === 'fire') return burn(o, o); if (to.needs) { drop(); return say(`The ${o.name} bounced off the ${to.name}.`); } return arrive(o, to);
  };
  const fireAt = (): Obj | null => { if (!s.fire.size) return null; let best = -1, bd = 1e9; for (const f of s.fire) { const d = Math.abs(f % W - s.x) + Math.abs(((f / W) | 0) - s.y); if (d < bd) { bd = d; best = f; } } return { id: 'fire', name: 'fire', spr: '', x: best % W, y: (best / W) | 0, solid: true }; };
  const use = (o: Obj | undefined, to?: Obj): boolean => {
    if (o?.id === 'boat') { boat = true; return ferry(); }
    if (o?.lights) return say('It is a pile of wood. It needs to be on fire to do anything.');
    if (!to) { if (!o) return say('Use what, exactly?'); const tool: Obj = o; const d = s.objs.find(a => !a.gone && a.solid && a.needs === tool.id); if (d) return use(tool, d); if (tool.tag === 'bucket' && s.fire.size) return use(tool, fireAt()!); if (!take(tool)) return false; return say(`I am now using the ${tool.name}. Nothing happened.`); }
    if (to.id === 'fire') { const b = o ?? s.objs.filter(a => !a.gone && a.tag === 'bucket').sort((a, c) => Math.abs(a.x - s.x) + Math.abs(a.y - s.y) - Math.abs(c.x - s.x) - Math.abs(c.y - s.y))[0]; if (!b) { ev.push({ t: 'burn' }); return fail('It tried to put out the fire with its hands.', 'Tell it what to use.'); } if (!take(b)) return false; const f = fireAt(); if (!f) return say('What fire?'); avoid.add('fire'); if (!go(f)) return false; return burn(b, o); }
    if (to.needs) { if (!o) { if (s.hold === to.needs) o = get(to.needs); else { if (!go(to)) return false; return say('The door is locked. Something should open it.'); } } if (!o || !take(o) || !go(to)) return false; if (o.id !== to.needs) return say(`The ${o.name} does not open the ${to.name}.`); lose(o.id); to.solid = false; to.gone = true; ev.push({ t: 'open', id: to.id }); return true; }
    return o ? give(o, to) : go(to);
  };
  const tidy = () => { if (!s.ended && 'across' in room.goal && side(s.x) && room.goal.across.every(a => side(get(a)?.x ?? 0) || s.hold === a)) { s.ended = 'win'; ev.push({ t: 'end', win: true, text: 'Everyone is across. Nobody was eaten.' }); } if (!s.ended && 'bin' in room.goal && room.goal.bin.every(b => s.binned.includes(b))) { s.ended = 'win'; ev.push({ t: 'end', win: true, text: 'All clean, and nothing important is in the bin.' }); } return ev; };
  const find = (id?: string) => (id === 'fire' ? fireAt() ?? undefined : get(id));
  for (const [i, st] of p.steps.slice(0, 14).entries()) { now = i;
    const whats = Array.isArray(st.what) ? st.what : [st.what], to = find(st.to);
    for (const id of whats) {
      const o = find(id); if (id && !o) { if (s.binned.includes(id)) continue; say(id === 'fire' ? 'There is no fire.' : 'I can\'t find that here.'); return tidy(); } let ok = true;
      switch (st.do) {
        case 'go': case 'take': if (o?.id === 'boat') { boat = true; const r = path({ id: 'dock', name: 'boat', spr: '', x: o.x + (side(s.x) ? 1 : -1), y: o.y }, true); ok = !!r && follow(r); if (ok && i === p.steps.length - 1) say('I am at the boat. Now what?'); break; } if (st.do === 'take') { ok = o ? take(o) : say('Take what?'); break; } ok = o ? o.id === 'fire' ? (ev.push({ t: 'burn' }), fail('It went to the fire. As instructed.', 'It does what you say.')) : go(o) && (i < Math.min(p.steps.length, 14) - 1 || !o.item || (say(`I am at the ${o.name}. You did not say what to do with it.`), true)) : say('Go where?'); break;
        case 'walk': { const d = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as Record<string, number[]>)[st.dir ?? '']; if (!d) { ok = say('Walk which way?'); break; } for (let k = 0; ok && k < (st.n ?? 1); k++) { const x = s.x + d[0], y = s.y + d[1]; if (block(x, y)) { ev.push({ t: 'bump' }); say('Bonk. Something is in the way.'); break; } if (shy(x, y)) { say('You told me to avoid that. So I stopped.'); break; } ok = stepTo(y * W + x); } break; }
        case 'cross': { if (o && o.id !== 'boat') { if (!o.item) { ok = say(`The ${o.name} does not fit in the boat.`); break; } if (s.hold !== o.id && side(o.x) !== side(s.x)) { ok = say(`I can't reach the ${o.name} from this side of the river.`); break; } if (!take(o)) { ok = false; break; } } else drop();
          ok = ferry(); if (ok && o && o.id !== 'boat') { const spot: Obj = { id: 'spot', name: 'bank', spr: '', x: room.objs.find(q => q.id === o.id)!.x, y: room.objs.find(q => q.id === o.id)!.y }; if (side(spot.x) !== side(s.x)) spot.x = 12 - spot.x; const r = path(spot, true); if (r) ok = follow(r); drop(); } break; }
        case 'light': { if (!o) { ok = say('Light what?'); break; } if (o.id === 'you') { ok = say('I would never. Probably.'); break; } if (!go(o)) { ok = false; break; } ev.push({ t: 'light', id: o.id });
          if (o.lights) { const b = get(o.lights); if (b) { b.gone = true; ev.push({ t: 'gone', id: b.id }); } } else if (o.asleep || o.guards || o.bites) ok = fail(`It tried to set the ${o.name} on fire. The ${o.name} objected.`, 'Please do not.'); else if (o.item) { lose(o.id); if ('bring' in room.goal && room.goal.bring === o.id || 'keep' in room.goal && room.goal.keep.includes(o.id)) ok = fail(`It set your ${o.name} on fire.`, 'It does what you say.'); } else say(`The ${o.name} does not burn. I tried.`); break; }
        case 'jump': { const d = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as Record<string, number[]>)[st.dir ?? '']; if (!d) { ok = stepTo(s.y * W + s.x, false, 'jump'); break; } const x = s.x + d[0] * 2, y = s.y + d[1] * 2; if (wall(s.x + d[0], s.y + d[1]) || block(x, y) || s.objs.some(q => q.needs && q.solid && covers(q, s.x + d[0], s.y + d[1]))) { ev.push({ t: 'bump' }); say('Bonk. There is nowhere to land.'); break; } ok = stepTo(y * W + x, false, 'jump'); break; }
        case 'throw': ok = o && to ? toss(o, to) : say(o ? 'Throw it where?' : 'Throw what?'); break;
        case 'act': { const name = (st.name ?? '').toLowerCase().replace(/[^a-z ]/g, '').trim().slice(0, 18) || 'thing'; s.used += 1; ev.push({ t: 'act', name }); if (/crouch|crawl|duck|kneel/.test(name)) { pace = 'crawl'; break; } say(`I did the ${name}. It helped nobody.`); break; }
        case 'give': ok = o && to ? give(o, to) : say(o ? 'Give it to whom?' : 'Give what?'); break;
        case 'use': ok = use(o, to); break;
        case 'open': ok = o ? use(undefined, o) : say('Open what?'); break;
        case 'hit': if (!o) ok = say('Hit what?'); else if (o.id === 'you') ok = say('I would never. Probably.'); else if (o.id === 'fire') { ev.push({ t: 'burn' }); ok = fail('It punched the fire.', 'Fire does not mind being punched.'); } else { if (!go(o)) { ok = false; break; } if (o.asleep || o.guards) { ev.push({ t: 'wake', id: o.id }); ok = fail(`It hit the ${o.name}. The ${o.name} hit back.`, 'Violence costs tokens too.'); } else if (o.needs) ok = fail('It punched the door until it broke. The robot broke, not the door.', 'There is a key.'); else if ('bring' in room.goal && room.goal.bring === o.id || 'keep' in room.goal && room.goal.keep.includes(o.id)) { lose(o.id); ok = fail(`It smashed the ${o.name}.`, 'It does what you say.'); } else say(`I hit the ${o.name}. I feel nothing.`); } break;
        case 'drop': { const h = get(s.hold), me = get('you'); if (h && me && Math.max(...near(s.x, s.y, me)) <= 1) ok = give(h, me); else drop(); break; }
        case 'wait': s.used += 2; say('Waiting. This is my best skill.'); break;
        case 'say': { const z = s.objs.find(a => !a.gone && a.asleep); if (z) { z.asleep = false; ev.push({ t: 'wake', id: z.id }); ok = fail(`It said that out loud. The ${z.name} woke up.`, 'Talking is not quiet.'); } else say('I said it. Nobody replied.'); break; }
        default: ok = say('I don\'t know how to do that.');
      }
      if (st.do === 'cross' && !('across' in room.goal)) boat = true; // he has met the boat now
      if (!ok) return tidy();
    }
  }
  return tidy();
}
const KNOWN = 'snake bear dog bees honey campfire light burn camper hole duck river across cross back boat fox phone return coffee old new fresh good key door laptop charger notes note homework donut seeds seed chicken roommate bin bone banana peel sock dead cat fire water oil bucket trash table shelf robot room bed bring get give take grab fetch use open unlock drop put throw feed clean go walk run jump crawl crouch sneak avoid dodge skip quiet quietly silent silently shh careful carefully slow fast left right up down me my the and then to on with no not all it on over around out hit wait safe safely'.split(' ');
/** "silentlaptopme" is three words, however you type it. */
function pieces(w: string): number {
  const best = [0]; for (let i = 1; i <= w.length; i++) { best[i] = 99; for (const k of KNOWN) if (k.length <= i && w.startsWith(k, i - k.length)) best[i] = Math.min(best[i], best[i - k.length] + 1); }
  if (best[w.length] < 99) return best[w.length];
  let n = 0; for (let i = 0; i < w.length;) { const k = KNOWN.filter(q => q.length > 3 && w.startsWith(q, i)).sort((a, b) => b.length - a.length)[0]; if (k) n++; i += k ? k.length : 1; } return n;
}
/** Words cost a token each. Long words cost more, and glued words cost what they would cost apart. */
export const tokens = (text: string) => (text.normalize('NFC').toLowerCase().match(/[\p{L}\p{M}'\u2019]+|\p{N}+/gu) ?? []).reduce((n, w) => n + (/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(w) ? [...w].length : Math.max([...w].length > 8 ? Math.ceil([...w].length / 6) : 1, pieces(w))), 0);
/** Small offline parser: used when no AI model answers, and for tests. */
export function parse(text: string, s: State): Program {
  let t = ' ' + text.toLowerCase().replace(/([\p{L}]+) *-?> *([\p{L}]+)/gu, (_, a, b) => `, ${a === 'key' ? 'use' : 'give'} ${a} ${b}, `).replace(/(^|[ ,])[~!-] *([\p{L}]+)/gu, '$1, avoid $2, ').replace(/[^\p{L}\p{N}' ,.]/gu, ' ') + ' '; const p: Program = { steps: [], avoid: [] };
  if (/ (quiet|quietly|silent|silently|softly|sneak) /.test(t.replace(/[,.]/g, ' '))) p.quiet = true; if (/ (careful|carefully|safely) /.test(t.replace(/[,.]/g, ' '))) p.careful = true; const how = / (jump|jumping|hop|run|running|crawl|crawling|crouch|crouching) /.exec(t.replace(/[,.]/g, ' ')); if (how) { p.pace = /^(jump|hop)/.test(how[1]) ? 'jump' : /^run/.test(how[1]) ? 'run' : 'crawl'; t = t.replace(how[0], ' '); }
  const objs = s.objs.filter(o => !o.gone), all = (c: string) => { const hits: { i: number; id: string }[] = []; const w = c.replace(/[.,]/g, ' '); if (/ fire/.test(w)) hits.push({ i: w.search(/ fire/), id: 'fire' }); if (/ river/.test(w)) hits.push({ i: w.search(/ river/), id: 'river' }); if (/ (me|you|here) /.test(w)) hits.push({ i: w.search(/ (me|you|here) /), id: 'you' }); for (const o of [...objs].sort((a, b) => b.name.length - a.name.length)) { let i = w.indexOf(' ' + o.name); if (i < 0 && o.name.endsWith('s')) i = w.indexOf(' ' + o.name.slice(0, -1) + ' '); if (i >= 0 && o.id !== 'you' && !hits.some(h => h.i === i)) hits.push({ i, id: o.id }); } for (const o of [...objs].sort((a, b) => Math.abs(a.x - s.x) + Math.abs(a.y - s.y) - Math.abs(b.x - s.x) - Math.abs(b.y - s.y))) for (const k of [o.tag, o.name.split(' ')[0]]) if (k) { const i = w.indexOf(' ' + k); if (i >= 0 && !hits.some(h => h.id === o.id) && !hits.some(h => objs.find(q => q.id === h.id)?.tag === o.tag && o.tag) && !hits.some(h => h.i === i)) hits.push({ i, id: o.id }); } return hits.sort((a, b) => a.i - b.i).map(h => h.id); };
  t = t.replace(/ (?:and )?(?:avoid|avoiding|without touching|don't touch|dont touch|around) ([^,.]*?)(?=,|\.| and | then |$)/g, (_, x) => { p.avoid!.push(...all(' ' + x + ' ')); return ' '; });
  if (/ boat /.test(t)) { p.boat = true; t = t.replace(/ (?:by|use|with|in|take) boat /g, ' ').replace(/ boat /g, ' '); }
  for (const c0 of t.split(/,|\.| then | and /)) { const c = ' ' + c0.trim() + ' '; if (!c.trim()) continue; const ids = all(c), items = ids.filter(i => i !== 'you'), trash = objs.filter(o => o.tag === 'trash').map(o => o.id);
    if (/ (across|cross|back|return) /.test(c) && s.objs.some(o => o.id === 'boat')) p.steps.push({ do: 'cross', what: items[0] }); else if (/ (light|burn|ignite) /.test(c)) p.steps.push({ do: 'light', what: items[0] }); else if (/ clean /.test(c)) p.steps.push({ do: 'give', what: objs.filter(o => o.item).map(o => o.id), to: 'bin' }); else if (/ (bin|throw away|trash) /.test(c) && / (all|trash|everything) /.test(c)) p.steps.push({ do: 'give', what: / everything /.test(c) ? objs.filter(o => o.item).map(o => o.id) : trash, to: 'bin' });
    else if (/ (bring|get|fetch) /.test(c)) p.steps.push({ do: 'give', what: items[0], to: 'you' }); else if (/ (give|feed|put|pour|throw) /.test(c)) { const a = items.find(i => objs.find(o => o.id === i)?.item), b = ids.find(i => i !== a); p.steps.push({ do: 'give', what: a, to: b }); } else if (/ use /.test(c)) p.steps.push({ do: 'use', what: items[0], to: items[1] }); else if (/ (open|unlock) /.test(c)) p.steps.push({ do: 'open', what: items[0] }); else if (/ (take|grab|pick) /.test(c)) p.steps.push({ do: 'take', what: items[0] }); else if (/ (hit|punch|kick|attack) /.test(c)) p.steps.push({ do: 'hit', what: items[0] }); else if (/ (left|right|up|down) /.test(c)) p.steps.push({ do: 'walk', dir: / (left|right|up|down) /.exec(c)![1], n: Number(/\d+/.exec(c)?.[0] ?? 1) }); else if (/ (go|walk|run) /.test(c)) p.steps.push({ do: 'go', what: ids[0] });
    else for (const i of items) if (objs.find(o => o.id === i)?.item) p.steps.push(/ me /.test(c) ? { do: 'give', what: i, to: 'you' } : { do: 'go', what: i }); }
  return p;
}
