import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as N from '../scripts/news.mjs';
import { combine, messages } from '../scripts/collect.mjs';
const artists = JSON.parse(await readFile(new URL('./artists.fixture.json', import.meta.url)));
const by = (id) => artists.find((a) => a.id === id);
const pub = '2026-12-21T00:00:00Z';

test('기사 거르기', () => {
  const yes = [['sungkyu', "김성규, 솔로 15주년 콘서트 'LV5' 추가 포스터 공개"], ['sungkyu', '인피니트 김성규, 서울부터 마카오까지… 솔로 데뷔 15주년 아시아 투어 개최']];
  const no = [['taeyeon', '태연, 중동 첫 단독 공연 나선다…4월 아부다비서 ‘F.L.Y.’'], ['82major', '82메이저, 美 투어 성공적 마무리.."다음 컴백 준비"'], ['taeyeon', '[공지] TAEYEON CONCERT - F.L.Y. in Taipei 선예매 안내'], ['infinite', '레벨 인피니트 니케, 오케스트라 콘서트 2027년 3월 개최'], ['infinite', '인피니트 김성규, 올림픽홀서 콘서트 개최'], ['taeyeon', '태연, 콘서트 때 쌀밥 먹는 이유']];
  for (const [a, t] of yes) assert(N.isUpcoming(t, by(a)), t);
  for (const [a, t] of no) assert(!N.isUpcoming(t, by(a)), t);
});
test('기사에서 날짜 뽑기', () => {
  const one = (t) => N.findDates(t, pub).map((d) => [d.from, d.to, d.venue, !!d.days]);
  assert.deepEqual(one('내년 1월 29일부터 31일까지 3일간 서울 올림픽공원 올림픽홀에서 개최한다').map((x) => x.slice(0, 2)), [['2027-01-29', '2027-01-31']]);
  assert.deepEqual(one('내년 2월 24일과 27일 서울 서초구 예술의전당 콘서트홀에서 공연을 개최한다'), [['2027-02-24', '2027-02-27', '예술의전당 콘서트홀', true]]);
  assert.deepEqual(one('1월 5일 오후 8시 티켓 예매가 열린다'), []);
  assert.deepEqual(one('2월 7일 쿠알라룸푸르에서 공연을 연다'), []);
});
test('KOPIS 등록 시 교체, 날짜가 나오면 다시 알림', () => {
  const n = { id: 's:news:lv5', key: 'lv5', artist: 's', source: 'news', title: 'LV5', from: null, to: null };
  let c = combine([], [], [n], 't1'); assert.equal(c.length, 1); c[0].notified = true;
  c = combine(c, [], [{ ...n, from: '2027-01-29', to: '2027-01-31' }], 't2'); assert.equal(c[0].notified, false); c[0].notified = true;
  c = combine(c, [], [n], 't3'); assert.equal(c[0].from, '2027-01-29');
  c = combine(c, [{ id: 's:PF', artist: 's', source: 'kopis', title: "KIMSUNGKYU 'LV5 : LEGACY'", from: '2027-01-29', to: '2027-01-31' }], [n], 't4');
  assert.deepEqual(c.map((x) => [x.id, x.notified]), [['s:PF', true]]);
});
test('남의 공연에 이름만 나온 기사는 뺀다', () => {
  const cho = by('seongjincho');
  const text = '이반 피셔와 부다페스트 페스티벌 오케스트라는 내년 2월 24일과 27일 서울 예술의전당 콘서트홀에서 내한 공연을 개최한다. 2019년 피아니스트 조성진과 협연한 뒤 8년 만의 내한이다. 공연은 내년 2월 24일 서울에서 열린다.';
  assert.deepEqual(N.findDates(N.relevant(text, cho, ''), pub), []);
  assert.equal(N.findDates(N.relevant('조성진이 내년 5월 10일 서울 예술의전당에서 리사이틀을 연다.', cho, ''), pub)[0].from, '2027-05-10');
  const n = { artist: 'seongjincho', key: '', from: '2027-02-24', to: '2027-02-27', venue: '예술의전당 콘서트홀' };
  const k = { title: '부다페스트 페스티벌 오케스트라', venue: '예술의전당 [서울]', from: '2027-02-24', to: '2027-02-24' };
  assert(N.contradicted(n, cho, [{ ...k, cast: '선우예권' }]) && !N.contradicted(n, cho, [{ ...k, cast: '조성진' }]));
  assert.deepEqual(combine([{ id: 'x', source: 'news', key: '', ...n }], [], [], 't'), []);
});
test('국내 여부', () => {
  assert.equal(N.region('[서울=뉴스핌] 김성규가 콘서트를 연다'), 'unknown'); assert.equal(N.region('서울 올림픽홀에서 연다'), 'home'); assert.equal(N.region('아부다비에서 연다'), 'away');
  const n = { id: 's:news:x', key: 'x', artist: 's', source: 'news', title: 'X', from: null, to: null, venue: '', region: 'unknown' };
  let c = combine([], [], [n], 't'); assert.equal(messages({ concerts: c }, [{ id: 's', name: 'S' }]).length, 0);
  c = combine(c, [], [{ ...n, region: 'home' }], 't'); assert.equal(messages({ concerts: c }, [{ id: 's', name: 'S' }]).length, 1);
  c = combine(c, [], [n], 't'); assert.equal(c[0].region, 'home');
});
test('말 인용은 공연 이름이 아니다', () => {
  assert.equal(N.eventName("콘서트 '김성규, 팬에도 낯가렸다'"), ''); assert.equal(N.eventName("콘서트 'LV5' 개최"), 'LV5');
  const old = { id: 'a', artist: 's', source: 'news', key: 'k', from: null, to: null };
  assert.deepEqual(combine([{ ...old, title: '김성규, 팬에도 낯가렸다' }, { ...old, id: 'b', title: 'LV5' }], [], [], 't').map((c) => c.id), ['b']);
});
