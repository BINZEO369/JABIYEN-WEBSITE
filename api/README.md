# JABIYEN API

Standalone backend for `api.jabiyen.com`.

## Run locally

```bash
cd api
npm install
npm run dev
```

## Environment variables

- `JABIYEN_SUPABASE_URL`
- `JABIYEN_SUPABASE_SERVICE_ROLE_KEY` (recommended for server-side order operations)
- `JABIYEN_SUPABASE_ANON_KEY` (fallback)
- `JABIYEN_ALLOWED_ORIGINS` (comma-separated CORS origins)
- `PORT`

## Sections

- `health.ts` — health check and endpoint index
- `public-catalog.ts` — products, categories, subcategories, menu, hero
- `content.ts` — content, product details, reviews, announcements
- `footer-home.ts` — footer and homepage showcase
- `shipping.ts` — shipping quote
- `orders.ts` — COD order creation and tracking

## Base URL

`https://api.jabiyen.com`
