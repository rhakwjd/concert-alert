import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, format } from '../scripts/artists.mjs';
const base = [{ id: 'x', name: '태연', search: ['태연'], exclude: [], confirm: [] }];
test('가수 추가·갱신·삭제', () => {
  const a = apply(base, { title: '[가수 추가] 아이유', body: '검색어: 아이유, IU, iu\r\n구분 단어: \r\n' });
  assert.deepEqual(a.artists[1].search, ['아이유', 'IU']); assert.deepEqual(a.artists[1].confirm, []);
  assert.deepEqual(JSON.parse(format(a.artists)), a.artists);
  assert.deepEqual(apply(base, { title: '[가수 추가] 태연', body: '검색어: 태연, TAEYEON' }).artists[0].search, ['태연', 'TAEYEON']);
  assert.equal(apply(base, { title: '[가수 삭제] 태연', body: '' }).artists.length, 0);
});
test('잘못된 요청', () => {
  assert(apply(base, { title: '[가수 추가] 비', body: '검색어: 비' }).error);
  assert(apply(base, { title: '[가수 삭제] 없음', body: '' }).error);
  assert.equal(apply(base, { title: '일반 이슈', body: '' }), null);
});
