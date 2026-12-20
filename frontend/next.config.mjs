/** @type {import('next').NextConfig} */
const backendInternalUrl = (
  process.env.BACKEND_INTERNAL_URL ||
  process.env.API_INTERNAL_URL ||
  'http://127.0.0.1:5000'
).replace(/\/$/, '');

const nextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: {
    optimizePackageImports: ['lucide-react'],
    agentUpgrade: false,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendInternalUrl}/api/:path*`,
      },
      {
        source: '/uploads/:path*',
        destination: `${backendInternalUrl}/uploads/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};

export default nextConfig;