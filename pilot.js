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

// 2초마다 바뀐 게 있는지만 확인하고, 바뀌면 onChange() (화면이 보일 때만). 새 배포가 보이면 새로 고침
export function watch(id, key, onChange, ms = 2000) {
  let ver = null, build = null, busy = false;
  const tick = async () => {
    if (document.hidden || busy) return;
    busy = true;
    try {
      const r = await api(`/api/state?id=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}&v=1`);
      // 새 버전이 배포됐으면 열려 있던 화면도 새 코드로 (글 쓰는 중이면 기다림)
      if (build && r.build && r.build !== build && document.activeElement?.tagName !== 'INPUT') return location.reload();
      build = build || r.build;
      if (ver !== null && r.ver !== ver) await onChange();
      ver = r.ver;
    } catch {} finally { busy = false; }
  };
  tick();
  document.addEventListener('visibilitychange', tick);
  return setInterval(tick, ms);
}

// 알림이 이미 허용된 기기면, 화면을 열 때마다 이 링크(아버지/자녀)의 알림 주소를 서버에 다시 저장
const synced = new Set();
export async function syncPush(id, key) {
  if (!pushOn() || !id || !key || synced.has(id + key)) return;
  synced.add(id + key);
  try { await enablePush(id, key); } catch { synced.delete(id + key); }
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

// 아이폰 홈 화면 추가 안내 (웹페이지가 대신 눌러 줄 수 없어서 단계로 안내)
export const inApp = /KAKAOTALK|NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp/i.test(navigator.userAgent);
const isKakao = /KAKAOTALK/i.test(navigator.userAgent);
const SVGA = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const SHARE_SVG = `<svg ${SVGA}><path d="M12 14V3M8 7l4-4 4 4"/><path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1"/></svg>`;
const ADD_SVG = `<svg ${SVGA}><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`;
export function a2hsHTML(dad) {
  if (inApp) return `<p class="lead">${dad ? '카톡 같은 앱 안에서는 홈 화면에 못 넣습니더. Safari로 열어 주이소.' : '앱 안 브라우저에서는 홈 화면에 추가할 수 없어요. Safari로 열어 주세요.'}</p>
    <div class="stack">${isKakao ? `<a class="btn" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">Safari로 열기</a>` : ''}<button class="btn ghost" data-copy>주소 복사</button></div>
    <p class="muted" style="margin-top:8px">${dad ? '복사한 주소를 Safari 주소창에 붙여 넣으이소.' : '복사한 주소를 Safari 주소창에 붙여 넣으세요.'}</p>`;
  return `<ol class="steps">
    <li><span class="si">${SHARE_SVG}</span><span>${dad ? 'Safari 화면 아래 <b>공유 버튼</b>을 누르이소' : 'Safari 아래의 <b>공유 버튼</b>을 눌러요'}</span></li>
    <li><span class="si">${ADD_SVG}</span><span>${dad ? '밑으로 내려서 <b>홈 화면에 추가</b> → <b>추가</b>' : '목록을 내려 <b>홈 화면에 추가</b> → <b>추가</b>'}</span></li>
    <li><span class="si"><img src="/icon-192.png" alt=""></span><span>${dad ? '홈 화면에 생긴 <b>별일없제</b> 아이콘으로 여시면 됩니더' : '홈 화면의 <b>별일없제</b> 아이콘으로 열고 알림을 켜요'}</span></li>
  </ol>`;
}
export function bindA2hs(root) {
  root.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); toast('주소를 복사했어요'); } catch { toast('주소창을 길게 눌러 복사해 주세요'); }
  });
}
