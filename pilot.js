// 파일럿 공용: 서버 호출, 푸시 구독, 시간 표기
export async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || '연결이 잠깐 끊겼어요'), { status: r.status });
  return j;
}

// 주소의 p,k를 우선, 없으면 이 기기에 저장된 값
export function keys(store) {
  const u = new URLSearchParams(location.search);
  let p = u.get('p'), k = u.get('k');
  if (p && k) localStorage.setItem(store, JSON.stringify({ p, k }));
  else { try { ({ p, k } = JSON.parse(localStorage.getItem(store)) || {}); } catch {} }
  if (p && k && !u.get('p')) history.replaceState(null, '', `${location.pathname}?p=${p}&k=${k}`);
  return p && k ? { p, k } : null;
}

export const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
export const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushOn = () => pushSupported && Notification.permission === 'granted';

const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };

export async function registerSW() { if ('serviceWorker' in navigator) return navigator.serviceWorker.register('/sw.js'); }

export async function enablePush(id, key) {
  if (!pushSupported) throw new Error(isIOS && !standalone ? '아이폰은 홈 화면에 추가한 뒤에 알림을 켤 수 있어요' : '이 브라우저는 알림을 못 받아요');
  const reg = await registerSW();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('알림이 꺼져 있어요. 설정에서 켤 수 있어요');
  const { publicKey } = await api('/api/subscribe');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) });
  await api('/api/subscribe', { id, key, sub: sub.toJSON() });
  return true;
}

export function hm(min) { const h = Math.floor(min / 60), m = min % 60; return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m).padStart(2, '0')}`; }
export function clock(iso) { const d = new Date(new Date(iso).getTime() + 9 * 3600e3); return hm(d.getUTCHours() * 60 + d.getUTCMinutes()); }
export function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return '방금'; if (s < 3600) return `${Math.floor(s / 60)}분 전`; if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  return `${Math.floor(s / 86400)}일 전`;
}
export const dayWord = n => ['오늘', '하루', '이틀', '사흘', '나흘'][n] || `${n}일`;
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2600);
}

// 화면 바꾸기: 지원하면 View Transition으로 부드럽게. DOM이 바뀐 뒤 resolve되니 await 후에 이벤트를 붙인다
export function swap(el, html, dir = 'fwd') {
  const run = () => { el.innerHTML = html; window.scrollTo(0, 0); };
  if (document.startViewTransition && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.dataset.nav = dir;
    const vt = document.startViewTransition(run);
    vt.ready.catch(() => {}); vt.finished.catch(() => {});
    return vt.updateCallbackDone.catch(() => { if (el.innerHTML !== html) run(); });
  }
  run(); return Promise.resolve();
}

// 방문 기록: 기기 임의 번호와 유입 경로만 보낸다
export function fromTag() {
  const f = new URLSearchParams(location.search).get('from');
  if (f && /^[a-z0-9_-]{1,24}$/i.test(f)) localStorage.setItem('byeolil-from', f.toLowerCase());
  return localStorage.getItem('byeolil-from') || 'direct';
}
export function track(page, id) {
  let vid = localStorage.getItem('byeolil-vid');
  if (!vid) { vid = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('byeolil-vid', vid); }
  const body = JSON.stringify({ page, from: fromTag(), vid, id });
  try { navigator.sendBeacon ? navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' })) : fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }); } catch {}
}
