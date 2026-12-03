import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { joinGateway } from '@eddify/vite-plugin-join-gateway';

// Tunnel hostnames come from the shell at runtime (comma-separated); unset = Vite's
// localhost-only default. Never an allow-all.
const allowedHosts = process.env.EDDIFY_DEV_ALLOWED_HOSTS?.split(',')
  .map((h) => h.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [react(), joinGateway()],
  server: {
    // 5173 stays with the upstream example + live tunnel until the steerer's cutover.
    port: 5174,
    strictPort: true,
    allowedHosts,
  },
});
