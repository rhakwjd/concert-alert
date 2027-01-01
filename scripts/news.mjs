// 기사에서 "앞으로 열릴 국내 공연"을 찾아 이름·날짜·장소를 뽑는다. 기사 자체는 저장하지 않고 출처 링크 하나만 남긴다.
import * as L from './lib.mjs';

const CONCERT = /콘서트|공연|내한|팬 ?미팅|팬 ?콘|리사이틀|독주회|투어|concert/i;
const UPCOMING = /개최|연다|열린|열고|열어|오픈|확정|예매|선예매|포스터|티저|내한|만난|만남|예고|돌아온|뜬다|찾는다|선언|도시|추가 좌석|추가 회차|기념|펼친다|무대 오른다|나선다|협연/;
const PAST = /성료|마무리|마침표|마친|마치고|마쳤|성황|후기|현장|종료|막 내|끝낸|돌아본|피날레|포착|눈물|비하인드/;
const OTHER = /연극|뮤지컬|개그|코미디|영화|드라마|라인업|시상식|음악중심|뮤직뱅크|앰버서더|게스트|시티데이|야구|축구/;
const STRONG = /내한|단독 ?(?:콘서트|공연)|팬 ?미팅|팬 ?콘|리사이틀|독주회|협연|추가 좌석|예매/;
const HOME = '서울|부산|대구|인천|광주|대전|울산|수원|고양|성남|용인|통영|제주|전주|창원|천안|청주|강릉|춘천|국내|한국|Seoul|Busan|KSPO|올림픽|고척|잠실|예술의전당|롯데콘서트홀|킨텍스|인스파이어|장충|블루스퀘어';
const AWAY = '일본|도쿄|오사카|나고야|후쿠오카|요코하마|사이타마|고베|대만|타이베이|가오슝|홍콩|마카오|방콕|태국|싱가포르|자카르타|마닐라|쿠알라룸푸르|호찌민|하노이|상하이|베이징|미국|북미|남미|유럽|뉴욕|로스앤젤레스|시카고|런던|파리|베를린|빈에서|잘츠부르크|루체른|카네기홀|해외|월드 ?투어|美|日|中 ?(?:투어|공연|콘서트)|英|獨|중동|아부다비|두바이|사우디|리야드|카타르|인도네시아|뭄바이|필리핀|베트남|캄보디아|말레이시아|호주|시드니|멜버른|캐나다|토론토|밴쿠버|멕시코|브라질|상파울루|칠레|아르헨티나|페루|독일|프랑스|영국|이탈리아|밀라노|스페인|마드리드|바르셀로나|네덜란드|암스테르담|스위스|오스트리아|튀르키예|이스탄불|애틀랜타|댈러스|휴스턴|라스베이거스|하와이|부도칸|무도관|교세라 ?돔|Abu ?Dhabi|Dubai|London|Paris|Japan|Tokyo|Osaka|Taipei|Kaohsiung|Macau|Hong ?Kong|Bangkok|Singapore|Jakarta|Manila|Kuala|America|USA|Europe';
const home = new RegExp(HOME, 'i'), away = new RegExp(AWAY, 'i');
// 국내 공연이라는 근거. "[서울=뉴시스]", "서울경제" 같은 기사 머리말과 매체 이름은 근거가 아니다.
const LOCAL = /(?:서울|부산|대구|인천|광주|대전|울산|수원|고양|성남|용인|통영|전주|창원|천안|청주|강릉|춘천|제주)(?!\s*=|경제|신문|문화투데이|뉴스|일보|방송)|KSPO|케이스포|올림픽 ?(?:홀|공원|체조)|고척|잠실|예술의전당|롯데콘서트홀|킨텍스|인스파이어|장충|블루스퀘어|벡스코|엑스코|노들섬|세종문화회관/;
/** 'home' 국내 확인, 'away' 해외, 'unknown' 근거 없음 */
export const region = (text) => (LOCAL.test(text) ? 'home' : away.test(text) ? 'away' : 'unknown');
const VENUES = /KSPO ?DOME|올림픽홀|올림픽공원 ?(?:핸드볼경기장|SK핸드볼경기장|우리금융아트홀|뮤즈라이브|티켓링크 ?라이브 ?아레나)|핸드볼경기장|티켓링크 ?라이브 ?아레나|고척 ?스카이돔|잠실 ?실내체육관|잠실 ?종합운동장|장충체육관|화정체육관|인스파이어 ?아레나|킨텍스|벡스코|블루스퀘어[^\s,.에]{0,8}|(?:YES|예스) ?24 ?라이브 ?홀|명화 ?라이브 ?홀|무신사 ?개러지|노들섬|예술의전당(?: ?(?:콘서트홀|IBK챔버홀|IBK기업은행챔버홀))?|롯데콘서트홀|세종문화회관|통영국제음악당|부천아트센터|아트센터 ?인천|금호아트홀|경희대(?:학교)? ?평화의 ?전당|연세대(?:학교)? ?대강당|올림픽공원/i;

const SOLO = /리사이틀|독주회|단독 ?공연/;

/** 기사 제목이 이 가수의 국내 공연 예고인지 */
export function isUpcoming(title, artist) {
  if (!L.mentions(title, artist) || (artist.skip ?? []).some((x) => L.hasTerm(title, x))) return false;
  const classical = artist.confirm.includes('협연');
  if (!(CONCERT.test(title) || (classical && /협연/.test(title))) || !UPCOMING.test(title) || PAST.test(title) || OTHER.test(title)) return false;
  return !(away.test(title) && !home.test(title));
}

const Q = `[‘'“"「『<\\[]([^‘’'“”"「」『』<>\\[\\]]{2,60})[’'”"」』>\\]]`;
const NAMED = [
  new RegExp(`(?:콘서트|공연|투어|팬미팅|팬콘|리사이틀|concert)\\s*(?:인)?\\s*${Q}`, 'i'),
  new RegExp(`${Q}\\s*(?:\\([^)]{0,60}\\))?\\s*(?:서울 ?|국내 ?|앙코르 ?|앵콜 ?)?(?:콘서트|공연|투어|팬미팅|티켓|추가 좌석|개최|티저|포스터|선언|서울)`, 'i'),
];
/** '김성규, 팬에도 낯가렸다' 같은 말 인용이나 방송 내용은 공연 이름이 아니다. */
export const isEventName = (n) => Boolean(n) && !/,|[?!…]|[가-힣](?:다|요|죠|까|네)[."'”’]?$/.test(n);
/** 따옴표로 묶인 공연 이름. 노래 제목과 섞이지 않게 공연을 뜻하는 말 바로 옆에 있을 때만 쓴다. */
export function eventName(text) {
  for (const re of NAMED) { const m = text.match(re); if (m && isEventName(m[1].trim())) return m[1].trim(); }
  return '';
}
export const eventKey = (name) => name.split(/[:：]/)[0].normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
};
const DAY = '(?:\\s*\\([^)]{1,6}\\))?';
const DATE = new RegExp(`(?:(20\\d\\d)\\s*[년.]\\s*|(내년)\\s*)?(\\d{1,2})\\s*[월.]\\s*(\\d{1,2})(일)?${DAY}(?:\\s*(?:일|요일)?\\s*(부터|~|∼|～|–|-|과|와|,|·|및|양일)\\s*(?:(\\d{1,2})\\s*[월.]\\s*)?(\\d{1,2})일)?`, 'g');

/** 공연 날짜로 볼 수 있는 것만 고른다. 예매일·발매일·해외 일정은 뺀다. */
export function findDates(text, publishedAt) {
  const pub = L.kstDate(new Date(publishedAt)), out = [];
  const all = [...text.matchAll(DATE)].filter((m) => m[5] || m[8] || m[1]);
  all.forEach((m, i) => {
    const [, year, next, mo, d, , , mo2, d2] = m;
    let y = year ? +year : +pub.slice(0, 4) + (next ? 1 : 0);
    let from = iso(y, +mo, +d);
    if (!year && !next && from && from < pub) from = iso(++y, +mo, +d);
    if (!from || from <= pub || from > L.addDays(pub, 330)) return;
    let to = from;
    if (d2) {
      const m2 = mo2 ? +mo2 : +mo;
      to = iso(m2 < +mo ? y + 1 : y, m2, +d2);
      if (!to || to < from || to > L.addDays(from, 45)) to = from;
    }
    const after = text.slice(m.index + m[0].length, Math.min(all[i + 1]?.index ?? Infinity, m.index + m[0].length + 90));
    const before = text.slice(Math.max(0, m.index - 30, i ? all[i - 1].index + all[i - 1][0].length : 0), m.index);
    const show = after.search(/개최|공연|열리|열린|연다|진행|콘서트|무대|만난|펼쳐|홀|체육관|아레나|스카이돔|KSPO|전당|투어/i);
    const other = after.search(/예매|티켓 ?오픈|선예매|발매|공개|발표|방송|데뷔|컴백|출시/);
    if (show < 0 || (other >= 0 && other < show) || /예매|오픈|발매|공개|발표|데뷔/.test(before)) return;
    const h = after.search(home), a = after.search(away);
    if (a >= 0 && (h < 0 || a < h)) return;
    if (h < 0 && away.test(before) && !home.test(before)) return;
    out.push({ from, to, days: to > from && /과|와|,|·|및|양일/.test(m[6] ?? '') ? [from, to] : null, venue: after.match(VENUES)?.[0] ?? '', score: (h >= 0 ? 2 : 0) + (to > from ? 1 : 0) + 1 });
  });
  return out;
}

const strip = (html) => L.decode(html.replace(/<(script|style|noscript|header|footer|nav|aside)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

/** 기사 본문에서 이 가수(또는 공연 이름)가 나오는 부근만 남긴다. 옆 기사 목록의 날짜를 집지 않기 위해서다. */
export function relevant(text, artist, key) {
  const parts = text.split(/(?<=[.!?]["'”’]?)\s+|(?<=다\.)/), keep = new Set(), classical = artist.confirm.includes('협연');
  parts.forEach((p, i) => {
    // "2019년 조성진과 협연한 뒤 8년 만의 내한"처럼 지난 공연을 말하는 문장은 근거가 아니다.
    if (!key && PAST_TALK.test(p)) return;
    if (!(L.mentions(p, artist) || (key && eventKey(p.replace(/[:：]/g, ' ')).includes(key)))) return;
    keep.add(i);
    // 협연은 다른 출연자의 공연 기사에 이름만 나오는 일이 많아, 이름과 날짜가 같은 문장에 있어야 한다.
    if (!classical || key) keep.add(i + 1);
  });
  return [...keep].sort((a, b) => a - b).map((i) => parts[i] ?? '').join(' ');
}
const PAST_TALK = /(?:협연|공연|연주|내한)(?:한|했던) ?(?:뒤|후|바|적|이후|이래)?|이후 ?\d+년 ?만|20(?:0\d|1\d|2[0-5])년/;

/** 같은 날 같은 장소의 KOPIS 공연이 있는데 출연진에 이 가수가 없으면 잘못 찾은 것으로 본다. */
export function contradicted(n, artist, listed) {
  if (!n.from) return false;
  const v = (s) => eventKey(s.replace(/\(.*?\)|\[.*?\]/g, ''));
  const same = listed.filter((k) => k.cast && k.from <= n.to && n.from <= k.to && n.venue && (v(k.venue).includes(v(n.venue).slice(0, 5))));
  return !n.key && same.length > 0 && !same.some((k) => L.mentions(`${k.title} ${k.cast}`, artist));
}

const words = (t) => new Set(t.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((w) => w.length > 1));
/** 이름 없는 공연의 기사끼리 같은 공연 이야기인지: 겹치는 단어가 셋 이상 */
const similar = (a, b) => { const y = words(b); return [...words(a)].filter((w) => y.has(w)).length >= 3; };
const bingUrl = (link) => { try { return L.safeUrl(new URL(link).searchParams.get('url')); } catch { return ''; } };

export const RULE = 3; // 찾는 규칙이 바뀌면 올린다. 이름 없이 옛 규칙으로 찾은 공연은 버린다.
export async function findConcerts(artists, now, { get, env, sleep }) {
  const google = env.GOOGLE_BASE ?? 'https://news.google.com/rss/search', bing = env.BING_BASE ?? 'https://www.bing.com/news/search';
  const wait = () => sleep(env.DELAY ?? 1000), cutoff = now.getTime() - 45 * 864e5, today = L.kstDate(now);
  let ok = 0, lastError;
  const rss = async (url) => {
    try {
      const xml = await get(url); await wait();
      if (!xml.includes('<rss')) throw new Error('뉴스 응답 형식이 달라요');
      ok++; return L.blocks(xml, 'item');
    } catch (e) { lastError = e; return []; }
  };
  const viaBing = async (q) => (await rss(`${bing}?${new URLSearchParams({ q, format: 'rss', mkt: 'ko-KR', setlang: 'ko' })}`)).map((it) => ({
    title: L.tag(it, 'title'), text: L.tag(it, 'description'), url: bingUrl(L.tag(it, 'link')), at: new Date(L.tag(it, 'pubDate')), press: L.tag(it, 'News:Source'), direct: true,
  }));
  const viaGoogle = async (q) => (await rss(`${google}?${new URLSearchParams({ q, hl: 'ko', gl: 'KR', ceid: 'KR:ko' })}`)).map((it) => {
    const press = L.decode(it.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? ''), title = L.tag(it, 'title');
    return { title: press && title.endsWith(` - ${press}`) ? title.slice(0, -press.length - 3) : title, text: '', url: L.safeUrl(L.tag(it, 'link')), at: new Date(L.tag(it, 'pubDate')), press };
  });

  const out = [];
  for (const a of artists) {
    const classical = a.confirm.includes('협연');
    const usable = (xs) => xs.filter((x) => x.url && x.at.getTime() >= cutoff && isUpcoming(x.title, a));
    const arts = [];
    for (const name of a.search) {
      arts.push(...usable(await viaGoogle(`"${name}" (콘서트 OR 공연 OR 내한 OR 팬미팅 OR 리사이틀 OR 협연) when:45d`)));
      arts.push(...usable(await viaBing(`${name} 콘서트`)));
    }
    if (!arts.length) continue;
    const groups = new Map();
    const place = (x) => {
      const name = eventName(x.title) || eventName(x.text), key = eventKey(name);
      if (!groups.has(key)) groups.set(key, { name, items: [] });
      const g = groups.get(key);
      if (!g.items.some((y) => y.title === x.title && y.press === x.press && y.direct === x.direct)) g.items.push(x);
    };
    arts.forEach(place);
    // 이름이 안 나온 기사는 이름이 있는 공연이 하나뿐일 때 그 공연 이야기로 본다. 여럿이면 어느 것인지 알 수 없어 뺀다.
    const loose = groups.get('');
    if (loose && groups.size > 1) {
      groups.delete('');
      if (groups.size === 1) [...groups.values()][0].items.push(...loose.items);
    }
    // 'LV'와 'LV5'처럼 한쪽이 다른 쪽의 앞부분이면 같은 공연으로 합친다.
    for (const k of [...groups.keys()].sort((p, q) => p.length - q.length)) {
      const longer = k && [...groups.keys()].find((x) => x !== k && x.startsWith(k));
      if (longer) { groups.get(longer).items.push(...groups.get(k).items); groups.delete(k); }
    }
    for (const [key, g] of groups) {
      if (key) {
        const short = g.name.split(/[:：]/)[0];
        for (const q of [`${a.search[0]} ${short} 서울 개최`, `${a.search[0]} ${short}`, `${a.search[0]} 콘서트 개최 올림픽`, `${a.search[0]} 단독 콘서트 개최`])
          for (const x of usable(await viaBing(q))) if (groups.size === 1 || eventKey(`${x.title} ${x.text}`).includes(key)) g.items.push(x);
      }
      if (!key) {
        const title = g.items[0].title, clean = (t) => t.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
        for (const q of new Set([clean(title), `${a.search[0]} ${clean(title.split(/[…,]/).at(-1))}`, `${a.search[0]} 내한 공연 서울`]))
          for (const x of usable(await viaBing(q))) if (x.title === title || similar(x.title, title)) g.items.push(x);
      }
      const votes = new Map(), context = [];
      const vote = (x, text) => {
        for (const d of findDates(text, x.at)) {
          if (d.to < today) continue;
          const k = `${d.from}/${d.to}`, v = votes.get(k) ?? { ...d, total: 0, item: x };
          v.total += d.score; v.venue ||= d.venue; votes.set(k, v);
        }
      };
      for (const x of g.items) context.push(x.title, relevant(x.text, a, key));
      for (const x of g.items) vote(x, `${isUpcoming(x.title, a) && !classical ? `${x.title}. ` : ''}${relevant(x.text, a, key)}`);
      const pages = g.items.filter((x) => x.direct && !/(^|\.)msn\.com$/.test(new URL(x.url).hostname));
      for (const x of [...new Map(pages.map((x) => [x.url, x])).values()].slice(0, 5)) {
        try { const body = relevant(strip(await get(x.url)), a, key); context.push(body); vote(x, body); } catch { /* 읽지 못한 기사는 건너뛴다 */ }
        await wait();
      }
      const best = [...votes.values()].sort((p, q) => q.total - p.total)[0];
      const latest = [...g.items].sort((p, q) => q.at - p.at)[0], src = best?.item ?? latest;
      const venue = best?.venue || g.items.map((x) => `${x.title} ${x.text}`.match(VENUES)?.[0]).find(Boolean) || '';
      // 이름도 날짜도 모르면 공연이 확실한 표현이 있을 때만 올린다.
      if (!key && !best && (classical ? !SOLO.test(latest.title) : !STRONG.test(latest.title))) continue;
      const where = best?.venue ? 'home' : region(context.join(' '));
      if (where === 'away') continue;
      const all = g.items.map((x) => `${x.title} ${x.text}`).join(' ');
      out.push({
        id: `${a.id}:news:${key || 'unnamed'}`, artist: a.id, source: 'news', rule: RULE, region: where, key, title: g.name || latest.title, venue,
        from: best?.from ?? null, to: best?.to ?? null, days: best?.days ?? null, tickets: [], url: src.url, press: src.press, check: L.needsCheck(all, a),
      });
    }
  }
  if (!ok) throw lastError ?? new Error('뉴스를 읽지 못했어요');
  return out;
}
