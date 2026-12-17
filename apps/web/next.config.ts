import { randomUUID } from 'node:crypto';
import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

const appShellRevision = randomUUID();

const withSerwist = withSerwistInit({
  swSrc: 'src/app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV !== 'production',
  register: true,
  reloadOnOnline: false,
  globPublicPatterns: ['**/*', '!tiles/**'],
  maximumFileSizeToCacheInBytes: 80 * 1024 * 1024,
  additionalPrecacheEntries: [{ url: '/', revision: appShellRevision }],
});

const nextConfig: NextConfig = {};

export default withSerwist(nextConfig);
