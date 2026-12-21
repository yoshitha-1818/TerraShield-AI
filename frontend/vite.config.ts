import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = (
    process.env.VITE_API_BASE_URL ||
    env.VITE_API_BASE_URL ||
    'http://127.0.0.1:8000'
  ).replace(/\/+$/, '');

  const buildProxy = () => {
    const createEntry = () => ({
      target: apiTarget,
      changeOrigin: true,
      timeout: 30000,
      proxyTimeout: 30000,
      configure: (proxy: {
        on: (
          event: string,
          cb: (
            err: Error,
            _req: unknown,
            res: {
              headersSent?: boolean;
              writeHead: (code: number, headers: Record<string, string>) => void;
              end: (body: string) => void;
            }
          ) => void
        ) => void;
      }) => {
        proxy.on('error', (err, _req, res) => {
          if (res && !res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                detail: `Backend proxy could not reach FastAPI at ${apiTarget} (${err.message}). Ensure uvicorn is running on port 8000.`,
              })
            );
          }
        });
      },
    });

    return {
      '/health': createEntry(),
      '/api': createEntry(),
      '/openapi.json': createEntry(),
    };
  };

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: buildProxy(),
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
      proxy: buildProxy(),
    },
  };
});
