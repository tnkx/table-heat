# Table Heat

**Survive the relative who will not drop it.**

A voice app for a light holiday-dinner debate. You sit down with Tatie Colette — warm, smiling, and she will not drop “so when are you having kids?” — and a separate judge scores how you stayed seated. Everything is free in this edition: the full debrief, the whole family and the hard calls (refund, cancellation, deposit).

Built from zero at [Launch Day Hackathon](https://luma.com/fg1lny5k), Paris, 28 November 2026.

**Free edition:** a copy of the original [serrnovik/table-heat](https://github.com/serrnovik/table-heat) (MIT) with payments removed.

Product brief and rules for contributors are in [AGENTS.md](./AGENTS.md) and [docs/](./docs).

**New to the team? Start with [docs/TEAM-101.md](./docs/TEAM-101.md).**

## Run it locally

Needs Node 22+.

```sh
cp .env.example .env      # fill in your own OPENAI_API_KEY
npm ci
npm run dev               # UI http://localhost:5173, API http://localhost:3000
```

Without keys the UI still runs; voice and checkout show as unavailable.
Variables already set in your shell win over `.env`. If voice fails with a 401, check for a stray `OPENAI_API_KEY` in your environment.
If port 3000 is taken, set `PORT` in `.env`; the dev proxy follows it.
Preview single screens with `?preview=landing|table|report|debrief`.

Other commands: `npm run typecheck`, `npm test`, `npm run build && npm start` (serves UI and API on `$PORT`).

## Docker

```sh
docker build -t table-heat .
docker run --rm -p 3000:3000 --env-file .env table-heat
curl http://localhost:3000/healthz
```

Keys are injected at runtime only. Never bake them into the image or commit `.env`.
The microphone needs a secure context (https or localhost).

## How it works

- **Actor:** the server mints a short-lived OpenAI Realtime client secret; the browser talks to the model over WebRTC. Your API key never reaches the browser.
- **Judge:** after the scene, the server scores the transcript with a separate model against a fixed rubric ([docs/SCORING.md](./docs/SCORING.md)). Everyone gets the full debrief.
- **Spend guard:** every scene and judge call reserves its estimated cost first; new scenes are refused at `SPEND_CAP_USD`.

Feature freeze 16:30 Europe/Paris; submissions close 17:45 Europe/Paris.
