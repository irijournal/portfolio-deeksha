import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// CDN_LIBS=1 loads GSAP and Lenis from jsDelivr instead of bundling them (used for the standalone preview copy).
const J = 'https://cdn.jsdelivr.net/npm/';
const cdn = process.env.CDN_LIBS
  ? { external: ['gsap', 'gsap/ScrollTrigger', 'gsap/SplitText', 'lenis'], output: { paths: { gsap: `${J}gsap@3.15.1/index.js`, 'gsap/ScrollTrigger': `${J}gsap@3.15.1/ScrollTrigger.js`, 'gsap/SplitText': `${J}gsap@3.15.1/SplitText.js`, lenis: `${J}lenis@1.3.31/dist/lenis.mjs` } } }
  : {};

// GitHub Pages passes SITE_URL and BASE_PATH (see .github/workflows/deploy.yml).
export default defineConfig({
  site: process.env.SITE_URL || 'https://irijournal.github.io',
  base: process.env.BASE_PATH || '/',
  outDir: process.env.OUT_DIR || './dist',
  build: { assets: process.env.ASSETS_DIR || '_astro' },
  trailingSlash: 'always',
  integrations: [react()],
  vite: { build: { rollupOptions: cdn, chunkSizeWarningLimit: 900 } },
});
