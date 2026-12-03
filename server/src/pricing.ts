// Shared by the website (display) and the checkout function (what the customer is actually charged).
export type Priced = { price_kobo: number; bulk_price_kobo: number; bulk_min_qty: number }

/** Wholesale price applies per product once the quantity reaches that product's minimum. */
export const unitPrice = (p: Priced, qty: number) => (qty >= p.bulk_min_qty ? p.bulk_price_kobo : p.price_kobo)

export const lineTotal = (p: Priced, qty: number) => unitPrice(p, qty) * qty

// New products start at a ₦1 placeholder: they're listed in the shop as "price coming soon" but can't be ordered until priced.
export const PLACEHOLDER_KOBO = 100
export const hasPrice = (p: Pick<Priced, 'price_kobo'>) => p.price_kobo > PLACEHOLDER_KOBO

/** Delivery: the base fee covers up to `included_packs`; each pack above that adds `extra_per_pack_kobo` (0 = flat fee). */
export type DeliveryRate = { fee_kobo: number; included_packs: number; extra_per_pack_kobo: number }
export const deliveryFee = (z: DeliveryRate, packs: number) => z.fee_kobo + Math.max(0, packs - z.included_packs) * z.extra_per_pack_kobo
