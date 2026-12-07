import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Violet Dots - Rx Protocol 1.0',
          short_name: 'Rx Protocol',
          description:
            'Customizable clinical protocol library, drug dosage reference, and clinical guideline library for healthcare professionals.',
          theme_color: '#7c3aed',
          background_color: '#F5F7FA',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['medical', 'health', 'reference'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          share_target: {
            action: '/share-guideline-pdf',
            method: 'POST',
            enctype: 'multipart/form-data',
            params: {
              title: 'title',
              files: [
                {
                  name: 'pdf',
                  accept: ['application/pdf', '.pdf'],
                },
              ],
            },
          },
        },
        injectManifest: {
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        },
        devOptions: {
          enabled: true,
          type: 'module',
          navigateFallback: 'index.html',
        },
      }),
      {
        name: 'pwa-dev-hmr-guard',
        apply: 'serve',
        transform(code, id) {
          if (!id.includes('pwa-entry-point-loaded')) return null;
          if (process.env.DISABLE_HMR === 'true') {
            return {
              code: 'export default function registerDevSW() {}',
              map: null,
            };
          }
          if (code.includes("import.meta.hot.send('vite-plugin-pwa:dev-ready')")) {
            return {
              code: code.replace(
                "import.meta.hot.send('vite-plugin-pwa:dev-ready');",
                "if (import.meta.hot) { import.meta.hot.on('vite:ws:connect', () => { Promise.resolve(import.meta.hot?.send('vite-plugin-pwa:dev-ready')).catch(() => {}); }); }"
              ),
              map: null,
            };
          }
          return null;
        },
      },
    ],
    optimizeDeps: {
      include: ['pdfjs-dist'],
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
