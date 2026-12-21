import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    // Read by src/config/env.js when the app is imported. The secret is for tests only, and the
    // URI is a placeholder: tests/setup.js connects to an in-memory MongoDB instead.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-only-jwt-secret-that-is-at-least-forty-characters-long',
      MONGODB_URI: 'mongodb://placeholder.invalid/fairshare-test',
    },
    // Runs once per test file, so every file gets its own in-memory database.
    setupFiles: ['tests/setup.js'],
    // Starting mongod for the first time can take a while.
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      // shared/split.js lives outside the server workspace.
      allowExternal: true,
      exclude: ['tests/**', 'vitest.config.js'],
      reporter: ['text', 'html'],
    },
  },
});
