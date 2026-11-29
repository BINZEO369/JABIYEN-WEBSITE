/** @type {import('next').NextConfig} */
const adminApiOrigin = (process.env.JABIYEN_ADMIN_API_ORIGIN || 'https://api-binzeo.vercel.app').replace(/\/$/, '');
const jabiyenApiOrigin = process.env.JABIYEN_API_ORIGIN?.replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  async rewrites() {
    return [
      ...(jabiyenApiOrigin ? [{ source: '/api/:path*', destination: `${jabiyenApiOrigin}/api/:path*` }] : []),
      // Admin-only central routes. Public JABIYEN storefront routes remain local.
      { source: '/api/auth/:path*', destination: `${adminApiOrigin}/v1/auth/:path*` },
      { source: '/api/admin/:path*', destination: `${adminApiOrigin}/api/v1/projects/jabiyen/admin/admin/:path*` },
    ];
  },
};
export default nextConfig;
