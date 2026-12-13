import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_BASE || `http://localhost:${env.PORT || 8787}`;

  return {
    plugins: [react()],
    test: {
      environment: 'jsdom',
      pool: 'forks',
      globals: true,
      restoreMocks: true,
      setupFiles: './src/test/setup.js',
    },
    server: {
      proxy: {
        '/api': apiTarget,
        '/socket.io': {
          target: apiTarget,
          ws: true,
        },
      },
    },
  };
});