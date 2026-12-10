// Sell-time coaching (checklist 3.2 and 4.4). When a provider-reported decline is significant, the sell review
// shows neutral questions. The prompt never blocks, delays or adds a step to the sale, and the investor can turn it off.

export const declineLimits = Object.freeze({ session: -5, fromCost: -20 });
export const coachingStorageKey = 'kete.coaching.sell.v1';

const positive = value => {
  const number = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};
const validTime = value => {
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};

// Alpaca paper position as returned by /api/alpaca-orders: broker price, prior close and average entry price.
export function alpacaDecline(position, retrievedAt) {
  if (!position || position.side !== 'long') return null;
  const price = positive(position.price);
  const lastDay = positive(position.lastdayPrice);
  const entry = positive(position.avgEntryPrice);
  const observedAt = validTime(retrievedAt);
  if (price === null || !observedAt) return null;
  return {
    symbol: position.symbol, observedAt, source: 'Alpaca paper account',
    sessionPct: lastDay === null ? null : ((price - lastDay) / lastDay) * 100,
    fromCostPct: entry === null ? null : ((price - entry) / entry) * 100,
    costBasis: 'your average entry price'
  };
}

// MyStocks holding: valuation in USD against the capital invested, as MyStocks reports it.
export function myStocksDecline(holding) {
  if (!holding || holding.valued === false || holding.stale === true) return null;
  const invested = positive(holding.investedUsd);
  const gain = typeof holding.gainUsd === 'number' ? holding.gainUsd : NaN;
  const observedAt = validTime(holding.asOf);
  if (invested === null || !Number.isFinite(gain) || !observedAt) return null;
  return {
    symbol: holding.symbol, observedAt, source: 'MyStocks Africa (delayed)',
    sessionPct: null, fromCostPct: (gain / invested) * 100, costBasis: 'the capital you invested, in US dollars'
  };
}

export function sellPrompt(decline) {
  if (!decline) return null;
  const facts = [];
  if (decline.sessionPct !== null && decline.sessionPct <= declineLimits.session) {
    facts.push(`${decline.symbol} is ${Math.abs(decline.sessionPct).toFixed(1)}% below the previous close.`);
  }
  if (decline.fromCostPct !== null && decline.fromCostPct <= declineLimits.fromCost) {
    facts.push(`${decline.symbol} is ${Math.abs(decline.fromCostPct).toFixed(1)}% below ${decline.costBasis}.`);
  }
  if (!facts.length) return null;
  return {
    facts,
    source: `${decline.source} · ${new Date(decline.observedAt).toUTCString().replace(' GMT', ' UTC')}`,
    questions: [
      `Has your reason for owning ${decline.symbol} changed, or only its price?`,
      'Will you need this money in the next few months?',
      'Does selling now fit the plan or goal you set for this money?'
    ],
    balance: 'Selling can be the right decision. Prices can keep falling as well as recover, so these questions are only here to help you decide on your own terms.'
  };
}

export function coachingEnabled(storage) {
  try { return storage?.getItem(coachingStorageKey) !== 'off'; } catch { return true; }
}

export function setCoaching(storage, enabled) {
  try {
    if (enabled) storage?.removeItem(coachingStorageKey);
    else storage?.setItem(coachingStorageKey, 'off');
  } catch { /* The preference lasts for this page when storage is unavailable. */ }
}

// escape must HTML-escape any value. The markup has no buttons that affect the order itself.
export function sellPromptMarkup(prompt, { enabled, escape: esc }) {
  if (!enabled) return '<p class="coaching-off">Sell-time questions are off. <button type="button" class="investor-text-button" data-coaching-toggle="on">Turn on</button></p>';
  if (!prompt) return '';
  return `<aside class="sell-coaching" aria-label="Before you sell">
    <h4>Before you sell</h4>
    ${prompt.facts.map(fact => `<p>${esc(fact)}</p>`).join('')}
    <p class="sell-coaching-source">Source: ${esc(prompt.source)}</p>
    <ul>${prompt.questions.map(question => `<li>${esc(question)}</li>`).join('')}</ul>
    <p>${esc(prompt.balance)}</p>
    <button type="button" class="investor-text-button" data-coaching-toggle="off">Don’t show these questions</button>
  </aside>`;
}
