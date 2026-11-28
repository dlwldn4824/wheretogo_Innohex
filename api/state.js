// GET /api/state?id=&key=       → 지금 상태 (가족·아버지 공용)
// GET /api/state?id=&key=&v=1   → 바뀐 게 있는지만 { ver, build } (2초마다 가볍게 확인, Redis 한 번)
import { redis, loadPair, roleOf, computeState, send, fail, K } from '../lib/core.js';

export default async function handler(req, res) {
  try {
    const { id, key, v } = req.query || {};
    if (v && /^[\w-]{6,40}$/.test(id || '')) {
      const [raw, ver] = await redis(['GET', K.pair(id)], ['GET', K.ver(id)]);
      if (!roleOf(raw && JSON.parse(raw), key)) return send(res, 404, { error: '링크가 맞지 않아요' });
      return send(res, 200, { ver: ver || '0', build: (process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7) });
    }
    const p = await loadPair(id);
    const role = roleOf(p, key);
    if (!role) return send(res, 404, { error: '링크가 맞지 않아요' });
    send(res, 200, await computeState(p, role));
  } catch (e) { fail(res, e); }
}
