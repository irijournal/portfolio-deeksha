import { defineConfig } from 'astro/config';

// GitHub Pages passes SITE_URL and BASE_PATH (see .github/workflows/deploy.yml).
export default defineConfig({
  site: process.env.SITE_URL || 'https://irijournal.github.io',
  base: process.env.BASE_PATH || '/',
});
