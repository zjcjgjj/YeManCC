import { createLogger, defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { RADIAL_USER_AVAILABLE } from './src/radial/availability';
import { fileURLToPath, URL } from 'node:url';

// yeman.ts imports a handful of bridge modules dynamically to break the
// yeman <-> bridge import cycle. Those modules are also imported statically by
// App.vue and the runtimes, so Rollup can never hoist them into their own
// chunk and reports INEFFECTIVE_DYNAMIC_IMPORT for each one. The notice is
// expected for this codebase; silence only that exact message.
const logger = createLogger();
const logWarn = logger.warn.bind(logger);
logger.warn = (message, options) => {
  if (typeof message === 'string' && message.includes('dynamic import will not move module into another chunk')) return;
  logWarn(message, options);
};

const configuredOutDir = process.env.YEMAN_BUILD_WEB_DIR?.trim();
const configuredPublicDir = process.env.YEMAN_BUILD_PUBLIC_DIR?.trim();

// base './' => relative asset paths so the built dist works both from
// a file:// dev server and from the shell's virtual host (https://app.localhost).
export default defineConfig({
  customLogger: logger,
  base: './',
  publicDir: configuredPublicDir || 'public',
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: configuredOutDir || 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsDir: 'assets',
    // Regression guard, not a target: the shell chunk sits at ~960 kB after the
    // fan-host payload moved to its own 500 kB chunk (2026-12). Anything above
    // 1 MB means a new large asset leaked back into the startup path.
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: { ...(RADIAL_USER_AVAILABLE ? { radial: fileURLToPath(new URL('./radial-output.html', import.meta.url)) } : {}), main: fileURLToPath(new URL('./index.html', import.meta.url)), hud: fileURLToPath(new URL('./hud-output.html', import.meta.url)), notice: fileURLToPath(new URL('./notice-output.html', import.meta.url)) },
      output: {
        // Keep the embedded fan-host payload out of the startup chunk: it is a
        // large static asset (source + installer blob) that App.vue only reads
        // through the lifecycle facade, so a separate chunk costs no extra work.
        manualChunks(id) {
          if (id.includes('/src/bridge/fanHost')) return 'fan-host';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
