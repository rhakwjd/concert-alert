const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase();

export function decode(s = '') {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<\/?b>/g, '')
    .replace(/&(?:#(\d+)|(amp|lt|gt|quot|apos));/g, (_, n, k) => (n ? String.fromCodePoint(+n) : named[k])).trim();
}
export const tag = (xml, name) => decode(xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? '');
export const blocks = (xml, name) => [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'g'))].map((m) => m[1]);

/** 영문은 단어 단위로, 한글은 포함 여부로 비교. 제외어는 먼저 지운다. */
export function mentions(text, artist) {
  let t = norm(text);
  for (const x of artist.exclude) t = t.replaceAll(norm(x), ' ');
  return artist.search.some((s) => hasTerm(t, s));
}
export function hasTerm(text, term) {
  const t = norm(text), q = norm(term);
  if (!/^[\x00-\x7f]+$/.test(q)) return t.includes(q);
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${esc}($|[^a-z0-9])`).test(t);
}
/** 동명이인이 있는 가수인데 단서(confirm)가 없으면 true */
export const needsCheck = (text, artist) =>
  artist.confirm.length > 0 && !artist.confirm.some((c) => hasTerm(text, c));

export const kstDate = (d = new Date()) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
/** KOPIS 조회 기간 제한에 맞춰 31일 이하 구간으로 나눈다. */
export function windows(from, days, size = 31) {
  const out = [];
  for (let i = 0; i < days; i += size) out.push([addDays(from, i), addDays(from, Math.min(i + size, days) - 1)]);
  return out;
}
export const safeUrl = (u) => (/^https?:\/\//i.test(u ?? '') ? u : '');

/** 이미 아는 항목은 firstSeen/notified를 지키며 최신 내용으로 갱신 */
export function merge(old, fresh, now) {
  const map = new Map(old.map((x) => [x.id, x]));
  for (const x of fresh) {
    const prev = map.get(x.id);
    map.set(x.id, { ...prev, ...x, firstSeen: prev?.firstSeen ?? now, notified: prev?.notified ?? false });
  }
  return [...map.values()];
}
