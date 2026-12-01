
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],

  server: {
    proxy: {
      '/musicbrainz': {
        target: 'https://musicbrainz.org',
        changeOrigin: true,

        rewrite: (path) =>
          path.replace(/^\/musicbrainz/, '/ws/2'),

        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            proxyReq.setHeader(
              'User-Agent',
              'AlbumFinder/1.0 (student project)'
            );
          });
        },
      },
    },
  },
});
