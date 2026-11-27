// POST /api/pair  { dad, kid, team, quiet }  → 새 연결을 만들고 가족용·아버지용 키를 돌려준다
import { redis, rid, savePair, readBody, send, fail, K } from '../lib/core.js';

const TEAMS = ['롯데 자이언츠', 'NC 다이노스', '삼성 라이온즈', 'KIA 타이거즈', '한화 이글스', 'LG 트윈스', '두산 베어스', 'SSG 랜더스', 'KT 위즈', '키움 히어로즈'];
const clean = (s, n, d) => (String(s || '').replace(/[<>]/g, '').trim().slice(0, n) || d);

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST만 돼요' });
    const b = await readBody(req);
    const team = TEAMS.includes(b.team) ? b.team : TEAMS[0];
    const p = {
      id: rid(9), kidKey: rid(12), dadKey: rid(12),
      dad: clean(b.dad, 8, '아부지'), kid: clean(b.kid, 8, '자녀'),
      team, quiet: [1, 2, 3].includes(+b.quiet) ? +b.quiet : 2,
      createdAt: new Date().toISOString(), acceptedAt: null,
      from: /^[a-z0-9_-]{1,24}$/i.test(b.from || '') ? String(b.from).toLowerCase() : 'direct',
    };
    await savePair(p);
    await redis(['SADD', K.pairs, p.id]);
    send(res, 200, { id: p.id, kidKey: p.kidKey, dadKey: p.dadKey });
  } catch (e) { fail(res, e); }
}
