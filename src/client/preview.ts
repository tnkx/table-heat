// ?preview=landing|table|report|debrief renders a screen with fixture data
// and no network calls. For design review only; never sent to the server.
import { PERSONAS, type Verdict } from "../shared/personas.ts";
import type { AppConfig, SceneView } from "./api.ts";
import { SCRIPTED_DEMO } from "./voice.ts";

export const PREVIEW = new URLSearchParams(location.search).get("preview") ?? undefined;
const unlocked = true;

const verdict: Verdict = {
  schema_version: 1,
  persona_id: "tatie_colette",
  signals: {
    composure: { score: 5, rationale: "Warm the whole way; no bite when she pushed." },
    staying_on_point: { score: 5, rationale: "Didn’t take the cousin-baby bait or explain your life." },
    boundary_held: { score: 5, rationale: "“Not getting into my plans” and “keeping that private.”" },
    humour: { score: 4, rationale: "The gratin and the sauce did the defusing." },
    de_escalation: { score: 5, rationale: "Acknowledged her care, then offered a toast." },
  },
  overall: { score: 92, rationale: "A kind, clear boundary and two ways back to the meal." },
  quote: "I am not getting into my plans at the table — pass the gratin?",
  teaser: "You named a limit and steered back to the food without snapping.",
  what_worked: [
    "You acknowledged her warmth without answering the question.",
    "The boundary was plain: plans stay off the table.",
    "You offered a way back — the gratin, then the sauce and a toast.",
  ],
  better_line: "I know you’re asking because you care. I’m keeping that private — shall we toast why we’re here?",
};

export const previewFixture = {
  config: {
    personas: PERSONAS,
    unlocked,
    voice: true,
    budget: { spentUsd: 0, capUsd: 45, targetUsd: 25, overTarget: false, blocked: false },
    maxSceneSeconds: 90,
    maxTurns: 10,
    models: { voice: "gpt-realtime-2.1-mini", coach: "gpt-6-luna", judge: "gpt-5.4-mini" },
  } satisfies AppConfig,
  teaser: {
    sceneId: "preview",
    personaId: "tatie_colette",
    transcript: SCRIPTED_DEMO,
    unlocked: false,
    verdict: {
      persona_id: verdict.persona_id,
      quote: verdict.quote,
      teaser: verdict.teaser,
      overall: { score: verdict.overall.score },
      signals: Object.fromEntries(Object.entries(verdict.signals).map(([k, v]) => [k, { score: v.score }])),
    },
  } as SceneView,
  full: { sceneId: "preview", personaId: "tatie_colette", transcript: SCRIPTED_DEMO, unlocked: true, verdict, previousBest: 78, live: { turns: 10, strikes: 1, stamps: { compliment: 3, boundary: 2, redirect: 3, question_back: 1, snap: 1 }, outcome: "lovely" } } as SceneView,
};
