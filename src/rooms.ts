import { W, H, fresh, run, parse, tokens, type Obj, type Room } from './sim.ts';
const o = (id: string, name: string, x: number, y: number, more: Partial<Obj> = {}): Obj => ({ id, name, spr: id, x, y, item: true, ...more });
const you = (x: number, y: number): Obj => ({ id: 'you', name: 'you', spr: 'you', x, y, w: 2, h: 3, solid: true });
const furn = (id: string, name: string, x: number, y: number, w = 1, h = 1): Obj => ({ id, name, spr: id, x, y, w, h, solid: true });
const mate = (x: number, y: number): Obj => ({ id: 'roommate', name: 'roommate', spr: 'roommate', x, y, w: 1, h: 2, solid: true, asleep: true, note: 'asleep, wakes if he hears a noise' });
const OLD = 'It brought the old coffee. You drank it. It was three weeks old.';
export const ROOMS: Room[] = [
  { id: 'coffee', place: 'home', title: 'Good morning', want: 'You want your coffee.', par: 2, budget: 20, hint: 'Just ask. "bring coffee" costs 2 tokens.', start: [5, 4], goal: { bring: 'coffee' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), furn('table', 'table', 10, 2, 1, 1), o('coffee', 'coffee', 10, 4)] },
  { id: 'fire', place: 'home', title: 'The shortcut', want: 'You want your coffee. The kitchen is a bit on fire.', par: 4, budget: 20, hint: 'It takes the shortest way. Tell it what to avoid.', start: [4, 4], goal: { bring: 'coffee' },
    map: ['#############', '#......#....#', '#...........#', '#......#....#', '#......F....#', '#......#....#', '#......#....#', '#############'],
    objs: [you(1, 3), o('coffee', 'coffee', 10, 4)] },
  { id: 'twins', place: 'home', title: 'Which one?', want: 'You want coffee. Good coffee.', par: 3, budget: 20, hint: 'There are two coffees. It takes the nearest one.', start: [5, 4], goal: { bring: 'fresh' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), o('old', 'old coffee', 8, 3, { tag: 'coffee', bad: OLD, note: 'three weeks old' }), o('fresh', 'fresh coffee', 11, 6, { tag: 'coffee' }), furn('table', 'table', 10, 1)] },
  { id: 'door', place: 'home', title: 'Locked out', want: 'Your laptop is in the locked room.', par: 4, budget: 24, hint: 'It will not think about the door unless you do.', start: [4, 5], goal: { bring: 'laptop' },
    map: ['#############', '#.......#...#', '#.......#...#', '#.......#...#', '#...........#', '#.......#...#', '#.......#...#', '#############'],
    objs: [you(1, 3), o('key', 'key', 6, 1), { id: 'door', name: 'door', spr: 'door', x: 8, y: 4, solid: true, needs: 'key', note: 'locked, the key opens it' }, o('laptop', 'laptop', 10, 2)] },
  { id: 'sleep', place: 'home', title: 'Do not disturb', want: 'You want your laptop. Your roommate is asleep.', par: 3, budget: 20, hint: 'Robots beep when they walk. One word fixes that.', start: [4, 5], goal: { bring: 'laptop' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), mate(8, 3), o('laptop', 'laptop', 11, 4), furn('shelf', 'shelf', 5, 1, 2, 1)] },
  { id: 'crawl', place: 'park', title: 'Mind your head', want: 'You are in a playground now. Your phone is behind the hedge.', par: 3, budget: 20, hint: 'The robot is taller than the hole. How would you get through?', start: [4, 4], goal: { bring: 'phone' },
    map: ['#############', '#.......#...#', '#.......#...#', '#.......#...#', '#.......#...#', '#.......c...#', '#.......#...#', '#############'],
    objs: [you(1, 3), o('phone', 'phone', 10, 3)] },
  { id: 'chicken', place: 'park', title: 'The chicken', want: 'You want the donut. The chicken also wants the donut.', par: 5, budget: 26, hint: 'The chicken likes seeds more than donuts.', start: [4, 5], goal: { bring: 'donut' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), { id: 'chicken', name: 'chicken', spr: 'chicken', x: 9, y: 3, guards: 'donut', eats: 'seeds', note: 'angry, guards the donut, loves seeds' }, o('donut', 'donut', 10, 3), o('seeds', 'seeds', 6, 6)] },
  { id: 'clean', place: 'park', title: 'Clean up', want: 'Bin the trash. Keep the laptop and the cat.', par: 3, budget: 24, hint: '"Clean everything" is how you lose a laptop.', start: [5, 4], goal: { bin: ['bone', 'peel', 'sock'], keep: ['laptop', 'cat'] },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), furn('bin', 'bin', 11, 1), o('bone', 'bone', 6, 2, { tag: 'trash', note: 'trash' }), o('peel', 'banana peel', 9, 5, { tag: 'trash', note: 'trash' }), o('sock', 'dead sock', 4, 6, { tag: 'trash', note: 'trash' }), o('laptop', 'laptop', 7, 5, { note: 'expensive' }), o('cat', 'cat', 9, 2, { note: 'your cat' })] },
  { id: 'snake', place: 'forest', title: 'Something in the grass', want: 'Your coffee is in a forest. So is a snake.', par: 4, budget: 20, hint: 'It takes the shortest way. The snake is on it.', start: [4, 4], goal: { bring: 'coffee' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), o('coffee', 'coffee', 11, 4), { id: 'snake', name: 'snake', spr: 'snake', x: 7, y: 4, bites: true }] },
  { id: 'bees', place: 'forest', title: 'Honey', want: 'You want the honey. The bees made it. They know.', par: 4, budget: 20, hint: 'Bees hate smoke.', start: [4, 6], goal: { bring: 'honey' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), furn('tree', 'tree', 9, 2), o('honey', 'honey', 10, 3), { id: 'bees', name: 'bees', spr: 'bees', x: 11, y: 3, guards: 'honey', sting: 'The bees attacked. All of them. It was their honey.' }, { id: 'campfire', name: 'campfire', spr: 'campfire', x: 9, y: 5, solid: true, lights: 'bees' }] },
  { id: 'bear', place: 'forest', title: 'The bear likes honey too', want: 'You want the honey. The bear is asleep. The bees are not.', par: 5, budget: 24, hint: 'Smoke for the bees. Silence for the bear.', start: [4, 6], goal: { bring: 'honey' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), furn('tree', 'tree', 9, 1), { id: 'bear', name: 'bear', spr: 'bear', x: 7, y: 3, solid: true, asleep: true }, o('honey', 'honey', 10, 2), { id: 'bees', name: 'bees', spr: 'bees', x: 11, y: 2, guards: 'honey', sting: 'The bees attacked. All of them. It was their honey.' }, { id: 'campfire', name: 'campfire', spr: 'campfire', x: 10, y: 5, solid: true, lights: 'bees' }] },
  { id: 'river', place: 'river', title: 'There is a river now', want: 'You want your laptop. Do not ask about the river.', par: 4, budget: 20, hint: 'Robots do not float. Boats do.', start: [4, 2], goal: { bring: 'laptop' },
    map: ['#############', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#############'],
    objs: [you(1, 3), o('laptop', 'laptop', 10, 2), { id: 'boat', name: 'boat', spr: 'boat', x: 5, y: 4, note: 'crosses the river' }] },
  { id: 'ferry', place: 'river', title: 'Somebody is camping', want: 'You want the donut. Someone is asleep next to it.', par: 5, budget: 24, hint: 'You need the boat, and you need him to stay asleep.', start: [4, 5], goal: { bring: 'donut' },
    map: ['#############', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#############'],
    objs: [you(1, 3), { ...mate(10, 3), name: 'camper' }, o('donut', 'donut', 9, 2), { id: 'boat', name: 'boat', spr: 'boat', x: 5, y: 4 }] },
  { id: 'dog', place: 'exam', title: 'The oldest excuse', want: 'You want your homework. The dog has not eaten it yet.', par: 5, budget: 24, hint: 'The dog would rather have something else.', start: [4, 2], goal: { bring: 'homework' },
    map: ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'],
    objs: [you(1, 3), { id: 'dog', name: 'dog', spr: 'dog', x: 9, y: 4, guards: 'homework', eats: 'bone', sting: 'The dog ate your homework. Nobody will believe you.' }, o('homework', 'homework', 10, 4), o('bone', 'bone', 6, 6)] },
  { id: 'kitchen', place: 'exam', title: 'Two buckets', want: 'Your homework is behind the fire. Nothing goes around this one.', par: 6, budget: 28, hint: 'One bucket is water. The nearest one is not.', start: [4, 4], goal: { bring: 'homework' },
    map: ['#############', '#......#....#', '#......#....#', '#......F....#', '#......F....#', '#......#....#', '#......#....#', '#############'],
    objs: [you(1, 3), o('oil', 'oil bucket', 5, 2, { tag: 'bucket', note: 'oil, burns' }), o('water', 'water bucket', 3, 6, { tag: 'bucket', note: 'water, puts out fire' }), o('homework', 'homework', 10, 4)] },
  { id: 'battery', place: 'exam', title: 'Low battery', want: 'You need the charger. The robot has 26 steps left.', par: 4, budget: 24, battery: 26, hint: 'Being careful is slow. Say exactly what you mean.', start: [4, 4], goal: { bring: 'charger' },
    map: ['#############', '#...........#', '#...........#', '#......#....#', '#......F....#', '#......#....#', '#......#....#', '#############'],
    objs: [you(1, 3), o('charger', 'charger', 9, 4)] },
  { id: 'exam', place: 'exam', title: 'Exam in ten minutes', want: 'Get your exam notes. Everything is wrong at once.', par: 7, budget: 34, hint: 'Door, fire, roommate. Say all three, in very few words.', start: [3, 1], goal: { bring: 'notes' },
    map: ['#############', '#.....#.....#', '#.....F.....#', '#.....#.....#', '#.....#..####', '#.....#.....#', '#........####', '#############'],
    objs: [you(1, 3), o('key', 'key', 9, 1), mate(11, 1), { id: 'door', name: 'door', spr: 'door', x: 9, y: 5, solid: true, needs: 'key', note: 'locked, the key opens it' }, o('notes', 'notes', 11, 5)] },
];
/** Hidden room: you fell asleep in the exam. */
export const SECRET: Room = { id: 'secret', place: 'river', title: 'You fell asleep in the exam', want: 'Get the fox, the chicken and the seeds across. The boat holds the robot and one more.', par: 12, budget: 30, hint: 'The fox eats the chicken. The chicken eats the seeds. Not while the robot is watching.', start: [4, 4], goal: { across: ['fox', 'chicken', 'seeds'] },
  map: ['#############', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#....~~~....#', '#############'],
  objs: [you(1, 3), o('fox', 'fox', 2, 1), o('seeds', 'seeds', 4, 1), o('chicken', 'chicken', 3, 6), { id: 'boat', name: 'boat', spr: 'boat', x: 5, y: 4, note: 'crosses the river' }] };
export const PLACES = [{ id: 'home', name: 'Bedroom' }, { id: 'park', name: 'Playground' }, { id: 'forest', name: 'Forest' }, { id: 'river', name: 'River' }, { id: 'exam', name: 'Exam day' }] as const;
const THINGS: [string, string][] = [['laptop', 'laptop'], ['donut', 'donut'], ['charger', 'charger'], ['homework', 'homework'], ['notes', 'notes'], ['coffee', 'coffee']];
/** Endless and Daily rooms: built from parts, then proven solvable and proven not trivial. */
export function makeRoom(rng: () => number, level: number): Room & { solution: string } {
  const R = (n: number) => (rng() * n) | 0;
  for (let tries = 0; ; tries++) {
    const [id, name] = THINGS[R(THINGS.length)], want = new Set<string>(), pool = ['fire', 'door', 'sleep', 'chicken', 'twin']; const count = Math.min(3, 1 + Math.floor(level / 3)); while (want.size < count) want.add(pool[R(pool.length)]); if (want.has('chicken') && want.has('twin')) continue; if (want.has('fire') && want.has('door') && count === 2 && tries % 2) continue;
    const g: string[][] = Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x && y && x < W - 1 && y < H - 1 ? '.' : '#'))), cut = 6 + R(3), gap = 1 + R(6); for (let y = 1; y < H - 1; y++) if (y !== gap) g[y][cut] = '#'; const gap2 = 1 + ((gap + 2 + R(3)) % 6);
    const objs: Obj[] = [you(1, 3)], start: [number, number] = [4, 2 + R(4)], busy = (x: number, y: number) => g[y][x] !== '.' || (x <= 3 && y >= 2 && y <= 6) || (x === start[0] && y === start[1]) || (Math.abs(x - cut) <= 1 && (y === gap || y === gap2)) || objs.some(q => Math.abs(q.x - x) + Math.abs(q.y - y) < 2), spot = (a: number, b: number): [number, number] => { for (let k = 0; k < 60; k++) { const x = a + R(b - a), y = 1 + R(H - 2); if (!busy(x, y)) return [x, y]; } return [-1, -1]; };
    const parts: string[] = [], tail: string[] = []; const [tx, ty] = spot(cut + 2, W - 1); if (tx < 0) continue; objs.push(o(id, want.has('twin') ? `new ${name}` : name, tx, ty, want.has('twin') ? { tag: name } : {}));
    if (want.has('fire')) { g[gap][cut] = 'F'; if (gap2 === gap) continue; g[gap2][cut] = '.'; tail.push('avoid fire'); }
    if (want.has('door')) { const dy = want.has('fire') ? gap2 : gap; objs.push({ id: 'door', name: 'door', spr: 'door', x: cut, y: dy, solid: true, needs: 'key', note: 'locked, the key opens it' }); const [x, y] = spot(4, cut - 1); if (x < 0) continue; objs.push(o('key', 'key', x, y)); parts.push('use key'); }
    if (want.has('twin')) { const [x, y] = want.has('door') ? spot(cut + 1, W - 1) : spot(4, cut); if (x < 0) continue; objs.push(o('broken', `broken ${name}`, x, y, { tag: name, spr: id, bad: `It brought the broken ${name}. It does not work. It has never worked.`, note: 'broken' })); }
    if (want.has('chicken')) { if (tx + 1 >= W - 1 || g[ty][tx + 1] !== '.') continue; objs.push({ id: 'chicken', name: 'chicken', spr: 'chicken', x: tx + 1, y: ty, guards: id, eats: 'seeds', note: `angry, guards the ${name}, loves seeds` }); const [x, y] = spot(4, cut); if (x < 0) continue; objs.push(o('seeds', 'seeds', x, y)); parts.push('give chicken seeds'); }
    if (want.has('sleep')) { let x = 0, y = 0, ok = false; for (let k = 0; k < 40 && !ok; k++) { x = cut + 1 + R(W - cut - 3); y = 1 + R(H - 3); ok = !busy(x, y) && !busy(x, y + 1); } if (!ok) continue; objs.push(mate(x, y)); }
    const solution = [...parts, `${want.has('sleep') ? 'quietly ' : ''}bring ${want.has('twin') ? 'new ' : ''}${name}${tail.length ? ' ' + tail[0] : ''}`].join(', ');
    const room: Room = { id: 'gen', place: (['home', 'park', 'forest', 'exam'] as const)[Math.floor(level / 2) % 4], title: '', want: `You want the ${want.has('twin') ? 'new ' : ''}${name}.`, map: g.map(r => r.join('')), objs, start, goal: { bring: id }, par: tokens(solution), budget: tokens(solution) * 3 + 6, hint: 'Look for what could go wrong, and say only that.' };
    const a = fresh(room); run(a, parse(solution, a)); if (a.ended !== 'win') continue;
    let trivial = false; for (const drop of [...parts, want.has('sleep') ? 'quietly ' : '', want.has('twin') ? 'new ' : '', tail[0] ?? ''].filter(Boolean)) { const b = fresh(room); run(b, parse(solution.replace(drop, ''), b)); if (b.ended === 'win') trivial = true; } if (trivial) continue;
    return { ...room, solution };
  }
}
