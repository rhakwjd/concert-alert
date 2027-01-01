const $ = (id) => document.getElementById(id);
const el = (t, cls, ...kids) => { const e = document.createElement(t); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null && k !== false)); return e; };
const link = (text, href) => { const a = el('a', '', text); if (/^https?:\/\//i.test(href)) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
const demo = new URLSearchParams(location.search).has('demo');
const load = async (f) => { const r = await fetch(`data/${f}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
const kst = (d) => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString();
const today = kst(Date.now()).slice(0, 10);
const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
const korean = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
// 가수마다 포스터 색 하나. 글자는 항상 검정이라 모두 밝은 색으로 둔다.
const COLORS = ['#ffd23f', '#c3b5ff', '#7fd6a0', '#ff5533', '#ffb0cf', '#b5d2f5', '#d3ec5a', '#e6dccb', '#8fe0e0', '#ff9f5a', '#e3a6f2', '#a9b8c9'];
const color = (id) => COLORS[Math.max(0, artists.findIndex((a) => a.id === id)) % COLORS.length];
let feed, artists, names, pick = 'all', month = today.slice(0, 7);

const mine = (xs) => xs.filter((x) => pick === 'all' || x.artist === pick);
const upcoming = () => feed.concerts.filter((c) => !c.to || c.to >= today);
const isNew = (x) => Date.now() - Date.parse(x.firstSeen) < 3 * 864e5;

function picker() {
  $('pick').replaceChildren(new Option(`가수 ${artists.length}명`, 'all'), ...artists.map((a) => new Option(a.name, a.id)));
  $('pick').value = pick;
}
/** 추가를 요청했지만 아직 목록에 반영되지 않은 가수 */
function waiting() {
  try { return JSON.parse(localStorage.getItem('pending-artists') ?? '[]').filter((p) => p.type === 'add' && Date.now() - p.at < 3600e3 && !artists.some((a) => a.name === p.name)).map((p) => `${p.name} (추가 중…)`); } catch { return []; }
}
function quiet() {
  const busy = new Set(upcoming().map((c) => c.artist));
  const xs = [...artists.filter((a) => !busy.has(a.id) && (pick === 'all' || a.id === pick)).map((a) => a.name), ...(pick === 'all' ? waiting() : [])];
  $('none').hidden = !xs.length;
  $('nonelist').textContent = xs.join(', ');
}
function poster(c, prev) {
  const n = !c.from ? null : Math.round((Date.parse(c.from) - Date.parse(today)) / 864e5);
  const until = !c.from ? '날짜가 나오면 자동으로 채워져요' : c.from === c.to ? '' : c.days ? `${korean(c.from)}과 ${korean(c.to)}` : `${korean(c.to)}까지`;
  const notes = [c.source === 'news' && '기사에서 찾은 일정', c.region === 'unknown' && '국내 공연인지 확인 필요', c.check && '본인 공연인지 확인 필요'].filter(Boolean);
  const day = c.from ? md(c.from) : '미정';
  const p = el('article', `po${prev && prev.artist === c.artist ? ' same' : ''}`,
    el('div', 'nm', el('span', '', names[c.artist], isNew(c) && el('span', 'new', '새 소식')), el('span', '', n === null ? '' : n > 0 ? `${n}일 뒤` : n === 0 ? '오늘' : '진행 중')),
    el('div', `big${!c.from ? ' ko' : day.length > 4 ? ' l' : ''}`, day),
    el('h3', '', c.title),
    el('div', 'ft', el('div', '', ...[[c.venue, until].filter(Boolean).join(', '), c.time, ...notes].filter(Boolean).map((t) => el('p', '', t))),
      el('div', 'links', ...c.tickets.map((t) => link(t.name, t.url)), link(c.source === 'news' ? '기사 보기' : '공연 정보', c.url))));
  p.style.background = color(c.artist);
  return p;
}
function concerts() {
  const xs = mine(upcoming());
  $('concerts').replaceChildren(...xs.map((c, i) => poster(c, xs[i - 1])));
}
function cal() {
  const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const move = (k, label) => { const b = el('button', '', label); b.type = 'button';
    b.onclick = () => { month = new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); cal(); $('cal').querySelectorAll('button')[k < 0 ? 0 : 1].focus(); }; return b; };
  const xs = mine(feed.concerts).filter((c) => c.from), g = el('div', 'g', ...'일월화수목금토'.split('').map((d) => el('span', 'wd', d)));
  for (let i = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); i > 0; i--) g.append(el('span'));
  for (let d = 1; d <= last; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    const who = [...new Set(xs.filter((c) => (c.days ? c.days.includes(iso) : c.from <= iso && iso <= c.to)).map((c) => color(c.artist)))];
    const cell = el('span', `${who.length ? 'on' : ''} ${iso === today ? 'today' : ''}`.trim(), String(d));
    // 같은 날 공연이 겹치면 칸을 색 수만큼 나눠 칠한다.
    if (who.length) cell.style.background = `linear-gradient(90deg, ${who.map((c, i) => `${c} ${(i / who.length) * 100}% ${((i + 1) / who.length) * 100}%`).join(', ')})`;
    g.append(cell);
  }
  const inMonth = xs.filter((c) => c.from.slice(0, 7) <= month && c.to.slice(0, 7) >= month);
  const list = el('div', '', ...(inMonth.length ? inMonth.map((c) => { const dot = el('span', 'dot'); dot.style.background = color(c.artist); return el('p', '', dot, `${md(c.from)} ${[names[c.artist], c.venue].filter(Boolean).join(', ')}`); }) : [el('p', 'sub', '이 달에는 공연이 없어요.')]));
  list.id = 'callist';
  $('cal').replaceChildren(el('div', 'nav', move(-1, '이전 달'), el('strong', '', `${y}년 ${m}월`), move(1, '다음 달')), g, list);
}
function render() { concerts(); quiet(); cal(); }
addEventListener('pending-artists', () => { if (feed) quiet(); });

try {
  [artists, feed] = await Promise.all([load('artists.json'), load(demo ? 'demo.json' : 'feed.json')]);
  names = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  // 이번 달에 공연이 없으면 가장 가까운 공연이 있는 달을 먼저 보여준다.
  const dated = upcoming().filter((c) => c.from);
  if (dated.length && !dated.some((c) => c.from.slice(0, 7) <= month)) month = dated[0].from.slice(0, 7);
  const label = { kopis: 'KOPIS', news: '뉴스 검색', push: '푸시 알림' };
  const bad = Object.entries(feed.sources).filter(([, s]) => s.status !== 'ok').map(([k, s]) => `${label[k] ?? k} ${s.status === 'off' ? '미설정' : '오류'}`);
  $('warn').hidden = !demo && !bad.length;
  $('warn').textContent = demo ? '예시 화면입니다. 아래 공연은 실제가 아닙니다.' : bad.join(', ');
  $('status').textContent = feed.updatedAt ? `마지막 확인 ${korean(kst(feed.updatedAt))} ${kst(feed.updatedAt).slice(11, 16)}` : '아직 한 번도 확인하지 않았어요';
  picker();
  $('pick').onchange = (e) => { pick = e.target.value; render(); };
  render();
} catch (e) { console.error(e); $('warn').hidden = false; $('warn').textContent = '데이터를 불러오지 못했어요. 잠시 후 다시 열어 주세요.'; }
