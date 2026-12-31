import path from 'node:path';
import type { NextConfig } from 'next';

const internalApiUrl = (
  process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000'
).replace(/\/+$/, '');

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '../..'),
  transpilePackages: [
    '@scaams/api-client',
    '@scaams/constants',
    '@scaams/shared-types',
    '@scaams/ui-tokens',
    '@scaams/validation',
  ],
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${internalApiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
