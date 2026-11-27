// GET /api/metrics?token=ADMIN_TOKEN → 파일럿 지표 (발표용 숫자)
import { redis, loadPair, kst, send, fail, K } from '../lib/core.js';

export default async function handler(req, res) {
  try {
    if (!process.env.ADMIN_TOKEN || (req.query || {}).token !== process.env.ADMIN_TOKEN) return send(res, 401, { error: 'unauthorized' });
    const [ids] = await redis(['SMEMBERS', K.pairs]);
    let created = 0, accepted = 0, eligibleNextDay = 0, returnedNextDay = 0, withKidReply = 0, withDadPush = 0, openDays = 0, activeDays = 0;
    const today = kst().date;
    for (const id of ids || []) {
      const p = await loadPair(id); if (!p) continue;
      created++;
      if (!p.acceptedAt) continue;
      accepted++;
      const [opensArr, msgsArr, sub] = await redis(['HKEYS', K.opens(id)], ['LRANGE', K.msgs(id), 0, 49], ['EXISTS', K.sub(id, 'dad')]);
      const start = kst(new Date(p.acceptedAt)).date;
      const next = new Date(Date.parse(start) + 86400000).toISOString().slice(0, 10);
      if (next <= today) { eligibleNextDay++; if ((opensArr || []).includes(next)) returnedNextDay++; }
      if ((msgsArr || []).some(s => JSON.parse(s).from === 'kid')) withKidReply++;
      if (sub) withDadPush++;
      const span = Math.round((Date.parse(today) - Date.parse(start)) / 86400000) + 1;
      activeDays += span; openDays += (opensArr || []).length;
    }
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
    send(res, 200, {
      created, accepted, acceptRate: pct(accepted, created),
      nextDayReturnRate: pct(returnedNextDay, eligibleNextDay), nextDayEligible: eligibleNextDay,
      dailyOpenRate: pct(openDays, activeDays),
      kidReplyRate: pct(withKidReply, accepted), dadPushOn: pct(withDadPush, accepted),
    });
  } catch (e) { fail(res, e); }
}
