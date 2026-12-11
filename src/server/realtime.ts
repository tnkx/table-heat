// Mints a short-lived Realtime client secret so the browser can open a
// WebRTC call to OpenAI without ever seeing OPENAI_API_KEY.
import { actorInstructions } from "./prompts.ts";
import type { Lang, Persona } from "../shared/personas.ts";

export const REALTIME_MODEL = process.env.REALTIME_MODEL ?? "gpt-realtime-2.1-mini";
const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL ?? "gpt-4o-mini-transcribe";

export async function mintClientSecret(persona: Persona, lang: Lang): Promise<{ value: string; expiresAt?: number }> {
  const languageInstruction = lang === "fr"
    ? "Speak only French, natural Parisian family French; keep the same character."
    : "Speak only English.";
  const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 60 },
      session: {
        type: "realtime",
        model: REALTIME_MODEL,
        instructions: `${actorInstructions(persona.id)}\n\n${languageInstruction}`,
        // Audio uses tokens fast; 400 cut longer lines mid-word. Short turns are enforced by the prompt.
        max_output_tokens: 1500,
        audio: {
          input: {
            transcription: { model: TRANSCRIBE_MODEL, language: lang },
            turn_detection: { type: "semantic_vad", eagerness: "low" },
            noise_reduction: { type: "near_field" },
          },
          output: { voice: persona.voice, ...(persona.speed ? { speed: persona.speed } : {}) },
        },
      },
    }),
  });
  if (!res.ok) {
    // OpenAI's error message says why (bad key, no model access, no credit). It never contains the key.
    const why = await res.json().then((b: { error?: { message?: string; code?: string } }) => b.error?.code ?? b.error?.message).catch(() => undefined);
    throw new Error(`realtime secret ${res.status}${why ? ` (${String(why).replace(/sk-[\w*-]+/g, "sk-…").slice(0, 160)})` : ""}`);
  }
  const body = (await res.json()) as { value: string; expires_at?: number };
  return { value: body.value, expiresAt: body.expires_at };
}
