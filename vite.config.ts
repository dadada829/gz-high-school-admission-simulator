import { defineConfig } from "vitest/config";
export default defineConfig({
  root: "client",
  cacheDir: process.env.DEMO_CACHE,
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:3000" },
  },
  build: { outDir: process.env.DEMO_DIST || "../dist", emptyOutDir: false },
  test: { root: process.cwd(), include: ["tests/**/*.test.ts"] },
});
