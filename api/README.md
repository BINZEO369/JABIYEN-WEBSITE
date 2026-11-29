# JABIYEN API

Standalone backend for `api.jabiyen.com`.

## Run locally

```bash
cd api
cp .env.example .env
npm install
npm run dev
```

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `JABIYEN_SUPABASE_URL` | Yes | Supabase project URL |
| `JABIYEN_SUPABASE_SERVICE_ROLE_KEY` | Recommended | Service role key for server-side order operations; never expose in browser |
| `JABIYEN_SUPABASE_ANON_KEY` | Fallback | Anon/publishable key used if service role key is not set |
| `JABIYEN_ALLOWED_ORIGINS` | No | Comma-separated CORS origins; defaults to jabiyen.com and localhost |
| `PORT` | No | Local development port; Vercel manages this automatically |

## Sections

- `health.ts` — health check and endpoint index
- `public-catalog.ts` — products, categories, subcategories, menu, hero
- `content.ts` — content, product details, reviews, announcements
- `footer-home.ts` — footer and homepage showcase
- `shipping.ts` — shipping quote
- `orders.ts` — COD order creation and tracking

## Base URL

`https://api.jabiyen.com`
