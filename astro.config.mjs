import { defineConfig } from 'astro/config';

// The deploy workflow sets both from GitHub Pages, so they follow the custom domain on the next deploy.
const { SITE_ORIGIN, SITE_BASE } = process.env;

// The design system lives at /design while developing. It is never part of the published site.
const design = {
  name: 'design',
  hooks: {
    'astro:config:setup': ({ command, injectRoute }) => {
      if (command === 'dev') injectRoute({ pattern: '/design', entrypoint: './src/design/index.astro' });
    },
  },
};

export default defineConfig({
  integrations: [design],
  site: SITE_ORIGIN || undefined,
  base: SITE_BASE || '/',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
