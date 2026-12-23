import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import * as L from '../scripts/lib.mjs';
import { run } from '../scripts/collect.mjs';
const artists = JSON.parse(await readFile(new URL('./artists.fixture.json', import.meta.url)));
const by = (id) => artists.find((a) => a.id === id);

test('이름 구분', () => {
  assert(L.mentions('youra 단독 공연', by('youra')) && L.mentions('유라 콘서트', by('youra')));
  assert(!L.mentions('유라시아 콘서트', by('youra')) && !L.mentions('태연하게 콘서트', by('taeyeon')));
  assert(L.needsCheck('걸스데이 유라 콘서트', by('youra')) && !L.needsCheck('유라(youra) 콘서트', by('youra')));
});
test('성규 영문 표기', () => {
  const t = "2027 KIMSUNGKYU 15th ANNIVERSARY 'LV5 : LEGACY OF VOWS'";
  assert(L.mentions(t, by('sungkyu')) && !L.needsCheck(t, by('sungkyu')) && !L.mentions(t, by('infinite')));
});
test('기간 분할', () => {
  const w = L.windows('2026-12-23', 217);
  assert.equal(w[0][1], '2027-01-22'); assert.equal(w[1][0], '2027-01-23'); assert.equal(w.length, 7);
});
test('수집 → 알림 → 중복 방지, 전송 실패 시 재시도', async () => {
  const sent = []; let fail = true;
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/google') return s.end('<rss></rss>');
    if (u.pathname === '/article') return s.end('<html><body><nav>1월 1일 서울 공연</nav><p>가수 김성규가 내년 1월 29일부터 31일까지 서울 올림픽홀에서 콘서트를 개최한다.</p></body></html>');
    if (u.pathname === '/bing') return s.end(`<rss><channel>${u.searchParams.get('q').startsWith('김성규') ? `<item><title>김성규, 콘서트 'LV5' 개최</title><link>http://b.test/a?url=${encodeURIComponent(`http://${q.headers.host}/article`)}&amp;c=1</link><description>요약</description><pubDate>Mon, 21 Dec 2026 01:00:00 GMT</pubDate><News:Source>예시일보</News:Source></item>` : ''}</channel></rss>`);
    if (u.pathname === '/pblprfr/PF2') return s.end('<dbs><db><prfcast>조성진, 홍길동 등</prfcast></db></dbs>');
    if (u.pathname === '/pblprfr/PF1') return s.end('<dbs><db><prfcast>김성규</prfcast><relates><relate><relatenm>예매</relatenm><relateurl>https://t.test/?a=1&amp;b=2</relateurl></relate></relates></db></dbs>');
    if (u.searchParams.get('shcate') === 'CCCA' && u.searchParams.get('stdate') === '20261223') return s.end('<dbs><db><mt20id>PF2</mt20id><prfnm>오케스트라 정기연주회</prfnm><prfpdfrom>2027.01.10</prfpdfrom><prfpdto>2027.01.10</prfpdto><fcltynm>홀</fcltynm><genrenm>서양음악(클래식)</genrenm></db></dbs>');
    s.end(u.searchParams.get('shprfnm') === '인피니트' && u.searchParams.get('stdate') === '20261223' ? '<dbs><db><mt20id>PF1</mt20id><prfnm>인피니트 콘서트</prfnm><prfpdfrom>2027.01.02</prfpdfrom><prfpdto>2027.01.03</prfpdto><fcltynm>홀</fcltynm></db></dbs>' : '<dbs></dbs>');
  });
  await new Promise((r) => srv.listen(0, r));
  const b = `http://127.0.0.1:${srv.address().port}`, dir = pathToFileURL(await mkdtemp(`${tmpdir()}/ca-`) + '/');
  await writeFile(new URL('artists.json', dir), JSON.stringify(artists));
  await writeFile(new URL('feed.json', dir), '{"concerts":[],"news":[]}');
  const env = { DELAY: 0, KOPIS_KEY: 'k', KOPIS_BASE: b, GOOGLE_BASE: `${b}/google`, BING_BASE: `${b}/bing`, PUSH_DEVICES: Buffer.from('{}').toString('base64url') };
  const push = async (_, m) => { if (fail) throw Object.assign(new Error(), { statusCode: 410 }); sent.push(m); };
  const now = new Date('2026-12-23T10:43:00Z');
  try {
    let f = await run(env, now, dir, push);
    assert.equal(f.sources.push.status, 'error'); assert.equal(f.concerts[0].notified, false);
    fail = false; f = await run(env, now, dir, push); await run(env, now, dir, push);
    assert.deepEqual(sent.map((m) => m.tag), ['infinite:PF1', 'seongjincho:PF2', 'sungkyu:news:lv5']);
    assert.match(sent[2].body, /2027-01-29 ~ 2027-01-31 · 올림픽홀/);
    assert.equal(f.concerts[0].tickets[0].url, 'https://t.test/?a=1&b=2'); assert.equal(f.concerts[0].check, false);
  } finally { srv.closeAllConnections(); srv.close(); }
});
