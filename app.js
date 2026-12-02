/* 세생탐사기록 — wiki engine (hash routing, links, backlinks, search, cloze) */
(() => {
  'use strict';
  const D = (window.SST || []).filter(e => e && e.id && e.t);

  const GR = {
    N: { name: '핵', han: '核', desc: '외우라고 한 것 · 기출 · 계산. 반드시 숙지할 것.' },
    M: { name: '막', han: '膜', desc: '핵심 범위. 강의에서 강조된 기록.' },
    C: { name: '질', han: '質', desc: '기본 범위. 흐름 속에서 이해할 것.' },
    E: { name: '외', han: '外', desc: '참고 · 가볍게. 한 번 읽어 둘 것.' },
    X: { name: '말소', han: '抹消', desc: '시험 범위 밖. 기록만 보존됨.' },
  };
  const G_ORDER = ['N', 'M', 'C', 'E', 'X'];
  const KINDS = ['분자', '구조', '현상', '기법', '질환', '원리'];
  const DAYS = [
    ['11/3', '화', '단백질 조절 · 연구법'], ['11/4', '수', '핵 · 리보솜'], ['11/10', '화', '소포체 ~ 수송소낭'],
    ['11/11', '수', '세포막의 지질'], ['11/17', '화', '막단백질 · 세포막 특성'], ['11/24', '화', '세포막을 통과하는 수송'],
    ['12/1', '화', '소낭 수송 · GPCR 신호전달'], ['12/2', '수', 'RTK · 학기 총정리'],
  ];
  const PAGE_BASE = 'https://sunlitkoreakorea.github.io/protein-study-notes/';
  const PAGE_NAME = { ch4: '11/3', ch5: '11/4', ch5b: '11/10', ch6: '11/11', ch6b: '11/17', ch7: '11/24', ch11: '12/1', ch11b: '12/2' };

  /* ---------- index ---------- */
  const byId = new Map();
  const count = { N: 0, M: 0, C: 0, E: 0, X: 0 };
  for (const e of D) {
    if (!GR[e.g]) e.g = 'C';
    if (!KINDS.includes(e.k)) e.k = '현상';
    if (byId.has(e.id)) console.warn('duplicate id', e.id);
    count[e.g] += 1;
    e.code = `SST-${e.g}-${String(count[e.g]).padStart(3, '0')}`;
    e.al = e.al || []; e.from = e.from || []; e.pages = e.pages || []; e.rel = e.rel || []; e.sec = e.sec || [];
    byId.set(e.id, e);
  }
  const textOf = e => {
    const out = [e.sum || '', e.warn || ''];
    for (const [, v] of e.sec) {
      if (typeof v === 'string') out.push(v);
      else if (Array.isArray(v)) for (const it of v) Array.isArray(it) ? out.push(...it) : out.push(String(it));
    }
    return out.join('\n');
  };
  const LINK_RE = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g;
  const back = new Map(D.map(e => [e.id, new Set()]));
  for (const e of D) {
    e._text = textOf(e);
    for (const m of e._text.matchAll(LINK_RE)) if (back.has(m[1]) && m[1] !== e.id) back.get(m[1]).add(e.id);
  }
  const plain = s => String(s).replace(LINK_RE, (m, id, label) => label || (byId.get(id) || {}).t || id).replace(/\{\{|\}\}|\*\*/g, '');

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  let seen = new Set(store.get('sst-seen', []));
  const markSeen = id => {
    if (!seen.has(id)) { seen.add(id); store.set('sst-seen', [...seen]); }
    const recent = [id, ...store.get('sst-recent', []).filter(x => x !== id)].slice(0, 8);
    store.set('sst-recent', recent);
  };

  /* ---------- render helpers ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inl = s => esc(s)
    .replace(LINK_RE, (m, id, label) => {
      const t = byId.get(id);
      const txt = label || (t ? esc(t.t) : id);
      return t ? `<a class="wl" href="#/w/${id}" title="${esc(t.code + ' · ' + t.t)}">${txt}</a>`
               : `<span class="wl-miss" title="아직 없는 기록">${txt}</span>`;
    })
    .replace(/\{\{([^}]+)\}\}/g, '<span class="rd" tabindex="0" role="button" aria-label="가려진 핵심어">$1</span>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const gb = g => `<span class="gb g-${g}">${GR[g].name}(${g})</span>`;
  const elink = e => `<a href="#/w/${e.id}">${esc(e.t)}</a>`;
  const firstDay = e => (e.from[0] || '');
  const dayIndex = d => { const i = DAYS.findIndex(x => x[0] === d); return i < 0 ? 99 : i; };
  const sortEntries = arr => arr.slice().sort((a, b) => dayIndex(firstDay(a)) - dayIndex(firstDay(b)) || D.indexOf(a) - D.indexOf(b));

  /* ---------- views ---------- */
  function viewEntry(e) {
    markSeen(e.id);
    document.title = `${e.t} — 세생탐사기록`;
    const secs = e.sec;
    const toc = secs.map(([h], i) => `<li><a href="#/w/${e.id}" data-jump="s${i + 1}">${i + 1}. ${esc(h)}</a></li>`).join('');
    const body = secs.map(([h, v], i) => `<section class="sec" id="s${i + 1}"><h2><span class="n">${i + 1}.</span>${esc(h)}</h2>${renderSec(h, v)}</section>`).join('');
    const pages = e.pages.map(p => {
      const [file, u] = p.split('#');
      const label = `${PAGE_NAME[file] || file} 학습 페이지${u ? ` · ${u.replace('u', '')}번 소단원` : ''}`;
      return `<a href="${PAGE_BASE}${file}.html${u ? '#' + u : ''}" target="_blank" rel="noopener">${esc(label)}</a>`;
    }).join('') || '—';
    const rel = e.rel.map(id => byId.get(id)).filter(Boolean);
    const backs = sortEntries([...back.get(e.id)].map(id => byId.get(id)));
    const sameDay = sortEntries(D.filter(x => firstDay(x) === firstDay(e)));
    const at = sameDay.indexOf(e);
    const prev = sameDay[at - 1], next = sameDay[at + 1];
    return `
<article class="entry e-wrap${e.g === 'X' ? ' expunged' : ''}">
  ${e.g === 'X' ? '<div class="stamp" aria-hidden="true">말소</div>' : ''}
  <div class="e-top">
    <div class="crumb"><a href="#/">세생탐사기록</a> / <a href="#/kind/${encodeURIComponent(e.k)}">${esc(e.k)}</a></div>
    <h1 class="e-title">[${esc(e.t)}]</h1>
  </div>
  <hr class="e-rule">
  <div class="e-tabs"><a class="on" href="#/w/${e.id}">읽기</a><a href="#/w/${e.id}" data-jump="backs">역링크 ${backs.length}</a><a href="#/random">무작위</a></div>
  <table class="ib" aria-label="기록 정보">
    <tr><th>식별코드</th><td class="mono">${e.code}</td></tr>
    <tr><th>등급</th><td>${gb(e.g)}<span class="gdesc">${GR[e.g].han} · ${GR[e.g].desc}</span></td></tr>
    <tr><th>분류</th><td>${esc(e.k)}</td></tr>
    <tr><th>탐사일</th><td>${e.from.map(esc).join(' · ') || '—'}</td></tr>
    <tr><th>원본 기록</th><td>${pages}</td></tr>
    ${e.al.length ? `<tr><th>별칭</th><td>${e.al.map(esc).join(', ')}</td></tr>` : ''}
  </table>
  ${e.sum ? `<blockquote class="epi">${inl(e.sum)}</blockquote>` : ''}
  <p class="intro"><a class="red" href="#/">〈세생탐사기록〉</a>에 등재된 ${esc(e.k)} 기록. 식별코드는 <span class="mono">${e.code}</span>.</p>
  ${e.g === 'X' ? `<div class="warn"><b class="tag">말소된 기록</b><span>이 기록은 시험 범위 밖으로 판정되어 말소 처리되었습니다. 열람은 허용되나 외우지 마십시오.</span></div>` : ''}
  ${e.warn ? `<div class="warn"><b class="tag">※ 열람 주의</b><span>${inl(e.warn)}</span></div>` : ''}
  <div class="e-body">
    ${secs.length > 2 ? `<nav class="toc" aria-label="목차"><b>목차</b><ol>${toc}</ol></nav>` : ''}
    ${body}
    ${rel.length ? `<section class="sec"><h2>관련 기록</h2><div class="chips">${rel.map(r => `<a class="rchip" href="#/w/${r.id}"><span class="dot g-${r.g}"></span>${esc(r.t)}<span class="code">${r.code}</span></a>`).join('')}</div></section>` : ''}
    <section class="sec" id="backs"><h2>이 기록을 언급한 기록 <small style="color:var(--muted);font-size:14px;font-weight:500">${backs.length}</small></h2>
      ${backs.length ? `<div class="chips">${backs.map(r => `<a class="rchip" href="#/w/${r.id}"><span class="dot g-${r.g}"></span>${esc(r.t)}</a>`).join('')}</div>` : '<p style="color:var(--muted)">아직 이 기록을 언급한 기록이 없습니다.</p>'}
    </section>
    <div class="cats"><b>분류</b><a href="#/grade/${e.g}">${GR[e.g].name}(${e.g}) 등급</a><a href="#/kind/${encodeURIComponent(e.k)}">${esc(e.k)}</a>${e.from.map(d => `<a href="#/day/${d.replace('/', '-')}">${d} 탐사</a>`).join('')}</div>
    <div class="pn">${prev ? `<a href="#/w/${prev.id}">← ${esc(prev.t)}</a>` : '<span></span>'}${next ? `<a href="#/w/${next.id}" style="text-align:right">${esc(next.t)} →</a>` : '<span></span>'}</div>
  </div>
</article>`;
  }

  function renderSec(h, v) {
    if (h === '탐사 기록' && Array.isArray(v)) {
      return `<ol class="log">${v.map((it, i) => {
        const [when, what] = Array.isArray(it) ? it : ['', it];
        return `<li><div class="log-h"><span class="no">탐사기록 #${i + 1}</span>${when ? `<span class="when">${esc(when)}</span>` : ''}</div><div class="log-b">${inl(what)}</div></li>`;
      }).join('')}</ol>`;
    }
    if (h === '대응 수칙' && Array.isArray(v)) return `<ol class="rules">${v.map(x => `<li>${inl(x)}</li>`).join('')}</ol>`;
    if (h === '변칙 사항') return `<div class="box note">${Array.isArray(v) ? `<ul>${v.map(x => `<li>${inl(x)}</li>`).join('')}</ul>` : `<p style="margin:0">${inl(v)}</p>`}</div>`;
    if (h === '담당자 메모') return `<div class="box memo">${Array.isArray(v) ? v.map(x => `<p style="margin:0 0 6px">${inl(x)}</p>`).join('') : inl(v)}<span class="sig">— 담당자</span></div>`;
    if (Array.isArray(v)) return `<ul>${v.map(x => `<li>${inl(Array.isArray(x) ? x.join(' — ') : x)}</li>`).join('')}</ul>`;
    return String(v).split(/\n{2,}/).map(p => `<p>${inl(p)}</p>`).join('');
  }

  function viewHome() {
    document.title = '세생탐사기록';
    const total = D.length, nSeen = D.filter(e => seen.has(e.id)).length;
    const recent = store.get('sst-recent', []).map(id => byId.get(id)).filter(Boolean);
    const days = DAYS.map(([d, w, name]) => {
      const list = sortEntries(D.filter(e => firstDay(e) === d));
      if (!list.length) return '';
      return `<div class="day"><h3><a href="#/day/${d.replace('/', '-')}">${d} (${w}) ${name}</a><small>${list.length}건</small></h3>${elist(list)}</div>`;
    }).join('');
    return `
<section class="hero">
  <div>
    <h1 class="vh">세생탐사기록</h1>
    <p class="tag">세포 속 이상현상 열람 기록 보관소 · 기록 ${total}건</p>
    <p>세포 안에서는 매일 같은 현상이 일어납니다. 막 안쪽에만 머물던 지질이 바깥에 나타나면 그 세포는 곧 수거되고, 한 번 열린 통로는 반쯤 열리는 법이 없습니다. 이 보관소는 그런 현상들을 하나씩 기록하고, 서로 이어 둔 곳입니다.</p>
    <div class="btnrow"><a class="btn primary" href="#/random">무작위 기록 열람</a><a class="btn" href="#/all">전체 기록 목록</a><button class="btn" type="button" data-act="censor">검열 모드로 복습</button></div>
    <div class="prog"><div class="row"><span>열람한 기록</span><span>${nSeen} / ${total}</span></div><div class="barx"><i style="width:${total ? (100 * nSeen / total).toFixed(1) : 0}%"></i></div></div>
  </div>
  <div class="notice">
    <h2>열람 수칙</h2>
    <ol>
      <li>각 기록은 세포 속 분자 · 구조 · 현상 하나를 다룹니다. 파란 글씨를 누르면 이어진 기록으로 이동합니다.</li>
      <li>등급은 위험도이자 시험 중요도입니다. 세포 안쪽(핵)으로 갈수록 위험합니다.</li>
      <li>〈대응 수칙〉은 반드시 숙지하십시오. 시험에 필요한 핵심입니다.</li>
      <li>검열 모드를 켜면 핵심어가 가려집니다. 먼저 떠올린 뒤 눌러서 확인하십시오.</li>
      <li>〈탐사 기록〉은 그 현상이 수업에서 다뤄진 날과 근거입니다. 원본은 각 기록의 학습 페이지 링크에 있습니다.</li>
      <li>말소된 기록은 시험 범위 밖입니다. 열람은 자유이나 외우지 마십시오.</li>
      <li>모든 기록은 수업 PPT와 수업 내용에 근거합니다. 그 밖의 정보는 보관하지 않습니다.</li>
    </ol>
  </div>
</section>
${recent.length ? `<h2 class="h">최근 열람한 기록</h2><div class="chips">${recent.map(r => `<a class="rchip" href="#/w/${r.id}"><span class="dot g-${r.g}"></span>${esc(r.t)}<span class="code">${r.code}</span></a>`).join('')}</div>` : ''}
<h2 class="h">등급 <small>세포 안으로 깊을수록 위험</small></h2>
<table class="grades"><thead><tr><th>등급</th><th>뜻</th><th style="text-align:right">기록</th></tr></thead><tbody>
${G_ORDER.map(g => `<tr><td><a href="#/grade/${g}">${gb(g)}</a></td><td>${GR[g].han} · ${GR[g].desc}</td><td class="n">${D.filter(e => e.g === g).length}</td></tr>`).join('')}
</tbody></table>
<h2 class="h">분류</h2>
<div class="kinds">${KINDS.map(k => `<a class="rchip" href="#/kind/${encodeURIComponent(k)}">${k}<span class="code">${D.filter(e => e.k === k).length}</span></a>`).join('')}</div>
<h2 class="h">탐사일별 기록</h2>
<div class="days">${days}</div>`;
  }

  const elist = list => `<ul class="elist">${list.map(e => `<li class="${seen.has(e.id) ? 'seen' : ''}${e.g === 'X' ? ' x' : ''}"><span class="code">${e.code}</span><span class="dot g-${e.g}"></span>${elink(e)}</li>`).join('')}</ul>`;

  function viewList(title, sub, list) {
    document.title = `${title} — 세생탐사기록`;
    list = sortEntries(list);
    return `<div class="crumb"><a href="#/">보관소</a> › ${esc(title)}</div>
<h1 style="margin:0 0 4px">${esc(title)}</h1><p style="color:var(--muted);margin:0 0 18px">${sub} · ${list.length}건</p>
${list.length ? table(list) : '<p class="empty">해당하는 기록이 없습니다.</p>'}`;
  }
  const table = (list, q) => `<table class="list"><thead><tr><th>식별코드</th><th>기록</th><th>등급</th><th class="k">분류</th><th class="s">요약</th></tr></thead><tbody>
${list.map(e => `<tr class="${e.g === 'X' ? 'x' : ''}"><td class="code">${e.code}</td><td>${elink(e)}${seen.has(e.id) ? ' <span style="color:var(--muted);font-size:12px">· 열람</span>' : ''}</td><td>${gb(e.g)}</td><td class="k">${esc(e.k)}</td><td class="s hit">${hl(plain(e.sum || ''), q)}</td></tr>`).join('')}
</tbody></table>`;
  const norm = s => String(s).toLowerCase().replace(/[\s·・\-()⁺⁻₀-₉⁰-⁹]/g, '');
  const hl = (s, q) => {
    const h = esc(s);
    if (!q) return h;
    const i = s.toLowerCase().indexOf(q.toLowerCase());
    return i < 0 ? h : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + q.length)) + '</mark>' + esc(s.slice(i + q.length));
  };

  function search(q) {
    const n = norm(q);
    if (!n) return [];
    const scored = [];
    for (const e of D) {
      const names = [e.t, e.id, ...e.al].map(norm);
      let s = 0;
      if (names.some(x => x === n)) s = 100;
      else if (names.some(x => x.startsWith(n))) s = 60;
      else if (names.some(x => x.includes(n))) s = 40;
      else if (norm(plain(e._text)).includes(n)) s = 10;
      if (s) scored.push([s, e]);
    }
    return scored.sort((a, b) => b[0] - a[0] || G_ORDER.indexOf(a[1].g) - G_ORDER.indexOf(b[1].g)).map(x => x[1]);
  }

  function viewSearch(q) {
    document.title = `"${q}" 검색 — 세생탐사기록`;
    const res = search(q);
    return `<div class="crumb"><a href="#/">보관소</a> › 검색</div><h1 style="margin:0 0 4px">"${esc(q)}" 검색 결과</h1><p style="color:var(--muted);margin:0 0 18px">${res.length}건</p>${res.length ? table(res, q) : '<p class="empty">일치하는 기록이 없습니다. 다른 이름이나 약어로 찾아보십시오.</p>'}`;
  }

  /* ---------- router ---------- */
  const app = document.getElementById('app');
  function route() {
    const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
    const [a, ...rest] = h.split('/');
    const b = rest.join('/');
    let html;
    if (a === 'w' && byId.has(b)) html = viewEntry(byId.get(b));
    else if (a === 'w') html = `<p class="empty">"${esc(b)}" 기록을 찾을 수 없습니다. 말소되었거나 아직 작성되지 않았습니다. <a href="#/">보관소로</a></p>`;
    else if (a === 'random') { const pick = D[Math.floor(Math.random() * D.length)]; if (pick) { location.replace(`#/w/${pick.id}`); return; } }
    else if (a === 'grade' && GR[b]) html = viewList(`${GR[b].name}(${b}) 등급`, `${GR[b].han} · ${GR[b].desc}`, D.filter(e => e.g === b));
    else if (a === 'kind' && KINDS.includes(b)) html = viewList(`분류: ${b}`, '같은 분류의 기록', D.filter(e => e.k === b));
    else if (a === 'day') { const d = b.replace('-', '/'); const info = DAYS.find(x => x[0] === d); html = viewList(`${d} 탐사`, info ? `${info[1]}요일 · ${info[2]}` : '탐사일', D.filter(e => e.from.includes(d))); }
    else if (a === 'all') html = viewList('전체 기록', '보관소의 모든 기록', D);
    else if (a === 'search') html = viewSearch(b);
    else html = viewHome();
    app.innerHTML = html;
    window.scrollTo(0, 0);
    closeSug();
  }
  window.addEventListener('hashchange', route);

  app.addEventListener('click', ev => {
    const j = ev.target.closest('[data-jump]');
    if (j) { ev.preventDefault(); document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const rd = ev.target.closest('.rd');
    if (rd && document.body.classList.contains('censor')) { ev.preventDefault(); rd.classList.toggle('open'); return; }
    if (ev.target.closest('[data-act="censor"]')) { setCensor(true); window.scrollTo(0, 0); }
  });
  app.addEventListener('keydown', ev => {
    const rd = ev.target.closest && ev.target.closest('.rd');
    if (rd && (ev.key === 'Enter' || ev.key === ' ') && document.body.classList.contains('censor')) { ev.preventDefault(); rd.classList.toggle('open'); }
  });

  /* ---------- censor & theme ---------- */
  const censorBtn = document.getElementById('censorBtn');
  function setCensor(on) {
    document.body.classList.toggle('censor', on);
    censorBtn.setAttribute('aria-pressed', String(on));
    document.querySelectorAll('.rd.open').forEach(x => x.classList.remove('open'));
    store.set('sst-censor', on);
  }
  censorBtn.addEventListener('click', () => setCensor(!document.body.classList.contains('censor')));
  setCensor(!!store.get('sst-censor', false));
  document.getElementById('themeBtn').addEventListener('click', () => {
    const r = document.documentElement;
    r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('sst-theme', r.dataset.theme); } catch (e) {}
  });

  /* ---------- search box ---------- */
  const q = document.getElementById('q'), sug = document.getElementById('sug');
  let sel = -1, items = [];
  function closeSug() { sug.hidden = true; sel = -1; q.setAttribute('aria-expanded', 'false'); }
  function openSug() {
    items = search(q.value).slice(0, 8);
    if (!q.value.trim() || !items.length) { closeSug(); return; }
    sug.innerHTML = items.map((e, i) => `<li role="option" data-i="${i}" aria-selected="${i === sel}"><span class="dot g-${e.g}"></span><span class="t">${esc(e.t)}</span>${e.al.length ? `<span class="al">${esc(e.al.slice(0, 2).join(', '))}</span>` : ''}<span class="code" style="margin-left:auto">${e.code}</span></li>`).join('');
    sug.hidden = false; q.setAttribute('aria-expanded', 'true');
  }
  q.addEventListener('input', () => { sel = -1; openSug(); });
  q.addEventListener('focus', openSug);
  q.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault(); if (!items.length) return;
      sel = (sel + (ev.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; openSug();
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const pick = items[sel] || (items[0] && norm(items[0].t) === norm(q.value) ? items[0] : null);
      location.hash = pick ? `#/w/${pick.id}` : `#/search/${encodeURIComponent(q.value.trim())}`;
      q.blur();
    } else if (ev.key === 'Escape') { closeSug(); q.blur(); }
  });
  sug.addEventListener('mousedown', ev => {
    const li = ev.target.closest('li'); if (!li) return;
    ev.preventDefault(); location.hash = `#/w/${items[+li.dataset.i].id}`; q.value = ''; q.blur();
  });
  q.addEventListener('blur', () => setTimeout(closeSug, 120));
  document.getElementById('qBtn').addEventListener('click', () => {
    const v = q.value.trim(); if (!v) { q.focus(); return; }
    const hit = search(v)[0];
    location.hash = hit && norm(hit.t) === norm(v) ? `#/w/${hit.id}` : `#/search/${encodeURIComponent(v)}`;
  });
  document.addEventListener('keydown', ev => {
    if (ev.key === '/' && document.activeElement !== q && !/input|textarea/i.test(document.activeElement.tagName)) { ev.preventDefault(); q.focus(); }
  });

  route();
})();
