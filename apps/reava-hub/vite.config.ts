import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  css: { postcss: path.resolve(__dirname, '../../postcss.config.cjs') },
  resolve: {
    alias: {
      '@reava/core/styles.css': path.resolve(__dirname, '../../packages/reava-core/src/styles.css'),
      '@reava/core': path.resolve(__dirname, '../../packages/reava-core/src/index.ts'),
      '@reava/office': path.resolve(__dirname, '../reava-office/src/OfficeApp.tsx'),
      '@reava/notes': path.resolve(__dirname, '../reava-notes/src/NotesApp.tsx'),
      '@reava/notes-mobile': path.resolve(__dirname, '../reava-notes-mobile/src/NotesMobileApp.tsx'),
      '@reava/tok': path.resolve(__dirname, '../reava-tok/src/TokApp.tsx'),
      '@reava/pitch': path.resolve(__dirname, '../reava-pitch/src/PitchApp.tsx'),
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
  server: { port: 5170 },
});
