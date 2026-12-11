// Vercel entry: the same API routes as index.ts, as one Node function.
// Static files are served by Vercel's CDN (see scripts/build-vercel.mjs).
import { getRequestListener } from "@hono/node-server";
import { app } from "./app.ts";

export default getRequestListener(app.fetch);
