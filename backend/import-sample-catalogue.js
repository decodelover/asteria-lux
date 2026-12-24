'use strict';

// Explicitly authorized, repeat-safe import of fictional catalogue previews only.
// This module uses the application's existing database role, no role grants or RLS changes.
const categories = ['Watches', 'Rings', 'Jewelry', 'Bangles', 'Eyewear'];
const baseUrl = 'https://asteria-lux-api.onrender.com';
const catalogueLock = '61793426128413';

function validateSampleCatalogue(records) {
  if (!Array.isArray(records) || records.length !== 50) throw new Error('Expected 50 sample catalogue records');
  const names = new Set();
  const paths = new Set();
  const counts = new Map(categories.map(category => [category, 0]));
  const featured = new Map(categories.map(category => [category, 0]));
  const prepared = records.map(record => {
    const key = record.category + '\u0000' + record.name;
    if (!counts.has(record.category) || typeof record.name !== 'string' || !record.name.trim() ||
      names.has(key) || typeof record.path !== 'string' || paths.has(record.path) ||
      !/^\/uploads\/product-images\/sample-asteria-[a-z0-9-]+\.webp$/.test(record.path) ||
      record.imageUrl !== baseUrl + record.path || record.stockQuantity !== 0 ||
      record.badge !== 'Sample catalogue' || typeof record.featured !== 'boolean' ||
      !Number.isFinite(record.price) || record.price <= 0 ||
      typeof record.description !== 'string' || !record.description.includes('AI-generated design visualization') ||
      !record.description.includes('Illustrative price; not available for purchase') ||
      typeof record.imageBase64 !== 'string') throw new Error('Invalid sample catalogue record');
    names.add(key);
    paths.add(record.path);
    counts.set(record.category, counts.get(record.category) + 1);
    if (record.featured) featured.set(record.category, featured.get(record.category) + 1);
    const image = Buffer.from(record.imageBase64, 'base64');
    if (image.length < 16 || image.length > 4 * 1024 * 1024 ||
      image.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      image.subarray(8, 12).toString('ascii') !== 'WEBP' || image.toString('base64') !== record.imageBase64) {
      throw new Error('Invalid sample image bytes');
    }
    if (counts.get(record.category) > 10 || featured.get(record.category) > 1) throw new Error('Unexpected category distribution');
    return { ...record, image };
  });
  if (categories.some(category => counts.get(category) !== 10 || featured.get(category) !== 1)) throw new Error('Unexpected category distribution');
  return prepared;
}

async function importSampleCatalogue(database, records = require('./data/sample-catalogue.json')) {
  const prepared = validateSampleCatalogue(records);
  const client = await database.getClient();
  let assetsInserted = 0;
  let productsInserted = 0;
  let productsSkipped = 0;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [catalogueLock]);
    for (const record of prepared) {
      // Existing merchandise is never overwritten or removed, including a matching name.
      const existing = await client.query('SELECT id FROM public.products WHERE name = $1 AND category = $2 LIMIT 1', [record.name, record.category]);
      if (existing.rowCount) {
        productsSkipped += 1;
        continue;
      }
      const asset = await client.query(
        'INSERT INTO public.uploaded_assets(path, content_type, content) VALUES ($1, $2, $3) ON CONFLICT(path) DO NOTHING',
        [record.path, 'image/webp', record.image],
      );
      assetsInserted += asset.rowCount;
      if (!asset.rowCount) {
        const found = await client.query('SELECT content_type, content FROM public.uploaded_assets WHERE path = $1', [record.path]);
        const media = found.rows[0];
        if (!media || media.content_type !== 'image/webp' || !Buffer.isBuffer(media.content) || !media.content.equals(record.image)) {
          throw new Error('Sample asset path already contains different media');
        }
      }
      const product = await client.query(
        `INSERT INTO public.products(name, description, price, category, image_url, stock_quantity, badge, featured)
         SELECT $1::varchar(255), $2::text, $3::numeric(10,2), $4::varchar(100), $5::text, $6::integer, $7::varchar(80), $8::boolean
         WHERE NOT EXISTS (SELECT 1 FROM public.products WHERE name = $1::varchar(255) AND category = $4::varchar(100))`,
        [record.name, record.description, record.price, record.category, record.imageUrl, 0, record.badge, record.featured],
      );
      productsInserted += product.rowCount;
      productsSkipped += 1 - product.rowCount;
    }
    await client.query('COMMIT');
    return { assetsInserted, productsInserted, productsSkipped };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { importSampleCatalogue, validateSampleCatalogue };
