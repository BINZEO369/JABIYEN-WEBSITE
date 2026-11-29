# JABIYEN API Documentation

Base URL: `/api`

## Health

### `GET /api/health`

Checks the Supabase database connection and returns basic row counts.

```json
{
  "success": true,
  "status": "healthy",
  "database": "connected",
  "latency_ms": 42,
  "counts": {
    "products": 0,
    "orders": 1,
    "categories": 0
  }
}
```

## Endpoint index

### `GET /api/endpoints`

Returns all available API endpoints.

## Catalog

### `GET /api/products`

Returns all active products.

### `GET /api/product/[slug]`

Returns one product by slug.

### `GET /api/categories`

Returns active categories.

### `GET /api/categories/[slug]/products`

Returns products belonging to a category.

### `GET /api/subcategories/[slug]`

Returns one subcategory.

### `GET /api/subcategories/[slug]/products`

Returns products belonging to a subcategory.

### `GET /api/product-colors?slug=[slug]`

Returns colors for a product.

### `GET /api/product-variants?slug=[slug]`

Returns variants for a product.

### `GET /api/product-videos?slug=[slug]`

Returns videos for a product.

### `GET /api/product-banners?slug=[slug]`

Returns banners for a product.

## Homepage

### `GET /api/hero`

Returns homepage hero slides.

### `GET /api/hero-videos`

Returns homepage hero videos.

### `GET /api/hero-secondary`

Returns secondary homepage hero items.

### `GET /api/home-showcase/complete`

Returns the homepage showcase header and Men/Women categories.

### `GET /api/menu`

Returns the nested navigation menu.

### `GET /api/announcement`

Returns the currently active announcement.

## Footer

### `GET /api/footer/complete`

Returns all footer content, links, social links, payment methods, shipping partners, certifications, app links, countries, trust badges, and settings.

### `GET /api/footer/currencies`

Returns active currency rates.

## Content

### `GET /api/about-us/all`

Returns About Us entries.

### `GET /api/stories`

Returns active brand stories.

### `GET /api/faqs`

Returns active FAQs.

### `GET /api/blog/all`

Returns active blog posts.

### `GET /api/shipping-policy/all`

Returns shipping policy entries.

### `GET /api/return-policy/all`

Returns return policy entries.

### `GET /api/privacy-policy/all`

Returns privacy policy entries.

### `GET /api/terms/all`

Returns terms and conditions entries.

### `GET /api/refund-policy/all`

Returns refund policy entries.

### `GET /api/cookie-policy/all`

Returns cookie policy entries.

### `GET /api/store-locator/all`

Returns store locator entries.

## Shipping

### `GET /api/shipping/quote`

Query parameters:

- `country_code`
- `state`
- `city`
- `postal_code`
- `delivery_type`
- `subtotal`

## Orders

### `POST /api/orders`

Creates a cash-on-delivery order.

Request body:

```json
{
  "customer": {
    "name": "Customer Name",
    "phone": "01700000000",
    "email": "customer@example.com",
    "address": "Full address"
  },
  "items": [
    {
      "product_id": 1,
      "variant_id": 1,
      "quantity": 1
    }
  ],
  "delivery_type": "Standard",
  "quoted_delivery_fee": 0,
  "idempotency_key": "optional-uuid"
}
```

### `GET /api/orders/[orderNumber]`

Requires header:

```text
x-order-access-token: <token returned when the order was created>
```

Returns the order, items, payment, and status history.
