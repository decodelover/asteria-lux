import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

const collections = [
  { name: 'Watches', image: '/images/collection-watches.webp', description: 'Time, considered.' },
  { name: 'Rings', image: '/images/collection-rings.webp', description: 'A lasting impression.' },
  { name: 'Jewelry', image: '/images/collection-jewelry.webp', description: 'The art of detail.' },
  { name: 'Bangles', image: '/images/collection-bangles.webp', description: 'Sculptural accents.' },
  { name: 'Eyewear', image: '/images/collection-eyewear.webp', description: 'A distinct perspective.' },
]

export function LuxuryHeader({ storeName, user, activeTab, cartCount, onTabChange, onBrowse, onSearch }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef(null)
  const menu = useRef(null)
  const closeButton = useRef(null)
  function close() { menu.current?.close() }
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
    <header className="lux-header">
      <div className="lux-announcement"><span>ASTERIA LUXURY HOUSE</span><span>Jewelry · Timepieces · Accessories</span></div>
      <div className="lux-header-inner">
        <button className="lux-header-button lux-mobile-menu" aria-label="Open menu" aria-expanded={menuOpen} aria-haspopup="dialog" ref={menuButton} onClick={open} type="button"><i className="bi bi-list" aria-hidden="true"/></button>
        <button className="lux-wordmark" type="button" onClick={()=>navigate('home')} aria-label={storeName+' home'}>
          <span className="lux-wordmark-monogram" aria-hidden="true">A<span>✦</span></span>
          <span><strong>{storeName === 'Asteria Luxury House' ? 'ASTERIA' : storeName}</strong><small>{storeName === 'Asteria Luxury House' ? 'LUXURY HOUSE' : 'THE COLLECTION'}</small></span>
        </button>
        <nav className="lux-desktop-nav" aria-label="Browse collections">
          <button type="button" className={activeTab==='home'?'active':''} onClick={()=>browse('All')}>Collections</button>
          {collections.map(c=><button key={c.name} type="button" className="lux-category-nav" onClick={()=>browse(c.name)}>{c.name}</button>)}<Link to="/about">The house</Link><Link to="/contact">Client care</Link>
        </nav>
        <div className="lux-header-actions">
          <button className="lux-header-button lux-desktop-search" type="button" aria-label="Search collection" onClick={onSearch}><i className="bi bi-search" aria-hidden="true"/></button>
          <button className="lux-header-button lux-header-saved" type="button" aria-label="Saved items" onClick={()=>navigate('saved')}><i className="bi bi-heart" aria-hidden="true"/></button>
          <button className="lux-header-button lux-header-account" type="button" aria-label={user?'My account':'Sign in'} onClick={()=>navigate('account')}><i className="bi bi-person" aria-hidden="true"/></button>
          <button className="lux-header-button lux-bag" type="button" aria-label={`Shopping bag, ${cartCount} items`} onClick={()=>navigate('cart')}><i className="bi bi-bag" aria-hidden="true"/><span>{cartCount}</span></button>
        </div>
      </div>
      <dialog ref={menu} className="lux-menu-dialog" aria-label="Asteria menu" onClose={()=>{setMenuOpen(false);menuButton.current?.focus()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
        <div className="lux-menu-inner"><div className="lux-menu-heading"><p>ASTERIA <small>LUXURY HOUSE</small></p><button className="lux-header-button" ref={closeButton} aria-label="Close menu" type="button" onClick={close}><i className="bi bi-x-lg" aria-hidden="true"/></button></div>
          <p className="lux-kicker-text">THE COLLECTIONS</p>
          <button type="button" onClick={()=>browse('All')}>All collections <i className="bi bi-arrow-up-right" aria-hidden="true"/></button>
          {collections.map(c=><button key={c.name} type="button" onClick={()=>browse(c.name)}>{c.name}<i className="bi bi-arrow-up-right" aria-hidden="true"/></button>)}
          <Link className="lux-menu-link" to="/about" onClick={close}>The house<i className="bi bi-arrow-up-right" aria-hidden="true"/></Link><Link className="lux-menu-link" to="/contact" onClick={close}>Client care<i className="bi bi-arrow-up-right" aria-hidden="true"/></Link><div className="lux-menu-account"><button type="button" onClick={()=>navigate('account')}>{user?'My account':'Sign in / create account'}<i className="bi bi-person" aria-hidden="true"/></button><button type="button" onClick={()=>navigate('saved')}>Saved items<i className="bi bi-heart" aria-hidden="true"/></button><button type="button" onClick={()=>navigate('cart')}>Shopping bag ({cartCount})<i className="bi bi-bag" aria-hidden="true"/></button></div>
        </div>
      </dialog>
    </header>
  )
}

export function LuxuryHero({ headline, onBrowse }) {
  return <section className="lux-editorial-hero" aria-labelledby="lux-hero-title">
    <div className="lux-hero-copy">
      <div className="lux-kicker-text"><span/> THE ART OF THE EVERYDAY</div>
      <h1 id="lux-hero-title">{headline}</h1>
      <p>Discover timepieces, jewelry and signature accessories selected for their character, finish and enduring style.</p>
      <button type="button" className="lux-hero-button" onClick={()=>onBrowse('All')}>Explore the collection <i className="bi bi-arrow-right" aria-hidden="true"/></button>
      <div className="lux-hero-caption"><span>01 / THE EDIT</span><span>ASTERIA LUXURY HOUSE</span></div>
    </div>
    <div className="lux-hero-image"><img src="/images/asteria-editorial.webp" alt="Editorial composition of gold-tone accessories and a watch on stone" width="1200" height="800" fetchPriority="high"/><span>COLLECTION INSPIRATION</span></div>
  </section>
}

export function LuxuryCollections({ selectedCategory, onBrowse, extraCategories=[] }) {
  const known = new Set(collections.map(c=>c.name))
  return <section className="lux-collections" aria-labelledby="lux-collections-title">
    <div className="lux-section-heading"><div><p className="lux-kicker-text">EXPLORE BY CATEGORY</p><h2 id="lux-collections-title">The house collections.</h2></div><button className="lux-text-button" type="button" onClick={()=>onBrowse('All')}>Shop all <i className="bi bi-arrow-right" aria-hidden="true"/></button></div>
    <div className="lux-collection-grid">{collections.map(c=><button key={c.name} aria-pressed={selectedCategory===c.name} type="button" className={`lux-category-card ${selectedCategory===c.name?'selected':''}`} onClick={()=>onBrowse(c.name)}>
      <div className="lux-category-image"><img src={c.image} alt={c.name+' collection inspiration'} width="500" height="500" loading="lazy"/></div>
      <div className="lux-category-copy"><span><strong>{c.name}</strong><small>{c.description}</small></span><i className="bi bi-arrow-up-right" aria-hidden="true"/></div>
    </button>)}</div>
    {extraCategories.filter(c=>c!=='All'&&!known.has(c)).length>0&&<div className="lux-more-categories">{extraCategories.filter(c=>c!=='All'&&!known.has(c)).map(c=><button key={c} type="button" className="lux-text-button" onClick={()=>onBrowse(c)}>{c}<i className="bi bi-arrow-right" aria-hidden="true"/></button>)}</div>}
  </section>
}

export function LuxuryFooter({ storeName, supportEmail, supportPhone, onBrowse, onAccount }) {
  return <footer className="lux-footer">
    <div className="lux-footer-inner"><div className="lux-footer-brand"><span className="lux-footer-mark">A<span>✦</span></span><div><h2>{storeName}</h2><p>Fine details. Considered style. Pieces to make your own.</p></div></div>
      <div><h3>Collections</h3>{collections.map(c=><button type="button" key={c.name} onClick={()=>onBrowse(c.name)}>{c.name}</button>)}</div>
      <div><h3>Client services</h3><Link to="/about">The house</Link><Link to="/contact">Contact us</Link><button type="button" onClick={onAccount}>Your account</button>{supportEmail&&<a href={'mailto:'+supportEmail}>Email the house</a>}{supportPhone&&<a href={'tel:'+supportPhone.replace(/[^+\d]/g,'')}>Telephone</a>}</div>
    </div>
    <div className="lux-footer-bottom"><span>© {new Date().getFullYear()} {storeName}</span><span>All rights reserved.</span></div>
  </footer>
}
