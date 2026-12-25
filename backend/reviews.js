'use strict';

// Verified-purchase reviews. Only the application's authenticated API accesses this
// table; direct anonymous/authenticated Supabase access remains blocked by RLS.
const REVIEW_MAX_LENGTH = 500;
const isProductId = (value) => Number.isInteger(value) && value > 0 && value <= 2147483647;

const sampleProductSql = alias => `(
  LOWER(COALESCE(${alias}.badge, '')) LIKE '%sample%'
  OR LOWER(COALESCE(${alias}.badge, '')) LIKE '%preview%'
  OR LOWER(COALESCE(${alias}.description, '')) LIKE '%sample concept featuring%'
  OR LOWER(COALESCE(${alias}.description, '')) LIKE '%illustrative price; not available for purchase%'
)`;
const isSampleProduct = product => /sample|preview/i.test(product.badge || '') ||
  /sample concept featuring|illustrative price; not available for purchase/i.test(product.description || '');

const VERIFIED_ORDER_PREDICATE = `
  o.user_id IS NOT NULL
  AND o.payment_status = 'paid'
  AND o.paid_at IS NOT NULL
  AND o.total > 0
  AND COALESCE(o.payment_mode, 'unknown') <> 'test'
  AND o.status IN ('confirmed', 'processing', 'shipped', 'delivered')
  AND (
    (
      o.payment_method = 'paystack'
      AND o.payment_provider = 'paystack'
      AND EXISTS (
        SELECT 1 FROM payment_attempts pa
        WHERE pa.order_id = o.id
          AND pa.user_id = o.user_id
          AND pa.reference = o.payment_reference
          AND pa.provider = 'paystack'
          AND pa.status = 'paid'
          AND pa.paid_at IS NOT NULL
          AND pa.total = o.total
          AND UPPER(pa.currency) = UPPER(o.payment_currency)
          AND COALESCE(pa.payment_mode, 'unknown') <> 'test'
          AND pa.gateway_response->>'domain' = 'live'
          AND pa.gateway_response->>'status' = 'success'
      )
    )
    OR (
      o.payment_method = 'bank_transfer'
      AND o.payment_provider = 'bank_transfer'
      AND o.payment_reviewed_by_admin_id IS NOT NULL
      AND o.payment_reviewed_at IS NOT NULL
      AND o.payment_proof_path LIKE '/uploads/payment-proofs/%'
      AND EXISTS (SELECT 1 FROM uploaded_assets proof WHERE proof.path = o.payment_proof_path)
    )
  )
`;

// Re-check the linked order at read time. Cancelled/reversed or test purchases
// must not affect public ratings even if the review was previously published.
const reviewEligibilitySql = `EXISTS (
  SELECT 1 FROM orders o
  WHERE o.id = r.order_id
    AND o.user_id = r.user_id
    AND ${VERIFIED_ORDER_PREDICATE}
    AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = r.product_id)
)`;
const publicReviewPredicate = `r.status = 'published' AND ${reviewEligibilitySql}`;

const PUBLIC_PRODUCT_REVIEW_JOIN = `
  LEFT JOIN (
    SELECT r.product_id, ROUND(AVG(r.rating)::numeric, 1) AS average_rating,
           COUNT(*)::int AS review_count
    FROM product_reviews r
    JOIN products pr ON pr.id = r.product_id
    WHERE NOT ${sampleProductSql('pr')} AND ${publicReviewPredicate}
    GROUP BY r.product_id
  ) review_stats ON review_stats.product_id = p.id
`;

const ensureReviewSchema = async (db) => {
  // Use a single transaction so the new table is never externally exposed
  // between its creation and RLS activation. No grants or new roles.
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    await client.query(`
      CREATE TABLE IF NOT EXISTS product_reviews (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 500),
        reviewer_name VARCHAR(80) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
        moderation_reason VARCHAR(300),
        moderated_by_admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
        moderated_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(product_id, user_id)
      );
    `);
    await client.query('ALTER TABLE product_reviews ENABLE ROW LEVEL SECURITY;');
    await client.query("CREATE INDEX IF NOT EXISTS idx_product_reviews_published ON product_reviews(product_id, created_at DESC, id DESC) WHERE status = 'published'");
    await client.query('CREATE INDEX IF NOT EXISTS idx_reviews_order ON product_reviews(order_id);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_order_items_product_order ON order_items(product_id, order_id);');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const reviewError = (status, message) => Object.assign(new Error(message), { status });

const validateReviewInput = ({ rating, comment = '' } = {}) => {
  if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw reviewError(400, 'Choose a whole-number rating from 1 to 5.');
  }
  if (typeof comment !== 'string' || comment.trim().length > REVIEW_MAX_LENGTH ||
      /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(comment) ||
      /<\/?[A-Za-z][^>]*>/.test(comment)) {
    throw reviewError(400, 'Reviews must use plain text and no more than 500 characters.');
  }
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(comment) || /(?:\+?\d[\s().-]*){9,}/.test(comment)) {
    throw reviewError(400, 'Please remove personal contact or payment details before posting.');
  }
  return { rating, comment: comment.trim() };
};

const reviewerDisplayName = (fullName) => {
  const clean = String(fullName || '').normalize('NFKC').trim();
  if (!clean || !/^[\p{L}\p{M} .’'-]{1,180}$/u.test(clean)) return 'Verified customer';
  const parts = clean.split(/\s+/).map(word => word.replace(/^[.\-’']+|[.\-’']+$/g,'')).filter(Boolean);
  if (!parts.length) return 'Verified customer';
  const first = Array.from(parts[0]).slice(0, 45).join('');
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] : '';
  return last ? first + ' ' + last.toUpperCase() + '.' : first;
};

const mapReview = (row, { includeStatus = false } = {}) => ({
  id: row.id,
  rating: Number(row.rating),
  comment: row.comment,
  reviewerName: row.reviewer_name,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  verifiedPurchase: row.eligible === undefined ? true : Boolean(row.eligible),
  ...(includeStatus ? { status: row.status } : {}),
});

const verifyProductExists = async (client, productId, lock = false) => {
  if (!isProductId(productId)) throw reviewError(400,'A valid product id is required.');
  const found = await client.query('SELECT id, badge, description FROM products WHERE id = $1' + (lock ? ' FOR KEY SHARE' : ''), [productId]);
  if (!found.rows.length) throw reviewError(404, 'Product not found.');
  return found.rows[0];
};

const findEligibleOrder = async (client, productId, userId, lock = false) => {
  if (!isProductId(userId)) return null;
  const result = await client.query(`
    SELECT o.id FROM orders o
    WHERE o.user_id = $1
      AND ${VERIFIED_ORDER_PREDICATE}
      AND EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = $2)
    ORDER BY o.paid_at DESC, o.id DESC
    LIMIT 1 ${lock ? 'FOR SHARE OF o' : ''}
  `, [userId, productId]);
  return result.rows[0]?.id || null;
};

const getReviewSummary = async (client, productId) => {
  const result = await client.query(`
    SELECT ROUND(AVG(r.rating)::numeric, 1) AS average_rating, COUNT(*)::int AS review_count
    FROM product_reviews r WHERE r.product_id = $1 AND ${publicReviewPredicate}
  `, [productId]);
  const row = result.rows[0];
  return {
    averageRating: row.average_rating === null ? null : Number(row.average_rating),
    reviewCount: Number(row.review_count || 0),
  };
};

const normalizedPage = ({ limit = 20, offset = 0 } = {}) => {
  const size = Number(limit);
  const skip = Number(offset);
  if (!Number.isInteger(size) || size < 1 || size > 100 || !Number.isInteger(skip) || skip < 0 || skip > 10000) {
    throw reviewError(400, 'Invalid review page.');
  }
  return { limit: size, offset: skip };
};

const listPublicReviews = async (db, productId, { userId, ...page } = {}) => {
  const product = await verifyProductExists(db, productId);
  const pagination = normalizedPage(page);
  if (isSampleProduct(product)) return { reviews: [], averageRating: null, reviewCount: 0, canReview: false, myReview: null, ...pagination };
  const [reviews, summary, orderId, own] = await Promise.all([
    db.query(`
      SELECT r.id, r.rating, r.comment, r.reviewer_name, r.created_at, r.updated_at
      FROM product_reviews r WHERE r.product_id = $1 AND ${publicReviewPredicate}
      ORDER BY r.created_at DESC, r.id DESC LIMIT $2 OFFSET $3
    `, [productId, pagination.limit, pagination.offset]),
    getReviewSummary(db, productId),
    userId ? findEligibleOrder(db, productId, userId) : Promise.resolve(null),
    userId ? db.query(`
      SELECT r.id, r.rating, r.comment, r.reviewer_name, r.status, r.created_at, r.updated_at,
        (${reviewEligibilitySql}) AS eligible
      FROM product_reviews r WHERE r.product_id = $1 AND r.user_id = $2
      LIMIT 1
    `, [productId, userId]) : Promise.resolve({ rows: [] }),
  ]);
  return {
    reviews: reviews.rows.map(row => mapReview(row)),
    ...summary,
    canReview: Boolean(orderId),
    myReview: own.rows.length ? mapReview(own.rows[0], { includeStatus: true }) : null,
    ...pagination,
  };
};

const submitReview = async (db, productId, user, input = {}) => {
  if (!user || !isProductId(user.id)) throw reviewError(401, 'Sign in to leave a review.');
  if (!isProductId(productId)) throw reviewError(400, 'A valid product id is required.');
  const { rating, comment } = validateReviewInput(input);
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    // Serialize review writes for the same product/customer. A unique DB
    // constraint independently prevents duplicate reviews.
    await client.query('SELECT pg_advisory_xact_lock($1::int, $2::int)', [productId, user.id]);
    const product = await verifyProductExists(client, productId, true);
    if (isSampleProduct(product)) throw reviewError(403, 'Sample catalogue items cannot receive purchase reviews.');
    const orderId = await findEligibleOrder(client, productId, user.id, true);
    if (!orderId) throw reviewError(403, 'A verified paid purchase is required to review this product. Test payments are not eligible.');
    const existing = await client.query('SELECT id FROM product_reviews WHERE product_id=$1 AND user_id=$2', [productId,user.id]);
    const result = await client.query(`
      INSERT INTO product_reviews (product_id, user_id, order_id, rating, comment, reviewer_name)
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT(product_id, user_id) DO UPDATE
      SET order_id = EXCLUDED.order_id,
          rating = EXCLUDED.rating,
          comment = EXCLUDED.comment,
          reviewer_name = EXCLUDED.reviewer_name,
          updated_at = CURRENT_TIMESTAMP
      RETURNING id,rating,comment,reviewer_name,status,created_at,updated_at
    `, [productId,user.id,orderId,rating,comment,reviewerDisplayName(user.full_name)]);
    const summary = await getReviewSummary(client, productId);
    await client.query('COMMIT');
    return { review: mapReview(result.rows[0], { includeStatus: true }), created: !existing.rows.length, ...summary };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const listAdminReviews = async (db, productId, page = {}) => {
  await verifyProductExists(db, productId);
  const pagination = normalizedPage(page);
  const [result,count] = await Promise.all([
    db.query(`
      SELECT r.id,r.rating,r.comment,r.reviewer_name,r.status,r.created_at,r.updated_at,
             r.moderation_reason,r.moderated_at, (${reviewEligibilitySql}) AS eligible
      FROM product_reviews r WHERE r.product_id=$1
      ORDER BY r.created_at DESC,r.id DESC LIMIT $2 OFFSET $3
    `, [productId,pagination.limit,pagination.offset]),
    db.query('SELECT COUNT(*)::int AS count FROM product_reviews WHERE product_id=$1', [productId]),
  ]);
  return {
    reviews: result.rows.map(row => ({ ...mapReview(row,{ includeStatus:true }), moderationReason: row.moderation_reason, moderatedAt: row.moderated_at })),
    count: Number(count.rows[0].count),
    ...pagination,
  };
};

const moderateReview = async (db, reviewId, adminId, { status, reason = '' } = {}) => {
  if (!isProductId(reviewId) || !isProductId(adminId)) throw reviewError(400,'A valid review id is required.');
  if (!['published','hidden'].includes(status) || typeof reason !== 'string' || reason.length > 300) {
    throw reviewError(400,'Choose published or hidden and a moderation reason of at most 300 characters.');
  }
  // Moderation can only change visibility, never fabricate/edit the customer's
  // star score or review text. Ineligible purchases remain hidden by read logic.
  const result = await db.query(`
    UPDATE product_reviews
    SET status=$1,moderation_reason=$2,moderated_by_admin_id=$3,moderated_at=CURRENT_TIMESTAMP
    WHERE id=$4
    RETURNING id,status
  `, [status, reason.trim() || null, adminId, reviewId]);
  if (!result.rows.length) throw reviewError(404,'Review not found.');
  return { id: result.rows[0].id, status: result.rows[0].status };
};

module.exports = {
  PUBLIC_PRODUCT_REVIEW_JOIN, ensureReviewSchema, listAdminReviews,
  listPublicReviews, moderateReview, reviewerDisplayName, submitReview, validateReviewInput,
};
