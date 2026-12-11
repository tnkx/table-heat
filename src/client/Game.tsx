// Live game pieces for the table: avatar moods, tone meter, stamps, hearts / peppers.
import { useEffect, useState } from "react";
import { NEGATIVE_STAMPS, SHARP_TONE, type LiveTurnResult, type Persona, type StampId } from "../shared/personas.ts";
import type { STRINGS } from "./i18n.ts";

type T = (typeof STRINGS)["en"];
export type Mood = "angry" | "unhappy" | "neutral" | "happy";
export const MOODS: Mood[] = ["angry", "unhappy", "neutral", "happy"];

export const STAMP_EMOJI: Record<StampId, string> = {
  compliment: "🍰",
  boundary: "🛑",
  redirect: "↪️",
  humour: "😄",
  question_back: "❓",
  empathy: "🤝",
  snap: "🌶️",
  caved: "🫠",
  over_explain: "📜",
};

/**
 * Four mood steps, recomputed after every turn from the latest live score:
 * angry (sharp reply or Christmas spoiled) · unhappy (tense, cold or evasive) · neutral · happy (warm and firm).
 */
export function moodOf(coach: LiveTurnResult | undefined, strikes: number, finale: string): Mood {
  if (finale.startsWith("spoiled")) return "angry";
  if (finale.startsWith("lovely")) return "happy";
  if (!coach) return "neutral";
  // Preferred: the live judge reports how the relative feels after this reply.
  if (coach.mood) return coach.mood;
  if (coach.tone >= SHARP_TONE) return "angry";
  if (coach.tone >= 25 || coach.heat < 45 || strikes >= 2) return "unhappy";
  if (Math.abs(coach.tone) <= 25 && coach.heat >= 70) return "happy";
  return "neutral";
}

const MOOD_EMOJI: Record<Mood, string | undefined> = { angry: "😤", unhappy: "😕", neutral: undefined, happy: "🥰" };
/** Bump when avatar files change, so browsers and the CDN fetch the new files. */
const AVATAR_VERSION = 4;

/**
 * Which avatar files exist, per persona: public/avatars/manifest.json
 *   { "<personaId>": { "image": "webp", "video": "mp4", "videoMoods": ["happy", ...] } }
 * Personas not listed use the emoji. Moods listed in videoMoods play a clip once and stop on its last frame.
 */
type AvatarEntry = { image?: string; video?: string; videoMoods?: Mood[] };
let manifestPromise: Promise<Record<string, AvatarEntry>> | undefined;
function loadManifest() {
  manifestPromise ??= fetch(`/avatars/manifest.json?v=${AVATAR_VERSION}`)
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, AvatarEntry>>) : {}))
    .catch(() => ({}));
  return manifestPromise;
}
function useManifest() {
  const [m, setM] = useState<Record<string, AvatarEntry> | undefined>();
  useEffect(() => {
    let live = true;
    void loadManifest().then((x) => live && setM(x));
    return () => {
      live = false;
    };
  }, []);
  return m;
}

/**
 * Persona avatar for the current mood (see docs/AVATARS.md). A mood with a video plays it once,
 * muted and inline, and holds the last frame; the still image of the same mood is the poster.
 */
export function Avatar({ persona, mood, still = false }: { persona: Persona; mood: Mood; still?: boolean }) {
  const manifest = useManifest();
  const entry = manifest?.[persona.id];
  const base = `/avatars/${persona.id}/${mood}`;
  const poster = entry?.image ? `${base}.${entry.image}?v=${AVATAR_VERSION}` : undefined;
  const [failed, setFailed] = useState<Record<string, true>>({});
  if (!entry || (!entry.image && !entry.video)) {
    return <span className={`avatar-emoji mood-${mood}`} aria-hidden>{MOOD_EMOJI[mood] ?? persona.emoji}</span>;
  }
  const videoSrc = !still && entry.video && entry.videoMoods?.includes(mood) ? `${base}.${entry.video}?v=${AVATAR_VERSION}` : undefined;
  if (videoSrc && !failed[videoSrc]) {
    return (
      <video
        key={videoSrc}
        className={`avatar-img avatar-video mood-${mood}`}
        src={videoSrc}
        poster={poster}
        autoPlay
        muted
        playsInline
        preload="auto"
        disablePictureInPicture
        onError={() => setFailed((f) => ({ ...f, [videoSrc]: true }))}
      />
    );
  }
  if (!poster) return <span className={`avatar-emoji mood-${mood}`} aria-hidden>{MOOD_EMOJI[mood] ?? persona.emoji}</span>;
  return <img key={poster} className={`avatar-img mood-${mood}`} src={poster} alt="" />;
}

/** A burst of hearts floating up from the portrait; re-keyed on every warm reply. */
export function Hearts({ burst }: { burst: number }) {
  if (!burst) return null;
  return (
    <span className="hearts" key={burst} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} style={{ ["--x" as string]: `${(i - 4) * 14 + ((burst * 7 + i * 13) % 11) - 5}px`, ["--d" as string]: `${i * 0.07}s` }}>
          {i % 3 === 0 ? "💖" : "❤️"}
        </i>
      ))}
    </span>
  );
}

/** Full-screen rain for the finale: hearts when Christmas is saved, peppers when it is spoiled. */
export function Rain({ kind }: { kind: "hearts" | "peppers" }) {
  const set = kind === "hearts" ? ["❤️", "💖", "💕", "🎄", "✨"] : ["🌶️", "🌶️", "💥", "🌶️", "🥀"];
  return (
    <div className={`rain ${kind}`} aria-hidden>
      {Array.from({ length: 36 }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            ["--d" as string]: `${(i % 12) * 0.18}s`,
            ["--s" as string]: `${2.6 + ((i * 7) % 10) / 6}s`,
            fontSize: `${18 + ((i * 11) % 18)}px`,
          }}
        >
          {set[i % set.length]}
        </i>
      ))}
    </div>
  );
}

/** Two-way tone meter: folding ← warm & firm → too sharp, with this turn's reason. */
export function ToneMeter({ t, tone, why }: { t: T; tone?: number; why?: string }) {
  const v = tone ?? 0;
  const zone = tone === undefined ? "" : v <= -25 ? "cold" : v >= 25 ? "hot" : "sweet";
  return (
    <div className={`tone ${zone}`}>
      <div className="tone-track">
        <span className="tone-sweet" aria-hidden />
        <span className="tone-needle" style={{ left: `${(v + 100) / 2}%`, opacity: tone === undefined ? 0.35 : 1 }} aria-hidden />
      </div>
      <div className="tone-labels">
        <span className={zone === "cold" ? "on" : ""}>❄️ {t.toneCold}</span>
        <span className={zone === "sweet" ? "on" : ""}>{t.toneSweet}</span>
        <span className={zone === "hot" ? "on" : ""}>{t.toneHot} 🌶️</span>
      </div>
      {why && (
        <p className="tone-why" key={why}>
          <span className="tone-why-tag">{t.why}</span> {why}
        </p>
      )}
    </div>
  );
}

/** The stamps from the latest reply, thumped onto the tablecloth. */
export function StampPop({ t, stamps, tick }: { t: T; stamps: StampId[]; tick: number }) {
  if (!stamps.length) return null;
  return (
    <div className="stamp-pop" key={tick} aria-live="polite">
      {stamps.map((s, i) => (
        <span key={s} className={`stamp ${NEGATIVE_STAMPS.includes(s) ? "bad" : "good"}`} style={{ ["--d" as string]: `${i * 0.25}s`, ["--r" as string]: `${(i % 2 ? 1 : -1) * (6 + i * 3)}deg` }}>
          <span className="stamp-emoji">{STAMP_EMOJI[s]}</span>
          {t.stamps[s]}
        </span>
      ))}
    </div>
  );
}

/** Collected stamps with counts. */
export function StampShelf({ t, counts }: { t: T; counts: Partial<Record<StampId, number>> }) {
  const entries = (Object.entries(counts) as [StampId, number][]).filter(([, n]) => n > 0);
  if (!entries.length) return null;
  entries.sort(([a], [b]) => Number(NEGATIVE_STAMPS.includes(a)) - Number(NEGATIVE_STAMPS.includes(b)));
  return (
    <div className="stamp-shelf">
      {entries.map(([s, n]) => (
        <span key={s} className={`mini-stamp ${NEGATIVE_STAMPS.includes(s) ? "bad" : "good"}`} title={t.stamps[s]}>
          {STAMP_EMOJI[s]} {t.stamps[s]}
          {n > 1 && <b>×{n}</b>}
        </span>
      ))}
    </div>
  );
}

/**
 * Small "OpenAI · model" badge under the persona. Uses /brand/openai.svg if present
 * (drop the official mark from OpenAI's brand page there), otherwise a neutral glyph.
 */
export function ModelBadge({ t, models }: { t: T; models?: { voice: string; coach: string; judge: string } }) {
  const [logo, setLogo] = useState(true);
  if (!models) return null;
  return (
    <span className="model-badge" title={t.modelsTitle(models.voice, models.coach, models.judge)}>
      {logo ? (
        <img src="/brand/openai.svg" alt="" width={14} height={14} onError={() => setLogo(false)} />
      ) : (
        <span className="model-glyph" aria-hidden>◎</span>
      )}
      <span className="model-org">OpenAI</span>
      <span className="model-name">{models.voice}</span>
    </span>
  );
}

/** Mood name under the portrait (placeholder until the avatar images are in). */
export function MoodTag({ t, mood, name }: { t: T; mood: Mood; name?: string }) {
  return (
    <span className={`mood-tag mood-${mood}`} key={mood} title={t.moodHelp}>
      {name ? <span className="mood-who">{name}:</span> : null} {MOOD_EMOJI[mood] ?? "🙂"} {t.moods[mood]}
    </span>
  );
}

/** Report highlights: stamp tiles split into what landed and what cost you. */
export function Highlights({ t, counts }: { t: T; counts: Partial<Record<StampId, number>> }) {
  const entries = (Object.entries(counts) as [StampId, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  const good = entries.filter(([s]) => !NEGATIVE_STAMPS.includes(s));
  const bad = entries.filter(([s]) => NEGATIVE_STAMPS.includes(s));
  if (!entries.length) return null;
  const tiles = (list: [StampId, number][], kind: "good" | "bad") =>
    list.map(([s, n], i) => (
      <div key={s} className={`hl-tile ${kind}`} style={{ ["--d" as string]: `${i * 0.08}s` }}>
        <span className="hl-emoji" aria-hidden>{STAMP_EMOJI[s]}</span>
        <span className="hl-label">{t.stamps[s]}</span>
        {n > 1 && <span className="hl-count">×{n}</span>}
      </div>
    ));
  return (
    <section className="highlights" aria-labelledby="hl-title">
      <h2 id="hl-title">✨ {t.highlightsTitle}</h2>
      <div className="hl-cols">
        <div className="hl-col">
          <h3 className="hl-head good">{t.landed}</h3>
          <div className="hl-grid">{good.length ? tiles(good, "good") : <p className="muted hl-empty">{t.noneYet}</p>}</div>
        </div>
        <div className="hl-col">
          <h3 className="hl-head bad">{t.costYou}</h3>
          <div className="hl-grid">{bad.length ? tiles(bad, "bad") : <p className="muted hl-empty">{t.cleanRun}</p>}</div>
        </div>
      </div>
    </section>
  );
}
