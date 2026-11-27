// 별일없제? 홈 화면 위젯 (iPhone · Scriptable)
// 1) 아래 LINK에 내 링크를 붙여 넣거나, 위젯 설정의 Parameter 칸에 링크를 넣으세요.
//    아버지 링크(/dad?p=…&k=…) → 응원팀 첫 소식 한 줄. 누르면 열람이 기록돼 자녀에게 '오늘 안부 도착'이 갑니다.
//    가족 링크(/kid?p=…&k=…)   → 오늘 안부 상태(도착 / 기다리는 중 / 늦으심 / 조용함).
// 2) 위젯은 30분마다 새로 고칩니다.

const LINK = ''; // 예: 'https://byeolil-innohex.vercel.app/dad?p=XXXX&k=YYYY'

const INK = new Color('#17181C'), BODY = new Color('#5F646D'), SUB = new Color('#8A8F98'), RED = new Color('#E0443F'), BG = new Color('#FFFFFF');

function parse(link) {
  const m = String(link || '').trim().match(/^(https?:\/\/[^/]+)\/(dad|kid)\?(.*)$/);
  if (!m) return null;
  const q = Object.fromEntries(m[3].split('&').map(kv => kv.split('=').map(decodeURIComponent)));
  return q.p && q.k ? { origin: m[1], mode: m[2], p: q.p, k: q.k, url: m[0] } : null;
}
const getJSON = async url => { const r = new Request(url); r.timeoutInterval = 10; return r.loadJSON(); };
function clock(iso) { const f = new DateFormatter(); f.locale = 'ko_KR'; f.dateFormat = 'a h:mm'; return f.string(new Date(iso)); }
function hm(min) { const h = Math.floor(min / 60), m = min % 60; return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(m).padStart(2, '0')}`; }
const short = t => String(t || '').split(' ')[0];

function base() {
  const w = new ListWidget();
  w.backgroundColor = BG;
  w.setPadding(14, 16, 14, 16);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}
function header(w, left, right) {
  const row = w.addStack(); row.centerAlignContent();
  const dot = row.addText('⚾'); dot.font = Font.systemFont(12);
  row.addSpacer(5);
  const t = row.addText(left); t.font = Font.boldSystemFont(12); t.textColor = INK;
  row.addSpacer();
  if (right) { const r = row.addText(right); r.font = Font.mediumSystemFont(11); r.textColor = SUB; }
  w.addSpacer(8);
}
function message(w, title, body) {
  header(w, '별일없제?');
  const a = w.addText(title); a.font = Font.boldSystemFont(15); a.textColor = INK;
  if (body) { w.addSpacer(4); const b = w.addText(body); b.font = Font.systemFont(12); b.textColor = BODY; }
  w.addSpacer();
  return w;
}

async function dadWidget(c) {
  const w = base(); w.url = c.url; // 누르면 아버지 화면이 열리고 오늘 열람이 기록됨
  const st = await getJSON(`${c.origin}/api/state?id=${c.p}&key=${c.k}`);
  const news = await getJSON(`${c.origin}/api/news?q=${encodeURIComponent(st.team)}`);
  const n = (news.items || [])[0];
  const f = new DateFormatter(); f.dateFormat = 'M.d';
  header(w, `오늘의 ${short(st.team)}`, f.string(new Date()));
  const t = w.addText(n ? n.title : '오늘 소식 보이소');
  t.font = Font.boldSystemFont(config.widgetFamily === 'small' ? 13 : 15); t.textColor = INK; t.lineLimit = config.widgetFamily === 'small' ? 4 : 3; t.minimumScaleFactor = 0.85;
  w.addSpacer();
  const row = w.addStack(); row.centerAlignContent();
  const p = row.addText(n ? (n.press || '') : ''); p.font = Font.systemFont(11); p.textColor = SUB; p.lineLimit = 1;
  row.addSpacer();
  const pill = row.addStack(); pill.backgroundColor = st.openedToday ? INK : RED; pill.cornerRadius = 10; pill.setPadding(4, 9, 4, 9);
  const pt = pill.addText(st.openedToday ? '오늘 안부 갔심더 ✔' : '눌러 보이소'); pt.font = Font.boldSystemFont(11); pt.textColor = Color.white();
  return w;
}

async function kidWidget(c) {
  const w = base(); w.url = c.url;
  const st = await getJSON(`${c.origin}/api/state?id=${c.p}&key=${c.k}`);
  const d = st.dad, t = short(st.team);
  const S = {
    ok:    [`오늘 안부 도착 ✔`, `${d}가 ${st.openedToday ? clock(st.openedToday) : ''}에 ${t} 소식 보셨어요`, RED],
    wait:  ['아직 소식 전이에요', st.pattern ? `보통 ${hm(st.pattern.median)}쯤 보세요` : '평소 시간을 익히는 중이에요', INK],
    late:  ['평소보다 늦으시네요', st.pattern ? `보통 ${hm(st.pattern.median)}쯤인데 아직이에요` : '', RED],
    quiet: [`${['오늘', '하루', '이틀', '사흘'][st.quietDays] || st.quietDays + '일'}째 조용하세요`, `${d}께 전화 한번 드려 보세요`, RED],
    pending: [`${d} 연결 기다리는 중`, '링크를 받으시면 여기 떠요', INK],
  }[st.status] || ['별일없제?', '', INK];
  header(w, `${d} · ${t}`);
  const a = w.addText(S[0]); a.font = Font.boldSystemFont(config.widgetFamily === 'small' ? 16 : 19); a.textColor = S[2]; a.minimumScaleFactor = 0.8; a.lineLimit = 2;
  w.addSpacer(4);
  const b = w.addText(S[1]); b.font = Font.systemFont(12); b.textColor = BODY; b.lineLimit = 2;
  w.addSpacer();
  // 최근 7일 점
  const row = w.addStack(); row.centerAlignContent();
  for (const day of st.days || []) {
    const dot = row.addStack(); dot.size = new Size(10, 10); dot.cornerRadius = 5;
    dot.backgroundColor = day.opened ? RED : new Color('#ECEDEF');
    row.addSpacer(5);
  }
  row.addSpacer();
  const n = (st.days || []).filter(x => x.opened).length;
  const pct = row.addText(`이번 주 ${Math.round(n / 7 * 100)}%`); pct.font = Font.boldSystemFont(11); pct.textColor = INK;
  return w;
}

let widget;
const c = parse((args.widgetParameter || '').trim() || LINK);
try {
  if (!c) widget = message(base(), '링크를 넣어 주세요', '위젯을 길게 눌러 편집 → Parameter에 /dad 또는 /kid 링크를 붙여 넣으세요.');
  else widget = c.mode === 'dad' ? await dadWidget(c) : await kidWidget(c);
} catch (e) {
  widget = message(base(), '잠깐 연결이 안 돼요', '조금 뒤에 다시 새로 고칩니다.');
}
if (config.runsInWidget) Script.setWidget(widget);
else await widget.presentMedium();
Script.complete();
