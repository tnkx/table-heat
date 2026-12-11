# Table Heat — deploy (Logificiel cluster)

Hosting is **Sergey’s own Docker container on the Logificiel cluster**. Codex agents will have access to deploy. This is not a serverless platform.

The root `Dockerfile` is a **placeholder** that documents the contract. Replace the commented build/CMD steps once the app exists. Do not bake secrets into the image.

## Container contract

| Item | Requirement |
| --- | --- |
| Image | One image from this repo’s `Dockerfile`. Multi-stage Node build is the suggested shape. |
| Process | One web process in the container (UI + API together is fine). |
| Bind | `0.0.0.0:$PORT`. Default `PORT=3000`. `EXPOSE 3000`. |
| Health | `GET /healthz` returns **200** when the process can accept traffic. Do not require OpenAI or Mollie to be up for the process to be “healthy” unless a dependency check is cheap and non-fatal; a liveness 200 on the HTTP server is enough. |
| User | Run as non-root in the final image once app files exist. |
| Secrets | Injected at **runtime** as env vars / cluster secrets. Never `COPY .env`. Never `ARG` a key and `ENV` it at build time. |
| TLS | The container serves **HTTP**. TLS terminates at the cluster ingress. |

See also `.dockerignore` (keeps `.env` out of the build context).

## Environment variables (runtime)

Names only; values come from the **snowmain vault**. Sergey provides them and places them in the cluster secret store (and in a local `.env` for laptop dev). See `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Yes | Realtime API (actor) and judge / Decisions API |
| `MOLLIE_API_KEY` | Yes | Mollie **Test** API key (`test_…`) |
| `APP_URL` | Yes | Public **HTTPS** origin, no trailing slash, used for Mollie `redirectUrl` and `webhookUrl` |
| `PORT` | No (default 3000) | Listen port |
| `MOLLIE_API_ADVANCED_ACCESS_TOKEN` | No | Only for Mollie Agent Skills in Codex, not required to run the app |

Local laptop: `cp .env.example .env`, fill values, never commit `.env`. A local `docker run --env-file .env -p 3000:3000 …` is fine for a smoke test; microphone and Mollie webhooks will not work against `http://localhost` (see below).

## Why the public URL must be HTTPS

Two hard requirements, both fail on plain `http://localhost`:

1. **Microphone.** Browsers treat `getUserMedia` as a secure-context API. The live Realtime demo needs **HTTPS** (or the narrow localhost exception during laptop dev only). On the event hall network, use the cluster HTTPS URL.
2. **Mollie webhooks.** `webhookUrl` must be a publicly reachable HTTPS endpoint. Mollie cannot call localhost. See https://docs.mollie.com/reference/webhooks and `MOLLIE.md`.

Set `APP_URL` to the public origin the ingress will serve, for example `https://table-heat.<your-logificiel-domain>`, and build redirect/webhook URLs from it.

If the cluster URL is not live at 10:45, a temporary **public HTTPS tunnel** to the container is a last-resort fallback so webhooks and the mic path still work. Do not ship localhost as `APP_URL`.

## Health check

Implement:

```
GET /healthz
→ 200 OK
Content-Type: text/plain or application/json
body: ok  (or {"ok": true})
```

Dockerfile (once the app exists):

```dockerfile
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-3000}/healthz" || exit 1
```

The cluster orchestrator should use the same path. `/healthz` must not redirect to a login page and must not require a cookie.

## Suggested deploy path for Saturday

1. Scaffold the app in this repo so `docker build` produces an image whose CMD serves the app on `$PORT`.
2. Confirm `/healthz` in the image (`docker run` and `curl`).
3. Hand the image/repo to the usual Logificiel cluster deploy path (Codex already has access). Do not invent a new platform.
4. Point ingress at container port 3000 (or `$PORT`) and attach a public HTTPS hostname.
5. Set runtime secrets: `OPENAI_API_KEY`, `MOLLIE_API_KEY`, `APP_URL`, `PORT` if not 3000.
6. Hit `https://<public-host>/healthz`, then the landing page, then a short Realtime mic test, then a Mollie test webhook (paid / canceled / failed).

Rebuild and redeploy the **frozen** image at 16:30 Europe/Paris. No new features after that; only fixes that keep the demo path alive.

## Local development notes

- Use `.env` for keys; the dev server can run on localhost for UI work.
- For Realtime + mic, localhost HTTP may work in some browsers as a secure-context exception; do not assume it will on every machine. Prefer an early deploy of HTTPS.
- For Mollie, start a public HTTPS URL as soon as checkout work begins (cluster first, tunnel only if needed).

## What not to do

- Do not deploy snowmain, Kulissa, Maya, or any other existing app as a stand-in.
- Do not put keys in git, in image labels, or in client bundles.
- Do not use a Mollie `live_` key.
- Do not block Saturday on a custom domain if a cluster-issued HTTPS hostname already works. A subdomain such as `table-heat` on an existing Logificiel domain is optional polish.
