import assert from 'node:assert/strict';
import test from 'node:test';
import { companyResearchSymbol, researchListingSymbol } from '../company-research.js';

test('research opens the exact exchange-qualified stock selected by the customer', () => {
  assert.equal(researchListingSymbol({ assetClass: 'STOCK', symbol: ' scom.ke ' }), 'SCOM.KE');
  assert.equal(researchListingSymbol({ assetClass: 'ETF', symbol: 'GLD.ZA' }), null);
  assert.equal(researchListingSymbol({ assetClass: 'STOCK', symbol: 'SCOM' }), null);
  assert.equal(companyResearchSymbol('COMPANY.NG/other'), null);
});
