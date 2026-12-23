const $ = (id) => document.getElementById(id);
const el = (t, cls, ...kids) => { const e = document.createElement(t); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; };
const link = (text, href) => { const a = el('a', '', text); if (/^https?:\/\//i.test(href)) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; } return a; };
const demo = new URLSearchParams(location.search).has('demo');
const load = async (f) => { const r = await fetch(`data/${f}`, { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); };
const kst = (d) => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString();
const today = kst(Date.now()).slice(0, 10);
const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
let feed, artists, names, pick = 'all', month = today.slice(0, 7);

const mine = (xs) => xs.filter((x) => pick === 'all' || x.artist === pick);
const isNew = (x) => Date.now() - Date.parse(x.firstSeen) < 3 * 864e5;
const tags = (x) => [isNew(x) ? el('span', 'tag', '새 소식') : null, x.check ? el('span', 'tag w', '확인 필요') : null];

function chips() {
  $('chips').replaceChildren(...[{ id: 'all', name: '전체' }, ...artists].map((a) => {
    const b = el('button', '', a.name); b.type = 'button'; b.setAttribute('aria-pressed', String(a.id === pick));
    b.onclick = () => { pick = a.id; render(); [...$('chips').children].find((x) => x.textContent === a.name).focus(); };
    return b;
  }));
}
function concerts() {
  const xs = mine(feed.concerts).filter((c) => c.to >= today);
  $('concerts').replaceChildren(...(xs.length ? xs.map((c) => {
    const n = Math.round((Date.parse(c.from) - Date.parse(today)) / 864e5);
    return el('article', 'c',
      el('div', 'd', el('b', '', md(c.from)), el('span', '', n > 0 ? `D-${n}` : n === 0 ? '오늘' : '진행 중')),
      el('div', '', el('p', 'sub', names[c.artist], ...tags(c).filter(Boolean)), el('h3', '', c.title),
        el('p', '', c.venue), el('p', 'sub', c.from === c.to ? c.from : `${c.from} ~ ${c.to}`), c.time ? el('p', 'sub', c.time) : null,
        el('div', 'links', ...c.tickets.map((t) => link(`${t.name} 예매`, t.url)), link('KOPIS 상세', c.url))));
  }) : [el('p', 'empty', '등록된 국내 공연이 아직 없어요. 새로 올라오면 여기에 표시됩니다.')]));
}
function news() {
  const xs = mine(feed.news).slice(0, 20);
  $('news').replaceChildren(...(xs.length ? xs.map((n) => el('div', 'n', link(n.title, n.url),
    el('p', 'sub', [names[n.artist], n.press, md(kst(n.publishedAt))].filter(Boolean).join(' · '), n.ticket ? el('span', 'tag', '티켓') : '', ...tags(n).filter(Boolean))))
    : [el('p', 'empty', '최근 공연 기사가 없어요.')]));
}
function cal() {
  const [y, m] = month.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const move = (k, label) => { const b = el('button', '', k < 0 ? '‹' : '›'); b.type = 'button'; b.setAttribute('aria-label', label);
    b.onclick = () => { month = new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); cal(); $('cal').querySelector(`[aria-label="${label}"]`).focus(); }; return b; };
  const xs = mine(feed.concerts), g = el('div', 'g', ...'일월화수목금토'.split('').map((d) => el('span', 'sub', d)));
  for (let i = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); i > 0; i--) g.append(el('span'));
  for (let d = 1; d <= last; d++) {
    const iso = `${month}-${String(d).padStart(2, '0')}`;
    g.append(el('span', `${xs.some((c) => c.from <= iso && iso <= c.to) ? 'on' : ''} ${iso === today ? 'today' : ''}`.trim(), String(d)));
  }
  const inMonth = xs.filter((c) => c.from.slice(0, 7) <= month && c.to.slice(0, 7) >= month);
  const list = el('div', '', ...(inMonth.length ? inMonth.map((c) => el('p', '', `${md(c.from)} ${names[c.artist]} · ${c.venue}`)) : [el('p', 'sub', '이 달에는 공연이 없어요.')]));
  list.id = 'callist';
  $('cal').replaceChildren(el('div', 'nav', move(-1, '이전 달'), el('strong', '', `${y}년 ${m}월`), move(1, '다음 달')), g, list);
}
function render() { chips(); concerts(); news(); cal(); }

try {
  [artists, feed] = await Promise.all([load('artists.json'), load(demo ? 'demo.json' : 'feed.json')]);
  names = Object.fromEntries(artists.map((a) => [a.id, a.name]));
  $('demo').hidden = !demo;
  const label = { kopis: 'KOPIS', news: 'Google 뉴스', push: '푸시 알림' };
  const bad = Object.entries(feed.sources).filter(([, s]) => s.status !== 'ok').map(([k, s]) => `${label[k]} ${s.status === 'off' ? '미설정' : '오류'}`);
  $('status').textContent = (feed.updatedAt ? `마지막 확인 ${kst(feed.updatedAt).slice(0, 16).replace('T', ' ')}` : '아직 한 번도 확인하지 않았어요') + (bad.length ? ` · ${bad.join(', ')}` : '');
  render();
} catch (e) { console.error(e); $('status').textContent = '데이터를 불러오지 못했어요. 잠시 후 새로고침해 주세요.'; }
