// GET /api/state?id=&key=  → 지금 상태 (가족·아버지 공용)
import { loadPair, roleOf, computeState, send, fail } from '../lib/core.js';

export default async function handler(req, res) {
  try {
    const { id, key } = req.query || {};
    const p = await loadPair(id);
    const role = roleOf(p, key);
    if (!role) return send(res, 404, { error: '링크가 맞지 않아요' });
    send(res, 200, await computeState(p, role));
  } catch (e) { fail(res, e); }
}
