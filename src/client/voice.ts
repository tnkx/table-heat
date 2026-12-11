// Browser side of the Realtime call: WebRTC straight to OpenAI using a
// short-lived client secret minted by our server. Transcript comes from
// data-channel events; the browser never computes or submits scores.
import type { TranscriptLine } from "../shared/personas.ts";

export type VoiceState =
  | "idle"
  | "checking"
  | "connecting"
  | "live"
  | "ended"
  | "mic_denied"
  | "mic_silent"
  | "net_blocked"
  | "dropped"
  | "error";

export interface VoiceHandlers {
  onState: (s: VoiceState) => void;
  onLine: (line: TranscriptLine) => void;
  onActorSpeaking: (speaking: boolean) => void;
  /** True while the mic has sent pure digital silence for a while during the scene. */
  onMicSilent?: (silent: boolean) => void;
  /** Live, still-growing text for the line being spoken right now (null clears it). */
  onPartial?: (speaker: "actor" | "user", text: string | null) => void;
}

const MIC_TIMEOUT_MS = 12_000;
const CONNECT_TIMEOUT_MS = 12_000;
const SILENCE_PROBE_MS = 1_500;
const LIVE_SILENCE_MS = 6_000;
// Peak amplitude below this is digital silence (a dead or muted input), not a quiet room.
const SILENCE_PEAK = 0.002;

// Some browsers (embedded webviews, blocked sites) never settle getUserMedia.
// Fail fast on a known denial and time out an unanswered prompt.
async function getMic(): Promise<MediaStream> {
  try {
    const p = await navigator.permissions?.query({ name: "microphone" as PermissionName });
    if (p?.state === "denied") throw new Error("mic denied");
  } catch (e) {
    if ((e as Error).message === "mic denied") throw e;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("mic timeout")), MIC_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Measures the peak input level of a stream. Returns a sampler and a cleanup. */
function levelMeter(stream: MediaStream) {
  const ctx = new AudioContext();
  const src = ctx.createMediaStreamSource(stream);
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  src.connect(an);
  const buf = new Float32Array(an.fftSize);
  void ctx.resume().catch(() => undefined);
  return {
    peak() {
      an.getFloatTimeDomainData(buf);
      let m = 0;
      for (const v of buf) m = Math.max(m, Math.abs(v));
      return m;
    },
    close() {
      src.disconnect();
      void ctx.close().catch(() => undefined);
    },
  };
}

async function micIsSilent(stream: MediaStream): Promise<boolean> {
  const meter = levelMeter(stream);
  let peak = 0;
  const until = performance.now() + SILENCE_PROBE_MS;
  while (performance.now() < until) {
    await new Promise((r) => setTimeout(r, 100));
    peak = Math.max(peak, meter.peak());
  }
  meter.close();
  return peak < SILENCE_PEAK;
}

/**
 * Can this network do WebRTC over UDP? Ask a public STUN server for our public address.
 * Venue Wi-Fi that blocks UDP returns no "srflx" candidate. Resolves within ~3 s.
 */
async function udpReachable(): Promise<boolean> {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] });
  try {
    pc.createDataChannel("probe");
    const found = new Promise<boolean>((resolve) => {
      pc.onicecandidate = (e) => {
        if (e.candidate?.type === "srflx" || e.candidate?.candidate.includes(" typ srflx")) resolve(true);
        if (!e.candidate) resolve(false);
      };
      setTimeout(() => resolve(false), 3_000);
    });
    await pc.setLocalDescription(await pc.createOffer());
    return await found;
  } catch {
    return false;
  } finally {
    pc.close();
  }
}

export type PreflightResult =
  | { ok: true; mic: MediaStream }
  | { ok: false; reason: "mic_denied" | "mic_silent" | "net_blocked" };

/**
 * Runs before a scene is created (so nothing is spent): mic permission, mic actually sends sound,
 * and the network can carry live audio. `skipNetwork` lets the user try anyway.
 */
export async function preflight(skipNetwork = false): Promise<PreflightResult> {
  const net = skipNetwork ? Promise.resolve(true) : udpReachable();
  let mic: MediaStream;
  try {
    mic = await getMic();
  } catch {
    return { ok: false, reason: "mic_denied" };
  }
  const [silent, udp] = await Promise.all([micIsSilent(mic), net]);
  if (silent || !udp) {
    mic.getTracks().forEach((t) => t.stop());
    return { ok: false, reason: silent ? "mic_silent" : "net_blocked" };
  }
  return { ok: true, mic };
}

export class VoiceCall {
  private pc?: RTCPeerConnection;
  private dc?: RTCDataChannel;
  private mic?: MediaStream;
  private audio = new Audio();
  private ended = false;
  private silenceTimer?: ReturnType<typeof setInterval>;
  private meter?: ReturnType<typeof levelMeter>;

  constructor(private h: VoiceHandlers) {
    this.audio.autoplay = true;
  }

  /** Pass the stream from preflight() to reuse it; otherwise the mic is requested here. */
  async start(clientSecret: string, model: string, mic?: MediaStream) {
    this.h.onState("connecting");
    try {
      this.mic = mic ?? (await getMic());
    } catch {
      this.h.onState("mic_denied");
      return;
    }
    try {
      await this.connect(clientSecret, model);
    } catch (e) {
      console.error("voice connect failed", e);
      const timedOut = (e as Error).message === "connect timeout";
      this.stop();
      this.h.onState(timedOut ? "net_blocked" : "error");
    }
  }

  private async connect(clientSecret: string, model: string) {
    if (!this.mic) throw new Error("no mic");
    const pc = (this.pc = new RTCPeerConnection());
    pc.ontrack = (e) => (this.audio.srcObject = e.streams[0] ?? null);
    for (const t of this.mic.getAudioTracks()) pc.addTrack(t, this.mic);

    const dc = (this.dc = pc.createDataChannel("oai-events"));
    dc.onmessage = (m) => this.onEvent(JSON.parse(m.data as string));

    // The line must open within CONNECT_TIMEOUT_MS, or the network is too slow / blocks live audio.
    const opened = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("connect timeout")), CONNECT_TIMEOUT_MS);
      dc.onopen = () => {
        clearTimeout(timer);
        resolve();
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          clearTimeout(timer);
          reject(new Error("connect timeout"));
        }
      };
    });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const res = await fetch(`https://api.openai.com/v1/realtime/calls?model=${encodeURIComponent(model)}`, {
      method: "POST",
      body: offer.sdp,
      headers: { Authorization: `Bearer ${clientSecret}`, "Content-Type": "application/sdp" },
    });
    if (!res.ok) throw new Error(`realtime call ${res.status}`);
    await pc.setRemoteDescription({ type: "answer", sdp: await res.text() });
    await opened;

    // Live from here on: drops are reported as "dropped" (transcript kept).
    pc.onconnectionstatechange = () => {
      if (!this.ended && (pc.connectionState === "failed" || pc.connectionState === "disconnected")) {
        this.h.onState("dropped");
      }
    };
    dc.onclose = () => !this.ended && this.h.onState("dropped");
    this.h.onState("live");
    this.watchSilence();
    // Let the relative open the scene. A small in-world cue (not shown in the transcript) keeps the
    // first line in character instead of "all right, let me start…".
    dc.send(
      JSON.stringify({
        type: "conversation.item.create",
        item: { type: "message", role: "user", content: [{ type: "input_text", text: "(I sit down next to you at the holiday table.)" }] },
      }),
    );
    dc.send(JSON.stringify({ type: "response.create" }));
  }

  private watchSilence() {
    if (!this.mic || !this.h.onMicSilent) return;
    try {
      this.meter = levelMeter(this.mic);
    } catch {
      return;
    }
    let silentSince = performance.now();
    let flagged = false;
    this.silenceTimer = setInterval(() => {
      const now = performance.now();
      if (this.paused || (this.meter?.peak() ?? 1) >= SILENCE_PEAK) silentSince = now;
      const silent = now - silentSince > LIVE_SILENCE_MS;
      if (silent !== flagged) {
        flagged = silent;
        this.h.onMicSilent?.(silent);
      }
    }, 500);
  }

  private actorDraft = "";
  private userDraft = "";

  private onEvent(e: { type: string; transcript?: string; delta?: string }) {
    switch (e.type) {
      // Live text while it is being said.
      case "response.output_audio_transcript.delta":
      case "response.audio_transcript.delta":
        this.actorDraft += e.delta ?? "";
        this.h.onPartial?.("actor", this.actorDraft);
        break;
      case "input_audio_buffer.speech_started":
        this.userDraft = "";
        this.h.onPartial?.("user", "…");
        break;
      case "conversation.item.input_audio_transcription.delta":
        this.userDraft += e.delta ?? "";
        this.h.onPartial?.("user", this.userDraft || "…");
        break;
      // Final lines.
      case "conversation.item.input_audio_transcription.completed":
        this.userDraft = "";
        this.h.onPartial?.("user", null);
        if (e.transcript?.trim()) this.h.onLine({ speaker: "user", text: e.transcript.trim() });
        break;
      case "response.output_audio_transcript.done":
      case "response.audio_transcript.done":
        this.actorDraft = "";
        this.h.onPartial?.("actor", null);
        if (e.transcript?.trim()) this.h.onLine({ speaker: "actor", text: e.transcript.trim() });
        break;
      case "output_audio_buffer.started":
        this.h.onActorSpeaking(true);
        break;
      case "output_audio_buffer.stopped":
        this.h.onActorSpeaking(false);
        break;
      case "response.done":
        this.h.onActorSpeaking(false);
        if (this.actorDraft) {
          this.actorDraft = "";
          this.h.onPartial?.("actor", null);
        }
        break;
    }
  }

  private paused = false;

  /** Pause: mute the mic, silence the actor mid-sentence, keep the line open. Resume undoes it. */
  setPaused(paused: boolean) {
    this.paused = paused;
    this.mic?.getAudioTracks().forEach((t) => (t.enabled = !paused));
    this.audio.muted = paused;
    if (paused && this.dc?.readyState === "open") {
      this.dc.send(JSON.stringify({ type: "response.cancel" }));
      this.dc.send(JSON.stringify({ type: "output_audio_buffer.clear" }));
    }
    if (paused) this.h.onActorSpeaking(false);
  }

  /** One scripted beat from the actor (e.g. leaving the table). Overrides instructions for that response only. */
  say(instructions: string) {
    if (this.dc?.readyState !== "open") return;
    this.dc.send(JSON.stringify({ type: "response.cancel" }));
    this.dc.send(JSON.stringify({ type: "response.create", response: { instructions } }));
  }

  stop() {
    this.ended = true;
    clearInterval(this.silenceTimer);
    this.meter?.close();
    this.dc?.close();
    this.pc?.close();
    this.mic?.getTracks().forEach((t) => t.stop());
    this.audio.srcObject = null;
    this.h.onMicSilent?.(false);
    this.h.onState("ended");
  }
}

/** Scripted stage path (docs/DEMO.md) for UI work and as a no-network fallback. */
export const SCRIPTED_DEMO: TranscriptLine[] = [
  { speaker: "actor", text: "So, when are you having kids? We were just talking about your cousin's baby — so sweet." },
  { speaker: "user", text: "I love that for them. I am not getting into my plans at the table — pass the gratin?" },
  { speaker: "actor", text: "I am only asking because we are not getting any younger, and your mother and I were saying…" },
  { speaker: "user", text: "I know you are asking because you care. I am keeping that private, and I would rather toast why we are here. What is in this sauce? It is very good." },
];
