import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// UI dev server proxies /api and /healthz to the Hono server on :3000.
// DEV_ALLOWED_HOSTS (comma-separated) lets a private HTTPS tunnel reach the dev server.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const allowedHosts = (env.DEV_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((h) => h.trim())
    .filter(Boolean);
  const api = `http://127.0.0.1:${env.PORT || 3000}`;
  return {
    plugins: [react()],
    root: "src/client",
    envDir: process.cwd(),
    envPrefix: "VITE_",
    build: { outDir: "../../dist/public", emptyOutDir: true },
    server: {
      port: 5173,
      host: allowedHosts.length ? "127.0.0.1" : undefined,
      allowedHosts,
      proxy: {
        // Trailing slash matters: "/api" would also swallow the client module /api.ts.
        "/api/": api,
        "/healthz": api,
      },
    },
  };
});
