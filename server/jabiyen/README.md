# JABIYEN server endpoints

The public endpoint implementation files from `api.binzeo` now live inside this repository:

- `endpoints/public-catalog.ts`
- `endpoints/content.ts`
- `endpoints/footer-home.ts`
- `endpoints/public-context.ts`
- `endpoints/checkout.ts`

The active Next.js adapter is `pages/api/[...path].ts`; it contains no central URL rewrite and uses only the JABIYEN database environment variables. The copied endpoint modules are kept in the website server tree so the central JABIYEN files can be removed after deployment smoke testing.
