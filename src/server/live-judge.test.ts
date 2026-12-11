import { afterEach, describe, expect, it, vi } from "vitest";
import { reserve } from "./budget.ts";
import { judgeLiveTurn, liveSummary, normaliseLiveTurn, withHintAllowance } from "./judge.ts";

vi.mock("./budget.ts", () => ({ reserve: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

const feedback = { heat: 85, tone: 5, mood: "happy" as const, why: "Limite posée avec chaleur.", stamps: ["boundary"] as ("boundary")[], chips: ["Limite +", "Humour +"], hint: "Passe-moi le gratin ?" };

describe("normaliseLiveTurn", () => {
  it("clamps and rounds heat", () => {
    expect(normaliseLiveTurn({ ...feedback, heat: 120 }).heat).toBe(100);
    expect(normaliseLiveTurn({ ...feedback, heat: -5 }).heat).toBe(0);
    expect(normaliseLiveTurn({ ...feedback, heat: 84.8 }).heat).toBe(85);
  });

  it("clamps tone to -100..100 and defaults it to 0", () => {
    expect(normaliseLiveTurn({ ...feedback, tone: 180 }).tone).toBe(100);
    expect(normaliseLiveTurn({ ...feedback, tone: -140 }).tone).toBe(-100);
    expect(normaliseLiveTurn({ ...feedback, tone: undefined as unknown as number }).tone).toBe(0);
  });

  it("limits chips and strips wrapping quotes from the hint", () => {
    expect(normaliseLiveTurn({
      heat: 90,
      tone: 0,
      mood: "sideways" as never,
      why: " Warm and clear. ",
      stamps: ["boundary", "boundary", "nonsense" as never, "humour"],
      chips: [" ", " Limite + ", "1234567890123456789🍷z", "Humour +", "Calme +"],
      hint: " «  Je préfère garder ça pour moi.  » ",
    })).toEqual({
      heat: 90,
      tone: 0,
      mood: "neutral",
      why: "Warm and clear.",
      stamps: ["boundary", "humour"],
      chips: ["Limite +", "1234567890123456789🍷", "Humour +"],
      hint: "Je préfère garder ça pour moi.",
    });
  });

  it("limits a hint to 14 words", () => {
    const hint = "Un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze";
    expect(normaliseLiveTurn({ ...feedback, hint }).hint).toBe(hint.replace(" quinze", ""));
  });
});

describe("withHintAllowance", () => {
  it("shows the first two hints and keeps scoring subsequent free turns", () => {
    expect(withHintAllowance(feedback, 0, false)).toEqual({ ...feedback, hintsLeft: 1 });
    expect(withHintAllowance(feedback, 1, false)).toEqual({ ...feedback, hintsLeft: 0 });
    expect(withHintAllowance(feedback, 2, false)).toEqual({ ...feedback, hint: null, hintsLeft: 0 });
    expect(withHintAllowance(feedback, 8, false)).toEqual({ ...feedback, hint: null, hintsLeft: 0 });
  });

  it("still shows a hint after the visitor unlocks", () => {
    expect(withHintAllowance(feedback, 8, true)).toEqual({ ...feedback, hintsLeft: null });
  });
});

describe("judgeLiveTurn", () => {
  it("aborts the primary after six seconds and uses the fallback without reasoning", async () => {
    vi.useFakeTimers();
    vi.mocked(reserve).mockReturnValue(true);
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
        options?.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
      }))
      .mockResolvedValueOnce(Response.json({ output_text: JSON.stringify(feedback) }));
    vi.stubGlobal("fetch", fetchMock);

    const result = judgeLiveTurn("Tatie Colette", "fr", "Alors ?", "Je préfère garder ça pour moi.");
    await vi.advanceTimersByTimeAsync(5999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual(feedback);
    expect(reserve).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledWith("live");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const requests = fetchMock.mock.calls.map(([, options]) => JSON.parse(String(options?.body)));
    expect(requests[0].reasoning).toEqual({ effort: "low" });
    expect(requests[1]).not.toHaveProperty("reasoning");
    expect(JSON.parse(requests[1].input)).toMatchObject({ persona: "Tatie Colette", lang: "fr" });
  });

  it("skips the fallback when its budget reservation is refused", async () => {
    vi.mocked(reserve).mockReturnValue(false);
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(judgeLiveTurn("Tatie Colette", "en", "When?", "Let's keep that private.")).resolves.toBe("budget");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("stripQuotes", () => {
  it("removes wrapping quotes only", async () => {
    const { stripQuotes } = await import("./judge.ts");
    expect(stripQuotes('  "Keep it private."  ')).toBe("Keep it private.");
    expect(stripQuotes("« Tu veux la première part ? »")).toBe("Tu veux la première part ?");
    expect(stripQuotes("Ajoute en souriant : « Tu veux la première part ? »")).toBe("Ajoute en souriant : « Tu veux la première part ? »");
    expect(stripQuotes("“We are focusing on the dessert first.”")).toBe("We are focusing on the dessert first.");
  });
});

describe("liveSummary", () => {
  const turn = (tone: number, stamps: string[] = []) => ({ heat: 50, tone, why: "", stamps, chips: [], hint: null, hintsLeft: null }) as never;
  it("counts strikes and stamps and decides the outcome", () => {
    expect(liveSummary([turn(0, ["boundary"]), turn(60, ["snap"]), turn(10, ["boundary", "humour"])])).toEqual({
      turns: 3,
      strikes: 1,
      stamps: { boundary: 2, snap: 1, humour: 1 },
      outcome: "ended",
    });
    expect(liveSummary([turn(70), turn(80), turn(55)]).outcome).toBe("spoiled");
    const warm = (tone: number) => ({ heat: 80, tone, why: "", stamps: [], chips: [], hint: null, hintsLeft: null }) as never;
    expect(liveSummary(Array.from({ length: 10 }, () => warm(0)), 10).outcome).toBe("lovely");
    expect(liveSummary(Array.from({ length: 10 }, () => turn(0)), 10).outcome).toBe("survived"); // low heat
    expect(liveSummary([...Array.from({ length: 9 }, () => warm(0)), warm(70)], 10).outcome).toBe("survived"); // one strike
    expect(liveSummary(Array.from({ length: 6 }, () => warm(0)), 6).outcome).toBe("lovely"); // configurable limit
  });
});
