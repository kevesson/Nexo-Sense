import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Endereço no GitHub Pages: kevesson.github.io/Nexo-Sense/
// Com domínio próprio, trocar por '/'.
const base = '/Nexo-Sense/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'Nexo Sense',
        short_name: 'Nexo Sense',
        description: 'Aprenda no seu ritmo.',
        lang: 'pt-BR',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#2868E8',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
