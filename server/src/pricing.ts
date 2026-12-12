// Shared by the website (display) and the checkout function (what the customer is actually charged).
// One price per product. Bigger orders (BULK_QTY or more of an item) get their discount by WhatsApp, not online.
export type Priced = { price_kobo: number }

export const unitPrice = (p: Priced) => p.price_kobo

export const lineTotal = (p: Priced, qty: number) => p.price_kobo * qty

/** From this many packs of one product, customers are told to ask on WhatsApp for a discounted price. */
export const BULK_QTY = 5

// New products start at a ₦1 placeholder: they're listed in the shop as "price coming soon" but can't be ordered until priced.
export const PLACEHOLDER_KOBO = 100
export const hasPrice = (p: Pick<Priced, 'price_kobo'>) => p.price_kobo > PLACEHOLDER_KOBO
