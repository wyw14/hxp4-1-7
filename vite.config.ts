import { defineConfig } from 'vite';

export default defineConfig({
  root: 'client',
  server: {
    port: 41007,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:42007',
        changeOrigin: true
      }
    }
  }
});
