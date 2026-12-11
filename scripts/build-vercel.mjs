// Builds Table Heat for Vercel with the Build Output API (.vercel/output):
//   static/            the React UI (vite build), served by Vercel's CDN
//   functions/api.func one Node function with the Hono API and the prompt docs
// Routes send /api/* and /healthz to the function; everything else is the SPA.
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const out = ".vercel/output";
const fn = `${out}/functions/api.func`;
rmSync(out, { recursive: true, force: true });

execSync("npx vite build", { stdio: "inherit" });
cpSync("dist/public", `${out}/static`, { recursive: true });

mkdirSync(fn, { recursive: true });
await build({
  entryPoints: ["src/server/vercel.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${fn}/index.mjs`,
  // esbuild ESM output still needs require() for a few node builtins in deps.
  banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
});
// prompts.ts reads the actor and judge prompts from docs/ at runtime (cwd is the function root).
mkdirSync(`${fn}/docs`, { recursive: true });
for (const f of ["PERSONAS.md", "SCORING.md"]) cpSync(`docs/${f}`, `${fn}/docs/${f}`);
writeFileSync(`${fn}/package.json`, JSON.stringify({ type: "module" }));
writeFileSync(
  `${fn}/.vc-config.json`,
  JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, maxDuration: 60 }, null, 2),
);

writeFileSync(
  `${out}/config.json`,
  JSON.stringify(
    {
      version: 3,
      routes: [
        { src: "^/(api/.*|healthz)$", dest: "/api" },
        { handle: "filesystem" },
        // Missing images must 404, never fall back to the SPA page.
        { src: "^/(avatars|brand)/.*$", status: 404 },
        { src: "^/.*$", dest: "/index.html" },
      ],
    },
    null,
    2,
  ),
);
console.log("Vercel build output written to", out);
