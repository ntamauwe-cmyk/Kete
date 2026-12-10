export const chartPeriods = {
  '1D': { label: 'One day', timeframe: '5Min', interval: '5-minute', months: 0, days: 0, warmup: 10 },
  '1W': { label: 'One week', timeframe: '30Min', interval: '30-minute', months: 0, days: 6, warmup: 14 },
  '1M': { label: 'One month', timeframe: '1Day', interval: 'Daily', months: 1, days: 0, warmup: 180 },
  '3M': { label: 'Three months', timeframe: '1Day', interval: 'Daily', months: 3, days: 0, warmup: 180 },
  '1Y': { label: 'One year', timeframe: '1Day', interval: 'Daily', months: 12, days: 0, warmup: 180 },
  '5Y': { label: 'Five years', timeframe: '1Week', interval: 'Weekly', months: 60, days: 0, warmup: 730 }
};

const marketDateParts = new Intl.DateTimeFormat('en', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
});

function marketDate(value) {
  const parts = Object.fromEntries(marketDateParts.formatToParts(new Date(value)).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function offsetDate(date, months, days) {
  const [year, month, day] = date.split('-').map(Number);
  const shiftedMonth = month - 1 - months;
  const lastDay = new Date(Date.UTC(year, shiftedMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, shiftedMonth, Math.min(day, lastDay) - days)).toISOString().slice(0, 10);
}

export function chartWindow(period, now = new Date(Date.now())) {
  const settings = chartPeriods[period];
  const end = new Date(now.getTime() - 15 * 60 * 1000);
  const start = offsetDate(marketDate(end), settings.months, settings.days);
  const historyStart = offsetDate(start, 0, settings.warmup);
  return { timeframe: settings.timeframe, start, historyStart, end: end.toISOString() };
}

export function visibleBarIndex(period, bars, start) {
  if (!bars.length) return 0;
  const firstDate = period === '1D' ? marketDate(bars.at(-1).time) : start;
  const first = bars.findIndex(bar => marketDate(bar.time) >= firstDate);
  return first === -1 ? bars.length : first;
}

function exponentialAverage(values, length) {
  const weight = 2 / (length + 1);
  let previous = null;
  let total = 0;
  let samples = 0;
  return values.map(value => {
    if (value === null) return null;
    if (previous === null) {
      total += value;
      samples += 1;
      if (samples === length) previous = total / length;
    } else {
      previous += weight * (value - previous);
    }
    return previous;
  });
}

function relativeStrength(closes) {
  const length = 14;
  let gain = 0;
  let loss = 0;
  return closes.map((close, index) => {
    if (index === 0) return null;
    const change = close - closes[index - 1];
    const up = Math.max(0, change);
    const down = Math.max(0, -change);
    if (index <= length) {
      gain += up / length;
      loss += down / length;
    } else {
      gain = (gain * (length - 1) + up) / length;
      loss = (loss * (length - 1) + down) / length;
    }
    if (index < length) return null;
    if (loss === 0) return gain === 0 ? 50 : 100;
    return 100 - 100 / (1 + gain / loss);
  });
}

export function calculateIndicators(closes) {
  const sma = [];
  const upper = [];
  const lower = [];
  const length = 20;
  for (let index = 0; index < closes.length; index++) {
    if (index < length - 1) {
      sma.push(null);
      upper.push(null);
      lower.push(null);
      continue;
    }
    const sample = closes.slice(index + 1 - length, index + 1);
    const mean = sample.reduce((sum, value) => sum + value, 0) / length;
    const variance = sample.reduce((sum, value) => sum + (value - mean) ** 2, 0) / length;
    const width = 2 * Math.sqrt(variance);
    sma.push(mean);
    upper.push(mean + width);
    lower.push(mean - width);
  }
  const fast = exponentialAverage(closes, 12);
  const slow = exponentialAverage(closes, 26);
  const macd = slow.map((value, index) => value === null ? null : fast[index] - value);
  const signal = exponentialAverage(macd, 9);
  const histogram = signal.map((value, index) => value === null ? null : macd[index] - value);
  return { sma, upper, lower, rsi: relativeStrength(closes), macd, signal, histogram };
}
