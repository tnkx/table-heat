// Table Heat server: UI + API in one process, HTTP on 0.0.0.0:$PORT.
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { app } from "./app.ts";

const port = Number(process.env.PORT ?? 3000);

// Static UI -------------------------------------------------------------
app.use("/*", serveStatic({ root: "./dist/public" }));
// Missing images must 404, never fall back to the SPA page (a CDN would cache HTML at an image URL).
const missingAsset = (c: { header: (k: string, v: string) => void; text: (t: string, s: 404) => Response }) => {
  c.header("Cache-Control", "no-store");
  return c.text("not found", 404);
};
app.get("/avatars/*", (c) => missingAsset(c));
app.get("/brand/*", (c) => missingAsset(c));
app.get("*", serveStatic({ path: "./dist/public/index.html" }));

serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () =>
  console.log(`table-heat listening on 0.0.0.0:${port}`),
);
