import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const publicOrigin = process.env.TUTTI_VITE_PUBLIC_ORIGIN;
const apiTarget = process.env.TUTTI_VITE_API_TARGET ?? 'http://127.0.0.1:8080';

// The Go API only accepts writes whose Origin header exactly matches
// PUBLIC_ORIGIN. In development the browser talks only to Vite
// (http://localhost:5173) and Vite forwards /api to the Go API, so set
// PUBLIC_ORIGIN=http://localhost:5173 in the backend's .env.
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'docker-demo-origin',
      configureServer(server) {
        if (!publicOrigin) return;
        const canonical = new URL(publicOrigin);
        server.middlewares.use((request, response, next) => {
          // A login begun on localhost cannot set the callback cookie for 127.0.0.1.
          if (request.headers.host !== `localhost:${canonical.port}` ||
              request.method !== 'GET' || !request.url?.startsWith('/')) return next();
          response.writeHead(302, { Location: canonical.origin + request.url, 'Cache-Control': 'no-store' });
          response.end();
        });
      },
    },
  ],
  server: {
    host: 'localhost',
    port: Number(process.env.TUTTI_VITE_PORT ?? 5173),
    strictPort: true,
    proxy: {
      // changeOrigin stays false so the browser's Origin header reaches the API unchanged.
      '/api': { target: apiTarget, changeOrigin: false },
      // Realtime gateway (docs/modules/realtime.md). The API checks this Origin too.
      '/ws': { target: apiTarget.replace(/^http/, 'ws'), ws: true, changeOrigin: false },
    },
  },
  test: {
    // Only unit/component tests. Browser journeys in tests/e2e run with Playwright (npm run test:e2e).
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: false,
  },
});
