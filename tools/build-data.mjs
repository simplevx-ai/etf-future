// ETF 자료(data/etfs.json) 만들기 — 내 PC에서 `node tools/build-data.mjs`로 돌린다(키 없음).
// - 목록: data/etf_seed.json(종목·분야·보수·크기, 확인한 출처 포함)
// - 가격: 야후 일봉 10년(배당 포함 수정 종가) → 1·3·5·10년 연평균 수익, 흔들림(연), 최대 하락
// - 국내 ETF: 네이버에서 총보수·시가총액을 다시 받아 덮어씀(더 최신)
// 못 받은 칸은 null. 숫자를 지어내지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (etf-future study app)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
    } catch (e) { /* 다시 */ }
    await sleep(1200 * (i + 1));
  }
  return null;
}
const num = (s) => { if (s == null) return null; const v = Number(String(s).replace(/[,%]/g, '')); return isFinite(v) ? v : null; };

// 일봉(배당 포함 수정 종가)으로 계산: 정확한 날짜 기준 1·3·5·10년 연평균, 흔들림(최근 5년 일간 → 1년 기준), 최대 하락(전체 기간)
export function metrics(ts, px) {
  const pts = ts.map((t, i) => [t, px[i]]).filter(([, p]) => p != null && p > 0);
  if (pts.length < 60) return null;
  const tt = pts.map(([t]) => t), P = pts.map(([, p]) => p), n = P.length;
  const DAY = 86400, YR = 365.25 * DAY;
  const years = (tt[n - 1] - tt[0]) / YR;
  const cagr = (y) => { // y년 전 그날(없으면 바로 앞 거래일) 종가와 비교
    const target = tt[n - 1] - y * YR;
    if (tt[0] > target + 7 * DAY) return null;
    let i = 0; while (i + 1 < n && tt[i + 1] <= target) i++;
    return Math.pow(P[n - 1] / P[i], 1 / y) - 1;
  };
  const start = tt[n - 1] - 5 * YR;
  const lr = []; for (let i = 1; i < n; i++) if (tt[i] >= start) lr.push(Math.log(P[i] / P[i - 1]));
  const m = lr.reduce((a, b) => a + b, 0) / lr.length;
  const vol = lr.length >= 60 ? Math.sqrt(lr.reduce((a, b) => a + (b - m) ** 2, 0) / (lr.length - 1)) * Math.sqrt(252) : null;
  let peak = P[0], mdd = 0; for (const p of P) { peak = Math.max(peak, p); mdd = Math.min(mdd, p / peak - 1); }
  const r4 = (v) => (v == null ? null : Math.round(v * 10000) / 10000);
  return { years: Math.round(years * 10) / 10, cagr1: r4(cagr(1)), cagr3: r4(cagr(3)), cagr5: r4(cagr(5)), cagr10: r4(cagr(10)), vol: r4(vol), mdd: r4(mdd), last: P[n - 1], from: new Date(tt[0] * 1000).toISOString().slice(0, 10), to: new Date(tt[n - 1] * 1000).toISOString().slice(0, 10) };
}

// 목록(seed)의 분야 이름 → 앱 분야(data/themes.json id). 담은 종목을 보고 따로 정한 것은 OVERRIDE.
const THEME = {
  'broad-tech-ai': 'broadtech', 'ai-theme': 'aisoft', 'ai-robotics': 'robot', semiconductor: 'chips', 'hbm-memory': 'memory',
  'data-center': 'reit', 'ai-power-infra': 'power', 'power-grid': 'power', infrastructure: 'infra', utilities: 'utility',
  'nuclear-uranium': 'nuclear', 'cloud-networking': 'cloud', copper: 'copper'
};
const OVERRIDE = {
  RACK: 'dcchain',   // 칩·전력·커넥터를 함께 담은 데이터센터 공급망
  '0142D0': 'cloud', // 오라클·네비우스·코어위브 = AI 클라우드(네오클라우드)
  '0173Y0': 'network' // 코히런트·시에나·루멘텀 = 광통신
};
export const themeOf = (s) => OVERRIDE[s.ticker] || THEME[s.theme] || s.theme;

async function main() {
  const seed = JSON.parse(readFileSync(join(ROOT, 'data', 'etf_seed.json'), 'utf8'));
  const fx = await get('https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?range=5d&interval=1d');
  const krw = fx?.chart?.result?.[0]?.meta?.regularMarketPrice || null;
  const out = [];
  for (const s of seed) {
    const sym = s.market === 'KR' ? `${s.ticker}.KS` : s.ticker;
    const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10y&interval=1d`);
    const r = j?.chart?.result?.[0];
    const M = r ? metrics(r.timestamp || [], r.indicators?.adjclose?.[0]?.adjclose || r.indicators?.quote?.[0]?.close || []) : null;
    let fee = num(s.expense), aum = num(s.aum), cur = s.aumCurrency || (s.market === 'KR' ? 'KRW' : 'USD'), name = s.name, issuer = s.issuer;
    if (s.market === 'KR') {
      const k = await get(`https://m.stock.naver.com/api/stock/${s.ticker}/integration`);
      const ki = k?.etfKeyIndicator;
      if (ki) { if (ki.totalFee != null) fee = num(ki.totalFee); if (ki.marketValueRaw) { aum = num(ki.marketValueRaw); cur = 'KRW'; } issuer = ki.issuerName || issuer; }
      if (k?.stockName) name = k.stockName;
      await sleep(150);
    }
    const aumUsd = aum == null ? null : cur === 'KRW' ? (krw ? aum / krw : null) : aum;
    const top5 = Array.isArray(s.top5) ? s.top5.map((h) => (typeof h === 'string' ? h : h.name || h.ticker)).filter(Boolean) : [];
    const top5w = Array.isArray(s.top5) && s.top5.every((h) => h && typeof h === 'object' && h.weight != null) ? s.top5.reduce((a, h) => a + num(h.weight), 0) : (num(s.top5w) ?? null);
    out.push({
      t: s.ticker, n: name, mk: s.market, issuer, theme: themeOf(s), fee, aum, cur, aumUsd: aumUsd == null ? null : Math.round(aumUsd),
      top5, top5w, inception: s.inception || null, src: s.source || null,
      ...(M || { years: null, cagr1: null, cagr3: null, cagr5: null, cagr10: null, vol: null, mdd: null, last: null, from: null, to: null }),
      priceCur: r?.meta?.currency || null, ok: !!M
    });
    process.stdout.write(`${M ? 'o' : 'x'} ${s.ticker}  `);
    await sleep(250);
  }
  const file = { built: new Date().toISOString(), krw, count: out.length, missing: out.filter((e) => !e.ok).map((e) => e.t), etfs: out };
  writeFileSync(join(ROOT, 'data', 'etfs.json'), JSON.stringify(file, null, 1));
  console.log(`\n저장: ${out.length}개, 가격 못 받음 ${file.missing.length}개 ${file.missing.join(',')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
