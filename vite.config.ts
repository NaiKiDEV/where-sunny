/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export default defineConfig({
  base: '/where-sunny/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Where Sunny?',
        short_name: 'Where Sunny',
        description: 'Find where the sun is shining - nearby, a day trip, or a flight away.',
        theme_color: '#f5b840',
        background_color: '#fff8ec',
        display: 'standalone',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: [
          '**/data/**',
          '**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese}-*.woff2',
        ],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 400, maxAgeSeconds: THIRTY_DAYS_SECONDS },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /\/data\/cities\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'city-data' },
          },
          {
            urlPattern: /\/data\/countries\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'country-data' },
          },
          {
            urlPattern: /\/data\/country-names\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'country-data' },
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /[\\/]node_modules[\\/].*maplibre-gl[\\/].*(?<!\.css)$/ },
            { name: 'react', test: /[\\/]node_modules[\\/].*(react-dom|react|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
