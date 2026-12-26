import { tr } from "./i18n";
import { isFinished, type AppData, type Project } from "./valuegap";

/** Whether the time history may follow a new plan to the AI. Kept in this browser only, off until the user switches it on. */
export const SHARE_TIME_KEY = "ypper_share_time_history";
export const loadShareTime = (): boolean => { try { return localStorage.getItem(SHARE_TIME_KEY) === "1"; } catch { return false; } };
export const saveShareTime = (on: boolean): void => { try { localStorage.setItem(SHARE_TIME_KEY, on ? "1" : "0"); } catch {} };

/** Rounded numbers only. Nothing here can hold a name, a step text or a note. */
export type TimeStats = {
  scope: "area" | "all";
  projects: number;
  steps: number; stepMinutes: number | null; stepRatio: number | null;
  sessions: number; sessionMinutes: number | null;
  finished: number; finishedHours: number | null; finishedDays: number | null;
};

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
};
const toStep = (n: number | null, step: number) => (n === null ? null : Math.max(step, Math.round(n / step) * step));
const minutesOf = (n: number | null) => (n === null ? null : n < 5 ? Math.max(1, Math.round(n)) : Math.round(n / 5) * 5);

function stats(data: AppData, pool: Project[], scope: TimeStats["scope"]): TimeStats | null {
  const ids = new Set(pool.map((p) => p.id));
  const sessions = data.sessions.filter((s) => s.ambitionId && ids.has(s.ambitionId) && s.minutes > 0);
  const stepMin: number[] = [], ratio: number[] = [], hours: number[] = [], days: number[] = [];
  let projects = 0;
  for (const p of pool) {
    const done = p.phases.flatMap((ph) => ph.tasks).filter((t) => t.done);
    const measured = done.filter((t) => (t.spentSec ?? 0) > 0);
    measured.forEach((t) => {
      const min = (t.spentSec ?? 0) / 60;
      stepMin.push(min);
      if (t.minutes > 0) ratio.push(min / t.minutes);
    });
    const total = measured.reduce((n, t) => n + (t.spentSec ?? 0) / 60, 0) + sessions.filter((s) => s.ambitionId === p.id).reduce((n, s) => n + s.minutes, 0);
    if (total <= 0) continue;
    projects++;
    if (!isFinished(p)) continue;
    hours.push(total / 60);
    const last = Math.max(...done.map((t) => Date.parse(t.doneAt ?? "")).filter((n) => !Number.isNaN(n)), Number.NEGATIVE_INFINITY);
    const first = Date.parse(p.createdAt);
    if (Number.isFinite(last) && !Number.isNaN(first)) days.push(Math.max(1, Math.round((last - first) / 86400000)));
  }
  if (!stepMin.length && !sessions.length) return null;
  return {
    scope, projects,
    steps: stepMin.length, stepMinutes: minutesOf(median(stepMin)), stepRatio: toStep(median(ratio), 0.5),
    sessions: sessions.length, sessionMinutes: minutesOf(median(sessions.map((s) => s.minutes))),
    finished: hours.length, finishedHours: toStep(median(hours), 0.5), finishedDays: toStep(median(days), 1),
  };
}

/** Measured pace from earlier projects: the same area of life when it has any, otherwise everything. Null when nothing is measured yet. */
export function timeHistory(data: AppData, areaId: string | null): TimeStats | null {
  const inArea = areaId ? stats(data, data.projects.filter((p) => p.areaId === areaId), "area") : null;
  return inArea ?? stats(data, data.projects, "all");
}

/** The one line that may follow a new plan to the AI. It is built from the rounded numbers alone. */
export function timeHistoryLine(s: TimeStats): string {
  const parts = [
    `${tr("Earlier projects counted")}: ${s.projects} (${s.scope === "area" ? tr("same area of life") : tr("all areas")})`,
  ];
  if (s.steps && s.stepMinutes !== null) parts.push(
    tr("Finished steps measured: {n}, typically {m} min each", { n: s.steps, m: s.stepMinutes })
    + (s.stepRatio !== null ? `, ${tr("about {r} times the planned time", { r: s.stepRatio })}` : ""));
  if (s.sessions && s.sessionMinutes !== null) parts.push(tr("Work sessions: {n}, typically {m} min each", { n: s.sessions, m: s.sessionMinutes }));
  if (s.finished && s.finishedHours !== null) parts.push(
    tr("A finished project took about {h} hours of focused time", { h: s.finishedHours })
    + (s.finishedDays !== null ? ` ${tr("over {d} days", { d: s.finishedDays })}` : ""));
  return `${tr("Time history (numbers only)")}: ${parts.join(" · ")}`;
}
