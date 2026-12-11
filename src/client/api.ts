import type { Lang, LiveSummary, LiveTurnResult, Persona, TeaserVerdict, TranscriptLine, Verdict } from "../shared/personas.ts";

function visitorId(): string {
  try {
    let id = localStorage.getItem("th.visitor");
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem("th.visitor", id);
    }
    return id;
  } catch {
    // Private mode: per-tab id. Payment unlock then lasts for this tab only.
    return ((globalThis as { __thVisitor?: string }).__thVisitor ??= crypto.randomUUID());
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-visitor-id": visitorId(), ...(init?.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error((body as { error?: string }).error ?? res.statusText), { status: res.status, body });
  return body as T;
}

export interface AppConfig {
  personas: Persona[];
  unlocked: boolean;
  voice: boolean;
  budget: { spentUsd: number; capUsd: number; targetUsd: number; overTarget: boolean; blocked: boolean };
  maxSceneSeconds: number;
  maxTurns?: number;
  models?: { voice: string; coach: string; judge: string };
}

export interface SceneView {
  sceneId: string;
  personaId: string;
  lang: Lang;
  previousBest: number | null;
  live?: LiveSummary;
  transcript: TranscriptLine[];
  judgeError?: string;
  unlocked: boolean;
  verdict?: Verdict | TeaserVerdict;
}

export const api = {
  config: () => call<AppConfig>("/api/config"),
  startScene: (personaId: string, lang: Lang = "en") =>
    call<{ sceneId: string; clientSecret?: string; model: string; maxSeconds: number; error?: string }>("/api/scenes", {
      method: "POST",
      body: JSON.stringify({ personaId, lang }),
    }),
  liveTurn: (sceneId: string, actor: string, user: string): Promise<LiveTurnResult> =>
    call<LiveTurnResult>(`/api/scenes/${sceneId}/turn`, { method: "POST", body: JSON.stringify({ actor, user }) }),
  endScene: (sceneId: string, transcript: TranscriptLine[]) =>
    call<SceneView>(`/api/scenes/${sceneId}/end`, { method: "POST", body: JSON.stringify({ transcript }) }),
  scene: (sceneId: string) => call<SceneView>(`/api/scenes/${sceneId}`),
};

export const isFullVerdict = (v: Verdict | TeaserVerdict | undefined): v is Verdict =>
  Boolean(v && "what_worked" in v);
