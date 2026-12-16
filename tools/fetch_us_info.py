# 미국 상장 ETF 정보 받기 — `python -I tools/fetch_us_info.py` (yfinance, 키 없음)
# 받는 것: 이름·운용사·1년 보수·크기·상장일·상위 10종목(비중). 결과: data/us_info.json
import json, sys, time, datetime, pathlib
import yfinance as yf
ROOT = pathlib.Path(__file__).resolve().parent.parent
seed = json.loads((ROOT / 'data' / 'etf_seed.json').read_text(encoding='utf-8'))
# 전에 받은 자료(실패한 종목은 이것을 그대로 둔다)
prev_f = ROOT / 'data' / 'us_info.json'
prev = json.loads(prev_f.read_text(encoding='utf-8')).get('etfs', {}) if prev_f.exists() else {}
out = {}
fail = []
for s in seed:
    if s['market'] != 'US':
        continue
    t = s['ticker']
    for k in range(3):
        try:
            tk = yf.Ticker(t); i = tk.info or {}
            hold = []
            try:
                for sym, row in tk.funds_data.top_holdings.iterrows():
                    hold.append([str(sym), str(row.get('Name') or ''), round(float(row.get('Holding Percent')) * 100, 2)])
            except Exception:
                hold = []
            div = None
            try:
                dv = tk.dividends
                if len(dv):
                    import pandas as pd
                    now = dv.index[-1].tz_convert('UTC') if dv.index.tz is not None else dv.index[-1]
                    end = pd.Timestamp.now(tz=dv.index.tz)
                    ttm = float(dv[dv.index > end - pd.Timedelta(days=365)].sum())
                    n12 = int((dv.index > end - pd.Timedelta(days=365)).sum())
                    old = float(dv[(dv.index > end - pd.Timedelta(days=6*365)) & (dv.index <= end - pd.Timedelta(days=5*365))].sum())
                    months = sorted({int(d.month) for d in dv[dv.index > end - pd.Timedelta(days=365)].index})
                    last = dv[dv.index > end - pd.Timedelta(days=365)]
                    div = dict(ttm=round(ttm, 4), maxp=round(float(last.max()), 4) if len(last) else None, n=n12, ttm5=round(old, 4) if old > 0 else None, months=months, first=str(dv.index[0].date()))
            except Exception as e:
                div = None
            inc = i.get('fundInceptionDate')
            if isinstance(inc, (int, float)):
                inc = datetime.datetime.fromtimestamp(inc, datetime.timezone.utc).date().isoformat()
            out[t] = dict(name=i.get('longName') or i.get('shortName'), issuer=i.get('fundFamily'), exp=i.get('netExpenseRatio'),
                          aum=i.get('totalAssets'), inc=inc, hold=hold[:10], div=div, yld=i.get('yield'))
            print(t, 'ok' if hold else 'no-hold', file=sys.stderr)
            break
        except Exception as e:
            print(t, 'retry', e, file=sys.stderr); time.sleep(2 + k * 2)
    if t not in out or not out[t].get('name'):
        fail.append(t)
        if t in prev: out[t] = prev[t]
    elif not out[t].get('hold') and prev.get(t, {}).get('hold'):
        out[t]['hold'] = prev[t]['hold']  # 상위 종목만 못 받았으면 전 것 유지
    time.sleep(0.4)
us_n = sum(1 for s in seed if s['market'] == 'US')
if len(fail) > us_n // 2:
    print(f'실패가 너무 많아({len(fail)}/{us_n}) 저장하지 않음', file=sys.stderr); sys.exit(1)
(ROOT / 'data' / 'us_info.json').write_text(json.dumps({'checked': datetime.date.today().isoformat(), 'src': 'Yahoo Finance (yfinance)', 'etfs': out}, ensure_ascii=False, indent=1), encoding='utf-8')
print('saved', len(out), 'failed(kept old):', ','.join(fail) or '-', file=sys.stderr)
