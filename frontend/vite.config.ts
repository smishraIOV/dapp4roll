import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  envDir: path.resolve(rootDir, '..'),
  server: {
    // Browser cannot call local JSON-RPC directly (CORS). Proxy via the dev server.
    proxy: {
      '/rpc/l1': {
        target: 'http://127.0.0.1:4444',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/rpc\/l1/, '') || '/',
      },
      '/rpc/l2': {
        target: 'http://127.0.0.1:8545',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/rpc\/l2/, '') || '/',
      },
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, '') || '/',
      },
    },
  },
})
