# Table Heat — product

## Pitch

Christmas is coming, and so is the relative who will not drop it. You do not need to win the argument. You need to stay seated.

**Table Heat** is a from-zero B2C voice app: you sit down to a light holiday-dinner debate with an AI relative, and a separate judge scores how you held your ground. The hero is **Tatie Colette** — warm, smiling, convinced she is being kind, and she will not drop “so when are you having kids?”

The free run is about 45 seconds and ends on a teaser (live rubric chips + a hint of the score). A **Mollie test-mode** one-off unlocks the full debrief and the rest of the family, with refund, cancellation, and deposit calls visible on the same scenario picker under a **Hard Call** heading.

It should feel like a fun debate, not coaching and not a fight. No party politics.

**Who pays:** the adult going home next month. A one-off for the full debrief and more relatives is a natural digital purchase, right when the trip is being planned.

**Saturday story:** this repo did not exist this morning. Qualifiel / Kulissa is scoring know-how only — not the product on stage.

## Positioning names

| Name | Use |
| --- | --- |
| **Table Heat** | Launch name. Short, festive, sounds like a debate rather than a coach. |
| **Hard Call** | Optional umbrella on the scenario picker, so refund / cancellation / deposit do not feel bolted on. |
| Stay Seated | Unused unless you prefer it as a tagline: the win is composure, not winning the argument. |

Tagline options: “Survive the relative who will not drop it.” / “You don’t need to win the argument. You need to stay seated.”

## User flow

One happy path. Build this exactly. Times are approximate.

1. **Landing.** Holiday hook, one primary button: start the free dinner with Tatie Colette. Visible scenario picker: Colette is free; Marc, Sylvie, Léa, and the extra Hard Calls appear locked or labelled “unlock after this scene.” A line that this was shipped 28 Nov 2026. Payments will be Mollie test mode — say so near the Pay button, not buried.
2. **Mic permission.** If denied, a clear state: the demo cannot start without a mic; how to allow it; a fallback (turn-based / upload or record-then-score) if you already built one.
3. **The table (free, ~45–60 s).** Colette greets and opens with the kids question. Live transcript. User speaks with a headset. Colette escalates if they dodge, never turns mean, never goes political, never drops it on her own. A visible timer or gentle end around 45–60 seconds is enough for the stage demo.
4. **Chips + teaser report.** The server judge fills composure, staying on point, boundary held, humour, de-escalation, plus an overall score. Free path may show chips and a teaser (overall or a partial reveal). Quote teaser is fine; the written debrief stays locked.
5. **Pay.** Button: unlock the full debrief and more relatives. Description shown to Mollie: `Table Heat — full debrief and more relatives`. Redirect to Mollie-hosted test checkout. User picks a test status (see `MOLLIE.md`).
6. **Return.**
   - `paid` → session marked unlocked. Full debrief (what worked, one better line, a quoted moment) and the rest of the picker.
   - `canceled` / `failed` / expired → no unlock, a calm retry. Never grant access from the redirect alone; confirm via webhook or a server-side fetch of the payment.
7. **Unlocked picker.** Start Marc, Sylvie, or Léa (can be thinner prompts). Extra Hard Call items (refund, cancellation, deposit) may be stubs: label + short prompt + same judge. Same scoring rubric.

Session-drop mid-call: a recoverable state, not a blank screen. Do not lose the transcript if you already have it; still run the judge if there is enough speech.

## Screens

Keep the UI tight enough to demo on a laptop in a noisy hall.

### Landing

- Name + tagline.
- One sentence of what happens: you talk, she doesn’t drop it, you get scored.
- Primary CTA: “Sit down with Tatie Colette” (or equivalent).
- Scenario picker (secondary): four relatives + three Hard Call extras, with lock state.
- Footer: shipped date, Mollie test mode, public repo.

### Table (live session)

- Persona name and a one-line tone reminder (“warm, will not drop it”).
- Start / stop.
- Live transcript (user + relative).
- Optional live chips as judge deltas arrive.
- Mic-denied and reconnect / dropped-session treatments.
- End-scene control so the stage demo can cut to scores on cue.

### Teaser report (free)

- The five signal chips + overall (or a partial teaser if you want pay to reveal the number — chips alone are enough).
- One locked panel: “Full debrief — what worked, a better line, the moment that mattered.”
- Pay CTA.

### Checkout

- You do not host card fields. Redirect to Mollie. On return, a short “checking payment…” state, then unlocked or retry.

### Full debrief (paid)

- What worked (2–4 short bullets).
- One better line the user could have used, in their language, in the same tone as the table.
- The quoted moment from the transcript.
- The same chips, now fully labelled.
- Button back to the picker.

### Picker (post-pay)

- Colette (replay), Marc, Sylvie, Léa unlocked.
- Refund, cancellation, deposit visible. If stubbed, say so lightly (“short version”) rather than looking broken.

## Product rules

- Humour is a bonus, not a requirement to pass.
- The win is staying seated: composure + a named boundary + a way back to the meal, not “winning” the debate.
- English is the rehearsed Saturday demo language. If the user clearly speaks French, the relative may follow; do not mix randomly mid-sentence.
- Do not mention Kulissa, Qualifiel, or sales training in the product UI.
