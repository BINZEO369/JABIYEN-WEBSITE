/**
 * Standalone JABIYEN checkout endpoint contract.
 *
 * This file intentionally has no Central BINZEO Auth, OAuth, or api.binzeo
 * imports. The Next API adapter in pages/api/[...path].ts executes the same
 * order/shipping RPC contract against the local JABIYEN database.
 */
export const JABIYEN_CHECKOUT_ENDPOINTS = {
  shippingQuote: '/api/shipping/quote',
  verifiedAccountQuote: '/api/checkout/quote',
  context: '/api/checkout/context',
  createOrder: '/api/orders',
  getOrder: '/api/orders/:orderNumber',
} as const;

export const JABIYEN_CHECKOUT_RPC = {
  shippingQuote: 'get_jabiyen_shipping_quote',
  createCodOrder: 'create_jabiyen_cod_order',
  getPublicOrder: 'get_jabiyen_public_order',
} as const;
