# Table Heat — team 101

Get from zero to a running app in about 5 minutes.

## 1. What you need

- **Node 22+** (`node --version`)
- **git**
- A **headset** (the mic picks up the speaker otherwise)
- Chrome, Edge or Safari

## 2. Get the code

```sh
git clone https://github.com/serrnovik/table-heat.git
cd table-heat
npm ci
```

## 3. Keys

```sh
cp .env.example .env
```

Open `.env` and fill in:

| Variable | Where it comes from |
| --- | --- |
| `OPENAI_API_KEY` | Ask the team lead in person, or use your own key |
| `MOLLIE_API_KEY` | Mollie **test** key (`test_...`). Live keys are refused |
| `APP_URL` | Leave `http://localhost:5173` |

Rules:

- **Never commit `.env`.** It is gitignored; keep it that way.
- Never paste a key into code, issues, chat, screenshots or prompts.
- No keys? The UI still runs; voice and checkout show as unavailable.

## 4. Run it

```sh
npm run dev
```

- UI: <http://localhost:5173> (use `localhost`, the mic only works on localhost or https)
- API: <http://localhost:3000/healthz> → `ok`

Allow the microphone when the browser asks.

Look at a single screen without talking:
`http://localhost:5173/?preview=landing` (also `table`, `report`, `debrief`).

## 5. Walk the demo path

1. **Sit down with Tatie Colette** → **Start the dinner** → talk for 45–60 s. Stay polite, hold your line, try a joke.
2. **End scene → scores** → the server judge scores you → you see the teaser.
3. **Unlock for €4.99** → Mollie test checkout → choose **Paid** → back in the app, the full debrief opens.
4. Try again and choose **Failed** and **Canceled**: nothing must unlock.

Mollie cannot reach `localhost`, so the app checks the payment status when you come back. Webhooks only work on the public https deploy.

## 6. Before you push

```sh
npm run typecheck
npm test
npm run build
```

- Small commits, pull often (`git pull --rebase`), push to a branch and open a PR to `main`.
- Check `git status` before every commit: no `.env`, no `.data/`, no screenshots with keys.

## 7. Where things are

```
src/client/     React UI (screens, voice call, styles)
src/server/     Hono API
  index.ts        routes
  realtime.ts     mints the short-lived voice session (key never reaches the browser)
  judge.ts        scores the transcript (strict JSON, scores clamped)
  mollie.ts       test-mode checkout
  budget.ts       spend cap: refuses new scenes at SPEND_CAP_USD
  store.ts        sessions and payments in ./.data (JSON files)
src/shared/     personas and types used by both sides
docs/           product brief, personas, scoring rubric, Mollie notes, demo script
```

Persona prompts and the judge rubric are read from `docs/PERSONAS.md` and `docs/SCORING.md`. Edit the docs to change how Colette talks or how the judge scores.

## 8. Docker (optional)

```sh
docker build -t table-heat .
docker run --rm -p 3000:3000 --env-file .env table-heat
```

Open <http://localhost:3000>.

## 9. Something is broken

| Symptom | Fix |
| --- | --- |
| Voice fails, server logs `401` | A shell `OPENAI_API_KEY` beats `.env`. Unset it (`unset OPENAI_API_KEY`, or `Remove-Item Env:OPENAI_API_KEY` in PowerShell) and restart |
| `ECONNREFUSED` / API never starts | Port 3000 is taken. Set `PORT=3001` in `.env`; the dev proxy follows it |
| No mic prompt | Use `localhost`, not your LAN IP. Check the lock icon in the address bar |
| Colette hears herself | Use a headset |
| "Today's demo budget is used up" | Spend cap reached. Tell the team lead; don't raise `SPEND_CAP_USD` yourself |
| Checkout says not configured | `MOLLIE_API_KEY` missing or not `test_` |
| Reset local state | Stop the server, delete `.data/` |

## Timeline (28 Nov, Europe/Paris)

Feature freeze **16:30** · submissions close **17:45**.
