// GET /api/metrics?token=ADMIN_TOKEN            → 파일럿 퍼널과 유입 경로
// GET /api/metrics?token=...&exclude=PAIR_ID     → 테스트 연결을 집계에서 빼기
// GET /api/metrics?token=...&include=PAIR_ID     → 다시 넣기
import { redis, loadPair, kst, send, fail, K } from '../lib/core.js';

export default async function handler(req, res) {
  try {
    const q = req.query || {};
    if (!process.env.ADMIN_TOKEN || q.token !== process.env.ADMIN_TOKEN) return send(res, 401, { error: 'unauthorized' });
    if (q.exclude) await redis(['SADD', K.excluded, q.exclude]);
    if (q.include) await redis(['SREM', K.excluded, q.include]);

    const [ids, excl, froms] = await redis(['SMEMBERS', K.pairs], ['SMEMBERS', K.excluded], ['SMEMBERS', K.froms]);
    const ex = new Set(excl || []);
    const today = kst().date;
    const src = {}; // 유입 경로별
    const S = f => (src[f] ||= { visitors: 0, pairs: 0, dadOpened: 0, accepted: 0, nextDay: 0 });
    const f = { pairs: 0, dadOpened: 0, accepted: 0, dadPush: 0, eligibleNextDay: 0, nextDay: 0, kidReply: 0, openDays: 0, activeDays: 0 };

    for (const id of ids || []) {
      if (ex.has(id)) continue;
      const p = await loadPair(id); if (!p) continue;
      const s = S(p.from || 'direct');
      f.pairs++; s.pairs++;
      const [seen, opens, msgs, sub] = await redis(['GET', K.seen(id)], ['HKEYS', K.opens(id)], ['LRANGE', K.msgs(id), 0, 49], ['EXISTS', K.sub(id, 'dad')]);
      if (seen || p.acceptedAt) { f.dadOpened++; s.dadOpened++; }
      if (!p.acceptedAt) continue;
      f.accepted++; s.accepted++;
      if (sub) f.dadPush++;
      if ((msgs || []).some(m => JSON.parse(m).from === 'kid')) f.kidReply++;
      const start = kst(new Date(p.acceptedAt)).date;
      const next = new Date(Date.parse(start) + 86400000).toISOString().slice(0, 10);
      if (next <= today) { f.eligibleNextDay++; if ((opens || []).includes(next)) { f.nextDay++; s.nextDay++; } }
      f.activeDays += Math.round((Date.parse(today) - Date.parse(start)) / 86400000) + 1;
      f.openDays += (opens || []).length;
    }

    // 방문자(기기 기준, 중복 제거)
    const pages = ['home', 'kid', 'dad'];
    const uv = await redis(...pages.map(pg => ['PFCOUNT', K.uv(pg)]));
    const visitors = Object.fromEntries(pages.map((pg, i) => [pg, uv[i] || 0]));
    const fl = froms || [];
    if (fl.length) { const per = await redis(...fl.map(fr => ['PFCOUNT', K.uv('kid', fr)])); fl.forEach((fr, i) => { S(fr).visitors = per[i] || 0; }); }

    // 최근 7일 페이지뷰
    const days = [...Array(7)].map((_, i) => new Date(Date.parse(today) - (6 - i) * 86400000).toISOString().slice(0, 10));
    const pvRaw = await redis(...days.map(d => ['HGETALL', K.pv(d)]));
    const daily = days.map((d, i) => { const a = pvRaw[i] || [], o = { date: d, home: 0, kid: 0, dad: 0 }; for (let j = 0; j < a.length; j += 2) { const pg = a[j].split('|')[0]; o[pg] = (o[pg] || 0) + +a[j + 1]; } return o; });

    const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
    send(res, 200, {
      funnel: [
        { step: '가족 화면 방문(기기)', n: visitors.kid },
        { step: '연결 링크 만듦', n: f.pairs },
        { step: '아버지가 링크 열어 봄', n: f.dadOpened },
        { step: '아버지가 받을게', n: f.accepted },
        { step: '아버지 알림 허용', n: f.dadPush },
        { step: '다음 날 다시 열어 봄', n: f.nextDay, of: f.eligibleNextDay },
      ],
      rates: {
        linkFromVisit: pct(f.pairs, visitors.kid), dadOpenRate: pct(f.dadOpened, f.pairs), acceptRate: pct(f.accepted, f.pairs),
        pushRate: pct(f.dadPush, f.accepted), nextDayReturnRate: pct(f.nextDay, f.eligibleNextDay),
        dailyOpenRate: pct(f.openDays, f.activeDays), kidReplyRate: pct(f.kidReply, f.accepted),
      },
      visitors, sources: src, daily, excluded: [...ex],
    });
  } catch (e) { fail(res, e); }
}
