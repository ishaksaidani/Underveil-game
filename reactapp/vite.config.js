import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8787',
      '/register': 'http://localhost:8787',
      '/login': 'http://localhost:8787',
      '/verify-otp': 'http://localhost:8787',
      '/auth': 'http://localhost:8787',
      '/me': 'http://localhost:8787',
      '/refresh': 'http://localhost:8787',
      '/logout': 'http://localhost:8787',
      '/profile': 'http://localhost:8787',
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
