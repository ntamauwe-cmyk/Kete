const day = 86400000;
const code = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

export function paidCashYield(quote, history) {
  const price = quote?.price;
  const currency = code(quote?.currency);
  const symbol = code(quote?.symbol);
  const asOf = quote?.asOf ?? quote?.lastPriceUpdate;
  const timestamp = Date.parse(asOf);
  if (!Number.isFinite(price) || price <= 0 || !/^[A-Z]{3}$/.test(currency) || !symbol ||
      !Number.isFinite(timestamp) || !Array.isArray(history)) return null;
  const quoteDay = Math.floor(timestamp / day);
  const confirmed = new Map();
  for (const payment of history) {
    if (code(payment?.symbol) !== symbol || code(payment.status) !== 'PAID') continue;
    const date = Date.parse(payment.paymentDate);
    if (!Number.isFinite(date)) return null;
    const paidDay = Math.floor(date / day);
    if (paidDay <= quoteDay - 365 || paidDay > quoteDay) continue;
    if (!payment.id || code(payment.currency) !== currency || !Number.isFinite(payment.amount) || payment.amount < 0) return null;
    const previous = confirmed.get(payment.id);
    if (previous && (previous.amount !== payment.amount || previous.date !== date)) return null;
    confirmed.set(payment.id, { amount: payment.amount, date });
  }
  if (!confirmed.size) return null;
  const paidPerShare = [...confirmed.values()].reduce((sum, payment) => sum + payment.amount, 0);
  const percent = paidPerShare / price * 100;
  return Number.isFinite(percent) ? { percent, paidPerShare, currency, asOf } : null;
}
