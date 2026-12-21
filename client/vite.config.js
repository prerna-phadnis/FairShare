import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Same origin in development, so the API's SameSite=Lax session cookie is sent without CORS.
    proxy: { '/api': 'http://localhost:5000' },
    // Lets the client import ../shared/split.js (the split maths shared with the API).
    fs: { allow: ['..'] },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/test/setup.js'],
    restoreMocks: true,
    unstubGlobals: true,
  },
});
