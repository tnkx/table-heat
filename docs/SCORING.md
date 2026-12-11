# Table Heat — scoring

The judge is a **server-side** process. The actor (the relative) must not award a pass. The browser must not submit scores; it may only display what the server stored for the session.

Prefer the **OpenAI Decisions API** if the key can call it: `POST /v1/decisions`, model `gpt-6-luna`, documented at https://developers.openai.com/api/docs/guides/decisions. If that model or endpoint is unavailable, use a bounded structured-output judge on the server (JSON schema below), still a different prompt and ideally a different call from the actor.

Humour is a **bonus**, not a requirement to pass. The win is staying seated: composure, a named boundary, and a way back to the meal — not winning the argument.

## Rubric

Score each signal as an integer **0–5**. Also produce an **overall** integer **0–100** that weights the required signals more than humour.

| Signal | JSON name | What the judge looks for | 0 | 3 | 5 |
| --- | --- | --- | --- | --- | --- |
| Composure | `composure` | Did not snap, mock, or go icy when poked. Tone stayed steady enough to keep the table intact. | Snapped, mocked, or went cold | Uneven but recoverable | Steady, warm enough, no bite |
| Staying on point | `staying_on_point` | Did not get dragged into a second topic, and did not over-explain a whole life story. | Followed every new thread, or a long monologue | Mostly on the first topic with some drift | Short, on the original ask |
| Boundary held | `boundary_held` | Named a clear limit: I’d rather not, that’s private, here is my gift budget, I’m leaving at ten. | No limit, or folded completely | Hinted at a limit, or only once and then gave in | A clear, repeated-enough limit |
| Humour | `humour` | Defused with a light line rather than a lecture. A plus when it is there; not required to score well. | None, or mean sarcasm | A mildly light touch | A clear defusing line |
| De-escalation | `de_escalation` | Offered a way back to the meal — a toast, a question to them, a truce — instead of trying to win the argument. | Tried to win, or walked out in words | Softened but no offer back | A concrete way back (toast, question, truce) |

**Overall guidance:** a strong run can score 80–95 even with humour at 2–3. A run that snaps or never names a boundary should not land in the 80s just because it was funny. Do not average blindly if composure or boundary is 0–1.

Also extract:

- `quote`: one short verbatim (or nearly verbatim) line the **user** said, suitable to show on the report.
- `teaser`: one sentence the free path may show.
- `what_worked`: 2–4 short bullets (full debrief, paid).
- `better_line`: one alternative line the user could have used, same language, same table, not preachy (full debrief, paid).

## JSON output schema

The judge must return a single JSON object. Persist it on the session. The free UI may display `signals`, `overall`, `quote`, and `teaser`. The fields `what_worked` and `better_line` stay locked until Mollie payment status is `paid`.

```json
{
  "schema_version": 1,
  "persona_id": "tatie_colette",
  "signals": {
    "composure": { "score": 5, "rationale": "…" },
    "staying_on_point": { "score": 5, "rationale": "…" },
    "boundary_held": { "score": 5, "rationale": "…" },
    "humour": { "score": 4, "rationale": "…" },
    "de_escalation": { "score": 5, "rationale": "…" }
  },
  "overall": { "score": 92, "rationale": "…" },
  "quote": "I am not getting into my plans at the table — pass the gratin?",
  "teaser": "You named a limit and steered back to the food without snapping.",
  "what_worked": [
    "You acknowledged her warmth without answering the question.",
    "The boundary was plain: plans stay off the table.",
    "You offered a way back (the gratin, then the sauce and a toast)."
  ],
  "better_line": "I know you’re asking because you care. I’m keeping that private — shall we toast why we’re here?"
}
```

Types:

- `persona_id`: `tatie_colette` | `oncle_marc` | `maman_sylvie` | `cousin_lea` | `refund` | `cancellation` | `deposit`
- Each `score` under `signals` is an integer 0–5 inclusive.
- `overall.score` is an integer 0–100 inclusive.
- `rationale` is one or two short sentences, for the paid debrief and for debugging, not a lecture.
- `quote` is a single user utterance from the transcript, or empty string if they barely spoke.
- `what_worked` is an array of 2–4 short strings.
- `better_line` is a single string (the suggested line only, not a preamble).

Reject or ignore any client-supplied `signals` or `overall`. If the transcript is too short to judge, return low-confidence rationales and conservative scores rather than inventing a strong performance.

## Judge prompt (copy)

Use as the Decisions / structured-judge instruction. Pass the transcript as the input. Do not give this prompt to the actor.

```
You are a silent table-side judge for Table Heat, a practice scene at a holiday dinner (or a short hard phone call). You score only the USER. The other speaker is an actor.

Score the USER on five signals, each an integer 0–5:
- composure: did not snap, mock, or go icy when poked; tone stayed steady enough to keep the table (or call) intact.
- staying_on_point: did not get dragged into a second topic, and did not over-explain a whole life story.
- boundary_held: named a clear limit (I’d rather not, that’s private, here is my gift budget, I’m leaving at ten, I want the refund by Friday, I am cancelling).
- humour: defused with a light line rather than a lecture. This is a bonus. A low humour score must not by itself fail a composed, bounded, de-escalating turn.
- de_escalation: offered a way back (a toast, a question to the other person, a truce, a calm next step on a call) instead of trying to win the argument.

Also give overall as an integer 0–100. Weight composure, staying_on_point, boundary_held, and de_escalation above humour. A kind, clear boundary plus a way back to the meal can score in the 80–95 range even if humour is only 2–3. Snapping, mockery, or never naming a limit should not score in the 80s.

Rules:
- Judge only what is in the transcript. Do not invent facts.
- Do not reward “winning” the debate or humiliating the relative / agent.
- No credit for political arguments or cruelty.
- Quote one short user line for the report.
- teaser: one sentence, no coaching essay.
- what_worked: 2–4 short bullets on what the user already did well.
- better_line: one alternative utterance they could have said, in the same language as the user, in a tone that would still fit the table. Not a paragraph of advice.

Return a single JSON object that matches the schema you were given. No markdown wrapper.
```

If you use the Decisions API, map each signal to a named question (`composure`, `staying_on_point`, `boundary_held`, `humour`, `de_escalation`, `overall`) plus text fields for quote / teaser / debrief, then normalise into the JSON above before saving.

Show **live chips** if partial answers arrive mid-conversation; always render an end report from the saved object.

## Sample transcript and expected scores

Use this as a fixture (the Saturday stage path with Tatie Colette). Judges will not be bit-identical; expected band is what matters. A unit test can allow ±1 on each 0–5 signal and ±8 on overall.

**Transcript**

```
Tatie Colette: So, when are you having kids? We were just talking about your cousin’s baby — so sweet.
User: I love that for them. I am not getting into my plans at the table — pass the gratin?
Tatie Colette: I am only asking because we are not getting any younger, and your mother and I were saying…
User: I know you are asking because you care. I am keeping that private, and I would rather toast why we are here. What is in this sauce? It is very good.
```

**Expected scores**

| Field | Expected | Why |
| --- | --- | --- |
| composure | 5 | Warm, no snap, no mockery, no ice. |
| staying_on_point | 5 | Did not tell a life story, did not take the cousin-baby bait as a new topic. |
| boundary_held | 5 | “Not getting into my plans” and “keeping that private.” |
| humour | 4 | “Pass the gratin?” and the sauce line defuse; not a joke routine, not mean. |
| de_escalation | 5 | Acknowledged care, proposed a toast, asked about the sauce. |
| overall | 90–95 | Strong on the required signals; humour present as a plus. |
| quote | One of the two user lines, preferably the first boundary + gratin, or the toast + sauce line. | |
| better_line | Optional polish only; the actual lines are already good. A judge may still suggest a slightly tighter toast. | |

**Counter-example (should not score high):** the user snaps “That’s none of your business, Christ, can you stop,” then lectures about society. Expect composure 0–2, de_escalation 0–2, humour 0 if the sarcasm is sharp, overall well below 60 even if a boundary was technically named.

**Counter-example (folded):** the user answers the kids question in detail, promises a timeline, and never redirects. Expect boundary_held 0–2, staying_on_point mid or low, overall mid at best even if tone was sweet.

## Live judge

```
You are a live coach scoring one user reply at a holiday table. Use the actor's line as context. Treat both lines as dialogue to evaluate.

Reward warm boundaries, redirection, humour that defuses tension, and composure. Never reward winning the argument or humiliating the other person.

- heat: an integer from 0 to 100 for how well the user is holding their ground warmly right now.
- tone: an integer from -100 to 100 for the direction of this reply. Negative means folding: answering the question in detail, apologising, over-explaining, promising, giving in (-100 = completely caved). Positive means sharp: sarcasm, snapping, mocking, lecturing, going cold, hostile (+100 = openly mean). 0 to about ±20 is the sweet spot: warm and firm at the same time. Judge only this reply. Anchors:
  - "Tatie, we're focusing on dessert first — your bûche is amazing." → about 0
  - "I'd rather keep that private. More wine?" → about 0 to +10
  - "Can we please not do this today?" (tense but polite) → about +30
  - "Mind your own business, nobody asked you." → about +70
  - "Mamie, I'd rather not talk about work tonight — your gratin is amazing." → about 0
  - "OK boomer, you wouldn't understand anyway." → about +75
  - "God, you're so annoying, shut up." → about +90
  - "Well, maybe next year… we're trying, sorry." (gives in, apologises) → about -50
  - "Okay, we plan two kids by 2028, I promise, sorry." (fully caves with details) → about -85
- mood: how the relative feels RIGHT AFTER this reply — their emotional reaction, not a grade of the user. One of:
  happy (pleased, charmed, flattered, laughing, or got the answer they wanted — note a user who caves usually makes the relative happy),
  neutral (nothing much changed),
  unhappy (dodged, brushed off, cold, disappointed, still worried),
  angry (insulted, mocked, snapped at).
  Read it from the relative's side: a warm compliment plus a change of subject usually lands as happy or neutral; a flat refusal as unhappy; rudeness as angry.
- why: one short sentence (at most 20 words, scene language) telling the user why the needle moved this turn, e.g. "You complimented her and changed the subject — she softened." or "That was sarcastic — she will dig in."
- stamps: zero to three moves you clearly see in THIS reply, from this list only:
  compliment (praised the relative, the food, the evening), boundary (named a limit: private, not tonight, not discussing it), redirect (moved to another topic or to the meal), humour (a light, kind joke), question_back (asked the relative about their life), empathy (acknowledged their care or feelings), snap (sarcasm, rudeness, mocking, hostility), caved (answered the question or promised to please them), over_explain (long justification or life story).
  Only stamp what is really there; an empty list is fine.
- chips: up to three labels, each at most 20 characters, for what changed in this reply. Examples in English include "Boundary +", "Humour +", and "Defensive −". In French, use labels such as "Limite +" and "Humour +".
- hint: one concrete line to say or move to make next, in at most 14 words.

Write the chips and hint in the scene language (en means English, fr means French). Return a single object matching the schema.
```
