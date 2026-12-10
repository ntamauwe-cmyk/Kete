import test from 'node:test';
import assert from 'node:assert/strict';
import { bondListings } from '../bond-prices.js';

test('uses the listed price per unit and preserves face value and zero coupons separately', () => {
  const [bond] = bondListings([{
    id: 'bill_2027', name: 'Government treasury bill', issuer: 'Treasury', exchange: 'NSE',
    currency: 'KES', instrumentType: 'TREASURY_BILL',
    faceValue: 100, pricePerUnit: 96.25, couponRate: 0, currentYield: 9.3, maturityDate: '2027-05-22'
  }]);
  assert.equal(bond.assetClass, 'BOND');
  assert.equal(bond.assetId, 'bill_2027');
  assert.equal(bond.currency, 'KES');
  assert.deepEqual(bond.bondPricing, { price: 96.25, faceValue: 100, couponRate: 0, maturity: '2027-05-22' });
});

test('missing prices or currencies cannot be replaced by face values or USD', () => {
  assert.equal(bondListings([{ id: 'b1', faceValue: 100, currency: 'NGN' }])[0].bondPricing.price, null);
  assert.equal(bondListings([{ id: 'b2', pricePerUnit: 95 }])[0].bondPricing.price, null);
  assert.equal(bondListings([{ id: 'b3', pricePerUnit: 0, currency: 'NGN' }])[0].bondPricing.price, null);
  assert.deepEqual(bondListings([{ name: 'No provider ID' }]), []);
});
