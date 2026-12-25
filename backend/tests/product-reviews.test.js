'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  PUBLIC_PRODUCT_REVIEW_JOIN, ensureReviewSchema, listPublicReviews,
  listAdminReviews, moderateReview, reviewerDisplayName, submitReview, validateReviewInput,
} = require('../reviews');

test('reviews require integer scores and safe plain text, and public names are minimized', () => {
  assert.deepEqual(validateReviewInput({ rating: 4, comment: '  Fits well.  ' }), { rating: 4, comment: 'Fits well.' });
  assert.deepEqual(validateReviewInput({ rating: 5 }), { rating: 5, comment: '' });
  for (const bad of [{rating:'5'}, {rating:0}, {rating:6}, {rating:2.5}, {rating:3,comment:'<img src=x>'}, {rating:3,comment:'a@b.example'}, {rating:3,comment:'+234 801 234 5678'}, {rating:3,comment:'x'.repeat(501)}]) {
    assert.throws(() => validateReviewInput(bad), { status: 400 });
  }
  assert.equal(reviewerDisplayName('Jane Middle Doe'), 'Jane D.');
  assert.equal(reviewerDisplayName('private@email.example'), 'Verified customer');
});

// Optional actual PostgreSQL WASM integration fixture. Run with a local
// PGlite installation by setting ASTERIA_PGLITE_MODULE=/path/to/@electric-sql/pglite.
const pgliteModule = process.env.ASTERIA_PGLITE_MODULE;

test('real PostgreSQL reviews enforce payment proof, ownership, RLS, uniqueness and moderation', { skip: !pgliteModule }, async () => {
  const { PGlite } = require(pgliteModule);
  const pg = new PGlite();
  const query = async (sql, params = []) => {
    const result = await pg.query(sql, params);
    return { ...result, rowCount: result.rows?.length || result.affectedRows || 0 };
  };
  const db = { query, getClient: async () => ({ query, release() {} }) };
  try {
    await pg.exec(`
      CREATE TABLE products (id SERIAL PRIMARY KEY,name text,badge text,description text);
      CREATE TABLE users (id SERIAL PRIMARY KEY,full_name text);
      CREATE TABLE admins (id SERIAL PRIMARY KEY);
      CREATE TABLE orders (id SERIAL PRIMARY KEY,user_id int REFERENCES users(id),
        payment_status text,paid_at timestamptz,total numeric,payment_mode text,status text,
        payment_method text,payment_provider text,payment_reference text,payment_currency text,
        payment_reviewed_by_admin_id int REFERENCES admins(id),payment_reviewed_at timestamptz,payment_proof_path text);
      CREATE TABLE payment_attempts (id SERIAL PRIMARY KEY,order_id int REFERENCES orders(id),
        user_id int REFERENCES users(id),reference text,provider text,status text,paid_at timestamptz,
        total numeric,currency text,payment_mode text,gateway_response jsonb);
      CREATE TABLE order_items (id SERIAL PRIMARY KEY,order_id int REFERENCES orders(id),product_id int REFERENCES products(id));
      CREATE TABLE uploaded_assets (path text PRIMARY KEY);
      INSERT INTO products(name,badge,description) VALUES ('Real product','','Original merchandise'),
        ('Preview','Sample catalogue','Sample concept featuring generic watch'),('Second product','','Actual merchandise');
      INSERT INTO users(full_name) VALUES ('Jane Doe'),('Test Buyer'),('Unknown Buyer'),('Cancelled Buyer'),
        ('Unpaid Buyer'),('Bank Buyer'),('Wrong Buyer'),('No Proof Buyer'),('Visitor');
      INSERT INTO admins DEFAULT VALUES;
      INSERT INTO uploaded_assets VALUES ('/uploads/payment-proofs/fixture.pdf');
      INSERT INTO orders(user_id,payment_status,paid_at,total,payment_mode,status,payment_method,payment_provider,payment_reference,payment_currency)
      VALUES (1,'paid',now(),100,'live','delivered','paystack','paystack','LIVE-1','NGN'),
        (2,'paid',now(),100,'test','confirmed','paystack','paystack','TEST-1','NGN'),
        (3,'paid',now(),100,'unknown','confirmed','paystack','paystack','UNKNOWN-1','NGN'),
        (4,'paid',now(),100,'live','cancelled','paystack','paystack','CANCELLED-1','NGN'),
        (5,'proof_submitted',NULL,100,'live','awaiting_payment_review','bank_transfer','bank_transfer','UNPAID-1','NGN'),
        (6,'paid',now(),100,'live','confirmed','bank_transfer','bank_transfer','BANK-1','NGN'),
        (7,'paid',now(),100,'live','confirmed','paystack','paystack','WRONG-1','NGN'),
        (8,'paid',now(),100,'live','confirmed','bank_transfer','bank_transfer','NO-PROOF-1','NGN'),
        (1,'paid',now(),100,'live','confirmed','paystack','paystack','SAMPLE-1','NGN');
      UPDATE orders SET payment_reviewed_by_admin_id=1,payment_reviewed_at=now(),payment_proof_path='/uploads/payment-proofs/fixture.pdf' WHERE id=6;
      UPDATE orders SET payment_reviewed_by_admin_id=1,payment_reviewed_at=now() WHERE id=8;
      INSERT INTO payment_attempts(order_id,user_id,reference,provider,status,paid_at,total,currency,payment_mode,gateway_response) VALUES
        (1,1,'LIVE-1','paystack','paid',now(),100,'NGN','live','{"status":"success","domain":"live"}'),
        (2,2,'TEST-1','paystack','paid',now(),100,'NGN','test','{"status":"success","domain":"test"}'),
        (3,3,'UNKNOWN-1','paystack','paid',now(),100,'NGN','unknown','{"status":"success"}'),
        (4,4,'CANCELLED-1','paystack','paid',now(),100,'NGN','live','{"status":"success","domain":"live"}'),
        (7,1,'WRONG-1','paystack','paid',now(),100,'NGN','live','{"status":"success","domain":"live"}'),
        (9,1,'SAMPLE-1','paystack','paid',now(),100,'NGN','live','{"status":"success","domain":"live"}');
      INSERT INTO order_items(order_id,product_id) VALUES (1,1),(2,1),(3,1),(4,1),(5,1),(6,1),(7,1),(8,1),(9,2);
    `);
    await ensureReviewSchema(db);
    await ensureReviewSchema(db); // idempotent startup migration
    const rls = await query("SELECT relrowsecurity FROM pg_class WHERE relname='product_reviews'");
    assert.equal(rls.rows[0].relrowsecurity,true);
    const initial = await listPublicReviews(db,1);
    assert.equal(initial.reviewCount,0);
    assert.equal(initial.averageRating,null);
    assert.deepEqual(initial.reviews,[]);
    assert.equal((await listPublicReviews(db,1,{userId:1})).canReview,true);
    assert.equal((await listPublicReviews(db,1,{userId:2})).canReview,false);
    await assert.rejects(submitReview(db,1,null,{rating:5}),{status:401});
    for (const id of [2,3,4,5,7,8,9]) await assert.rejects(submitReview(db,1,{id,full_name:'No Eligibility'},{rating:5}),{status:403});
    await assert.rejects(submitReview(db,2,{id:1,full_name:'Jane Doe'},{rating:5}),{status:403});
    const first = await submitReview(db,1,{id:1,full_name:'Jane Doe'},{rating:4,comment:'Well made.'});
    assert.equal(first.created,true);
    assert.equal(first.review.reviewerName,'Jane D.');
    assert.equal(first.reviewCount,1);
    const bank = await submitReview(db,1,{id:6,full_name:'Bank Buyer'},{rating:5});
    assert.equal(bank.reviewCount,2);
    assert.equal(bank.averageRating,4.5);
    const edit = await submitReview(db,1,{id:1,full_name:'Jane Doe'},{rating:3,comment:'Edited review.'});
    assert.equal(edit.created,false);
    assert.equal(edit.reviewCount,2);
    assert.equal(edit.averageRating,4);
    const publicBefore = await listPublicReviews(db,1);
    assert.equal(publicBefore.reviews.length,2);
    assert.ok(publicBefore.reviews.every(review => !('userId' in review) && !('email' in review) && review.verifiedPurchase));
    const stats = await query(`SELECT p.id, review_stats.average_rating, COALESCE(review_stats.review_count,0) AS count
      FROM products p ${PUBLIC_PRODUCT_REVIEW_JOIN} ORDER BY p.id`);
    assert.equal(Number(stats.rows[0].average_rating),4);
    assert.equal(Number(stats.rows[0].count),2);
    assert.equal(Number(stats.rows[1].count),0);
    await moderateReview(db,first.review.id,1,{status:'hidden',reason:'Fixture only'});
    assert.equal((await listPublicReviews(db,1)).reviewCount,1);
    assert.equal((await listPublicReviews(db,1,{userId:1})).myReview.status,'hidden');
    const hiddenEdit=await submitReview(db,1,{id:1,full_name:'Jane Doe'},{rating:2});
    assert.equal(hiddenEdit.review.status,'hidden');
    assert.equal(hiddenEdit.reviewCount,1);
    await moderateReview(db,first.review.id,1,{status:'published'});
    const admin = await listAdminReviews(db,1);
    assert.equal(admin.count,2);
    await query("UPDATE orders SET status='cancelled' WHERE id=6");
    const after = await listPublicReviews(db,1);
    assert.equal(after.reviewCount,1);
    assert.equal(after.averageRating,2);
    await pg.exec('CREATE ROLE anon_fixture; GRANT SELECT ON product_reviews TO anon_fixture; SET ROLE anon_fixture;');
    const direct = await query('SELECT COUNT(*)::int AS count FROM product_reviews');
    assert.equal(direct.rows[0].count,0);
    await pg.exec('RESET ROLE;');
  } finally {
    await pg.close();
  }
});
