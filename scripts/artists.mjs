// 저장소 주인이 연 "[가수 추가]", "[가수 삭제]" 이슈를 읽어 artists.json을 고친다.
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

const FILE = new URL('../site/data/artists.json', import.meta.url);
const same = (a, b) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();
const uniq = (xs) => xs.filter((x, i) => xs.findIndex((y) => same(x, y)) === i);
const field = (body, key) => body.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))?.[1] ?? '';
const list = (s) => uniq(s.split(',').map((x) => x.replace(/["<>\\\p{Cc}]/gu, '').trim()).filter(Boolean));

export function apply(artists, { title, body }) {
  const m = title.match(/^\[가수 (추가|삭제)\]\s*(.+)$/);
  if (!m) return null;
  const name = list(m[2].replaceAll(',', ' '))[0] ?? '';
  const old = artists.find((a) => same(a.name, name));
  if (m[1] === '삭제') return old ? { artists: artists.filter((a) => a !== old), message: `${old.name}을(를) 삭제했어요.` } : { error: `목록에 "${name}"이(가) 없어요.` };

  const search = list(field(body ?? '', '검색어')), confirm = list(field(body ?? '', '구분 단어'));
  if (!name || name.length > 40) return { error: '가수 이름을 확인해 주세요.' };
  if (!search.length) return { error: '검색어가 없어요.' };
  // 한 글자 검색어는 상관없는 공연까지 모두 걸린다.
  const bad = [...search, ...confirm].find((x) => x.length < 2 || x.length > 40);
  if (bad) return { error: `"${bad}"은(는) 쓸 수 없어요. 검색어는 2~40자로 적어 주세요.` };
  if (old) {
    const next = { ...old, search: uniq([...old.search, ...search]).slice(0, 8), confirm: uniq([...old.confirm, ...confirm]) };
    return { artists: artists.map((a) => (a === old ? next : a)), message: `${old.name}의 검색어를 갱신했어요: ${next.search.join(', ')}` };
  }
  if (artists.length >= 30) return { error: '가수는 30명까지 등록할 수 있어요.' };
  const id = 'a' + createHash('sha1').update(name.normalize('NFKC').toLowerCase()).digest('hex').slice(0, 10);
  return { artists: [...artists, { id, name, search: search.slice(0, 8), exclude: [], confirm }], message: `${name}을(를) 추가했어요. 검색어: ${search.slice(0, 8).join(', ')}` };
}

export const format = (artists) => `[\n${artists.map((a) => '  ' + JSON.stringify(a)).join(',\n')}\n]\n`;

// 입력: gh issue list 결과(JSON). 출력: 처리한 이슈별 "번호<TAB>답글"
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let artists = JSON.parse(await readFile(FILE, 'utf8'));
  const issues = JSON.parse(await readFile(process.argv[2], 'utf8')).sort((a, b) => a.number - b.number);
  await writeFile(process.argv[3], '');
  for (const issue of issues) {
    const r = apply(artists, issue);
    if (!r) continue;
    if (r.artists) artists = r.artists;
    await appendFile(process.argv[3], `${issue.number}\t${r.message ?? `처리하지 못했어요. ${r.error}`}\n`);
  }
  await writeFile(FILE, format(artists));
}
