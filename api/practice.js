// Practice trading with practice money. Kete's own simulator: orders fill on the server at MyStocks' latest
// delayed price observation, recorded with its time and source. Nothing is sent to a broker.
import { RequestError, catalog, providerClient, requireSignedIn, sandboxRoot, symbolPattern } from './mystocks-sandbox.js';
import { liveRoot } from './_mystocks-broker.js';
import { billingEnvironment, hasPlus } from './_paystack.js';
import { serviceDb } from './_service-db.js';

export const practiceRules = Object.freeze({
  startingUsd: 10000,
  feeRate: 0.0075, // MyStocks' published broker fee, so practice costs feel like real ones.
  freeTradesPerMonth: 20,
  freeResetDays: 30,
  plusResetHours: 24,
  maxPriceAgeDays: 10
});

export function practiceEnvironment(env = process.env) {
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return { mode: 'off', reason: 'Practice records are not configured.' };
  if (env.VERCEL_ENV === 'production') {
    if (env.PRACTICE_ENABLED !== 'true') return { mode: 'off', reason: 'Practice has not been switched on.' };
    if (env.MYSTOCKS_PUBLIC_DISPLAY_APPROVED !== 'true') return { mode: 'off', reason: 'Public market-data display approval is required.' };
    if (!env.MYSTOCKS_LIVE_API_KEY?.startsWith('pk_live_')) return { mode: 'off', reason: 'A MyStocks Live key is required for prices.' };
    return { mode: 'live', key: env.MYSTOCKS_LIVE_API_KEY, root: liveRoot };
  }
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'kete-brand-assets' && env.MYSTOCKS_SANDBOX_API_KEY?.startsWith('sk_sandbox_')) {
    return { mode: 'sandbox', key: env.MYSTOCKS_SANDBOX_API_KEY, root: sandboxRoot };
  }
  return { mode: 'off', reason: 'Practice is not configured for this environment.' };
}

const number = value => Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null;
const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

// Reads one MyStocks quote and accepts it only if it is an active listing with a recent, timed USD price.
export function usableQuote(row, now = Date.now()) {
  const observed = Date.parse(row?.asOf ?? row?.lastPriceUpdate);
  const local = number(row?.price);
  const usd = number(row?.usdPrice);
  if (!row || !symbolPattern.test(row.symbol ?? '') || row.listingStatus && row.listingStatus !== 'ACTIVE') return null;
  if (!(local > 0) || !(usd > 0) || !Number.isFinite(observed)) return null;
  if (now - observed > practiceRules.maxPriceAgeDays * 86400000) return null;
  return {
    symbol: row.symbol, name: typeof row.name === 'string' ? row.name.slice(0, 160) : null,
    exchange: typeof row.exchange === 'string' ? row.exchange.slice(0, 16) : null,
    currency: /^[A-Z]{3}$/.test(row.currency ?? '') ? row.currency : 'USD',
    localPrice: local, usdPrice: usd, observedAt: new Date(observed).toISOString(),
    marketStatus: ['OPEN', 'CLOSED'].includes(row.marketStatus) ? row.marketStatus : null
  };
}

export function priceOrder(quote, side, units) {
  const gross = round(units * quote.usdPrice, 6);
  const fee = round(gross * practiceRules.feeRate, 6);
  return { gross, fee, total: side === 'BUY' ? round(gross + fee, 6) : Math.max(round(gross - fee, 6), 0) };
}

// Positions since the last reset, at weighted average cost in USD.
export function positionsFrom(trades) {
  const map = new Map();
  for (const trade of [...trades].sort((a, b) => Date.parse(a.executed_at) - Date.parse(b.executed_at))) {
    const line = map.get(trade.symbol) ?? { symbol: trade.symbol, name: trade.name, exchange: trade.exchange, currency: trade.currency, units: 0, costUsd: 0 };
    const units = Number(trade.units);
    if (trade.side === 'BUY') { line.units += units; line.costUsd += Number(trade.total_usd); }
    else if (line.units > 0) { line.costUsd -= line.costUsd * Math.min(units / line.units, 1); line.units -= units; }
    map.set(trade.symbol, line);
  }
  return [...map.values()].filter(line => line.units > 1e-9).map(line => ({ ...line, units: round(line.units, 6), costUsd: round(line.costUsd, 2) }));
}

async function quotesFor(call, symbols) {
  if (!symbols.length) return new Map();
  const body = await call('/market/quotes?symbols=' + encodeURIComponent(symbols.slice(0, 50).join(',')), { timeoutMs: 6000 });
  const rows = Array.isArray(body?.data) ? body.data : body?.data ? [body.data] : [];
  return new Map(rows.map(row => [row.symbol, usableQuote(row)]).filter(([, quote]) => quote));
}

const reply = (res, status, value) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(status).end(JSON.stringify(value));
};

const monthStart = now => new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1)).toISOString();

export default async function handler(req, res, env = process.env, fetchImpl = fetch) {
  const practice = practiceEnvironment(env);
  if (practice.mode === 'off') return reply(res, 503, { error: 'Practice trading is not open yet.', mode: 'off' });
  if (req.method !== 'POST') return reply(res, 405, { error: 'Use POST.' });
  const db = serviceDb(env, fetchImpl);
  try {
    const { user } = await requireSignedIn(req);
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const call = providerClient(practice.key, practice.root);
    if (body.action === 'catalog') return reply(res, 200, await catalog(call, { search: body.search, cursor: body.cursor, assetClass: 'STOCK' }));
    const now = Date.now();
    const [[account], [subscription]] = await Promise.all([
      db.select('practice_accounts', 'user_id=eq.' + user.id + '&select=*'),
      db.select('kete_subscriptions', 'user_id=eq.' + user.id + '&select=status,current_period_end')
    ]);
    const plus = hasPlus(subscription, now);
    const since = account ? (account.reset_at ?? account.started_at) : null;
    const countThisMonth = async () => {
      const rows = await db.select('practice_trades', 'user_id=eq.' + user.id + '&executed_at=gte.' + encodeURIComponent(monthStart(now)) + '&select=id');
      return rows.length;
    };

    if (body.action === 'start') {
      if (!account) await db.insert('practice_accounts', { user_id: user.id, starting_usd: practiceRules.startingUsd, cash_usd: practiceRules.startingUsd }, { ignoreDuplicates: true, onConflict: 'user_id' });
      body.action = 'status';
    }
    if (body.action === 'status') {
      const [[fresh], used] = await Promise.all([db.select('practice_accounts', 'user_id=eq.' + user.id + '&select=*'), countThisMonth()]);
      const limits = { plus, billing: billingEnvironment(env).mode !== 'off', tradesThisMonth: used, freeTradesPerMonth: practiceRules.freeTradesPerMonth, feeRate: practiceRules.feeRate };
      if (!fresh) return reply(res, 200, { mode: practice.mode, account: null, limits });
      const from = fresh.reset_at ?? fresh.started_at;
      const trades = await db.select('practice_trades', 'user_id=eq.' + user.id + '&executed_at=gte.' + encodeURIComponent(from) + '&order=executed_at.desc&limit=500&select=*');
      const positions = positionsFrom(trades);
      const prices = await quotesFor(call, positions.map(line => line.symbol)).catch(() => new Map());
      const valued = positions.map(line => {
        const quote = prices.get(line.symbol);
        return { ...line, usdPrice: quote?.usdPrice ?? null, localPrice: quote?.localPrice ?? null, observedAt: quote?.observedAt ?? null,
          valueUsd: quote ? round(line.units * quote.usdPrice, 2) : null };
      });
      const cash = Number(fresh.cash_usd);
      const complete = valued.every(line => line.valueUsd !== null);
      return reply(res, 200, {
        mode: practice.mode, limits,
        account: { startingUsd: Number(fresh.starting_usd), cashUsd: round(cash, 2), startedAt: from, resets: fresh.resets,
          totalUsd: complete ? round(cash + valued.reduce((sum, line) => sum + line.valueUsd, 0), 2) : null },
        positions: valued, trades: trades.slice(0, 50).map(trade => ({
          id: trade.id, symbol: trade.symbol, side: trade.side, units: Number(trade.units), localPrice: Number(trade.local_price),
          currency: trade.currency, feeUsd: Number(trade.fee_usd), totalUsd: Number(trade.total_usd), observedAt: trade.price_observed_at,
          marketStatus: trade.market_status, executedAt: trade.executed_at
        }))
      });
    }
    if (!account) throw new RequestError(409, 'Start your practice account first.');
    if (body.action === 'reset') {
      const wait = plus ? practiceRules.plusResetHours * 3600000 : practiceRules.freeResetDays * 86400000;
      if (account.reset_at && now - Date.parse(account.reset_at) < wait) {
        throw new RequestError(429, plus ? 'You can reset once a day.' : 'Free practice accounts can reset once every 30 days. Kete Plus allows a daily reset.', 'RESET_LIMIT');
      }
      await db.update('practice_accounts', 'user_id=eq.' + user.id, { cash_usd: Number(account.starting_usd), reset_at: new Date(now).toISOString(), resets: account.resets + 1 });
      return reply(res, 200, { reset: true });
    }
    if (!['quote', 'trade'].includes(body.action)) throw new RequestError(400, 'Unknown practice action.');
    const symbol = typeof body.symbol === 'string' ? body.symbol.trim().toUpperCase() : '';
    if (!symbolPattern.test(symbol) || !['BUY', 'SELL'].includes(body.side) || !Number.isSafeInteger(body.units) || body.units < 1 || body.units > 1000000) {
      throw new RequestError(400, 'Choose a stock, a side and a whole number of units.');
    }
    if (body.action === 'trade' && !plus && await countThisMonth() >= practiceRules.freeTradesPerMonth) {
      throw new RequestError(429, `Free practice includes ${practiceRules.freeTradesPerMonth} trades a month. Kete Plus removes the limit.`, 'TRADE_LIMIT');
    }
    const quote = (await quotesFor(call, [symbol])).get(symbol);
    if (!quote) throw new RequestError(422, 'MyStocks has no recent price for this stock, so it cannot be practised right now.', 'NO_PRICE');
    const priced = priceOrder(quote, body.side, body.units);
    if (body.action === 'quote') return reply(res, 200, { ...quote, side: body.side, units: body.units, ...priced, feeRate: practiceRules.feeRate });
    try {
      const fill = await db.rpc('kete_practice_fill', {
        p_user: user.id, p_symbol: quote.symbol, p_name: quote.name, p_exchange: quote.exchange, p_currency: quote.currency,
        p_side: body.side, p_units: body.units, p_local_price: quote.localPrice, p_usd_price: quote.usdPrice, p_fee_usd: priced.fee,
        p_observed_at: quote.observedAt, p_market_status: quote.marketStatus
      });
      return reply(res, 200, { filled: true, ...quote, side: body.side, units: body.units, ...priced, cashUsd: Number(fill.cash_usd), tradeId: fill.id });
    } catch (error) {
      if (/PRACTICE_INSUFFICIENT_CASH/.test(error.details ?? '')) throw new RequestError(409, 'Not enough practice cash for this order.', 'INSUFFICIENT_CASH');
      if (/PRACTICE_INSUFFICIENT_UNITS/.test(error.details ?? '')) throw new RequestError(409, 'You do not hold enough practice units to sell.', 'INSUFFICIENT_UNITS');
      throw error;
    }
  } catch (error) {
    return reply(res, error instanceof RequestError ? error.status : 502, {
      error: error instanceof RequestError ? error.message : 'Practice trading is temporarily unavailable.',
      code: error instanceof RequestError ? error.code : undefined
    });
  }
}
