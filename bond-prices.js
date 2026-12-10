const text = value => typeof value === 'string' ? value.trim() : '';
const positive = value => Number.isFinite(value) && value > 0 ? value : null;

export function bondListings(rows, query = '') {
  const search = query.trim().toUpperCase();
  return rows.flatMap(row => {
    const assetId = text(row?.id);
    if (!assetId) return [];
    const symbol = text(row.symbol);
    const name = text(row.name) || symbol || assetId;
    const exchange = text(row.exchange).toUpperCase();
    const currency = text(row.currency).toUpperCase();
    const currencyCode = /^[A-Z]{3}$/.test(currency) ? currency : '';
    const maturity = text(row.maturityDate).slice(0, 10);
    const instrumentType = text(row.instrumentType);
    const issuer = text(row.issuer);
    if (search && ![name, issuer, symbol, exchange, assetId, instrumentType].some(value => value.toUpperCase().includes(search))) return [];
    return [{
      assetId, symbol, name, exchange, currency: currencyCode, instrumentType, issuer,
      assetClass: 'BOND', status: text(row.status),
      bondPricing: {
        price: currencyCode ? positive(row.pricePerUnit) : null,
        faceValue: currencyCode ? positive(row.faceValue) : null,
        couponRate: Number.isFinite(row.couponRate) && row.couponRate >= 0 ? row.couponRate : null,
        maturity: /^\d{4}-\d{2}-\d{2}$/.test(maturity) && Number.isFinite(Date.parse(maturity)) ? maturity : ''
      }
    }];
  });
}
