import { useCallback, useEffect, useRef, useState } from "react";
import {
  MAX_STRIKES,
  LOVELY_HEAT,
  MAX_TURNS,
  SHARP_TONE,
  SIGNALS,
  type Lang,
  type LiveTurnResult,
  type Persona,
  type StampId,
  type TranscriptLine,
  type Verdict,
} from "../shared/personas.ts";
import { api, isFullVerdict, type AppConfig, type SceneView } from "./api.ts";
import { preflight, SCRIPTED_DEMO, VoiceCall, type VoiceState } from "./voice.ts";
import { PREVIEW, previewFixture } from "./preview.ts";
import { Bow, Lights, Snow, Tree } from "./Decor.tsx";
import { PERSONA_FR, STRINGS, useLang } from "./i18n.ts";
import { Avatar, Hearts, Highlights, ModelBadge, moodOf, MoodTag, Rain, StampPop, StampShelf, ToneMeter } from "./Game.tsx";

type T = (typeof STRINGS)["en"];

type Route =
  | { name: "landing" }
  | { name: "table"; persona: Persona; tryLine?: string }
  | { name: "report"; sceneId: string };

/** Each conversation has its own address: /scene/<id>. */
function urlOf(r: Route): string {
  if (r.name === "report") return `/scene/${r.sceneId}`;
  return "/";
}

export function App() {
  const [config, setConfig] = useState<AppConfig | undefined>(PREVIEW ? previewFixture.config : undefined);
  const [route, setRoute] = useState<Route>(() => initialRoute());
  useEffect(() => {
    const onPop = () => setRoute(initialRoute());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [lang, setLang] = useLang();
  const t = STRINGS[lang];

  const refresh = useCallback(() => {
    if (!PREVIEW)
      api
        .config()
        .then((c) => {
          // No working voice on this deploy: open the scripted demo instead of a dead "Start" button.
          if (!c.voice) location.replace("/?preview=landing");
          else setConfig(c);
        })
        .catch(() => location.replace("/?preview=landing"));
  }, []);
  useEffect(refresh, [refresh]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  if (!config) return <div className="boot">{t.boot}</div>;
  const go = (r: Route, replace = false) => {
    setRoute(r);
    if (!PREVIEW) {
      const url = urlOf(r);
      if (url !== location.pathname + location.search) history[replace ? "replaceState" : "pushState"](null, "", url);
    }
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="shell">
      <Snow />
      <Lights />
      <Header t={t} lang={lang} setLang={setLang} onHome={() => go({ name: "landing" })} />
      {PREVIEW && (
        <p className="demo-note" role="note">
          {lang === "fr"
            ? "Mode démo : une conversation scénarisée, pas besoin de micro."
            : "Demo mode: a scripted conversation, no microphone needed."}
        </p>
      )}
      {route.name === "landing" && <Landing t={t} lang={lang} config={config} onPick={(p) => go({ name: "table", persona: p })} />}
      {route.name === "table" && (
        <Table
          key={`${route.persona.id}-${route.tryLine ?? ""}`}
          t={t}
          lang={lang}
          config={config}
          persona={route.persona}
          tryLine={route.tryLine}
          onDone={(sceneId) => go({ name: "report", sceneId })}
          onBack={() => go({ name: "landing" })}
        />
      )}
      {route.name === "report" && (
        <Report
          t={t}
          lang={lang}
          config={config}
          sceneId={route.sceneId}
          onPicker={() => go({ name: "landing" })}
          onRetry={(persona, tryLine) => go({ name: "table", persona, tryLine })}
        />
      )}
      <Footer t={t} config={config} />
    </div>
  );
}

function initialRoute(): Route {
  const q = new URLSearchParams(location.search);
  if (PREVIEW === "table" || PREVIEW === "spoiled" || PREVIEW === "lovely") return { name: "table", persona: previewFixture.config.personas.find((p) => p.id === "mamie_jeanne") ?? previewFixture.config.personas[0]! };
  if (PREVIEW === "report" || PREVIEW === "debrief") return { name: "report", sceneId: "preview" };
  const sceneMatch = location.pathname.match(/^\/scene\/([0-9a-f-]{8,64})\/?$/i);
  const sceneId = sceneMatch?.[1] ?? q.get("scene") ?? undefined;
  if (sceneMatch?.[1]) return { name: "report", sceneId: sceneMatch[1] };
  return { name: "landing" };
}

/** Persona copy in the UI language (names stay as they are). */
function pc(p: Persona, lang: Lang) {
  const fr = lang === "fr" ? PERSONA_FR[p.id] : undefined;
  return { role: fr?.role ?? p.role, opener: fr?.opener ?? p.opener, tone: fr?.tone ?? p.tone };
}

// ---------------------------------------------------------------- chrome
function Header({
  t,
  lang,
  setLang,
  onHome,
}: {
  t: T;
  lang: Lang;
  setLang: (l: Lang) => void;
  onHome: () => void;
}) {
  return (
    <header className="top">
      <button className="brand" onClick={onHome}>
        <img className="brand-mark" src="/brand/logo-mark.svg?v=1" alt="" width={52} height={36} />
        <span className="brand-word">
          Table <em>Heat</em>
        </span>
      </button>
      <div className="top-right">
        <div className="lang" role="group" aria-label="Language">
          {(["en", "fr"] as const).map((l) => (
            <button key={l} className={lang === l ? "on" : ""} aria-pressed={lang === l} onClick={() => setLang(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

function Footer({ t }: { t: T; config?: AppConfig }) {
  return (
    <footer className="foot">
      <span>{t.shipped}</span>
      <a href="https://github.com/serrnovik/table-heat">{t.repo}</a>
    </footer>
  );
}

// ---------------------------------------------------------------- landing
function Landing({ t, lang, config, onPick }: { t: T; lang: Lang; config: AppConfig; onPick: (p: Persona) => void }) {
  const shown = config.personas.filter((p) => !p.hidden);
  const hero = shown.find((p) => p.free) ?? shown[0]!;
  const family = shown.filter((p) => p.group === "family");
  const calls = shown.filter((p) => p.group === "hard_call");
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <h1>{t.heroTitle}</h1>
          <p className="lede">{t.heroLede}</p>
          <button className="cta" onClick={() => onPick(hero)} disabled={config.budget.blocked}>
            {t.sitDown}
            <span className="cta-sub">{t.sitDownSub}</span>
          </button>
          {config.budget.blocked && <p className="warn">{t.budgetOut}</p>}
        </div>
        <Tree className="hero-tree" />
      </section>

      <section className="picker">
        <h2>{t.atTheTable}</h2>
        <div className="grid">
          {family.map((p) => (
            <PersonaCard key={p.id} t={t} lang={lang} p={p} locked={!p.free && !config.unlocked} onPick={onPick} />
          ))}
        </div>
        <h2>
          {t.hardCalls} <span className="muted">{t.hardCallsSub}</span>
        </h2>
        <div className="grid small">
          {calls.map((p) => (
            <PersonaCard key={p.id} t={t} lang={lang} p={p} locked={!config.unlocked} onPick={onPick} />
          ))}
        </div>
      </section>
    </main>
  );
}

function PersonaCard({ t, lang, p, locked, onPick }: { t: T; lang: Lang; p: Persona; locked: boolean; onPick: (p: Persona) => void }) {
  const c = pc(p, lang);
  return (
    <button className={`card ${locked ? "locked" : ""}`} disabled={locked} onClick={() => onPick(p)}>
      <span className="avatar card-avatar" aria-hidden>
        <Avatar persona={p} mood="neutral" still />
      </span>
      <span className="card-name">{p.name}</span>
      <span className="card-role">{c.role}</span>
      <span className="card-open">“{c.opener}”</span>
      <span className="card-foot">
        {locked && <span className="pill">{t.lockedPill}</span>}
        {p.stub && <span className="pill ghost">{t.shortVersion}</span>}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- table
const PREVIEW_COACH: LiveTurnResult = {
  heat: 82,
  tone: 6,
  why: "You praised her bûche and changed the subject — she softened.",
  stamps: ["compliment", "redirect"],
  chips: ["Boundary +", "Humour +"],
  hint: "Thank her, then ask about her trip to Lyon.",
  hintsLeft: 1,
};

type Finale = "none" | "spoiled_leaving" | "spoiled" | "lovely_leaving" | "lovely" | "survived_leaving" | "survived";
type EndKind = "spoiled" | "lovely" | "survived";

function Table({
  t,
  lang,
  config,
  persona,
  tryLine,
  onDone,
  onBack,
}: {
  t: T;
  lang: Lang;
  config: AppConfig;
  persona: Persona;
  tryLine?: string;
  onDone: (sceneId: string) => void;
  onBack: () => void;
}) {
  // Any preview link is a click-through demo: the table always opens on the scripted conversation.
  const pv = PREVIEW !== undefined && PREVIEW !== "spoiled" && PREVIEW !== "lovely";
  const [state, setState] = useState<VoiceState>(pv ? "live" : "idle");
  const [lines, setLines] = useState<TranscriptLine[]>(pv ? [...SCRIPTED_DEMO, ...SCRIPTED_DEMO, ...SCRIPTED_DEMO].slice(0, 11) : []);
  const [speaking, setSpeaking] = useState(pv);
  const [elapsed, setElapsed] = useState(pv ? 27 : 0);
  const [judging, setJudging] = useState(false);
  const [error, setError] = useState<string>();
  const [coach, setCoach] = useState<LiveTurnResult | undefined>(pv ? PREVIEW_COACH : undefined);
  const [hintVisible, setHintVisible] = useState(pv);
  const [hintTick, setHintTick] = useState(0);
  const [micSilent, setMicSilent] = useState(false);
  const [turns, setTurns] = useState(pv ? 4 : 0);
  const [strikes, setStrikes] = useState(PREVIEW === "spoiled" ? 3 : pv ? 1 : 0);
  const [hearts, setHearts] = useState(pv ? 1 : 0);
  const [stampTick, setStampTick] = useState(pv ? 1 : 0);
  const [stampCounts, setStampCounts] = useState<Partial<Record<StampId, number>>>(
    pv ? { compliment: 2, boundary: 1, redirect: 2, snap: 1 } : {},
  );
  const [paused, setPaused] = useState(false);
  const [partial, setPartial] = useState<{ actor?: string; user?: string }>({});
  const heatSumRef = useRef(0);
  const transcriptRef = useRef<HTMLOListElement>(null);
  const [finale, setFinale] = useState<Finale>(PREVIEW === "spoiled" ? "spoiled" : PREVIEW === "lovely" ? "lovely" : "none");
  const strikesRef = useRef(0);
  const turnsRef = useRef(0);
  const finaleRef = useRef<Finale>("none");
  const endGameRef = useRef<(kind: EndKind) => void>(() => undefined);
  const call = useRef<VoiceCall>();
  const scene = useRef<string>();
  const wasLive = useRef(false);
  const linesRef = useRef<TranscriptLine[]>([]);
  linesRef.current = lines;
  const max = config.maxSceneSeconds;
  const maxTurns = config.maxTurns ?? MAX_TURNS;
  const c = pc(persona, lang);

  useEffect(() => {
    if (state === "live") wasLive.current = true;
    if (state !== "live" || paused || PREVIEW) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state, paused]);

  // Keep the newest line in view inside the tablecloth (the page itself does not scroll).
  useEffect(() => {
    const el = transcriptRef.current;
    if (!el) return;
    // After layout (bubbles, stamps, fonts), pin the newest line to the bottom of the tablecloth.
    const pin = () => (el.scrollTop = el.scrollHeight);
    pin();
    const raf = requestAnimationFrame(pin);
    const late = setTimeout(pin, 120);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(late);
    };
  }, [lines.length, partial.actor, partial.user]);

  const togglePause = () => {
    const next = !paused;
    call.current?.setPaused(next);
    setPaused(next);
  };

  // A fresh hint shows for a few seconds, then folds away (the last one stays reachable on hover).
  useEffect(() => {
    if (!hintTick) return;
    setHintVisible(true);
    const timer = setTimeout(() => setHintVisible(false), 9000);
    return () => clearTimeout(timer);
  }, [hintTick]);

  const finish = useCallback(async () => {
    if (PREVIEW) return onDone("preview"); // demo: go straight to the scripted debrief
    call.current?.stop();
    if (!scene.current) return;
    setJudging(true);
    try {
      await api.endScene(scene.current, linesRef.current);
      onDone(scene.current);
    } catch (e) {
      setError((e as Error).message);
      setJudging(false);
    }
  }, [onDone]);

  useEffect(() => {
    if (elapsed >= max && state === "live" && finaleRef.current === "none") void finish();
  }, [elapsed, max, state, finish]);

  // Live coach: score each user reply with a separate, fast judge. Failures are silent.
  const onLine = useCallback((l: TranscriptLine) => {
    const before = linesRef.current;
    setLines((xs) => [...xs, l]);
    if (l.speaker !== "user" || !scene.current || finaleRef.current !== "none") return;
    turnsRef.current += 1;
    const turnNo = turnsRef.current;
    setTurns(turnNo);
    const actor = [...before].reverse().find((x) => x.speaker === "actor")?.text ?? "";
    const afterTurn = () => {
      if (strikesRef.current >= MAX_STRIKES) endGameRef.current("spoiled");
      else if (turnNo >= (config.maxTurns ?? MAX_TURNS)) {
        const avgHeat = heatSumRef.current / Math.max(1, turnNo);
        endGameRef.current(strikesRef.current === 0 && avgHeat >= LOVELY_HEAT ? "lovely" : "survived");
      }
    };
    api
      .liveTurn(scene.current, actor, l.text)
      .then((r) => {
        if (finaleRef.current !== "none") return;
        heatSumRef.current += r.heat;
        setCoach(r);
        if (r.hint) setHintTick((n) => n + 1);
        if (r.stamps.length) {
          setStampTick((n) => n + 1);
          setStampCounts((m) => {
            const next = { ...m };
            for (const s of r.stamps) next[s] = (next[s] ?? 0) + 1;
            return next;
          });
        }
        if (r.tone >= SHARP_TONE) {
          strikesRef.current += 1;
          setStrikes(strikesRef.current);
        } else if (Math.abs(r.tone) <= 25 && r.heat >= 70) {
          setHearts((n) => n + 1);
        }
        afterTurn();
      })
      .catch(afterTurn);
  }, [config.maxTurns]);

  // End of the game: the relative says one last line in voice, then the finale card shows.
  endGameRef.current = (kind) => {
    if (finaleRef.current !== "none") return;
    call.current?.setPaused(false);
    setPaused(false);
    finaleRef.current = `${kind}_leaving`;
    setFinale(`${kind}_leaving`);
    const speak = lang === "fr" ? "Speak only French." : "Speak only English.";
    call.current?.say(
      kind === "survived"
        ? `Stay in character as ${persona.name}. The dinner is ending. The user held on but you are not fully convinced. ` +
            `Say ONE short line (at most 15 words): a sigh, "well, we'll see", and you move on to dessert. Then stop. Do not coach. ${speak}`
        : kind === "spoiled"
        ? `Stay in character as ${persona.name}. The user has now been sharp or mean to you three times. You are hurt and fed up. ` +
            `Say ONE short line (at most 15 words), sad and a little angry, and say you are leaving the table. Then stop. Do not coach. ${speak}`
        : `Stay in character as ${persona.name}. The dinner went lovely: the user stayed kind and held their line. ` +
            `Say ONE short, warm line (at most 15 words): you give up asking for tonight, raise a toast to them. Then stop. Do not coach. ${speak}`,
    );
    setTimeout(() => {
      call.current?.stop();
      finaleRef.current = kind;
      setFinale(kind);
    }, 6500);
  };

  async function start(skipNetwork = false) {
    setError(undefined);
    setLines([]);
    setElapsed(0);
    setCoach(undefined);
    setHintVisible(false);
    setMicSilent(false);
    setTurns(0);
    setStrikes(0);
    setHearts(0);
    setStampCounts({});
    setStampTick(0);
    setFinale("none");
    setPaused(false);
    setPartial({});
    heatSumRef.current = 0;
    finaleRef.current = "none";
    strikesRef.current = 0;
    turnsRef.current = 0;
    wasLive.current = false;
    // Check mic + network first: nothing is created or spent if the room can't carry a live call.
    setState("checking");
    const pf = await preflight(skipNetwork);
    if (!pf.ok) {
      setState(pf.reason);
      return;
    }
    try {
      const s = await api.startScene(persona.id, lang);
      scene.current = s.sceneId;
      if (!s.clientSecret) throw new Error(s.error ?? "voice unavailable");
      call.current = new VoiceCall({
        onState: setState,
        onLine,
        onActorSpeaking: setSpeaking,
        onMicSilent: setMicSilent,
        onPartial: (who, text) => setPartial((p) => ({ ...p, [who]: text ?? undefined })),
      });
      await call.current.start(s.clientSecret, s.model, pf.mic);
    } catch (e) {
      pf.mic.getTracks().forEach((tr) => tr.stop());
      const msg = (e as Error).message;
      setError(msg === "budget" ? t.errBudget : msg === "locked" ? t.errLocked : t.errVoice);
      setState("error");
    }
  }

  const live = state === "live" || state === "connecting";
  const checking = state === "checking";
  const playing = live || finale !== "none";
  const pct = Math.min(100, (turns / maxTurns) * 100);
  const heat = coach?.heat;
  const mood = moodOf(coach, strikes, finale);
  const done = finale === "spoiled" || finale === "lovely" || finale === "survived";

  return (
    <main className="table">
      <button className="back" onClick={onBack}>{t.picker}</button>
      <div className="seat">
        <div className={`portrait mood-${mood} ${speaking ? "speaking" : ""} ${finale.startsWith("spoiled") ? "angry" : ""}`} style={{ ["--pct" as string]: `${pct}%` }}>
          <Avatar persona={persona} mood={mood} />
          <Hearts burst={hearts} />
          <MoodTag t={t} mood={mood} name={persona.name.split(" ")[0]} />
        </div>
        <div>
          <h1 className="seat-name">{persona.name}</h1>
          <p className="muted">{c.tone}</p>
          <ModelBadge t={t} models={config.models} />
        </div>
        <div className="timer">
          <span className="turns">{t.turnOf(Math.min(turns, maxTurns), maxTurns)}</span>
          <span className="muted"> · {fmt(elapsed)}</span>
        </div>
      </div>

      <div className="table-main">
      {(heat !== undefined || playing) && (
        <div className="heat" aria-live="polite">
          <div className="heat-head">
            <span className="heat-label">🎯 {t.yourTone}</span>
            <span className="heat-right">
              <span className={`strikes s${strikes}`} title={t.strikesTitle}>
                {Array.from({ length: MAX_STRIKES }, (_, i) => (
                  <i key={i} className={i < strikes ? "on" : ""}>🌶️</i>
                ))}
              </span>
              <span className="heat-score" title={t.scoreHelp}>
                <span className="heat-num">{heat ?? "–"}</span>
                <span className="heat-unit">{t.yourScore}</span>
              </span>
            </span>
          </div>
          <ToneMeter t={t} tone={coach?.tone} why={coach?.why} />
          <StampShelf t={t} counts={stampCounts} />
        </div>
      )}

      {state === "mic_denied" && (
        <div className="banner">
          <strong>{t.micDenied}</strong> {t.micDeniedBody}
        </div>
      )}
      {state === "mic_silent" && (
        <div className="banner">
          <strong>{t.micSilent}</strong> {t.micSilentBody}
        </div>
      )}
      {state === "net_blocked" && (
        <div className="banner">
          <strong>{t.netBlocked}</strong> {t.netBlockedBody}{" "}
          <button className="link" onClick={() => void start(true)}>{t.tryAnyway}</button>
        </div>
      )}
      {finale === "spoiled_leaving" && (
        <div className="banner">
          <strong>😤 {t.leaving(persona.name)}</strong>
        </div>
      )}
      {finale === "survived_leaving" && (
        <div className="banner">
          <strong>🍰 {t.survivedLeaving(persona.name)}</strong>
        </div>
      )}
      {finale === "lovely_leaving" && (
        <div className="banner lovely">
          <strong>🥂 {t.toasting(persona.name)}</strong>
        </div>
      )}
      {done && (
        <>
          {finale !== "survived" && <Rain kind={finale === "lovely" ? "hearts" : "peppers"} />}
          <div className="spoiled-overlay" role="dialog" aria-modal="true" aria-labelledby="finale-title">
            <div className={`spoiled-card ${finale}`}>
              <div className="spoiled-art" aria-hidden>
                {finale === "lovely" ? (
                  <span className="saved-art">🎄💖</span>
                ) : finale === "survived" ? (
                  <span className="saved-art">🎄🍰</span>
                ) : (
                  <>
                    <span className="bauble-broken">🎄</span>
                    <span className="crack">💥</span>
                  </>
                )}
              </div>
              <h2 id="finale-title">{finale === "lovely" ? t.lovelyTitle : finale === "survived" ? t.survivedTitle : t.spoiledTitle}</h2>
              <p>
                {finale === "lovely" ? t.lovelyBody(persona.name, maxTurns) : finale === "survived" ? t.survivedBody(persona.name, maxTurns, strikes) : t.spoiledBody(persona.name)}
              </p>
              <StampShelf t={t} counts={stampCounts} />
              <div className="debrief-actions">
                <button className="cta" onClick={() => void finish()} disabled={judging}>
                  {judging ? t.judging : finale === "spoiled" ? t.seeDamage : t.seeScores}
                </button>
                <button className="cta ghost" onClick={() => void start()}>↻ {t.tryAgain}</button>
              </div>
            </div>
          </div>
        </>
      )}
      {micSilent && state === "live" && (
        <div className="banner warn-live">
          <strong>{t.cantHear}</strong> {t.cantHearBody}
        </div>
      )}
      {state === "dropped" && !wasLive.current && (
        <div className="banner">
          <strong>{t.noConnect}</strong> {t.noConnectBody}{" "}
          <button className="link" onClick={() => void start()}>{t.sitAgainLink}</button>.
        </div>
      )}
      {state === "dropped" && wasLive.current && finale === "none" && (
        <div className="banner">
          <strong>{t.dropped}</strong> {t.droppedBody}{" "}
          <button className="link" onClick={() => void finish()}>{t.scoreWhatWeHave}</button> {t.or}{" "}
          <button className="link" onClick={() => void start()}>{t.sitAgainLink}</button>.
        </div>
      )}
      {error && <div className="banner">{error}</div>}

      {tryLine && (
        <div className="try-line">
          <span className="try-label">{t.tryLine}</span>“{tryLine}”
        </div>
      )}

      <div className="tablecloth">
        <div className="place-settings" aria-hidden>🍽️ 🥂 🍗 🥖 🍷 🧀 🍽️</div>
        <StampPop t={t} stamps={coach?.stamps ?? []} tick={stampTick} />
        {paused && (
          <div className="paused-veil" role="status">
            <span>⏸ {t.pausedTitle(persona.name)}</span>
            <button className="cta" onClick={togglePause}>▶ {t.resume}</button>
          </div>
        )}
        <ol className="transcript" aria-live="polite" ref={transcriptRef}>
          {lines.length === 0 && <li className="hint">{checking ? t.checking : live ? t.pullingChair(persona.name) : t.headsetOn}</li>}
          {lines.map((l, i) => (
            <li key={i} className={l.speaker}>
              <span className="who">{l.speaker === "actor" ? persona.name : t.you}</span>
              {l.text}
            </li>
          ))}
          {partial.actor && (
            <li className="actor draft" aria-hidden>
              <span className="who">{persona.name}</span>
              {partial.actor}
            </li>
          )}
          {partial.user && (
            <li className="user draft" aria-hidden>
              <span className="who">{t.you}</span>
              {partial.user}
            </li>
          )}
        </ol>
      </div>

      <div className="controls">
        {coach && finale === "none" && (coach.hint || coach.hintsLeft === 0) && (
          <div className={`whisper ${hintVisible ? "show" : ""}`} onMouseEnter={() => setHintVisible(true)} role="status">
            <span className="whisper-tag">💡 {t.coach}</span>
            {coach.hint ? <span className="whisper-text">{coach.hint}</span> : <span className="whisper-text muted">{t.hintsLocked}</span>}
            {coach.hintsLeft !== null && coach.hintsLeft > 0 && <span className="whisper-left">{t.hintsLeft(coach.hintsLeft)}</span>}
          </div>
        )}
        {!live && state !== "dropped" && finale === "none" && (
          <button className="cta" onClick={() => void start()} disabled={judging || checking}>
            {checking ? t.checkingBtn : state === "idle" ? t.start : t.sitAgain}
          </button>
        )}
        {state === "live" && finale === "none" && (
          <button className="cta ghost pause-btn" onClick={togglePause} disabled={judging} aria-pressed={paused}>
            {paused ? `▶ ${t.resume}` : `⏸ ${t.pause}`}
          </button>
        )}
        {live && finale === "none" && (
          <button className="cta end" onClick={() => void finish()} disabled={judging}>
            {judging ? t.judging : t.end}
          </button>
        )}
      </div>
      </div>
    </main>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ---------------------------------------------------------------- report
function Report({
  t,
  lang,
  config,
  sceneId,
  onPicker,
  onRetry,
}: {
  t: T;
  lang: Lang;
  config: AppConfig;
  sceneId: string;
  onPicker: () => void;
  onRetry: (persona: Persona, tryLine?: string) => void;
}) {
  const [view, setView] = useState<SceneView | undefined>(
    PREVIEW ? previewFixture.full : undefined,
  );
  const [err, setErr] = useState<string>();

  useEffect(() => {
    if (!PREVIEW) api.scene(sceneId).then(setView).catch((e) => setErr((e as Error).message));
  }, [sceneId]);

  if (!view) return <main className="report"><p className="muted">{err === "not found" ? t.sceneNotFound : err ?? t.loading}</p></main>;
  const persona = config.personas.find((p) => p.id === view.personaId);
  const retry = (line?: string) => persona && onRetry(persona, line);
  const v = view.verdict;
  if (!v) {
    return (
      <main className="report">
        <h1>{t.notEnough}</h1>
        <p className="muted">{t.notEnoughBody}</p>
        <button className="cta" onClick={() => (persona ? retry() : onPicker())}>{t.backToTable}</button>
      </main>
    );
  }
  const full = isFullVerdict(v) ? v : undefined;
  const prev = view.previousBest ?? null;
  const delta = prev === null ? null : v.overall.score - prev;
  void lang;

  return (
    <main className="report">
      <div className="score-row">
        <div className="overall bauble-score" aria-label={`${v.overall.score} / 100`}>
          <span className="cap" aria-hidden />
          <span className="big">{v.overall.score}</span>
          <span className="of">/ 100</span>
        </div>
        <div>
          <p className="kicker">{v.overall.score >= 70 ? t.stayed : t.stayedMostly}</p>
          <p className="teaser">{v.teaser}</p>
          <span className={`progress ${delta === null ? "first" : delta > 0 ? "up" : delta < 0 ? "down" : "same"}`}>
            {delta === null ? t.firstTry : t.vsLast(delta)}
          </span>
        </div>
      </div>

      {view.live && view.live.outcome !== "ended" && (
        <div className={`outcome ${view.live.outcome}`}>
          {view.live.outcome === "lovely" ? t.outcomeLovely : view.live.outcome === "survived" ? t.outcomeSurvived : t.outcomeSpoiled}
        </div>
      )}

      <div className="chips">
        {SIGNALS.map((s) => (
          <Chip key={s.key} label={t.signals[s.key] ?? s.label} score={v.signals[s.key].score} rationale={full?.signals[s.key].rationale} />
        ))}
      </div>

      {view.live && Object.keys(view.live.stamps).length > 0 && (
        <Highlights t={t} counts={view.live.stamps} />
      )}

      {v.quote && (
        <blockquote className="quote">
          “{v.quote}”<cite>{t.atTable}</cite>
        </blockquote>
      )}

      {view.transcript.length > 0 && (
        <details className="report-transcript">
          <summary>
            {t.transcriptTitle} · {view.transcript.length}
          </summary>
          <ol className="transcript">
            {view.transcript.map((l, i) => (
              <li key={i} className={l.speaker}>
                <span className="who">{l.speaker === "actor" ? (persona?.name ?? "") : t.you}</span>
                {l.text}
              </li>
            ))}
          </ol>
        </details>
      )}

      {full ? (
        <Debrief t={t} v={full} onPicker={onPicker} onRetry={retry} />
      ) : (
        <>
          {persona && (
            <div className="controls">
              <button className="cta ghost" onClick={() => retry()}>↻ {t.tryAgain}</button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function Chip({ label, score, rationale }: { label: string; score: number; rationale?: string }) {
  return (
    <div className={`chip s${score}`} title={rationale}>
      <span className="chip-label">{label}</span>
      <span className="dots" aria-label={`${score} / 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <i key={i} className={i <= score ? "on" : ""} />
        ))}
      </span>
      {rationale && <span className="chip-why">{rationale}</span>}
    </div>
  );
}

function Debrief({ t, v, onPicker, onRetry }: { t: T; v: Verdict; onPicker: () => void; onRetry: (line?: string) => void }) {
  return (
    <section className="debrief">
      <h2>{t.whatWorked}</h2>
      <ul>
        {v.what_worked.map((w, i) => (
          <li key={i}>{w}</li>
        ))}
      </ul>
      <h2>{t.betterLine}</h2>
      <p className="better-line">“{v.better_line}”</p>
      <p className="muted">{v.overall.rationale}</p>
      <div className="debrief-actions">
        <button className="cta" onClick={() => onRetry(v.better_line)}>↻ {t.tryAgainLine}</button>
        <button className="cta ghost" onClick={onPicker}>{t.nextRelative}</button>
      </div>
    </section>
  );
}
