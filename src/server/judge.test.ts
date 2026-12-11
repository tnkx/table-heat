import { describe, expect, it } from "vitest";
import { formatTranscript, normaliseVerdict } from "./judge.ts";

const sig = (score: number) => ({ score, rationale: "r" });

describe("normaliseVerdict", () => {
  it("clamps scores into range and strips quote marks", () => {
    const v = normaliseVerdict("tatie_colette", {
      signals: {
        composure: sig(9),
        staying_on_point: sig(-2),
        boundary_held: sig(4.6),
        humour: sig(Number.NaN),
        de_escalation: sig(3),
      },
      overall: { score: 140, rationale: "ok" },
      quote: '  "We are focusing on the dessert first."  ',
      teaser: "t",
      what_worked: ["a", "b", "c", "d", "e"],
      better_line: "b",
    });
    expect(v.signals.composure.score).toBe(5);
    expect(v.signals.staying_on_point.score).toBe(0);
    expect(v.signals.boundary_held.score).toBe(5);
    expect(v.signals.humour.score).toBe(0);
    expect(v.overall.score).toBe(100);
    expect(v.quote).toBe("We are focusing on the dessert first.");
    expect(v.what_worked).toHaveLength(4);
    expect(v.schema_version).toBe(1);
  });
});

describe("formatTranscript", () => {
  it("labels speakers", () => {
    expect(
      formatTranscript("Tatie Colette", [
        { speaker: "actor", text: "So, kids? " },
        { speaker: "user", text: "Pass the bread." },
      ] as never),
    ).toBe("Tatie Colette: So, kids?\nUser: Pass the bread.");
  });
});
