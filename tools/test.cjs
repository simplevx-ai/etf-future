// 자체 시험: node tools/test.cjs
const assert = require('assert');
const path = require('path');
const S = require('../js/score.js');
const D = require('../data/etfs.json');
const T = require('../data/themes.json').themes;
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

ok('자료 61개 이상, 가격 못 받은 것 없음', () => { assert(D.etfs.length >= 61); assert.strictEqual(D.missing.length, 0); });
ok('모든 ETF 분야가 themes.json에 있음', () => { const ids = new Set(T.map((t) => t.id)); for (const e of D.etfs) assert(ids.has(e.theme), e.t); });
ok('점수는 0~100, 순위는 1부터 차례로', () => {
  for (const k of Object.keys(S.PRESETS)) {
    const r = S.rank(D.etfs, T, S.PRESETS[k].w);
    r.forEach((x, i) => { assert.strictEqual(x.rank, i + 1); assert(x.score >= 0 && x.score <= 100, x.t); });
  }
});
ok('비중을 바꾸면 순위가 바뀜(성장만 vs 안정만)', () => {
  const g = S.rank(D.etfs, T, { grow: 100, stable: 0, perf: 0, cost: 0, dc: 0 })[0];
  const s = S.rank(D.etfs, T, { grow: 0, stable: 100, perf: 0, cost: 0, dc: 0 })[0];
  assert.notStrictEqual(g.t, s.t);
});
ok('기록 3년 미만은 지난 성적 40점 + 안내', () => {
  const r = S.rank(D.etfs, T).find((x) => x.years != null && x.years < 3);
  assert(r && r.parts.perf === 40 && r.notes.some((m) => m.includes('기록')));
});
ok('76개·배당·상위 10종목 자료가 다 있음', () => {
  assert(D.etfs.length >= 76);
  for (const e of D.etfs) { assert(e.div && e.div.y != null, 'div ' + e.t); assert(e.hold.length >= 5, 'hold ' + e.t); assert(e.m.length >= 2, 'm ' + e.t); }
  for (const t of ['USD', 'SOXL', 'SOXS', 'VPN']) assert(!D.etfs.some((e) => e.t === t), t + ' 빠져야 함');
});
ok('겹침: SMH·SOXX는 많이, QQQ·XLU는 거의 없음', () => {
  const g = (t) => D.etfs.find((e) => e.t === t);
  assert(S.overlap(g('SMH'), g('SOXX')).n >= 5);
  assert(S.overlap(g('QQQ'), g('XLU')).n <= 1);
});
ok('분할매수: 오르기만 하면 한 번에 산 쪽이 더 큼, 같은 값이면 둘 다 0', () => {
  const up = Array.from({ length: 25 }, (_, i) => 100 * Math.pow(1.01, i));
  const d = S.dca(up); assert(d.lump > d.dca && d.dca > 0);
  const flat = S.dca(Array(25).fill(100)); assert(Math.abs(flat.dca) < 1e-9 && Math.abs(flat.lump) < 1e-9);
});
ok('바구니: 같은 ETF 둘을 섞으면 그 ETF와 같은 결과', () => {
  const e = D.etfs.find((x) => x.t === 'QQQ');
  const b = S.basketSeries([{ e, w: 50 }, { e, w: 50 }]);
  const a = S.seriesStats(b.m), c = S.seriesStats(e.m);
  assert(Math.abs(a.total - c.total) < 1e-9);
});
(async () => {
  const { metrics } = await import('file://' + path.join(__dirname, 'build-data.mjs').replace(/\\/g, '/'));
  const day = 86400, t0 = 1_600_000_000;
  const ts = [], px = [];
  for (let i = 0; i <= 800; i++) { ts.push(t0 + i * day); px.push(100 * Math.pow(1.1, i / 365.25)); } // 연 10% 고르게
  const m = metrics(ts, px);
  assert(Math.abs(m.cagr1 - 0.1) < 0.002, 'cagr1 ' + m.cagr1);
  assert.strictEqual(m.cagr3, null);
  assert(m.mdd === 0);
  n++; console.log('ok 연 10% 가짜 가격으로 1년 수익 10% 계산');
  console.log(`\n통과 ${n}개`);
})();
