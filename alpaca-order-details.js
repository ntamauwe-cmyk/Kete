export const paperOrderReference = /^kete-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const openPaperStatuses = new Set(['accepted', 'accepted_for_bidding', 'pending_new', 'new', 'partially_filled', 'held']);
export const paperCanCancel = status => openPaperStatuses.has(status);
export const paperSymbol = /^[A-Z][A-Z0-9.-]{0,14}$/;

export class PaperOrderInputError extends Error {}

const text = value => typeof value === 'string' ? value.trim() : '';
const hasValue = value => value != null && value !== '';

function price(value, label, required = false) {
  if (!hasValue(value) && !required) return '';
  const raw = typeof value === 'number' ? String(value) : text(value);
  if (!/^(?:\d{1,12}(?:\.\d{0,8})?|\.\d{1,8})$/.test(raw) || Number(raw) <= 0) {
    throw new PaperOrderInputError(`Enter a positive ${label} in US dollars.`);
  }
  const [whole, fraction = ''] = raw.split('.');
  const decimals = fraction.replace(/0+$/, '');
  if (decimals.length > (Number(raw) >= 1 ? 2 : 4)) {
    throw new PaperOrderInputError(`Use up to two decimal places for the ${label}, or four below $1.`);
  }
  return String(Number(whole)) + (decimals ? '.' + decimals : '');
}

function unitsOfPrice(value) {
  const [whole, decimals = ''] = value.split('.');
  return BigInt(whole) * 10000n + BigInt(decimals.padEnd(4, '0'));
}

function checkStopDistance(stopLoss, base, label) {
  if (stopLoss && base && unitsOfPrice(base) - unitsOfPrice(stopLoss) < 100n) {
    throw new PaperOrderInputError(`Set the stop loss at least $0.01 below the ${label}.`);
  }
}

export function buildPaperOrder(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new PaperOrderInputError('Enter the paper order details.');
  const { side, type, timeInForce, reference } = input;
  if (typeof reference !== 'string' || !paperOrderReference.test(reference)) throw new PaperOrderInputError('Review the order to create a new reference.');
  const symbol = text(input.symbol).toUpperCase();
  if (!paperSymbol.test(symbol)) throw new PaperOrderInputError('Enter a valid US stock or ETF ticker.');
  if (!['buy', 'sell'].includes(side)) throw new PaperOrderInputError('Choose buy or sell.');
  const types = side === 'buy' ? ['market', 'limit'] : ['market', 'limit', 'stop', 'oco'];
  if (!types.includes(type)) throw new PaperOrderInputError('Choose an order type available for this side.');
  const qty = typeof input.qty === 'number' ? String(input.qty) : text(input.qty);
  if (!/^\d+$/.test(qty) || !Number.isSafeInteger(Number(qty)) || Number(qty) < 1) {
    throw new PaperOrderInputError('Enter a positive whole number of shares.');
  }
  if (!['day', 'gtc'].includes(timeInForce)) throw new PaperOrderInputError('Choose day or good till canceled.');
  if (type !== 'limit' && hasValue(input.limitPrice)) throw new PaperOrderInputError('Choose a limit order to set an entry or sale limit price.');
  if (side === 'sell' && ['market', 'limit'].includes(type) && (hasValue(input.stopLoss) || hasValue(input.takeProfit))) {
    throw new PaperOrderInputError('Choose a stop loss or paired sell order to set a protective exit.');
  }
  if (type === 'stop' && hasValue(input.takeProfit)) throw new PaperOrderInputError('Choose a paired sell order to set both exit prices.');

  const limit = type === 'limit' ? price(input.limitPrice, 'limit price', true) : '';
  const stopLoss = price(input.stopLoss, 'stop-loss trigger', type === 'stop' || type === 'oco');
  const takeProfit = price(input.takeProfit, 'take-profit price', type === 'oco');
  if (type === 'oco') checkStopDistance(stopLoss, takeProfit, 'take-profit price');
  if (side === 'buy') {
    checkStopDistance(stopLoss, limit, 'entry limit');
    if (stopLoss && takeProfit && unitsOfPrice(takeProfit) <= unitsOfPrice(stopLoss)) {
      throw new PaperOrderInputError('Set the take-profit price above the stop-loss trigger.');
    }
  }

  let orderClass = 'simple';
  if (type === 'oco') orderClass = 'oco';
  if (side === 'buy' && (stopLoss || takeProfit)) orderClass = stopLoss && takeProfit ? 'bracket' : 'oto';
  return {
    symbol, side, type: type === 'oco' ? 'limit' : type, qty: String(Number(qty)), order_class: orderClass,
    time_in_force: timeInForce, client_order_id: reference, extended_hours: false,
    ...(side === 'sell' && { position_intent: 'sell_to_close' }),
    ...(limit && { limit_price: limit }),
    ...(type === 'stop' && { stop_price: stopLoss }),
    ...(stopLoss && type !== 'stop' && { stop_loss: { stop_price: stopLoss } }),
    ...(takeProfit && { take_profit: { limit_price: takeProfit } })
  };
}
