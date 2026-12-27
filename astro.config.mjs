import { defineConfig } from 'astro/config';

// The deploy workflow sets both from GitHub Pages, so they follow the custom domain on the next deploy.
const { SITE_ORIGIN, SITE_BASE } = process.env;

export default defineConfig({
  site: SITE_ORIGIN || undefined,
  base: SITE_BASE || '/',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
