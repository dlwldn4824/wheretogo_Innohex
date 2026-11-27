// POST /api/event { id, key, type, data }
// 아버지: accept(받을게), open(소식 열기), mood(기분), reply(답장)
// 가족:   reply(답장)
import { redis, loadPair, savePair, roleOf, readBody, kst, pushTo, computeState, send, fail, K } from '../lib/core.js';

const MOODS = ['😡', '😞', '😐', '🙂', '😍'];
const KID_REPLIES = ['밥은 뭇나?', '마, 내도 기분 좋네', '주말에 전화할게요'];
const DAD_REPLIES = ['니도 밥 뭇나?', '걱정 마라', '주말에 온나'];

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST만 돼요' });
    const b = await readBody(req);
    const p = await loadPair(b.id);
    const role = roleOf(p, b.key);
    if (!role) return send(res, 404, { error: '링크가 맞지 않아요' });
    const now = new Date(), today = kst(now).date;
    const kidUrl = `/kid?p=${p.id}&k=${p.kidKey}`;

    if (role === 'dad' && b.type === 'accept') {
      if (!p.acceptedAt) { p.acceptedAt = now.toISOString(); await savePair(p); await pushTo(p.id, 'kid', { title: '별일없제?', body: `${p.dad}가 연결하셨어요`, url: kidUrl }); }
    } else if (role === 'dad' && b.type === 'open') {
      const [added] = await redis(['HSETNX', K.opens(p.id), today, now.toISOString()]);
      if (added === 1) await pushTo(p.id, 'kid', { title: '오늘 안부 도착 ✔', body: `${p.dad}가 오늘 ${p.team.split(' ')[0]} 소식 보셨어요`, url: kidUrl });
    } else if (role === 'dad' && b.type === 'mood' && MOODS.includes(b.data)) {
      await redis(['HSET', K.moods(p.id), today, b.data]);
      await pushTo(p.id, 'kid', { title: `${p.dad} 오늘 기분 ${b.data}`, body: '야구 소식 보고 남기셨어요', url: kidUrl });
    } else if (b.type === 'reply' && (role === 'kid' ? KID_REPLIES : DAD_REPLIES).includes(b.data)) {
      await redis(['LPUSH', K.msgs(p.id), JSON.stringify({ from: role, text: b.data, at: now.toISOString() })], ['LTRIM', K.msgs(p.id), 0, 49]);
      const to = role === 'kid' ? 'dad' : 'kid';
      await pushTo(p.id, to, { title: role === 'kid' ? p.kid : p.dad, body: b.data, url: to === 'dad' ? `/dad?p=${p.id}&k=${p.dadKey}` : kidUrl });
    } else {
      return send(res, 400, { error: '알 수 없는 요청이에요' });
    }
    send(res, 200, await computeState(p, role));
  } catch (e) { fail(res, e); }
}
