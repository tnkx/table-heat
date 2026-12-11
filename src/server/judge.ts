// Server-side judge. Separate prompt and separate call from the actor.
// Uses the Responses API with a strict JSON schema (docs/SCORING.md).
// TODO(Saturday): try the Decisions API (POST /v1/decisions, gpt-6-luna) first
// if the key can call it, and normalise into the same Verdict shape.
import { JUDGE_PROMPT, LIVE_JUDGE_PROMPT } from "./prompts.ts";
import {
  MAX_STRIKES,
  MAX_TURNS,
  LOVELY_HEAT,
  SHARP_TONE,
  PERSONA_MOODS,
  STAMP_IDS,
  type Lang,
  type LiveSummary,
  type LiveTurnResult,
  type PersonaMood,
  type PersonaId,
  type StampId,
  type TranscriptLine,
  type Verdict,
} from "../shared/personas.ts";
import { reserve } from "./budget.ts";

export const JUDGE_MODEL = process.env.JUDGE_MODEL ?? "gpt-5.4-mini";
export const LIVE_JUDGE_MODEL = process.env.LIVE_JUDGE_MODEL ?? "gpt-6-luna";
const LIVE_FALLBACK_MODEL = process.env.LIVE_FALLBACK_MODEL ?? "gpt-5.4-mini";
const LIVE_TIMEOUT_MS = 6000;
const FREE_HINTS = 2;

const signal = {
  type: "object",
  additionalProperties: false,
  required: ["score", "rationale"],
  properties: {
    score: { type: "integer", minimum: 0, maximum: 5 },
    rationale: { type: "string" },
  },
};

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["signals", "overall", "quote", "teaser", "what_worked", "better_line"],
  properties: {
    signals: {
      type: "object",
      additionalProperties: false,
      required: ["composure", "staying_on_point", "boundary_held", "humour", "de_escalation"],
      properties: {
        composure: signal,
        staying_on_point: signal,
        boundary_held: signal,
        humour: signal,
        de_escalation: signal,
      },
    },
    overall: {
      type: "object",
      additionalProperties: false,
      required: ["score", "rationale"],
      properties: {
        score: { type: "integer", minimum: 0, maximum: 100 },
        rationale: { type: "string" },
      },
    },
    quote: { type: "string" },
    teaser: { type: "string" },
    what_worked: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 },
    better_line: { type: "string" },
  },
} as const;

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, Math.round(Number.isFinite(n) ? n : lo)));

// Remove quote marks only when they wrap the whole text, so an inner « … » stays balanced.
const QUOTE_PAIRS: Record<string, string> = { '"': '"', "“": "”", "'": "'", "‘": "’", "«": "»" };
export const stripQuotes = (text: string) => {
  let t = text.trim();
  for (let i = 0; i < 2; i++) {
    const close = QUOTE_PAIRS[t[0] ?? ""];
    if (!close || !t.endsWith(close) || t.length < 2) break;
    t = t.slice(1, -1).trim();
  }
  return t;
};

export function formatTranscript(personaName: string, lines: TranscriptLine[]) {
  return lines
    .map((l) => `${l.speaker === "actor" ? personaName : "User"}: ${l.text.trim()}`)
    .join("\n");
}

export async function judge(
  personaId: PersonaId,
  personaName: string,
  lines: TranscriptLine[],
  lang: Lang = "en",
): Promise<Verdict> {
  const transcript = formatTranscript(personaName, lines);
  const language = lang === "fr" ? "French" : "English";
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: JUDGE_MODEL,
      instructions: `${JUDGE_PROMPT}\n\nWrite teaser, all rationales, what_worked and better_line in ${language}. Copy the quote verbatim from one user line, in its original language, without adding quotation marks.`,
      input: `Scenario: ${personaName}\n\nTranscript:\n${transcript}`,
      max_output_tokens: 1200,
      text: { format: { type: "json_schema", name: "table_heat_verdict", strict: true, schema: SCHEMA } },
    }),
  });
  if (!res.ok) throw new Error(`judge ${res.status}`);
  const raw = JSON.parse(await responseText(res)) as RawVerdict;
  const verdict = normaliseVerdict(personaId, raw);
  const userLines = lines.filter((line) => line.speaker === "user");
  const quote = raw.quote.trim();
  // Preserve punctuation already present in the transcript, including quotation marks.
  if (quote && userLines.some((line) => line.text.includes(quote))) verdict.quote = quote;
  else if (!userLines.some((line) => line.text.includes(verdict.quote))) verdict.quote = "";
  return verdict;
}

async function responseText(res: Response): Promise<string> {
  const body = (await res.json()) as { output_text?: string; output?: { content?: { type: string; text?: string }[] }[] };
  const text =
    body.output_text ??
    body.output?.flatMap((o) => o.content ?? []).find((c) => c.type === "output_text")?.text;
  if (!text) throw new Error("judge returned no text");
  return text;
}

type RawVerdict = Omit<Verdict, "schema_version" | "persona_id">;

// Normalise and clamp: never trust a model to respect bounds.
export function normaliseVerdict(personaId: PersonaId, raw: RawVerdict): Verdict {
  const signals = Object.fromEntries(
    Object.entries(raw.signals).map(([k, v]) => [k, { score: clamp(v.score, 0, 5), rationale: v.rationale }]),
  ) as Verdict["signals"];
  return {
    schema_version: 1,
    persona_id: personaId,
    signals,
    overall: { score: clamp(raw.overall.score, 0, 100), rationale: raw.overall.rationale },
    quote: stripQuotes(raw.quote),
    teaser: raw.teaser,
    what_worked: raw.what_worked.slice(0, 4),
    better_line: raw.better_line,
  };
}

const LIVE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["heat", "tone", "mood", "why", "stamps", "chips", "hint"],
  properties: {
    heat: { type: "integer", minimum: 0, maximum: 100 },
    tone: { type: "integer", minimum: -100, maximum: 100 },
    mood: { type: "string", enum: [...PERSONA_MOODS] },
    why: { type: "string", pattern: "^\\S+(\\s+\\S+){0,21}$" },
    stamps: { type: "array", maxItems: 3, items: { type: "string", enum: [...STAMP_IDS] } },
    chips: { type: "array", maxItems: 3, items: { type: "string", pattern: "^[^\\r\\n]{1,20}$" } },
    hint: { type: "string", pattern: "^\\S+(\\s+\\S+){0,13}$" },
  },
} as const;

type LiveFeedback = { heat: number; tone: number; mood: PersonaMood; why: string; stamps: StampId[]; chips: string[]; hint: string };

export function normaliseLiveTurn(raw: LiveFeedback): LiveFeedback {
  return {
    heat: clamp(raw.heat, 0, 100),
    // −100 folded / caved … 0 warm and firm … +100 sharp / mean. Missing → neutral.
    tone: clamp(raw.tone ?? 0, -100, 100),
    mood: (PERSONA_MOODS as readonly string[]).includes(raw.mood) ? raw.mood : "neutral",
    why: stripQuotes(String(raw.why ?? "")).split(/\s+/).slice(0, 22).join(" "),
    stamps: [...new Set((Array.isArray(raw.stamps) ? raw.stamps : []).filter((s): s is StampId => (STAMP_IDS as readonly string[]).includes(s)))].slice(0, 3),
    chips: raw.chips
      .map((chip) => Array.from(chip.trim()).slice(0, 20).join("").trimEnd())
      .filter(Boolean)
      .slice(0, 3),
    hint: stripQuotes(stripQuotes(raw.hint).split(/\s+/).slice(0, 14).join(" ")),
  };
}

export function withHintAllowance(feedback: LiveFeedback, priorTurns: number, unlocked: boolean): LiveTurnResult {
  return {
    ...feedback,
    hint: unlocked || priorTurns < FREE_HINTS ? feedback.hint : null,
    hintsLeft: unlocked ? null : Math.max(0, FREE_HINTS - priorTurns - 1),
  };
}

async function requestLiveFeedback(model: string, input: string, useReasoning: boolean): Promise<LiveFeedback> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LIVE_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        ...(useReasoning ? { reasoning: { effort: "low" } } : {}),
        instructions: LIVE_JUDGE_PROMPT,
        input,
        max_output_tokens: 400,
        text: { format: { type: "json_schema", name: "table_heat_live_turn", strict: true, schema: LIVE_SCHEMA } },
      }),
    });
    if (!res.ok) throw new Error(`live judge ${res.status}`);
    const raw = JSON.parse(await responseText(res)) as LiveFeedback;
    if (!Number.isFinite(raw?.heat) || !Array.isArray(raw.chips) ||
        raw.chips.some((chip) => typeof chip !== "string") ||
        typeof raw.hint !== "string" || !stripQuotes(raw.hint)) {
      throw new Error("live judge returned invalid feedback");
    }
    return normaliseLiveTurn(raw);
  } finally {
    clearTimeout(timeout);
  }
}

export async function judgeLiveTurn(personaName: string, lang: Lang, actor: string, user: string): Promise<LiveFeedback | "budget"> {
  const input = JSON.stringify({ persona: personaName, lang, actor, user });
  try {
    return await requestLiveFeedback(LIVE_JUDGE_MODEL, input, true);
  } catch {
    if (!reserve("live")) return "budget";
    return requestLiveFeedback(LIVE_FALLBACK_MODEL, input, false);
  }
}

/** Strikes, stamp counts and outcome of the 10-turn game, derived from the stored live turns. */
/** Turn limit for a scene: env MAX_TURNS, default 10. */
export const SCENE_TURNS = Math.max(1, Number(process.env.MAX_TURNS ?? MAX_TURNS) || MAX_TURNS);

export function liveSummary(results: LiveTurnResult[], maxTurns = SCENE_TURNS): LiveSummary {
  const stamps: LiveSummary["stamps"] = {};
  let strikes = 0;
  let heat = 0;
  for (const r of results) {
    if ((r.tone ?? 0) >= SHARP_TONE) strikes++;
    heat += r.heat ?? 0;
    for (const s of r.stamps ?? []) stamps[s] = (stamps[s] ?? 0) + 1;
  }
  const avgHeat = results.length ? heat / results.length : 0;
  const outcome: LiveSummary["outcome"] =
    strikes >= MAX_STRIKES ? "spoiled"
    : results.length < maxTurns ? "ended"
    : strikes === 0 && avgHeat >= LOVELY_HEAT ? "lovely"
    : "survived";
  return { turns: results.length, strikes, stamps, outcome };
}
