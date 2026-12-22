// The leaderboard. Three sorted sets in Redis (Upstash REST): daily, story, endless. Best score per player.
const env = re => { const k = Object.keys(process.env).find(k => re.test(k)); return k && process.env[k]; };
const LIMIT = { daily: 40, story: 60, endless: 500 }; // more than anyone can honestly reach
const RUDE = /fuck|shit|cunt|nigg|fag|rape|hitler|nazi|bitch|chut|madar|bhos|gand|lund|porn/i;
const redis = async cmds => {
  const url = env(/REST_API_URL$|REDIS_REST_URL$/), token = env(/REST_API_TOKEN$|REDIS_REST_TOKEN$/); if (!url || !token) throw new Error('no database');
  const r = await fetch(url.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('database ' + r.status); return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
};
const keyOf = (mode, day) => {
  if (!Object.hasOwn(LIMIT, mode)) return null; if (mode !== 'daily') return `oot:${mode}`;
  return /^\d{4}-\d\d-\d\d$/.test(day) && Math.abs(Date.parse(day) - Date.now()) < 2 * 864e5 ? `oot:daily:${day}` : null;
};
const okId = id => typeof id === 'string' && /^[a-z0-9-]{8,40}$/i.test(id);

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const post = req.method === 'POST', q = (post ? req.body : req.query) || {}; if (!post && req.method !== 'GET') return res.status(405).json({ error: 'GET or POST' });
  const key = keyOf(q.mode, q.day), id = okId(q.id) ? q.id : null; if (!key) return res.status(400).json({ error: 'bad board' });
  try {
    if (post) {
      const name = String(q.name ?? '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14), score = q.score;
      if (!id || name.length < 2 || !Number.isInteger(score) || score < 0 || score > LIMIT[q.mode]) return res.status(400).json({ error: 'bad score' });
      if (RUDE.test(name.replace(/[ _.-]/g, ''))) return res.status(400).json({ error: 'Pick a nicer name.' });
      const ip = String(req.headers?.['x-forwarded-for'] || 'x').split(',')[0].trim(), [n] = await redis([['INCR', `oot:rate:${ip}`], ['EXPIRE', `oot:rate:${ip}`, 60]]);
      if (n > 20) return res.status(429).json({ error: 'Slow down.' });
      await redis([['ZADD', key, 'GT', score, id], ['HSET', 'oot:names', id, name], ...(q.mode === 'daily' ? [['EXPIRE', key, 4 * 86400]] : [])]);
    }
    const [flat, rank, mine, players] = await redis([['ZREVRANGE', key, 0, 9, 'WITHSCORES'], ['ZREVRANK', key, id || '-'], ['ZSCORE', key, id || '-'], ['ZCARD', key]]);
    const ids = flat.filter((_, i) => i % 2 === 0), names = ids.length ? (await redis([['HMGET', 'oot:names', ...ids]]))[0] : [];
    return res.status(200).json({ top: ids.map((x, i) => ({ name: names[i] || 'someone', score: Number(flat[i * 2 + 1]), me: x === id })), rank: rank === null ? null : rank + 1, mine: mine === null ? null : Number(mine), players });
  } catch (e) { console.warn('board', e.message); return res.status(503).json({ error: 'The leaderboard is asleep.' }); }
}
