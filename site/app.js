const $ = (id) => document.getElementById(id);
const el = (t, cls, ...kids) => { const e = document.createElement(t); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
const link = (text, href) => { const a = el('a', '', text); if (/^https?:\/\//i.test(href)) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
const demo = new URLSearchParams(location.search).has('demo');
const load = async (f) => { const r = await fetch(`data/${f}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
const kst = (d) => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString();
const today = kst(Date.now()).slice(0, 10);
const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
// 가수마다 스티커 색 하나. 글자는 항상 진한 남색이라 모두 밝은 색으로 둔다.
const COLORS = ['#ffd38a', '#c9b8ff', '#9fdcff', '#ffb3c9', '#ffe873', '#a9e5b8', '#ffbd9e', '#a8e6de', '#e6b8ee', '#c8dd7e'];
const color = (id) => COLORS[Math.max(0, artists.findIndex((a) => a.id === id)) % COLORS.length];
let feed, artists, names, pick = 'all', month = today.slice(0, 7);

const mine = (xs) => xs.filter((x) => pick === 'all' || x.artist === pick);
const isNew = (x) => Date.now() - Date.parse(x.firstSeen) < 3 * 864e5;
const tags = (x) => [x.source === 'news' ? el('span', 'tag w', '기사 기준') : null, isNew(x) ? el('span', 'tag', '새 소식') : null, x.region === 'unknown' ? el('span', 'tag w', '국내 확인 필요') : null, x.check ? el('span', 'tag w', '확인 필요') : null];

function chips() {
  $('chips').replaceChildren(...[{ id: 'all', name: '전체' }, ...artists].map((a) => {
    const b = el('button', '', a.name); b.type = 'button'; b.setAttribute('aria-pressed', String(a.id === pick));
    b.onclick = () => { pick = a.id; render(); [...$('chips').children].find((x) => x.textContent === a.name).focus(); };
    return b;
  }), ...waiting().map((n) => { const b = el('button', '', `${n} 추가 중…`); b.type = 'button'; b.disabled = true; return b; }));
}
/** 추가를 요청했지만 아직 목록에 반영되지 않은 가수 */
function waiting() {
  try { return JSON.parse(localStorage.getItem('pending-artists') ?? '[]').filter((p) => p.type === 'add' && Date.now() - p.at < 3600e3 && !artists.some((a) => a.name === p.name)).map((p) => p.name); } catch { return []; }
}
addEventListener('pending-artists', () => { if (artists) chips(); });
function concerts() {
  const xs = mine(feed.concerts).filter((c) => !c.to || c.to >= today);
  $('concerts').replaceChildren(...(xs.length ? xs.map((c) => {
    const n = !c.from ? null : Math.round((Date.parse(c.from) - Date.parse(today)) / 864e5);
    const day = el('div', 'dt', el('b', '', c.from ? md(c.from) : '미정'), el('span', '', n === null ? '' : n > 0 ? `D-${n}` : n === 0 ? '오늘' : '진행 중'));
    day.style.background = color(c.artist);
    return el('article', 'ev', day,
      el('div', '', el('p', 'sub', names[c.artist], ...tags(c).filter(Boolean)), el('h3', '', c.title),
        el('p', '', c.venue), el('p', 'sub', !c.from ? '날짜가 나오면 자동으로 채워져요' : c.from === c.to ? c.from : `${c.from} ${c.days ? '·' : '~'} ${c.to}`), c.time ? el('p', 'sub', c.time) : null,
        el('div', 'links', ...c.tickets.map((t) => link(`${t.name} 예매`, t.url)), link(c.source === 'news' ? `출처 기사${c.press ? ` (${c.press})` : ''}` : 'KOPIS 상세', c.url))));
  }) : [el('p', 'empty', '아직 찾은 국내 공연이 없어요. 새로 올라오면 여기에 표시됩니다.')]));
}
function cal() {
  const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const move = (k, label) => { const b = el('button', '', k < 0 ? '‹' : '›'); b.type = 'button'; b.setAttribute('aria-label', label);
    b.onclick = () => { month = new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); cal(); $('cal').querySelector(`[aria-label="${label}"]`).focus(); }; return b; };
  const xs = mine(feed.concerts).filter((c) => c.from), g = el('div', 'g', ...'일월화수목금토'.split('').map((d) => el('span', 'sub', d)));
  for (let i = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); i > 0; i--) g.append(el('span'));
  for (let d = 1; d <= last; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    const who = [...new Set(xs.filter((c) => (c.days ? c.days.includes(iso) : c.from <= iso && iso <= c.to)).map((c) => color(c.artist)))];
    const mark = el('i', `${who.length ? 'on' : ''} ${iso === today ? 'today' : ''}`.trim(), String(d));
    // 같은 날 공연이 겹치면 스티커 한 장을 색 수만큼 나눠 칠한다.
    if (who.length) mark.style.background = `linear-gradient(120deg, ${who.map((c, i) => `${c} ${(i / who.length) * 100}% ${((i + 1) / who.length) * 100}%`).join(', ')})`;
    g.append(el('span', '', mark));
  }
  const inMonth = xs.filter((c) => c.from.slice(0, 7) <= month && c.to.slice(0, 7) >= month);
  const list = el('div', '', ...(inMonth.length ? inMonth.map((c) => { const dot = el('span', 'dot'); dot.style.background = color(c.artist); return el('p', '', dot, `${md(c.from)} ${[names[c.artist], c.venue].filter(Boolean).join(' · ')}`); }) : [el('p', 'sub', '이 달에는 공연이 없어요.')]));
  list.id = 'callist';
  $('cal').replaceChildren(el('div', 'nav', move(-1, '이전 달'), el('strong', '', `${y}년 ${m}월`), move(1, '다음 달')), g, list);
}
function render() { chips(); concerts(); cal(); }

try {
  [artists, feed] = await Promise.all([load('artists.json'), load(demo ? 'demo.json' : 'feed.json')]);
  names = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  // 이번 달에 공연이 없으면 가장 가까운 공연이 있는 달을 먼저 보여준다.
  const dated = feed.concerts.filter((c) => c.from && c.to >= today);
  if (dated.length && !dated.some((c) => c.from.slice(0, 7) <= month)) month = dated[0].from.slice(0, 7);
  $('demo').hidden = !demo;
  const label = { kopis: 'KOPIS', news: '뉴스 검색', push: '푸시 알림' };
  const bad = Object.entries(feed.sources).filter(([, s]) => s.status !== 'ok').map(([k, s]) => `${label[k]} ${s.status === 'off' ? '미설정' : '오류'}`);
  $('status').textContent = (feed.updatedAt ? `마지막 확인 ${kst(feed.updatedAt).slice(0, 16).replace('T', ' ')}` : '아직 한 번도 확인하지 않았어요') + (bad.length ? ` · ${bad.join(', ')}` : '');
  render();
} catch (e) { console.error(e); $('status').textContent = '데이터를 불러오지 못했어요. 잠시 후 새로고침해 주세요.'; }
