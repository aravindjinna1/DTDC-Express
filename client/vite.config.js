import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const sharedDir = path.resolve(rootDir, 'server/shared');

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, rootDir, '');
  const apiProxyTarget = (
    loadedEnv.VITE_API_PROXY_TARGET ||
    process.env.VITE_API_PROXY_TARGET ||
    `http://localhost:${loadedEnv.PORT || process.env.PORT || 3000}`
  ).replace(/\/$/, '');

  return {
    root: __dirname,
    envDir: rootDir,
    publicDir: path.resolve(__dirname, 'public'),
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error) {
          if (error) {
            return;
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@shared': sharedDir,
      },
    },
    build: {
      outDir: distDir,
      emptyOutDir: true,
    },
    server: {
      port: 5173,
      fs: {
        allow: [rootDir],
      },
      proxy: mode === 'development'
        ? {
            '/api': {
              target: apiProxyTarget,
              changeOrigin: true,
            },
            '/docs': {
              target: apiProxyTarget,
              changeOrigin: true,
            },
          }
        : undefined,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
