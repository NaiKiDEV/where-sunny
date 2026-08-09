/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

export default defineConfig({
  // Deployed as a GitHub Pages project site: https://naikidev.github.io/where-sunny/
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
        globIgnores: ['**/data/**'],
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
        // Without this the app ships as one hashed chunk, so a one-line change
        // re-downloads maplibre and React too - and re-precaches the lot for
        // every installed PWA user. Splitting the two big, rarely-updated
        // dependencies out keeps app updates incremental.
        codeSplitting: {
          groups: [
            { name: 'maplibre', test: /[\\/]node_modules[\\/].*maplibre-gl[\\/]/ },
            { name: 'react', test: /[\\/]node_modules[\\/].*(react-dom|react|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Node stays the default: the core/ and hooks/ suites are pure logic and run
    // faster without a DOM. Component tests opt in per file with a
    // `// @vitest-environment jsdom` docblock.
    environment: 'node',
  },
});
