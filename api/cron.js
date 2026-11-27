// 매일 아침(한국 시간 7시 30분 전후) Vercel Cron이 부른다
// 1) 연결된 아버지께 응원팀 소식 한 줄 푸시
// 2) 정해 둔 날수 이상 조용하면 가족에게 알림
import { redis, loadPair, computeState, pushTo, send, fail, K } from '../lib/core.js';
import { getNews } from './news.js';

export default async function handler(req, res) {
  try {
    const auth = req.headers.authorization || '';
    if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return send(res, 401, { error: 'unauthorized' });
    const [ids] = await redis(['SMEMBERS', K.pairs]);
    const newsCache = {};
    let dadPush = 0, kidAlert = 0;
    for (const id of ids || []) {
      const p = await loadPair(id);
      if (!p || !p.acceptedAt) continue;
      if (!newsCache[p.team]) newsCache[p.team] = (await getNews(p.team)).items[0] || null;
      const n = newsCache[p.team];
      const short = p.team.split(' ')[0];
      if (await pushTo(p.id, 'dad', { title: `${p.dad}, ${short} 소식 왔심더`, body: n ? n.title : '오늘 소식 보이소', url: `/dad?p=${p.id}&k=${p.dadKey}` })) dadPush++;
      const st = await computeState(p, 'kid');
      if (st.status === 'quiet') {
        const d = ['', '하루', '이틀', '사흘'][st.quietDays] || `${st.quietDays}일`;
        if (await pushTo(p.id, 'kid', { title: `${d}째 조용하시네요`, body: `${p.dad}께 전화 한번 드려 보세요`, url: `/kid?p=${p.id}&k=${p.kidKey}` })) kidAlert++;
      }
    }
    send(res, 200, { pairs: (ids || []).length, dadPush, kidAlert });
  } catch (e) { fail(res, e); }
}
