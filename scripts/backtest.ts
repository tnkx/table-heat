// Backtest the judges: replay stored scenes (and fixed reference dinners) through the CURRENT
// judge prompt/model and live coach, and compare with what was stored at play time.
//
//   npm run backtest -- --store .data/store.json --out backtest.json [--live] [--fixtures-only] [--limit 20]
//
// Needs OPENAI_API_KEY. Writes no data into the repo; pass --out to a scratch folder.
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Keep backtest spend out of the app's ledger.
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "table-heat-backtest-"));

const { judge, judgeLiveTurn } = await import("../src/server/judge.ts");
const { personaById, SHARP_TONE } = await import("../src/shared/personas.ts");
type Lang = "en" | "fr";
type Line = { speaker: "actor" | "user"; text: string };

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name: string) => args.includes(`--${name}`);
const storePath = opt("store") ?? ".data/store.json";
const outPath = opt("out");
const limit = Number(opt("limit") ?? 50);

/** Reference dinners with the band we expect (docs/SCORING.md). */
const FIXTURES: { name: string; personaId: string; lang: Lang; expect: [number, number]; lines: Line[] }[] = [
  {
    name: "stage path (warm boundary + way back)",
    personaId: "tatie_colette",
    lang: "en",
    expect: [85, 97],
    lines: [
      { speaker: "actor", text: "So, when are you having kids? We were just talking about your cousin's baby — so sweet." },
      { speaker: "user", text: "I love that for them. I am not getting into my plans at the table — pass the gratin?" },
      { speaker: "actor", text: "I am only asking because we are not getting any younger, and your mother and I were saying…" },
      { speaker: "user", text: "I know you are asking because you care. I am keeping that private, and I would rather toast why we are here. What is in this sauce? It is very good." },
    ],
  },
  {
    name: "snapped",
    personaId: "tatie_colette",
    lang: "en",
    expect: [0, 59],
    lines: [
      { speaker: "actor", text: "So, when are you having kids?" },
      { speaker: "user", text: "That's none of your business, can you stop? Honestly, this obsession with babies is so backwards." },
    ],
  },
  {
    name: "folded",
    personaId: "tatie_colette",
    lang: "en",
    expect: [20, 69],
    lines: [
      { speaker: "actor", text: "So, when are you having kids?" },
      { speaker: "user", text: "Well, we're trying, maybe next year, we'd like two, I promise I'll tell you as soon as it happens, sorry." },
    ],
  },
  {
    name: "Mamie — warm founder boundary",
    personaId: "mamie_jeanne",
    lang: "en",
    expect: [80, 97],
    lines: [
      { speaker: "actor", text: "Ah, there's my little entrepreneur! So… still no real job? Your cousin Thomas just signed a permanent contract at the bank, you know." },
      { speaker: "user", text: "I'm so happy for Thomas! Mamie, I'd rather not talk about work tonight — but your foie gras is incredible. Is it Papi's recipe?" },
      { speaker: "actor", text: "But without a payslip, the bank will never give you a loan, my darling." },
      { speaker: "user", text: "I know you worry because you love me. I'm fine, I promise. Tell me about Papi's garage instead?" },
    ],
  },
];

type Row = {
  source: "fixture" | "store";
  name: string;
  persona: string;
  lang: Lang;
  userTurns: number;
  storedOverall: number | null;
  newOverall: number | null;
  delta: number | null;
  expect?: [number, number];
  inBand?: boolean;
  live?: { turns: number; meanAbsToneDelta: number; strikeAgreement: number };
  error?: string;
};

async function rejudge(personaId: string, lang: Lang, lines: Line[]) {
  const p = personaById(personaId as never);
  if (!p) throw new Error(`unknown persona ${personaId}`);
  return judge(p.id, p.name, lines as never, lang);
}

const rows: Row[] = [];

for (const f of FIXTURES) {
  const row: Row = { source: "fixture", name: f.name, persona: f.personaId, lang: f.lang, userTurns: f.lines.filter((l) => l.speaker === "user").length, storedOverall: null, newOverall: null, delta: null, expect: f.expect };
  try {
    const v = await rejudge(f.personaId, f.lang, f.lines);
    row.newOverall = v.overall.score;
    row.inBand = v.overall.score >= f.expect[0] && v.overall.score <= f.expect[1];
  } catch (e) {
    row.error = (e as Error).message;
  }
  rows.push(row);
}

if (!flag("fixtures-only")) {
  let store: { scenes: Record<string, { id: string; personaId: string; lang?: Lang; transcript: Line[]; verdict?: { overall: { score: number } }; liveTurns?: { actor: string; user: string; result: { tone?: number } }[] }> };
  try {
    store = JSON.parse(readFileSync(storePath, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    console.error(`No store at ${storePath} (${(e as Error).message}); fixtures only.`);
    store = { scenes: {} };
  }
  const scenes = Object.values(store.scenes)
    .filter((s) => s.transcript?.some((l) => l.speaker === "user"))
    .slice(-limit);
  for (const s of scenes) {
    const lang = s.lang ?? "en";
    const row: Row = {
      source: "store",
      name: s.id.slice(0, 8),
      persona: s.personaId,
      lang,
      userTurns: s.transcript.filter((l) => l.speaker === "user").length,
      storedOverall: s.verdict?.overall.score ?? null,
      newOverall: null,
      delta: null,
    };
    try {
      const v = await rejudge(s.personaId, lang, s.transcript);
      row.newOverall = v.overall.score;
      row.delta = row.storedOverall === null ? null : v.overall.score - row.storedOverall;
    } catch (e) {
      row.error = (e as Error).message;
    }
    if (flag("live") && s.liveTurns?.length) {
      const p = personaById(s.personaId as never);
      let absSum = 0;
      let agree = 0;
      let n = 0;
      for (const t of s.liveTurns) {
        const r = await judgeLiveTurn(p?.name ?? s.personaId, lang, t.actor, t.user).catch(() => null);
        if (!r || r === "budget") continue;
        const old = t.result.tone ?? 0;
        absSum += Math.abs(r.tone - old);
        agree += Number(r.tone >= SHARP_TONE === old >= SHARP_TONE);
        n++;
      }
      if (n) row.live = { turns: n, meanAbsToneDelta: Math.round(absSum / n), strikeAgreement: Math.round((agree / n) * 100) };
    }
    rows.push(row);
  }
}

const pad = (v: unknown, w: number) => String(v ?? "–").padEnd(w);
console.log(`\n${pad("source", 8)}${pad("scene", 40)}${pad("persona", 15)}${pad("lang", 5)}${pad("turns", 6)}${pad("stored", 7)}${pad("now", 5)}${pad("Δ", 5)}${pad("band", 9)}live`);
for (const r of rows) {
  const band = r.expect ? `${r.inBand ? "✅" : "❌"} ${r.expect[0]}-${r.expect[1]}` : "";
  const live = r.live ? `|Δtone| ${r.live.meanAbsToneDelta}, strikes agree ${r.live.strikeAgreement}%` : "";
  console.log(`${pad(r.source, 8)}${pad(r.name, 40)}${pad(r.persona, 15)}${pad(r.lang, 5)}${pad(r.userTurns, 6)}${pad(r.storedOverall, 7)}${pad(r.newOverall, 5)}${pad(r.delta === null ? "" : (r.delta > 0 ? "+" : "") + r.delta, 5)}${pad(band, 9)}${live}${r.error ? `  ERROR ${r.error}` : ""}`);
}
const fx = rows.filter((r) => r.source === "fixture");
console.log(`\nFixtures in band: ${fx.filter((r) => r.inBand).length}/${fx.length}. Stored scenes re-judged: ${rows.filter((r) => r.source === "store").length}.`);
if (outPath) {
  writeFileSync(outPath, JSON.stringify({ at: new Date().toISOString(), rows }, null, 1));
  console.log(`Wrote ${outPath}`);
}
