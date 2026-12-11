# Table Heat

**Survive the relative who will not drop it.**

Table Heat is a voice app for practising hard conversations. You sit down at a holiday dinner with an AI relative who keeps asking the question you don't want to answer: *"So… still no real job?"*, *"When are you having kids?"*. You answer out loud. A live coach suggests your next move. Then a separate AI judge scores how well you held your line while staying kind.

You don't need to win the argument. You need to stay seated.

**▶ Live demo (click-through preview): [table-heat.vercel.app](https://table-heat.vercel.app/)**

**🎙 Live voice version: [table-heat.onrender.com](https://table-heat.onrender.com/)**: use Chrome and a headset, and allow the microphone. The first visit can take up to a minute to wake the server. See [About the live demo](#about-the-live-demo).

Built from zero in one day at the [Launch Day Hackathon](https://luma.com/fg1lny5k), Paris, 28 November 2026.

![The table: a live conversation with Mamie Jeanne](docs/screenshots/2-table.png)

## The problem

Everyone knows the moment: a relative asks the same loaded question for the third time, and you either fold or snap. People rehearse job interviews and sales calls, but nobody rehearses the dinner table. The same skill (a warm boundary, a redirect, a joke) also gets you through a refund request, a subscription cancellation or a deposit dispute.

## What it does

| Screen | What happens |
| --- | --- |
| **Landing** | Pick who you sit down with: Mamie Jeanne, Papi Gérard, Oncle Marc, Maman Sylvie or Cousin Léa. "Hard Call" scenarios (refund, cancellation, deposit) use the same engine with a customer-service agent, retention agent or landlord. |
| **The table** | A real-time voice conversation (about 45 seconds, 10 turns). The relative reacts to your tone: their avatar changes mood, a tone meter goes from *Folding* to *Warm & firm* to *Too sharp*, and stamps appear when you compliment, redirect, set a boundary or ask a question back. A coach whispers one hint. Three sharp answers and the dinner is spoiled. |
| **Report** | A separate model, which never took part in the conversation, scores the transcript against a fixed rubric: composure, staying on point, boundary held, humour and de-escalation. |
| **Debrief** | What worked, one better line you could have said, and the moment that mattered, quoted from your own conversation. |

English and French, switchable at any time.

| Landing | Report | Debrief |
| --- | --- | --- |
| ![Landing](docs/screenshots/1-landing.png) | ![Report](docs/screenshots/3-report.png) | ![Debrief](docs/screenshots/4-debrief.png) |

## How it's built

- **Actor:** the server mints a short-lived OpenAI Realtime client secret, and the browser talks to the model directly over WebRTC. The API key never reaches the browser.
- **Live coach:** after each turn, the server classifies your reply (compliment, boundary, redirect, question back, snap) and moves the tone meter and the relative's mood.
- **Judge:** after the scene, a different model scores the transcript against the rubric in [docs/SCORING.md](docs/SCORING.md). Separating the actor from the judge keeps the relative in character and keeps the score honest.
- **Personas as data:** each relative's voice, opening line, escalation and "soft landing" live in [docs/PERSONAS.md](docs/PERSONAS.md), which the server reads at runtime as its single source of truth.
- **Spend guard:** every scene and judge call reserves its estimated cost first, and new scenes are refused once a cap is reached. That made it safe to put on stage.
- **Stack:** React + Vite on the client, Hono on Node 22 on the server, TypeScript throughout, tests with Vitest, and a single Docker image (`GET /healthz`).

## About the live demo

There are two hosted versions:

- **[table-heat.vercel.app](https://table-heat.vercel.app/)** is **preview mode**: the real interface with scripted fixture data, so you can click through every screen without a microphone.
- **[table-heat.onrender.com](https://table-heat.onrender.com/)** runs the full app with live voice, behind a spending cap. It's on a free server that sleeps when idle, so the first load can take up to a minute.

Useful preview links:

- [`?preview=landing`](https://table-heat.vercel.app/?preview=landing): the scenario picker
- [`?preview=table`](https://table-heat.vercel.app/?preview=table): a conversation in progress
- [`?preview=report`](https://table-heat.vercel.app/?preview=report): the judge's scores
- [`?preview=debrief`](https://table-heat.vercel.app/?preview=debrief): the full debrief

## Run it locally (full voice)

Needs Node 22+, an OpenAI API key and a headset.

```sh
git clone https://github.com/tnkx/table-heat.git
cd table-heat
cp .env.example .env      # add your own OPENAI_API_KEY
npm ci
npm run dev               # UI http://localhost:5173, API http://localhost:3000
```

Other commands: `npm run typecheck`, `npm test`, `npm run build && npm start`.

## Team and credits

Table Heat was built as a team at the Launch Day Hackathon in Paris. The original repository is [serrnovik/table-heat](https://github.com/serrnovik/table-heat), started by Sergey Novikov and released under the MIT license. This repository is the **free edition**: a copy with payments removed, so every relative and the full debrief are open. The original [LICENSE](LICENSE) is kept unchanged.

Team member: Tatiana ([@tnkx](https://github.com/tnkx)).

More detail: [product brief](docs/PRODUCT.md) · [personas](docs/PERSONAS.md) · [scoring](docs/SCORING.md) · [demo script](docs/DEMO.md) · [original README](docs/ORIGINAL-README.md)
