# Jabiyen Website

Jabiyen is a frontend-only e-commerce website built with Next.js and React. Its approved frontend stack is **TypeScript, React, Next.js, Tailwind CSS, semantic HTML5, CSS3, and Motion for React (`motion`) only**.

## Stack rules

- Browser-facing app source must use `.ts` or `.tsx`; do not add plain JavaScript `.js` or `.jsx` frontend files.
- Do not add alternate frontend frameworks, styling libraries/systems, or animation libraries.
- HTML5 and CSS3 are web standards, not npm packages. Use semantic HTML and native CSS, plus the approved Tailwind CSS.
- Motion for React is provided by the `motion` package; it may be used when needed, but adding animations is not required.
- JABIYEN is a standalone Next.js storefront. Its `/api/*` routes are implemented inside this repository and use the JABIYEN Supabase database only. Registration and sign-in are intentionally disabled for this rollout; checkout uses a guest COD flow.

## Development

Install packages with `npm install`. Run `npm run dev` to start the development server. Configure `JABIYEN_SUPABASE_URL` and the server-only `JABIYEN_SUPABASE_SERVICE_ROLE_KEY` before running the local API or checkout.

- `npm run lint` — run ESLint
- `npm run typecheck` — run TypeScript without emitting output
- `npm run build` — create a production build

`next.config.mjs` is tool configuration and is intentionally not part of the UI TypeScript migration.
