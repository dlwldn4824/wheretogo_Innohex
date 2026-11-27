// POST /api/subscribe { id, key, sub }  → 이 기기로 푸시 받기
// GET  /api/subscribe                   → 브라우저가 쓸 공개 키
import { redis, loadPair, roleOf, readBody, send, fail, K } from '../lib/core.js';

export default async function handler(req, res) {
  try {
    if (req.method === 'GET') return send(res, 200, { publicKey: process.env.VAPID_PUBLIC_KEY || null });
    const b = await readBody(req);
    const p = await loadPair(b.id);
    const role = roleOf(p, b.key);
    if (!role) return send(res, 404, { error: '링크가 맞지 않아요' });
    if (!b.sub || !b.sub.endpoint || !/^https:\/\//.test(b.sub.endpoint)) return send(res, 400, { error: '알림 정보가 이상해요' });
    await redis(['SET', K.sub(p.id, role), JSON.stringify({ endpoint: b.sub.endpoint, keys: b.sub.keys })]);
    send(res, 200, { ok: true });
  } catch (e) { fail(res, e); }
}
