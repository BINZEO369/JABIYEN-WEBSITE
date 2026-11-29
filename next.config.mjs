/** @type {import('next').NextConfig} */
const configuredApiOrigin = process.env.JABIYEN_API_ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://api-jabiyen.vercel.app' : '');
const jabiyenApiOrigin = configuredApiOrigin.replace(/\/$/, '');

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
