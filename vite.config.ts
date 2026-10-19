import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Backend: mobil ilova ulangan server (Swagger: http://45.151.122.12:4000/api/docs).
// Brauzer "/api/..." ga so'rov yuboradi, Vite (dev/preview) uni shu serverga uzatadi —
// CORS va "mixed content" (https sahifadan http so'rov) muammosi bo'lmaydi.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const target = env.BACKEND_URL || 'http://45.151.122.12:4000';
  const proxy = { '/api': { target, changeOrigin: true } };
  return {
    plugins: [react()],
    server: { port: 5190, host: true, proxy },
    preview: { port: 4190, proxy },
    build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 900 },
  };
});
