import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';

const appShellRevision = createHash('sha256')
  .update(readFileSync('src/app/layout.tsx'))
  .update(readFileSync('src/app/page.tsx'))
  .update(readFileSync('src/components/MapScreen.tsx'))
  .update(readFileSync('src/components/MapScreen.module.css'))
  .digest('hex');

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
