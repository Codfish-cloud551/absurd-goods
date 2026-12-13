import { defineConfig } from 'vite'

// `watch.polling` is only enabled under an explicit supervisor flag: several
// agents write to this tree concurrently and Windows native watchers throw
// EBUSY on atomic rename. Polling trades HMR latency for stability.
const polling = process.env.DSH_SUPERVISE === '1'

export default defineConfig({
  // Relative asset paths so the build runs from any host path: a root domain,
  // a subdirectory, GitHub Pages project pages, or opened from disk.
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Dev-only: allows the dev server to be reached through a tunnel
    // (cloudflared / localtunnel / ngrok) or by another device on the LAN.
    // The production build is static and has no such restriction.
    allowedHosts: true,
    watch: polling ? { usePolling: true, interval: 220 } : undefined,
  },
  build: { target: 'es2020', assetsInlineLimit: 0 },
})
