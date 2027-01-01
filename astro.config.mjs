import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// The deploy workflow sets both from GitHub Pages, so they follow the custom domain on the next deploy.
const { SITE_ORIGIN, SITE_BASE } = process.env;
const base = (SITE_BASE || '').replace(/\/$/, '');

export default defineConfig({
  site: SITE_ORIGIN || 'https://projectvyra.com',
  base: SITE_BASE || '/',
  integrations: [
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname.slice(base.length).replace(/\/$/, '');
        // /design is public but unlisted.
        return !['/design', '/404'].includes(path);
      },
    }),
  ],
  // The project page is now part of the home page. Links already shared keep working.
  redirects: { '/project': `${base}/#who` },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
