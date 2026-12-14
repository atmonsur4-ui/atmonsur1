import type { CSSProperties } from 'react'
import heroImage from '../assets/hero-fmcg.webp'
import { Icon } from '../components/Icon'
import { ProductArt } from '../components/ProductArt'
import { ProductCard, WholesaleStrip, whatsappLink } from '../components/Product'
import { formatKobo } from '../lib/api'
import { Link, navigate } from '../lib/router'
import { useStore } from '../lib/store'
import { BULK_QTY, hasPrice } from '../../server/src/pricing.ts'

export function CatalogueStatus() {
  const { catalogue, catalogueError, retry } = useStore()
  if (catalogue) return null
  return <div className="empty" role="status">
    {catalogueError ? <>{catalogueError} <button className="text-link inline-flex" onClick={retry}>Try again</button></> : 'Loading products…'}
  </div>
}

export function Home() {
  const { catalogue } = useStore()
  const products = catalogue?.products ?? []
  const priced = products.filter(hasPrice) // unpriced products are listed but left out of prices and best sellers
  const shopBulk = () => navigate('/wholesale')
  const online = catalogue?.payments === 'palmpay'

  return <>
    <section className="shell hero">
      <div className="hero-copy">
        <div className="eyebrow"><span></span>Everyday essentials, ready to order</div>
        <h1>Stock up smarter.<br /><em>Grow your business.</em></h1>
        <p>Shop trusted beverages, food and household essentials at clear prices, with dependable delivery across Nigeria.</p>
        <div className="hero-ctas"><Link to="/shop" className="button primary">Shop products <Icon name="arrow" /></Link><button className="button secondary" onClick={shopBulk}>Buy in bulk</button></div>
        <div className="hero-proof"><span><Icon name="shield" size={17} /> {online ? 'Secure payment with PalmPay' : 'Pay by bank transfer'}</span><span><Icon name="truck" size={17} /> Delivery or free store pickup</span></div>
      </div>
      <div className="hero-visual">
        <img src={heroImage} width="1536" height="1024" fetchPriority="high" alt="An assortment of essentials including drinks, grains, noodles and cleaning products" />
        <div className="offer-float"><b>5+ packs?</b><span>ask for a discount on WhatsApp</span></div>
        <div className="stock-float"><span className="pulse"></span><span><b>Fresh stock</b><small>Ready to dispatch</small></span></div>
      </div>
    </section>
    <Ticker items={[...(catalogue?.categories.map(c => c.name) ?? []), ...priced.slice(0, 8).map(p => p.name), 'Pay by bank transfer', 'Free pickup in Epe', 'Wholesale welcome']} />
    <WholesaleStrip />

    <section className="section shell" id="categories" aria-labelledby="cat-h">
      <div className="section-heading"><div><span className="kicker">Find what you need</span><h2 id="cat-h">Shop by category</h2></div><Link className="text-link" to="/shop">View all products <Icon name="arrow" size={17} /></Link></div>
      <CatalogueStatus />
      {catalogue && <div className="category-grid" style={{ '--cols': Math.min(catalogue.categories.length, 5) } as CSSProperties}>{catalogue.categories.map(c => {
        const items = products.filter(p => p.category === c.name)
        const photos = items.filter(p => p.image_url).slice(0, 3) // real product photos where we have them
        return <Link key={c.name} to={`/shop?category=${encodeURIComponent(c.name)}`} className="category-card" style={{ '--tint': c.color } as CSSProperties}>
          <div className={`category-visual photos-${photos.length}`} aria-hidden="true">
            {photos.length ? photos.map((p, i) => <span key={p.id} className={`cat-photo cat-photo-${i}`}><img src={p.image_url!} alt="" loading="lazy" /></span>)
              : <ProductArt kind={c.art_kind} color={c.art_kind === 'cleaner' ? '#269b74' : c.art_kind === 'bottle' ? '#398ed0' : '#ef8b20'} />}
          </div>
          <div className="category-text"><b>{c.name}</b><small>{c.note}</small>
            <span className="category-meta">{items.length ? `${items.length} product${items.length === 1 ? '' : 's'}` : 'Coming soon'}<span>Shop <Icon name="arrow" size={15} /></span></span></div>
        </Link>
      })}</div>}
    </section>

    {priced.length > 0 && <section className="section shell home-products" aria-labelledby="best-h">
      <div className="section-heading"><div><span className="kicker">Popular right now</span><h2 id="best-h">Best sellers</h2></div><Link className="text-link" to="/shop">Explore the store <Icon name="arrow" size={17} /></Link></div>
      <div className="products-grid">{priced.slice(0, 3).map(p => <ProductCard key={p.id} product={p} />)}</div>
    </section>}

    <section className="shell wholesale" id="offers" aria-labelledby="offers-h">
      <div className="wholesale-copy"><span className="kicker light">Built for your business</span><h2 id="offers-h">Buying for a shop,<br />hotel or office?</h2>
        <p>Ordering {BULK_QTY} or more of a product? Chat with us on WhatsApp for a discounted price. For pallets and trucks, request a wholesale quote.</p>
        <ul><li><span>01</span>Discounted prices on WhatsApp from {BULK_QTY} packs</li><li><span>02</span>{online ? 'Pay online with PalmPay or bank transfer' : 'Pay by bank transfer, then we deliver'}</li><li><span>03</span>Delivery fees agreed on WhatsApp, or free pickup in Epe</li></ul>
        <button className="button orange" onClick={shopBulk}>Bulk &amp; wholesale prices <Icon name="arrow" /></button></div>
      <div className="wholesale-card"><span className="mini-label">Bulk discount</span>
        <div><b>{BULK_QTY}+ packs?</b><span>ask for your discounted price</span></div>
        <a className="button orange w-full" href={whatsappLink(`Hello Atmonsur, I'd like a discounted price for ${BULK_QTY} or more packs.`)} target="_blank" rel="noopener">Chat on WhatsApp <Icon name="arrow" /></a>
        <small>Our team replies with a price for your exact order.</small></div>
    </section>

    <section className="section shell why" id="about" aria-labelledby="about-h">
      <div className="why-title"><span className="kicker">Why Atmonsur</span><h2 id="about-h">Supply you can count on</h2><p>Atmonsur Multiglobal Resources Ltd supplies households and businesses from our walk-in store in Epe, Lagos.</p><Link className="text-link mt-4 inline-flex" to="/about">More about us <Icon name="arrow" size={17} /></Link></div>
      <div className="benefits">
        <div><i><Icon name="truck" size={27} /></i><b>Reliable delivery</b><p>Choose delivery at checkout and contact our team on WhatsApp for the fee and details, or pick up free from our store.</p></div>
        <div><i><Icon name="shield" size={27} /></i>{online
          ? <><b>Secure payments</b><p>Pay through PalmPay’s secure checkout, with your PalmPay app or by bank transfer. Your bank and wallet details never pass through our website.</p></>
          : <><b>Simple payment</b><p>Place your order online, pay by bank transfer, and we deliver or prepare your pickup as soon as your payment is confirmed.</p></>}</div>
        <div><i><Icon name="cart" size={27} /></i><b>Bulk &amp; wholesale</b><p>Discounted prices on WhatsApp from {BULK_QTY} packs, and we supply by the pallet, half truck or full truck.</p></div>
      </div>
    </section>
  </>
}

/** Rolling strip under the hero; the list is drawn twice so the loop is seamless. */
function Ticker({ items }: { items: string[] }) {
  if (!items.length) return null
  const row = (hidden?: boolean) => <ul aria-hidden={hidden || undefined}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
  return <div className="ticker" aria-label="What we stock"><div className="ticker-track">{row()}{row(true)}</div></div>
}
