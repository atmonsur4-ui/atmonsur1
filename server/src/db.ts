import postgres from 'postgres'
import { readFileSync } from 'node:fs'
import { PLACEHOLDER_KOBO } from './pricing.ts'

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL (see .env.example)')

export const sql = postgres(process.env.DATABASE_URL, { max: 5, onnotice: () => {} }) // hide "already exists, skipping" notices from migrate()

// Atmonsur's product range. Prices aren't known yet, so each starts at the ₦1 placeholder (PLACEHOLDER_KOBO): it's
// listed in the shop as "price coming soon" and can't be ordered until the owner sets real prices in admin.
// Photos are the owner's, shipped in public/products/<photo>.jpg.
type Item = [category: string, name: string, art: string, color: string, pack?: string, photo?: string]
const B = 'Beverages', D = 'Dairy & NDC Products', N = 'Noodles & Grains', F = 'Food & Cooking', C = 'Cleaning'
const RANGE: Item[] = [
  [B, 'American Cola 60cl', 'bottle', '#7a2e1c', 'Pack · 12 × 60cl', 'american-cola-pack'],
  [B, 'Pepsi 60cl', 'bottle', '#1d4fa3', 'Pack · 60cl bottles', 'pepsi'],
  [B, '7up 60cl', 'bottle', '#1f9d55', 'Pack · 60cl bottles'],
  [B, 'Planet Cocktail 60cl', 'bottle', '#e8590c', 'Pack · 60cl bottles'],
  [B, 'Lipton Peach Ice Tea 45cl', 'bottle', '#f08c00', 'Pack · 12 × 45cl', 'lipton-peach'],
  [B, 'Fearless Energy Drink 500ml', 'bottle', '#2b2b2b', 'Pack · 500ml bottles', 'fearless'],
  [B, 'Fearless Energy Drink 350ml', 'bottle', '#2b2b2b', 'Pack · 350ml bottles', 'fearless'],
  [B, 'Reaktor Dark Power Energy Drink 50cl', 'bottle', '#c92a2a', 'Pack · 50cl bottles', 'reaktor'],
  [B, 'Supa Komando Energy Drink 50cl', 'bottle', '#5c940d', 'Pack · 50cl bottles'],
  [B, 'Supa Komando Energy Drink 30cl', 'bottle', '#5c940d', 'Pack · 30cl bottles'],
  [B, 'Fizzle Mineral Water', 'bottle', '#3796df'],
  [B, 'Coca-Cola', 'bottle', '#c8102e'],
  [B, 'Bigi Products', 'bottle', '#e8590c'],
  [D, 'Kivo Garri Mix 3 in 1', 'carton', '#8a5a2b', 'Carton · 40 × 100g', 'kivo-garri-mix-3in1'],
  [D, 'Kivo Peanut Garri Mix 4 in 1', 'carton', '#f08c00', 'Carton · 40 × 85g', 'kivo-peanut-garri-mix'],
  [D, 'Kivo Good Time Creamer', 'carton', '#f2a11a', undefined, 'kivo-goodtime-milk'],
  [D, 'Leya Non Dairy Milk', 'carton', '#2f7ec7', undefined, 'leya-milk'],
  [D, 'Checkers Crunchy Peanuts', 'jar', '#f4b41b', 'Carton · 6 rolls', 'checkers-crunchy-peanuts'],
  [D, 'Creviva Products', 'carton', '#6b3e26'],
  [N, 'Chikki Chicken Noodles 70g', 'pack', '#ef5a25', 'Carton · 40 × 70g', 'chikki-70g'],
  [N, 'Chikki Chicken Noodles 100g', 'pack', '#ef5a25', 'Carton · 100g packs', 'chikki-100g'],
  [N, 'Chikki Smokey Jollof Noodles 100g', 'pack', '#d9480f', 'Carton · 100g packs'],
  [N, 'Golden Penny Jollof Chicken Noodles 70g', 'pack', '#c9a227', 'Carton · 40 + 2 × 70g', 'golden-penny-jollof-noodles'],
  [N, 'Indomie Chicken Noodles (Indomitables) 70g', 'pack', '#f6c90e', 'Carton · 70g packs', 'indomie-chicken'],
  [N, 'Indomie Chicken Peppersoup Noodles 70g', 'pack', '#e03131', 'Carton · 70g packs'],
  [N, 'Indomie Onion Chicken Noodles 70g', 'pack', '#7048e8', 'Carton · 70g packs'],
  [N, 'Sahara Parboiled Rice 50kg', 'bag', '#2f9e44', 'Bag · 50kg', 'sahara-rice'],
  [N, 'Surya Rice', 'bag', '#c9b38a', 'Bag'],
  [N, 'Ishu Rice', 'bag', '#c9b38a', 'Bag'],
  [N, 'Shahi Gold Rice', 'bag', '#d4a017', 'Bag'],
  [N, 'Original Garri Ijebu', 'bag', '#d87a2b'],
  [F, 'Sonia Tomato Mix 1.1kg', 'jar', '#c92a2a', 'Carton · 12 × 1.1kg', 'sonia-tomato-mix'],
  [F, 'Auntie B Spaghetti 500g', 'pack', '#2b8a3e', 'Carton · 500g packs', 'auntie-b-spaghetti'],
  [F, 'SpiCity Seasoning Powder (Stew & Jollof)', 'carton', '#c92a2a', 'Carton · 6.2kg', 'spicity'],
  [F, 'Happy Home Chicken Flavour Cubes (100 cubes)', 'carton', '#f6c90e', 'Carton · 20 × 100 cubes (4g)', 'happy-home-cubes'],
  [F, 'Happy Home Chicken Flavour Cubes (25 cubes)', 'carton', '#f6c90e', 'Carton · 80 × 25 cubes (4g)', 'happy-home-cubes'],
  [F, 'Golden Penny Mayonnaise', 'jar', '#f5e6a8'],
  [F, 'Golden Penny Wheat Flour', 'bag', '#e9d8a6', 'Bag'],
  [F, 'Wonda Natural Spices', 'jar', '#a0522d'],
  [F, 'Original Palm Oil 5L', 'jar', '#d9480f', 'Keg · 5 litres'],
  [C, 'Hypo Toilet Cleaner 725ml', 'cleaner', '#2b8a3e', 'Carton · 12 × 725ml', 'hypo-toilet-725ml'],
  [C, 'Hypo Toilet Cleaner 450ml', 'cleaner', '#2b8a3e', 'Carton · 12 × 450ml', 'hypo-toilet-450ml'],
  [C, 'Hypo Multipurpose Bleach (sachets)', 'cleaner', '#19956f', 'Carton · 100 + 12 sachets', 'hypo-bleach-sachets'],
]
const CATEGORIES = [
  { name: B, note: 'Soft drinks, energy drinks & water', color: '#e8f3ff', art_kind: 'bottle', sort: 1 },
  { name: D, note: 'Garri mix, creamer & snacks', color: '#fff4dc', art_kind: 'carton', sort: 2 },
  { name: N, note: 'Noodles, rice & garri', color: '#f7eadf', art_kind: 'bag', sort: 3 },
  { name: F, note: 'Seasoning, pasta, oil & more', color: '#fdecea', art_kind: 'jar', sort: 4 },
  { name: C, note: 'Toilet cleaner & bleach', color: '#e7f7ee', art_kind: 'cleaner', sort: 5 },
]
// The demo products shipped before the real range was known; replaced automatically only while untouched.
const OLD_DEMO_PRICES: Record<string, [number, number]> = { // [retail, wholesale] in kobo, exactly as shipped
  'Fizzle Premium Table Water': [450000, 398000], 'Kivo Goodtime Milk': [1860000, 1695000], 'Original Garri Ijebu': [720000, 645000],
  'Chicky Chicken Noodles': [1380000, 1240000], 'Checkers Crunchy Peanut': [1440000, 1275000], 'Hypo Bleach & Cleaner': [960000, 840000],
}
const OLD_DEMO = Object.keys(OLD_DEMO_PRICES)

// Product renames for databases created with earlier names. Each runs once (remembered in app_settings), so a later
// rename by the owner in admin is never undone, and a price the owner already set stays with the product.
const RENAMES: [key: string, from: string, to: string, category: string][] = [
  ['rename_leya_v1', 'Leya Milk', 'Leya Non Dairy Milk', D],
  ['rename_kivo_creamer_v1', 'Kivo Goodtime Milk', 'Kivo Good Time Creamer', D],
  ['rename_v2_cola', 'American Cola', 'American Cola 60cl', B],
  ['rename_v2_pepsi', 'Pepsi', 'Pepsi 60cl', B],
  ['rename_v2_kivo', 'Kivo Garri Mix', 'Kivo Garri Mix 3 in 1', D],
  ['rename_v2_checkers', 'Checkers Peanut', 'Checkers Crunchy Peanuts', D],
  ['rename_v2_chikki', 'Chikki Chicken Noodles', 'Chikki Chicken Noodles 70g', N],
  ['rename_v2_hypo', 'Hypo Bleach & Cleaner', 'Hypo Multipurpose Bleach (sachets)', C],
  // In case the first price list already ran with the short names.
  ['rename_v3_indomie2', 'Indomie Indomitables +2', 'Indomie Indomitables + 2 Bonus Pieces', N],
  ['rename_v3_indomie4', 'Indomie Indomitables +4', 'Indomie Indomitables + 4 Bonus Pieces', N],
  ['rename_v4_indomie2', 'Indomie Indomitables + 2 Bonus Packs', 'Indomie Indomitables + 2 Bonus Pieces', N],
  ['rename_v4_indomie4', 'Indomie Indomitables + 4 Bonus Packs', 'Indomie Indomitables + 4 Bonus Pieces', N],
]

type Tx = postgres.TransactionSql
const doneOnce = async (tx: Tx, key: string) => (await tx`select 1 from app_settings where key = ${key}`).length > 0
const markDone = (tx: Tx, key: string) => tx`insert into app_settings (key, value) values (${key}, ${new Date().toISOString()}) on conflict do nothing`

async function applyRenames(tx: Tx) {
  for (const [key, from, to, category] of RENAMES) {
    if (await doneOnce(tx, key)) continue
    await tx`update products set name = ${to} where name = ${from} and category = ${category}
      and not exists (select 1 from products where name = ${to})`
    await markDone(tx, key)
  }
}

const draft = ([category, name, art_kind, color, pack]: Item, i: number) => ({
  name, category, pack: pack ?? 'Set pack size', price_kobo: PLACEHOLDER_KOBO, bulk_price_kobo: PLACEHOLDER_KOBO, bulk_min_qty: 5, art_kind, color, active: true, sort: i + 1,
})

/**
 * Once per database: adds missing categories and range products, and gives the supplied photos to products with no
 * photo or one of our earlier bundled photos. Photos the owner uploaded are never replaced, and a photo removed after
 * this ran is never put back.
 */
async function addRange(tx: Tx) {
  if (await doneOnce(tx, 'range_v2')) return
  await tx`insert into categories ${tx(CATEGORIES)} on conflict (name) do nothing`
  for (const [i, item] of RANGE.entries()) {
    const [, name, , , pack, photo] = item
    if (!(await tx`select 1 from products where lower(name) = lower(${name})`).length) await tx`insert into products ${tx(draft(item, i))}`
    else if (pack) await tx`update products set pack = ${pack} where lower(name) = lower(${name}) and pack = 'Set pack size'`
    if (photo) await tx`update products set image_url = ${`/products/${photo}.jpg`}
      where lower(name) = lower(${name}) and (image_url is null or image_url like '/products/%')`
  }
  await markDone(tx, 'range_v2')
}

async function seedCatalogue(tx: Tx) {
  await tx`insert into categories ${tx(CATEGORIES)} on conflict (name) do update set note = excluded.note, color = excluded.color, art_kind = excluded.art_kind, sort = excluded.sort`
  await tx`insert into products ${tx(RANGE.map(draft))}`
}

/** Swaps the old demo catalogue for the real range, but only if it's exactly the untouched demo and no order exists. */
async function replaceDemoCatalogue(tx: Tx) {
  const products = await tx<{ name: string; price_kobo: number; bulk_price_kobo: number; image_url: string | null; description: string | null }[]>`
    select name, price_kobo, bulk_price_kobo, image_url, description from products`
  const untouchedDemo = products.length === OLD_DEMO.length
    && products.every(p => OLD_DEMO_PRICES[p.name]?.join() === [p.price_kobo, p.bulk_price_kobo].join() && !p.image_url && !p.description)
  if (!untouchedDemo) return
  const [{ orders }] = await tx`select count(*)::int as orders from orders`
  if (orders > 0) return
  await tx`delete from products`
  await tx`delete from categories where name in ('Dairy', 'Grains & Noodles', 'Snacks')`
  await seedCatalogue(tx)
  console.log('Replaced the demo products with the Atmonsur range')
}

// The owner's price list of Dec 2026 (naira per carton or pack). Each row: the product's name, its price, and optionally
// old names it may have under (renamed to the new name), a pack size, and how to create it if the store doesn't have it
// ([category, illustration, colour, a product whose category it joins, photo]). One price, no bulk discount yet.
type PriceRow = { name: string; naira: number; from?: string[]; pack?: string; add?: [string, string, string, string, string?] }
const PRICES_V1: PriceRow[] = [
  { name: 'Creviva Milk', naira: 22000, from: ['Creviva Products'], pack: 'Carton', add: [D, 'carton', '#6b3e26', 'Creviva NDC'] },
  { name: 'Creviva NDC', naira: 15500, add: [D, 'carton', '#6b3e26', 'Creviva Milk'] },
  { name: 'Creviva Choco', naira: 19000, add: [D, 'carton', '#4a2a1a', 'Creviva Milk'] },
  { name: 'Original Garri Ijebu', naira: 22500 },
  { name: 'Kivo Garri Mix 3 in 1 100g', naira: 11400, from: ['Kivo Garri Mix 3 in 1'] },
  { name: 'Kivo Garri Mix 3 in 1 50g', naira: 9400, pack: 'Carton · 50g sachets', add: [D, 'carton', '#8a5a2b', 'Kivo Garri Mix 3 in 1 100g'] },
  { name: 'Kivo Good Time Creamer', naira: 15200 },
  { name: 'Chikki Chicken Noodles 100g', naira: 10900 },
  { name: 'Chikki Chicken Noodles 70g', naira: 7900 },
  { name: 'Indomie Indomitables + 2 Bonus Pieces', naira: 9400, from: ['Indomie Chicken Noodles (Indomitables) 70g'] },
  { name: 'Indomie Indomitables + 4 Bonus Pieces', naira: 9600, pack: 'Carton · 70g packs', add: [N, 'pack', '#f6c90e', 'Indomie Indomitables + 2 Bonus Pieces', 'indomie-chicken'] },
  { name: 'Indomie Onion Chicken Noodles 70g', naira: 10500 },
  { name: 'Indomie Oriental Noodles', naira: 9600, pack: 'Carton', add: [N, 'pack', '#e8590c', 'Indomie Onion Chicken Noodles 70g'] },
  { name: 'Indomie Super Pack', naira: 14600, pack: 'Carton', add: [N, 'pack', '#f6c90e', 'Indomie Onion Chicken Noodles 70g'] },
  { name: 'Indomie Chicken Peppersoup Noodles 70g', naira: 9600 },
  { name: 'Checkers Crunchy Peanuts', naira: 7200 },
  { name: 'Sonia Tomato Mix 1.1kg', naira: 30000 },
  { name: 'American Cola 60cl', naira: 3700 },
  { name: 'Pepsi 60cl', naira: 4400 },
  { name: '7up 60cl', naira: 4400 },
  { name: 'Teem 60cl', naira: 4400, pack: 'Pack · 60cl bottles', add: [B, 'bottle', '#2f9e44', 'Pepsi 60cl'] },
  { name: 'Fearless Energy Drink 500ml', naira: 4500 },
  { name: 'Fearless Energy Drink 350ml', naira: 3100 },
  { name: 'Supa Komando Energy Drink 50cl', naira: 4500 },
  { name: 'Supa Komando Energy Drink 30cl', naira: 3100 },
  { name: 'Maltina Pet', naira: 5400, pack: 'Pack · PET bottles', add: [B, 'bottle', '#7a4a12', 'Pepsi 60cl'] },
  { name: 'Nutri Milk', naira: 5400, pack: 'Pack', add: [B, 'bottle', '#c2185b', 'Pepsi 60cl'] },
  { name: 'Reaktor Dark Power Energy Drink 50cl', naira: 4000 },
  { name: 'Bigi Water', naira: 1600, from: ['Bigi Products'], pack: 'Pack', add: [B, 'bottle', '#3796df', 'Pepsi 60cl'] },
  { name: 'Imperial Water', naira: 1400, pack: 'Pack', add: [B, 'bottle', '#3796df', 'Pepsi 60cl'] },
  { name: 'Auntie B Spaghetti (Slim & Fat)', naira: 14500, from: ['Auntie B Spaghetti 500g'] },
  { name: 'Golden Penny Spaghetti', naira: 18500, pack: 'Carton', add: [F, 'pack', '#c9a227', 'Auntie B Spaghetti (Slim & Fat)'] },
  { name: 'Hypo Multipurpose Bleach 75ml (sachets)', naira: 8000, from: ['Hypo Multipurpose Bleach (sachets)'] },
  { name: 'Hypo Toilet Cleaner 60ml', naira: 9200, pack: 'Carton · 60ml', add: [C, 'cleaner', '#2b8a3e', 'Hypo Toilet Cleaner 450ml'] },
  { name: 'Hypo Toilet Cleaner 450ml', naira: 24000, pack: 'Shrinkwrap · 12 × 450ml' },
  { name: 'Hypo Toilet Cleaner 725ml', naira: 36000, pack: 'Shrinkwrap · 12 × 725ml' },
  { name: 'Hypo Toilet Cleaner 1.5L', naira: 26000, add: [C, 'cleaner', '#2b8a3e', 'Hypo Toilet Cleaner 450ml'] },
  { name: 'Leya Non Dairy Milk', naira: 45000 },
]
const RICE_NAIRA = 60000 // "all bags of rice"

/** Creates a product from the price list, in the category of a related product (so it follows a renamed category). */
async function insertPriced(tx: Tx, r: PriceRow) {
  const [fallback, art_kind, color, like, photo] = r.add!
  const kobo = r.naira * 100
  const category = (await tx`select category from products where lower(name) = lower(${like})`)[0]?.category ?? fallback
  await tx`insert into categories (name) values (${category}) on conflict do nothing`
  await tx`insert into products ${tx({ name: r.name, category, pack: r.pack ?? 'Carton', price_kobo: kobo, bulk_price_kobo: kobo,
    bulk_min_qty: 5, art_kind, color, active: true, sort: 100, image_url: photo ? `/products/${photo}.jpg` : null })}`
}

/**
 * Once per database: adds price-list products that are still missing because the product they were meant to be renamed
 * from had already been deleted (Creviva Milk, Bigi Water on the live store). Only adds; never changes existing products.
 */
async function addMissingPriced(tx: Tx) {
  if (await doneOnce(tx, 'prices_v1_missing')) return
  for (const r of PRICES_V1) {
    if (!r.add) continue
    const names = [r.name, ...(r.from ?? [])]
    const [{ n }] = await tx`select count(*)::int as n from products where lower(name) in ${tx(names.map(x => x.toLowerCase()))}`
    if (n === 0) await insertPriced(tx, r)
  }
  await markDone(tx, 'prices_v1_missing')
}

/**
 * Once per database: applies the owner's price list. Renames products to the list's names, sets each price (bulk price
 * the same, so no discount until the owner sets one), adds products the store didn't have, and prices every rice bag.
 * Runs once, so a price the owner changes in admin afterwards is never overwritten.
 */
async function applyPrices(tx: Tx) {
  if (await doneOnce(tx, 'prices_v1')) return
  const find = async (name: string) => (await tx<{ id: number; category: string }[]>`select id, category from products where lower(name) = lower(${name})`)[0]
  for (const r of PRICES_V1) {
    const kobo = r.naira * 100
    let p = await find(r.name)
    for (const old of r.from ?? []) {
      if (p) break
      const o = await find(old)
      if (o) { await tx`update products set name = ${r.name} where id = ${o.id}`; p = o }
    }
    if (p) {
      await tx`update products set price_kobo = ${kobo}, bulk_price_kobo = ${kobo}, pack = coalesce(${r.pack ?? null}, pack) where id = ${p.id}`
    } else if (r.add) await insertPriced(tx, r)
  }
  await tx`update products set price_kobo = ${RICE_NAIRA * 100}, bulk_price_kobo = ${RICE_NAIRA * 100} where name ilike '%rice%' and art_kind = 'bag'`
  await markDone(tx, 'prices_v1')
}

/** Once per database: lists the products that were hidden drafts (never priced) in the shop as "price coming soon". */
async function showUnpriced(tx: Tx) {
  if (await doneOnce(tx, 'show_unpriced_v1')) return
  await tx`update products set active = true where not active and price_kobo <= ${PLACEHOLDER_KOBO}`
  await markDone(tx, 'show_unpriced_v1')
}

/**
 * Creates tables if missing, adds starter data to an empty database, and brings the product range up to date.
 * On Vercel several function instances can start at the same moment: a transaction-level advisory lock makes them
 * take turns (concurrent "alter table"s deadlock otherwise), and the whole setup commits or rolls back as one.
 * A transaction lock, not a session lock, so it also works through Neon's pooled (PgBouncer) connection string.
 */
export async function migrate() {
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(7316022)` // any fixed number, shared by every instance of this app
    await tx.unsafe(schema)
    const [{ count }] = await tx`select count(*)::int as count from categories`
    if (count > 0) await replaceDemoCatalogue(tx)
    else {
      await seedCatalogue(tx)
      await tx`insert into delivery_zones ${tx([
        { id: 'pickup', name: 'Pick up from our Epe store (free)', fee_kobo: 0, needs_address: false, sort: 1 },
        { id: 'epe', name: 'Delivery within Epe', fee_kobo: 150000, needs_address: true, sort: 2 },
        { id: 'lagos', name: 'Delivery elsewhere in Lagos', fee_kobo: 400000, needs_address: true, sort: 3 },
        { id: 'outside-lagos', name: 'Delivery outside Lagos', fee_kobo: 800000, needs_address: true, sort: 4 },
      ])}`
      console.log('Database was empty: added categories, the product range (listed as price coming soon until priced) and delivery options')
    }
    await applyRenames(tx)
    await addRange(tx)
    await showUnpriced(tx)
    await applyPrices(tx)
    await addMissingPriced(tx)
  })
}

export type OrderRow = {
  id: number; reference: string; status: 'pending' | 'paid' | 'failed'; fulfilment: string; customer_id: number | null
  customer_name: string; email: string; phone: string; delivery_zone: string; delivery_zone_name: string
  address: string | null; city: string | null; notes: string | null
  subtotal_kobo: number; delivery_fee_kobo: number; total_kobo: number
  payment_reference: string | null; payment_method: 'palmpay' | 'transfer'; created_at: Date; paid_at: Date | null
  dispatched_at: Date | null; delivered_at: Date | null
}
export type OrderItemRow = { id: number; order_id: number; product_id: number | null; name: string; pack: string; qty: number; unit_price_kobo: number; line_total_kobo: number }
export type PricedRow = { id: number; name: string; pack: string; price_kobo: number }

/** The account customers pay into. Set by the owner in admin (Bank account); the BANK_* variables are the fallback. */
export type BankAccount = { name: string; account_number: string; account_name: string }
export async function getBank(): Promise<BankAccount | null> {
  const [row] = await sql<{ value: string }[]>`select value from app_settings where key = 'bank'`
  if (row) return JSON.parse(row.value)
  return process.env.BANK_ACCOUNT_NUMBER
    ? { name: process.env.BANK_NAME ?? '', account_number: process.env.BANK_ACCOUNT_NUMBER, account_name: process.env.BANK_ACCOUNT_NAME ?? '' } : null
}
