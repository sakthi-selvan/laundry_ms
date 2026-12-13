import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: { alias: { '@': path.resolve(__dirname, 'src'), '@shared': path.resolve(__dirname, 'shared') } },
  build: { outDir: 'dist' },
  // The installer build folder changes while building; watching it can crash the dev server (EBUSY).
  server: { port: 5173, strictPort: true, watch: { ignored: ['**/release/**', '**/dist-electron/**'] } }
});
