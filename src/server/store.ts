// Tiny JSON-file store. Good enough for one pod on demo day.
// Visitor = anonymous browser id (localStorage). Payment unlocks a visitor.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import type { Lang, LiveTurnResult, PersonaId, TranscriptLine, Verdict } from "../shared/personas.ts";

const dataDir = process.env.DATA_DIR ?? join(process.cwd(), ".data");
const file = join(dataDir, "store.json");

export interface SceneRecord {
  id: string;
  visitorId: string;
  personaId: PersonaId;
  lang: Lang;
  startedAt: string;
  endedAt?: string;
  transcript: TranscriptLine[];
  liveTurns: { actor: string; user: string; result: LiveTurnResult }[];
  verdict?: Verdict;
  judgeError?: string;
}

export interface PaymentRecord {
  id: string; // Mollie tr_…
  visitorId: string;
  sceneId?: string;
  status: string;
  updatedAt: string;
  createdAt?: string;
  amountEur?: string;
  /** Set by the test-mode reset: this payment no longer unlocks anything. */
  reset?: boolean;
}

export interface AccountView {
  plan: "free" | "full_family";
  unlockedAt: string | null;
  payments: Omit<PaymentRecord, "visitorId">[];
  scenesPlayed: number;
  bestByPersona: Record<string, number>;
  /** Newest first: one row per conversation, linkable as /scene/<id>. */
  history: { id: string; personaId: PersonaId; lang: Lang; startedAt: string; userTurns: number; score: number | null; liveTurns: LiveTurnResult[] }[];
}

interface Db {
  scenes: Record<string, SceneRecord>;
  payments: Record<string, PaymentRecord>;
  unlocked: Record<string, string>; // visitorId -> payment id
}

function load(): Db {
  try {
    const stored = JSON.parse(readFileSync(file, "utf8")) as Db;
    for (const scene of Object.values(stored.scenes)) {
      scene.lang ??= "en";
      scene.liveTurns ??= [];
    }
    return stored;
  } catch {
    return { scenes: {}, payments: {}, unlocked: {} };
  }
}

const db = load();

function save() {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, JSON.stringify(db));
}

export const store = {
  createScene(visitorId: string, personaId: PersonaId, lang: Lang): SceneRecord {
    const scene: SceneRecord = {
      id: randomUUID(),
      visitorId,
      personaId,
      lang,
      startedAt: new Date().toISOString(),
      transcript: [],
      liveTurns: [],
    };
    db.scenes[scene.id] = scene;
    save();
    return scene;
  },
  getScene: (id: string) => db.scenes[id],
  previousBest(scene: SceneRecord): number | null {
    let best: number | null = null;
    for (const earlier of Object.values(db.scenes)) {
      if (earlier.id === scene.id) break;
      if (earlier.visitorId === scene.visitorId && earlier.personaId === scene.personaId && earlier.verdict) {
        best = Math.max(best ?? 0, earlier.verdict.overall.score);
      }
    }
    return best;
  },
  updateScene(id: string, patch: Partial<SceneRecord>) {
    const s = db.scenes[id];
    if (!s) return undefined;
    Object.assign(s, patch);
    save();
    return s;
  },
  upsertPayment(p: PaymentRecord) {
    const prev = db.payments[p.id];
    // Keep creation time, amount and the reset flag across webhook / status refreshes.
    const rec: PaymentRecord = { ...prev, ...p, createdAt: prev?.createdAt ?? p.createdAt ?? p.updatedAt, reset: prev?.reset ?? p.reset };
    db.payments[p.id] = rec;
    if (rec.status === "paid" && !rec.reset) db.unlocked[rec.visitorId] = rec.id;
    save();
  },
  account(visitorId: string): AccountView {
    const payments = Object.values(db.payments)
      .filter((p) => p.visitorId === visitorId)
      .sort((a, b) => (b.createdAt ?? b.updatedAt).localeCompare(a.createdAt ?? a.updatedAt))
      .map(({ visitorId: _v, ...rest }) => rest);
    const unlockId = db.unlocked[visitorId];
    const scenes = Object.values(db.scenes).filter((s) => s.visitorId === visitorId);
    const bestByPersona: Record<string, number> = {};
    for (const s of scenes) {
      if (s.verdict) bestByPersona[s.personaId] = Math.max(bestByPersona[s.personaId] ?? 0, s.verdict.overall.score);
    }
    return {
      plan: unlockId ? "full_family" : "free",
      unlockedAt: unlockId ? (db.payments[unlockId]?.updatedAt ?? null) : null,
      payments,
      scenesPlayed: scenes.filter((s) => s.verdict).length,
      bestByPersona,
      history: scenes
        .filter((s) => s.transcript.some((l) => l.speaker === "user") || s.verdict)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 50)
        .map((s) => ({
          id: s.id,
          personaId: s.personaId,
          lang: s.lang,
          startedAt: s.startedAt,
          userTurns: s.transcript.filter((l) => l.speaker === "user").length,
          score: s.verdict?.overall.score ?? null,
          liveTurns: s.liveTurns.map((t) => t.result),
        })),
    };
  },
  /** Test mode only: back to the free plan so the checkout can be walked again. */
  resetUnlock(visitorId: string) {
    delete db.unlocked[visitorId];
    for (const p of Object.values(db.payments)) if (p.visitorId === visitorId) p.reset = true;
    save();
  },
  getPayment: (id: string) => db.payments[id],
  latestPaymentFor(visitorId: string) {
    return Object.values(db.payments)
      .filter((p) => p.visitorId === visitorId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  },
  isUnlocked: (visitorId: string) => Boolean(db.unlocked[visitorId]),
};
