import { resolve } from 'path';
import { defineConfig } from 'vite';

// Secondary build: content script bundled as a single IIFE file.
// Manifest V3 content scripts do not support static ES module imports
// when declared in manifest.json's content_scripts array.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/content/content.js'),
      name: 'ApplyMateContentScript',
      formats: ['iife'],
      fileName: () => 'content.js',
    },
    rollupOptions: {
      output: {
        extend: true,
      },
    },
  },
});
