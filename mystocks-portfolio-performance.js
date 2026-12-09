const method = 'DAILY_MODIFIED_DIETZ_LINKED_TWR';
const timestamp = point => Date.parse(point?.timestamp);
const closeUsd = (a, b) => Math.abs(a - b) <= 0.00500001;

function performancePoints(data) {
  if (data?.baseCurrency !== 'USD' || data.timeframe !== '1D' ||
      data.cashFlowAdjusted !== true || data.calculation !== method ||
      !Array.isArray(data.points) || data.points.length < 2 ||
      data.points.some(point => !Number.isFinite(timestamp(point)))) return null;

  return [...data.points].sort((a, b) => timestamp(a) - timestamp(b));
}

function returnPercent(ratio) {
  const percent = ratio * 100;
  return Number.isFinite(ratio) && Number.isFinite(percent) ? percent : null;
}

export function latestMyStocksDailyResult(data) {
  const points = performancePoints(data);
  if (!points) return null;
  const [previous, latest] = points.slice(-2);
  const { equity, netCashFlow, dailyPnl, dailyReturn } = latest;
  if (timestamp(latest) === timestamp(previous) ||
      ![equity, previous.equity, netCashFlow, dailyPnl].every(Number.isFinite)) return null;
  const adjustedChange = equity - previous.equity - netCashFlow;
  if (!closeUsd(adjustedChange, dailyPnl)) return null;
  return {
    start: previous.timestamp,
    end: latest.timestamp,
    cashFlow: netCashFlow,
    pnl: dailyPnl,
    returnPercent: returnPercent(dailyReturn)
  };
}

export function overallMyStocksResult(data) {
  if (data?.period !== 'ALL') return null;
  const points = performancePoints(data);
  const summary = data.summary;
  if (!points || !summary) return null;
  const first = points[0];
  const last = points.at(-1);
  const { startEquity, endEquity, netCashFlow, totalPnl, totalReturn } = summary;
  if (![startEquity, endEquity, netCashFlow, totalPnl, first.equity, last.equity].every(Number.isFinite) ||
      timestamp(first) >= timestamp(last) ||
      !closeUsd(first.equity, startEquity) || !closeUsd(last.equity, endEquity) ||
      !closeUsd(endEquity - startEquity - netCashFlow, totalPnl)) return null;

  return {
    start: first.timestamp, end: last.timestamp, cashFlow: netCashFlow,
    pnl: totalPnl, returnPercent: returnPercent(totalReturn)
  };
}

export function myStocksPerformanceHistory(data) {
  const points = performancePoints(data);
  if (!points || points.some((point, index) => index > 0 &&
      timestamp(point) === timestamp(points[index - 1]))) return [];

  return points.slice(-252).map(point => ({
    timestamp: point.timestamp,
    equity: Number.isFinite(point.equity) ? point.equity : null,
    cashFlow: Number.isFinite(point.netCashFlow) ? point.netCashFlow : null,
    pnl: Number.isFinite(point.dailyPnl) ? point.dailyPnl : null,
    returnPercent: returnPercent(point.cumulativeReturn)
  }));
}
