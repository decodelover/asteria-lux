import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { COLLECTIONS } from '../lib/collections'
import { contentText, contentImage } from '../lib/siteContent'

const getBrand = (name) => name === 'Asteria Luxury House' ? 'ASTERIA' : name

function Wordmark({ storeName, onClick, settings={} }) {
  const logo=contentImage(settings.brandLogoUrl)
  const [invalidLogo,setInvalidLogo]=useState(null)
  return <button className="retail-wordmark" aria-label={storeName + ' home'} type="button" onClick={onClick}>
    <>{logo&&logo!==invalidLogo?<img className="retail-brand-logo" src={logo} alt={storeName} onError={()=>setInvalidLogo(logo)}/>:<><strong>{getBrand(storeName)}</strong><span>{storeName === 'Asteria Luxury House' ? 'LUXURY HOUSE' : 'THE HOUSE'}</span></>}</>
  </button>
}

export function LuxuryHeader({ storeName, user, activeTab, cartCount, onTabChange, onBrowse, onSearch, settings={} }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)
  const menu = useRef(null)
  const closeButton = useRef(null)
  const close = () => menu.current?.close()
  function open() { menu.current?.showModal(); setMenuOpen(true); closeButton.current?.focus() }
  function navigate(tab) { close(); onTabChange(tab) }
  function browse(category) { close(); onBrowse(category) }
  useEffect(() => {
    if (!menuOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [menuOpen])

  return (
    <header className="lux-header retail-header">
      <div className="retail-service-bar"><span>{contentText(settings.serviceBarText,'Watches, jewelry & accessories')}</span><Link to="/contact">Client care <i className="bi bi-arrow-up-right" aria-hidden="true" /></Link></div>
      <div className="retail-header-main">
        <div className="retail-header-left">
          <button className="retail-icon retail-menu-trigger" aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} ref={menuButton} onClick={open} type="button"><i className="bi bi-list" aria-hidden="true"/></button>
          <button className="retail-search" type="button" onClick={onSearch}><i className="bi bi-search" aria-hidden="true"/><span>Search</span></button>
        </div>
        <Wordmark settings={settings} storeName={storeName} onClick={() => navigate('home')}/>
        <div className="retail-header-actions">
          <button className="retail-icon retail-mobile-search" type="button" aria-label="Search collection" onClick={onSearch}><i className="bi bi-search" aria-hidden="true"/></button>
          <button className="retail-icon retail-saved-action" type="button" aria-label="Saved items" onClick={() => navigate('saved')}><i className="bi bi-heart" aria-hidden="true"/></button>
          <button className="retail-icon retail-account-action" type="button" aria-label={user?'My account':'Sign in'} onClick={() => navigate('account')}><i className="bi bi-person" aria-hidden="true"/></button>
          <button className="retail-icon retail-bag" type="button" aria-label={`Shopping bag, ${cartCount} items`} onClick={() => navigate('cart')}><i className="bi bi-bag" aria-hidden="true"/><span>{cartCount}</span></button>
        </div>
      </div>
      <nav className="retail-desktop-nav" aria-label="Main navigation">
        <button type="button" onClick={() => browse('All')} className={activeTab === 'home' ? 'retail-nav-feature' : ''}>Shop all</button>
        {COLLECTIONS.map(c => <button key={c.name} type="button" onClick={() => browse(c.name)}>{c.name}</button>)}
        <span aria-hidden="true" className="retail-nav-divider" />
        <Link to="/about">About Asteria</Link>
      </nav>
      <dialog ref={menu} className="lux-menu-dialog retail-menu-dialog" aria-label="Asteria menu" onClose={() => {setMenuOpen(false);menuButton.current?.focus()}} onClick={e => {if (e.target === e.currentTarget) close()}}>
        <div className="retail-menu-inner">
          <div className="retail-menu-top"><Wordmark settings={settings} storeName={storeName} onClick={() => navigate('home')}/><button className="retail-icon" aria-label="Close menu" ref={closeButton} type="button" onClick={close}><i className="bi bi-x-lg" aria-hidden="true"/></button></div>
          <p className="retail-menu-label">Shop collections</p>
          <button type="button" onClick={() => browse('All')}>Shop all <i className="bi bi-chevron-right" aria-hidden="true"/></button>
          {COLLECTIONS.map(c => <button key={c.name} type="button" onClick={() => browse(c.name)}>{c.name}<i className="bi bi-chevron-right" aria-hidden="true"/></button>)}
          <p className="retail-menu-label retail-menu-label-spaced">Your Asteria</p>
          <button type="button" onClick={() => navigate('account')}>{user?'My account':'Sign in / create account'}<i className="bi bi-person" aria-hidden="true"/></button>
          <button type="button" onClick={() => navigate('saved')}>Saved items<i className="bi bi-heart" aria-hidden="true"/></button>
          <button type="button" onClick={() => navigate('tracking')}>Track orders<i className="bi bi-box-seam" aria-hidden="true"/></button>
          <Link to="/about" onClick={close}>About Asteria<i className="bi bi-chevron-right" aria-hidden="true"/></Link>
          <Link to="/contact" onClick={close}>Client care<i className="bi bi-chevron-right" aria-hidden="true"/></Link>
        </div>
      </dialog>
    </header>
  )
}

const ROTATION_MS = 4800
const CAMPAIGNS = [
  {category:'All',image:'/images/asteria-campaign.webp',alt:'A tailored sleeve, timepiece and ring — collection inspiration',eyebrow:'THE ASTERIA COLLECTION',title:'Make it yours.',copy:'Watches, jewelry and accessories that complement the way you dress, every day.',action:'Explore collections'},
  {category:'Watches',image:'/images/collection-watches.webp',alt:'Classic watch on a dark fabric backdrop — collection inspiration',eyebrow:'TIMEPIECES',title:'Time, well spent.',copy:'Discover the watch collection and find a style that fits your day.',action:'Explore watches'},
  {category:'Jewelry',image:'/images/collection-jewelry.webp',alt:'Gold-tone necklace and earrings — collection inspiration',eyebrow:'THE JEWELRY EDIT',title:'The finishing detail.',copy:'Explore jewelry, from understated accents to bold forms.',action:'Explore jewelry'},
]

export function LuxuryHero({ headline, onBrowse, settings={} }) {
  const [index,setIndex]=useState(0)
  const [paused,setPaused]=useState(false)
  const [hovered,setHovered]=useState(false)
  const [focused,setFocused]=useState(false)
  const [visible,setVisible]=useState(!document.hidden)
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const touch=useRef(null)
  const slides=CAMPAIGNS.map((base,n)=>n===0?{...base,image:contentImage(settings.heroImageUrl,base.image),alt:contentImage(settings.heroImageUrl)?'Asteria collection inspiration':base.alt,eyebrow:contentText(settings.heroEyebrow,base.eyebrow),copy:contentText(settings.heroSubtitle,base.copy),action:contentText(settings.heroCtaText,base.action)}:base)
  const slide=slides[index]
  const playing=!paused&&!reduced&&!hovered&&!focused&&visible
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)')
    const motionChanged=e=>setReduced(e.matches)
    const visibilityChanged=()=>setVisible(!document.hidden)
    if(media.addEventListener)media.addEventListener('change',motionChanged)
    else media.addListener(motionChanged)
    document.addEventListener('visibilitychange',visibilityChanged)
    return()=>{if(media.removeEventListener)media.removeEventListener('change',motionChanged);else media.removeListener(motionChanged);document.removeEventListener('visibilitychange',visibilityChanged)}
  },[])
  useEffect(()=>{
    if(!playing)return
    const timer=window.setTimeout(()=>setIndex(current=>(current+1)%CAMPAIGNS.length),ROTATION_MS)
    return()=>window.clearTimeout(timer)
  },[playing,index])
  function select(next){setIndex((next+CAMPAIGNS.length)%CAMPAIGNS.length);setPaused(true)}
  function onTouchStart(event){touch.current={x:event.changedTouches[0].clientX,y:event.changedTouches[0].clientY}}
  function onTouchEnd(event){if(!touch.current)return;const dx=event.changedTouches[0].clientX-touch.current.x,dy=event.changedTouches[0].clientY-touch.current.y;touch.current=null;if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.4)select(index+(dx<0?1:-1))}
  return <section className={`retail-hero retail-carousel ${index===0?'retail-carousel--campaign':'retail-carousel--edit'} ${playing?'retail-carousel--playing':''}`} aria-label="Featured collections" aria-roledescription="carousel" onMouseEnter={()=>{if(window.matchMedia('(hover:hover)').matches)setHovered(true)}} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))setFocused(false)}} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
    <div className="retail-hero-media retail-carousel-media">
      {slides.map((item,n)=><picture key={item.category} className={`retail-carousel-slide ${n===0?'retail-carousel-slide--campaign':'retail-carousel-slide--edit'} ${index===n?'is-active':''}`} aria-hidden={index!==n}>
        <img src={item.image} alt={index===n?item.alt:''} width="1600" height="900" fetchPriority={n===0?'high':'auto'} onError={e=>{const fallback=CAMPAIGNS[n].image;if(!e.currentTarget.src.endsWith(fallback)&&!e.currentTarget.src.endsWith('/images/asteria-editorial.webp'))e.currentTarget.src=fallback;else if(!e.currentTarget.src.endsWith('/images/asteria-editorial.webp'))e.currentTarget.src='/images/asteria-editorial.webp'}}/>
      </picture>)}
    </div>
    <div className="retail-hero-inner">
      <div className="retail-hero-copy" key={slide.category} aria-live={playing?'off':'polite'}>
        <p className="retail-eyebrow"><span/> {slide.eyebrow}</p>
        <h1 id="retail-hero-title">{index===0?headline:slide.title}</h1>
        <p>{slide.copy}</p>
        <button type="button" className="retail-hero-cta" onClick={() => onBrowse(slide.category)}>{slide.action} <i className="bi bi-arrow-right" aria-hidden="true"/></button>
      </div>
      <small className="retail-hero-credit">Collection inspiration</small>
      <div className="retail-carousel-controls" aria-label="Slideshow controls">
        <div className="retail-carousel-dots">{CAMPAIGNS.map((item,n)=><button key={item.category} type="button" aria-label={`Show ${item.category==='All'?'Asteria collection':item.category} slide`} aria-current={index===n?'true':undefined} onClick={()=>select(n)}><span/></button>)}</div>
        <span className="retail-carousel-count" aria-hidden="true">{String(index+1).padStart(2,'0')} / {String(CAMPAIGNS.length).padStart(2,'0')}</span>
        <div className="retail-carousel-arrows">
          {!reduced&&<button type="button" aria-label={paused?'Play slideshow':'Pause slideshow'} onClick={()=>setPaused(current=>!current)}><i className={`bi ${paused?'bi-play-fill':'bi-pause-fill'}`} aria-hidden="true"/></button>}
          <button type="button" aria-label="Previous slide" onClick={()=>select(index-1)}><i className="bi bi-chevron-left" aria-hidden="true"/></button>
          <button type="button" aria-label="Next slide" onClick={()=>select(index+1)}><i className="bi bi-chevron-right" aria-hidden="true"/></button>
        </div>
      </div>
    </div>
    <div className="retail-carousel-progress" aria-hidden="true"><span key={`${index}-${playing}`} className={playing?'is-playing':''}/></div>
  </section>
}

export function MobileShopNav({activeTab,cartCount=0,onTabChange}) {
  const items=[
    {tab:'home',label:'Shop',icon:'bi-house-door',activeIcon:'bi-house-door-fill'},
    {tab:'saved',label:'Saved',icon:'bi-heart',activeIcon:'bi-heart-fill'},
    {tab:'cart',label:'Bag',icon:'bi-bag',activeIcon:'bi-bag-fill'},
    {tab:'tracking',label:'Orders',icon:'bi-box-seam',activeIcon:'bi-box-seam-fill'},
    {tab:'account',label:'Account',icon:'bi-person',activeIcon:'bi-person-fill'},
  ]
  return <nav className="retail-mobile-nav" aria-label="Quick shop navigation">
    {items.map(({tab,label,icon,activeIcon})=><button key={tab} type="button" aria-current={activeTab===tab?'page':undefined} aria-label={tab==='cart'?`Bag, ${cartCount} items`:tab==='tracking'?'Track orders':label} className={activeTab===tab?'active':''} onClick={()=>onTabChange(tab)}><span className="retail-mobile-nav-icon"><i aria-hidden="true" className={`bi ${activeTab===tab?activeIcon:icon}`}/>{tab==='cart'&&cartCount>0&&<span className="retail-mobile-nav-badge" aria-hidden="true">{cartCount>99?'99+':cartCount}</span>}</span><span>{label}</span></button>)}
  </nav>
}

export function LuxuryCollections({ selectedCategory, onBrowse, extraCategories=[], settings={} }) {
  const known = new Set(COLLECTIONS.map(c=>c.name))
  return <section className="lux-collections retail-collections" data-retail-reveal aria-labelledby="retail-collections-title">
    <div className="retail-section-header"><div><p className="retail-eyebrow">THE COLLECTIONS</p><h2 id="retail-collections-title">{contentText(settings.collectionsHeading,'Find your next piece.')}</h2></div><button className="retail-text-button" type="button" onClick={()=>onBrowse('All')}>View all collections <i className="bi bi-arrow-right" aria-hidden="true"/></button></div>
    <div className="retail-collection-grid">{COLLECTIONS.map(c=><button key={c.name} aria-label={c.description} aria-pressed={selectedCategory===c.name} type="button" className="retail-category-card" onClick={()=>onBrowse(c.name)}>
      <div className="retail-category-image"><img src={c.image} alt={c.name+' collection inspiration'} width="500" height="500" loading="lazy"/></div>
      <div className="retail-category-caption"><strong>{c.name}</strong><i className="bi bi-arrow-up-right" aria-hidden="true"/></div>
    </button>)}</div>
    {extraCategories.filter(c=>c!=='All'&&!known.has(c)).length>0&&<div className="lux-more-categories">{extraCategories.filter(c=>c!=='All'&&!known.has(c)).map(c=><button key={c} type="button" className="retail-text-button" onClick={()=>onBrowse(c)}>{c}<i className="bi bi-arrow-right" aria-hidden="true"/></button>)}</div>}
  </section>
}

export function LuxuryFooter({ storeName, supportEmail, supportPhone, onBrowse, onAccount, onTracking, onSaved, onCart, settings={} }) {
  return <footer className="retail-footer">
    <div className="retail-footer-inner">
      <div className="retail-footer-brand"><strong>{getBrand(storeName)}</strong><span>{storeName === 'Asteria Luxury House' ? 'LUXURY HOUSE' : 'THE HOUSE'}</span><p>{contentText(settings.footerDescription,'An online destination for watches, jewelry and accessories.')}</p></div>
      <div><h2>Shop</h2>{COLLECTIONS.map(c=><button type="button" key={c.name} onClick={()=>onBrowse(c.name)}>{c.name}</button>)}</div>
      <div><h2>Client care</h2><Link className="retail-footer-link" to="/contact"><i className="bi bi-chat-square-text" aria-hidden="true"/>Contact us</Link><button className="retail-footer-link" type="button" onClick={onAccount}><i className="bi bi-person" aria-hidden="true"/>My account</button><button className="retail-footer-link" type="button" onClick={onTracking}><i className="bi bi-box-seam" aria-hidden="true"/>Track orders</button>{supportEmail&&<a className="retail-footer-link" href={'mailto:'+supportEmail}><i className="bi bi-envelope" aria-hidden="true"/>Email the house</a>}{supportPhone&&<a className="retail-footer-link" href={'tel:'+supportPhone.replace(/[^+\d]/g,'')}><i className="bi bi-telephone" aria-hidden="true"/>Telephone</a>}</div>
      <div><h2>The house</h2><Link to="/about">About Asteria</Link><button type="button" onClick={()=>onBrowse('All')}>All collections</button><button className="retail-footer-link" type="button" onClick={onSaved}><i className="bi bi-heart" aria-hidden="true"/>Saved pieces</button><button className="retail-footer-link" type="button" onClick={onCart}><i className="bi bi-bag" aria-hidden="true"/>Shopping bag</button></div>
    </div>
    <div className="retail-footer-bottom"><span>© {new Date().getFullYear()} {storeName}</span><span>All rights reserved.</span></div>
  </footer>
}
