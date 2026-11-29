# JABIYEN API Documentation

Base URL: `https://api.jabiyen.com`

## Health

### `GET /api/health`

Returns database connectivity, latency, and basic row counts.

## Endpoint index

### `GET /api/endpoints`

Returns all available API endpoints.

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

## Homepage

- `GET /api/hero`
- `GET /api/hero-videos`
- `GET /api/hero-secondary`
- `GET /api/home-showcase/complete`
- `GET /api/menu`
- `GET /api/announcement`

## Footer

- `GET /api/footer/complete`
- `GET /api/footer/currencies`

## Content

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

## Shipping

### `GET /api/shipping/quote`

Query parameters: `country_code`, `state`, `city`, `postal_code`, `delivery_type`, `subtotal`.

## Orders

### `POST /api/orders`

Creates a cash-on-delivery order.

### `GET /api/orders/[orderNumber]`

Requires header: `x-order-access-token`.
