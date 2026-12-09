const method = 'DAILY_MODIFIED_DIETZ_LINKED_TWR';
const timestamp = point => Date.parse(point?.timestamp);

export function latestMyStocksDailyResult(data) {
  if (data?.baseCurrency !== 'USD' || data.timeframe !== '1D' ||
      data.cashFlowAdjusted !== true || data.calculation !== method ||
      !Array.isArray(data.points) || data.points.length < 2 ||
      data.points.some(point => !Number.isFinite(timestamp(point)))) return null;

  const [latest, previous] = [...data.points].sort((a, b) => timestamp(b) - timestamp(a));
  const { equity, netCashFlow, dailyPnl, dailyReturn } = latest;
  if (timestamp(latest) === timestamp(previous) ||
      ![equity, previous.equity, netCashFlow, dailyPnl].every(Number.isFinite)) return null;
  const adjustedChange = equity - previous.equity - netCashFlow;
  if (Math.abs(adjustedChange - dailyPnl) > 0.00500001) return null;
  const percent = dailyReturn * 100;
  return {
    start: previous.timestamp,
    end: latest.timestamp,
    cashFlow: netCashFlow,
    pnl: dailyPnl,
    returnPercent: Number.isFinite(dailyReturn) && Number.isFinite(percent) ? percent : null
  };
}
