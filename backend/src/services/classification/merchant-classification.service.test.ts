import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyMerchant } from './merchant-classification.service';

describe('merchant classification', () => {
  it('recognizes configured fuel aliases and canonicalizes known merchants', () => {
    assert.deepEqual(classifyMerchant('CARD PURCHASE HPCL RETAIL'), { category: 'FUEL', merchantName: 'HPCL' });
    assert.deepEqual(classifyMerchant('IOCL SERVICE STATION'), { category: 'FUEL', merchantName: 'Indian Oil' });
  });

  it('matches whole words and leaves unrelated descriptions as OTHER', () => {
    assert.equal(classifyMerchant('SCHOOL BOOK SHOP').category, 'EDUCATION');
    assert.equal(classifyMerchant('HOSPITALITY CONSULTING').category, 'OTHER');
  });
});
