# JABIYEN standalone endpoint handoff

Audited against `api.binzeo` public gateway modules:

- `src/jabiyen/admin/public-catalog.ts`
- `src/jabiyen/admin/content.ts`
- `src/jabiyen/admin/footer-home.ts`
- `src/jabiyen/admin/checkout.ts`

The audit found **67 public JABIYEN route declarations**. Their behavior is implemented in `server/api-handler.ts` and the endpoint modules directly under `server/`; `pages/api/[...path].ts` is only a thin adapter, which is served by the JABIYEN Next.js application and connects only to `JABIYEN_SUPABASE_URL` using server-side credentials.

The copied database migrations are under `supabase/jabiyen/migrations/` and include product/order stock, COD orders, shipping fees, USD currency, and product active-status changes.

## Intentionally excluded

Central BINZEO Auth routes, Central payments, and `api.binzeo` admin-management routes are not JABIYEN storefront dependencies. Registration/sign-in were explicitly removed from this rollout. JABIYEN admin operations remain a separate `JABIYEN-ADMIN` application and should not be exposed through the public storefront API.

Before deleting central JABIYEN files, deploy and smoke-test the local API with the JABIYEN database environment variables, then verify the public route list against this manifest.
