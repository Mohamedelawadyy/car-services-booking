import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    include: ['test/**/*.test.ts'],
    globalSetup: 'test/support/database.ts',
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
