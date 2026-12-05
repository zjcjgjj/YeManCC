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
    // The startup chunk carries the embedded fan-host payload (~1.3 MB minified).
    // The limit is a regression guard, not a target: crossing it means a new
    // large asset leaked into the startup path.
    chunkSizeWarningLimit: 1400,
    rollupOptions: {
      input: { ...(RADIAL_USER_AVAILABLE ? { radial: fileURLToPath(new URL('./radial-output.html', import.meta.url)) } : {}), main: fileURLToPath(new URL('./index.html', import.meta.url)), hud: fileURLToPath(new URL('./hud-output.html', import.meta.url)), notice: fileURLToPath(new URL('./notice-output.html', import.meta.url)) },
      // No manualChunks: the fan-host payload is imported by the startup graph
      // anyway (App.vue reads it through the lifecycle facade), so a split only
      // renames bytes that are still modulepreloaded. It also pulled the shared
      // src/version.ts constant into the fan-host chunk, which broke
      // tools/release-version-readback.ps1 (frontend entry must contain the
      // version literal).
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
});
