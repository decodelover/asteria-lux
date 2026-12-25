import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { formatShortDate } from '../utils/format'

const formatRating = (value) => Math.max(0, Math.min(5, Number(value) || 0))
const normalizeCount = (value) => Math.max(0, Math.floor(Number(value) || 0))
const normalizeResponse=(result)=>({
  reviews:Array.isArray(result.reviews)?result.reviews:[],
  averageRating:result.averageRating,
  reviewCount:result.reviewCount,
  canReview:result.canReview===true,
  myReview:result.myReview||null,
})

function StarIcons({ rating }) {
  const rounded = Math.round(formatRating(rating) * 2) / 2
  return <span className="retail-stars" aria-hidden="true">
    {[1,2,3,4,5].map(star=><i key={star} className={`bi ${rounded>=star?'bi-star-fill':rounded>=star-.5?'bi-star-half':'bi-star'}`}/>)}
  </span>
}

export function RatingSummary({ averageRating, reviewCount, detailed=false }) {
  const count = normalizeCount(reviewCount)
  const average = count ? formatRating(averageRating) : 0
  const label = count ? `${average.toFixed(1)} out of 5 stars, ${count} ${count===1?'review':'reviews'}` : 'No customer reviews yet'
  return <div className={`retail-rating-summary ${detailed?'retail-rating-summary--detail':''} ${count===0?'retail-rating-summary--empty':''}`} role="img" aria-label={label}>
    <StarIcons rating={average}/>
    <span aria-hidden="true">{count?<><strong>{average.toFixed(1)}</strong><span className="retail-rating-count"> ({count})</span></>:'No reviews yet'}</span>
  </div>
}

export function ProductReviews({ product, token, sample, onSignIn, onSummary }) {
  const [data,setData]=useState({reviews:[],averageRating:product.averageRating,reviewCount:product.reviewCount,canReview:false,myReview:null})
  const [loading,setLoading]=useState(true)
  const [loadError,setLoadError]=useState('')
  const [refresh,setRefresh]=useState(0)
  const [rating,setRating]=useState(0)
  const [comment,setComment]=useState('')
  const [submitting,setSubmitting]=useState(false)
  const [notice,setNotice]=useState(null)

  const productId=product.id
  useEffect(()=>{
    let cancelled=false
    api.getProductReviews(productId,token).then(result=>{
      if(!cancelled){
        setData(normalizeResponse(result));setRating(formatRating(result.myReview?.rating));setComment(result.myReview?.comment||'')
        setLoadError('')
      }
    }).catch(()=>{
      if(!cancelled)setLoadError('Customer reviews could not be loaded at the moment.')
    }).finally(()=>{if(!cancelled)setLoading(false)})
    return()=>{cancelled=true}
  },[productId,token,refresh])

  async function submit(event){
    event.preventDefault()
    if(sample||!token||!data.canReview||rating<1||rating>5||submitting)return
    setSubmitting(true);setNotice(null)
    try {
      const result=await api.submitProductReview(productId,{rating,comment:comment.trim()},token)
      setNotice({ok:true,text:result.message||(result.review?.status==='hidden'?'Your review was updated. It is currently hidden from public display.':'Your review was saved.')})
      setRating(formatRating(result.review?.rating||rating));setComment(result.review?.comment??comment)
      try{
        const latest=await api.getProductReviews(productId,token)
        setData(normalizeResponse(latest));setRating(formatRating(latest.myReview?.rating||rating));setComment(latest.myReview?.comment??comment)
        setLoadError('')
        onSummary?.(productId,latest.averageRating,latest.reviewCount)
      }catch{
        setLoadError('Your review was submitted, but the updated reviews could not be loaded.')
      }
    } catch(error) {
      setNotice({ok:false,text:error.message||'Unable to submit your review. Verified purchasers can review their products.'})
    } finally { setSubmitting(false) }
  }

  const count=normalizeCount(data.reviewCount)
  return <section className="retail-product-reviews" aria-labelledby="product-reviews-title">
    <div className="retail-review-header">
      <div><p className="retail-eyebrow">CUSTOMER FEEDBACK</p><h3 id="product-reviews-title">Ratings &amp; reviews</h3></div>
      <RatingSummary averageRating={data.averageRating} reviewCount={count} detailed/>
    </div>
    {loading?<p role="status" className="retail-review-status">Loading customer reviews…</p>:loadError?<div className="retail-review-empty" role="status"><p>{loadError}</p><button className="retail-review-retry" type="button" onClick={()=>{setLoading(true);setLoadError('');setRefresh(n=>n+1)}}>Try again</button></div>:data.reviews.length?<div className="retail-review-list">{data.reviews.map(review=><article className="retail-review-entry" key={review.id}>
      <div className="retail-review-entry-heading"><span className="retail-review-person"><i className="bi bi-person-circle" aria-hidden="true"/><strong>{review.reviewerName||'Customer'}</strong></span><span>{review.createdAt&&Number.isFinite(Date.parse(review.createdAt))?formatShortDate(review.createdAt):''}</span></div>
      <div className="retail-review-entry-rating"><span role="img" aria-label={`${formatRating(review.rating)} out of 5 stars`}><StarIcons rating={review.rating}/></span>{review.verifiedPurchase===true&&<span className="retail-verified-review"><i className="bi bi-patch-check" aria-hidden="true"/> Verified purchase</span>}</div>
      {review.comment&&<p>{review.comment}</p>}
    </article>)}</div>:<div className="retail-review-empty"><i className="bi bi-chat-left-text" aria-hidden="true"/><p>No customer reviews have been published for this piece yet.</p><span>Ratings are based on genuine customer feedback.</span></div>}
    {sample?<p className="retail-review-eligibility">This is a catalogue preview. Reviews will be available after the product is offered for sale and purchased.</p>:token?(loading?<p className="retail-review-eligibility">Checking review eligibility…</p>:loadError?<p className="retail-review-eligibility">Retry the reviews list to confirm your eligibility.</p>:data.canReview?<form className="retail-review-form" onSubmit={submit}>
      <div><h4>{data.myReview?'Edit your review':'Write a review'}</h4><p>Only customers who have completed a verified purchase can review this product. Do not include contact details or personal information.</p>{data.myReview?.status==='hidden'&&<p className="retail-review-notice warning" role="status">Your review is currently hidden from public display. Updating it will not publish it.</p>}</div>
      <fieldset className="retail-review-choices"><legend>Your rating</legend><div>{[1,2,3,4,5].map(star=><label key={star} className={star<=rating?'selected':''}>
        <input type="radio" name={`review-rating-${productId}`} value={star} checked={rating===star} onChange={()=>setRating(star)} required aria-label={`${star} ${star===1?'star':'stars'}`}/>
        <i className={`bi ${star<=rating?'bi-star-fill':'bi-star'}`} aria-hidden="true"/>
      </label>)}</div></fieldset>
      <label className="retail-review-comment"><span>Your review (optional)</span><textarea value={comment} onChange={e=>setComment(e.target.value)} maxLength={500} rows={4} placeholder="Share your experience with this product."/><small>{comment.length}/500</small></label>
      {notice&&<p role="status" className={`retail-review-notice ${notice.ok?'success':'warning'}`}>{notice.text}</p>}
      <button type="submit" className="go-primary-btn" disabled={!rating||submitting}>{submitting?'Saving…':data.myReview?'Update review':'Submit review'}</button>
    </form>:<p className="retail-review-eligibility">Only customers with a verified purchase of this product can leave a review. Test transactions do not qualify.</p>):<div className="retail-review-signin"><p>Purchased this piece? Sign in to leave your verified review.</p><button className="go-secondary-btn" type="button" onClick={onSignIn}>Sign in to review</button></div>}
  </section>
}
