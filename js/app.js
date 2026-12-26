// ETF 장투 프로젝트 — 화면. 자료는 data/etfs.json(가격·보수·크기·배당·상위 10종목)과 data/themes.json(분야 점수·이유·위험).
(function () {
  const VERSION = '0.2.4';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pc = (v, d = 1) => (v == null ? '자료 없음' : `${v > 0 ? '▲' : v < 0 ? '▼' : ''}${(Math.abs(v) * 100).toFixed(d)}%`);
  const cls = (v) => (v == null ? '' : v > 0 ? 'up' : v < 0 ? 'down' : '');
  const pcs = (v, d = 1) => `<span class="${cls(v)}">${pc(v, d)}</span>`;
  const money = (usd) => (usd == null ? '자료 없음' : usd >= 1e9 ? `${(usd / 1e9).toFixed(1)}B 달러` : `${Math.round(usd / 1e6)}M 달러`);
  const fee = (f) => (f == null ? '자료 없음' : (f < 0.1 ? f.toFixed(4).replace(/0+$/, '') : f.toFixed(2)) + '%');
  const dy = (e) => (e.div == null || e.div.y == null ? '자료 없음' : e.div.y < 0.05 ? '거의 없음' : e.div.y.toFixed(1) + '%');
  const stars = (n) => '<span class="stars">' + '★'.repeat(n) + `<span class="off">${'★'.repeat(5 - n)}</span></span>`;
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('etf10.' + k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('etf10.' + k, JSON.stringify(v)); } catch (e) { /* 저장 못 해도 화면은 그대로 */ } } };

  // 붙여넣은 분석에서 고른 것(공부용 예시) — 추천이 아님
  const PASTE_BASKET = [['SMH', 20], ['RACK', 20], ['GRID', 15], ['DTCR', 15], ['AIS', 10], ['QQQM', 10], ['NLR', 10]];
  const PASTE_FIRST6 = [['RACK', 10], ['SMH', 10], ['DTCR', 10], ['GRID', 10], ['POWR', 10], ['QQQM', 10]];
  const KEY_CO = [['NVDA', 'NVIDIA', 'GPU'], ['AVGO', '브로드컴', 'AI 반도체'], ['MU', '마이크론', 'HBM·메모리'], ['ANET', '아리스타', '데이터센터 네트워크'], ['ETN', '이튼', '전력 관리'], ['VRT', '버티브', '냉각·전력'], ['GEV', 'GE 버노바', '발전·전력 설비'], ['EQIX', '에퀴닉스', '데이터센터 운영'], ['DLR', '디지털 리얼티', '데이터센터 리츠'], ['DELL', '델', 'AI 서버'], ['LITE', '루멘텀', '광통신'], ['PWR', '퀀타 서비스', '전력망 건설']];
  const SORTS = [['score', '점수순'], ['div', '배당 많은 순'], ['r3', '3년 수익순'], ['mdd', '덜 빠진 순'], ['fee', '보수 낮은 순']];

  let D = null, T = null, G = [];
  const st = { preset: store.get('preset', 'balance'), mk: 'all', grp: 'all', theme: 'all', sort: 'score', long: false, q: '', mine: store.get('mine', { ...Score.PRESETS.balance.w }), bk: store.get('basket', PASTE_BASKET.map(([t, w]) => ({ t, w }))), bkLong: false };
  const weights = () => (st.preset === 'mine' ? st.mine : Score.PRESETS[st.preset].w);
  const byT = (t) => D.etfs.find((e) => e.t === t);
  const groupOf = (themeId) => (T.themes.find((t) => t.id === themeId) || {}).group;

  async function load() {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('응답 ' + r.status); return r.json(); };
    const [a, b] = await Promise.all([get('data/etfs.json'), get('data/themes.json')]);
    D = a; T = b; G = b.groups || [];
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
      <div class="tags"><span class="tag ${r.mk === 'US' ? 'us' : 'kr'}">${r.mk === 'US' ? '미국 상장' : '국내 상장'}</span><span class="tag">${esc(r.themeName)}</span>${r.years != null && r.years < 3 ? '<span class="tag new">신생</span>' : ''}</div>
      <div class="bars">${bars}</div>
      <div class="nums">
        <div>${r5n} 연평균<b class="${cls(r5)}">${pc(r5)}</b></div>
        <div>최근 3개월<b class="${cls(r.r3m)}">${pc(r.r3m)}</b></div>
        <div>최대 하락<b class="down">${r.mdd == null ? '자료 없음' : (r.mdd * 100).toFixed(0) + '%'}</b></div>
        <div>1년 배당<b>${dy(r)}</b></div>
        <div>1년 보수<b>${fee(r.fee)}</b></div>
        <div>크기<b>${money(r.aumUsd)}</b></div>
      </div>
      ${r.notes.length ? `<div class="warn">⚠ ${r.notes.map(esc).join(' · ')}</div>` : ''}
    </button>`;
  }

  function filtered() {
    const rows = Score.rank(D.etfs, T.themes, weights());
    const q = st.q.trim().toLowerCase();
    const out = rows.filter((r) => (st.mk === 'all' || r.mk === st.mk) && (st.grp === 'all' || groupOf(r.theme) === st.grp) && (st.theme === 'all' || r.theme === st.theme) && (!st.long || (r.years != null && r.years >= 3)) && (!q || (r.n + ' ' + r.t + ' ' + r.themeName).toLowerCase().includes(q)));
    const key = { div: (r) => -(r.div?.y ?? -1), r3: (r) => -(r.cagr3 ?? -9), mdd: (r) => -(r.mdd ?? -9), fee: (r) => r.fee ?? 99 }[st.sort];
    if (key) out.sort((a, b) => key(a) - key(b));
    return out;
  }

  function drawRank() {
    chipRow($('#presets'), [...Object.entries(Score.PRESETS).map(([k, p]) => [k, p.name]), ['mine', '내 기준']], st.preset, (k) => { st.preset = k; store.set('preset', k); drawRank(); });
    chipRow($('#markets'), [['all', '전체'], ['US', '미국 상장'], ['KR', '국내 상장']], st.mk, (k) => { st.mk = k; drawRank(); });
    chipRow($('#groups'), [['all', '전체'], ...G.map((g) => [g.id, g.name])], st.grp, (k) => { st.grp = k; st.theme = 'all'; drawRank(); });
    const used = new Set(D.etfs.map((e) => e.theme));
    chipRow($('#themes'), [['all', '전체'], ...T.themes.filter((t) => used.has(t.id) && (st.grp === 'all' || t.group === st.grp)).map((t) => [t.id, t.name])], st.theme, (k) => { st.theme = k; drawRank(); });
    chipRow($('#sorts'), SORTS, st.sort, (k) => { st.sort = k; drawRank(); });
    chipRow($('#longs'), [['0', '전체'], ['1', '기록 3년 이상만']], st.long ? '1' : '0', (k) => { st.long = k === '1'; drawRank(); });
    const rows = filtered();
    const w = weights();
    $('#stamp').innerHTML = `가격 자료 ${esc((D.built || '').slice(0, 10))} 기준 · ${D.etfs.length}개 중 ${rows.length}개 · 비중 성장 ${w.grow}·안정 ${w.stable}·성적 ${w.perf}·비용 ${w.cost}·관련도 ${w.dc}${st.sort !== 'score' ? ' · 앞 번호는 점수 순위' : ''}`;
    $('#list').innerHTML = rows.length ? rows.map(card).join('') : '<div class="card muted">조건에 맞는 ETF가 없습니다.</div>';
  }

  // 배당을 쉬운 말로
  function divBlock(r) {
    const d = r.div;
    if (!d || d.y == null) return '<p class="muted">배당 자료를 받지 못했습니다.</p>';
    const kr = r.mk === 'KR';
    const domestic = kr && r.tax === '1';
    const yearly = 1000 * (d.y / 100); // 1,000만 원 기준(만 원)
    const after = yearly * (1 - (kr ? 0.154 : 0.15));
    const lines = [];
    if (d.y < 0.05 || d.none) lines.push('배당이 <b>거의 없는</b> ETF입니다. 받는 돈 대신 회사 성장으로 가격이 오르기를 기대하는 형태입니다.');
    else {
      lines.push(`<b>1,000만 원</b>을 넣어 두면 1년 배당이 약 <b>${yearly.toFixed(1)}만 원</b>, 세금 떼고 약 <b>${after.toFixed(1)}만 원</b>입니다. <small class="muted">(지난 1년 배당률 ${d.y.toFixed(2)}% 기준)</small>`);
      if (d.n) lines.push(`1년에 <b>${d.n}번</b> 줍니다${d.months && d.months.length ? ` (${d.months.join('·')}월)` : ''}.`);
      if (d.lumpy && d.n >= 2) lines.push('⚠ 1년 배당의 대부분을 <b>한 번에 몰아서</b> 줬습니다. 연말에 그해 팔아 남긴 돈을 함께 나눠 주는 경우가 많아 <b>해마다 크게 달라질 수 있습니다</b>.');
      else if (d.n === 1 && r.mk === 'US') lines.push('1년에 한 번 주는 ETF라 그해 팔아 남긴 돈이 섞이면 <b>해마다 금액 차이가 클 수 있습니다</b>.');
      if (d.g5 != null && !d.lumpy) lines.push(`5년 전 같은 1년과 비교하면 배당이 해마다 약 <b class="${cls(d.g5)}">${d.g5 > 0 ? '+' : ''}${d.g5}%</b>씩 바뀌었습니다.`);
    }
    if (r.cagr5 != null && r.cagr5p != null) {
      const add = r.cagr5 - r.cagr5p;
      lines.push(`5년 연평균 수익 ${pc(r.cagr5)} 중 배당 몫은 약 <b>${(add * 100).toFixed(1)}%p</b>입니다. 이 앱의 수익은 <b>받은 배당으로 다시 샀다고 본 수익</b>이라, 배당을 써 버리면 그만큼 덜 오릅니다.`);
    }
    lines.push(kr ? (domestic ? '국내 주식 ETF: 팔아서 남긴 돈은 세금이 없고, 분배금(배당)에만 15.4%가 붙습니다.' : '국내 상장 해외 ETF: 분배금과 팔아서 남긴 돈 모두 15.4% 세금(공제 없음). 연금저축·ISA 계좌에 담으면 세금을 미루거나 줄일 수 있습니다.')
      : '미국 상장 ETF: 배당은 미국에서 15%를 떼고 들어옵니다. 팔아서 남긴 돈은 1년 250만 원 넘는 부분에 22%(5월에 직접 신고). 연금저축·ISA에는 담을 수 없습니다.');
    if (r.tr) lines.push('이름에 TR이 붙어 배당을 나눠 주지 않고 자동으로 다시 투자합니다.');
    return '<ul class="easy">' + lines.map((l) => `<li>${l}</li>`).join('') + '</ul>';
  }

  function similar(r) {
    return D.etfs.filter((e) => e.t !== r.t).map((e) => ({ e, o: Score.overlap(r, e) })).filter((x) => x.o.n >= 3).sort((a, b) => b.o.n - a.o.n || (b.o.w || 0) - (a.o.w || 0)).slice(0, 4);
  }
  const flowTxt = (v) => (v == null ? '-' : `<span class="${cls(v)}">${v > 0 ? '+' : ''}${v.toLocaleString('ko-KR')}억</span>`);

  function detail(t) {
    const rows = Score.rank(D.etfs, T.themes, weights());
    const r = rows.find((x) => x.t === t); if (!r) return;
    const th = T.themes.find((x) => x.id === r.theme) || {};
    const link = r.mk === 'KR' ? `https://m.stock.naver.com/domestic/stock/${r.t}/total` : `https://finance.yahoo.com/quote/${r.t}`;
    const kv = [
      ['전체 순위', `${r.rank}위 / ${rows.length}개 (${r.score?.toFixed(1)}점)`],
      ['분야', esc(r.themeName)], ['운용사', esc(r.issuer || '자료 없음')], ['상장', esc(r.inception || r.from || '자료 없음')],
      ['기록 길이', r.years == null ? '자료 없음' : r.years + '년'],
      ['최근 1·3·6개월', `${pcs(r.r1m)} · ${pcs(r.r3m)} · ${pcs(r.r6m)}`],
      ['1년 수익', pcs(r.cagr1)], ['3년 연평균', pcs(r.cagr3)], ['5년 연평균', pcs(r.cagr5)], ['10년 연평균', pcs(r.cagr10)],
      ['흔들림(1년 기준)', r.vol == null ? '자료 없음' : (r.vol * 100).toFixed(0) + '%'], ['가장 크게 빠진 폭', r.mdd == null ? '자료 없음' : `<span class="down">${(r.mdd * 100).toFixed(0)}%</span>`],
      ['1년 보수', fee(r.fee)], ['크기', money(r.aumUsd)], ['하루 거래 대금', r.adv == null ? '자료 없음' : money(r.adv)]
    ];
    if (r.mk === 'KR') {
      kv.push(['추적 오차', r.te == null ? '자료 없음' : r.te + '% <small class="muted">(지수를 얼마나 못 따라갔나, 작을수록 좋음)</small>']);
      kv.push(['괴리율', r.dev == null ? '자료 없음' : r.dev + '% <small class="muted">(+면 실제 가치보다 비싸게 거래 중)</small>']);
      if (r.flow) kv.push(['돈 들어오고 나간 양', `1개월 ${flowTxt(r.flow.m1)} · 3개월 ${flowTxt(r.flow.m3)} · 1년 ${flowTxt(r.flow.y1)}`]);
    }
    const kvh = kv.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
    const parts = Score.PARTS.map(([k, n]) => `<tr><td>${n}</td><td>${r.parts[k] == null ? '-' : Math.round(r.parts[k]) + '점'} <small class="muted">${partWhy(k, r, th)}</small></td></tr>`).join('');
    const hold = r.hold && r.hold.length ? '<ol class="hold">' + r.hold.map((h) => `<li>${esc(h[1])}${h[2] != null ? ` <small class="muted">${h[2].toFixed(1)}%</small>` : ''}</li>`).join('') + `</ol>${r.top10w != null ? `<p class="small muted">상위 10종목 합 ${r.top10w}%</p>` : '<p class="small muted">해외 종목 비중은 네이버 자료에 없어 이름만 보입니다.</p>'}` : '<p class="muted">자료 없음</p>';
    const sim = similar(r);
    const simh = sim.length ? '<ul class="small">' + sim.map((x) => `<li><b>${esc(x.e.n)}</b> <span class="tk">${esc(x.e.t)}</span> — 상위 10 중 ${x.o.n}개 같음${x.o.w != null ? ` (겹치는 비중 ${x.o.w}%)` : ''}</li>`).join('') + '</ul><p class="small muted">함께 사면 같은 회사를 두 번 사는 셈입니다.</p>' : '<p class="small muted">상위 10종목이 3개 이상 겹치는 ETF가 없습니다.</p>';
    const dc = r.m && r.m.length > 13 ? Score.dca(r.m, Math.min(60, r.m.length - 1)) : null;
    const dch = dc ? `<p>최근 <b>${Math.round(dc.months / 12 * 10) / 10}년</b> 동안 매달 같은 돈을 넣었다면 ${pcs(dc.dca)}, 처음에 한 번에 넣었다면 ${pcs(dc.lump)}입니다. 매달 넣는 동안 가장 크게 손해 본 때는 <span class="down">${(dc.worst * 100).toFixed(0)}%</span>였습니다.</p><p class="small muted">오르기만 한 시기엔 한 번에 넣은 쪽이, 빠졌다 오른 시기엔 나눠 넣은 쪽이 보통 유리합니다. 나눠 넣으면 마음이 덜 흔들립니다.</p>` : '<p class="muted small">기록이 1년보다 짧아 계산하지 않았습니다.</p>';
    const inBk = st.bk.some((x) => x.t === r.t);
    $('#sheetIn').innerHTML = `<button class="btn close" id="closeS">닫기</button>
      <h2>${esc(r.n)}</h2><p class="muted small">${esc(r.t)} · ${r.mk === 'US' ? '미국 상장(해외 주식 계좌로 삼, 달러 기준)' : '국내 상장(원화 기준)'}</p>
      <button class="btn primary" id="addBk" ${inBk ? 'disabled' : ''}>${inBk ? '🧺 비교 바구니에 있음' : '🧺 비교 바구니에 담기'}</button>
      <h3>💰 배당 — 오래 들고 있으면</h3>${divBlock(r)}
      <h3>점수 나눠 보기</h3><table class="kv">${parts}</table>
      <h3>숫자</h3><table class="kv">${kvh}</table>
      <h3>📅 나눠 사기 시험(지난 기록)</h3>${dch}
      <h3>상위 10종목</h3>${hold}
      <h3>🔁 많이 겹치는 ETF</h3>${simh}
      <h3>이 분야가 10년 동안 클 이유</h3><p>${esc(th.why || '')}</p>
      <h3>위험</h3><p>${esc(th.risk || '')}</p>
      ${r.notes.length ? `<p class="warn">⚠ ${r.notes.map(esc).join(' · ')}</p>` : ''}
      <p class="small"><a href="${link}" target="_blank" rel="noopener">시세 보기 ↗</a>${r.src && /^https?:/.test(r.src) ? ` · <a href="${esc(r.src.split(' ')[0])}" target="_blank" rel="noopener">자료 출처 ↗</a>` : ''}</p>
      <p class="muted small">지난 수익은 앞으로의 수익을 약속하지 않습니다. 국내 상장은 원화, 미국 상장은 달러 기준이라 환율 움직임은 따로입니다.</p>`;
    $('#sheet').hidden = false;
    $('#closeS').onclick = () => ($('#sheet').hidden = true);
    $('#addBk').onclick = () => { if (!st.bk.some((x) => x.t === r.t)) { st.bk.push({ t: r.t, w: 10 }); store.set('basket', st.bk); } $('#addBk').textContent = '🧺 담았습니다 — 비교 탭에서 보세요'; $('#addBk').disabled = true; };
  }
  function partWhy(k, r, th) {
    if (k === 'grow') return `분야 성장 ${th.growth ?? '-'}/5`;
    if (k === 'stable') return `분야 안정 ${th.stable ?? '-'}/5 + 덜 흔들림·덜 빠짐`;
    if (k === 'perf') return '흔들림 대비 오른 정도(5년, 없으면 3년)';
    if (k === 'cost') return '보수 낮음·크기·거래 많음·오래됨';
    return '데이터센터와 바로 이어지는 정도';
  }

  function drawMap() {
    const board = Score.themeBoard(T.themes, D.etfs);
    const chain = [['chips', '칩'], ['memory', '메모리'], ['network', '네트워크'], ['cooling', '냉각'], ['power', '전력 설비'], ['utility', '전기 공급'], ['nuclear', '원자력'], ['reit', '건물(리츠)'], ['cloud', '클라우드']];
    $('#chain').innerHTML = '<p class="small muted">데이터센터 한 곳이 돌아가는 순서</p><div class="chain">' + chain.map(([id, n]) => { const t = T.themes.find((x) => x.id === id) || {}; return `<div class="node"><b>${n}</b>성장 ${stars(t.growth || 0)}<br>안정 ${stars(t.stable || 0)}</div>`; }).join('') + '</div>';
    const keyRows = KEY_CO.map(([sym, nm, what]) => {
      const has = D.etfs.map((e) => ({ e, h: (e.hold || []).find((h) => h[0] === sym) })).filter((x) => x.h).sort((a, b) => (b.h[2] ?? 0) - (a.h[2] ?? 0));
      return `<tr><td><b>${esc(nm)}</b> <span class="tk">${sym}</span><br><small class="muted">${esc(what)}</small></td><td>${has.length ? has.slice(0, 3).map((x) => `${esc(x.e.t)}${x.h[2] != null ? ` <small class="muted">${x.h[2].toFixed(1)}%</small>` : ''}`).join(', ') + (has.length > 3 ? ` <small class="muted">외 ${has.length - 3}개</small>` : '') : '<span class="muted">상위 10에 담은 ETF 없음</span>'}</td></tr>`;
    }).join('');
    $('#keyCo').innerHTML = `<h2>핵심 회사 12곳 — 많이 담은 ETF</h2><p class="small muted">ETF 상위 10종목 기준. 여러 ETF에 같은 회사가 들어 있으면 ETF를 여러 개 사도 나눠 산 효과가 적습니다.</p><table class="kv">${keyRows}</table>`;
    $('#mapList').innerHTML = board.map((t, i) => `<div class="card theme ${i === 0 ? 'best' : ''}">
      <h2>${i + 1}. ${esc(t.name)} <small class="muted">${t.both}점 · ${esc((G.find((g) => g.id === t.group) || {}).name || '')}</small></h2>
      <div>성장 힘 ${stars(t.growth)} · 10년 안정 ${stars(t.stable)} · 데이터센터 관련도 ${t.dc}</div>
      <p><b>왜:</b> ${esc(t.why)}</p><p><b>위험:</b> ${esc(t.risk)}</p>
      ${t.count ? `<button class="chip" data-go="${esc(t.id)}">이 분야 ETF ${t.count}개 보기 →</button>` : '<span class="muted small">이 분야만 담은 ETF는 목록에 없음</span>'}
    </div>`).join('');
    $('#mapList').onclick = (e) => { const b = e.target.closest('[data-go]'); if (b) { st.theme = b.dataset.go; st.grp = 'all'; st.mk = 'all'; showTab('rank'); } };
  }

  // 🧺 비교·바구니
  function drawBasket(keepRows) {
    $('#bkOpts').innerHTML = D.etfs.map((e) => `<option value="${esc(e.t)}">${esc(e.n)}</option>`).join('');
    const its = st.bk.map((x) => ({ ...x, e: byT(x.t) })).filter((x) => x.e);
    const W = its.reduce((s, x) => s + (+x.w || 0), 0) || 1;
    if (keepRows === true) document.querySelectorAll('#bkRows .pct').forEach((el, i) => { if (its[i]) el.textContent = Math.round((+its[i].w || 0) / W * 100) + '%'; });
    else $('#bkRows').innerHTML = its.length ? its.map((x, i) => `<div class="bkrow"><span class="nm">${esc(x.e.n)} <span class="tk">${esc(x.t)}</span></span><input type="number" min="0" max="100" step="5" value="${x.w}" data-i="${i}" aria-label="비중"><span class="muted small pct">${Math.round((+x.w || 0) / W * 100)}%</span><button class="btn x" data-del="${i}" aria-label="빼기">✕</button></div>`).join('') : '<p class="muted">담은 ETF가 없습니다. 위에서 찾아 넣거나 예시 버튼을 누르세요.</p>';
    if (!its.length) { $('#bkOut').innerHTML = ''; return; }
    const head = ['ETF', '1개월', '3개월', '6개월', '1년', '3년 연평균', '5년 연평균', '최대 하락', '흔들림', '크기', '보수', '배당', '상위10 비중'];
    const body = its.map((x) => { const e = x.e; return `<tr><td><b>${esc(e.t)}</b>${e.years != null && e.years < 3 ? ' <span class="tag new">신생</span>' : ''}</td><td>${pcs(e.r1m)}</td><td>${pcs(e.r3m)}</td><td>${pcs(e.r6m)}</td><td>${pcs(e.cagr1)}</td><td>${pcs(e.cagr3)}</td><td>${pcs(e.cagr5)}</td><td class="down">${e.mdd == null ? '-' : (e.mdd * 100).toFixed(0) + '%'}</td><td>${e.vol == null ? '-' : (e.vol * 100).toFixed(0) + '%'}</td><td>${money(e.aumUsd)}</td><td>${fee(e.fee)}</td><td>${dy(e)}</td><td>${e.top10w == null ? '-' : e.top10w + '%'}</td></tr>`; }).join('');
    const wavg = (f) => { let s = 0, w = 0; for (const x of its) { const v = f(x.e); if (v != null) { s += v * x.w; w += +x.w; } } return w ? s / w : null; };
    const bFee = wavg((e) => e.fee), bDiv = wavg((e) => e.div?.y);
    const use = st.bkLong ? its.filter((x) => x.e.years != null && x.e.years >= 3) : its;
    const ser = Score.basketSeries(use.map((x) => ({ e: x.e, w: +x.w })));
    const ss = ser ? Score.seriesStats(ser.m) : null;
    const dc = ser && ser.m.length > 13 ? Score.dca(ser.m, Math.min(60, ser.m.length - 1)) : null;
    const shortOnes = its.filter((x) => x.e.years != null && x.e.years < 3).map((x) => x.t);
    const past = ss ? `<p><b>${esc(ser.m0)}</b>부터 <b>${ss.years}년</b> 동안: 전체 ${pcs(ss.total)}${ss.cagr != null ? `, 연평균 ${pcs(ss.cagr)}` : ''}, 가장 크게 빠진 폭 <span class="down">${(ss.mdd * 100).toFixed(0)}%</span> <small class="muted">(해마다 1월에 처음 비중으로 다시 맞춘다고 가정)</small></p>
      ${ss.years < 3 ? `<p class="warn">⚠ 기록이 ${ss.years}년뿐입니다.${shortOnes.length && !st.bkLong ? ` 새로 나온 ${esc(shortOnes.join('·'))} 때문에 기간이 짧아졌습니다. 아래 '기록 짧은 ETF 빼고 보기'를 누르면 더 긴 기간으로 볼 수 있습니다.` : ''}</p>` : ''}
      ${dc ? `<p>📅 최근 ${Math.round(dc.months / 12 * 10) / 10}년 매달 같은 돈으로 나눠 샀다면 ${pcs(dc.dca)}, 처음에 한 번에 샀다면 ${pcs(dc.lump)}. 나눠 사는 중 가장 큰 손실 <span class="down">${(dc.worst * 100).toFixed(0)}%</span>.</p>` : ''}` : '<p class="muted">같이 계산할 수 있는 기간이 없습니다.</p>';
    const pairs = [];
    for (let i = 0; i < its.length; i++) for (let j = i + 1; j < its.length; j++) { const o = Score.overlap(its[i].e, its[j].e); if (o.n >= 2) pairs.push([its[i].t, its[j].t, o]); }
    pairs.sort((a, b) => b[2].n - a[2].n);
    const pairh = pairs.length ? '<ul class="small">' + pairs.map(([a, b, o]) => `<li><b>${esc(a)} ↔ ${esc(b)}</b>: 상위 10 중 ${o.n}개 같음${o.w != null ? ` (겹치는 비중 ${o.w}%)` : ''} — <span class="muted">${esc(o.names.slice(0, 4).join(', '))}${o.names.length > 4 ? ' 등' : ''}</span></li>`).join('') + '</ul>' : '<p class="small muted">상위 10종목이 2개 이상 겹치는 짝이 없습니다.</p>';
    const look = KEY_CO.map(([sym, nm]) => { let s = 0, known = true; for (const x of its) { const h = (x.e.hold || []).find((hh) => hh[0] === sym); if (h) { if (h[2] == null) known = false; else s += (x.w / W) * h[2]; } } return [nm, sym, s, known]; }).filter((x) => x[2] > 0 || !x[3]).sort((a, b) => b[2] - a[2]);
    const lookh = look.length ? '<table class="kv">' + look.map(([nm, sym, s, known]) => `<tr><td>${esc(nm)} <span class="tk">${sym}</span></td><td>약 ${s.toFixed(1)}%${known ? '' : ' <small class="muted">+ 국내 ETF 몫(비중 모름)</small>'}</td></tr>`).join('') + '</table><p class="small muted">상위 10종목만 보고 더한 값이라 실제보다 조금 적을 수 있습니다.</p>' : '<p class="small muted">핵심 회사 12곳이 상위 10에 없습니다.</p>';
    $('#bkOut').innerHTML = `<div class="card"><h2>한눈에 비교</h2><div class="scroll"><table class="cmp"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div><p class="small muted">옆으로 밀어서 보세요. 신생 = 상장 3년 미만이라 3·5년 숫자가 없습니다.</p></div>
      <div class="card"><h2>바구니로 합치면</h2>
        <table class="kv"><tr><td>1년 보수(비중대로)</td><td>${bFee == null ? '-' : bFee.toFixed(2) + '%'}</td></tr><tr><td>1년 배당(비중대로)</td><td>${bDiv == null ? '-' : bDiv.toFixed(2) + '% — 1,000만 원이면 1년 약 ' + (bDiv * 10).toFixed(1) + '만 원(세전)'}</td></tr></table>
        <h3>지난 기록으로 계산</h3>${past}
        <label class="chk"><input type="checkbox" id="bkLong" ${st.bkLong ? 'checked' : ''}> 기록 짧은 ETF(3년 미만) 빼고 보기</label>
        <p class="small muted">국내 상장(원화)과 미국 상장(달러)을 섞으면 환율은 빠진 계산입니다. 공부용 계산이며 추천이 아닙니다.</p></div>
      <div class="card"><h2>🔁 겹치는 짝</h2>${pairh}</div>
      <div class="card"><h2>핵심 회사에 실제로 들어가는 비중</h2>${lookh}</div>`;
    $('#bkLong').onchange = (e) => { st.bkLong = e.target.checked; drawBasket(); };
  }
  function setBasket(list) { st.bk = list.map(([t, w]) => ({ t, w })); store.set('basket', st.bk); if (D) drawBasket(); }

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

  const REVIEW = [
    ['더한 15개', 'ROBT · AIS · XSD · FTXL · IFRA · POW · QQQM · FTEC · IYW · IGV · CIBR · HACK · BUG · IHAK · ARKQ — 야후에서 모두 실제 상장 확인'],
    ['이미 있던 30개', 'AIQ·BOTZ·THNQ·CHAT·WTAI·ARTY·IGPT·AIPO·SMH·SOXX·SOXQ·PSI·RACK·DTCR·IDGT·SRVR·SKYY·CLOU·WCLD·GRID·POWR·PAVE·XLU·VPU·NLR·URA·URNM·QQQ·VGT·XLK'],
    ['두 번 적힘', 'SOXQ가 13번·17번에 두 번 있음'],
    ['같은 ETF', 'VPN은 2024년 4월 1일 DTCR로 이름만 바뀐 같은 ETF(미국 옵션청산소 안내) — 하나로 셈'],
    ['순위에서 뺌', 'USD(2배)·SOXL(3배)·SOXS(3배 반대) — 매일 배수를 다시 맞춰 오래 들면 지수와 크게 어긋남'],
    ['이름 바뀜', 'HACK은 운용사가 ETFMG → Amplify로 바뀜(Amplify Cybersecurity ETF)'],
    ['분야 다시 봄', 'ARKQ는 네트워크가 아니라 자율주행·로봇(테슬라가 가장 큼) / AIS는 메모리·반도체·냉각을 섞은 데이터센터 공급망'],
    ['확인 필요', 'POWR·IDGT는 예전 펀드를 바꿔 만든 것으로 보여 오래된 가격 기록이 지금 전략과 다를 수 있음'],
    ['맞는 말', 'RACK 상장일 2026-06-01(야후) — 3·5년 기록이 없어 같은 기준으로 비교하면 안 됨'],
    ['결과', '50줄 → 같은 것 2개 빼면 48개 → 레버리지 3개 빼고 45개를 순위에 넣음(국내 ETF 25개 포함 전체 76개)']
  ];
  const CHECK = [
    ['세금', '어디에 상장됐는지, 어떤 계좌인지에 따라 세금이 다름(위 표)', '설명·상세에 넣음'],
    ['배당 다시 사기', '앱의 수익은 배당으로 다시 샀다고 본 수익. 배당을 써 버리면 덜 오름. 국내 TR ETF는 자동으로 다시 투자', '상세 💰에 넣음'],
    ['배당 얼마나 주는지', '1년 배당률·주는 달·5년 배당 변화·1,000만 원 기준 금액', '카드·상세·정렬에 넣음'],
    ['환율', '미국 상장은 달러, 국내 상장 해외 ETF도 대부분 달러 값에 따라 움직임. 이름에 (H)가 있으면 환율 영향을 줄임', '안내만'],
    ['숨은 비용', '보수 말고도 실제 가치와 거래 가격 차이(괴리율)·지수 못 따라감(추적 오차)', '국내 ETF 상세에 넣음'],
    ['너무 작은 ETF', '크기가 작으면 거래가 적고 문을 닫을 수도 있음(국내는 순자산 50억 원 미만이 이어지면 상장폐지 대상)', '크기·거래 대금 표시, 점수에 반영'],
    ['겹침', 'ETF 여러 개를 사도 안에 같은 회사가 많으면 나눠 산 효과가 적음', '상세 🔁·비교 탭에 넣음'],
    ['신생 ETF', '3년 미만은 3·5년 숫자가 없어 같은 기준으로 비교 못 함', '신생 표시·3년 이상만 보기'],
    ['레버리지', '2배·3배·반대 ETF는 장투에 맞지 않음', '목록에서 뺌'],
    ['나눠 사기', '매달 같은 돈 vs 한 번에 — 지난 기록으로 시험', '상세·비교 탭에 넣음'],
    ['비중 다시 맞추기', '1년에 한 번 처음 비중으로 맞추면 한쪽 쏠림을 막음', '바구니 계산에 반영'],
    ['건강보험', '배당 등 금융소득이 1년 2,000만 원 넘으면 종합과세·피부양자 자격 문제', '안내만']
  ];

  function drawInfo() {
    $('#infoBody').innerHTML = `<h2>점수 매기는 법</h2>
      <p>ETF마다 5가지를 0~100점으로 매기고, 고른 기준의 비중대로 합칩니다.</p>
      <table class="kv">
        <tr><td>성장 힘</td><td>담고 있는 분야의 10년 성장 힘(1~5). 국제에너지기구·가트너·델오로 등 숫자 바탕.</td></tr>
        <tr><td>10년 안정성</td><td>분야 안정성 절반 + 이 ETF가 덜 흔들리고 덜 빠진 정도 절반.</td></tr>
        <tr><td>지난 성적</td><td>흔들림 대비 오른 정도(5년, 없으면 3년). 3년보다 짧으면 40점.</td></tr>
        <tr><td>비용·크기</td><td>1년 보수가 낮을수록, 크기가 클수록, 거래가 많을수록, 오래될수록 높음.</td></tr>
        <tr><td>데이터센터 관련도</td><td>데이터센터와 바로 이어지는 정도(전력 설비·칩·네트워크·냉각·리츠 100).</td></tr>
      </table>
      <h3>지금 조사 결론(2026-12-16)</h3>
      <p>10년 동안 <b>안정성과 성장 힘이 함께 큰 곳은 전력망·전력 설비</b>로 나왔습니다. <b>성장 힘만 보면 AI 반도체·네트워크·냉각</b>이 가장 크지만 몇 년마다 크게 흔들립니다.</p>

      <h3>💰 장투 세금 한눈에 (일반 계좌)</h3>
      <table class="kv">
        <tr><td>국내 상장 해외 ETF<br><small class="muted">예: 미국나스닥100</small></td><td>분배금(배당)과 팔아서 남긴 돈 모두 <b>15.4%</b>, 공제 없음</td></tr>
        <tr><td>국내 상장 국내 주식 ETF<br><small class="muted">예: KODEX 반도체</small></td><td>팔아서 남긴 돈 <b>세금 없음</b>, 분배금만 15.4%</td></tr>
        <tr><td>미국 상장 ETF<br><small class="muted">예: SMH·QQQM</small></td><td>배당은 미국에서 <b>15%</b> 떼고 입금. 팔아서 남긴 돈은 1년 <b>250만 원</b> 넘는 부분에 <b>22%</b>(5월 직접 신고)</td></tr>
        <tr><td>연금저축·ISA</td><td><b>국내 상장 ETF만</b> 담을 수 있음. 세금을 미루거나 줄여 장투에 유리</td></tr>
        <tr><td>금융소득 2,000만 원 초과</td><td>배당 등이 1년 2,000만 원 넘으면 다른 소득과 합쳐 세금(종합과세)</td></tr>
      </table>
      <p class="muted small">운용사·언론 안내(KB자산운용·삼일PwC 등, 2026년) 기준. 세법은 바뀔 수 있으니 실제로 살 때는 증권사 안내를 확인하세요.</p>

      <h3>✅ 장투하며 빠지기 쉬운 것 점검표</h3>
      <table class="kv">${CHECK.map(([a, b, c]) => `<tr><td><b>${a}</b></td><td>${b}<br><small class="ok">→ ${c}</small></td></tr>`).join('')}</table>

      <h3>📝 붙여넣은 ETF 50개 검토 결과(12-16)</h3>
      <table class="kv">${REVIEW.map(([a, b]) => `<tr><td>${a}</td><td>${esc(b)}</td></tr>`).join('')}</table>
      <p class="small muted">붙여넣은 글의 '포트폴리오 예시'는 비교 탭의 '붙여넣은 예시' 버튼으로 지난 기록을 볼 수 있습니다. 추천이 아니라 공부용 계산입니다.</p>

      <h3>꼭 알아 둘 것</h3>
      <ul class="small"><li>공부용 도구이며 매수·매도 추천이 아닙니다.</li><li>국내 테마 ETF는 몇 종목에 몰린 경우가 많아 크게 흔들릴 수 있습니다.</li><li>분야 점수(성장·안정 1~5)는 조사로 정한 공부용 기준이라 틀릴 수 있습니다.</li></ul>
      <h3>앱 정보</h3><p>v${VERSION} · 가격 자료 ${esc(new Date(D.built).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }))} · ETF ${D.etfs.length}개${D.missing && D.missing.length ? ` (가격 못 받음 ${esc(D.missing.join(', '))})` : ''}${D.stale && D.stale.length ? ` (이번에 못 받아 전 자료 유지: ${esc(D.stale.join(', '))})` : ''}</p><p class="small muted">자료는 매일 아침 7시 30분, 평일 오후 4시 30분에 저절로 새로 받습니다(깃허브가 돌림).</p>
      ${window.updButton ? window.updButton(VERSION) : ''}`;
  }

  function showTab(k) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === k));
    ['rank', 'map', 'bk', 'mine', 'info'].forEach((x) => ($('#tab-' + x).hidden = x !== k));
    if (!D) return; // 자료를 다 받으면 고른 탭을 그림
    ({ rank: drawRank, map: drawMap, bk: drawBasket, mine: drawMine, info: drawInfo })[k]();
    window.scrollTo(0, 0);
  }

  document.querySelector('.tabs').onclick = (e) => { const b = e.target.closest('.tab'); if (b) showTab(b.dataset.tab); };
  $('#list').onclick = (e) => { const b = e.target.closest('.etf'); if (b) detail(b.dataset.t); };
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') $('#sheet').hidden = true; };
  $('#q').oninput = (e) => { st.q = e.target.value; if (D) drawRank(); };
  $('#bkPaste').onclick = () => setBasket(PASTE_BASKET);
  $('#bkFirst').onclick = () => setBasket(PASTE_FIRST6);
  $('#bkClear').onclick = () => setBasket([]);
  $('#bkAdd').onclick = () => { if (!D) return; const v = $('#bkIn').value.trim().toUpperCase(); const e = D.etfs.find((x) => x.t.toUpperCase() === v || x.n.toUpperCase() === v); if (!e) { $('#bkIn').value = ''; $('#bkIn').placeholder = '목록에 없는 코드입니다'; return; } if (!st.bk.some((x) => x.t === e.t)) st.bk.push({ t: e.t, w: 10 }); store.set('basket', st.bk); $('#bkIn').value = ''; drawBasket(); };
  $('#bkRows').oninput = (e) => { const i = e.target.dataset.i; if (i == null) return; st.bk[i].w = Math.max(0, +e.target.value || 0); store.set('basket', st.bk); clearTimeout(drawBasket.t); drawBasket.t = setTimeout(() => drawBasket(true), 300); };
  $('#bkRows').onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) { st.bk.splice(+b.dataset.del, 1); store.set('basket', st.bk); drawBasket(); } };
  $('#ver').textContent = 'v' + VERSION;

  // 받는 중(0.4초 넘을 때만)·실패 안내: 어느 탭에 있어도 보이게 맨 위에
  const note = document.createElement('div'); note.className = 'card'; note.textContent = 'ETF 자료를 받는 중…';
  const slow = setTimeout(() => $('main').prepend(note), 400);
  load().then(() => { clearTimeout(slow); note.remove(); showTab($('.tab.on').dataset.tab); }).catch((e) => {
    clearTimeout(slow); $('main').prepend(note);
    note.innerHTML = `ETF 자료를 받지 못했습니다(${esc(e instanceof SyntaxError ? '받은 자료가 깨졌어요' : e.message)}).<button class="btn block" onclick="location.reload()">다시 불러오기</button>`;
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
