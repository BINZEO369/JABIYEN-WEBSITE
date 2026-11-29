# JABIYEN server endpoints

The public endpoint implementation files from `api.binzeo` now live inside this repository:

- `public-catalog.ts`
- `content.ts`
- `footer-home.ts`
- `public-context.ts`
- `checkout.ts`

The active backend implementation is `api-handler.ts`. `pages/api/[...path].ts` is only a thin Next.js adapter. The server contains no central URL rewrite and uses only the JABIYEN database environment variables. The copied endpoint modules are kept in the website server tree so the central JABIYEN files can be removed after deployment smoke testing.
