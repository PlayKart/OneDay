import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

function manualChunks(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;

  const pkg = id.split('node_modules/').pop()?.split('/') ?? [];
  const name = pkg[0]?.startsWith('@') ? `${pkg[0]}/${pkg[1]}` : pkg[0];
  if (!name) return undefined;

  if (name === 'firebase' || name.startsWith('@firebase/')) return 'vendor-firebase';
  if (
    name === 'recharts' ||
    name.startsWith('d3-') ||
    name === 'victory-vendor' ||
    name === 'decimal.js-light'
  ) {
    return 'vendor-recharts';
  }
  if (name === 'motion' || name === 'framer-motion' || name.startsWith('motion-')) {
    return 'vendor-motion';
  }
  if (
    name === 'react-markdown' ||
    name.startsWith('remark-') ||
    name.startsWith('rehype-') ||
    name.startsWith('micromark') ||
    name.startsWith('mdast-') ||
    name.startsWith('hast-') ||
    name.startsWith('unist-') ||
    name === 'unified' ||
    name === 'vfile'
  ) {
    return 'vendor-markdown';
  }
  if (name === 'react' || name === 'react-dom' || name === 'scheduler') {
    return 'vendor-react';
  }
  return undefined;
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    envPrefix: 'VITE_',
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
