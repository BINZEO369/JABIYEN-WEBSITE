import { readdirSync } from 'node:fs';

/** @type {import('next').NextConfig} */
const configuredApiOrigin = process.env.JABIYEN_API_ORIGIN || (process.env.NODE_ENV === 'production' ? 'https://api-jabiyen.vercel.app' : '');
const jabiyenApiOrigin = configuredApiOrigin.replace(/\/$/, '');
const adminPageRewrites = readdirSync(new URL('./public/admin/', import.meta.url))
  .filter((file) => file.endsWith('.html'))
  .map((file) => {
    const page = file.slice(0, -'.html'.length);
    return { source: `/${page}`, destination: `/admin/${file}` };
  });

const nextConfig = {
  reactStrictMode: true,
  images: { remotePatterns: [{ protocol: 'https', hostname: '**' }] },
  async rewrites() {
    return [
      ...(jabiyenApiOrigin ? [{ source: '/api/:path*', destination: `${jabiyenApiOrigin}/api/:path*` }] : []),
      { source: '/sections', destination: '/admin/advanced.html' },
      ...adminPageRewrites,
    ];
  },
};
export default nextConfig;
