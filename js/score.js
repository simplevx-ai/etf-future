// ETF 10년 점수 계산 — 앱과 시험(node)에서 같이 쓴다. 공부용 기준이며 매수 추천이 아니다.
// 점수 5가지(각 0~100): 성장 힘·10년 안정성·지난 성적·비용과 크기·AI 데이터센터 관련도.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Score = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PRESETS = {
    balance: { name: '균형', w: { grow: 25, stable: 30, perf: 20, cost: 15, dc: 10 } },
    safe: { name: '안정 먼저', w: { grow: 15, stable: 45, perf: 15, cost: 20, dc: 5 } },
    growth: { name: '성장 먼저', w: { grow: 40, stable: 15, perf: 25, cost: 10, dc: 10 } },
    dc: { name: '데이터센터 집중', w: { grow: 25, stable: 20, perf: 15, cost: 10, dc: 30 } }
  };
  const PARTS = [
    ['grow', '성장 힘'], ['stable', '10년 안정성'], ['perf', '지난 성적'], ['cost', '비용·크기'], ['dc', '데이터센터 관련도']
  ];

  // 여러 ETF 안에서의 순위를 0~100으로(값이 없으면 null). up=true면 클수록 좋음.
  function pct(list, get, up) {
    const vals = list.map(get).filter((v) => v != null && isFinite(v)).sort((a, b) => a - b);
    return (e) => {
      const v = get(e);
      if (v == null || !isFinite(v) || vals.length < 2) return null;
      let lo = 0; while (lo < vals.length && vals[lo] < v) lo++;
      let hi = lo; while (hi < vals.length && vals[hi] === v) hi++;
      const p = ((lo + hi - 1) / 2) / (vals.length - 1) * 100;
      return up ? p : 100 - p;
    };
  }
  const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const lvl = (n) => (n == null ? null : ((n - 1) / 4) * 100); // 1~5 → 0~100

  // 지난 성적 = 흔들림 대비 오른 정도(5년 우선, 없으면 3년). 기록이 3년보다 짧으면 null.
  function riskRet(e) {
    const r = e.cagr5 != null ? e.cagr5 : e.cagr3;
    if (r == null || !e.vol) return null;
    return r / e.vol;
  }

  function rank(etfs, themes, weights) {
    const T = {}; for (const t of themes) T[t.id] = t;
    const pVol = pct(etfs, (e) => e.vol, false);
    const pMdd = pct(etfs, (e) => e.mdd, true); // mdd는 음수(-0.35) → 클수록(덜 빠짐) 좋음
    const pRR = pct(etfs, riskRet, true);
    const pFee = pct(etfs, (e) => e.fee, false);
    const pAum = pct(etfs, (e) => (e.aumUsd ? Math.log10(e.aumUsd) : null), true);
    const pAge = pct(etfs, (e) => e.years, true);
    const pAdv = pct(etfs, (e) => (e.adv ? Math.log10(e.adv) : null), true);
    const W = weights || PRESETS.balance.w;
    const sumW = PARTS.reduce((s, [k]) => s + (W[k] || 0), 0) || 1;

    const rows = etfs.map((e) => {
      const t = T[e.theme] || {};
      const notes = [];
      const s = {};
      s.grow = lvl(t.growth);
      const mv = avg([pVol(e), pMdd(e)]);
      s.stable = mv == null ? lvl(t.stable) : 0.5 * lvl(t.stable) + 0.5 * mv;
      s.perf = pRR(e);
      if (s.perf == null) { s.perf = 40; notes.push('기록이 3년보다 짧아 지난 성적은 낮게(40) 둠'); }
      // 비용·크기 = 보수 낮음 45% + 크기 30% + 거래 많음 15% + 상장 기간 10%(없는 칸은 빼고 나눔)
      const cp = [[pFee(e), 0.45], [pAum(e), 0.3], [pAdv(e), 0.15], [pAge(e), 0.1]].filter(([v]) => v != null);
      const cw = cp.reduce((x, [, w]) => x + w, 0);
      s.cost = cw ? cp.reduce((x, [v, w]) => x + v * w, 0) / cw : null;
      s.dc = t.dc == null ? null : t.dc;
      if (e.top10w != null && e.top10w >= 70) notes.push(`상위 10종목이 ${Math.round(e.top10w)}% — 쏠림 큼`);
      if (e.caution) notes.push(e.caution);
      if (e.years != null && e.years < 3) notes.push(`상장 ${e.years.toFixed(1)}년 — 기록 짧음`);
      let total = 0, used = 0;
      for (const [k] of PARTS) { if (s[k] != null) { total += s[k] * (W[k] || 0); used += W[k] || 0; } }
      const score = used ? total / used : null;
      return { ...e, themeName: t.name || e.theme, parts: s, score: score == null ? null : Math.round(score * 10) / 10, notes, weightUsed: used / sumW };
    });
    rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    rows.forEach((r, i) => (r.rank = i + 1));
    return rows;
  }

  // 분야 점수(분야 지도용): 성장·안정을 같은 비중으로.
  function themeBoard(themes, etfs) {
    return themes.map((t) => ({
      ...t,
      both: Math.round(((lvl(t.growth) + lvl(t.stable)) / 2) * 10) / 10,
      count: etfs.filter((e) => e.theme === t.id).length
    })).sort((a, b) => b.both - a.both || b.stable - a.stable);
  }

  // 두 ETF의 상위 10종목 겹침: 겹치는 회사 수와(둘 다 비중이 있으면) 겹치는 비중 합
  function overlap(a, b) {
    const B = new Map((b.hold || []).map((h) => [h[0], h[2]]));
    const common = (a.hold || []).filter((h) => B.has(h[0]));
    const wOk = common.length && common.every((h) => h[2] != null && B.get(h[0]) != null);
    return { n: common.length, names: common.map((h) => h[1]), w: wOk ? Math.round(common.reduce((s, h) => s + Math.min(h[2], B.get(h[0])), 0) * 10) / 10 : null };
  }
  const ym = (s, k) => { const [y, m] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`; };
  const mIdx = (s) => { const [y, m] = s.split('-').map(Number); return y * 12 + m - 1; };
  // 바구니(여러 ETF를 비중대로)의 월별 값. 모두 가격이 있는 달부터, 해마다 처음 비중으로 다시 맞춤(1월).
  function basketSeries(items) {
    const its = items.filter((x) => x.e && x.e.m && x.e.m.length >= 2 && x.w > 0);
    if (!its.length) return null;
    const start = Math.max(...its.map((x) => mIdx(x.e.m0)));
    const end = Math.min(...its.map((x) => mIdx(x.e.m0) + x.e.m.length - 1));
    if (end - start < 1) return null;
    const W = its.reduce((s, x) => s + x.w, 0);
    let val = 1, hold = its.map((x) => x.w / W); const out = [1];
    for (let t = start + 1; t <= end; t++) {
      let nv = 0; hold = hold.map((h, i) => { const e = its[i].e, o = mIdx(e.m0); const g = e.m[t - o] / e.m[t - 1 - o]; const v = h * g; nv += v; return v; });
      val = nv; out.push(val);
      if (t % 12 === 0) hold = its.map((x) => (x.w / W) * val); // 1월마다 비중 다시 맞춤
    }
    return { m0: `${Math.floor(start / 12)}-${String((start % 12) + 1).padStart(2, '0')}`, m: out };
  }
  // 월별 값으로 연평균·최대 하락
  function seriesStats(m) {
    if (!m || m.length < 2) return null;
    const yrs = (m.length - 1) / 12;
    let peak = m[0], mdd = 0; for (const v of m) { peak = Math.max(peak, v); mdd = Math.min(mdd, v / peak - 1); }
    return { years: Math.round(yrs * 10) / 10, total: m[m.length - 1] / m[0] - 1, cagr: yrs >= 1 ? Math.pow(m[m.length - 1] / m[0], 1 / yrs) - 1 : null, mdd };
  }
  // 분할매수(매달 같은 돈) vs 한 번에(처음에 같은 총액). months: 최근 몇 달(없으면 전체)
  function dca(m, months) {
    if (!m || m.length < 3) return null;
    const s = months && m.length > months + 1 ? m.slice(m.length - months - 1) : m;
    const k = s.length - 1; // 매달 1씩 k번 넣음(마지막 달은 평가만)
    let units = 0, worst = 0;
    for (let i = 0; i < k; i++) { units += 1 / s[i]; const val = units * s[i + 1], put = i + 1; worst = Math.min(worst, val / put - 1); }
    const put = k, dcaVal = units * s[k];
    const lump = (s[k] / s[0]) * put;
    return { months: k, put, dca: dcaVal / put - 1, lump: lump / put - 1, worst };
  }

  return { PRESETS, PARTS, rank, themeBoard, pct, riskRet, overlap, basketSeries, seriesStats, dca, ym };
});
