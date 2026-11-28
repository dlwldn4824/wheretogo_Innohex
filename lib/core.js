// 파일럿 공용 로직: Upstash Redis(REST), 웹 푸시, 상태 계산
import webpush from 'web-push';
import crypto from 'node:crypto';

const RURL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const RTOK = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const hasStore = () => Boolean(RURL && RTOK);

export async function redis(...cmds) {
  if (!hasStore()) throw Object.assign(new Error('저장소가 아직 연결되지 않았어요'), { status: 503 });
  const r = await fetch(`${RURL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${RTOK}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`redis ${r.status}`);
  const out = await r.json();
  return out.map(x => x.result);
}

export const rid = (n = 12) => crypto.randomBytes(n).toString('base64url');

// 다른 프로젝트와 같은 Redis를 나눠 쓸 수 있으니 모든 키에 byeolil: 접두어
const NS = 'byeolil:';
const K = {
  pair: id => `${NS}pair:${id}`,
  opens: id => `${NS}pair:${id}:opens`,
  moods: id => `${NS}pair:${id}:moods`,
  msgs: id => `${NS}pair:${id}:msgs`,
  ver: id => `${NS}pair:${id}:ver`, // 열람·기분·답장이 생길 때마다 바뀌는 값 (화면이 가볍게 확인)
  sub: (id, role) => `${NS}pair:${id}:sub:${role}`,
  pairs: `${NS}pairs`,
  seen: id => `${NS}pair:${id}:seen`,
  pv: day => `${NS}pv:${day}`,
  uv: (page, from) => `${NS}uv:${page}${from ? ':' + from : ''}`,
  froms: `${NS}froms`,
  excluded: `${NS}excluded`,
};
export { K };

// 한국 시간 기준 날짜와 분
export function kst(d = new Date()) {
  const t = new Date(d.getTime() + 9 * 3600 * 1000);
  return { date: t.toISOString().slice(0, 10), min: t.getUTCHours() * 60 + t.getUTCMinutes() };
}
const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

export async function loadPair(id) {
  if (!/^[\w-]{6,40}$/.test(id || '')) return null;
  const [raw] = await redis(['GET', K.pair(id)]);
  return raw ? JSON.parse(raw) : null;
}
export async function savePair(p) { await redis(['SET', K.pair(p.id), JSON.stringify(p)]); }

export function roleOf(p, key) {
  if (!p || !key) return null;
  if (key === p.kidKey) return 'kid';
  if (key === p.dadKey) return 'dad';
  return null;
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

// 평소 패턴: 최근 14일 소식을 연 시각(분)의 중앙값과 흩어짐
export function pattern(opens) {
  const recent = Object.keys(opens).sort().slice(-14).map(k => opens[k]);
  const mins = recent.map(iso => kst(new Date(iso)).min).sort((a, b) => a - b);
  if (mins.length < 3) return null;
  const med = mins[Math.floor(mins.length / 2)];
  const dev = mins.map(m => Math.abs(m - med)).sort((a, b) => a - b);
  const mad = dev[Math.floor(dev.length / 2)];
  return { median: med, spread: mad, lateAfter: Math.min(med + Math.max(120, 2 * mad), 23 * 60) };
}

export async function computeState(p, role) {
  const [opensArr, moodsArr, msgsArr] = await redis(['HGETALL', K.opens(p.id)], ['HGETALL', K.moods(p.id)], ['LRANGE', K.msgs(p.id), 0, 29]);
  const toObj = a => { const o = {}; for (let i = 0; i < (a || []).length; i += 2) o[a[i]] = a[i + 1]; return o; };
  const opens = toObj(opensArr), moods = toObj(moodsArr);
  const msgs = (msgsArr || []).map(s => JSON.parse(s));
  const now = kst();
  const openDates = Object.keys(opens).sort();
  const last = openDates[openDates.length - 1] || null;
  const since = last || (p.acceptedAt ? kst(new Date(p.acceptedAt)).date : null);
  const quietDays = since ? dayDiff(since, now.date) : 0;
  const pat = pattern(opens);
  let status = 'pending';
  if (p.acceptedAt) {
    if (opens[now.date]) status = 'ok';
    else if (quietDays >= p.quiet && last) status = 'quiet';
    else if (quietDays >= p.quiet && !last) status = 'quiet';
    else if (pat && now.min > pat.lateAfter) status = 'late';
    else status = 'wait';
  }
  const days = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(Date.parse(now.date) - i * 86400000).toISOString().slice(0, 10); days.push({ date: d, opened: !!opens[d], mood: moods[d] || null }); }
  return {
    role, id: p.id, dad: p.dad, kid: p.kid, team: p.team, quiet: p.quiet,
    accepted: !!p.acceptedAt, today: now.date, status, quietDays,
    openedToday: opens[now.date] || null, moodToday: moods[now.date] || null,
    pattern: pat ? { ...pat, n: Math.min(openDates.length, 14) } : null, days, msgs,
  };
}

let vapidSet = false;
export async function pushTo(id, role, payload) {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv } = process.env;
  if (!pub || !priv) return false;
  if (!vapidSet) { webpush.setVapidDetails('https://byeolil-innohex.vercel.app', pub, priv); vapidSet = true; }
  const [raw] = await redis(['GET', K.sub(id, role)]);
  if (!raw) return false;
  try { await webpush.sendNotification(JSON.parse(raw), JSON.stringify(payload), { TTL: 6 * 3600 }); return true; }
  catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await redis(['DEL', K.sub(id, role)]); return false; }
}

export function send(res, status, body) { res.setHeader('Cache-Control', 'no-store'); res.status(status).json(body); }
export function fail(res, e) { send(res, e.status || 500, { error: e.status ? e.message : '잠시 후 다시 시도해 주세요' }); }
