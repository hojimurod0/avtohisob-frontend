import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import type { Connect, Plugin } from "vite";

// Mijozga ochiq qarz sahifasi /q/<token> — alohida q.html (diler ilovasi yuklanmaydi). Prod: nginx (backend repo: deploy/nginx).
const toPublicPage: Connect.NextHandleFunction = (req, _res, next) => {
  const r = req as unknown as { url?: string };
  if (r.url && /^\/q\/[^/.?#]+\/?(\?.*)?$/.test(r.url)) r.url = "/q.html";
  next();
};
const publicPage: Plugin = {
  name: "avtohisob-public-page",
  configureServer: (s) => void s.middlewares.use(toPublicPage),
  configurePreviewServer: (s) => void s.middlewares.use(toPublicPage),
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const target = env.BACKEND_URL || "http://localhost:4000";
  const proxy = {
    "/api": { target, changeOrigin: true },
    "/uploads": { target, changeOrigin: true },
    "/health": { target, changeOrigin: true },
  };
  return {
    plugins: [react(), publicPage],
    server: { port: 5190, host: true, proxy },
    preview: { port: 4190, proxy },
    build: {
      outDir: "dist",
      sourcemap: false,
      chunkSizeWarningLimit: 900,
      rollupOptions: { input: { main: "index.html", q: "q.html" } },
    },
  };
});
