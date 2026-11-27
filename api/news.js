// GET /api/news?q=롯데 자이언츠
// 관심사 키워드로 가장 최신 뉴스 몇 개를 돌려줍니다.
// 1순위: 네이버 검색 API(뉴스). Vercel 환경변수 NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 이 있을 때만 사용합니다.
// 2순위: Google 뉴스 RSS (키 없이 공개 제공).
// 네이버 웹페이지를 직접 긁는 방식은 이용약관 위반이고 차단되기 쉬워서 쓰지 않습니다.

const strip = (s = '') =>
  s.replace(/<[^>]+>/g, '')
   .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
   .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
   .trim();

async function fromNaver(q, id, secret) {
  const url = `https://openapi.naver.com/v1/search/news.json?query=${encodeURIComponent(q)}&display=8&sort=sim`;
  const r = await fetch(url, { headers: { 'X-Naver-Client-Id': id, 'X-Naver-Client-Secret': secret } });
  if (!r.ok) throw new Error(`naver ${r.status}`);
  const j = await r.json();
  return (j.items || []).map(it => ({
    title: strip(it.title),
    link: it.originallink || it.link,
    press: (() => { try { return new URL(it.originallink || it.link).hostname.replace(/^www\./, ''); } catch { return ''; } })(),
    date: it.pubDate ? new Date(it.pubDate).toISOString() : null,
  }));
}

async function fromGoogle(q) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=ko&gl=KR&ceid=KR:ko`;
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; byeolil-demo/1.0)' } });
  if (!r.ok) throw new Error(`google ${r.status}`);
  const xml = await r.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 8).map(m => {
    const get = (tag) => { const mm = m[1].match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return mm ? strip(mm[1].replace(/<!\[CDATA\[|\]\]>/g, '')) : ''; };
    const press = get('source');
    let title = get('title');
    if (press) {
      const esc = press.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`[\\s\\u00a0]*[-–—|][\\s\\u00a0]*${esc}[\\s\\u00a0]*$`);
      for (let k = 0; k < 3 && re.test(title); k++) title = title.replace(re, '').trim();
    }
    return { title, link: get('link'), press, date: get('pubDate') ? new Date(get('pubDate')).toISOString() : null };
  });
  return items;
}

export async function getNews(q) {
  const { NAVER_CLIENT_ID: id, NAVER_CLIENT_SECRET: secret } = process.env;
  let items = [], source = '';
  try {
    if (id && secret) { items = await fromNaver(q, id, secret); source = 'naver'; }
  } catch (e) { items = []; }
  if (!items.length) {
    try { items = await fromGoogle(q); source = 'google'; } catch (e) { items = []; }
  }
  return { source, items };
}

export default async function handler(req, res) {
  const q = String((req.query && req.query.q) || '').slice(0, 40).trim();
  if (!q) { res.status(400).json({ error: 'q가 필요해요' }); return; }
  const { source, items } = await getNews(q);
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1800');
  res.status(items.length ? 200 : 502).json({ q, source, items });
}
