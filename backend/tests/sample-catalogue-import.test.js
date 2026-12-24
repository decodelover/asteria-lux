'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { importSampleCatalogue, validateSampleCatalogue } = require('../import-sample-catalogue');
const records = require('../data/sample-catalogue.json');

function mockDatabase({ failProduct = false } = {}) {
  const products = new Map();
  const assets = new Map();
  const calls = [];
  let released = 0;
  let tx;
  const db = {
    async getClient() {
      return {
        async query(sql, params = []) {
          const statement = sql.trim();
          calls.push(statement);
          if (statement === 'BEGIN') { tx = { products: new Map(products), assets: new Map(assets) }; return { rowCount: 0 }; }
          if (statement === 'ROLLBACK') { tx = null; return { rowCount: 0 }; }
          if (statement === 'COMMIT') {
            products.clear(); for (const entry of tx.products) products.set(...entry);
            assets.clear(); for (const entry of tx.assets) assets.set(...entry);
            tx = null; return { rowCount: 0 };
          }
          if (statement.startsWith('SELECT pg_advisory_xact_lock')) return { rowCount: 1 };
          if (statement.startsWith('SELECT id FROM public.products')) {
            const found = tx.products.has(params[0] + ':' + params[1]);
            return { rows: found ? [{ id: 1 }] : [], rowCount: found ? 1 : 0 };
          }
          if (statement.startsWith('INSERT INTO public.uploaded_assets')) {
            if (tx.assets.has(params[0])) return { rowCount: 0 };
            tx.assets.set(params[0], { content_type: params[1], content: params[2] }); return { rowCount: 1 };
          }
          if (statement.startsWith('SELECT content_type, content FROM public.uploaded_assets')) {
            return { rows: tx.assets.has(params[0]) ? [tx.assets.get(params[0])] : [] };
          }
          if (statement.startsWith('INSERT INTO public.products')) {
            if (failProduct) throw new Error('synthetic insert failure');
            const key = params[0] + ':' + params[3];
            if (tx.products.has(key)) return { rowCount: 0 };
            tx.products.set(key, params); return { rowCount: 1 };
          }
          throw new Error('Unexpected mock statement: ' + statement);
        },
        release() { released += 1; },
      };
    },
  };
  return { db, products, assets, calls, released: () => released };
}

test('all 50 sample products have distinct valid images, zero stock and correct category counts', () => {
  const prepared = validateSampleCatalogue(records);
  assert.equal(prepared.length, 50);
  assert.equal(new Set(prepared.map(record => record.imageBase64)).size, 50);
  assert.equal(new Set(prepared.map(record => record.path)).size, 50);
  assert.ok(prepared.every(record => record.stockQuantity === 0 && record.badge === 'Sample catalogue'));
  assert.throws(() => validateSampleCatalogue([{ ...records[0], stockQuantity: 3 }, ...records.slice(1)]));
});

test('seed uses one locked transaction, inserts once, preserves existing products and replays idempotently', async () => {
  const fake = mockDatabase();
  const existing = records[0].name + ':' + records[0].category;
  fake.products.set(existing, ['existing merchandise']);
  const first = await importSampleCatalogue(fake.db, records);
  assert.deepEqual(first, { assetsInserted: 49, productsInserted: 49, productsSkipped: 1 });
  assert.deepEqual(fake.products.get(existing), ['existing merchandise']);
  const second = await importSampleCatalogue(fake.db, records);
  assert.deepEqual(second, { assetsInserted: 0, productsInserted: 0, productsSkipped: 50 });
  assert.equal(fake.products.size, 50);
  assert.equal(fake.assets.size, 49);
  assert.equal(fake.calls.filter(statement => statement.startsWith('SELECT pg_advisory_xact_lock')).length, 2);
  assert.equal(fake.released(), 2);
});

test('an insertion failure rolls back asset and product writes and releases the client', async () => {
  const fake = mockDatabase({ failProduct: true });
  await assert.rejects(importSampleCatalogue(fake.db, records), /synthetic insert failure/);
  assert.equal(fake.products.size, 0);
  assert.equal(fake.assets.size, 0);
  assert.ok(fake.calls.includes('ROLLBACK'));
  assert.equal(fake.released(), 1);
});
