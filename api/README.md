# JABIYEN API

This API serves the JABIYEN website from the Supabase database.

## Health check

`GET /api/health`

Returns database connectivity, latency, and row counts for products, orders, and categories.

## Endpoint index

`GET /api/endpoints`

Returns every available API endpoint.

## Catalog

- `GET /api/products`
- `GET /api/product/[slug]`
- `GET /api/categories`
- `GET /api/categories/[slug]/products`
- `GET /api/subcategories/[slug]`
- `GET /api/subcategories/[slug]/products`
- `GET /api/product-colors?slug=[slug]`
- `GET /api/product-variants?slug=[slug]`
- `GET /api/product-videos?slug=[slug]`
- `GET /api/product-banners?slug=[slug]`

## Homepage and navigation

- `GET /api/hero`
- `GET /api/hero-videos`
- `GET /api/hero-secondary`
- `GET /api/home-showcase/complete`
- `GET /api/menu`
- `GET /api/announcement`

## Footer and content

- `GET /api/footer/complete`
- `GET /api/footer/currencies`
- `GET /api/about-us/all`
- `GET /api/stories`
- `GET /api/faqs`
- `GET /api/blog/all`
- `GET /api/shipping-policy/all`
- `GET /api/return-policy/all`
- `GET /api/privacy-policy/all`
- `GET /api/terms/all`
- `GET /api/refund-policy/all`
- `GET /api/cookie-policy/all`
- `GET /api/store-locator/all`

## Checkout and orders

- `GET /api/shipping/quote`
- `POST /api/orders`
- `GET /api/orders/[orderNumber]`

Order tracking requires the `x-order-access-token` header returned when the order was created.

## Response format

Successful responses use:

```json
{
  "success": true,
  "data": {}
}
```

Errors use:

```json
{
  "success": false,
  "error": "Human readable message"
}
```
