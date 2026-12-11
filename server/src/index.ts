// Atmonsur Store server: JSON API for the website, PalmPay payment notifications, admin pages, and the built website itself.
import { Hono, type MiddlewareHandler } from 'hono'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { secureHeaders } from 'hono/secure-headers'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { pageHtml, productPage, robots, site, sitemap } from './seo.ts'
import { productIdFromPath } from './slug.ts'
import { migrate, sql, type PricedRow } from './db.ts'
import { getOrder, notifyNewOrder, settleOrder, type PalmPayOrder } from './orders.ts'
import { notifyOwner } from './notify.ts'
import { deliveryFee, PLACEHOLDER_KOBO, lineTotal, unitPrice, type DeliveryRate } from './pricing.ts'
import { parseCheckout, parseEnquiry, parseQuote, REFERENCE } from './validate.ts'
import { newReference, notificationValid, palmpay, palmpayConfigured } from './palmpay.ts'
import { admin } from './admin.ts'
import { accounts, currentCustomer, googleConfigured } from './accounts.ts'
import { rateLimit } from './rateLimit.ts'

export const app = new Hono()
const PALMPAY_NOTIFY_PATH = '/api/palmpay/notify'
const siteUrl = (c: { req: { url: string } }) => process.env.SITE_URL ?? new URL(c.req.url).origin
// Content Security Policy: the browser runs only the site's own script and loads nothing from other sites, so even an
// injected <script> would not run, and no other site can show these pages in a frame (clickjacking). Product photos
// may be https links. Admin pages carry small inline scripts of their own, so they also allow inline scripts.
const csp = (inlineScripts: boolean) => secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"], scriptSrc: inlineScripts ? ["'self'", "'unsafe-inline'"] : ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:', 'https:'], fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"], frameAncestors: ["'none'"],
  },
  xFrameOptions: 'DENY', referrerPolicy: 'strict-origin-when-cross-origin',
})
const siteHeaders = csp(false), adminHeaders = csp(true)
app.use((c, next) => (c.req.path === '/admin' || c.req.path.startsWith('/admin/') ? adminHeaders : siteHeaders)(c, next))
// Size caps, so oversized requests are refused before they are read: JSON is small; admin photo uploads are up to 3 MB.
const tooLarge = (c: { json: (b: object, s: 413) => Response }) => c.json({ error: 'Request too large.' }, 413)
app.use('/api/*', bodyLimit({ maxSize: 100 * 1024, onError: tooLarge }))
app.use('/admin/*', bodyLimit({ maxSize: 5 * 1024 * 1024, onError: c => c.text('Upload too large (over 5 MB).', 413) }))

// Cross-site protection for the login cookie: other websites can't send JSON here without a CORS preflight,
// which this server never approves. So every API POST must be JSON (PalmPay's notification is checked by signature).
const jsonOnly: MiddlewareHandler = async (c, next) => {
  if (c.req.method === 'POST' && c.req.path !== PALMPAY_NOTIFY_PATH && !c.req.header('content-type')?.startsWith('application/json')) {
    return c.json({ error: 'Expected JSON.' }, 415)
  }
  await next()
}
app.use('/api/*', jsonOnly)
app.route('/api/account', accounts)

app.get('/api/catalogue', async c => {
  const [categories, products, zones] = await Promise.all([
    sql`select name, note, color, art_kind from categories order by sort, name`,
    sql`select id, name, category, pack, price_kobo, bulk_price_kobo, bulk_min_qty, badge, image_url, art_kind, color, description
        from products where active order by sort, id`,
    sql`select id, name, fee_kobo, included_packs, extra_per_pack_kobo, needs_address from delivery_zones where active order by sort, id`,
  ])
  c.header('Cache-Control', 'public, max-age=60')
  // Shown to customers paying by transfer; null until the owner sets the BANK_* variables.
  const bank = process.env.BANK_ACCOUNT_NUMBER
    ? { name: process.env.BANK_NAME ?? '', account_number: process.env.BANK_ACCOUNT_NUMBER, account_name: process.env.BANK_ACCOUNT_NAME ?? '' } : null
  return c.json({ categories, products, zones, payments: palmpayConfigured() ? 'palmpay' : 'transfer', bank, google_login: googleConfigured() })
})

// Prices and delivery fees always come from the database here, never from the browser.
app.post('/api/checkout', rateLimit(10), async c => {
  const parsed = parseCheckout(await c.req.json().catch(() => null))
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  const { items, customer } = parsed.value

  const products = await sql<PricedRow[]>`select id, name, pack, price_kobo, bulk_price_kobo, bulk_min_qty from products where active and price_kobo > ${PLACEHOLDER_KOBO} and id in ${sql(items.map(i => i.product_id))}`
  const [zone] = await sql`select * from delivery_zones where id = ${customer.zone} and active`
  if (!zone) return c.json({ error: 'Please choose a valid delivery option.' }, 400)
  if (zone.needs_address && (customer.address.length < 5 || !customer.city)) return c.json({ error: 'Please enter your delivery address and city.' }, 400)
  if (products.length !== items.length) return c.json({ error: 'Some items in your cart are no longer available. Please review your cart.' }, 409)

  const lines = items.map(i => {
    const p = products.find(p => p.id === i.product_id)!
    return { product_id: p.id, name: p.name, pack: p.pack, qty: i.qty, unit_price_kobo: unitPrice(p, i.qty), line_total_kobo: lineTotal(p, i.qty) }
  })
  const subtotal = lines.reduce((s, l) => s + l.line_total_kobo, 0)
  const deliveryFeeKobo = deliveryFee(zone as DeliveryRate, lines.reduce((n, l) => n + l.qty, 0))
  const total = subtotal + deliveryFeeKobo
  const reference = newReference()
  const account = await currentCustomer(c) // null for guest checkout
  const paymentMethod = palmpayConfigured() ? 'palmpay' : 'transfer'

  const orderId = await sql.begin(async tx => {
    const [order] = await tx`insert into orders ${tx({
      reference, payment_method: paymentMethod, customer_id: account?.id ?? null, customer_name: customer.name, email: customer.email, phone: customer.phone,
      delivery_zone: zone.id, delivery_zone_name: zone.name,
      address: zone.needs_address ? customer.address : null, city: zone.needs_address ? customer.city : null, notes: customer.notes || null,
      subtotal_kobo: subtotal, delivery_fee_kobo: deliveryFeeKobo, total_kobo: total,
    })} returning id`
    await tx`insert into order_items ${tx(lines.map(l => ({ ...l, order_id: order.id })))}`
    // Signed-in customers: save a new delivery address to their address book so the next checkout can reuse it.
    if (account && zone.needs_address) {
      const [{ n }] = await tx`select count(*)::int as n from customer_addresses where customer_id = ${account.id}`
      const [same] = await tx`select 1 from customer_addresses where customer_id = ${account.id} and delivery_zone = ${zone.id}
        and lower(address) = lower(${customer.address}) and lower(city) = lower(${customer.city})`
      if (!same && n < 10) await tx`insert into customer_addresses ${tx({
        customer_id: account.id, label: customer.city || 'Delivery address', delivery_zone: zone.id, address: customer.address, city: customer.city, is_default: n === 0,
      })}`
    }
    return order.id as number
  })

  if (paymentMethod === 'transfer') { // no online payment yet: the order is placed now and paid by bank transfer before delivery
    await notifyNewOrder((await getOrder(reference))!)
    return c.json({ checkout_url: `/order?reference=${reference}`, reference })
  }

  try {
    const data = await palmpay('/api/v2/payment/merchant/createorder', {
      orderId: reference, amount: total, currency: 'NGN',
      title: 'Atmonsur Store order',
      description: lines.map(l => `${l.qty} x ${l.name}`).join(', ').slice(0, 200),
      notifyUrl: siteUrl(c) + PALMPAY_NOTIFY_PATH,
      callBackUrl: `${siteUrl(c)}/order?reference=${reference}`,
    })
    if (!data?.checkoutUrl) throw new Error('PalmPay returned no checkoutUrl')
    return c.json({ checkout_url: data.checkoutUrl, reference })
  } catch (e) {
    console.error(e)
    await sql`update orders set status = 'failed' where id = ${orderId}`
    return c.json({ error: 'Payment could not be started. Please try again in a moment.' }, 502)
  }
})

// Confirmation page. If PalmPay's notification hasn't arrived yet, ask PalmPay directly so the customer sees the result now.
app.get('/api/orders/:reference', rateLimit(30), async c => {
  const reference = c.req.param('reference')
  if (!REFERENCE.test(reference)) return c.json({ error: 'Order not found.' }, 404)
  let order = await getOrder(reference)
  if (!order) return c.json({ error: 'Order not found.' }, 404)
  if (order.status === 'pending' && order.payment_method === 'palmpay') {
    try {
      const tx: PalmPayOrder = await palmpay('/api/v2/payment/merchant/order/queryStatus', { orderId: reference })
      order = (await settleOrder({ ...tx, orderId: reference })) ?? order
    } catch (e) {
      console.error(e) // PalmPay unreachable or order unknown to it: stays pending, the customer can check again
    }
  }
  // Only what the confirmation page needs; the unguessable reference is the customer's key to it.
  return c.json({
    reference: order.reference, status: order.status, payment_method: order.payment_method, first_name: order.customer_name.split(' ')[0], delivery: order.delivery_zone_name,
    fulfilment: order.fulfilment, pickup: !order.address,
    items: order.items.map(i => ({ name: i.name, pack: i.pack, qty: i.qty, line_total_kobo: i.line_total_kobo })),
    subtotal_kobo: order.subtotal_kobo, delivery_fee_kobo: order.delivery_fee_kobo, total_kobo: order.total_kobo,
  })
})

app.post('/api/enquiries', rateLimit(5), async c => {
  const parsed = parseEnquiry(await c.req.json().catch(() => null))
  if (parsed.spam) return c.json({ ok: true }) // look successful to bots
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  const e = parsed.value
  await sql`insert into enquiries ${sql(e)}`
  await notifyOwner(`New enquiry: ${e.subject} (${e.name})`, `${e.message}\n\nName: ${e.name}\nPhone: ${e.phone}\nEmail: ${e.email}\n\nAll enquiries: ${process.env.SITE_URL ?? ''}/admin/enquiries`)
  return c.json({ ok: true })
})

// Pallet / truck orders are priced by quotation: saved as an enquiry and emailed to the owner.
app.post('/api/wholesale-quote', rateLimit(5), async c => {
  const parsed = parseQuote(await c.req.json().catch(() => null))
  if (parsed.spam) return c.json({ ok: true }) // look successful to bots
  if (!parsed.ok) return c.json({ error: parsed.error }, 400)
  const q = parsed.value
  const message = [`Order size: ${q.size}`, `Products and quantities:\n${q.products}`, `Deliver to: ${q.location}`,
    ...(q.business ? [`Business: ${q.business}`] : []), ...(q.notes ? [`Notes: ${q.notes}`] : [])].join('\n\n')
  await sql`insert into enquiries ${sql({ name: q.name, phone: q.phone, email: q.email, subject: `Wholesale quote: ${q.size}`, message })}`
  await notifyOwner(`Wholesale quote request: ${q.size} (${q.business || q.name})`,
    `${message}\n\nName: ${q.name}\nPhone: ${q.phone}\nEmail: ${q.email}\n\nAll enquiries: ${process.env.SITE_URL ?? ''}/admin/enquiries`)
  return c.json({ ok: true })
})

// PalmPay posts payment results here (we send this address as notifyUrl with every order).
// It must answer the plain text "success", or PalmPay retries (5s, 30s, 4m … up to 15h).
app.post(PALMPAY_NOTIFY_PATH, async c => {
  const raw = await c.req.text()
  let body: Record<string, unknown>
  try { body = JSON.parse(raw) } catch { body = Object.fromEntries(new URLSearchParams(raw)) } // docs show JSON; accept a form post too
  if (!notificationValid(body, process.env.PALMPAY_PUBLIC_KEY ?? '')) {
    console.error('PalmPay notification with an invalid signature ignored', body.orderId)
    return c.text('invalid signature', 401)
  }
  await settleOrder(body as unknown as PalmPayOrder) // only orderStatus 2 with the exact amount marks an order paid
  return c.text('success')
})

app.all('/api/*', c => c.json({ error: 'Not found' }, 404))
app.route('/admin', admin)

// The built website (npm run build → dist/). Hashed asset files never change, so browsers may cache them for a year.
app.use('/assets/*', async (c, next) => { await next(); c.header('Cache-Control', 'public, max-age=31536000, immutable') })
// Each main page gets its own title, description and canonical address, so Google doesn't treat them as duplicates.
const PAGES: Record<string, { title: string; description: string }> = {
  '/': { title: 'Atmonsur Store | Drinks, food and household essentials in Epe, Lagos',
    description: 'Order drinks, noodles, rice and household essentials by the carton or pack from Atmonsur in Epe, Lagos. Retail, bulk and wholesale prices, delivery across Lagos or free store pickup.' },
  '/shop': { title: 'Shop all products | Atmonsur Store',
    description: 'Browse Atmonsur\'s full range with prices: soft drinks, energy drinks, water, noodles, rice, garri, seasoning, milk and cleaning products, sold by the carton or pack.' },
  '/wholesale': { title: 'Bulk & wholesale prices | Atmonsur Store',
    description: 'Bulk prices for shops, supermarkets, hotels and offices, and wholesale supply by the pallet, half truck or full truck from Atmonsur in Epe, Lagos. Request a quote online.' },
  '/about': { title: 'About us | Atmonsur Store',
    description: 'Atmonsur Multiglobal Resources Ltd supplies drinks, food and household essentials from our walk-in store in Epe, Lagos, at retail, bulk and wholesale prices, with delivery or free pickup.' },
  '/contact': { title: 'Contact us | Atmonsur Store',
    description: 'Call, WhatsApp or email Atmonsur, or visit our store on Iraye Road, opposite Epe Grammar School, Epe, Lagos. Ask about stock, prices, bulk orders and delivery.' },
  '/privacy': { title: 'Privacy policy | Atmonsur Store', description: 'How Atmonsur Multiglobal Resources Ltd collects, uses and protects your information when you shop with us.' },
  '/terms': { title: 'Terms & conditions | Atmonsur Store', description: 'The terms for ordering from Atmonsur: prices, payment before delivery, delivery and pickup, and returns.' },
}
// The business itself, for Google: links the website to the Atmonsur listing on Search and Maps.
const business = () => ({
  '@context': 'https://schema.org', '@type': ['WholesaleStore', 'GroceryStore'], '@id': `${site()}/#business`,
  name: 'Atmonsur Multiglobal Resources Ltd', url: `${site()}/`, logo: `${site()}/icon-512.png`, image: `${site()}/og-image.jpg`,
  telephone: '+2349078432867', email: 'atmonsurmultiglobalresources@gmail.com', priceRange: '₦₦',
  address: { '@type': 'PostalAddress', streetAddress: 'Iraye Road, opposite Epe Grammar School', addressLocality: 'Epe', addressRegion: 'Lagos', addressCountry: 'NG' },
  areaServed: 'Lagos', contactPoint: { '@type': 'ContactPoint', telephone: '+2348158736211', contactType: 'customer service', areaServed: 'NG' },
})
const page = (path: string) => pageHtml({ path, ...PAGES[path], jsonLd: path === '/' ? { '@context': 'https://schema.org', '@graph': [{ '@type': 'WebSite', '@id': `${site()}/#website`, name: 'Atmonsur Store', alternateName: ['Atmonsur', 'Atmonsur Multiglobal Resources'], url: `${site()}/` }, business()] } : undefined })
app.get('/', c => c.html(page('/'))) // not the raw dist/index.html: the preview image needs a full address
app.get('/index.html', c => c.redirect('/', 301))
app.use('/*', serveStatic({ root: './dist' }))
// Product photos uploaded in admin. Each id's bytes never change, so browsers and Vercel's CDN may keep them for a year.
app.get('/images/:id{[0-9]{1,9}}', async c => {
  const [img] = await sql<{ mime: string; data: Buffer }[]>`select mime, data from images where id = ${Number(c.req.param('id'))}`
  if (!img) return c.notFound()
  return c.body(new Uint8Array(img.data), 200, {
    'Content-Type': img.mime, 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
  })
})
app.get('/sitemap.xml', async c => c.body(await sitemap(), 200, { 'Content-Type': 'application/xml; charset=utf-8' }))
app.get('/robots.txt', c => c.text(robots()))
app.get('/product/*', async c => {
  const id = productIdFromPath(c.req.path)
  const html = id ? await productPage(id) : null
  return html ? c.html(html) : c.html(pageHtml(), 404) // the app shows "no longer available"
})
for (const path of Object.keys(PAGES)) if (path !== '/') app.get(path, c => c.html(page(path)))
app.get('*', c => c.html(pageHtml())) // every other path is a page of the single-page app

app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse() // e.g. 401 password prompt, 403 cross-site form
  console.error(err)
  return c.req.path.startsWith('/api/') ? c.json({ error: 'Something went wrong. Please try again.' }, 500) : c.text('Something went wrong.', 500)
})

// Database setup, once per start (on Vercel: once per function instance). If it fails, e.g. the database is briefly
// unreachable, the next call tries again instead of leaving this instance broken.
let setup: Promise<void> | null = null
export const ready = () => (setup ??= migrate().catch(e => { setup = null; throw e }))

if (!process.env.VERCEL) { // on Vercel, server/src/vercel.ts hands requests to `app` instead
  await ready()
  const port = Number(process.env.PORT ?? 3000)
  serve({ fetch: app.fetch, port }, () => console.log(`Atmonsur Store running on http://localhost:${port}`))
}
