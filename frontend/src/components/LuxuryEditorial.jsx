import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { COLLECTIONS } from '../lib/collections'

const getBrand = (name) => name === 'Asteria Luxury House' ? 'ASTERIA' : name

function Wordmark({ storeName, onClick }) {
  return <button className="retail-wordmark" aria-label={storeName + ' home'} type="button" onClick={onClick}>
    <strong>{getBrand(storeName)}</strong>
    <span>{storeName === 'Asteria Luxury House' ? 'LUXURY HOUSE' : 'THE HOUSE'}</span>
  </button>
}

export function LuxuryHeader({ storeName, user, activeTab, cartCount, onTabChange, onBrowse, onSearch }) {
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
      <div className="retail-service-bar"><span>Watches, jewelry &amp; accessories</span><Link to="/contact">Client care <i className="bi bi-arrow-up-right" aria-hidden="true" /></Link></div>
      <div className="retail-header-main">
        <div className="retail-header-left">
          <button className="retail-icon retail-menu-trigger" aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} ref={menuButton} onClick={open} type="button"><i className="bi bi-list" aria-hidden="true"/></button>
          <button className="retail-search" type="button" onClick={onSearch}><i className="bi bi-search" aria-hidden="true"/><span>Search</span></button>
        </div>
        <Wordmark storeName={storeName} onClick={() => navigate('home')}/>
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
          <div className="retail-menu-top"><Wordmark storeName={storeName} onClick={() => navigate('home')}/><button className="retail-icon" aria-label="Close menu" ref={closeButton} type="button" onClick={close}><i className="bi bi-x-lg" aria-hidden="true"/></button></div>
          <p className="retail-menu-label">Shop collections</p>
          <button type="button" onClick={() => browse('All')}>Shop all <i className="bi bi-chevron-right" aria-hidden="true"/></button>
          {COLLECTIONS.map(c => <button key={c.name} type="button" onClick={() => browse(c.name)}>{c.name}<i className="bi bi-chevron-right" aria-hidden="true"/></button>)}
          <p className="retail-menu-label retail-menu-label-spaced">Your Asteria</p>
          <button type="button" onClick={() => navigate('account')}>{user?'My account':'Sign in / create account'}<i className="bi bi-person" aria-hidden="true"/></button>
          <button type="button" onClick={() => navigate('saved')}>Saved items<i className="bi bi-heart" aria-hidden="true"/></button>
          <Link to="/about" onClick={close}>About Asteria<i className="bi bi-chevron-right" aria-hidden="true"/></Link>
          <Link to="/contact" onClick={close}>Client care<i className="bi bi-chevron-right" aria-hidden="true"/></Link>
        </div>
      </dialog>
    </header>
  )
}

export function LuxuryHero({ headline, onBrowse }) {
  return <section className="retail-hero" aria-labelledby="retail-hero-title">
    <div className="retail-hero-media"><picture>
      <img src="/images/asteria-campaign.webp" alt="A dark tailored sleeve, timepiece and ring, an Asteria collection inspiration photograph" width="1600" height="900" fetchPriority="high" onError={e=>{if(!e.currentTarget.src.endsWith('/images/asteria-editorial.webp'))e.currentTarget.src='/images/asteria-editorial.webp'}}/>
    </picture></div>
    <div className="retail-hero-inner">
      <div className="retail-hero-copy">
        <p className="retail-eyebrow"><span/> THE ASTERIA COLLECTION</p>
        <h1 id="retail-hero-title">{headline}</h1>
        <p>Watches, jewelry and accessories that complement the way you dress, every day.</p>
        <button type="button" className="retail-hero-cta" onClick={() => onBrowse('All')}>Explore collections <i className="bi bi-arrow-right" aria-hidden="true"/></button>
      </div>
      <small className="retail-hero-credit">Collection inspiration</small>
    </div>
  </section>
}

export function LuxuryCollections({ selectedCategory, onBrowse, extraCategories=[] }) {
  const known = new Set(COLLECTIONS.map(c=>c.name))
  return <section className="lux-collections retail-collections" aria-labelledby="retail-collections-title">
    <div className="retail-section-header"><div><p className="retail-eyebrow">THE COLLECTIONS</p><h2 id="retail-collections-title">Find your next piece.</h2></div><button className="retail-text-button" type="button" onClick={()=>onBrowse('All')}>View all collections <i className="bi bi-arrow-right" aria-hidden="true"/></button></div>
    <div className="retail-collection-grid">{COLLECTIONS.map(c=><button key={c.name} aria-label={c.description} aria-pressed={selectedCategory===c.name} type="button" className="retail-category-card" onClick={()=>onBrowse(c.name)}>
      <div className="retail-category-image"><img src={c.image} alt={c.name+' collection inspiration'} width="500" height="500" loading="lazy"/></div>
      <div className="retail-category-caption"><strong>{c.name}</strong><i className="bi bi-arrow-up-right" aria-hidden="true"/></div>
    </button>)}</div>
    {extraCategories.filter(c=>c!=='All'&&!known.has(c)).length>0&&<div className="lux-more-categories">{extraCategories.filter(c=>c!=='All'&&!known.has(c)).map(c=><button key={c} type="button" className="retail-text-button" onClick={()=>onBrowse(c)}>{c}<i className="bi bi-arrow-right" aria-hidden="true"/></button>)}</div>}
  </section>
}

export function LuxuryFooter({ storeName, supportEmail, supportPhone, onBrowse, onAccount }) {
  return <footer className="retail-footer">
    <div className="retail-footer-inner">
      <div className="retail-footer-brand"><strong>{getBrand(storeName)}</strong><span>{storeName === 'Asteria Luxury House' ? 'LUXURY HOUSE' : 'THE HOUSE'}</span><p>An online destination for watches, jewelry and accessories.</p></div>
      <div><h2>Shop</h2>{COLLECTIONS.map(c=><button type="button" key={c.name} onClick={()=>onBrowse(c.name)}>{c.name}</button>)}</div>
      <div><h2>Client care</h2><Link to="/contact">Contact us</Link><button type="button" onClick={onAccount}>My account</button>{supportEmail&&<a href={'mailto:'+supportEmail}>Email the house</a>}{supportPhone&&<a href={'tel:'+supportPhone.replace(/[^+\d]/g,'')}>Telephone</a>}</div>
      <div><h2>The house</h2><Link to="/about">About Asteria</Link><button type="button" onClick={()=>onBrowse('All')}>All collections</button></div>
    </div>
    <div className="retail-footer-bottom"><span>© {new Date().getFullYear()} {storeName}</span><span>All rights reserved.</span></div>
  </footer>
}
