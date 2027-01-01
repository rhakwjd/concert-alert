// KOPIS와 뉴스 기사에서 국내 공연을 찾아 site/data/feed.json을 갱신하고 웹 푸시로 알린다.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import webpush from 'web-push';
import * as L from './lib.mjs';
import { findConcerts, eventKey, contradicted, isEventName, RULE } from './news.mjs';

const ROOT = new URL('../site/data/', import.meta.url);
const DAYS_AHEAD = 217; // 약 7개월
const GENRES = ['CCCD', 'CCCA']; // 대중음악, 서양음악(클래식)
const MAX_NEW_DETAILS = 1500; // 한 번에 새로 읽을 상세 정보 수. 남은 것은 다음 실행에서 이어서 읽는다.
const UNDATED_KEEP_DAYS = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; concert-alert)' }, signal: AbortSignal.timeout(20000) });
  // 주소에 인증키가 들어 있으므로 오류 메시지에 URL을 넣지 않는다.
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await fn(queue.shift()); }));
}
const inCast = (cast, a) => cast.split(/[,·/()]|\s{2,}/).some((x) => a.search.some((s) => x.replace(/\s*등$/, '').trim().toLowerCase() === s.toLowerCase()));

/** seen: { 공연ID: [끝나는 날, 출연진] }. 출연진은 상세 정보에만 있어서 한 번 읽은 것은 기억해 둔다. */
export async function kopis(artists, today, env, seen = {}) {
  const base = env.KOPIS_BASE ?? 'http://www.kopis.or.kr/openApi/restful';
  const call = async (path, params, retry = 1) => {
    let xml;
    try { xml = await get(`${base}/${path}?${new URLSearchParams({ service: env.KOPIS_KEY, ...params })}`); }
    catch (e) { if (!retry) throw e; await sleep(env.DELAY ?? 1500); return call(path, params, retry - 1); }
    const code = L.tag(xml, 'returncode');
    if (code && code !== '00') throw new Error(`KOPIS ${code} ${L.tag(xml, 'errmsg')}`);
    await sleep(env.DELAY ?? 100);
    return xml;
  };
  const rows = new Map();
  const listing = async (extra, [s, e]) => {
    for (let page = 1; ; page++) {
      const xs = L.blocks(await call('pblprfr', { stdate: s.replaceAll('-', ''), eddate: e.replaceAll('-', ''), cpage: page, rows: 100, ...extra }), 'db');
      for (const r of xs) rows.set(L.tag(r, 'mt20id'), r);
      if (xs.length < 100) break;
    }
  };
  const jobs = [];
  for (const w of L.windows(today, DAYS_AHEAD)) {
    for (const a of artists) for (const shprfnm of a.search) jobs.push([{ shprfnm }, w]);
    for (const shcate of GENRES) jobs.push([{ shcate }, w]);
  }
  await pool(jobs, 4, (j) => listing(...j));

  for (const id of Object.keys(seen)) if (seen[id][0] < today) delete seen[id];
  const unread = [...rows].filter(([id, r]) => id && !seen[id] && GENRES_NAME.test(L.tag(r, 'genrenm')));
  await pool(unread.slice(0, MAX_NEW_DETAILS), 4, async ([id, r]) => {
    try { seen[id] = [L.tag(r, 'prfpdto').replaceAll('.', '-'), L.tag(await call(`pblprfr/${id}`, {}), 'prfcast')]; }
    catch { /* 다음 실행에서 다시 읽는다 */ }
  });

  const out = [];
  for (const [kid, r] of rows) for (const a of artists) {
    const title = L.tag(r, 'prfnm'), titled = L.mentions(title, a), member = (a.skip ?? []).some((x) => L.hasTerm(title, x));
    // 그룹 공연이 멤버 개인 공연으로 한 번 더 나오지 않게 한다.
    const others = !titled && artists.some((x) => x !== a && L.mentions(title, x));
    if (member || others || !(titled || inCast(seen[kid]?.[1] ?? '', a))) continue;
    const d = await call(`pblprfr/${kid}`, {});
    const cast = L.tag(d, 'prfcast');
    out.push({
      id: `${a.id}:${kid}`, artist: a.id, source: 'kopis', title, venue: L.tag(r, 'fcltynm'), area: L.tag(r, 'area'), cast,
      from: L.tag(r, 'prfpdfrom').replaceAll('.', '-'), to: L.tag(r, 'prfpdto').replaceAll('.', '-'),
      time: L.tag(d, 'dtguidance'), price: L.tag(d, 'pcseguidance'),
      tickets: L.blocks(d, 'relate').map((x) => ({ name: L.tag(x, 'relatenm') || '예매처', url: L.safeUrl(L.tag(x, 'relateurl')) })).filter((x) => x.url),
      url: `https://www.kopis.or.kr/por/db/pblprfr/pblprfrView.do?mt20Id=${encodeURIComponent(kid)}`,
      check: L.needsCheck(`${title} ${cast}`, a),
    });
  }
  const listed = [...rows].map(([id, r]) => ({ title: L.tag(r, 'prfnm'), venue: L.tag(r, 'fcltynm'), from: L.tag(r, 'prfpdfrom').replaceAll('.', '-'), to: L.tag(r, 'prfpdto').replaceAll('.', '-'), cast: seen[id]?.[1] ?? '' }));
  return { concerts: out, listed, left: Math.max(0, unread.length - MAX_NEW_DETAILS) };
}
const GENRES_NAME = /대중음악|서양음악|클래식/;

/** KOPIS에 등록된 공연은 KOPIS 정보로 바꾸고, 기사로만 찾은 공연은 그대로 둔다. */
export function combine(old, fromKopis, fromNews, now) {
  const kopisOld = old.filter((c) => c.source !== 'news'), newsOld = old.filter((c) => c.source === 'news' && (c.key ? isEventName(c.title) : c.rule === RULE));
  const kopis = L.merge(kopisOld, fromKopis, now);
  const fresh = fromNews.map((n) => {
    const prev = newsOld.find((x) => x.id === n.id);
    if (prev && prev.region !== 'unknown' && n.region === 'unknown') n = { ...n, region: 'home' };
    // 이번에 날짜를 못 찾았어도 전에 찾은 날짜는 지우지 않는다.
    return prev?.from && !n.from ? { ...n, from: prev.from, to: prev.to, days: prev.days, venue: prev.venue || n.venue, url: prev.url, press: prev.press } : n;
  });
  const news = L.merge(newsOld, fresh, now).map((n) => {
    const prev = newsOld.find((x) => x.id === n.id);
    return prev && !prev.from && n.from ? { ...n, notified: false } : n; // 날짜가 새로 나오면 다시 알린다
  });
  const twin = (n, k) => n.artist === k.artist && ((n.key && eventKey(k.title.replace(/[:：]/g, ' ')).includes(n.key)) || (n.from && n.from <= k.to && k.from <= n.to));
  for (const k of kopis) if (!k.notified && news.some((n) => n.notified && n.from === k.from && twin(n, k))) k.notified = true;
  return [...kopis, ...news.filter((n) => !kopis.some((k) => twin(n, k)))];
}

const MAX_PUSH = 6;
/** 국내인지 확인되지 않은 공연은 목록에만 두고, 확인되면 그때 알린다. */
const sendable = (c) => !c.notified && c.region !== 'unknown';
export function messages(feed, artists) {
  const name = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  const out = feed.concerts.filter(sendable).map((c) => {
    const when = !c.from ? '날짜 미정' : c.from === c.to ? c.from : `${c.from} ${c.days ? '·' : '~'} ${c.to}`;
    return { title: `${name[c.artist]} 공연${c.check ? ' (확인 필요)' : ''}`, body: `${c.title}\n${[when, c.venue].filter(Boolean).join(' · ')}`, tag: c.id };
  });
  if (out.length <= MAX_PUSH) return out;
  return [...out.slice(0, MAX_PUSH - 1), { title: '공연 알리미', body: `새 소식이 ${out.length - MAX_PUSH + 1}개 더 있어요.`, tag: 'more' }];
}

/** PUSH_DEVICES: 웹앱의 "알림 켜기"에서 나온 코드. 기기가 여러 대면 한 줄에 하나씩. */
export const devices = (text) => text.split(/\s+/).filter(Boolean).map((line, i) => {
  try { return JSON.parse(Buffer.from(line, 'base64url').toString('utf8')); }
  catch { throw new Error(`${i + 1}번째 기기 코드가 잘못되었어요`); }
});
async function send(device, message) {
  await webpush.sendNotification(device.subscription, JSON.stringify(message), {
    TTL: 86400, timeout: 20000,
    vapidDetails: { subject: 'https://github.com', publicKey: device.publicKey, privateKey: device.privateKey },
  });
}

export async function run(env, now = new Date(), root = ROOT, push = send) {
  const read = async (f) => JSON.parse(await readFile(new URL(f, root), 'utf8'));
  const artists = await read('artists.json'), feed = await read('feed.json');
  const today = L.kstDate(now), stamp = now.toISOString(), ids = new Set(artists.map((a) => a.id));
  const sources = {};
  const step = async (key, ready, fn) => {
    if (!ready) return void (sources[key] = { status: 'off' });
    try { await fn(); sources[key] = { status: 'ok' }; }
    catch (e) { sources[key] = { status: 'error', message: e.message }; console.error(key, e.message); }
  };
  let fromKopis = [], fromNews = [], listed = [], seen = {};
  try { seen = await read('kopis-seen.json'); } catch { /* 첫 실행 */ }
  await step('kopis', env.KOPIS_KEY, async () => {
    const r = await kopis(artists, today, env, seen);
    fromKopis = r.concerts; listed = r.listed;
    if (r.left) console.log(`출연진을 확인할 공연이 ${r.left}건 남음`);
  });
  await step('news', true, async () => { fromNews = await findConcerts(artists, now, { get, env, sleep }); });
  const old = new Date(now.getTime() - UNDATED_KEEP_DAYS * 864e5).toISOString();
  feed.concerts = combine(feed.concerts, fromKopis, fromNews, stamp)
    .filter((c) => c.source !== 'news' || !contradicted(c, artists.find((a) => a.id === c.artist) ?? artists[0], listed))
    .filter((c) => ids.has(c.artist) && (c.to ? c.to >= today : c.firstSeen >= old))
    .sort((a, b) => (a.from ?? '9').localeCompare(b.from ?? '9'));
  delete feed.news;
  // 전송에 실패하면 notified를 그대로 두어 다음 실행 때 다시 보낸다.
  await step('push', env.PUSH_DEVICES?.trim(), async () => {
    const list = devices(env.PUSH_DEVICES), msgs = messages(feed, artists), failed = [];
    for (const [i, d] of list.entries()) {
      try { for (const m of msgs) await push(d, m); }
      catch (e) { failed.push(`${i + 1}번째 기기: ${[404, 410].includes(e.statusCode) ? '만료됨, 알림을 다시 켜 주세요' : `전송 실패 ${e.statusCode ?? ''}`}`); }
    }
    // 한 대라도 받았으면 보낸 것으로 처리해 중복 알림을 막는다.
    if (failed.length < list.length) for (const x of feed.concerts) if (sendable(x)) x.notified = true;
    if (failed.length) throw new Error(failed.join(', '));
  });
  Object.assign(feed, { updatedAt: stamp, sources });
  await writeFile(new URL('kopis-seen.json', root), JSON.stringify(seen).replaceAll('],', '],\n') + '\n');
  await writeFile(new URL('feed.json', root), JSON.stringify(feed, null, 1) + '\n');
  console.log(`공연 ${feed.concerts.length}건`, sources);
  return feed;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.env);
