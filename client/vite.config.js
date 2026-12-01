import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Di Docker, VITE_PROXY_TARGET menunjuk ke service server (http://server:3000)
const proxyTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:3000';
// Bind mount di Docker Desktop (macOS/Windows) kadang tidak mengirim event file: pakai polling
const usePolling = process.env.VITE_USE_POLLING === 'true';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    watch: usePolling ? { usePolling: true, interval: 300 } : undefined,
    proxy: {
      '/api': { target: proxyTarget, changeOrigin: true },
      '/foto': { target: proxyTarget, changeOrigin: true },
      '/socket.io': { target: proxyTarget, changeOrigin: true, ws: true }
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: false
  }
});
