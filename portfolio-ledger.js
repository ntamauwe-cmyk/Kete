const unitPrecision = 1e8;
const roundUnits = units => Math.round(units * unitPrecision) / unitPrecision;
const byText = (a, b) => String(a ?? '').localeCompare(String(b ?? ''));

export function summarizeRecordedTrades(trades) {
  const positions = new Map();
  const realized = new Map();
  const realizedPeriods = new Map();
  const incomplete = new Set();
  const chronological = [...trades].sort((a, b) =>
    Date.parse(a.executed_at) - Date.parse(b.executed_at) ||
    Date.parse(a.created_at) - Date.parse(b.created_at) || byText(a.id, b.id)
  );

  for (const trade of chronological) {
    const instrumentId = trade.instrument_id.toLowerCase();
    const currency = trade.currency.trim();
    const listing = instrumentId + ':' + currency;
    const position = positions.get(listing) || {
      instrument_id: instrumentId, symbol: trade.symbol, name: trade.instrument_name,
      asset: trade.asset_type, exchange: trade.exchange || 'Unknown', currency, units: 0, cost: 0
    };
    const units = roundUnits(Number(trade.units));
    const price = Number(trade.unit_price);
    const fees = Number(trade.trade_fees ?? 0);
    if (trade.side === 'buy') {
      position.cost += units * price + fees;
      position.units = roundUnits(position.units + units);
    } else {
      const sold = Math.min(units, position.units);
      if (sold < units) incomplete.add(currency);
      if (sold > 0) {
        const cost = position.cost * sold / position.units;
        const allocatedFees = fees * sold / units;
        const profit = sold * price - allocatedFees - cost;
        realized.set(currency, (realized.get(currency) || 0) + profit);
        const period = String(trade.executed_at).slice(0, 7);
        const periodKey = period + ':' + currency;
        const result = realizedPeriods.get(periodKey) || { period, currency, profit: 0 };
        result.profit += profit;
        realizedPeriods.set(periodKey, result);
        position.units = roundUnits(position.units - sold);
        position.cost = position.units ? position.cost - cost : 0;
      }
    }
    positions.set(listing, position);
  }

  const open = [...positions.values()].filter(position => position.units > 0)
    .map(position => ({ ...position, averageCost: position.cost / position.units }));
  const currencies = [...new Set([...open.map(position => position.currency), ...realized.keys(), ...incomplete])];
  const invested = Object.fromEntries(currencies.map(currency => [currency, 0]));
  for (const position of open) invested[position.currency] += position.cost;
  return { open, realized, realizedPeriods: [...realizedPeriods.values()].reverse(), invested, currencies, incomplete };
}
