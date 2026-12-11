// Table Heat server: UI + API in one process, HTTP on 0.0.0.0:$PORT.
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { PERSONAS, personaById, type Lang, type TeaserVerdict, type TranscriptLine } from "../shared/personas.ts";
import { store } from "./store.ts";
import * as budget from "./budget.ts";
import { judge, JUDGE_MODEL, judgeLiveTurn, LIVE_JUDGE_MODEL, liveSummary, SCENE_TURNS, withHintAllowance } from "./judge.ts";
import { mintClientSecret, REALTIME_MODEL } from "./realtime.ts";

const app = new Hono();
const port = Number(process.env.PORT ?? 3000);
const liveInFlight = new Set<string>();

// Free edition: no payments, every relative and every hint is open to everyone.
const isUnlocked = (_visitorId?: string) => true;

const visitorOf = (h: string | undefined) => (h && /^[A-Za-z0-9-]{8,64}$/.test(h) ? h : undefined);

app.get("/healthz", (c) => c.text("ok"));

app.get("/api/config", (c) => {
  const visitorId = visitorOf(c.req.header("x-visitor-id"));
  return c.json({
    personas: PERSONAS,
    unlocked: true,
    voice: Boolean(process.env.OPENAI_API_KEY),
    budget: budget.status(),
    maxSceneSeconds: budget.MAX_SCENE_SECONDS,
    maxTurns: SCENE_TURNS,
    models: { voice: REALTIME_MODEL, coach: LIVE_JUDGE_MODEL, judge: JUDGE_MODEL },
  });
});

// Start a scene: create the record, check lock + budget, mint a realtime secret.
app.post("/api/scenes", async (c) => {
  const visitorId = visitorOf(c.req.header("x-visitor-id"));
  if (!visitorId) return c.json({ error: "missing visitor" }, 400);
  const body = await c.req.json<{ personaId?: string; lang?: Lang }>().catch(() => null);
  if (!body || (body.lang !== undefined && body.lang !== "en" && body.lang !== "fr")) {
    return c.json({ error: "invalid scene" }, 400);
  }
  const { personaId, lang = "en" } = body;
  if (typeof personaId !== "string") return c.json({ error: "unknown persona" }, 404);
  const persona = personaById(personaId);
  if (!persona) return c.json({ error: "unknown persona" }, 404);
  if (!persona.free && !isUnlocked(visitorId)) return c.json({ error: "locked" }, 402);
  if (!process.env.OPENAI_API_KEY) return c.json({ error: "voice_unavailable" }, 503);
  if (!budget.reserve("realtime")) return c.json({ error: "budget", budget: budget.status() }, 429);

  const scene = store.createScene(visitorId, persona.id, lang);
  try {
    const secret = await mintClientSecret(persona, lang);
    return c.json({ sceneId: scene.id, clientSecret: secret.value, model: REALTIME_MODEL, maxSeconds: budget.MAX_SCENE_SECONDS });
  } catch (e) {
    console.error(e);
    return c.json({ sceneId: scene.id, error: "voice_unavailable" }, 503);
  }
});

app.post("/api/scenes/:id/turn", async (c) => {
  const scene = store.getScene(c.req.param("id"));
  const visitorId = visitorOf(c.req.header("x-visitor-id"));
  if (!scene || scene.visitorId !== visitorId) return c.json({ error: "not found" }, 404);
  if (liveInFlight.has(scene.id)) return c.json({ error: "busy" }, 409);

  const body = await c.req.json<{ actor?: string; user?: string }>().catch(() => null);
  if (typeof body?.actor !== "string" || typeof body.user !== "string" || !body.user.trim()) {
    return c.json({ error: "invalid turn" }, 400);
  }
  const actor = Array.from(body.actor.trim()).slice(0, 600).join("").trimEnd();
  const user = Array.from(body.user.trim()).slice(0, 600).join("").trimEnd();
  if (liveInFlight.has(scene.id)) return c.json({ error: "busy" }, 409);
  if (!budget.reserve("live")) return c.json({ error: "budget" }, 429);

  liveInFlight.add(scene.id);
  try {
    const persona = personaById(scene.personaId)!;
    const feedback = await judgeLiveTurn(persona.name, scene.lang, actor, user).catch(() => null);
    if (feedback === "budget") return c.json({ error: "budget" }, 429);
    if (!feedback) return c.json({ error: "live_unavailable" }, 503);

    const result = withHintAllowance(feedback, scene.liveTurns.length, isUnlocked(visitorId));
    store.updateScene(scene.id, { liveTurns: [...scene.liveTurns, { actor, user, result }] });
    return c.json(result);
  } finally {
    liveInFlight.delete(scene.id);
  }
});

// End a scene: client posts the transcript it saw; the SERVER judges.
// Any client-supplied scores are ignored by construction (we only read `transcript`).
app.post("/api/scenes/:id/end", async (c) => {
  const scene = store.getScene(c.req.param("id"));
  const visitorId = visitorOf(c.req.header("x-visitor-id"));
  if (!scene || scene.visitorId !== visitorId) return c.json({ error: "not found" }, 404);
  if (scene.verdict) return c.json(view(scene.id, visitorId));

  const body = await c.req.json<{ transcript?: TranscriptLine[] }>();
  const transcript = (body.transcript ?? [])
    .filter((l) => (l.speaker === "user" || l.speaker === "actor") && typeof l.text === "string")
    .map((l) => ({ speaker: l.speaker, text: l.text.slice(0, 1000) }))
    .slice(0, 80);
  store.updateScene(scene.id, { transcript, endedAt: new Date().toISOString() });

  const userWords = transcript.filter((l) => l.speaker === "user").map((l) => l.text).join(" ").split(/\s+/).filter(Boolean).length;
  if (userWords < 4) {
    store.updateScene(scene.id, { judgeError: "too_short" });
    return c.json(view(scene.id, visitorId));
  }
  if (!budget.reserve("judge")) return c.json({ error: "budget" }, 429);
  try {
    const persona = personaById(scene.personaId)!;
    const verdict = await judge(scene.personaId, persona.name, transcript, scene.lang);
    store.updateScene(scene.id, { verdict });
  } catch (e) {
    console.error(e);
    store.updateScene(scene.id, { judgeError: "judge_failed" });
  }
  return c.json(view(scene.id, visitorId));
});

app.get("/api/scenes/:id", (c) => {
  const visitorId = visitorOf(c.req.header("x-visitor-id"));
  const scene = store.getScene(c.req.param("id"));
  if (!scene || scene.visitorId !== visitorId) return c.json({ error: "not found" }, 404);
  return c.json(view(scene.id, visitorId));
});

/** Free path gets scores + quote + teaser. Debrief fields only when unlocked. */
function view(sceneId: string, visitorId: string) {
  const s = store.getScene(sceneId)!;
  const unlocked = isUnlocked(visitorId);
  const v = s.verdict;
  const teaser: TeaserVerdict | undefined = v && {
    persona_id: v.persona_id,
    quote: v.quote,
    teaser: v.teaser,
    overall: { score: v.overall.score },
    signals: Object.fromEntries(Object.entries(v.signals).map(([k, x]) => [k, { score: x.score }])) as TeaserVerdict["signals"],
  };
  return {
    sceneId: s.id,
    personaId: s.personaId,
    lang: s.lang,
    previousBest: store.previousBest(s),
    live: liveSummary(s.liveTurns.map((t) => t.result)),
    transcript: s.transcript,
    judgeError: s.judgeError,
    unlocked,
    verdict: unlocked ? v : teaser,
  };
}

// Static UI -------------------------------------------------------------
app.use("/*", serveStatic({ root: "./dist/public" }));
// Missing images must 404, never fall back to the SPA page (a CDN would cache HTML at an image URL).
const missingAsset = (c: { header: (k: string, v: string) => void; text: (t: string, s: 404) => Response }) => {
  c.header("Cache-Control", "no-store");
  return c.text("not found", 404);
};
app.get("/avatars/*", (c) => missingAsset(c));
app.get("/brand/*", (c) => missingAsset(c));
app.get("*", serveStatic({ path: "./dist/public/index.html" }));

serve({ fetch: app.fetch, port, hostname: "0.0.0.0" }, () =>
  console.log(`table-heat listening on 0.0.0.0:${port}`),
);
