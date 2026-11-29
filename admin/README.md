# JABIYEN Admin frontend

This folder contains the JABIYEN admin frontend copied from `BINZEO369/JABIYEN-ADMIN`.

The admin frontend is intentionally connected to the central admin service:

- `/api/auth/*` proxies to `JABIYEN_ADMIN_API_ORIGIN/v1/auth/*`.
- `/api/admin/*` proxies to `JABIYEN_ADMIN_API_ORIGIN/api/v1/projects/jabiyen/admin/admin/*`.
- Public storefront routes such as `/api/products`, `/api/categories`, checkout, and order lookup remain local in the root `server/` implementation.
- Central admin sign-in/callback assets are included because the admin console depends on central administrator authentication.

The mirrored `public/admin/` directory is a deployment copy so the static admin pages are served by Next/Vercel. Edit source files in root `admin/` and refresh the mirror before release.
