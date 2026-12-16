// ETF 자료(data/etfs.json) 만들기 — 내 PC에서 `node tools/build-data.mjs`로 돌린다(키 없음).
// 순서: (1) python -I tools/fetch_us_info.py → data/us_info.json(미국 ETF 보수·크기·상위 10종목)
//       (2) node tools/build-data.mjs
// - 목록: data/etf_seed.json(종목·분야, 확인한 출처 포함)
// - 가격: 야후 일봉 10년(배당 포함 수정 종가) → 1·3·6개월, 1·3·5·10년 수익, 흔들림, 최대 하락, 월말 가격(바구니·분할매수 계산용), 하루 거래 대금
// - 국내 ETF: 네이버 ETF 분석(총보수·시가총액·운용사·상위 10종목·자금 들어오고 나간 양)
// 못 받은 칸은 null. 숫자를 지어내지 않는다.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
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
const num = (s) => { if (s == null || s === '-' || s === '') return null; const v = Number(String(s).replace(/[,%]/g, '')); return isFinite(v) ? v : null; };
// '-1,147억' · '1.2조' → 억 단위 숫자
export const eok = (s) => { if (s == null) return null; const t = String(s).replace(/,/g, ''); const m = t.match(/^(-?[\d.]+)(조|억)?/); if (!m) return null; return Number(m[1]) * (m[2] === '조' ? 10000 : 1); };

// 일봉(배당 포함 수정 종가)으로 계산
export function metrics(ts, px, tzOff = 0) {
  const pts = ts.map((t, i) => [t, px[i]]).filter(([, p]) => p != null && p > 0);
  if (pts.length < 60) return null;
  const tt = pts.map(([t]) => t), P = pts.map(([, p]) => p), n = P.length;
  const DAY = 86400, YR = 365.25 * DAY;
  const years = (tt[n - 1] - tt[0]) / YR;
  const at = (sec) => { let i = 0; while (i + 1 < n && tt[i + 1] <= sec) i++; return i; };
  const cagr = (y) => { // y년 전 그날(없으면 바로 앞 거래일) 종가와 비교
    const target = tt[n - 1] - y * YR;
    if (tt[0] > target + 7 * DAY) return null;
    return Math.pow(P[n - 1] / P[at(target)], 1 / y) - 1;
  };
  const back = (days) => { const target = tt[n - 1] - days * DAY; if (tt[0] > target + 5 * DAY) return null; return P[n - 1] / P[at(target)] - 1; };
  const start = tt[n - 1] - 5 * YR;
  const lr = []; for (let i = 1; i < n; i++) if (tt[i] >= start) lr.push(Math.log(P[i] / P[i - 1]));
  const m = lr.reduce((a, b) => a + b, 0) / lr.length;
  const vol = lr.length >= 60 ? Math.sqrt(lr.reduce((a, b) => a + (b - m) ** 2, 0) / (lr.length - 1)) * Math.sqrt(252) : null;
  let peak = P[0], mdd = 0; for (const p of P) { peak = Math.max(peak, p); mdd = Math.min(mdd, p / peak - 1); }
  // 월말 가격(그 달 마지막 거래일). 거래소 시간대로 날짜를 잡는다.
  const months = []; let last = null;
  for (let i = 0; i < n; i++) {
    const ym = new Date((tt[i] + tzOff) * 1000).toISOString().slice(0, 7);
    if (ym !== last) { months.push([ym, P[i]]); last = ym; } else months[months.length - 1][1] = P[i];
  }
  const r4 = (v) => (v == null ? null : Math.round(v * 10000) / 10000);
  return {
    years: Math.round(years * 10) / 10, r1m: r4(back(30.4)), r3m: r4(back(91.3)), r6m: r4(back(182.6)),
    cagr1: r4(cagr(1)), cagr3: r4(cagr(3)), cagr5: r4(cagr(5)), cagr10: r4(cagr(10)), vol: r4(vol), mdd: r4(mdd), last: P[n - 1],
    from: new Date(tt[0] * 1000).toISOString().slice(0, 10), to: new Date(tt[n - 1] * 1000).toISOString().slice(0, 10),
    m0: months[0][0], m: months.map(([, p]) => Number(p.toPrecision(6)))
  };
}
// 최근 63거래일 하루 평균 거래 대금(그 나라 돈)
export function avgValue(close, volume) {
  const v = []; for (let i = 0; i < close.length; i++) if (close[i] != null && volume[i] != null && volume[i] > 0) v.push(close[i] * volume[i]);
  const s = v.slice(-63); return s.length >= 20 ? s.reduce((a, b) => a + b, 0) / s.length : null;
}

// 회사 이름 → 비교용 열쇠(겹침 계산용). 회사 꼬리말(INC·CORP 등)을 빼고 앞 두 낱말.
const STOP = new Set(['INC', 'CORP', 'CORPORATION', 'CO', 'PLC', 'LTD', 'LIMITED', 'HOLDINGS', 'HOLDING', 'CLASS', 'CL', 'A', 'B', 'C', 'THE', 'NV', 'SA', 'AG', 'SE', 'GROUP', 'COMPANY', 'ADR', 'SP', 'ORD', 'SHS', 'INCORPORATED', 'REIT', 'N', 'V', 'DE', 'COM', 'NEW']);
export const nameKey = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z가-힣]+/g, ' ').trim().split(/\s+/).filter((w) => w && !STOP.has(w)).slice(0, 2).join(' ');
const ALIAS = { GOOG: 'GOOGL', 'BRK-B': 'BRK.B' };
// 국내 ETF 쪽 영어 이름이 야후 이름과 다른 회사들(겹침 계산이 맞도록)
const NAME_ALIAS = { NETFLIX: 'NFLX', COMCAST: 'CMCSA', 'WAL MART': 'WMT', WALMART: 'WMT', 'TESLA MOTORS': 'TSLA', TESLA: 'TSLA', 'MICRON TECH': 'MU', 'MICRON TECHNOLOGY': 'MU', GLOBALFOUNDRIES: 'GFS', 'MICROCHIP TECHNOLOGY': 'MCHP', SANDISK: 'SNDK', MASTEC: 'MTZ', 'COMFORT SYSTEMS': 'FIX', 'STERLING INFRASTRUCTURE': 'STRL', 'NUSCALE POWER': 'SMR', OKLO: 'OKLO', IONQ: 'IONQ' };
const symKey = (sym) => { const s = String(sym || '').toUpperCase(); const k = s.match(/^(\d{6})\.(KS|KQ)$/); return k ? k[1] : ALIAS[s] || s; };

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
// 확인이 더 필요한 점(검토하며 찾은 것)
const CAUTION = {
  POWR: '예전 다른 펀드를 바꿔 만든 것으로 보여 오래된 가격 기록은 지금 전략과 다를 수 있음(확인 필요)',
  IDGT: '예전 다른 펀드를 바꿔 만든 것으로 보여 오래된 가격 기록은 지금 전략과 다를 수 있음(확인 필요)'
};

async function main() {
  const seed = JSON.parse(readFileSync(join(ROOT, 'data', 'etf_seed.json'), 'utf8'));
  const usInfo = existsSync(join(ROOT, 'data', 'us_info.json')) ? JSON.parse(readFileSync(join(ROOT, 'data', 'us_info.json'), 'utf8')).etfs : {};
  // 이름 → 종목 기호 사전(국내 ETF가 담은 해외 회사 이름을 기호로 맞추려고)
  const idx = {};
  const first = {}; // 첫 낱말 → 기호(하나로만 정해질 때만 씀)
  for (const v of Object.values(usInfo)) for (const [sym, nm] of v.hold || []) {
    const k = nameKey(nm), sk = symKey(sym); if (k && !idx[k]) idx[k] = sk;
    const f = k.split(' ')[0]; if (f) first[f] = first[f] === undefined || first[f] === sk ? sk : null;
  }
  const lookup = (nm) => { const k = nameKey(nm); return NAME_ALIAS[k] || idx[k] || (first[k.split(' ')[0]] || null) || 'N:' + k; };
  const prevFile = join(ROOT, 'data', 'etfs.json');
  const prev = existsSync(prevFile) ? Object.fromEntries((JSON.parse(readFileSync(prevFile, 'utf8')).etfs || []).map((e) => [e.t, e])) : {};
  const fx = await get('https://query1.finance.yahoo.com/v8/finance/chart/KRW=X?range=5d&interval=1d');
  const krw = fx?.chart?.result?.[0]?.meta?.regularMarketPrice || null;
  const out = [];
  for (const s of seed) {
    const sym = s.market === 'KR' ? `${s.ticker}.KS` : s.ticker;
    const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=10y&interval=1d`);
    const r = j?.chart?.result?.[0];
    const q = r?.indicators?.quote?.[0] || {};
    const M = r ? metrics(r.timestamp || [], r.indicators?.adjclose?.[0]?.adjclose || q.close || [], r.meta?.gmtoffset || 0) : null;
    const Mp = r ? metrics(r.timestamp || [], q.close || []) : null; // 가격만(배당 빼고) 수익 — 배당이 보탠 몫을 보려고
    const rawPx = r?.meta?.regularMarketPrice || null;
    let div = null, extra = {};
    let adv = r ? avgValue(q.close || [], q.volume || []) : null;
    let fee = num(s.expense), aum = num(s.aum), cur = s.aumCurrency || (s.market === 'KR' ? 'KRW' : 'USD'), name = s.name, issuer = s.issuer, inception = s.inception || null;
    let hold = [], flow = null;
    if (s.market === 'KR') {
      const k = await get(`https://m.stock.naver.com/api/stock/${s.ticker}/etfAnalysis`);
      if (k) {
        if (k.totalFee != null) fee = num(k.totalFee);
        if (k.marketValueRaw) { aum = num(k.marketValueRaw); cur = 'KRW'; }
        issuer = (k.issuerName || issuer || '').replace(/\(ETF\)$/, '');
        if (k.itemName) name = k.itemName;
        if (k.listedDate) inception = `${k.listedDate.slice(0, 4)}-${k.listedDate.slice(4, 6)}-${k.listedDate.slice(6, 8)}`;
        hold = (k.etfTop10MajorConstituentAssets || []).map((h) => {
          const key = /^\d{6}$/.test(h.itemCode || '') ? h.itemCode : lookup(h.itemName);
          return [key, h.itemName, num(h.etfWeight)];
        });
        const d = k.dividend || {};
        div = { y: num(d.dividendYieldTtm), ps: num(d.dividendPerShareTtm), n: num(d.dividendCountThisYear), months: d.dividendMonthThisYear ? String(d.dividendMonthThisYear).split(',').map(Number).filter(Boolean) : [], g5: null };
        extra = { tax: k.taxationTypeCode || null, te: num(k.chaseErrorRate), dev: k.deviationRate == null ? null : (k.deviationSign === '-' ? -1 : 1) * num(k.deviationRate) };
        const f = k.cumulativeNetInflowList;
        if (f) flow = { m1: eok(f.cumulativeNetInflow1m), m3: eok(f.cumulativeNetInflow3m), y1: eok(f.cumulativeNetInflow1y) };
      }
      if (adv != null && krw) adv = adv / krw;
      await sleep(150);
    } else {
      const u = usInfo[s.ticker];
      if (u) {
        if (u.exp != null) fee = u.exp; if (u.aum) { aum = u.aum; cur = 'USD'; }
        issuer = issuer || u.issuer; inception = inception || u.inc;
        hold = (u.hold || []).map(([sy, nm, w]) => [symKey(sy), nm, w]);
        const d = u.div;
        // 배당률은 야후가 계산한 값(yield)을 먼저 쓰고, 없으면 지난 1년 배당 ÷ 지금 가격
        if (d) div = { lumpy: !!(d.maxp && d.ttm && d.maxp / d.ttm >= 0.6), y: u.yld != null ? Math.round(u.yld * 10000) / 100 : d.ttm && rawPx ? Math.round((d.ttm / rawPx) * 10000) / 100 : 0, ps: d.ttm, n: d.n, months: d.months || [], g5: d.ttm && d.ttm5 ? Math.round((Math.pow(d.ttm / d.ttm5, 1 / 5) - 1) * 1000) / 10 : null };
        else div = { y: 0, ps: 0, n: 0, months: [], g5: null, none: true };
      }
    }
    // 같은 회사(예: 알파벳 A·C주)는 하나로 합친다
    const H = []; for (const [k, nm, w] of hold) { const o = H.find((x) => x[0] === k); if (o) { if (w != null) o[2] = (o[2] || 0) + w; } else H.push([k, nm, w]); }
    const aumUsd = aum == null ? null : cur === 'KRW' ? (krw ? aum / krw : null) : aum;
    const ws = H.map((h) => h[2]);
    const top10w = H.length && ws.every((w) => w != null) ? Math.round(ws.reduce((a, b) => a + b, 0) * 10) / 10 : null;
    const top5 = H.length ? H.slice(0, 5).map((h) => h[1]) : Array.isArray(s.top5) ? s.top5.map((h) => (typeof h === 'string' ? h : h.name || h.ticker)).filter(Boolean) : [];
    out.push({
      t: s.ticker, n: name, mk: s.market, issuer, theme: themeOf(s), fee, aum, cur, aumUsd: aumUsd == null ? null : Math.round(aumUsd),
      adv: adv == null ? null : Math.round(adv), hold: H, top10w, top5, flow, inception, src: s.source || null, caution: CAUTION[s.ticker] || null, div, ...extra,
      tr: s.market === 'KR' && /TR\b|TR$/.test(name), hedge: /\(H\)/.test(name),
      cagr3p: Mp?.cagr3 ?? null, cagr5p: Mp?.cagr5 ?? null, cagr10p: Mp?.cagr10 ?? null,
      ...(M || { years: null, r1m: null, r3m: null, r6m: null, cagr1: null, cagr3: null, cagr5: null, cagr10: null, vol: null, mdd: null, last: null, from: null, to: null, m0: null, m: [] }),
      priceCur: r?.meta?.currency || null, ok: !!M
    });
    // 가격을 못 받았으면 전에 만든 자료를 그대로 둔다(빈칸으로 덮지 않음)
    if (!M && prev[s.ticker]?.ok) { out[out.length - 1] = { ...prev[s.ticker], stale: true }; }
    process.stdout.write(`${M ? 'o' : 'x'}${H.length} ${s.ticker}  `);
    await sleep(250);
  }
  const stale = out.filter((e) => e.stale).map((e) => e.t);
  if (stale.length > out.length / 2) { console.error(`\n가격 실패가 너무 많아(${stale.length}/${out.length}) 저장하지 않음`); process.exit(1); }
  const file = { built: new Date().toISOString(), krw: krw || prev.krw || null, count: out.length, missing: out.filter((e) => !e.ok).map((e) => e.t), stale, etfs: out };
  writeFileSync(join(ROOT, 'data', 'etfs.json'), JSON.stringify(file));
  console.log(`\n저장: ${out.length}개, 가격 못 받음 ${file.missing.length}개 ${file.missing.join(',')}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
