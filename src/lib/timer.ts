import { tr } from "./i18n";

/** A countdown that survives navigation: it stores when it ends, or how much is left while paused. */
export type Countdown = { end: number | null; pausedLeft: number | null };

export const startCountdown = (minutes: number, now: number): Countdown => ({ end: now + minutes * 60000, pausedLeft: null });

/** Whole seconds left. A paused countdown never moves. */
export const secondsLeft = (c: Countdown, now: number): number =>
  c.pausedLeft ?? (c.end === null ? 0 : Math.max(0, Math.ceil((c.end - now) / 1000)));

/** Seconds the clock has actually run in this countdown; paused time is never counted. */
export const elapsedSeconds = (lengthMinutes: number, c: Countdown, now: number): number =>
  Math.max(0, Math.round(lengthMinutes * 60) - secondsLeft(c, now));

export const isPaused = (c: Countdown) => c.pausedLeft !== null;

export const pauseCountdown = (c: Countdown, now: number): Countdown =>
  isPaused(c) ? c : { end: null, pausedLeft: secondsLeft(c, now) };

export const resumeCountdown = (c: Countdown, now: number): Countdown =>
  c.pausedLeft === null ? c : { end: now + c.pausedLeft * 1000, pausedLeft: null };

export const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** The quiet way to tell the time: whole minutes, never ticking seconds. */
export const calmClock = (s: number): string =>
  s <= 0 ? tr("Time is up") : s < 60 ? tr("Less than a minute left") : tr("About {n} min left", { n: Math.round(s / 60) });

/** How much of the countdown has passed, from 0 to 1. */
export const progressOf = (lengthMinutes: number, left: number): number =>
  lengthMinutes > 0 ? Math.min(1, Math.max(0, 1 - left / (lengthMinutes * 60))) : 1;

/* ---------- Kept only in this browser, outside the app-data sync ---------- */
export const FOCUS_TIMER_KEY = "ypper_focus_timer";
export const WORK_SESSION_KEY = "ypper_work_session";
export const CHIME_KEY = "ypper_session_chime";
export const EXACT_CLOCK_KEY = "ypper_exact_clock";

export function loadStored<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function saveStored(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
export function clearStored(key: string): void {
  try { localStorage.removeItem(key); } catch {}
}

/** A soft two-note chime. Browsers may stay silent until the user has interacted with the page. */
export function playChime(): void {
  try {
    const audio = new AudioContext();
    [660, 880].forEach((freq, i) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.connect(gain); gain.connect(audio.destination);
      osc.frequency.value = freq;
      const t = audio.currentTime + i * 0.28;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.07, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.start(t); osc.stop(t + 0.65);
      if (i === 1) osc.onended = () => { void audio.close(); };
    });
  } catch { /* Sound is optional. */ }
}

export function askToNotify(): void {
  try { if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission(); } catch {}
}
export function notify(title: string, body: string): void {
  try { if ("Notification" in window && Notification.permission === "granted" && document.hidden) new Notification(title, { body }); } catch {}
}
