import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': new URL('./src', import.meta.url).pathname,
      // Next checks this import itself when it builds.
      'server-only': 'next/dist/compiled/server-only/empty.js',
    },
  },
});
