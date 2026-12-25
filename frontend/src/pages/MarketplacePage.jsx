import { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AccountDashboard } from '../components/AccountDashboard'
import { RatingSummary, ProductReviews } from '../components/ProductReviews'
import { LuxuryHeader, LuxuryHero, LuxuryCollections, LuxuryFooter, MobileShopNav } from '../components/LuxuryEditorial'
import { COLLECTIONS } from '../lib/collections'
import { useAuth } from '../hooks/useAuth'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { useStore } from '../hooks/useStore'
import { api, downloadPaymentProof } from '../lib/api'
import { formatCurrency } from '../utils/format'

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured first' },
  { value: 'price-asc', label: 'Price low to high' },
  { value: 'price-desc', label: 'Price high to low' },
  { value: 'name', label: 'Alphabetical' },
]

const TAB_ITEMS = [
  { icon: 'bi-house-door', label: 'Home', value: 'home' },
  { icon: 'bi-cart3', label: 'Cart', value: 'cart' },
  { icon: 'bi-bookmark-heart', label: 'Save', value: 'saved' },
  { icon: 'bi-person', label: 'Login/Sign up', value: 'account' },
]

const signInDefaults = {
  email: '',
  password: '',
}

const signUpDefaults = {
  email: '',
  fullName: '',
  acceptTerms: false,
  confirmPassword: '',
  newsletterOptIn: false,
  password: '',
  referralCode: '',
}

const PRODUCT_REFRESH_INTERVAL_MS = 15000
const PAGE_SIZE = 12
const CHECKOUT_INTENT_KEY = 'asteria-checkout-intent'
const PAYMENT_RETURN_KEY = 'asteria-payment-return'
function getSessionValue(key) { try { return window.sessionStorage.getItem(key) } catch { return null } }
function setSessionValue(key,value) { try { if(value)window.sessionStorage.setItem(key,value);else window.sessionStorage.removeItem(key) } catch { /* browsing session may disallow storage */ } }


const isSampleProduct = (product) => /sample|preview/i.test(String(product?.badge || ''))
const productFallback = (category) => COLLECTIONS.find(item => item.name === category)?.image || '/images/asteria-editorial.webp'
const resolveImage = (source) => source?.startsWith('/uploads/') && /^https?:/.test(import.meta.env.VITE_API_BASE_URL || '') ? new URL(source, import.meta.env.VITE_API_BASE_URL).href : source

function ProductImage({ product, className, loading, ...props }) {
  return <img className={className} loading={loading} src={resolveImage(product.imageUrl) || productFallback(product.category)} alt={isSampleProduct(product) ? product.name + ' — illustrative concept' : product.name} onError={event => {
    const fallback = productFallback(product.category)
    if (!event.currentTarget.src.endsWith(fallback)) event.currentTarget.src = fallback
  }} {...props}/>
}

const normalizeReferralCodeInput = (value) =>
  String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 16)

const getFeaturedVideoTitle = (video, index) =>
  String(video?.title || `Featured film ${index + 1}`).trim() || `Featured film ${index + 1}`

const createSettingsForm = (user) => ({
  defaultAddress: user?.defaultAddress || '',
  defaultCity: user?.defaultCity || '',
  defaultCountry: user?.defaultCountry || '',
  fullName: user?.fullName || '',
  newsletterOptIn: Boolean(user?.newsletterOptIn),
  phoneNumber: user?.phoneNumber || '',
})

const createCheckoutForm = (user) => ({
  address: user?.defaultAddress || '',
  city: user?.defaultCity || '',
  country: user?.defaultCountry || '',
  email: user?.email || '',
  name: user?.fullName || '',
  phone: user?.phoneNumber || '',
})

const FAVORITES_STORAGE_KEY = 'luxury-store-favorites'

const getStoredFavorites = () => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function FeaturedVideoShowcase({
  activeIndex,
  featuredVideos,
  onBrowseCollection,
  onSelectVideo,
  storeName,
}) {
  const activeVideo = featuredVideos[activeIndex] || featuredVideos[0] || null

  if (!activeVideo) {
    return null
  }

  return (
    <section className="go-featured-video-section">
      <div className="go-section-head">
        <div>
          <h2>Featured edit</h2>
          <p className="go-featured-video-kicker">A closer look at the house collection.</p>
        </div>
        <span className="go-featured-video-timer">THE HOUSE FILM</span>
      </div>

      <div className="go-featured-video-grid">
        <article className="go-featured-video-stage">
          <div className="go-featured-video-media">
            <video key={activeVideo.videoUrl} className="go-featured-video-player" controls muted playsInline preload="metadata" src={activeVideo.videoUrl} />
            <div className="go-featured-video-overlay">
              <span className="go-offer-badge">Asteria film</span>
              <p className="go-offer-eyebrow">{storeName || 'Asteria Luxury House'}</p>
              <h3>{getFeaturedVideoTitle(activeVideo, activeIndex)}</h3>
              <p>
                A moving look at the pieces, finish, and atmosphere behind today&apos;s standout edit.
              </p>
              <button className="go-primary-btn go-primary-btn--light" onClick={onBrowseCollection} type="button">
                Browse collection
              </button>
            </div>
          </div>
        </article>
      </div>

      <div className="go-indicators">
        {featuredVideos.map((video, index) => (
          <button
            key={`${video.videoUrl}-${index}`}
            aria-label={`View featured video ${index + 1}`}
            className={`go-indicator ${activeIndex === index ? 'active' : ''}`}
            onClick={() => onSelectVideo(index)}
            type="button"
          />
        ))}
      </div>
    </section>
  )
}

function ProductTile({ busy, isSaved, onAddToCart, onOpenProduct, onToggleSaved, product }) {
  const sample = isSampleProduct(product)
  const available = !sample && Number(product.stockQuantity || 0) > 0
  const handleTap = () => available ? onAddToCart(product.id) : onOpenProduct(product)
  const tapLabel = available ? `Add ${product.name} to bag` : `View ${product.name}`
  return (
    <article className="go-product-card retail-product-card" data-retail-reveal>
      <div className="go-product-media retail-product-media">
        <button type="button" className="lux-product-open" aria-label={tapLabel} onClick={handleTap} disabled={available&&busy}>
          <ProductImage product={product} className="go-product-image" loading="lazy" />
        </button>
        <span className={`retail-product-label ${sample?'retail-product-label--sample':''}`}>{sample?'Preview item':available?(product.badge || 'Available'):'Out of stock'}</span>
        <button aria-pressed={isSaved} aria-label={isSaved ? `Remove ${product.name} from saved items` : `Save ${product.name}`} className={`go-heart-btn ${isSaved?'saved':''}`} onClick={()=>onToggleSaved(product.id)} type="button">
          <i className={`bi ${isSaved?'bi-heart-fill':'bi-heart'}`} aria-hidden="true"/>
        </button>
      </div>
      <div className="go-product-content retail-product-content">
        <p className="go-product-category">{product.category}</p>
        <h3 className="go-product-title"><button type="button" aria-label={tapLabel} disabled={available&&busy} onClick={handleTap}>{product.name}</button></h3>
        <RatingSummary averageRating={product.averageRating} reviewCount={product.reviewCount}/>
        <div className={`retail-product-bottom ${available?'retail-product-bottom--available':''}`}>
          <div className="retail-product-price-block"><p className="go-product-price">{formatCurrency(product.price)}</p>{sample&&<span className="retail-indicative-price">Indicative · preview only</span>}</div>
          {available?<span className="retail-stock-caption">In stock</span>:<button className="retail-product-action" type="button" aria-label={`View details for ${product.name}`} onClick={()=>onOpenProduct(product)}><i className="bi bi-arrow-up-right" aria-hidden="true"/></button>}
        </div>
        {available&&<div className="retail-product-options">
          <button className="retail-add-button" type="button" aria-label={`Add ${product.name} to bag now`} disabled={busy} onClick={()=>onAddToCart(product.id)}><i className={`bi ${busy?'bi-arrow-repeat animate-spin':'bi-bag-plus'}`} aria-hidden="true"/>{busy?'Adding…':'Add to bag'}</button>
          <button className="retail-product-detail-button" type="button" aria-label={`View details for ${product.name}`} onClick={()=>onOpenProduct(product)}><span>Details</span><i className="bi bi-arrow-up-right" aria-hidden="true"/></button>
        </div>}
      </div>
    </article>
  )
}

function CartItemCard({ busyKey, item, onQuantityChange }) {
  return (
    <article className="go-cart-item">
      <img alt={item.name} className="go-cart-thumb" src={item.imageUrl} />
      <div className="go-cart-copy">
        <div>
          <p className="go-product-category">{item.category}</p>
          <h3>{item.name}</h3>
          <p className="go-cart-price">{formatCurrency(item.lineTotal)}</p>
        </div>

        <div className="go-qty-row">
          <div className="go-qty-pill">
            <button
              disabled={busyKey === item.productId}
              onClick={() => onQuantityChange(item.productId, item.quantity - 1)}
              type="button"
            >
              <i className="bi bi-dash" aria-hidden="true" />
            </button>
            <span>{item.quantity}</span>
            <button
              disabled={busyKey === item.productId || item.quantity >= item.stockQuantity}
              onClick={() => onQuantityChange(item.productId, item.quantity + 1)}
              type="button"
            >
              <i className="bi bi-plus" aria-hidden="true" />
            </button>
          </div>

          <button
            className="go-remove-link"
            disabled={busyKey === item.productId}
            onClick={() => onQuantityChange(item.productId, 0)}
            type="button"
          >
            Remove
          </button>
        </div>
      </div>
    </article>
  )
}

function AccountPanel({
  authMode,
  dashboard,
  emailVerificationEnabled,
  messageTone,
  message,
  onAuthModeChange,
  onRefreshOrders,
  onFieldChange,
  onForgotPassword,
  onReferralBlur,
  onResendVerification,
  onSettingsFieldChange,
  onSettingsSubmit,
  onSubmit,
  orders,
  previewUrl,
  referralChecking,
  referralMessage,
  referralTone,
  settingsForm,
  settingsMessage,
  settingsSubmitting,
  settingsTone,
  signInForm,
  signOut,
  signUpForm,
  submitting,
  user,
}) {
  const [showSignInPassword, setShowSignInPassword] = useState(false)
  const [showSignUpPassword, setShowSignUpPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const authSubtitle =
    authMode === 'signin'
      ? 'Sign in to continue exploring Asteria Luxury House.'
      : 'Create your account to start shopping with a smoother luxury checkout.'

  if (user) {
    return (
      <AccountDashboard
        dashboard={dashboard}
        emailVerificationEnabled={emailVerificationEnabled}
        message={message}
        messageTone={messageTone}
        onFieldChange={onSettingsFieldChange}
        onResendVerification={onResendVerification}
        onRefreshOrders={onRefreshOrders}
        onSettingsSubmit={onSettingsSubmit}
        orders={orders}
        previewUrl={previewUrl}
        settingsForm={settingsForm}
        settingsMessage={settingsMessage}
        settingsSubmitting={settingsSubmitting}
        settingsTone={settingsTone}
        signOut={signOut}
        user={user}
      />
    )
  }

  return (
    <section className="go-tab-panel go-reveal" data-reveal data-reveal-delay="40">
      <div className="go-auth-shell go-auth-shell--single">
        <div className="go-auth-card go-auth-card--single">
          <div className="go-auth-header">
            {authMode === 'signin' && <div className="go-auth-hero-mark">A</div>}
            <h2>{authMode === 'signin' ? 'Welcome Back!' : 'Create Account'}</h2>
            <p className="go-auth-subtitle">{authSubtitle}</p>
          </div>

          <form className="go-auth-form go-auth-form--plain" onSubmit={onSubmit}>
            {authMode === 'signup' && (
              <label className="go-field">
                <span>Full name</span>
                <div className="go-auth-input-wrap">
                  <i aria-hidden="true" className="bi bi-person-fill go-auth-input-icon" />
                  <input
                    name="fullName"
                    placeholder="Enter your full name"
                    required
                    type="text"
                    value={signUpForm.fullName}
                    onChange={onFieldChange}
                  />
                </div>
              </label>
            )}

            <label className="go-field">
              <span>{authMode === 'signin' ? 'Email address' : 'Email'}</span>
              <div className="go-auth-input-wrap">
                <i aria-hidden="true" className="bi bi-envelope-fill go-auth-input-icon" />
                <input
                  name="email"
                  placeholder="Enter your email"
                  required
                  type="email"
                  value={authMode === 'signin' ? signInForm.email : signUpForm.email}
                  onChange={onFieldChange}
                />
              </div>
            </label>

            <div className={authMode === 'signup' ? 'go-auth-field-grid' : ''}>
              <label className="go-field">
                <span>Password</span>
                <div className="go-auth-input-wrap">
                  <i aria-hidden="true" className="bi bi-lock-fill go-auth-input-icon" />
                  <input
                    name="password"
                    placeholder="Enter your password"
                    required
                    type={
                      authMode === 'signin'
                        ? showSignInPassword
                          ? 'text'
                          : 'password'
                        : showSignUpPassword
                          ? 'text'
                          : 'password'
                    }
                    value={authMode === 'signin' ? signInForm.password : signUpForm.password}
                    onChange={onFieldChange}
                  />
                  <button
                    className="go-auth-visibility-btn"
                    onClick={() =>
                      authMode === 'signin'
                        ? setShowSignInPassword((current) => !current)
                        : setShowSignUpPassword((current) => !current)
                    }
                    type="button"
                  >
                    <i
                      aria-hidden="true"
                      className={`bi ${
                        authMode === 'signin'
                          ? showSignInPassword
                            ? 'bi-eye-slash'
                            : 'bi-eye'
                          : showSignUpPassword
                            ? 'bi-eye-slash'
                            : 'bi-eye'
                      }`}
                    />
                  </button>
                </div>
              </label>

              {authMode === 'signup' && (
                <label className="go-field">
                  <span>Confirm password</span>
                  <div className="go-auth-input-wrap">
                    <i aria-hidden="true" className="bi bi-shield-lock-fill go-auth-input-icon" />
                    <input
                      name="confirmPassword"
                      placeholder="Confirm your password"
                      required
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={signUpForm.confirmPassword}
                      onChange={onFieldChange}
                    />
                    <button
                      className="go-auth-visibility-btn"
                      onClick={() => setShowConfirmPassword((current) => !current)}
                      type="button"
                    >
                      <i
                        aria-hidden="true"
                        className={`bi ${showConfirmPassword ? 'bi-eye-slash' : 'bi-eye'}`}
                      />
                    </button>
                  </div>
                </label>
              )}
            </div>

            {authMode === 'signin' && (
              <div className="go-auth-inline-row">
                <button className="go-auth-inline-action" onClick={onForgotPassword} type="button">
                  Forgot password?
                </button>
              </div>
            )}

            {authMode === 'signup' && (
              <>
                <div className="go-auth-separator">
                  <span>Optional</span>
                </div>

                <label className="go-field">
                  <span>Referral code</span>
                  <div className="go-auth-input-wrap">
                    <i aria-hidden="true" className="bi bi-gift-fill go-auth-input-icon" />
                    <input
                      name="referralCode"
                      placeholder="Enter referral code"
                      type="text"
                      value={signUpForm.referralCode}
                      onBlur={onReferralBlur}
                      onChange={onFieldChange}
                    />
                  </div>
                </label>

                {(referralMessage || referralChecking) && (
                  <div className={`go-auth-note-card ${referralTone || 'info'}`}>
                    <i
                      aria-hidden="true"
                      className={`bi ${
                        referralChecking
                          ? 'bi-arrow-repeat'
                          : referralTone === 'success'
                            ? 'bi-check-circle-fill'
                            : 'bi-info-circle-fill'
                      }`}
                    />
                    <p>{referralChecking ? 'Checking referral code...' : referralMessage}</p>
                  </div>
                )}

                <label className="go-auth-checkbox">
                  <input
                    checked={signUpForm.acceptTerms}
                    name="acceptTerms"
                    type="checkbox"
                    onChange={onFieldChange}
                  />
                  <span>
                    I agree to the <strong>Terms &amp; Conditions</strong>
                  </span>
                </label>
              </>
            )}

            <div className="go-auth-actions">
              <button className="go-primary-btn go-auth-submit" disabled={submitting} type="submit">
                {submitting ? 'Working...' : authMode === 'signin' ? 'Sign In' : 'Create Account'}
              </button>
              <button
                className="go-auth-secondary-btn"
                onClick={() => onAuthModeChange(authMode === 'signin' ? 'signup' : 'signin')}
                type="button"
              >
                {authMode === 'signin' ? 'Create free account' : 'Back to sign in'}
              </button>
            </div>
          </form>

          {message && (
            <div className={`go-inline-message ${messageTone}`}>
              <p>{message}</p>
              {previewUrl && (
                <a href={previewUrl} rel="noreferrer" target="_blank">
                  Open verification link
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function CheckoutSheet({
  error,
  formValues,
  isOpen,
  mailDelivered,
  isSubmitting,
  itemsCount,
  onChange,
  onClose,
  onPaymentMethodChange,
  onTrackOrder,
  onProofChange,
  onSubmit,
  order,
  orderPreviewUrl,
  proofToken,
  orderTotal,
  paymentConfig,
  paymentMethod,
  proofFileName,
}) {
  if (!isOpen) {
    return null
  }

  const bankTransferEnabled = Boolean(paymentConfig?.bankTransfer?.enabled)
  const paystackEnabled = Boolean(paymentConfig?.paystack?.enabled)
  const isBankTransfer = paymentMethod === 'bank_transfer'
  const orderIsBankTransfer = order?.paymentMethod === 'bank_transfer'
  const submitDisabled =
    isSubmitting || Boolean(getSessionValue(PAYMENT_RETURN_KEY)) || (isBankTransfer ? !bankTransferEnabled : !paystackEnabled)

  return (
    <div className="go-modal-backdrop">
      <div className="go-modal-card" role="dialog" aria-modal="true" aria-labelledby="checkout-title">
        <div className="go-modal-head">
          <div>
            <p>{order ? (orderIsBankTransfer?'Order received':'Order confirmed') : 'Checkout'}</p>
            <h2 id="checkout-title">{order ? order.orderNumber : 'Complete your order'}</h2>
          </div>
          <button aria-label="Close checkout" onClick={onClose} type="button" disabled={isSubmitting}>
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        {order ? (
          <div className="go-order-success">
            <div className={`go-success-banner ${orderIsBankTransfer ? 'pending' : ''}`}>
              <i
                className={`bi ${
                  orderIsBankTransfer ? 'bi-hourglass-split' : 'bi-check2-circle'
                }`}
                aria-hidden="true"
              />
              {orderIsBankTransfer ? 'Proof uploaded for review' : paymentConfig?.paystack?.mode==='test'?'Test payment verified — no real charge':'Payment verified and order confirmed'}
            </div>
            <div className="go-order-summary-grid">
              <div className="go-mini-card">
                <span>Total</span>
                <strong>{formatCurrency(order.total)}</strong>
              </div>
              <div className="go-mini-card">
                <span>Payment</span>
                <strong>{order.paymentMethod === 'paystack' ? 'Paystack' : 'Bank transfer'}</strong>
              </div>
              <div className="go-mini-card">
                <span>Status</span>
                <strong>{order.paymentStatus === 'paid' ? 'Paid' : 'Awaiting review'}</strong>
              </div>
            </div>
            <div className={`go-inline-message ${orderIsBankTransfer ? 'warning' : 'success'}`}>
              <p>
                {orderIsBankTransfer
                  ? 'Your proof of payment has been submitted. Our team will confirm the transfer and update your order.'
                  : 'Your payment has been confirmed and your order is now being prepared.'}
              </p>
              {order.paymentProofUrl && (
                <button className="go-text-link" type="button" onClick={()=>downloadPaymentProof(order.orderNumber,proofToken).catch(()=>window.alert("Payment proof could not be opened."))}>Download uploaded proof</button>
              )}
            </div>
            {orderPreviewUrl && (
              <div className={`go-inline-message ${mailDelivered ? 'success' : 'warning'}`}>
                <p>{orderIsBankTransfer ? 'Acknowledgement email is ready.' : 'Order confirmation is ready.'}</p>
                <a href={orderPreviewUrl} rel="noreferrer" target="_blank">
                  {orderIsBankTransfer ? 'Open acknowledgement preview' : 'Open confirmation preview'}
                </a>
              </div>
            )}
            <div className="retail-order-actions"><button className="go-primary-btn" onClick={onTrackOrder} type="button"><i className="bi bi-box-seam" aria-hidden="true"/> Track order</button><button className="go-secondary-btn" onClick={onClose} type="button">Return to bag</button></div>
          </div>
        ) : (
          <form className="go-checkout-form" onSubmit={onSubmit}>
            {paystackEnabled&&paymentConfig?.paystack?.mode==='test'&&!isBankTransfer&&<p className="retail-test-checkout" role="status"><i className="bi bi-shield-check" aria-hidden="true"/> Test checkout — no real charge</p>}
            <div className="go-checkout-banner">
              <strong>Choose how you want to pay</strong>
              <p>
                {itemsCount} item(s) will be linked to your account and processed through
                {isBankTransfer ? ' manual transfer review.' : ' secure Paystack checkout.'}
              </p>
            </div>

            <div className="go-checkout-grid">
              <label className="go-field">
                <span>Full name</span>
                <input
                  name="name"
                  placeholder="Ada Obi"
                  required
                  type="text"
                  value={formValues.name}
                  onChange={onChange}
                />
              </label>

              <label className="go-field">
                <span>Email</span>
                <input
                  name="email"
                  placeholder="ada@example.com"
                  required
                  type="email"
                  value={formValues.email}
                  onChange={onChange}
                />
              </label>

              <label className="go-field">
                <span>Phone</span>
                <input
                  name="phone"
                  placeholder="+1 555 123 4567"
                  type="tel"
                  value={formValues.phone}
                  onChange={onChange}
                />
              </label>

              <label className="go-field">
                <span>Country</span>
                <input
                  name="country"
                  placeholder="United States"
                  required
                  type="text"
                  value={formValues.country}
                  onChange={onChange}
                />
              </label>
            </div>

            <label className="go-field">
              <span>Address</span>
              <textarea
                name="address"
                placeholder="14 Riverstone Crescent"
                required
                value={formValues.address}
                onChange={onChange}
              />
            </label>

            <label className="go-field">
              <span>City</span>
              <input
                name="city"
                placeholder="New York"
                required
                type="text"
                value={formValues.city}
                onChange={onChange}
              />
            </label>

            <div className="go-payment-methods">
              <button
                className={`go-payment-method ${paymentMethod === 'paystack' ? 'active' : ''}`}
                disabled={!paystackEnabled}
                onClick={() => onPaymentMethodChange('paystack')}
                type="button"
              >
                <div className="go-payment-method__icon">
                  <i className="bi bi-credit-card-2-front" aria-hidden="true" />
                </div>
                <div>
                  <strong>{paymentConfig?.paystack?.mode==='test'?'Paystack — test mode':'Paystack'}</strong>
                  <span>
                    {paystackEnabled&&paymentConfig?.paystack?.mode==='test'?'Test checkout — no real charge.':paystackEnabled
                      ? 'Continue to a secure hosted card or bank checkout.'
                      : 'Paystack is not configured on this server yet.'}
                  </span>
                </div>
              </button>

              <button
                className={`go-payment-method ${paymentMethod === 'bank_transfer' ? 'active' : ''}`}
                disabled={!bankTransferEnabled}
                onClick={() => onPaymentMethodChange('bank_transfer')}
                type="button"
              >
                <div className="go-payment-method__icon">
                  <i className="bi bi-bank" aria-hidden="true" />
                </div>
                <div>
                  <strong>Bank transfer</strong>
                  <span>
                    {bankTransferEnabled
                      ? 'Transfer manually and upload proof for review.'
                      : 'Bank transfer is unavailable right now.'}
                  </span>
                </div>
              </button>
            </div>

            {isBankTransfer ? (
              <div className="go-bank-transfer-panel">
                <div className="go-bank-transfer-card">
                  <span>Bank</span>
                  <strong>{paymentConfig?.bankTransfer?.bankName || 'Bank details unavailable'}</strong>
                </div>
                <div className="go-bank-transfer-card">
                  <span>Account name</span>
                  <strong>{paymentConfig?.bankTransfer?.accountName || 'Unavailable'}</strong>
                </div>
                <div className="go-bank-transfer-card">
                  <span>Account number</span>
                  <strong>{paymentConfig?.bankTransfer?.accountNumber || 'Unavailable'}</strong>
                </div>

                <div className="go-transfer-note">
                  <i className="bi bi-info-circle" aria-hidden="true" />
                  <p>
                    {paymentConfig?.bankTransfer?.instructions ||
                      'Transfer the full amount, then upload proof of payment to complete submission.'}
                  </p>
                </div>

                <label className="go-proof-upload">
                  <input accept=".jpg,.jpeg,.png,.pdf" name="proof" type="file" onChange={onProofChange} />
                  <span className="go-proof-upload__cta">
                    <i className="bi bi-cloud-arrow-up" aria-hidden="true" />
                    {proofFileName ? 'Replace proof file' : 'Upload proof of payment'}
                  </span>
                  <small>
                    {proofFileName
                      ? proofFileName
                      : `Accepted: JPG, PNG, PDF up to ${paymentConfig?.bankTransfer?.maxProofSizeMb || 5}MB`}
                  </small>
                </label>
              </div>
            ) : (
              <div className="go-paystack-panel">
                <div className="go-paystack-panel__icon">
                  <i className="bi bi-shield-lock" aria-hidden="true" />
                </div>
                <div>
                  <strong>Hosted by Paystack</strong>
                  <p>
                    You will be redirected to Paystack to complete your payment securely, then
                    returned here for automatic verification.
                  </p>
                </div>
              </div>
            )}

            {error && <div className="go-inline-message warning">{error}</div>}

            <div className="go-checkout-summary">
              <div className="go-mini-card">
                <span>Items</span>
                <strong>{itemsCount}</strong>
              </div>
              <div className="go-mini-card">
                <span>Total</span>
                <strong>{formatCurrency(orderTotal)}</strong>
              </div>
            </div>

            <button className="go-primary-btn" disabled={submitDisabled} type="submit">
              {isSubmitting
                ? isBankTransfer
                  ? 'Submitting proof...'
                  : 'Redirecting to Paystack...'
                : isBankTransfer
                  ? 'Submit transfer proof'
                  : 'Continue to Paystack'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

function SignOutSheet({ isOpen, isSubmitting, onCancel, onConfirm }) {
  if (!isOpen) {
    return null
  }

  return (
    <div
      className="go-modal-backdrop"
      onClick={isSubmitting ? undefined : onCancel}
      role="presentation"
    >
      <div
        aria-labelledby="go-signout-title"
        aria-modal="true"
        className="go-modal-card go-modal-card--confirm"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="go-modal-head">
          <div>
            <p>Confirm sign out</p>
            <h2 id="go-signout-title">Leave your dashboard?</h2>
          </div>
          <button
            aria-label="Close sign out confirmation"
            disabled={isSubmitting}
            onClick={onCancel}
            type="button"
          >
            <i aria-hidden="true" className="bi bi-x-lg" />
          </button>
        </div>

        <div className="go-confirm-sheet">
          <p>
            Your orders, saved pieces, and profile details will still be here when you return.
            Would you like to sign out now?
          </p>

          <div className="go-confirm-sheet__actions">
            <button className="go-secondary-btn" disabled={isSubmitting} onClick={onCancel} type="button">
              No, stay here
            </button>
            <button className="go-primary-btn" disabled={isSubmitting} onClick={onConfirm} type="button">
              {isSubmitting ? 'Signing out...' : 'Yes, sign out'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function ProductDetailSheet({
  error,
  isCheckoutSubmitting,
  canCheckout,
  isLoading,
  isOpen,
  isSaving,
  onAddToCart,
  onClose,
  onProceedToCheckout,
  onReviewSummary,
  onReviewSignIn,
  reviewToken,
  product,
}) {
  if (!isOpen) {
    return null
  }

  const sample = isSampleProduct(product)
  const isOutOfStock = sample || Number(product?.stockQuantity || 0) <= 0

  return (
    <div className="go-modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="go-product-detail-title"
        aria-modal="true"
        className="go-modal-card go-modal-card--product"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="go-modal-head">
          <div>
            <p>{product?.category || 'Product details'}</p>
            <h2 id="go-product-detail-title">{product?.name || 'Loading product'}</h2>
          </div>
          <button aria-label="Close product details" onClick={onClose} type="button">
            <i aria-hidden="true" className="bi bi-x-lg" />
          </button>
        </div>

        {!product ? (
          <div className="go-product-detail go-product-detail--empty">
            <div className="go-empty-state go-empty-state--compact">
              <div className="go-spinner" />
              <p>Loading product details...</p>
            </div>
          </div>
        ) : (
          <div className="go-product-detail">
            <div className="go-product-detail__media">
              <ProductImage product={product} />
            </div>

            <div className="go-product-detail__copy">
              <div className="go-product-detail__chips">
                <span className="go-dashboard-chip">{product.category}</span>
                {product.badge && !sample ? <span className="go-dashboard-chip">{product.badge}</span> : null}
                <span className={`go-status-pill ${isOutOfStock ? 'neutral' : 'success'}`}>
                  {sample ? 'Illustrative preview' : isOutOfStock ? 'Out of stock' : 'In stock'}
                </span>
              </div>

              <RatingSummary averageRating={product.averageRating} reviewCount={product.reviewCount} detailed/>
              <div className="retail-detail-price-block"><p className="go-product-detail__price">{formatCurrency(product.price)}</p>{sample&&<span className="retail-indicative-price">Indicative price · not available for purchase</span>}</div>
              <p className="go-product-detail__description">{product.description}</p>

              <div className="go-product-detail__highlights">
                <article>
                  <span>Availability</span>
                  <strong>{sample ? 'Preview only' : isOutOfStock ? 'Currently unavailable' : 'Available'}</strong>
                </article>
                <article>
                  <span>Collection</span>
                  <strong>{product.category}</strong>
                </article>
              </div>

              {error ? (
                <div className="go-inline-message warning">
                  <p>{error}</p>
                </div>
              ) : null}

              {isLoading ? (
                <div className="go-inline-message success">
                  <p>Refreshing the latest product details...</p>
                </div>
              ) : null}

              {sample?<p className="retail-preview-note">This is an illustrative catalogue entry. Its displayed price is indicative; specifications, real stock and final selling price must be confirmed before sale.</p>:<div className="go-product-detail__actions">
                <button
                  className="go-secondary-btn"
                  disabled={isSaving || isOutOfStock}
                  onClick={() => onAddToCart(product.id, { showAddedSheet: false })}
                  type="button"
                >
                  {isSaving ? 'Adding...' : 'Add to cart'}
                </button>
                <button
                  className="go-primary-btn"
                  disabled={isCheckoutSubmitting || isOutOfStock || !canCheckout}
                  onClick={() => onProceedToCheckout(product)}
                  type="button"
                >
                  {!canCheckout ? 'Checkout unavailable' : isCheckoutSubmitting ? 'Opening checkout...' : 'Proceed to checkout'}
                </button>
              </div>}
            </div>
            <ProductReviews key={product.id} product={product} sample={sample} token={reviewToken} onSignIn={onReviewSignIn} onSummary={onReviewSummary}/>
          </div>
        )}
      </div>
    </div>
  )
}

export function MarketplacePage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    dashboard,
    loading: authLoading,
    orders,
    refreshProfile,
    resendVerification,
    signIn,
    signOut,
    signUp,
    updateSettings,
    user,
    token,
  } = useAuth()
  const {
    addToCart,
    busyKey,
    cart,
    cartLoading,
    changeQuantity,
    clearCart,
    initializePaystackCheckout,
    paymentConfig,
    submitBankTransfer,
    verifyPaystackCheckout,
  } = useStore()
  const { publicSettings } = useSiteSettings()
  const canCheckout = Boolean(paymentConfig?.paystack?.enabled || paymentConfig?.bankTransfer?.enabled)
  const paystackTestMode = Boolean(paymentConfig?.paystack?.enabled && paymentConfig?.paystack?.mode==='test')

  const initialTab = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState(
    TAB_ITEMS.some((item) => item.value === initialTab) ? initialTab : 'home',
  )
  const [allProducts, setAllProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [productError, setProductError] = useState('')
  const [catalogueRefresh, setCatalogueRefresh] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const selectedCategory = searchParams.get('category') || 'All'
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [sortOrder, setSortOrder] = useState('featured')
  const [featuredVideoIndex, setFeaturedVideoIndex] = useState(0)
  const [savedIds, setSavedIds] = useState(() => getStoredFavorites())
  const [flashMessage, setFlashMessage] = useState(null)
  const [recentlyAddedProduct, setRecentlyAddedProduct] = useState(null)
  const [selectedProductId, setSelectedProductId] = useState(null)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [productDetailOpen, setProductDetailOpen] = useState(false)
  const [productDetailLoading, setProductDetailLoading] = useState(false)
  const [productDetailError, setProductDetailError] = useState('')
  const [checkoutLaunchProductId, setCheckoutLaunchProductId] = useState(null)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [confirmedOrder, setConfirmedOrder] = useState(null)
  const [checkoutMailDelivered, setCheckoutMailDelivered] = useState(true)
  const [checkoutPreviewUrl, setCheckoutPreviewUrl] = useState('')
  const [checkoutIntent, setCheckoutIntent] = useState(()=>getSessionValue(CHECKOUT_INTENT_KEY)==='1')
  const addInFlight=useRef(new Set())
  const verifyingPayment=useRef(null)
  const [checkoutMethod, setCheckoutMethod] = useState('paystack')
  const [checkoutProofFile, setCheckoutProofFile] = useState(null)
  const [checkoutProofName, setCheckoutProofName] = useState('')
  const [checkoutForm, setCheckoutForm] = useState(() => createCheckoutForm(user))
  const [authMode, setAuthMode] = useState('signin')
  const [authSubmitting, setAuthSubmitting] = useState(false)
  const [authMessage, setAuthMessage] = useState(()=>searchParams.get('section')==='tracking'?'Sign in to view your order status and tracking information.':'')
  const [authMessageTone, setAuthMessageTone] = useState('success')
  const [authPreviewUrl, setAuthPreviewUrl] = useState('')
  const [referralChecking, setReferralChecking] = useState(false)
  const [referralMessage, setReferralMessage] = useState('')
  const [referralTone, setReferralTone] = useState('info')
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)
  const [logoutSubmitting, setLogoutSubmitting] = useState(false)
  const [settingsForm, setSettingsForm] = useState(() => createSettingsForm(user))
  const [settingsSubmitting, setSettingsSubmitting] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState('')
  const [settingsTone, setSettingsTone] = useState('success')
  const [signInForm, setSignInForm] = useState(signInDefaults)
  const [signUpForm, setSignUpForm] = useState(signUpDefaults)
  const deferredSearch = useDeferredValue(searchInput)
  const trackingSelected=activeTab==='account'&&searchParams.get('section')==='tracking'
  const selectedNavTab=trackingSelected?'tracking':activeTab
  const rememberCheckoutIntent=(value)=>{setSessionValue(CHECKOUT_INTENT_KEY,value?'1':null);setCheckoutIntent(value)}

  useEffect(() => {
    let ignore = false

    const loadProducts = async ({ silent = false } = {}) => {
      if (!silent) {
        setLoadingProducts(true)
        setProductError('')
      }

      try {
        const response = await api.getProducts({ sort: 'featured' })

        if (!ignore) {
          setAllProducts(response.products || [])
          setProductError('')
        }
      } catch (error) {
        if (!ignore && !silent) {
          setProductError('We could not connect to the collection right now. Please try again.')
          setFlashMessage({
            text: error.message || 'Unable to load the collection right now.',
            type: 'warning',
          })
        }
      } finally {
        if (!ignore && !silent) {
          setLoadingProducts(false)
        }
      }
    }

    const refreshSilently = () => {
      if (document.hidden) {
        return
      }

      loadProducts({ silent: true }).catch(() => {})
    }

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        refreshSilently()
      }
    }

    loadProducts()
    const timer = window.setInterval(refreshSilently, PRODUCT_REFRESH_INTERVAL_MS)
    window.addEventListener('focus', refreshSilently)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      ignore = true
      window.clearInterval(timer)
      window.removeEventListener('focus', refreshSilently)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [catalogueRefresh])

  useEffect(() => {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(savedIds))
  }, [savedIds])

  useEffect(() => {
    setSettingsMessage('')
    setSettingsTone('success')

    if (!user) {
      setSettingsForm(createSettingsForm(null))
      setCheckoutForm(createCheckoutForm(null))
      return
    }

    setSettingsForm(createSettingsForm(user))
    setCheckoutForm((current) => ({
      ...current,
      address: current.address || user.defaultAddress || '',
      city: current.city || user.defaultCity || '',
      country: current.country || user.defaultCountry || '',
      email: current.email || user.email || '',
      name: current.name || user.fullName || '',
      phone: current.phone || user.phoneNumber || '',
    }))
  }, [user])

  useEffect(() => {
    const nextTab = searchParams.get('tab')

    if (TAB_ITEMS.some((item) => item.value === nextTab)) {
      setActiveTab(nextTab)
      return
    }

    setActiveTab('home')
  }, [searchParams])

  useEffect(() => {
    const requestedMode = searchParams.get('mode')
    const requestedEmail = String(searchParams.get('email') || '').trim()
    const requestedReferralCode = normalizeReferralCodeInput(searchParams.get('ref'))
    const passwordResetComplete = searchParams.get('reset') === '1'
    const verified = searchParams.get('verified') === '1'

    if (requestedMode === 'signin' || requestedMode === 'signup') {
      setAuthMode(requestedMode)
    }

    if (requestedEmail) {
      setSignInForm((current) => ({
        ...current,
        email: requestedEmail,
        password: verified ? '' : current.password,
      }))
    }

    if (requestedReferralCode) {
      setAuthMode('signup')
      setSignUpForm((current) => ({
        ...current,
        referralCode: current.referralCode || requestedReferralCode,
      }))
    }

    if (verified && !user) {
      setAuthMode('signin')
      setAuthMessage('Email verified successfully. Sign in to continue to your dashboard.')
      setAuthMessageTone('success')
      setAuthPreviewUrl('')
      return
    }

    if (passwordResetComplete && !user) {
      setAuthMode('signin')
      setAuthMessage('Password updated successfully. Sign in with your new password to continue.')
      setAuthMessageTone('success')
      setAuthPreviewUrl('')
    }
  }, [searchParams, user])

  useEffect(() => {
    if (!flashMessage) {
      return
    }

    const timer = window.setTimeout(() => {
      setFlashMessage(null)
    }, 3500)

    return () => {
      window.clearTimeout(timer)
    }
  }, [flashMessage])

  useEffect(() => {
    if (!productDetailOpen || !selectedProductId) {
      return
    }

    let ignore = false

    setProductDetailLoading(true)
    setProductDetailError('')

    api
      .getProduct(selectedProductId)
      .then((response) => {
        if (!ignore) {
          setSelectedProduct(response.product)
        }
      })
      .catch((error) => {
        if (!ignore) {
          setProductDetailError(error.message || 'Unable to load the latest product details right now.')
        }
      })
      .finally(() => {
        if (!ignore) {
          setProductDetailLoading(false)
        }
      })

    return () => {
      ignore = true
    }
  }, [productDetailOpen, selectedProductId])

  useEffect(() => {
    if (!user || !checkoutIntent || authLoading || cartLoading || !canCheckout || recentlyAddedProduct) return
    // A callback to verify a payment must not start another checkout.
    if(searchParams.get('payment')==='paystack'||getSessionValue(PAYMENT_RETURN_KEY))return
    setSessionValue(CHECKOUT_INTENT_KEY,null)
    setCheckoutIntent(false)
    setSearchParams({tab:'cart'})
    setActiveTab('cart')
    if(!cart.summary.itemCount)return
    setCheckoutMethod(paymentConfig?.paystack?.enabled?'paystack':'bank_transfer')
    setCheckoutError('')
    setConfirmedOrder(null)
    setFlashMessage({text:'You are signed in. Continue with checkout.',type:'success'})
    setCheckoutOpen(true)
  },[checkoutIntent,user,authLoading,cartLoading,canCheckout,paymentConfig,cart.summary.itemCount,recentlyAddedProduct,searchParams,setSearchParams])

  useEffect(() => {
    if (!paymentConfig?.paystack?.enabled && paymentConfig?.bankTransfer?.enabled) setCheckoutMethod('bank_transfer')
  }, [paymentConfig])

  useEffect(() => {
    const callback = searchParams.get('payment')==='paystack' ? searchParams.get('reference') : null
    const reference=callback||getSessionValue(PAYMENT_RETURN_KEY)
    if(!reference||reference.length>180||authLoading||verifyingPayment.current===reference)return
    if(callback)setSessionValue(PAYMENT_RETURN_KEY,reference)
    if(!user||!token){
      setAuthMode('signin')
      setAuthMessage('Sign in to complete verification of your existing Paystack payment.')
      setAuthMessageTone('warning')
      setAuthPreviewUrl('')
      setActiveTab('account')
      if(searchParams.get('tab')!=='account'||searchParams.get('reference')!==reference)setSearchParams({tab:'account',mode:'signin',payment:'paystack',reference},{replace:true})
      return
    }
    verifyingPayment.current=reference
    setCheckoutOpen(true)
    setCheckoutSubmitting(true)
    setCheckoutError('')
    verifyPaystackCheckout({reference,token}).then(async response=>{
      setSessionValue(PAYMENT_RETURN_KEY,null)
      setSessionValue(CHECKOUT_INTENT_KEY,null)
      setCheckoutIntent(false)
      setConfirmedOrder(response.order)
      setCheckoutMailDelivered(response.mailDelivered!==false)
      setCheckoutPreviewUrl(response.mailPreviewUrl||'')
      setCheckoutMethod(response.order.paymentMethod||'paystack')
      setFlashMessage({text:response.message||'Payment verified and order placed successfully.',type:response.mailDelivered===false?'warning':'success'})
      await refreshProfile(token).catch(()=>{})
    }).catch(error=>{
      setCheckoutError((error.message||'Unable to verify this Paystack payment yet.')+' Refresh this page to retry verification. Do not pay again.')
      setFlashMessage({text:'Payment verification is incomplete. Do not pay again.',type:'warning'})
    }).finally(()=>{
      setCheckoutSubmitting(false)
      setActiveTab('cart')
      setSearchParams({tab:'cart'},{replace:true})
    })
  },[authLoading,refreshProfile,searchParams,setSearchParams,token,user,verifyPaystackCheckout])

  useEffect(()=>{
    if(!trackingSelected||!user||authLoading)return
    const timer=window.setTimeout(()=>{const tracking=document.getElementById('account-order-tracking');tracking?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});tracking?.focus({preventScroll:true})},80)
    return()=>window.clearTimeout(timer)
  },[trackingSelected,user,authLoading])

  const categories = useMemo(() => {
    const names = Array.from(new Set(allProducts.map((product) => product.category)))
    return ['All', ...names]
  }, [allProducts])

  const featuredVideos = useMemo(
    () =>
      Array.isArray(publicSettings.featuredVideos)
        ? publicSettings.featuredVideos
            .filter((video) => String(video?.videoUrl || '').trim())
            .slice(0, 5)
        : [],
    [publicSettings.featuredVideos],
  )

  useEffect(() => {
    setFeaturedVideoIndex((current) =>
      featuredVideos.length > 0 ? current % featuredVideos.length : 0,
    )
  }, [featuredVideos.length])

  const filteredProducts = useMemo(() => {
    const nextProducts = allProducts.filter((product) => {
      const categoryMatch = selectedCategory === 'All' || product.category === selectedCategory
      const searchMatch =
        !deferredSearch ||
        `${product.name} ${product.description} ${product.category}`
          .toLowerCase()
          .includes(deferredSearch.toLowerCase())

      return categoryMatch && searchMatch
    })

    const sorted = [...nextProducts]

    switch (sortOrder) {
      case 'price-asc':
        sorted.sort((left, right) => left.price - right.price)
        break
      case 'price-desc':
        sorted.sort((left, right) => right.price - left.price)
        break
      case 'name':
        sorted.sort((left, right) => left.name.localeCompare(right.name))
        break
      default:
        sorted.sort((left, right) => {
          if (left.featured !== right.featured) {
            return Number(right.featured) - Number(left.featured)
          }

          return right.id - left.id
        })
    }

    return sorted
  }, [allProducts, deferredSearch, selectedCategory, sortOrder])

  const savedProducts = useMemo(
    () => allProducts.filter((product) => savedIds.includes(product.id)),
    [allProducts, savedIds],
  )

  useEffect(()=>{
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches||!('IntersectionObserver' in window))return
    const observer=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){entry.target.classList.add('retail-visible-motion');observer.unobserve(entry.target)}}},{threshold:.1})
    document.querySelectorAll('[data-retail-reveal]:not(.retail-visible-motion)').forEach((element,index)=>{element.style.setProperty('--retail-reveal-delay',`${Math.min(index%4,3)*65}ms`);observer.observe(element)})
    return()=>observer.disconnect()
  },[activeTab,visibleCount,filteredProducts,savedProducts,loadingProducts])

  useEffect(()=>{
    if(!productDetailOpen&&!checkoutOpen&&!logoutDialogOpen)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    const active=document.activeElement
    const getDialog=()=>Array.from(document.querySelectorAll('.go-modal-card[aria-modal="true"]')).at(-1)
    const getFocusable=()=>Array.from(getDialog()?.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')||[]).filter(element=>element.getClientRects().length)
    const frame=window.requestAnimationFrame(()=>{const dialog=getDialog();if(dialog&&!dialog.contains(document.activeElement))getFocusable()[0]?.focus({preventScroll:true})})
    const handleKey=event=>{
      if(event.key==='Tab'){
        const items=getFocusable(),first=items[0],last=items.at(-1)
        if(!first)return
        if(event.shiftKey&&(document.activeElement===first||!getDialog()?.contains(document.activeElement))){event.preventDefault();last?.focus()}
        else if(!event.shiftKey&&(document.activeElement===last||!getDialog()?.contains(document.activeElement))){event.preventDefault();first.focus()}
      }
      if(event.key==='Escape'){
        if(logoutDialogOpen)setLogoutDialogOpen(false)
        else if(productDetailOpen)setProductDetailOpen(false)
        else if(checkoutOpen&&!checkoutSubmitting)setCheckoutOpen(false)
      }
    }
    document.addEventListener('keydown',handleKey)
    return()=>{window.cancelAnimationFrame(frame);document.body.style.overflow=previous;document.removeEventListener('keydown',handleKey);if(active instanceof HTMLElement&&active.isConnected)active.focus({preventScroll:true})}
  },[productDetailOpen,checkoutOpen,logoutDialogOpen,checkoutSubmitting])

  useEffect(()=>{
    if(activeTab==='home'&&!loadingProducts&&window.location.hash==='#marketplace-picks'){
      document.getElementById('marketplace-picks')?.scrollIntoView({behavior:'instant',block:'start'})
    }
  },[activeTab,loadingProducts])

  const setTab = (tab) => {
    setRecentlyAddedProduct(null)
    if(tab!=='account'&&tab!=='tracking'&&!user&&checkoutIntent)rememberCheckoutIntent(false)
    if (tab === 'home') {
      setSearchParams({})
      setSearchInput('')
      setVisibleCount(PAGE_SIZE)
    } else if (tab === 'tracking') {
      setAuthMode('signin')
      if(!user){setAuthMessage('Sign in to view your order status and tracking information.');setAuthMessageTone('success');setAuthPreviewUrl('')}
      setSearchParams({tab:'account',mode:'signin',section:'tracking'})
      setActiveTab('account')
      window.scrollTo({top:0,behavior:'instant'})
      return
    } else if (tab === 'account') {
      setSearchParams({tab,mode:authMode})
    } else {
      setSearchParams({tab})
    }
    setActiveTab(tab)
    window.scrollTo({top:0,behavior:'instant'})
  }

  const handleSearchChange = (event) => {
    setSearchInput(event.target.value)
    setVisibleCount(PAGE_SIZE)
  }

  const handleCategoryChange = (category) => {
    startTransition(() => {
      setVisibleCount(PAGE_SIZE)
      setActiveTab('home')
      setSearchParams(category==='All'?{}:{category})
    })
  }

  const handleSortChange = (nextSort) => {
    setVisibleCount(PAGE_SIZE)
    setSortOrder(nextSort)
  }

  const handleBrowseCollection = () => {
    handleCategoryChange('All')
    setSearchInput('')

    if (typeof document !== 'undefined') {
      document.getElementById('marketplace-picks')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }
  }

  const toggleSaved = (productId) => {
    setSavedIds((current) =>
      current.includes(productId)
        ? current.filter((savedId) => savedId !== productId)
        : [...current, productId],
    )
  }

  const handleOpenProduct = (product) => {
    setSelectedProduct(product)
    setSelectedProductId(product.id)
    setProductDetailError('')
    setProductDetailOpen(true)
  }

  const handleCloseProduct = () => {
    setProductDetailOpen(false)
    setProductDetailError('')
  }

  const handleAddToCart = async (productId, options = {}) => {
    const item = allProducts.find(product => product.id === productId) || selectedProduct
    if (!item || isSampleProduct(item) || Number(item.stockQuantity || 0) <= 0 || addInFlight.current.has(productId))return null
    addInFlight.current.add(productId)
    const {
      flashText = 'Item added to cart.',
      showAddedSheet = true,
    } = options

    try {
      const response = await addToCart(productId)
      const matchedProduct = allProducts.find((product) => product.id === productId) || selectedProduct

      if (showAddedSheet) {
        setRecentlyAddedProduct(matchedProduct || null)
      } else {
        setRecentlyAddedProduct(null)
      }

      if(!showAddedSheet)setFlashMessage({text:flashText,type:'success'})
      return response
    } catch (error) {
      setFlashMessage({
        text: error.message || 'Unable to update cart.',
        type: 'warning',
      })
      return null
    } finally { addInFlight.current.delete(productId) }
  }

  const handleProceedToCheckout = async (product) => {
    if (isSampleProduct(product) || !canCheckout) return
    setCheckoutLaunchProductId(product.id)

    try {
      const response = await handleAddToCart(product.id, {
        flashText: 'Item added to cart. Opening checkout...',
        showAddedSheet: false,
      })

      if (!response) {
        return
      }

      handleCloseProduct()
      await new Promise((resolve) => window.requestAnimationFrame(() => resolve()))
      handleRequestCheckout()
    } finally {
      setCheckoutLaunchProductId(null)
    }
  }

  const handleQuantityChange = async (productId, quantity) => {
    try {
      await changeQuantity(productId, quantity)
    } catch (error) {
      setFlashMessage({
        text: error.message || 'Unable to update cart.',
        type: 'warning',
      })
    }
  }

  const handleClearCart = async () => {
    try {
      await clearCart()
    } catch (error) {
      setFlashMessage({
        text: error.message || 'Unable to clear cart.',
        type: 'warning',
      })
    }
  }

  const handleFieldChange = (event) => {
    const { checked, name, type, value } = event.target
    const nextValue =
      name === 'referralCode'
        ? normalizeReferralCodeInput(value)
        : type === 'checkbox'
          ? checked
          : value

    if (name === 'email' || name === 'password') {
      const updater = authMode === 'signin' ? setSignInForm : setSignUpForm

      updater((current) => ({
        ...current,
        [name]: nextValue,
      }))
    }

    if (
      name === 'confirmPassword' ||
      name === 'acceptTerms' ||
      name === 'fullName' ||
      name === 'newsletterOptIn' ||
      name === 'referralCode'
    ) {
      setSignUpForm((current) => ({
        ...current,
        [name]: nextValue,
      }))

      if (name === 'referralCode') {
        setReferralChecking(false)
        setReferralMessage('')
        setReferralTone('info')
      }
    }

    if (['name', 'email', 'phone', 'country', 'city', 'address'].includes(name)) {
      setCheckoutForm((current) => ({
        ...current,
        [name]: nextValue,
      }))
    }
  }

  const handleReferralBlur = async () => {
    if (authMode !== 'signup') {
      return
    }

    const referralCode = normalizeReferralCodeInput(signUpForm.referralCode)

    if (!referralCode) {
      setReferralChecking(false)
      setReferralMessage('')
      setReferralTone('info')
      return
    }

    setReferralChecking(true)

    try {
      const response = await api.lookupReferral(referralCode)
      setReferralMessage(response.message || '')
      setReferralTone(response.valid ? 'success' : 'warning')
    } catch (error) {
      setReferralMessage(error.message || 'Unable to validate the referral code right now.')
      setReferralTone('warning')
    } finally {
      setReferralChecking(false)
    }
  }

  const handleForgotPassword = () => {
    const nextParams = new URLSearchParams()
    const email = String(signInForm.email || '').trim().toLowerCase()

    if (email) {
      nextParams.set('email', email)
    }

    navigate(`/reset-password${nextParams.toString() ? `?${nextParams.toString()}` : ''}`)
  }

  const handleSettingsFieldChange = (event) => {
    const { checked, name, type, value } = event.target
    const nextValue = type === 'checkbox' ? checked : value

    setSettingsForm((current) => ({
      ...current,
      [name]: nextValue,
    }))
  }

  const resetCheckoutState = ({ keepOrder = false } = {}) => {
    setCheckoutError('')
    setCheckoutPreviewUrl('')
    setCheckoutMailDelivered(true)
    setCheckoutProofFile(null)
    setCheckoutProofName('')

    if (!keepOrder) {
      setConfirmedOrder(null)
    }
  }

  const handlePaymentMethodChange = (nextMethod) => {
    setCheckoutMethod(nextMethod)
    setCheckoutError('')
  }

  const handleProofChange = (event) => {
    const file = event.target.files?.[0] || null
    setCheckoutProofFile(file)
    setCheckoutProofName(file?.name || '')
  }

  const handleAuthModeChange = (nextMode) => {
    const nextParams = new URLSearchParams(searchParams)

    nextParams.set('tab', 'account')
    nextParams.set('mode', nextMode)
    nextParams.delete('reset')
    nextParams.delete('verified')

    if (nextMode === 'signup') {
      nextParams.delete('email')
    }

    setSearchParams(nextParams)
    setAuthMode(nextMode)
    setAuthMessage('')
    setAuthPreviewUrl('')
    setAuthMessageTone('success')

    if (nextMode !== 'signup') {
      setReferralChecking(false)
      setReferralMessage('')
      setReferralTone('info')
    }
  }

  const handleAuthSubmit = async (event) => {
    event.preventDefault()
    setAuthMessage('')
    setAuthPreviewUrl('')

    if (authMode === 'signup') {
      if (signUpForm.password !== signUpForm.confirmPassword) {
        setAuthMessage('Passwords do not match.')
        setAuthMessageTone('warning')
        return
      }

      if (!signUpForm.acceptTerms) {
        setAuthMessage('Accept the terms and conditions before creating your account.')
        setAuthMessageTone('warning')
        return
      }
    }

    setAuthSubmitting(true)

    try {

      if (authMode === 'signin') {
        const response = await signIn({
          ...signInForm,
        })
        if(!checkoutIntent&&!getSessionValue(PAYMENT_RETURN_KEY)){const next=new URLSearchParams(searchParams);next.set('tab','account');next.delete('mode');next.delete('reset');next.delete('verified');setSearchParams(next)}
        setAuthMessage(response.message)
        setAuthMessageTone('success')
      } else {
        const { confirmPassword: _confirmPassword, ...signUpPayload } = signUpForm
        const response = await signUp({
          ...signUpPayload,
        })

        if (response.requiresEmailVerification === false) {
          if(!checkoutIntent&&!getSessionValue(PAYMENT_RETURN_KEY)){const next=new URLSearchParams(searchParams);next.set('tab','account');next.delete('mode');setSearchParams(next);setActiveTab('account')}
          setAuthMessage(response.message || 'Account created successfully. Welcome to your dashboard.')
          setAuthMessageTone('success')
          setAuthPreviewUrl('')
          setFlashMessage({
            text: response.message || 'Account created successfully.',
            type: 'success',
          })
          return
        }

        const verificationParams = new URLSearchParams()

        verificationParams.set('email', signUpForm.email)
        verificationParams.set('sent', '1')
        if(trackingSelected)verificationParams.set('section','tracking')

        if (response.mailMode) {
          verificationParams.set('mailMode', response.mailMode)
        }

        if (response.mailDelivered === false) {
          verificationParams.set('delivery', 'warning')
        }

        if (response.verificationPreviewUrl) {
          verificationParams.set('preview', response.verificationPreviewUrl)
        }

        navigate(`/verify-email?${verificationParams.toString()}`)
        return
      }
    } catch (error) {
      setAuthMessage(error.message || 'Unable to continue.')
      setAuthMessageTone('warning')
    } finally {
      setAuthSubmitting(false)
    }
  }

  const handleResendVerification = async () => {
    setAuthSubmitting(true)
    setAuthMessage('')
    setAuthPreviewUrl('')

    try {
      const response = await resendVerification(user?.email || (authMode === 'signin' ? signInForm.email : signUpForm.email))
      setAuthMessage(response.message)
      setAuthPreviewUrl(response.verificationPreviewUrl || '')
      setAuthMessageTone(response.mailDelivered === false ? 'warning' : 'success')
    } catch (error) {
      setAuthMessage(error.message || 'Unable to resend verification.')
      setAuthMessageTone('warning')
    } finally {
      setAuthSubmitting(false)
    }
  }

  const handleSettingsSubmit = async (event) => {
    event.preventDefault()
    setSettingsSubmitting(true)
    setSettingsMessage('')

    try {
      const response = await updateSettings(settingsForm)

      setSettingsForm(createSettingsForm(response.user))
      setCheckoutForm(createCheckoutForm(response.user))
      setSettingsMessage(response.message || 'Account settings updated successfully.')
      setSettingsTone('success')
      setFlashMessage({
        text: 'Your dashboard settings have been updated.',
        type: 'success',
      })
    } catch (error) {
      setSettingsMessage(error.message || 'Unable to update account settings.')
      setSettingsTone('warning')
    } finally {
      setSettingsSubmitting(false)
    }
  }

  const handleRequestSignOut = () => {
    setLogoutDialogOpen(true)
  }

  const handleCancelSignOut = () => {
    if (logoutSubmitting) {
      return
    }

    setLogoutDialogOpen(false)
  }

  const handleConfirmSignOut = async () => {
    if (logoutSubmitting) {
      return
    }

    setLogoutSubmitting(true)

    try {
      signOut()
      setLogoutDialogOpen(false)
      setActiveTab('account')
      setAuthMode('signin')
      setAuthMessage('You have been signed out. Sign in again whenever you are ready.')
      setAuthMessageTone('success')
      setAuthPreviewUrl('')
      setSettingsMessage('')
      setSettingsTone('success')
      setSignInForm(signInDefaults)
      setSignUpForm(signUpDefaults)
      setSettingsForm(createSettingsForm(null))
      setCheckoutForm(createCheckoutForm(null))
      setCheckoutOpen(false)
      rememberCheckoutIntent(false)
      setSessionValue(PAYMENT_RETURN_KEY,null)
      resetCheckoutState()
      setSearchParams({ tab: 'account', mode: 'signin' })
      setFlashMessage({
        text: 'Signed out successfully.',
        type: 'success',
      })
    } finally {
      setLogoutSubmitting(false)
    }
  }

  const handleRequestCheckout = () => {
    if(getSessionValue(PAYMENT_RETURN_KEY)){setFlashMessage({text:'Your previous payment still needs verification. Do not pay again; refresh the page and sign in to verify.',type:'warning'});return}
    setRecentlyAddedProduct(null)
    if (!canCheckout) {
      setFlashMessage({text:'Online payments are not available at the moment. Contact the store for assistance.',type:'warning'})
      return
    }
    if (!user) {
      rememberCheckoutIntent(true)
      setAuthMode('signin')
      setAuthMessage('Sign in or create an account before checkout. Your cart is saved and waiting for you.')
      setAuthMessageTone('warning')
      setAuthPreviewUrl('')
      setSearchParams({tab:'account',mode:'signin'})
      setActiveTab('account')
      window.scrollTo({top:0,behavior:'instant'})
      setFlashMessage({
        text: 'Please sign in or create an account before checkout.',
        type: 'warning',
      })
      return
    }

    setTab('cart')
    resetCheckoutState()
    if (!paymentConfig?.paystack?.enabled && !paymentConfig?.bankTransfer?.enabled) {
      setCheckoutError(
        'Online payments are not available at the moment. Please contact the store for assistance.',
      )
    }
    setCheckoutMethod(
      paymentConfig?.paystack?.enabled || !paymentConfig?.bankTransfer?.enabled
        ? 'paystack'
        : 'bank_transfer',
    )
    setCheckoutOpen(true)
  }

  const handleCheckoutSubmit = async (event) => {
    event.preventDefault()
    if(!canCheckout||getSessionValue(PAYMENT_RETURN_KEY)){setCheckoutError('Payment is unavailable or the previous payment still needs verification. Please do not pay again.');return}
    setCheckoutSubmitting(true)
    setCheckoutError('')

    try {
      if (checkoutMethod === 'paystack') {
        const response = await initializePaystackCheckout({
          customer: checkoutForm,
          notes: '',
          token,
        })

        setFlashMessage({
          text: 'Redirecting to Paystack secure checkout...',
          type: 'success',
        })
        window.location.assign(response.authorizationUrl)
        return
      }

      if (!checkoutProofFile) {
        setCheckoutError('Upload a proof of payment before submitting a bank transfer order.')
        return
      }

      const response = await submitBankTransfer({
        customer: checkoutForm,
        notes: '',
        proofFile: checkoutProofFile,
        token,
      })

      setConfirmedOrder(response.order)
      setCheckoutMailDelivered(response.mailDelivered !== false)
      setCheckoutPreviewUrl(response.mailPreviewUrl || '')
      setCheckoutProofFile(null)
      setCheckoutProofName('')
      setFlashMessage({
        text: response.message || 'Proof uploaded successfully.',
        type: response.mailDelivered === false ? 'warning' : 'success',
      })
      await refreshProfile(token).catch(() => {})
    } catch (error) {
      const message = error.message || 'Checkout failed.'

      if (/authentication required|sign in|sign up/i.test(message)) {
        setCheckoutOpen(false)
        rememberCheckoutIntent(true)
        setAuthMode('signin')
        setAuthMessage('Sign in or create an account before checkout. Your cart is still available.')
        setAuthMessageTone('warning')
        setAuthPreviewUrl('')
        setTab('account')
        setFlashMessage({
          text: 'Please sign in or create an account before checkout.',
          type: 'warning',
        })
      } else {
        setCheckoutError(message)
      }
    } finally {
      setCheckoutSubmitting(false)
    }
  }

  const isGuestAuthView = activeTab === 'account' && !user
  const storeName = publicSettings.storeName || 'Asteria Luxury House'
  const oldHeadlines = ['What would you love to collect today?', 'Discover signature watches, rings, and rare jewelry.', 'Curated luxury pieces, delivered with a smoother experience.', 'Objects of distinction.']
  const configuredHeadline = publicSettings.heroHeadlines?.[0]
  const headline = configuredHeadline && !oldHeadlines.includes(configuredHeadline) ? configuredHeadline : 'Make it yours.'
  const browseCategory = (category='All') => {
    handleCategoryChange(category)
    setSearchInput('')
    window.setTimeout(()=>document.getElementById('marketplace-picks')?.scrollIntoView({behavior:'smooth',block:'start'}), 80)
  }
  const openSearch = () => {
    setTab('home')
    window.setTimeout(()=>{document.getElementById('marketplace-picks')?.scrollIntoView({behavior:'smooth',block:'start'});document.getElementById('lux-catalogue-search')?.focus({preventScroll:true})}, 80)
  }
  return (
    <div className="asteria-storefront">
      <LuxuryHeader settings={publicSettings} storeName={storeName} user={user} activeTab={selectedNavTab} cartCount={cart.summary.itemCount} onTabChange={setTab} onBrowse={browseCategory} onSearch={openSearch}/>
      <main className="go-app-shell">
        <div className={`go-app-inner ${isGuestAuthView?'go-app-inner--auth':''}`}>
          <section className={`go-content-shell ${activeTab==='home'?'lux-home-content':'go-content-shell--compact'}`}>
            {activeTab === 'home' && (
              <>
                <LuxuryHero settings={publicSettings} headline={headline} onBrowse={browseCategory}/>
                <LuxuryCollections settings={publicSettings} selectedCategory={selectedCategory} onBrowse={browseCategory} extraCategories={categories}/>
                <section id="marketplace-picks" className="lux-catalogue retail-catalogue" data-retail-reveal aria-labelledby="catalogue-title">
                  <div className="retail-section-header"><div><p className="retail-eyebrow">SHOP ASTERIA</p><h2 id="catalogue-title">{selectedCategory==='All'?'All pieces':selectedCategory}</h2></div><span className="retail-result-count" aria-live="polite">{loadingProducts?'Loading…':productError?'Unavailable':`${filteredProducts.length} ${filteredProducts.length===1?'piece':'pieces'}`}</span></div>
                  <div className="retail-catalogue-toolbar">
                    <div className="retail-filter-chips" aria-label="Filter by category">{['All',...Array.from(new Set([...COLLECTIONS.map(x=>x.name),...categories.filter(x=>x!=='All')]))].map(category=><button type="button" key={category} aria-pressed={selectedCategory===category} onClick={()=>handleCategoryChange(category)} className={selectedCategory===category?'active':''}>{category==='All'?'All pieces':category}</button>)}</div>
                    <div className="retail-search-sort">
                      <label className="retail-search-input"><i className="bi bi-search" aria-hidden="true"/><input id="lux-catalogue-search" aria-label="Search the collection" placeholder="Search pieces" type="search" value={searchInput} onChange={handleSearchChange}/></label>
                      <label className="retail-sort"><span>Sort by</span><select aria-label="Sort products" value={sortOrder} onChange={e=>handleSortChange(e.target.value)}>{SORT_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
                    </div>
                  </div>
                  {!loadingProducts && !productError && filteredProducts.some(isSampleProduct) && <p className="retail-sample-disclaimer"><i className="bi bi-info-circle" aria-hidden="true"/> Preview catalogue. Prices shown for preview items are indicative, and those items are not yet available to purchase.</p>}
                  {loadingProducts?<div className="go-grid" aria-label="Loading collection">{Array.from({length:8},(_,i)=><div key={i} className="go-product-skeleton"/>)}</div>:productError?<div className="go-empty-state lux-catalogue-empty" role="status"><i className="bi bi-wifi-off" aria-hidden="true"/><h3>Collection temporarily unavailable</h3><p>{productError}</p><button type="button" className="go-primary-btn" onClick={()=>setCatalogueRefresh(x=>x+1)}>Try again</button></div>:filteredProducts.length===0?<div className="go-empty-state lux-catalogue-empty"><i className="bi bi-gem" aria-hidden="true"/><h3>{selectedCategory==='All'&&!searchInput?'Coming to the collection':'No matching pieces'}</h3><p>{selectedCategory==='All'&&!searchInput?'Product listings will appear here when published.':'Try another category or change your search.'}</p>{(selectedCategory!=='All'||searchInput)&&<button type="button" className="go-secondary-btn" onClick={()=>browseCategory('All')}>View all pieces</button>}</div>:<>
                    <div className="go-grid">{filteredProducts.slice(0,visibleCount).map(product=><ProductTile key={product.id} busy={busyKey===product.id} isSaved={savedIds.includes(product.id)} onAddToCart={handleAddToCart} onOpenProduct={handleOpenProduct} onToggleSaved={toggleSaved} product={product}/>)}</div>
                    {filteredProducts.length>visibleCount&&<div className="retail-load-more"><p>Showing {Math.min(visibleCount,filteredProducts.length)} of {filteredProducts.length} pieces</p><button type="button" className="go-secondary-btn" onClick={()=>setVisibleCount(count=>count+PAGE_SIZE)}>Load more pieces <i className="bi bi-plus-lg" aria-hidden="true"/></button></div>}
                  </>}
                </section>
                {featuredVideos.length>0&&<FeaturedVideoShowcase activeIndex={featuredVideoIndex} featuredVideos={featuredVideos} onBrowseCollection={handleBrowseCollection} onSelectVideo={setFeaturedVideoIndex} storeName={storeName}/>}
                <section className="retail-client-strip" data-retail-reveal><div><p className="retail-eyebrow">ASTERIA CLIENT CARE</p><h2>Questions about a piece?</h2><p>Ask us about the collection or get assistance with an existing order.</p></div><button type="button" className="retail-text-button" onClick={()=>navigate('/contact')}>Contact client care <i className="bi bi-arrow-right" aria-hidden="true"/></button></section>
              </>
            )}
            {activeTab === 'cart' && (
              <section className="go-tab-panel go-reveal" data-reveal data-reveal-delay="40">
                <div className="go-section-head">
                  <h2>My cart</h2>
                  {cart.items.length > 0 && (
                    <button className="go-text-link" onClick={handleClearCart} type="button">
                      Clear all
                    </button>
                  )}
                </div>

                {cartLoading ? (
                  <div className="go-empty-state">
                    <div className="go-spinner" />
                    <p>Loading your cart...</p>
                  </div>
                ) : cart.items.length === 0 ? (
                  <div className="go-empty-state">
                    <i className="bi bi-bag-heart" aria-hidden="true" />
                    <p>Your cart is empty.</p>
                  </div>
                ) : (
                  <>
                    <div className="lux-cart-layout"><div className="go-cart-list">
                      {cart.items.map((item) => (
                        <CartItemCard
                          key={item.productId}
                          busyKey={busyKey}
                          item={item}
                          onQuantityChange={handleQuantityChange}
                        />
                      ))}
                    </div>

                    <div className="go-cart-summary">
                      {paystackTestMode&&<p className="retail-test-checkout" role="status"><i className="bi bi-shield-check" aria-hidden="true"/> Paystack test checkout — no real charge</p>}
                      <div className="go-cart-note">
                        <strong>Ready to order?</strong>
                        <p>{canCheckout?'Review your pieces and continue to an available payment method.':'Online payments are currently unavailable. No payment will be accepted at this time.'}</p>
                      </div>
                      <div className="go-summary-line">
                        <span>Items</span>
                        <strong>{cart.summary.itemCount}</strong>
                      </div>
                      <div className="go-summary-line">
                        <span>Subtotal</span>
                        <strong>{formatCurrency(cart.summary.subtotal)}</strong>
                      </div>
                      <div className="go-summary-line">
                        <span>Shipping</span>
                        <strong>
                          {cart.summary.shippingFee === 0
                            ? 'Complimentary'
                            : formatCurrency(cart.summary.shippingFee)}
                        </strong>
                      </div>
                      <div className="go-summary-line total">
                        <span>Total</span>
                        <strong>{formatCurrency(cart.summary.total)}</strong>
                      </div>
                      <button className="go-primary-btn" onClick={handleRequestCheckout} type="button" disabled={!canCheckout}>
                        {canCheckout?'Proceed to checkout':'Checkout unavailable'}
                      </button>
                    </div></div>
                  </>
                )}
              </section>
            )}

            {activeTab === 'saved' && (
              <section className="go-tab-panel go-reveal" data-reveal data-reveal-delay="40">
                <div className="go-section-head">
                  <h2>Saved items</h2>
                </div>

                {savedProducts.length === 0 ? (
                  <div className="go-empty-state">
                    <i className="bi bi-bookmark-heart" aria-hidden="true" />
                    <p>Save pieces you want to revisit later.</p>
                  </div>
                ) : (
                  <div className="go-grid">
                    {savedProducts.map((product) => (
                      <ProductTile
                        key={product.id}
                        busy={busyKey === product.id}
                        isSaved={savedIds.includes(product.id)}
                        onAddToCart={handleAddToCart}
                        onOpenProduct={handleOpenProduct}
                        onToggleSaved={toggleSaved}
                        product={product}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeTab === 'account' && (
              <AccountPanel
                authMode={authMode}
                dashboard={dashboard}
                emailVerificationEnabled={publicSettings.emailVerificationEnabled !== false}
                message={authMessage}
                messageTone={authMessageTone}
                onAuthModeChange={handleAuthModeChange}
                onFieldChange={handleFieldChange}
                onForgotPassword={handleForgotPassword}
                onReferralBlur={handleReferralBlur}
                onResendVerification={handleResendVerification}
                onRefreshOrders={()=>token&&refreshProfile(token).then(()=>setFlashMessage({text:'Order status updated.',type:'success'})).catch(()=>setFlashMessage({text:'Unable to refresh order status. Please try again.',type:'warning'}))}
                onSettingsFieldChange={handleSettingsFieldChange}
                onSettingsSubmit={handleSettingsSubmit}
                onSubmit={handleAuthSubmit}
                orders={orders}
                previewUrl={authPreviewUrl}
                referralChecking={referralChecking}
                referralMessage={referralMessage}
                referralTone={referralTone}
                settingsForm={settingsForm}
                settingsMessage={settingsMessage}
                settingsSubmitting={settingsSubmitting}
                settingsTone={settingsTone}
                signInForm={signInForm}
                signOut={handleRequestSignOut}
                signUpForm={signUpForm}
                submitting={authSubmitting}
                user={user}
              />
            )}
          </section>
        </div>
        {activeTab==='home'&&<LuxuryFooter settings={publicSettings} storeName={storeName} supportEmail={publicSettings.supportEmail} supportPhone={publicSettings.supportPhone} onBrowse={browseCategory} onAccount={()=>setTab('account')} onTracking={()=>setTab('tracking')} onSaved={()=>setTab('saved')} onCart={()=>setTab('cart')}/>}

        <MobileShopNav activeTab={selectedNavTab} cartCount={cart.summary.itemCount} onTabChange={setTab}/>
        {flashMessage && <div role="status" className={`go-toast ${flashMessage.type}`}>{flashMessage.text}</div>}

        {recentlyAddedProduct && (
          <div className="go-added-sheet retail-added-panel" aria-label="Shopping bag update">
            <div className="go-added-sheet__media"><ProductImage product={recentlyAddedProduct}/></div>
            <div className="go-added-sheet__copy" role="status"><p><i className="bi bi-check-circle" aria-hidden="true"/> Added to your bag</p><strong>{recentlyAddedProduct.name}</strong></div>
            <button className="retail-added-close" aria-label="Dismiss bag update" type="button" onClick={()=>setRecentlyAddedProduct(null)}><i className="bi bi-x-lg" aria-hidden="true"/></button>
            <div className="go-added-sheet__actions">
              <button className="go-secondary-btn" onClick={()=>setTab('cart')} type="button">View bag</button>
              {canCheckout&&<button className="go-primary-btn" onClick={handleRequestCheckout} type="button">Checkout <i className="bi bi-arrow-right" aria-hidden="true"/></button>}
              <button className="retail-added-secondary" onClick={()=>setRecentlyAddedProduct(null)} type="button">Keep shopping</button>
            </div>
          </div>
        )}
      </main>

      <CheckoutSheet
        error={checkoutError}
        formValues={checkoutForm}
        isOpen={checkoutOpen}
        mailDelivered={checkoutMailDelivered}
        isSubmitting={checkoutSubmitting}
        itemsCount={cart.summary.itemCount}
        onChange={handleFieldChange}
        onClose={() => {
          setCheckoutOpen(false)
          resetCheckoutState()
        }}
        onPaymentMethodChange={handlePaymentMethodChange}
        onTrackOrder={()=>{setCheckoutOpen(false);resetCheckoutState();setTab('tracking');if(token)refreshProfile(token).catch(()=>{})}}
        onProofChange={handleProofChange}
        onSubmit={handleCheckoutSubmit}
        order={confirmedOrder}
        orderPreviewUrl={checkoutPreviewUrl}
        proofToken={token}
        orderTotal={confirmedOrder ? confirmedOrder.total : cart.summary.total}
        paymentConfig={paymentConfig}
        paymentMethod={checkoutMethod}
        proofFileName={checkoutProofName}
      />
      <ProductDetailSheet
        error={productDetailError}
        canCheckout={canCheckout}
        isCheckoutSubmitting={Boolean(selectedProduct && checkoutLaunchProductId === selectedProduct.id)}
        isLoading={productDetailLoading}
        isOpen={productDetailOpen}
        isSaving={Boolean(selectedProduct && busyKey === selectedProduct.id)}
        onAddToCart={handleAddToCart}
        onClose={handleCloseProduct}
        onProceedToCheckout={handleProceedToCheckout}
        reviewToken={token}
        onReviewSignIn={()=>{handleCloseProduct();setRecentlyAddedProduct(null);setAuthMode('signin');setSearchParams({tab:'account',mode:'signin'});setActiveTab('account');window.scrollTo({top:0,behavior:'instant'});setAuthMessage('Sign in to leave a review for a product you have purchased.');setAuthMessageTone('success')}}
        onReviewSummary={(id,averageRating,reviewCount)=>{setAllProducts(current=>current.map(item=>item.id===id?{...item,averageRating,reviewCount}:item));setSelectedProduct(current=>current?.id===id?{...current,averageRating,reviewCount}:current)}}
        product={selectedProduct}
      />
      <SignOutSheet
        isOpen={logoutDialogOpen}
        isSubmitting={logoutSubmitting}
        onCancel={handleCancelSignOut}
        onConfirm={handleConfirmSignOut}
      />
    </div>
  )
}
