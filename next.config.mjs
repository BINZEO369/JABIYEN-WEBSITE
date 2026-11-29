/** @type {import('next').NextConfig} */
const jabiyenApiOrigin = process.env.JABIYEN_API_ORIGIN?.replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  async rewrites() {
    return jabiyenApiOrigin
      ? [{ source: '/api/:path*', destination: `${jabiyenApiOrigin}/api/:path*` }]
      : [];
  },
};
export default nextConfig;
