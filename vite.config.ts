import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    build: {
      target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
      cssTarget: 'safari14',
      chunkSizeWarningLimit: 2500,
    },
    plugins: [
      react(), 
      tailwindcss(),
      {
        name: 'dev-sw-cleanup',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            if (urlPath === '/sw.js' || urlPath === '/dev-sw.js') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
              res.end(`
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      if (self.caches) {
        const keys = await self.caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('workbox-') || k.includes('precache') || k.includes('vite-pwa')).map((k) => self.caches.delete(k)));
      }
    } catch {}
    try { await self.registration.unregister(); } catch {}
    try {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of list) {
        if ('navigate' in client && client.url) client.navigate(client.url).catch(() => {});
      }
    } catch {}
  })());
});
              `.trim());
              return;
            }
            next();
          });
        },
      },
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,json}'],
          globIgnores: ['dev-sw.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/_/],
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024, // 10MB
          ignoreURLParametersMatching: [/.*/],
          runtimeCaching: [
            {
              urlPattern: /quran-chunk-.*\.json/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-chunks-cache-v4',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: /^https:\/\/(android\.quran\.com|files\.quran\.app|everyayah\.com|static\.quran\.com)\/.*\.png$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-images-v1',
                cacheableResponse: {
                  statuses: [0, 200]
                },
                expiration: {
                  maxEntries: 2500,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                }
              }
            },
            {
              urlPattern: /^https:\/\/api\.alquran\.cloud\/v1\/page\/.*/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-pages-v1',
                cacheableResponse: {
                  statuses: [0, 200]
                },
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                }
              }
            },
            {
              urlPattern: /^https:\/\/api\.quran\.com\/api\/v4\/verses\/.*/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-words-v2',
                cacheableResponse: {
                  statuses: [0, 200]
                },
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                }
              }
            },
            {
              urlPattern: /^https:\/\/everyayah\.com\/data\/.*\.mp3$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-audio-v1',
                rangeRequests: true,
                cacheableResponse: {
                  statuses: [0, 200, 206]
                },
                expiration: {
                  maxEntries: 20000,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                }
              }
            },
            {
              urlPattern: /^https:\/\/cdn\.goldenquran\.org\/recitations\/.*\.mp3$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'quran-audio-v1',
                cacheableResponse: {
                  statuses: [0, 200, 206]
                },
                expiration: {
                  maxEntries: 1000,
                  maxAgeSeconds: 60 * 60 * 24 * 365
                }
              }
            }
          ]
        },
        devOptions: {
          enabled: false,
        },
        manifest: {
          id: "/",
          name: "خطة حفظ القرآن",
          short_name: "خطة الحفظ",
          description: "تطبيق ذكي لإنشاء ومتابعة خطط حفظ القرآن الكريم",
          start_url: "/",
          scope: "/",
          display: "standalone",
          orientation: "portrait",
          background_color: "#FDFBF7",
          theme_color: "#1A2E1A",
          icons: [
            {
              src: "/media-icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any"
            },
            {
              src: "/media-icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any"
            },
            {
              src: "/media-icon-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "maskable"
            },
            {
              src: "/media-icon-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable"
            }
          ]
        }
      })
    ],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      allowedHosts: true,
    },
    preview: {
      allowedHosts: true,
    },
  };
});
