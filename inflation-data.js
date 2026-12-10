// Official consumer price index series (World Bank World Development Indicators, FP.CPI.TOTL, 2010 = 100),
// compiled from national statistics offices. Annual averages, so each figure covers a whole calendar year.
export const cpiIndicator = 'FP.CPI.TOTL';
export const cpiSourceName = 'World Bank, World Development Indicators (FP.CPI.TOTL, consumer price index, 2010 = 100), CC BY 4.0';
export const currencyCountries = Object.freeze({ NGN: ['NGA', 'Nigeria'], GHS: ['GHA', 'Ghana'], KES: ['KEN', 'Kenya'], ZAR: ['ZAF', 'South Africa'], USD: ['USA', 'United States'] });

export function parseWorldBankCpi(body, expectedCountry) {
  if (!Array.isArray(body) || body.length < 2 || !Array.isArray(body[1])) throw new Error('The CPI response is incomplete.');
  const [meta, rows] = body;
  const lastUpdated = /^\d{4}-\d{2}-\d{2}$/.test(meta?.lastupdated ?? '') ? meta.lastupdated : null;
  const points = [];
  for (const row of rows) {
    if (row?.indicator?.id !== cpiIndicator || row?.countryiso3code !== expectedCountry) throw new Error('The CPI response is for a different series.');
    const year = Number(row.date);
    const value = row.value;
    if (Number.isInteger(year) && typeof value === 'number' && Number.isFinite(value) && value > 0) points.push({ year, value });
  }
  points.sort((a, b) => a.year - b.year);
  if (points.length < 2) throw new Error('Not enough CPI observations were published.');
  if (new Set(points.map(point => point.year)).size !== points.length) throw new Error('The CPI series repeats a year.');
  return { country: expectedCountry, indicator: cpiIndicator, lastUpdated, points };
}

// What an amount held as cash from one year to another buys, measured with published annual CPI.
export function observedPurchasingPower(points, { amount, fromYear, toYear }) {
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) throw new RangeError('Enter a positive amount.');
  const from = points.find(point => point.year === fromYear);
  const to = points.find(point => point.year === toYear);
  if (!from || !to) throw new RangeError('Choose years with published CPI figures.');
  if (toYear <= fromYear) throw new RangeError('Choose an end year after the start year.');
  const ratio = to.value / from.value;
  return {
    fromYear, toYear,
    priceChangePct: (ratio - 1) * 100,
    annualPct: (ratio ** (1 / (toYear - fromYear)) - 1) * 100,
    equivalentCost: amount * ratio,          // what the same goods cost at the end year
    purchasingPower: amount / ratio          // what the original cash buys, in start-year money
  };
}

export function latestAnnualChange(points) {
  const [previous, latest] = points.slice(-2);
  if (!previous || !latest || latest.year !== previous.year + 1) return null;
  return { year: latest.year, pct: (latest.value / previous.value - 1) * 100 };
}
