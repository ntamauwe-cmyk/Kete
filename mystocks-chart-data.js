import { chartPeriods, offsetDate } from './chart-data.js';

const intervals = { '1D': '15m', '1W': '1h', '1M': '1d', '3M': '1d', '1Y': '1d', '5Y': '1w' };

export function myStocksChartRange(period, now = new Date()) {
  const settings = chartPeriods[period];
  const to = now.toISOString().slice(0, 10);
  const start = offsetDate(to, settings.months, settings.days);
  return { to, start, from: offsetDate(start, 0, settings.warmup), interval: intervals[period] };
}

export function myStocksRequestWindows(range) {
  if (range.interval === '15m' || range.interval === '1h') return [range];
  let from = range.from;
  if (range.interval === '1w') {
    from = offsetDate(from, 0, (new Date(from).getUTCDay() + 6) % 7);
  }
  const windows = [];
  while (from <= range.to) {
    const cutoff = offsetDate(from, 0, -279);
    const to = cutoff < range.to ? cutoff : range.to;
    windows.push({ from, to, interval: range.interval });
    from = offsetDate(to, 0, -1);
  }
  return windows;
}

export function myStocksChartHistory(data, symbol, period, range) {
  if (data?.symbol !== symbol || !/^[A-Z]{3}$/.test(data.currency) ||
      data.interval !== range.interval || !Array.isArray(data.candles)) {
    throw new Error('MyStocks returned unreadable chart data.');
  }

  const unique = new Map();
  for (const row of data.candles) {
    const timestamp = Date.parse(row?.timestamp);
    if (!Number.isFinite(timestamp) || !Number.isFinite(row.close) || row.close <= 0) {
      throw new Error('MyStocks returned an unreadable closing price.');
    }
    const reportedOHLC = row.ohlcAvailable === true &&
      [row.open, row.high, row.low].every(value => Number.isFinite(value) && value > 0);
    unique.set(timestamp, {
      time: new Date(timestamp).toISOString(),
      close: row.close,
      open: reportedOHLC ? row.open : null,
      high: reportedOHLC ? row.high : null,
      low: reportedOHLC ? row.low : null,
      volume: row.volumeAvailable === true && Number.isFinite(row.volume) && row.volume >= 0 ? row.volume : null
    });
  }
  const bars = [...unique].sort(([first], [second]) => first - second).map(([, bar]) => bar);
  const start = period === '1D' && bars.length ? bars.at(-1).time.slice(0, 10) : range.start;
  const first = bars.findIndex(bar => bar.time.slice(0, 10) >= start);
  return {
    symbol, period, currency: data.currency, exchange: data.exchange, interval: range.interval,
    feed: 'MyStocks Africa', samplingCadenceSeconds: Number.isFinite(data.meta?.samplingCadenceSeconds)
      ? data.meta.samplingCadenceSeconds : null,
    visibleIndex: first < 0 ? bars.length : first, bars
  };
}
