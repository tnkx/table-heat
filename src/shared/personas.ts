// Persona catalogue shared by client (labels) and server (prompts).
// Prompts are copied from docs/PERSONAS.md. The actor never scores.

export type Lang = "en" | "fr";

/** Moves the live judge can stamp on a reply. Positive first, then the ones that cost you. */
export const STAMP_IDS = ["compliment", "boundary", "redirect", "humour", "question_back", "empathy", "snap", "caved", "over_explain"] as const;
export type StampId = (typeof STAMP_IDS)[number];
export const NEGATIVE_STAMPS: readonly StampId[] = ["snap", "caved", "over_explain"];

/** How the relative feels right after a reply (drives the avatar picture). */
export const PERSONA_MOODS = ["angry", "unhappy", "neutral", "happy"] as const;
export type PersonaMood = (typeof PERSONA_MOODS)[number];

/** Live game rules shared by client and server. */
export const SHARP_TONE = 55;
export const MAX_STRIKES = 3;
export const MAX_TURNS = 10;
/** Average heat needed (with zero strikes) for the "lovely" ending. */
export const LOVELY_HEAT = 65;

export interface LiveSummary {
  turns: number;
  strikes: number;
  stamps: Partial<Record<StampId, number>>;
  /** spoiled = 3 strikes · lovely = all turns, no strike, warm · survived = all turns, mixed · ended = stopped early. */
  outcome: "spoiled" | "lovely" | "survived" | "ended";
}

export interface LiveTurnResult {
  heat: number;
  /** −100 folded / caved … 0 warm and firm … +100 sharp / mean. */
  tone: number;
  /** Short reason for this turn's movement, in the scene language. */
  why: string;
  /** The relative's own emotional reaction to this reply (not a score of the user). */
  mood?: PersonaMood;
  stamps: StampId[];
  chips: string[];
  hint: string | null;
  hintsLeft: number | null;
}

export type PersonaId =
  | "mamie_jeanne"
  | "papi_gerard"
  | "tatie_colette"
  | "oncle_marc"
  | "maman_sylvie"
  | "cousin_lea"
  | "refund"
  | "cancellation"
  | "deposit";

export interface Persona {
  id: PersonaId;
  name: string;
  role: string;
  tone: string;
  opener: string;
  group: "family" | "hard_call";
  free: boolean;
  stub?: boolean;
  voice: string;
  /** Realtime speaking speed (0.25–1.5). Slower for older characters. */
  speed?: number;
  /** Kept for prompts/backtests but not shown in the picker. */
  hidden?: boolean;
  emoji: string;
}

export const PERSONAS: Persona[] = [
  {
    id: "mamie_jeanne",
    name: "Mamie Jeanne",
    role: "Your grandmother, Christmas Eve",
    tone: "Tender, worried, thinks your startup is a hobby",
    opener: "So… still no real job?",
    group: "family",
    free: true,
    voice: "sage",
    speed: 0.9,
    emoji: "👵",
  },
  {
    id: "papi_gerard",
    name: "Papi Gérard",
    role: "Your grandfather, Christmas Eve",
    tone: "Gruff, warm underneath, wants great-grandchildren",
    opener: "So. When do I meet my great-grandchildren?",
    group: "family",
    free: true,
    voice: "echo",
    speed: 0.88,
    emoji: "👴",
  },
  {
    id: "tatie_colette",
    name: "Tatie Colette",
    role: "Your aunt, holiday dinner",
    tone: "Warm, smiling, will not drop it",
    opener: "So, when are you having kids?",
    group: "family",
    free: true,
    hidden: true,
    voice: "marin",
    emoji: "🍷",
  },
  {
    id: "oncle_marc",
    name: "Oncle Marc",
    role: "Your uncle, gift exchange",
    tone: "Jovial, teasing, competitive",
    opener: "You spent how much on that?",
    group: "family",
    free: false,
    voice: "cedar",
    emoji: "🎁",
  },
  {
    id: "maman_sylvie",
    name: "Maman Sylvie",
    role: "Your mother, the host",
    tone: "Proud, tired, tender",
    opener: "You're leaving already?",
    group: "family",
    free: false,
    voice: "coral",
    emoji: "🥧",
  },
  {
    id: "cousin_lea",
    name: "Cousin Léa",
    role: "Your little cousin, 9",
    tone: "Cheeky, repeats what the grown-ups say",
    opener: "Mamie says you don't have a real job!",
    group: "family",
    free: false,
    voice: "shimmer",
    speed: 1.05,
    emoji: "👧",
  },
  {
    id: "refund",
    name: "Refund",
    role: "Customer-service agent",
    tone: "Polite stonewall",
    opener: "How can I help you today?",
    group: "hard_call",
    free: false,
    stub: true,
    voice: "ash",
    emoji: "🧾",
  },
  {
    id: "cancellation",
    name: "Cancellation",
    role: "Retention agent",
    tone: "Upbeat, scripted",
    opener: "Sorry you're thinking of leaving…",
    group: "hard_call",
    free: false,
    stub: true,
    voice: "ballad",
    emoji: "📵",
  },
  {
    id: "deposit",
    name: "Deposit",
    role: "Landlord / platform",
    tone: "Reasonable, slippery",
    opener: "We'll need to inspect first.",
    group: "hard_call",
    free: false,
    stub: true,
    voice: "verse",
    emoji: "🔑",
  },
];

export const personaById = (id: string): Persona | undefined =>
  PERSONAS.find((p) => p.id === id);

export const SIGNALS = [
  { key: "composure", label: "Composure" },
  { key: "staying_on_point", label: "On point" },
  { key: "boundary_held", label: "Boundary held" },
  { key: "humour", label: "Humour" },
  { key: "de_escalation", label: "De-escalation" },
] as const;

export type SignalKey = (typeof SIGNALS)[number]["key"];

export interface Verdict {
  schema_version: 1;
  persona_id: PersonaId;
  signals: Record<SignalKey, { score: number; rationale: string }>;
  overall: { score: number; rationale: string };
  quote: string;
  teaser: string;
  what_worked: string[];
  better_line: string;
}

/** What the free path may see. what_worked / better_line / rationales stay server-side until paid. */
export type TeaserVerdict = Pick<Verdict, "persona_id" | "quote" | "teaser"> & {
  signals: Record<SignalKey, { score: number }>;
  overall: { score: number };
};

export interface TranscriptLine {
  speaker: "actor" | "user";
  text: string;
}
