// 웹앱에는 서버가 없어서, 내용이 채워진 GitHub 이슈 화면을 열고 등록은 저장소 주인이 직접 누른다.
const $ = (id) => document.getElementById(id);
const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
const repo = location.pathname.split('/')[1];
const clean = (s) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const say = (t) => { $('managemsg').textContent = t; };

function open(title, body) {
  if (!owner) return say('GitHub에 올린 웹앱 주소에서만 쓸 수 있어요.');
  const a = $('manageopen');
  a.href = `https://github.com/${owner}/${repo}/issues/new?${new URLSearchParams({ title, body })}`;
  a.hidden = false;
  window.open(a.href, '_blank', 'noopener');
  say('열린 GitHub 화면에서 초록색 등록(Create) 버튼을 누르면 몇 분 뒤 반영돼요.');
}
$('addform').onsubmit = (e) => {
  e.preventDefault();
  const name = $('aname').value.trim();
  const search = [...new Set([...(name.length > 1 ? [name] : []), ...clean($('aalias').value)])];
  const bad = search.find((x) => x.length < 2);
  if (!search.length || bad) return say('이름이 한 글자면 다른 공연까지 모두 걸려요. 다른 이름 칸에 두 글자 이상으로 적어 주세요. 예: RAIN');
  const confirm = clean($('aconfirm').value);
  open(`[가수 추가] ${name}`, `검색어: ${search.join(', ')}\n구분 단어: ${confirm.join(', ')}`);
};
$('delform').onsubmit = (e) => { e.preventDefault(); if ($('dname').value) open(`[가수 삭제] ${$('dname').value}`, '웹앱에서 삭제를 요청했어요.'); };

try {
  const artists = await (await fetch('data/artists.json', { cache: 'no-cache' })).json();
  $('dname').replaceChildren(...artists.map((a) => new Option(a.name, a.name)));
} catch (e) { console.error(e); }
