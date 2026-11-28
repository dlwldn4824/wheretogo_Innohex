// POST /api/event { id, key, type, data }
// 아버지: accept(받을게), open(소식 열기), mood(기분), reply(답장)
// 가족:   reply(답장, 버튼 문구나 직접 쓴 100자 이내 글)
import { redis, loadPair, savePair, roleOf, readBody, kst, pushTo, computeState, send, fail, K } from '../lib/core.js';

const MOODS = ['😡', '😞', '😐', '🙂', '😍'];
const MAX_TEXT = 100; // 한마디는 버튼 3개 또는 직접 입력(100자까지)

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST만 돼요' });
    const b = await readBody(req);
    const p = await loadPair(b.id);
    const role = roleOf(p, b.key);
    if (!role) return send(res, 404, { error: '링크가 맞지 않아요' });
    const now = new Date(), today = kst(now).date;
    const kidUrl = `/kid?p=${p.id}&k=${p.kidKey}`;
    const bump = () => redis(['SET', K.ver(p.id), String(Date.now())]);

    if (role === 'dad' && b.type === 'accept') {
      if (!p.acceptedAt) { p.acceptedAt = now.toISOString(); await savePair(p); await bump(); await pushTo(p.id, 'kid', { title: '별일없제?', body: `${p.dad}가 연결하셨어요`, url: kidUrl }); }
    } else if (role === 'dad' && b.type === 'open') {
      const [added] = await redis(['HSETNX', K.opens(p.id), today, now.toISOString()]);
      if (added === 1) { await bump(); await pushTo(p.id, 'kid', { title: '오늘 안부 도착 ✔', body: `${p.dad}가 오늘 ${p.team.split(' ')[0]} 소식 보셨어요`, url: kidUrl }); }
    } else if (role === 'dad' && b.type === 'mood' && MOODS.includes(b.data)) {
      await redis(['HSET', K.moods(p.id), today, b.data]); await bump();
      await pushTo(p.id, 'kid', { title: `${p.dad} 오늘 기분 ${b.data}`, body: '야구 소식 보고 남기셨어요', url: kidUrl });
    } else if (b.type === 'reply' && typeof b.data === 'string' && b.data.trim() && b.data.trim().length <= MAX_TEXT) {
      b.data = b.data.trim().replace(/\s+/g, ' ');
      await redis(['LPUSH', K.msgs(p.id), JSON.stringify({ from: role, text: b.data, at: now.toISOString() })], ['LTRIM', K.msgs(p.id), 0, 49], ['SET', K.ver(p.id), String(Date.now())]);
      const to = role === 'kid' ? 'dad' : 'kid';
      await pushTo(p.id, to, { title: role === 'kid' ? p.kid : p.dad, body: b.data, url: to === 'dad' ? `/dad?p=${p.id}&k=${p.dadKey}` : kidUrl });
    } else {
      return send(res, 400, { error: '알 수 없는 요청이에요' });
    }
    send(res, 200, await computeState(p, role));
  } catch (e) { fail(res, e); }
}
