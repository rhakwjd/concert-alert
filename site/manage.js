// 추가·삭제는 저장소 이슈로 전달된다. 토큰을 연결해 두면 앱이 바로 보내고, 없으면 내용이 채워진 GitHub 화면을 연다.
const $ = (id) => document.getElementById(id);
const owner = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
const repo = location.pathname.split('/')[1];
const TOKEN = 'gh-token', PENDING = 'pending-artists';
const clean = (s) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const say = (t) => { $('managemsg').textContent = t; };
const same = (a, b) => a.normalize('NFKC').toLowerCase() === b.normalize('NFKC').toLowerCase();
const token = () => localStorage.getItem(TOKEN);
const HOUR = 3600e3;
let artists = [], timer;
let pending = [];
try { pending = JSON.parse(localStorage.getItem(PENDING) ?? '[]').filter((p) => Date.now() - p.at < HOUR); } catch { /* 깨진 기록은 버린다 */ }
addEventListener('error', (e) => say(`오류가 났어요: ${e.message}`));
addEventListener('unhandledrejection', (e) => say(`오류가 났어요: ${e.reason?.message ?? e.reason}`));
const savePending = () => { localStorage.setItem(PENDING, JSON.stringify(pending)); dispatchEvent(new Event('pending-artists')); };

function draw() {
  const rows = [...artists.map((a) => a.name), ...pending.filter((p) => p.type === 'add' && !artists.some((a) => same(a.name, p.name))).map((p) => p.name)];
  $('alist').replaceChildren(...rows.map((name) => {
    const li = document.createElement('li'), label = document.createElement('span'), p = pending.find((x) => same(x.name, name));
    label.textContent = p ? `${name} (${p.type === 'add' ? '추가' : '삭제'} 중…)` : name;
    li.append(label);
    if (!p) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = '×'; b.setAttribute('aria-label', `${name} 삭제`);
      b.onclick = async () => {
        if (!confirm(`${name}을(를) 목록에서 삭제할까요?`)) return;
        b.disabled = true;
        await send('del', name, `[가수 삭제] ${name}`, '웹앱에서 삭제를 요청했어요.');
        b.disabled = false;
      };
      li.append(b);
    }
    return li;
  }));
  const on = Boolean(token());
  $('keystate').textContent = on ? '연결되어 있어요. 추가와 삭제가 앱 안에서 바로 처리돼요.' : '연결하면 GitHub 화면 없이 앱 안에서 바로 추가하고 삭제할 수 있어요.';
  $('keyoff').hidden = !on;
}
const api = (path, key, init = {}) => fetch(`https://api.github.com${path}`, {
  ...init, signal: AbortSignal.timeout?.(20000), headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${key}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
});

/** 성공하면 true */
async function send(type, name, title, body) {
  if (!owner) { say('GitHub에 올린 웹앱 주소에서만 쓸 수 있어요.'); return false; }
  if (!token()) {
    const a = $('manageopen');
    a.href = `https://github.com/${owner}/${repo}/issues/new?${new URLSearchParams({ title, body })}`;
    a.hidden = false; window.open(a.href, '_blank', 'noopener');
    say('열린 GitHub 화면에서 초록색 Create 버튼을 누르면 몇 분 뒤 반영돼요.');
    return true;
  }
  say('보내는 중…');
  let r;
  try { r = await api(`/repos/${owner}/${repo}/issues`, token(), { method: 'POST', body: JSON.stringify({ title, body }) }); }
  catch { say('인터넷 연결을 확인하고 다시 시도해 주세요.'); return false; }
  if (r.status !== 201) {
    say(r.status === 401 ? '토큰이 만료됐거나 잘못됐어요. 아래 "바로 등록 연결"에서 새 토큰을 넣어 주세요.'
      : [403, 404].includes(r.status) ? '토큰에 권한이 없어요. 이 저장소의 Issues를 Read and write로 허용했는지 확인해 주세요.' : `등록하지 못했어요 (${r.status}). 잠시 후 다시 시도해 주세요.`);
    return false;
  }
  pending = [...pending.filter((p) => !same(p.name, name)), { type, name, at: Date.now() }];
  savePending(); draw(); watch();
  say(`${name} ${type === 'add' ? '추가' : '삭제'}를 요청했어요. 몇 분 뒤 자동으로 반영돼요.`);
  return true;
}
async function refresh() {
  const r = await fetch('data/artists.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('artists.json');
  artists = await r.json();
  const before = pending.length;
  pending = pending.filter((p) => Date.now() - p.at < HOUR && artists.some((a) => same(a.name, p.name)) !== (p.type === 'add'));
  savePending(); draw();
  return before !== pending.length;
}
/** 요청이 반영될 때까지 30초마다 확인하고, 반영되면 화면을 새로 그린다. */
function watch() {
  clearTimeout(timer);
  if (!pending.length) return;
  timer = setTimeout(async () => {
    try { if ((await refresh()) && !pending.length && !$('aname').value) return location.reload(); } catch { /* 다음에 다시 */ }
    watch();
  }, 30000);
}

$('addform').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('aname').value.trim().replaceAll(',', ' ');
  if (!name) return say('가수 이름을 적어 주세요.');
  const search = [...new Set([...(name.length > 1 ? [name] : []), ...clean($('aalias').value)])];
  if (!search.length || search.some((x) => x.length < 2)) return say('이름이 한 글자면 다른 공연까지 모두 걸려요. 다른 이름 칸에 두 글자 이상으로 적어 주세요. 예: RAIN');
  const button = e.submitter ?? $('addform').querySelector('button');
  button.disabled = true; button.textContent = '보내는 중…';
  // 이미 있는 가수에 검색어만 더하는 요청은 목록에 변화가 없으므로 대기 표시를 하지 않는다.
  const exists = artists.some((a) => same(a.name, name));
  const ok = await send('add', name, `[가수 추가] ${name}`, `검색어: ${search.join(', ')}\n구분 단어: ${clean($('aconfirm').value).join(', ')}`);
  if (ok && exists) { pending = pending.filter((p) => !same(p.name, name)); savePending(); draw(); }
  if (ok && token()) $('addform').reset();
  button.disabled = false; button.textContent = '추가하기';
};
$('keyform').onsubmit = async (e) => {
  e.preventDefault();
  const key = $('key').value.trim(), state = (t) => { $('keystate').textContent = t; };
  // 모든 저장소를 고칠 수 있는 예전 방식 토큰(ghp_)은 받지 않는다.
  if (!/^github_pat_\w+$/.test(key)) return state('github_pat_로 시작하는 토큰을 넣어 주세요.');
  try {
    const r = await api('/user', key);
    if (!r.ok) return state('쓸 수 없는 토큰이에요. 복사가 덜 됐는지 확인해 주세요.');
    if (!same((await r.json()).login, owner)) return state(`${owner} 계정에서 만든 토큰이어야 해요.`);
  } catch { return state('인터넷 연결을 확인하고 다시 시도해 주세요.'); }
  localStorage.setItem(TOKEN, key); $('key').value = ''; $('keybox').open = false; $('manageopen').hidden = true; draw(); say('연결했어요. 이제 바로 추가하고 삭제할 수 있어요.');
};
$('keyoff').onclick = () => { localStorage.removeItem(TOKEN); draw(); say('연결을 끊었어요.'); };
say(token() ? '연결됨: 누르면 바로 등록돼요.' : '연결 안 됨: 누르면 GitHub 화면이 열려요.');
refresh().then(watch).catch((e) => { console.error(e); say('가수 목록을 불러오지 못했어요.'); });
