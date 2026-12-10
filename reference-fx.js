const day = 86400000;

export function parseEcbRates(xml) {
  const date = xml.match(/<Cube\s+time\s*=\s*(['"])(\d{4}-\d{2}-\d{2})\1\s*>/)?.[2];
  const timestamp = Date.parse(date);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date) {
    throw new Error('ECB publication date is missing or invalid.');
  }
  const rates = { EUR: 1 };
  for (const [tag] of xml.matchAll(/<Cube\s+[^<>]*\/>/g)) {
    const currency = tag.match(/\bcurrency\s*=\s*(['"])([A-Z]{3})\1/)?.[2];
    const rate = Number(tag.match(/\brate\s*=\s*(['"])(\d+(?:\.\d+)?)\1/)?.[2]);
    if (currency && currency !== 'EUR' && Number.isFinite(rate) && rate > 0) rates[currency] = rate;
  }
  if (Object.keys(rates).length < 2) throw new Error('ECB reference rates are missing.');
  return { date, base: 'EUR', rates };
}

export function crossRates(rates, base) {
  if (!Object.hasOwn(rates, base) || !Number.isFinite(rates[base]) || rates[base] <= 0) return [];
  return Object.entries(rates).filter(([currency]) => currency !== base)
    .map(([currency, value]) => ({ currency, rate: value / rates[base] }))
    .filter(row => Number.isFinite(row.rate) && row.rate > 0)
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

export function referenceAgeDays(date, now = Date.now()) {
  return Math.floor(now / day) - Math.floor(Date.parse(date) / day);
}
