import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  css: { postcss: path.resolve(__dirname, '../../postcss.config.cjs') },
  resolve: {
    alias: {
      '@reava/core/styles.css': path.resolve(__dirname, '../../packages/reava-core/src/styles.css'),
      '@reava/core': path.resolve(__dirname, '../../packages/reava-core/src/index.ts'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react-vendor';
          if (id.includes('node_modules/lucide-react')) return 'icons-vendor';
          if (id.includes('node_modules/@tiptap') || id.includes('node_modules/prosemirror')) return 'tiptap-vendor';
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts-vendor';
        },
      },
    },
  },
  server: { port: 5171 },
});
