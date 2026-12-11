// Spend guard. OpenAI bills per request; the owner caps the day at
// SPEND_CAP_USD (hard stop) and aims for SPEND_TARGET_USD. We charge a
// conservative estimate *before* each call so a runaway client cannot exceed it.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// On Vercel only /tmp is writable (and it is per instance).
const dataDir = process.env.DATA_DIR ?? (process.env.VERCEL ? "/tmp/table-heat" : join(process.cwd(), ".data"));
const file = join(dataDir, "budget.json");

export const CAP_USD = Number(process.env.SPEND_CAP_USD ?? 45);
export const TARGET_USD = Number(process.env.SPEND_TARGET_USD ?? 25);
/** Upper-bound cost of one realtime minute (audio in + out + transcription). */
export const REALTIME_USD_PER_MIN = Number(process.env.REALTIME_USD_PER_MIN ?? 0.4);
export const JUDGE_USD_PER_CALL = Number(process.env.JUDGE_USD_PER_CALL ?? 0.03);
export const LIVE_USD_PER_CALL = Number(process.env.LIVE_USD_PER_CALL ?? 0.004);
// 10 turns at a holiday table take about 2–3 minutes.
export const MAX_SCENE_SECONDS = Number(process.env.MAX_SCENE_SECONDS ?? 180);

interface Ledger {
  spentUsd: number;
  events: { at: string; kind: string; usd: number }[];
}

function load(): Ledger {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Ledger;
  } catch {
    return { spentUsd: 0, events: [] };
  }
}

let ledger = load();

function save() {
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, JSON.stringify(ledger, null, 1));
}

export function status() {
  return {
    spentUsd: Number(ledger.spentUsd.toFixed(2)),
    capUsd: CAP_USD,
    targetUsd: TARGET_USD,
    overTarget: ledger.spentUsd >= TARGET_USD,
    blocked: ledger.spentUsd >= CAP_USD,
  };
}

/** Reserve an estimated cost. Returns false (and charges nothing) if it would cross the cap. */
export function reserve(kind: "realtime" | "judge" | "live"): boolean {
  const usd = {
    realtime: (MAX_SCENE_SECONDS / 60) * REALTIME_USD_PER_MIN,
    judge: JUDGE_USD_PER_CALL,
    live: LIVE_USD_PER_CALL,
  }[kind];
  if (ledger.spentUsd + usd > CAP_USD) return false;
  ledger.spentUsd += usd;
  ledger.events.push({ at: new Date().toISOString(), kind, usd });
  if (ledger.events.length > 2000) ledger.events.shift();
  save();
  return true;
}
