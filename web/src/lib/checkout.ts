/**
 * What the basket sends to checkout: the items and nothing about the buyer.
 * Stripe's page asks for the email, name and shipping address (limited to the
 * countries set in the admin's Shop → Shipping), and the payment webhook
 * copies them onto the order.
 */
export interface CheckoutPayload {
  currency: string
  items: {
    shop_item_id: number
    shop_item_variant_id: number | null
    quantity: number
  }[]
}
