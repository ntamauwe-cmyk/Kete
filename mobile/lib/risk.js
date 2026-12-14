// Risk level from real price history: annualised volatility of returns between price points.
// Low under 20%, Medium 20-40%, High above 40%. Needs at least 10 points; otherwise "not enough history".
export function stockRisk(bars) {
  const points = (Array.isArray(bars) ? bars : [])
    .filter(bar => Number.isFinite(bar?.close) && bar.close > 0 && !Number.isNaN(Date.parse(bar.time)));
  if (points.length < 10) return { level: null, label: 'Not enough history yet' };
  const returns = [];
  const gaps = [];
  for (let i = 1; i < points.length; i += 1) {
    returns.push(Math.log(points[i].close / points[i - 1].close));
    gaps.push((Date.parse(points[i].time) - Date.parse(points[i - 1].time)) / 1000);
  }
  const sortedGaps = gaps.filter(gap => gap > 0).sort((a, b) => a - b);
  if (!sortedGaps.length) return { level: null, label: 'Not enough history yet' };
  const medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)];
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  const yearly = Math.sqrt(variance) * Math.sqrt((365 * 24 * 3600) / medianGap);
  const level = yearly < 0.2 ? 'low' : yearly < 0.4 ? 'medium' : 'high';
  return { level, label: { low: 'Low risk', medium: 'Medium risk', high: 'High risk' }[level], volatility: yearly };
}

// Open, high, low and close for the latest trading day in the price history (UTC days).
export function latestDay(bars) {
  const points = (Array.isArray(bars) ? bars : []).filter(bar => Number.isFinite(bar?.close) && !Number.isNaN(Date.parse(bar.time)));
  if (!points.length) return null;
  const day = points.at(-1).time.slice(0, 10);
  const today = points.filter(bar => bar.time.slice(0, 10) === day);
  const pick = (bar, key) => (Number.isFinite(bar[key]) ? bar[key] : bar.close);
  return {
    day,
    open: pick(today[0], 'open'),
    high: Math.max(...today.map(bar => pick(bar, 'high'))),
    low: Math.min(...today.map(bar => pick(bar, 'low'))),
    close: today.at(-1).close
  };
}
