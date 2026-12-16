// ETF 장투 프로젝트 — 화면. 자료는 data/etfs.json(가격·보수·크기)과 data/themes.json(분야 점수·이유·위험).
(function () {
  const VERSION = '0.1.1';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pc = (v, d = 1) => (v == null ? '자료 없음' : `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${(Math.abs(v) * 100).toFixed(d)}%`);
  const cls = (v) => (v == null ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');
  const money = (usd) => (usd == null ? '자료 없음' : usd >= 1e9 ? `${(usd / 1e9).toFixed(1)}B 달러` : `${Math.round(usd / 1e6)}M 달러`);
  const fee = (f) => (f == null ? '자료 없음' : (f < 0.1 ? f.toFixed(4).replace(/0+$/, '') : f.toFixed(2)) + '%');
  const stars = (n) => '<span class="stars">' + '★'.repeat(n) + `<span class="off">${'★'.repeat(5 - n)}</span></span>`;
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('etf10.' + k)) ?? d; } catch (e) { return d; } }, set: (k, v) => localStorage.setItem('etf10.' + k, JSON.stringify(v)) };

  let D = null, T = null;
  const st = { preset: store.get('preset', 'balance'), mk: 'all', theme: 'all', q: '', mine: store.get('mine', { ...Score.PRESETS.balance.w }) };
  const weights = () => (st.preset === 'mine' ? st.mine : Score.PRESETS[st.preset].w);

  async function load() {
    const [a, b] = await Promise.all([fetch('data/etfs.json').then((r) => r.json()), fetch('data/themes.json').then((r) => r.json())]);
    D = a; T = b;
  }

  function chipRow(el, items, cur, onPick) {
    el.innerHTML = items.map(([k, n]) => `<button class="chip ${k === cur ? 'on' : ''}" data-k="${esc(k)}">${esc(n)}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('.chip'); if (b) onPick(b.dataset.k); };
  }

  function card(r) {
    const W = weights();
    const bars = Score.PARTS.map(([k, n]) => {
      const v = r.parts[k];
      return `<span>${n}${W[k] ? '' : ' <small class="muted">(0%)</small>'}</span><span class="bar"><i style="width:${v == null ? 0 : v}%"></i></span><span>${v == null ? '-' : Math.round(v)}</span>`;
    }).join('');
    const r5 = r.cagr5 != null ? r.cagr5 : r.cagr3;
    const r5n = r.cagr5 != null ? '5년' : r.cagr3 != null ? '3년' : '5년';
    return `<button class="etf" data-t="${esc(r.t)}">
      <div class="etf-h"><span class="rk ${r.rank <= 3 ? 'top' : ''}">${r.rank}</span><span class="nm">${esc(r.n)} <span class="tk">${esc(r.t)}</span></span><span class="sc">${r.score == null ? '-' : r.score.toFixed(1)}<small>점</small></span></div>
      <div class="tags"><span class="tag ${r.mk === 'US' ? 'us' : 'kr'}">${r.mk === 'US' ? '미국 상장' : '국내 상장'}</span><span class="tag">${esc(r.themeName)}</span></div>
      <div class="bars">${bars}</div>
      <div class="nums">
        <div>${r5n} 연평균<b class="${cls(r5)}">${pc(r5)}</b></div>
        <div>최대 하락<b class="down">${r.mdd == null ? '자료 없음' : (r.mdd * 100).toFixed(0) + '%'}</b></div>
        <div>1년 보수<b>${fee(r.fee)}</b></div>
        <div>크기<b>${money(r.aumUsd)}</b></div>
      </div>
      ${r.notes.length ? `<div class="warn">⚠ ${r.notes.map(esc).join(' · ')}</div>` : ''}
    </button>`;
  }

  function filtered() {
    const rows = Score.rank(D.etfs, T.themes, weights());
    const q = st.q.trim().toLowerCase();
    return rows.filter((r) => (st.mk === 'all' || r.mk === st.mk) && (st.theme === 'all' || r.theme === st.theme) && (!q || (r.n + ' ' + r.t + ' ' + r.themeName).toLowerCase().includes(q)));
  }

  function drawRank() {
    chipRow($('#presets'), [...Object.entries(Score.PRESETS).map(([k, p]) => [k, p.name]), ['mine', '내 기준']], st.preset, (k) => { st.preset = k; store.set('preset', k); drawRank(); });
    chipRow($('#markets'), [['all', '전체'], ['US', '미국 상장'], ['KR', '국내 상장']], st.mk, (k) => { st.mk = k; drawRank(); });
    const used = new Set(D.etfs.map((e) => e.theme));
    chipRow($('#themes'), [['all', '전체'], ...T.themes.filter((t) => used.has(t.id)).map((t) => [t.id, t.name])], st.theme, (k) => { st.theme = k; drawRank(); });
    const rows = filtered();
    const w = weights();
    $('#stamp').innerHTML = `가격 자료 ${esc((D.built || '').slice(0, 10))} 기준 · ${D.etfs.length}개 중 ${rows.length}개 · 비중 성장 ${w.grow}·안정 ${w.stable}·성적 ${w.perf}·비용 ${w.cost}·관련도 ${w.dc}`;
    $('#list').innerHTML = rows.length ? rows.map(card).join('') : '<div class="card muted">조건에 맞는 ETF가 없습니다.</div>';
  }

  function detail(t) {
    const rows = Score.rank(D.etfs, T.themes, weights());
    const r = rows.find((x) => x.t === t); if (!r) return;
    const th = T.themes.find((x) => x.id === r.theme) || {};
    const link = r.mk === 'KR' ? `https://m.stock.naver.com/domestic/stock/${r.t}/total` : `https://finance.yahoo.com/quote/${r.t}`;
    const kv = [
      ['전체 순위', `${r.rank}위 / ${rows.length}개 (${r.score?.toFixed(1)}점)`],
      ['분야', esc(r.themeName)], ['운용사', esc(r.issuer || '자료 없음')], ['상장', esc(r.inception || r.from || '자료 없음')],
      ['기록 길이', r.years == null ? '자료 없음' : r.years + '년'],
      ['1년 수익', `<span class="${cls(r.cagr1)}">${pc(r.cagr1)}</span>`], ['3년 연평균', `<span class="${cls(r.cagr3)}">${pc(r.cagr3)}</span>`],
      ['5년 연평균', `<span class="${cls(r.cagr5)}">${pc(r.cagr5)}</span>`], ['10년 연평균', `<span class="${cls(r.cagr10)}">${pc(r.cagr10)}</span>`],
      ['흔들림(1년 기준)', r.vol == null ? '자료 없음' : (r.vol * 100).toFixed(0) + '%'], ['가장 크게 빠진 폭', r.mdd == null ? '자료 없음' : `<span class="down">${(r.mdd * 100).toFixed(0)}%</span>`],
      ['1년 보수', fee(r.fee)], ['크기', money(r.aumUsd)],
      ['상위 종목', r.top5 && r.top5.length ? esc(r.top5.join(', ')) + (r.top5w ? ` (합 ${Math.round(r.top5w)}%)` : '') : '자료 없음']
    ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
    const parts = Score.PARTS.map(([k, n]) => `<tr><td>${n}</td><td>${r.parts[k] == null ? '-' : Math.round(r.parts[k]) + '점'} <small class="muted">${partWhy(k, r, th)}</small></td></tr>`).join('');
    $('#sheetIn').innerHTML = `<button class="btn close" id="closeS">닫기</button>
      <h2>${esc(r.n)}</h2><p class="muted small">${esc(r.t)} · ${r.mk === 'US' ? '미국 상장(해외 계좌로 삼)' : '국내 상장'}</p>
      <h3>점수 나눠 보기</h3><table class="kv">${parts}</table>
      <h3>숫자</h3><table class="kv">${kv}</table>
      <h3>이 분야가 10년 동안 클 이유</h3><p>${esc(th.why || '')}</p>
      <h3>위험</h3><p>${esc(th.risk || '')}</p>
      ${r.notes.length ? `<p class="warn">⚠ ${r.notes.map(esc).join(' · ')}</p>` : ''}
      <p class="small"><a href="${link}" target="_blank" rel="noopener">시세 보기 ↗</a>${r.src ? ` · <a href="${esc(r.src)}" target="_blank" rel="noopener">자료 출처 ↗</a>` : ''}</p>
      <p class="muted small">지난 수익은 앞으로의 수익을 약속하지 않습니다. 국내 상장 ETF는 원화 기준, 미국 상장 ETF는 달러 기준 수익입니다.</p>`;
    $('#sheet').hidden = false;
    $('#closeS').onclick = () => ($('#sheet').hidden = true);
  }
  function partWhy(k, r, th) {
    if (k === 'grow') return `분야 성장 ${th.growth ?? '-'}/5`;
    if (k === 'stable') return `분야 안정 ${th.stable ?? '-'}/5 + 덜 흔들림·덜 빠짐`;
    if (k === 'perf') return '흔들림 대비 오른 정도(5년, 없으면 3년)';
    if (k === 'cost') return '보수 낮음·크기·오래됨';
    return '데이터센터와 바로 이어지는 정도';
  }

  function drawMap() {
    const board = Score.themeBoard(T.themes, D.etfs);
    const chain = [['chips', '칩'], ['memory', '메모리'], ['network', '네트워크'], ['cooling', '냉각'], ['power', '전력 설비'], ['utility', '전기 공급'], ['nuclear', '원자력'], ['reit', '건물(리츠)'], ['cloud', '클라우드']];
    $('#chain').innerHTML = '<p class="small muted">데이터센터 한 곳이 돌아가는 순서</p><div class="chain">' + chain.map(([id, n]) => { const t = T.themes.find((x) => x.id === id) || {}; return `<div class="node"><b>${n}</b>성장 ${stars(t.growth || 0)}<br>안정 ${stars(t.stable || 0)}</div>`; }).join('') + '</div>';
    $('#mapList').innerHTML = board.map((t, i) => `<div class="card theme ${i === 0 ? 'best' : ''}">
      <h2>${i + 1}. ${esc(t.name)} <small class="muted">${t.both}점</small></h2>
      <div>성장 힘 ${stars(t.growth)} · 10년 안정 ${stars(t.stable)} · 데이터센터 관련도 ${t.dc}</div>
      <p><b>왜:</b> ${esc(t.why)}</p><p><b>위험:</b> ${esc(t.risk)}</p>
      ${t.count ? `<button class="chip" data-go="${esc(t.id)}">이 분야 ETF ${t.count}개 보기 →</button>` : '<span class="muted small">이 분야만 담은 ETF는 목록에 없음</span>'}
    </div>`).join('');
    $('#mapList').onclick = (e) => { const b = e.target.closest('[data-go]'); if (b) { st.theme = b.dataset.go; st.mk = 'all'; showTab('rank'); } };
  }

  function drawMine() {
    $('#sliders').innerHTML = Score.PARTS.map(([k, n]) => `<div class="slider"><label>${n} <span id="v-${k}">${st.mine[k]}</span></label><input type="range" min="0" max="50" step="5" value="${st.mine[k]}" data-k="${k}"></div>`).join('');
    $('#sliders').oninput = (e) => { const k = e.target.dataset.k; if (!k) return; st.mine[k] = +e.target.value; $('#v-' + k).textContent = e.target.value; store.set('mine', st.mine); topMine(); };
    $('#useMine').onclick = () => { st.preset = 'mine'; store.set('preset', 'mine'); showTab('rank'); };
    topMine();
  }
  function topMine() {
    const rows = Score.rank(D.etfs, T.themes, st.mine).slice(0, 10);
    $('#mineTop').innerHTML = '<div class="card"><h2>내 기준 상위 10</h2>' + rows.map((r) => `<div>${r.rank}. ${esc(r.n)} <span class="tk">${esc(r.t)}</span> — <b>${r.score?.toFixed(1)}</b>점</div>`).join('') + '</div>';
  }

  function drawInfo() {
    $('#infoBody').innerHTML = `<h2>점수 매기는 법</h2>
      <p>ETF마다 5가지를 0~100점으로 매기고, 고른 기준의 비중대로 합칩니다.</p>
      <table class="kv">
        <tr><td>성장 힘</td><td>담고 있는 분야의 10년 성장 힘(1~5). 국제에너지기구·가트너·델오로 등 숫자 바탕.</td></tr>
        <tr><td>10년 안정성</td><td>분야 안정성 절반 + 이 ETF가 덜 흔들리고 덜 빠진 정도 절반.</td></tr>
        <tr><td>지난 성적</td><td>흔들림 대비 오른 정도(5년, 없으면 3년). 3년보다 짧으면 40점.</td></tr>
        <tr><td>비용·크기</td><td>1년 보수가 낮을수록, 크기가 클수록, 오래될수록 높음.</td></tr>
        <tr><td>데이터센터 관련도</td><td>데이터센터와 바로 이어지는 정도(전력 설비·칩·네트워크·냉각·리츠 100).</td></tr>
      </table>
      <h3>지금 조사 결론(2026-12-16)</h3>
      <p>10년 동안 <b>안정성과 성장 힘이 함께 큰 곳은 전력망·전력 설비</b>로 나왔습니다. 설비 증설에 몇 년이 걸려 주문이 오래 밀려 있고, 데이터센터 말고도 전기화 수요가 받쳐 줍니다. <b>성장 힘만 보면 AI 반도체·네트워크·냉각</b>이 가장 크지만 몇 년마다 크게 흔들립니다.</p>
      <p class="muted small">점수 기준과 숫자 출처: 앱 폴더의 docs/조사_AI데이터센터_2026-12-16.md. 분야 점수는 공부용 기준이라 틀릴 수 있습니다.</p>
      <h3>꼭 알아 둘 것</h3>
      <ul class="small"><li>공부용 도구이며 매수·매도 추천이 아닙니다.</li><li>국내 테마 ETF는 4~10종목에 몰린 경우가 많아 크게 흔들릴 수 있습니다.</li><li>환율·세금(국내 상장 해외 ETF는 배당소득세, 미국 상장은 양도세)은 점수에 넣지 않았습니다.</li></ul>
      <h3>앱 정보</h3><p>v${VERSION} · 가격 자료 ${esc((D.built || '').slice(0, 10))} · ETF ${D.etfs.length}개${D.missing && D.missing.length ? ` (가격 못 받음 ${esc(D.missing.join(', '))})` : ''}</p>
      ${window.updButton ? window.updButton(VERSION) : ''}`;
  }

  function showTab(k) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === k));
    ['rank', 'map', 'mine', 'info'].forEach((x) => ($('#tab-' + x).hidden = x !== k));
    ({ rank: drawRank, map: drawMap, mine: drawMine, info: drawInfo })[k]();
    window.scrollTo(0, 0);
  }

  document.querySelector('.tabs').onclick = (e) => { const b = e.target.closest('.tab'); if (b) showTab(b.dataset.tab); };
  $('#list').onclick = (e) => { const b = e.target.closest('.etf'); if (b) detail(b.dataset.t); };
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') $('#sheet').hidden = true; };
  $('#q').oninput = (e) => { st.q = e.target.value; drawRank(); };
  $('#ver').textContent = 'v' + VERSION;

  load().then(() => showTab('rank')).catch((e) => { $('#list').innerHTML = `<div class="card">자료를 못 읽었습니다: ${esc(e.message)}</div>`; });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
