# Table Heat — implementation brief

Hand this folder (or the `serrnovik/table-heat` repo) to the implementation agent (Codex). Read this file first, then `docs/PRODUCT.md`, `docs/PERSONAS.md`, `docs/SCORING.md`, `docs/MOLLIE.md`, `docs/DEPLOY.md`, and `docs/DEMO.md`.

**Event:** Launch Day Hackathon, Saturday 28 November 2026, Eugenia School, Paris.  
**Hard stop:** submissions close **17:45 Europe/Paris**. Feature freeze **16:30 Europe/Paris**.  
**Owner:** Sergey Novikov.

---

## Mission

Build **Table Heat** from zero, in this standalone public repo only.

Adults going home for the holidays practise a light dinner-table debate: survive the relative who will not drop it. It should feel like a fun argument, not a fight or a politics show.

- **Hero demo:** 45 seconds with **Tatie Colette** (warm, inescapable, “so when are you having kids?”).
- **Actor** (OpenAI Realtime API) plays the relative. **Judge** is a separate server-side rubric. The relative may improvise; it must never award a pass/fail or a score.
- **Free path:** chips + a teaser score.
- **Paid path (Mollie test mode, one-off):** unlock the full debrief (what worked, one better line, a quoted moment) and the other relatives (Oncle Marc, Maman Sylvie, Cousin Léa). Show refund / cancellation / deposit as extra Hard Call options on the same picker — thin stubs are fine on Saturday if they would delay the dinner demo.

Launch name is **Table Heat**. **Hard Call** is an acceptable umbrella heading on the scenario picker so later non-holiday scenarios do not feel bolted on.

---

## Constraints (non-negotiable)

- **This repo only.** Do not open, import, copy from, or modify `snowmain`, Kulissa, Maya, PronounceFit, Stripe, Pennylane, or any existing billing. Know-how (actor vs judge, voice scoring) may be re-implemented here from this brief, not by pasting production code.
- **Secrets stay out.** Keys come from the **snowmain vault**. Sergey provides the values and fills `.env` locally and the cluster secret store. Never commit `.env`, never put keys in source, Docker layers, README, or prompts. Use the names in `.env.example` only.
- **Mollie test mode only** on Saturday. Use the Test API key (`test_…`). Do not switch to `live_`. Cancel and fail must not unlock.
- **No party politics.** Status or family tension may be implied, never debated as news. Characters stay warm enough to be funny, not cruel.
- **The actor never scores.** The client never supplies scores. Persist the session record on the server.
- **No new features after 16:30 Europe/Paris.**

---

## Suggested stack

Smallest thing that ships as **one Docker image** on Sergey’s **Logificiel cluster** (Codex agents will have access to deploy). Not a serverless platform.

Recommended:

1. One TypeScript web app (Next.js App Router with `output: "standalone"`, or a Vite UI + a small Node server such as Hono / Fastify in one process).
2. **OpenAI Realtime API** for the actor voice (docs also refer to GPT-Live). If the session is flaky, switch immediately to turn-based audio or record-then-score — same persona prompt, same later judge. Do not spend the afternoon debugging WebRTC.
3. **OpenAI Decisions API** as the judge if the key can call it: `POST /v1/decisions`, model `gpt-6-luna`, guide at https://developers.openai.com/api/docs/guides/decisions. Otherwise a bounded structured JSON judge on the server, still not the actor.
4. Mollie Payments API or Payment Links, Test API key, hosted checkout, webhook or status poll. See `docs/MOLLIE.md`.
5. One container, listen on `0.0.0.0:$PORT` (default `3000`), `GET /healthz` → 200. Cluster ingress terminates TLS. Public URL in `APP_URL` must be **HTTPS** (microphone + Mollie webhook). See `docs/DEPLOY.md` and the root `Dockerfile`.

Propose the file plan, then wait for an OK only if a large architectural choice is still open. Otherwise start. First milestone: a public hello-world (and `/healthz`) on the cluster HTTPS URL.

---

## Definition of done (must be true by 17:45 Europe/Paris)

A submission that is missing any of these is not done. Everything else is optional polish.

1. **Public HTTPS URL** of this new app, deployed from this repo’s Docker image on the Logificiel cluster.
2. **Tatie Colette** voice loop (Realtime), or the turn-based / record-then-score fallback, with start/stop, visible transcript, mic-denied and dropped-session states, 45–60 second demo path.
3. **Server-side judge** on the five signals (composure, staying on point, boundary held, humour, de-escalation) plus an overall score. Chips on screen. Session persisted. Client cannot submit the scores.
4. **Teaser report** on the free path; **full debrief locked** until payment status is `paid`.
5. **Mollie test-mode** one-off checkout (“Table Heat — full debrief and more relatives”). Redirect + webhook (or poll). Unlock only when status is `paid`. Failed and canceled paths do not unlock.
6. **Scenario picker:** Colette free; Marc, Sylvie, Léa locked until paid. Extra Hard Call labels (refund, cancellation, deposit) visible. Those three may be stubs.
7. **Launch video** (60–90s) and **submission** filed before 17:45, stating payments are Mollie test mode. See `docs/DEMO.md`.

Never cut: Tatie Colette, the judge, the payment, or the public URL.

---

## Build order (Saturday, Europe/Paris)

Cut order if time slips: other relatives, then refund/deposit picker items, then fancy landing, then narrative recap. Never cut the four items above.

| Time | Focus |
| --- | --- |
| 10:45 | Repo and deploy already waiting. Confirm OpenAI and Mollie test keys load from env / cluster secrets. Confirm the public HTTPS URL still serves the container (`/healthz`). If the cluster is down, use a temporary public HTTPS tunnel only as a last resort — localhost is not enough. Do not open snowmain. |
| 11:00 | Tatie Colette voice loop only. Headset in and out. Hard cutoff **11:45**: a 45-second loop you can show even if scoring is still stubbed. If Realtime is flaky, switch to turn-based or record-then-score immediately. |
| 11:45 | Server-side rubric judge. Five signals + overall. Prefer Decisions API; otherwise a bounded server judge. Live chips + session record. |
| 12:30 | Teaser report page (structured answers + one quoted line). Tease the full debrief behind pay. Sticky note of what is still broken. 12:45 lunch. |
| 13:15 | Optional feedback / Decisions talk **only if** voice + judge already run. Take one trick, be back at 14:00. If the loop is not solid, skip the talk. |
| 14:00 | Mollie unlock: pay once, then full debrief + other personas. Create payment or Payment Link, redirect, webhook or status poll. Grant access only when status is `paid`. |
| 14:30 | Optional: Ksenia’s Mollie AI plugin demo in Codex. If payments are still messy, spend 15–20 minutes here. Do not restart the product. |
| 15:00 | Landing, picker, one demo path. Holiday hook, locked/unlocked states, mic-denied / session-drop, a “Shipped 28 Nov 2026” line. Run the full path twice. Buffer for a deploy hiccup. |
| **16:30** | **Feature freeze.** No new features. Deploy the frozen image. If unlock is flaky, keep hosted checkout plus a dashboard proof. If live voice is flaky, demo the recorded or turn-based path without apology. |
| 16:40 | Record the 60–90 second launch video (headset, one take, confirm audio). |
| 17:05 | Public launch posts (X, LinkedIn) with the video and public URL. Say test mode clearly. |
| 17:20 | Submit, then stop. Be in the queue before 17:45. |

---

## Codex starter prompts

Paste these in this repo only. Keep keys in env.

### 1. Scaffold the app

> This is a brand-new standalone public web app. Launch name: Table Heat (Hard Call is an acceptable umbrella heading on the scenario picker). Do not import or modify any existing production repo (no snowmain, no Kulissa Maya, no PronounceFit, no Stripe, no Pennylane). Secrets come from environment variables (names in `.env.example`) and must never be committed or baked into the Docker image. Keys will be injected at runtime from the snowmain vault / cluster secrets.
>
> Product: a B2C voice trainer for difficult conversations. Hero demo, and the only scenario that must be excellent on Saturday: a light holiday-dinner debate. The user is an adult home for the holidays. The hook is to survive the relative who will not drop it. It should feel like a fun debate, not a fight. No party politics (status or family tension may be implied, never debated as news).
>
> Architecture: (1) an actor voice via the OpenAI Realtime API, or a turn-based / record-then-score fallback, (2) a server-side judge that scores a fixed rubric and must not be the actor, (3) a teaser report plus a full debrief, (4) a scenario picker, (5) Mollie test-mode checkout that unlocks the full debrief and more relatives, (6) one Docker image for the Logificiel cluster, `PORT` + `GET /healthz`, public HTTPS.
>
> Propose the smallest stack, the file plan, and keep `.env.example`, `.gitignore`, and the root Dockerfile. First milestone: a public hello-world and `/healthz` on the cluster HTTPS URL.

### 2. Tatie Colette voice loop

> Implement the hero scenario only: Tatie Colette at the holiday table. Use the system prompt in `docs/PERSONAS.md`. Use the OpenAI Realtime API if it is stable; if the session is flaky, switch immediately to turn-based audio or record-then-score, same prompt and same later judge.
>
> Requirements: start/stop with a headset, a visible transcript, a 45–60 second demo path, and no scoring logic inside the actor prompt (the relative may improvise the character, never award a pass/fail). Add a mic-denied and a dropped-session state.

### 3. Server-side rubric judge

> Add a server-side judge that runs on the transcript (live deltas if available, otherwise at end of the exchange). Follow `docs/SCORING.md`. Preferred: OpenAI Decisions API, POST /v1/decisions, model gpt-6-luna, https://developers.openai.com/api/docs/guides/decisions. If that model or endpoint is not available on this key, use a bounded structured judge on the server, still not the actor.
>
> Show live chips if answers arrive mid-conversation, and always render an end report with the structured answers plus one short quote of what the user said. The free path may show chips and a teaser; the full debrief (what worked, one better line) stays locked until payment is confirmed. Persist the session record. Do not let the client supply the scores.

### 4. Mollie unlock and scenario picker

> Add Mollie test-mode checkout only (Test API key from env, never in the frontend, never committed). Follow `docs/MOLLIE.md`. Pack-first: a fixed EUR one-off, description “Table Heat — full debrief and more relatives”. On paid: unlock the full debrief and the other holiday personas in `docs/PERSONAS.md`.
>
> Also show a scenario picker that lists those relatives plus extra Hard Call options: refund, cancellation, deposit. Those three may be thin stubs on Saturday (label + short prompt + same judge) and must not delay the Colette demo.
>
> Set `redirectUrl` and `webhookUrl` on the public HTTPS origin in `APP_URL`. Fetch the payment by the webhook id and unlock only when status is paid. localhost is not a valid webhookUrl. Cancel and fail must not unlock.

### 5. Demo path and launch assets

> Harden one judging demo path and write launch assets. Path: landing (holiday hook) → start free dinner with Tatie Colette → 45s of the kids question she will not drop → rubric chips and teaser report → Pay → Mollie test checkout → unlocked debrief and the other relatives on the picker. Include a /demo note with click order and Mollie test cards from https://docs.mollie.com/reference/testing.
>
> Then draft, in one markdown file, limited to what the running demo actually does: (1) a 60–90s launch-video script for a headset screen recording, (2) an X post and a LinkedIn post with the public URL and that payment is Mollie test mode, (3) a 2-minute pitch. Start from `docs/DEMO.md` and trim to reality.

---

## What this kit does not contain

- Real API keys, vault files, or customer data.
- Application source (scaffold it on Saturday).
- Production billing, Stripe, or Pennylane configuration.

The `Dockerfile` is a placeholder that documents the container contract. `docs/DEPLOY.md` is how to run it on the Logificiel cluster.
