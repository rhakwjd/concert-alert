// KOPIS + 네이버 뉴스에서 공연 소식을 모아 site/data/feed.json을 갱신하고 웹 푸시로 알린다.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import webpush from 'web-push';
import * as L from './lib.mjs';

const ROOT = new URL('../site/data/', import.meta.url);
const DAYS_AHEAD = 217; // 약 7개월
const NEWS_KEEP_DAYS = 60;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, headers) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  // 주소에 인증키가 들어 있으므로 오류 메시지에 URL을 넣지 않는다.
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

export async function kopis(artists, today, env) {
  const base = env.KOPIS_BASE ?? 'http://www.kopis.or.kr/openApi/restful';
  const call = async (path, params) => {
    const xml = await get(`${base}/${path}?${new URLSearchParams({ service: env.KOPIS_KEY, ...params })}`);
    const code = L.tag(xml, 'returncode');
    if (code && code !== '00') throw new Error(`KOPIS ${code} ${L.tag(xml, 'errmsg')}`);
    await sleep(env.DELAY ?? 120);
    return xml;
  };
  const found = new Map();
  for (const a of artists) for (const name of a.search) for (const [s, e] of L.windows(today, DAYS_AHEAD)) {
    for (let page = 1; ; page++) {
      const rows = L.blocks(await call('pblprfr', { stdate: s.replaceAll('-', ''), eddate: e.replaceAll('-', ''), cpage: page, rows: 100, shprfnm: name }), 'db');
      for (const r of rows) {
        const title = L.tag(r, 'prfnm');
        if (L.mentions(title, a)) found.set(`${a.id}:${L.tag(r, 'mt20id')}`, { a, r, title });
      }
      if (rows.length < 100) break;
    }
  }
  const out = [];
  for (const [id, { a, r, title }] of found) {
    const kid = L.tag(r, 'mt20id');
    const d = await call(`pblprfr/${kid}`, {});
    const cast = L.tag(d, 'prfcast');
    out.push({
      id, artist: a.id, title, venue: L.tag(r, 'fcltynm'), area: L.tag(r, 'area'), cast,
      from: L.tag(r, 'prfpdfrom').replaceAll('.', '-'), to: L.tag(r, 'prfpdto').replaceAll('.', '-'),
      time: L.tag(d, 'dtguidance'), price: L.tag(d, 'pcseguidance'),
      tickets: L.blocks(d, 'relate').map((x) => ({ name: L.tag(x, 'relatenm') || '예매처', url: L.safeUrl(L.tag(x, 'relateurl')) })).filter((x) => x.url),
      url: `https://www.kopis.or.kr/por/db/pblprfr/pblprfrView.do?mt20Id=${encodeURIComponent(kid)}`,
      check: L.needsCheck(`${title} ${cast}`, a),
    });
  }
  return out;
}

export async function naver(artists, now, env) {
  const base = env.NAVER_BASE ?? 'https://openapi.naver.com/v1/search/news.json';
  const headers = { 'X-Naver-Client-Id': env.NAVER_CLIENT_ID, 'X-Naver-Client-Secret': env.NAVER_CLIENT_SECRET };
  const cutoff = now.getTime() - 14 * 864e5;
  const out = new Map();
  for (const a of artists) for (const name of a.search) for (const word of ['콘서트', '공연', '티켓']) {
    const j = JSON.parse(await get(`${base}?${new URLSearchParams({ query: `${name} ${word}`, display: 50, sort: 'date' })}`, headers));
    for (const it of j.items ?? []) {
      const title = L.decode(it.title), text = `${title} ${L.decode(it.description)}`;
      const at = new Date(it.pubDate);
      if (!(at.getTime() >= cutoff) || !L.mentions(title, a) || !L.isConcertNews(title) || L.isOverseasOnly(text)) continue;
      const url = L.safeUrl(it.originallink) || L.safeUrl(it.link);
      if (!url) continue;
      out.set(`${a.id}:${url}`, {
        id: `${a.id}:${url}`, artist: a.id, title, url, publishedAt: at.toISOString(),
        ticket: /티켓|예매/.test(title), check: L.needsCheck(text, a),
      });
    }
    await sleep(env.DELAY ?? 120);
  }
  return [...out.values()];
}

const MAX_PUSH = 6;
export function messages(feed, artists) {
  const name = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  const flag = (x) => (x.check ? ' (확인 필요)' : '');
  const out = [];
  for (const c of feed.concerts.filter((x) => !x.notified))
    out.push({ title: `${name[c.artist]} 공연${flag(c)}`, body: `${c.title}\n${c.from}${c.to !== c.from ? ` ~ ${c.to}` : ''} · ${c.venue}`, tag: c.id });
  // 같은 소식의 기사가 쏟아지므로 가수당 알림 하나로 묶는다.
  for (const a of artists) {
    const n = feed.news.filter((x) => !x.notified && x.artist === a.id).sort((x, y) => y.publishedAt.localeCompare(x.publishedAt));
    if (n.length) out.push({ title: `${a.name} 기사 ${n.length}건`, body: n[0].title + flag(n[0]), tag: `news:${a.id}` });
  }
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
  await step('kopis', env.KOPIS_KEY, async () => { feed.concerts = L.merge(feed.concerts, await kopis(artists, today, env), stamp); });
  await step('naver', env.NAVER_CLIENT_ID && env.NAVER_CLIENT_SECRET, async () => { feed.news = L.merge(feed.news, await naver(artists, now, env), stamp); });
  feed.concerts = feed.concerts.filter((c) => ids.has(c.artist) && c.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const oldest = new Date(now.getTime() - NEWS_KEEP_DAYS * 864e5).toISOString();
  feed.news = feed.news.filter((n) => ids.has(n.artist) && n.publishedAt >= oldest).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  // 전송에 실패하면 notified를 그대로 두어 다음 실행 때 다시 보낸다.
  await step('push', env.PUSH_DEVICES?.trim(), async () => {
    const list = devices(env.PUSH_DEVICES), msgs = messages(feed, artists), failed = [];
    for (const [i, d] of list.entries()) {
      try { for (const m of msgs) await push(d, m); }
      catch (e) { failed.push(`${i + 1}번째 기기: ${[404, 410].includes(e.statusCode) ? '만료됨, 알림을 다시 켜 주세요' : `전송 실패 ${e.statusCode ?? ''}`}`); }
    }
    // 한 대라도 받았으면 보낸 것으로 처리해 중복 알림을 막는다.
    if (failed.length < list.length) for (const x of [...feed.concerts, ...feed.news]) x.notified = true;
    if (failed.length) throw new Error(failed.join(', '));
  });
  Object.assign(feed, { updatedAt: stamp, sources });
  await writeFile(new URL('feed.json', root), JSON.stringify(feed, null, 1) + '\n');
  console.log(`공연 ${feed.concerts.length}건, 기사 ${feed.news.length}건`, sources);
  return feed;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run(process.env);
