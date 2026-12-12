import { Icon } from './Icon'
import { ProductArt } from './ProductArt'
import { CONTACT, formatKobo, type Product } from '../lib/api'
import { useStore } from '../lib/store'
import { Link } from '../lib/router'
import { productPath } from '../../server/src/slug.ts'
import { BULK_QTY, hasPrice } from '../../server/src/pricing.ts'

/** WhatsApp chat with the store, with the first message already typed. */
export const whatsappLink = (text: string) => `${CONTACT.whatsapp}?text=${encodeURIComponent(text)}`

/** Discounts for bigger orders are agreed on WhatsApp, not shown online. */
export function BulkNote({ product, qty, className = '' }: { product?: Product; qty?: number; className?: string }) {
  const msg = product ? `Hello Atmonsur, I'd like ${Math.max(qty ?? 0, BULK_QTY)} packs of ${product.name} (${product.pack}). What's your discounted price?`
    : `Hello Atmonsur, I'd like to order ${BULK_QTY} or more packs. What's your discounted price?`
  return <p className={`whatsapp-note ${className}`}><Icon name="phone" size={17} /><span>Ordering {BULK_QTY} or more? <a href={whatsappLink(msg)} target="_blank" rel="noopener">Chat with us on WhatsApp</a> for a discounted price.</span></p>
}

/** Delivery fees aren't charged online: the team gives an estimate on WhatsApp. */
export function DeliveryNote({ className = '' }: { className?: string }) {
  return <p className={`whatsapp-note ${className}`}><Icon name="truck" size={17} /><span>For delivery fees and details, <a href={whatsappLink('Hello Atmonsur, please can I get a delivery estimate for my order?')} target="_blank" rel="noopener">contact the Atmonsur team on WhatsApp</a> for a proper estimate. Pickup from our Epe store is free.</span></p>
}

export function ProductImage({ product, className }: { product: Product; className?: string }) {
  return product.image_url
    ? <img src={product.image_url} alt={product.name} className={`product-photo ${className ?? ''}`} loading="lazy" />
    : <ProductArt kind={product.art_kind} color={product.color} />
}

export function FavouriteButton({ product: p, className = '' }: { product: Product; className?: string }) {
  const { favourites, toggleFavourite } = useStore()
  const on = favourites.has(p.id)
  return <button className={`fav-btn ${on ? 'on' : ''} ${className}`} onClick={() => toggleFavourite(p)} aria-pressed={on}
    aria-label={on ? `Remove ${p.name} from favourites` : `Save ${p.name} to favourites`} title={on ? 'Saved to favourites' : 'Save to favourites'}>
    <Icon name="heart" size={18} />
  </button>
}

export function ProductCard({ product: p }: { product: Product }) {
  const { add } = useStore()
  const priced = hasPrice(p)
  return <article className="product-card">
    <div className="product-media-wrap">
      {p.badge && <span className="badge">{p.badge}</span>}
      <FavouriteButton product={p} />
      <Link to={productPath(p)} className="product-media" tabIndex={-1} aria-hidden="true"><ProductImage product={p} /></Link>
    </div>
    <div className="product-body">
      <span className="product-category">{p.category}</span>
      <h3><Link to={productPath(p)} className="product-link">{p.name}</Link></h3>
      <p className="product-pack">{p.pack}</p>
      {priced ? <p className="product-price"><b>{formatKobo(p.price_kobo)}</b><span>per pack</span></p>
        : <p className="product-price"><b className="on-request">Price coming soon</b></p>}
    </div>
    {priced ? <button className="add-btn" onClick={() => add(p)} aria-label={`Add ${p.name} to cart`}><Icon name="cart" size={17} /> Add to cart</button>
      : <button className="add-btn" disabled>Not yet available</button>}
  </article>
}

export function WholesaleStrip() {
  return <section className="buyer-strip" aria-label="Wholesale"><div className="shell buyer-inner">
    <p className="wholesale-strip-text"><b>Buying {BULK_QTY} or more, or stocking a shop, hotel or office?</b> Chat with us on WhatsApp for a discounted price. We also supply by the pallet or truck.</p>
    <Link to="/wholesale" className="button orange">Bulk &amp; wholesale <Icon name="arrow" /></Link>
  </div></section>
}
