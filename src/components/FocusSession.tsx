import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { Check, Pause, PencilLine, Play, Save, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkBar } from "@/components/LinksEditor";
import type { ResourceLink, Task } from "@/lib/valuegap";
import {
  clearStored, clock, FOCUS_TIMER_KEY, isPaused, loadStored, pauseCountdown, playChime, resumeCountdown, saveStored,
  secondsLeft, startCountdown, type Countdown,
} from "@/lib/timer";

type Timer = { length: number; countdown: Countdown };
const STALE = 30 * 60000;

/** Continue the countdown for this step if one is stored; a timer that ended long ago starts fresh. */
function restore(taskId: string): Timer {
  const now = Date.now();
  const s = loadStored<Timer & { taskId: string }>(FOCUS_TIMER_KEY);
  if (s && s.taskId === taskId && s.countdown && (isPaused(s.countdown) || (s.countdown.end ?? 0) > now - STALE)) return { length: s.length, countdown: s.countdown };
  return { length: 5, countdown: startCountdown(5, now) };
}

export default function FocusSession({ task, projectTitle, links, heldLinks = 0, scratch, setScratch, onSave, onComplete, onBack, onPark }: {
  task: Task; projectTitle: string; links?: ResourceLink[] | undefined; heldLinks?: number; scratch: string; setScratch: (s: string) => void;
  onSave: () => void; onComplete: () => void; onBack: () => void; onPark: (note: string) => void;
}) {
  const [{ length, countdown }, setTimer] = useState(() => restore(task.id));
  const [, tick] = useState(0);
  const [parking, setParking] = useState(false);
  const [note, setNote] = useState(task.resumeNote ?? "");
  const [saved, setSaved] = useState(false);
  const paused = isPaused(countdown);
  const left = secondsLeft(countdown, Date.now());
  const before = useRef(left);

  const restart = (minutes: number) => setTimer({ length: minutes, countdown: startCountdown(minutes, Date.now()) });
  const togglePause = () => setTimer((t) => ({ ...t, countdown: paused ? resumeCountdown(t.countdown, Date.now()) : pauseCountdown(t.countdown, Date.now()) }));
  const finish = () => { clearStored(FOCUS_TIMER_KEY); onComplete(); };

  useEffect(() => { saveStored(FOCUS_TIMER_KEY, { taskId: task.id, length, countdown }); }, [task.id, length, countdown]);
  useEffect(() => {
    if (paused) return;
    const i = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(i);
  }, [paused]);
  useEffect(() => {
    if (before.current > 0 && left === 0) playChime();
    before.current = left;
  }, [left]);
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(false), 2200); return () => clearTimeout(t); }, [saved]);

  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <p className="text-center text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre">{projectTitle}</p>
      <h1 className="mt-5 text-center text-4xl leading-[1.1] md:text-[42px] lg:text-5xl">{task.title}</h1>
      <LinkBar links={links} held={heldLinks} center className="mt-6" />
      <div className="mt-10 flex flex-col items-center gap-5">
        <span role="timer" aria-label={tr("Time remaining")} className="text-center font-serif text-6xl font-light tabular-nums tracking-tight">{clock(left)}</span>
        {paused && <p role="status" className="-mt-2 text-sm text-muted-foreground">{tr("Paused – time stands still until you resume.")}</p>}
        <div className="flex flex-wrap items-center justify-center gap-1" aria-label={tr("Session length")}>
          {[5, 15, 25, 45].map((m) => <Button key={m} variant={length === m ? "secondary" : "ghost"} size="sm" aria-pressed={length === m} onClick={() => restart(m)}>{m} {tr("min")}</Button>)}
          <span className="mx-2 hidden h-5 w-px bg-border sm:block" />
          {left > 0 && <Button variant="outline" size="sm" onClick={togglePause}>{paused ? <><Play /> {tr("Resume")}</> : <><Pause /> {tr("Pause the timer")}</>}</Button>}
          <Button variant="outline" size="sm" aria-expanded={parking} onClick={() => setParking(!parking)}><StickyNote /> {tr("Park")}</Button>
        </div>
      </div>
      {parking && (
        <div role="region" aria-labelledby="park-title" className="animate-fade-up mt-8 rounded-2xl border bg-card p-6 sm:p-8">
          <h2 id="park-title" className="text-2xl">{tr("Where were you?")}</h2>
          <label htmlFor="park-note" className="mt-2 block text-sm text-muted-foreground">{tr("A quick note for next time")}</label>
          <textarea id="park-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-3 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setParking(false)}>{tr("Cancel")}</Button>
            <Button onClick={() => { clearStored(FOCUS_TIMER_KEY); onPark(note); }}>{tr("Save as started")}</Button>
          </div>
        </div>
      )}
      {left === 0 && <div role="status" className="mt-10 rounded-2xl border bg-success-soft px-6 py-7 text-center">
        <p className="mb-4 font-medium">{tr("The focus session is over. What feels right now?")}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button onClick={() => restart(length)}>{tr("I'm in flow – continue the focus session")}</Button>
          <Button variant="outline" onClick={finish}>{tr("Done with the step")}</Button>
        </div>
      </div>}
      <div className="mt-12 overflow-hidden rounded-2xl border bg-card">
        <div className="flex items-center justify-between gap-2 border-b py-2 pl-6 pr-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-2"><PencilLine size={13} /> {tr("Scratchpad")}</span>
          <div className="flex items-center gap-2">{saved && <span role="status">{tr("Saved to the archive")}</span>}<Button variant="ghost" size="sm" disabled={!scratch.trim()} onClick={() => { onSave(); setSaved(true); }}><Save /> {tr("Save")}</Button></div>
        </div>
        <textarea aria-label={tr("Scratchpad")} value={scratch} onChange={(e) => setScratch(e.target.value)} rows={6} placeholder={tr("Capture a thought…")} className="block w-full resize-none bg-transparent px-6 py-5 text-sm leading-relaxed outline-hidden" />
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={onBack}>{tr("Back")}</Button>
        {left > 0 && <Button size="lg" className="h-11 px-6 text-sm" onClick={finish}><Check /> {tr("Complete the step")}</Button>}
      </div>
    </section>
  );
}
