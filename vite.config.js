import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      // Własny Service Worker (src/sw.ts) — obsługa Web Push (push / notificationclick)
      // zamiast domyślnego generateSW Workbox.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      manifest: {
        name: 'CaleidoScope — Zarządzanie zadaniami',
        short_name: 'CaleidoScope',
        description: 'Nowoczesny menedżer zadań w pracy',
        theme_color: '#102a43', // navy-900
        background_color: '#0b0e16',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'pl',
        icons: [
          { src: '/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Brak runtimeCaching — domyślnie SW precachuje tylko zasoby samej aplikacji
      // (same-origin z dist/). Zapytania do API/auth Supabase (cross-origin) nie są
      // przechwytywane ani buforowane — sesja i dane zawsze idą do sieci.
    }),
  ],
  server: {
    port: 5173,
    open: true,
  },
})
