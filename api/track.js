// POST /api/track { page, from, vid, id? }
// 화면을 연 기록. 이름·연락처는 받지 않고, 기기마다 임의 번호(vid)와 유입 경로(from)만 남긴다.
import { redis, kst, readBody, send, fail, K } from '../lib/core.js';

const PAGES = ['home', 'kid', 'dad'];
const okFrom = f => (/^[a-z0-9_-]{1,24}$/i.test(f || '') ? String(f).toLowerCase() : 'direct');

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST만 돼요' });
    const b = await readBody(req);
    if (!PAGES.includes(b.page) || !/^[\w-]{8,40}$/.test(b.vid || '')) return send(res, 400, { error: 'bad' });
    const from = okFrom(b.from), day = kst().date;
    const cmds = [
      ['HINCRBY', K.pv(day), `${b.page}|${from}`, 1],
      ['EXPIRE', K.pv(day), 60 * 60 * 24 * 60],
      ['PFADD', K.uv(b.page), b.vid],
      ['PFADD', K.uv(b.page, from), b.vid],
      ['SADD', K.froms, from],
    ];
    // 아버지 링크: 수락 전이라도 '링크를 열었다'를 쌍마다 한 번 기록
    if (b.page === 'dad' && /^[\w-]{6,40}$/.test(b.id || '')) cmds.push(['SET', K.seen(b.id), new Date().toISOString(), 'NX']);
    await redis(...cmds);
    send(res, 200, { ok: true });
  } catch (e) { fail(res, e); }
}
