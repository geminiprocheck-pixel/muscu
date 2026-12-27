import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Chemins relatifs : l'app marche à la racine d'un domaine comme dans un sous-dossier (GitHub Pages).
  base: './',
  define: { __VERSION__: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) },
  plugins: [
    react(),
    VitePWA({
      // Une nouvelle version s'installe en arrière-plan. L'app ne se recharge jamais seule : elle le propose (telephone.ts).
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icone.svg', 'icone-180.png'],
      // Sans enregistrement automatique, le plugin ne règle plus ces deux options lui-même.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'], skipWaiting: true, clientsClaim: true, importScripts: ['notification.js'] },
      manifest: {
        name: 'Muscu',
        short_name: 'Muscu',
        description: 'Suivi de musculation, sans compte et hors connexion.',
        lang: 'fr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1f2024',
        theme_color: '#1f2024',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
