import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['brand/icono-192.png', 'brand/icono-512.png'],
      manifest: {
        name: 'Sushi en Casa',
        short_name: 'Sushi en Casa',
        description: 'Pedidos de sushi a domicilio en el norte de Bogotá',
        lang: 'es-CO',
        theme_color: '#1A1A1A',
        background_color: '#F0E2D1',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/brand/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/brand/icono-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,woff2,png,webp,svg}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
  // Codespaces abre la app en *.app.github.dev: Vite debe aceptar ese host.
  server: { host: true, allowedHosts: ['.app.github.dev'] },
  preview: { host: true, allowedHosts: ['.app.github.dev'] },
  test: {
    include: ['src/**/*.test.ts', 'supabase/functions/_shared/**/*.test.ts'],
  },
})
