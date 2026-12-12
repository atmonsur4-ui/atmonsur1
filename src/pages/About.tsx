import heroImage from '../assets/hero-fmcg.webp'
import { Icon, type IconName } from '../components/Icon'
import { CONTACT } from '../lib/api'
import { Link } from '../lib/router'
import { useStore } from '../lib/store'

const mapQuery = encodeURIComponent(CONTACT.address)

// Brands on the shelves today. Keep in step with the range in admin.
const BRANDS = ['Pepsi', '7up', 'American Cola', 'Lipton', 'Fearless', 'Reaktor', 'Supa Komando', 'Planet', 'Kivo', 'Checkers',
  'Chikki', 'Golden Penny', 'Indomie', 'Sahara', 'Auntie B', 'Sonia', 'SpiCity', 'Happy Home', 'Hypo']

const CUSTOMERS: [IconName, string, string][] = [
  ['user', 'Households', 'Stock up the kitchen and the store room by the carton or pack, and save on what you use every day.'],
  ['cart', 'Shops & supermarkets', 'Restock your shelves with fast-moving brands at discounted bulk prices, without the trip to a distant market.'],
  ['truck', 'Restaurants & hotels', 'Drinks, noodles, rice, seasoning and cleaning supplies delivered together, on one order.'],
  ['shield', 'Offices, schools & events', 'Order drinks and supplies in the quantities you need, with the total agreed before delivery.'],
]

export function About() {
  const { catalogue } = useStore()
  const online = catalogue?.payments === 'palmpay'
  const categories = catalogue?.categories ?? []
  const count = catalogue?.products.length ?? 0

  return <>
    <section className="contact-hero about-hero"><div className="shell">
      <span className="kicker light">About Atmonsur</span>
      <h1>Everyday essentials,<br />supplied from Epe.</h1>
      <p>Atmonsur Multiglobal Resources Ltd supplies drinks, food and household essentials to homes and businesses, at retail and wholesale prices.</p>
    </div></section>

    <section className="section shell about-intro">
      <div>
        <span className="kicker">Who we are</span>
        <h2>A walk-in store and wholesale supplier for Lagos</h2>
        <p>Atmonsur is a fast-moving consumer goods (FMCG) supplier with a walk-in store on Iraye Road, opposite Epe Grammar School. We stock the brands Nigerian homes and businesses buy every day: soft drinks and energy drinks, garri mix and creamer, noodles, rice, seasoning, pasta and cleaning products.</p>
        <p>We sell by the carton or pack, never by single sachets or pieces, so every price is clear and every order is easy to plan. Buy one carton for your home, or pallets and trucks for your business: the same team handles both.</p>
        <p>This website lets you see our range and prices, order at any time, and choose delivery or free pickup from the store.</p>
        <div className="about-ctas"><Link to="/shop" className="button primary">Browse the shop <Icon name="arrow" /></Link><Link to="/contact" className="button secondary">Contact us</Link></div>
      </div>
      <figure className="about-photo"><img src={heroImage} width="1536" height="1024" alt="Drinks, rice, noodles and other everyday products of the kind Atmonsur supplies" loading="lazy" /></figure>
    </section>

    <section className="about-facts" aria-label="Atmonsur at a glance"><div className="shell">
      <div><b>{categories.length || '–'}</b><span>product ranges</span></div>
      <div><b>{count || '–'}</b><span>products online</span></div>
      <div><b>Retail, bulk & wholesale</b><span>from one carton to a full truck</span></div>
      <div><b>Delivery or pickup</b><span>Epe, all of Lagos and beyond</span></div>
    </div></section>

    {categories.length > 0 && <section className="section shell" aria-labelledby="ranges-h">
      <div className="section-heading"><div><span className="kicker">What we sell</span><h2 id="ranges-h">Our product ranges</h2></div><Link className="text-link" to="/shop">See every product <Icon name="arrow" size={17} /></Link></div>
      <div className="about-ranges">{categories.map(c => <Link key={c.name} to={`/shop?category=${encodeURIComponent(c.name)}`} style={{ background: c.color }}>
        <b>{c.name}</b><span>{c.note}</span><em>{catalogue!.products.filter(p => p.category === c.name).length} products <Icon name="arrow" size={15} /></em></Link>)}</div>
      <div className="about-brands"><span className="kicker">Brands on our shelves include</span><ul>{BRANDS.map(b => <li key={b}>{b}</li>)}</ul></div>
    </section>}

    <section className="section shell" aria-labelledby="serve-h">
      <div className="section-heading"><div><span className="kicker">Who we serve</span><h2 id="serve-h">Built for homes and businesses</h2></div></div>
      <div className="about-cards">{CUSTOMERS.map(([icon, title, text]) => <div key={title}><i><Icon name={icon} size={24} /></i><b>{title}</b><p>{text}</p></div>)}</div>
    </section>

    <section className="section about-how" aria-labelledby="how-h"><div className="shell">
      <span className="kicker">How buying works</span><h2 id="how-h">Simple, clear and paid before delivery</h2>
      <ol>
        <li><span>1</span><b>Choose your cartons or packs</b><p>Every product shows its pack size and price. Ordering 5 or more of a product? Chat with us on WhatsApp for a discounted price.</p></li>
        <li><span>2</span><b>Pay before delivery</b><p>{online ? 'Pay securely online with PalmPay, by app or bank transfer.' : 'After you order, you see our bank details and the exact amount to transfer.'} We confirm your payment before anything leaves the store.</p></li>
        <li><span>3</span><b>Delivery or free pickup</b><p>We deliver within Epe, across Lagos and outside Lagos. Contact our team on WhatsApp for delivery fees and details, or pick up free from our store.</p></li>
      </ol>
      <p className="about-how-more">Buying by the pallet or truck? <Link className="underline" to="/wholesale#quote">Request a wholesale quote</Link>.</p>
    </div></section>

    <section className="section shell" aria-labelledby="promise-h">
      <div className="section-heading"><div><span className="kicker">What you can expect</span><h2 id="promise-h">Our promise to customers</h2></div></div>
      <div className="about-cards three">
        <div><i><Icon name="cart" size={24} /></i><b>Clear prices</b><p>Pack sizes and prices are shown up front. For 5 or more packs, or for delivery fees, our team gives you a proper price on WhatsApp.</p></div>
        <div><i><Icon name="truck" size={24} /></i><b>Dependable supply</b><p>Everyday brands kept in stock, packed by the carton and delivered to your door or ready for pickup.</p></div>
        <div><i><Icon name="phone" size={24} /></i><b>Real people to talk to</b><p>Call, email or message us on WhatsApp about stock, prices, delivery or a large order. We’ll help you get it right.</p></div>
      </div>
    </section>

    <section className="section shell about-visit" aria-labelledby="visit-h">
      <div><span className="kicker">Visit or contact us</span><h2 id="visit-h">Come and see us in Epe</h2>
        <p>Walk in to shop, collect an online order or talk to us about supplying your business.</p>
        <div className="about-ctas"><a className="button orange" href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noreferrer"><Icon name="location" size={18} /> Get directions</a>
          <a className="button secondary" href={`${CONTACT.whatsapp}?text=${encodeURIComponent('Hello Atmonsur, I would like to know more about your products')}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a></div>
      </div>
      <ul className="about-contact">
        <li><Icon name="location" size={19} /><span><small>Walk-in store</small>{CONTACT.address}</span></li>
        <li><Icon name="phone" size={19} /><span><small>Business & enquiries</small><a href={CONTACT.phoneHref}>{CONTACT.phone}</a></span></li>
        <li><Icon name="phone" size={19} /><span><small>Customer care</small><a href={CONTACT.careHref}>{CONTACT.care}</a></span></li>
        <li><Icon name="mail" size={19} /><span><small>Email</small><a className="break-all" href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></span></li>
      </ul>
    </section>
  </>
}
