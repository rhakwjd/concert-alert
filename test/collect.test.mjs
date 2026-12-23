import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import * as L from '../scripts/lib.mjs';
import { run } from '../scripts/collect.mjs';
const artists = JSON.parse(await readFile(new URL('../site/data/artists.json', import.meta.url)));
const by = (id) => artists.find((a) => a.id === id);

test('이름 구분', () => {
  assert(L.mentions('youra 단독 공연', by('youra')) && L.mentions('유라 콘서트', by('youra')));
  assert(!L.mentions('유라시아 콘서트', by('youra')) && !L.mentions('태연하게 콘서트', by('taeyeon')));
  assert(L.needsCheck('걸스데이 유라 콘서트', by('youra')) && !L.needsCheck('유라(youra) 콘서트', by('youra')));
  assert(L.needsCheck('배우 김성규', by('sungkyu')) && !L.needsCheck('인피니트 김성규', by('sungkyu')));
});
test('해외 소식 제외, 기간 분할', () => {
  assert(L.isOverseasOnly('도쿄 콘서트') && !L.isOverseasOnly('서울·도쿄 콘서트'));
  const w = L.windows('2026-12-23', 217);
  assert.equal(w[0][1], '2027-01-22'); assert.equal(w[1][0], '2027-01-23'); assert.equal(w.length, 7);
});
test('수집 → 알림 → 중복 방지, 전송 실패 시 재시도', async () => {
  const sent = []; let fail = true;
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/news') return s.end(JSON.stringify({ items: u.searchParams.get('query') === '유라 콘서트' ? [
      { title: '<b>유라</b> 콘서트 &quot;티켓&quot; 오픈', description: '서울', originallink: 'https://n.test/1', pubDate: 'Wed, 23 Dec 2026 10:00:00 +0900' },
      { title: '유라 콘서트', description: '도쿄', originallink: 'https://n.test/2', pubDate: 'Wed, 23 Dec 2026 10:00:00 +0900' }] : [] }));
    if (u.pathname === '/pblprfr/PF1') return s.end('<dbs><db><prfcast>김성규</prfcast><relates><relate><relatenm>예매</relatenm><relateurl>https://t.test/?a=1&amp;b=2</relateurl></relate></relates></db></dbs>');
    s.end(u.searchParams.get('shprfnm') === '인피니트' && u.searchParams.get('stdate') === '20261223' ? '<dbs><db><mt20id>PF1</mt20id><prfnm>인피니트 콘서트</prfnm><prfpdfrom>2027.01.02</prfpdfrom><prfpdto>2027.01.03</prfpdto><fcltynm>홀</fcltynm></db></dbs>' : '<dbs></dbs>');
  });
  await new Promise((r) => srv.listen(0, r));
  const b = `http://127.0.0.1:${srv.address().port}`, dir = pathToFileURL(await mkdtemp(`${tmpdir()}/ca-`) + '/');
  await writeFile(new URL('artists.json', dir), JSON.stringify(artists));
  await writeFile(new URL('feed.json', dir), '{"concerts":[],"news":[]}');
  const env = { DELAY: 0, KOPIS_KEY: 'k', KOPIS_BASE: b, NAVER_BASE: `${b}/news`, NAVER_CLIENT_ID: 'i', NAVER_CLIENT_SECRET: 's', PUSH_DEVICES: Buffer.from('{}').toString('base64url') };
  const push = async (_, m) => { if (fail) throw Object.assign(new Error(), { statusCode: 410 }); sent.push(m); };
  const now = new Date('2026-12-23T10:43:00Z');
  try {
    let f = await run(env, now, dir, push);
    assert.equal(f.sources.push.status, 'error'); assert.equal(f.concerts[0].notified, false);
    fail = false; f = await run(env, now, dir, push); await run(env, now, dir, push);
    assert.equal(sent.length, 2); assert.match(sent[0].body, /인피니트 콘서트/); assert.match(sent[1].body, /"티켓" 오픈 \(확인 필요\)/);
    assert.equal(f.news.length, 1); assert.equal(f.concerts[0].tickets[0].url, 'https://t.test/?a=1&b=2'); assert.equal(f.concerts[0].check, false);
  } finally { srv.closeAllConnections(); srv.close(); }
});
