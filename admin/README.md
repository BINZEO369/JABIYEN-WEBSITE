# JABIYEN Admin frontend

This folder contains the JABIYEN admin frontend. Authentication and admin API calls are local to the standalone JABIYEN API; there is no Central Auth, `api.binzeo`, OAuth callback, or central rewrite dependency.

- `POST /api/admin/login` authenticates against the JABIYEN Supabase project's Auth service and verifies the active row in `admins`.
- `GET /api/admin/session` and `GET /api/admin/me` validate the Bearer token and active admin record on the JABIYEN API.
- `POST /api/auth/logout` clears the browser session; Supabase access tokens expire server-side.
- When deployed to Vercel with this folder as the project root, the included `vercel.json` proxies `/api/*` to the standalone JABIYEN API and maps clean page URLs (for example, `/signin` to `/signin.html`). Other hosts need equivalent rewrites and an API reverse proxy.

The deployable static copy is `public/admin/`; source changes in this folder must be mirrored there before release.
