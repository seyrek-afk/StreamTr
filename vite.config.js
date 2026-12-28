import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import erkenBetik from './vite.erken.js'

export default defineConfig({
  plugins: [react(), erkenBetik()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    css: false,
    // Testler ağa çıkmaz; sahte anahtar .env olmadan da TMDB yollarını açar.
    env: { VITE_TMDB_KEY: 'test-anahtari' },
  },
  server: {
    port: 3001,
    strictPort: true, // her zaman 3001 — port doluysa hata ver (3002'ye kaymasın),
                      // böylece localStorage favorileri aynı origin'de kalır
    open: true,
    headers: {
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  }
})
