import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

const base = process.env.BASE_PATH || '/';
if (!base.startsWith('/') || base.includes('..') || (base.endsWith('/') && base !== '/')) {
  throw new Error('BASE_PATH must be a root-relative path without dot segments or a trailing slash.');
}

export default defineConfig({
  integrations: [react()],
  base,
  output: 'static',
});
