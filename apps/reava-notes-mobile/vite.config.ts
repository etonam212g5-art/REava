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
    },
  },
  server: { port: 5175, host: true },
});
