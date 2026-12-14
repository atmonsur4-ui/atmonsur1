import { sql, type OrderItemRow, type OrderRow } from './db.ts'
import { emailHtml, notifyOwner, naira, sendEmail } from './notify.ts'
import { site } from './seo.ts'
import { ORDER_STATUS } from './palmpay.ts'

export async function getOrder(reference: string) {
  const [order] = await sql<OrderRow[]>`select * from orders where reference = ${reference}`
  if (!order) return null
  const items = await sql<OrderItemRow[]>`select * from order_items where order_id = ${order.id} order by id`
  return { ...order, items }
}

/** A PalmPay order as returned by the query API or sent in a payment notification (field names as PalmPay spells them). */
export type PalmPayOrder = { orderId: string; orderNo?: string; orderStatus: number; amount: number; currency: string }

/**
 * Marks an order paid if PalmPay reports it paid (orderStatus 2) for exactly the right amount. Called by both the
 * notification and the order page; the `status = 'pending'` guard makes it happen once, so the owner is emailed once.
 */
export async function settleOrder(tx: PalmPayOrder) {
  const order = await getOrder(tx.orderId)
  if (!order || order.status !== 'pending' || Number(tx.orderStatus) !== ORDER_STATUS.success) return order
  if (Number(tx.amount) !== order.total_kobo || tx.currency !== 'NGN') {
    console.error(`Amount mismatch on ${tx.orderId}: paid ${tx.amount} ${tx.currency}, expected ${order.total_kobo} NGN`)
    await notifyOwner(`CHECK PAYMENT: amount mismatch on order ${tx.orderId}`, `PalmPay reports ${Number(tx.amount) / 100} ${tx.currency}; order total is ${naira(order.total_kobo)}. The order was left unpaid.`)
    return order
  }
  const updated = await sql`update orders set status = 'paid', paid_at = now(), payment_reference = ${tx.orderNo ?? null}
    where id = ${order.id} and status = 'pending' returning id`
  if (updated.length) await notifyNewOrder(order)
  return { ...order, status: updated.length ? ('paid' as const) : order.status }
}

/** Emails the customer once the admin has checked their bank transfer and approved the payment. */
export async function notifyCustomerPaid(order: NonNullable<Awaited<ReturnType<typeof getOrder>>>) {
  const pickup = !order.address
  const first = order.customer_name.split(' ')[0]
  const line = `We’ve verified your bank transfer of ${naira(order.total_kobo)}. Your order is confirmed and we’ll contact you to arrange ${pickup ? 'your pickup' : 'delivery'}.`
  const track = `${site()}/order?reference=${order.reference}`
  await sendEmail(order.email, `Payment verified: your Atmonsur order ${order.reference} is confirmed`,
    [`Hello ${first},`, '', line, '', `Track your order: ${track}`, '', 'Atmonsur Multiglobal Resources Ltd'].join('\n'),
    emailHtml({ heading: 'Payment verified, order confirmed', paragraphs: [`Hello ${first},`, line], button: { label: 'Track your order', url: track }, note: `Order reference: ${order.reference}` }))
}

/** Emails the customer when the admin declines their transfer (money not found, wrong amount, or a receipt that doesn't match). */
export async function notifyCustomerDeclined(order: NonNullable<Awaited<ReturnType<typeof getOrder>>>, reason: string) {
  const first = order.customer_name.split(' ')[0]
  const line = `We couldn’t verify your bank transfer of ${naira(order.total_kobo)} for this order, so it has been cancelled.${reason ? ` Reason: ${reason}` : ''}`
  const help = 'If you have paid, please message us on WhatsApp (0815 873 6211) with your receipt and order reference and we’ll check again.'
  const track = `${site()}/order?reference=${order.reference}`
  await sendEmail(order.email, `Payment not verified: Atmonsur order ${order.reference}`,
    [`Hello ${first},`, '', line, '', help, '', `Your order: ${track}`, '', 'Atmonsur Multiglobal Resources Ltd'].join('\n'),
    emailHtml({ heading: 'We couldn’t verify your payment', paragraphs: [`Hello ${first},`, line, help], button: { label: 'View your order', url: track }, note: `Order reference: ${order.reference}` }))
}

/** Emails the customer when their order leaves the store (or is ready to collect) and when it has arrived. */
export async function notifyCustomerFulfilment(order: NonNullable<Awaited<ReturnType<typeof getOrder>>>, fulfilment: 'dispatched' | 'delivered') {
  const pickup = !order.address
  const first = order.customer_name.split(' ')[0]
  const subject = fulfilment === 'dispatched'
    ? (pickup ? `Your Atmonsur order ${order.reference} is ready for pickup` : `Your Atmonsur order ${order.reference} is on the way`)
    : (pickup ? `Thank you for collecting your Atmonsur order ${order.reference}` : `Your Atmonsur order ${order.reference} has been delivered`)
  const line = fulfilment === 'dispatched'
    ? (pickup ? 'Your order is packed and ready. Collect it from our store on Iraye Road, opposite Epe Grammar School. Please bring your order reference.'
      : `Your order has left our store and is on its way to ${order.address}, ${order.city}. Please keep your phone on so our driver can reach you.`)
    : 'Thank you for shopping with Atmonsur. We hope to serve you again soon.'
  const track = `${site()}/order?reference=${order.reference}`
  await sendEmail(order.email, subject, [`Hello ${first},`, '', line, '', `Track your order: ${track}`, '', 'Atmonsur Multiglobal Resources Ltd'].join('\n'),
    emailHtml({ heading: fulfilment === 'delivered' ? (pickup ? 'Thanks for collecting your order' : 'Your order has been delivered') : (pickup ? 'Your order is ready for pickup' : 'Your order is on the way'),
      paragraphs: [`Hello ${first},`, line], button: { label: 'Track your order', url: track }, note: `Order reference: ${order.reference}` }))
}

/** Emails the owner a new order: paid online, or placed and awaiting the customer's bank transfer. */
export async function notifyNewOrder(order: NonNullable<Awaited<ReturnType<typeof getOrder>>>) {
  const byTransfer = order.payment_method === 'transfer'
  await notifyOwner(byTransfer ? `New order ${order.reference} (awaiting transfer): ${naira(order.total_kobo)}` : `New paid order ${order.reference}: ${naira(order.total_kobo)}`, [
    `Customer: ${order.customer_name}`, `Phone: ${order.phone}`, `Email: ${order.email}`, `Delivery: ${order.delivery_zone_name}`,
    ...(order.address ? [`Address: ${order.address}, ${order.city ?? ''}`] : []), ...(order.notes ? [`Notes: ${order.notes}`] : []),
    '', ...order.items.map(i => `${i.qty} × ${i.name} (${i.pack}) = ${naira(i.line_total_kobo)}`),
    '', `Subtotal: ${naira(order.subtotal_kobo)}`, `Delivery: ${order.delivery_fee_kobo ? naira(order.delivery_fee_kobo) : order.address ? 'fee to agree with the customer on WhatsApp (not included in the total)' : 'free pickup'}`,
    byTransfer ? `Total: ${naira(order.total_kobo)} (NOT PAID YET: wait for the bank transfer with reference ${order.reference}, then mark the order paid in admin before delivering)` : `Total paid: ${naira(order.total_kobo)}`,
    '', `View in admin: ${process.env.SITE_URL ?? ''}/admin/orders/${order.reference}`,
  ].join('\n'))
}
