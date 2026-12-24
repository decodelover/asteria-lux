import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LuxuryHeader, LuxuryFooter, MobileShopNav } from '../components/LuxuryEditorial'
import { useAuth } from '../hooks/useAuth'
import { useStore } from '../hooks/useStore'
import { useSiteSettings } from '../hooks/useSiteSettings'
import { api } from '../lib/api'
import { contentText, contentImage } from '../lib/siteContent'

function EditorialLayout({children}){
 const navigate=useNavigate()
 const {user}=useAuth(),{cart}=useStore(),{publicSettings}=useSiteSettings()
 const storeName=publicSettings.storeName||'Asteria Luxury House'
 const onTabChange=tab=>navigate(tab==='home'?'/':tab==='tracking'?'/?tab=account&section=tracking':`/?tab=${tab}`)
 const onBrowse=(category='All')=>navigate(category==='All'?'/#marketplace-picks':`/?category=${encodeURIComponent(category)}#marketplace-picks`)
 return <div className="asteria-storefront"><LuxuryHeader settings={publicSettings} storeName={storeName} user={user} activeTab="" cartCount={cart.summary.itemCount} onTabChange={onTabChange} onBrowse={onBrowse} onSearch={()=>onBrowse('All')}/><main className="go-app-shell lux-static-page">{children}</main><div className="lux-static-footer"><LuxuryFooter settings={publicSettings} storeName={storeName} supportEmail={publicSettings.supportEmail} supportPhone={publicSettings.supportPhone} onBrowse={onBrowse} onAccount={()=>onTabChange('account')} onTracking={()=>onTabChange('tracking')} onSaved={()=>onTabChange('saved')} onCart={()=>onTabChange('cart')}/></div><MobileShopNav activeTab="" cartCount={cart.summary.itemCount} onTabChange={onTabChange}/></div>
}

export function HousePage(){
 const {publicSettings}=useSiteSettings()
 return <EditorialLayout>
  <section className="lux-static-hero"><div><p className="lux-kicker-text">{contentText(publicSettings.aboutEyebrow,'THE HOUSE OF ASTERIA')}</p><h1>{contentText(publicSettings.aboutHeading,'The house of Asteria.')}</h1><p>{contentText(publicSettings.aboutBody,'Asteria brings watches, jewelry, rings, bangles and eyewear together in one online collection. Discover pieces by category and keep your favourites in your personal account.')}</p><Link className="lux-hero-button" to="/#marketplace-picks">Explore collections <i className="bi bi-arrow-right" aria-hidden="true"/></Link></div><img src={contentImage(publicSettings.aboutImageUrl,'/images/collection-jewelry.webp')} onError={event=>{if(!event.currentTarget.src.endsWith('/images/collection-jewelry.webp'))event.currentTarget.src='/images/collection-jewelry.webp'}} alt="Asteria collection inspiration" width="720" height="720"/></section>
  <section className="lux-static-section"><p className="lux-kicker-text">OUR APPROACH</p><h2>{contentText(publicSettings.aboutSectionHeading,'Explore Asteria')}</h2><p>{contentText(publicSettings.aboutSectionBody,'Explore each collection and view product details. Published items show current pricing and availability. Illustrative preview items are identified separately.')}</p><div className="lux-static-grid">{[['bi-gem','Browse by category','Explore jewelry, timepieces and accessories by category.'],['bi-heart','Save your favourites','Save pieces and return as you refine your selection.'],['bi-person','Personal accounts','Manage your information and review your order history in one place.']].map(([icon,title,desc])=><article key={title}><i aria-hidden="true" className={'bi '+icon}/><h3>{title}</h3><p>{desc}</p></article>)}</div></section>
  <section className="lux-house-note"><span aria-hidden="true">✦</span><div><p className="lux-kicker-text">CLIENT CARE</p><h2>Need assistance?</h2><p>Get in touch with questions about the collection or an existing order.</p></div><Link to="/contact" className="go-secondary-btn">Contact the house <i className="bi bi-arrow-right" aria-hidden="true"/></Link></section>
 </EditorialLayout>
}

const initial={fullName:'',email:'',subject:'',message:''}
export function ClientCarePage(){
 const {publicSettings}=useSiteSettings()
 const [form,setForm]=useState(initial),[pending,setPending]=useState(false),[notice,setNotice]=useState(null)
 async function submit(e){e.preventDefault();setPending(true);setNotice(null);try{const r=await api.submitContact(form);setNotice({ok:true,text:r.message||'Your message has been received.'});setForm(initial)}catch(err){setNotice({ok:false,text:err.message||'Your message could not be sent. Please try again.'})}finally{setPending(false)}}
 return <EditorialLayout><section className="lux-contact-grid"><div className="lux-contact-copy"><p className="lux-kicker-text">CLIENT CARE</p><h1>{contentText(publicSettings.contactHeading,'Contact client care.')}</h1><p>{contentText(publicSettings.contactBody,'Ask about a piece, get help with an order, or contact the store with a question.')}</p><div className="lux-contact-links">{publicSettings.supportEmail&&<a href={'mailto:'+publicSettings.supportEmail}><i className="bi bi-envelope" aria-hidden="true"/><div><strong>Email the house</strong><span>{publicSettings.supportEmail}</span></div><i className="bi bi-arrow-up-right" aria-hidden="true"/></a>}{publicSettings.supportPhone&&<a href={'tel:'+publicSettings.supportPhone.replace(/[^+\d]/g,'')}><i className="bi bi-telephone" aria-hidden="true"/><div><strong>Telephone</strong><span>{publicSettings.supportPhone}</span></div><i className="bi bi-arrow-up-right" aria-hidden="true"/></a>}<Link to="/?tab=account"><i className="bi bi-person" aria-hidden="true"/><div><strong>Your account</strong><span>Review order history and preferences</span></div><i className="bi bi-arrow-up-right" aria-hidden="true"/></Link></div></div><div className="lux-contact-form"><p className="lux-kicker-text">SEND AN INQUIRY</p><h2>Send a message.</h2><p>Complete the fields below. Please do not include passwords or payment card details.</p><form onSubmit={submit}>{[['fullName','Full name','text'],['email','Email address','email'],['subject','Subject','text'],['message','Message','textarea']].map(([name,label,type])=><label key={name}><span>{label}</span>{type==='textarea'?<textarea name={name} rows="6" required value={form[name]} maxLength={3000} onChange={e=>setForm(v=>({...v,[name]:e.target.value}))}/>:<input name={name} type={type} required value={form[name]} maxLength={name==='email'?254:160} onChange={e=>setForm(v=>({...v,[name]:e.target.value}))}/>}</label>)}{notice&&<p role={notice.ok?'status':'alert'} className={notice.ok?'lux-contact-success':'lux-contact-error'}>{notice.text}</p>}<button type="submit" disabled={pending} className="go-primary-btn">{pending?'Sending…':'Send message'} <i className="bi bi-arrow-right" aria-hidden="true"/></button></form></div></section></EditorialLayout>
}
