import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Pause, PencilLine, Play, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkBar } from "@/components/LinksEditor";
import type { ResourceLink, Task } from "@/lib/valuegap";
import {
  clearStored, clock, FOCUS_TIMER_KEY, isPaused, loadStored, pauseCountdown, playChime, resumeCountdown, saveStored,
  elapsedSeconds, secondsLeft, startCountdown, type Countdown,
} from "@/lib/timer";

/** spent: seconds from earlier countdowns on this step, so changing the length never loses time. */
type Timer = { length: number; countdown: Countdown; spent: number };
const STALE = 30 * 60000;
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";

/** Continue the countdown for this step if one is stored; a timer that ended long ago starts fresh. */
function restore(taskId: string): Timer {
  const now = Date.now();
  const s = loadStored<Timer & { taskId: string }>(FOCUS_TIMER_KEY);
  if (s && s.taskId === taskId && s.countdown && (isPaused(s.countdown) || (s.countdown.end ?? 0) > now - STALE)) return { length: s.length, countdown: s.countdown, spent: s.spent ?? 0 };
  return { length: 5, countdown: startCountdown(5, now), spent: 0 };
}

export default function FocusSession({ task, projectTitle, links, heldLinks = [], scratch, setScratch, onSave, onComplete, onBack, onPark, onNote }: {
  task: Task; projectTitle: string; links?: ResourceLink[] | undefined; heldLinks?: ResourceLink[]; scratch: string; setScratch: (s: string) => void;
  onSave: () => void; onComplete: (spentSec: number) => void; onBack: () => void; onPark: (note: string, spentSec: number) => void; onNote: (note: string) => void;
}) {
  const [{ length, countdown, spent }, setTimer] = useState(() => restore(task.id));
  const [, tick] = useState(0);
  const [note, setNote] = useState(task.resumeNote ?? "");
  const [saved, setSaved] = useState(false);
  const paused = isPaused(countdown);
  const left = secondsLeft(countdown, Date.now());
  const before = useRef(left);

  const worked = () => spent + elapsedSeconds(length, countdown, Date.now());
  const restart = (minutes: number) => setTimer({ length: minutes, countdown: startCountdown(minutes, Date.now()), spent: worked() });
  // Pausing only stops the clock: the step stays open and nothing is left behind.
  const togglePause = () => setTimer((t) => ({ ...t, countdown: paused ? resumeCountdown(t.countdown, Date.now()) : pauseCountdown(t.countdown, Date.now()) }));
  const finish = () => { clearStored(FOCUS_TIMER_KEY); onComplete(worked()); };

  useEffect(() => { saveStored(FOCUS_TIMER_KEY, { taskId: task.id, length, countdown, spent }); }, [task.id, length, countdown, spent]);
  useEffect(() => {
    if (paused) return;
    const i = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(i);
  }, [paused]);
  useEffect(() => {
    if (before.current > 0 && left === 0) playChime();
    before.current = left;
  }, [left]);

  return (
    <section className="animate-fade-up mx-auto max-w-2xl">
      <p className={eyebrow + " text-center"}>{projectTitle}</p>
      <h1 className="mt-5 text-center text-4xl leading-[1.1] md:text-[42px] lg:text-5xl">{task.title}</h1>
      <LinkBar links={links} held={heldLinks} center className="mt-6" />
      <div className="mt-10 flex flex-col items-center gap-5">
        <span role="timer" aria-label={tr("Time remaining")} className="text-center font-serif text-6xl font-light tabular-nums tracking-tight">{clock(left)}</span>
        <div className="flex flex-wrap items-center justify-center gap-1" aria-label={tr("Session length")}>
          {[5, 15, 25, 45].map((m) => <Button key={m} variant={length === m ? "secondary" : "ghost"} size="sm" aria-pressed={length === m} onClick={() => restart(m)}>{m} {tr("min")}</Button>)}
        </div>
        {left > 0 && <Button variant={paused ? "default" : "outline"} size="lg" className="h-11 px-6 text-sm" onClick={togglePause}>{paused ? <><Play /> {tr("Resume")}</> : <><Pause /> {tr("Pause")}</>}</Button>}
      </div>
      {paused && (
        <div role="region" aria-labelledby="pause-title" className="animate-fade-up mt-8 rounded-2xl border bg-card p-6 sm:p-8">
          <h2 id="pause-title" className="text-2xl">{tr("Paused – you are still on this step")}</h2>
          <p role="status" className="mt-2 text-sm text-muted-foreground">{tr("Time stands still until you resume.")}</p>
          <label htmlFor="pause-note" className="mt-5 block text-sm font-medium">{tr("Where were you? (optional)")}</label>
          <textarea id="pause-note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => onNote(note)} rows={2} placeholder={tr("A quick note for when you come back")}
            className="mt-2 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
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
        <p className="flex items-center gap-2 border-b px-6 py-3 text-xs text-muted-foreground"><PencilLine size={13} /> {tr("Scratchpad")}</p>
        <textarea aria-label={tr("Scratchpad")} value={scratch} onChange={(e) => { setScratch(e.target.value); setSaved(false); }} rows={6} placeholder={tr("Capture a thought…")} className="block w-full resize-none bg-transparent px-6 py-5 text-sm leading-relaxed outline-hidden" />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-3">
          <p role="status" className={`flex min-w-0 items-center gap-2 text-sm ${saved ? "text-success-deep" : "text-muted-foreground"}`}>
            {saved ? <><Check size={15} className="shrink-0" /> {tr("Saved. You'll find the note in the Idea & Thought Archive in the menu.")}</> : scratch.trim() ? tr("Not saved yet.") : ""}
          </p>
          <Button variant="outline" size="sm" className="ml-auto" disabled={!scratch.trim()} onClick={() => { onSave(); setSaved(true); }}><Save /> {tr("Save note")}</Button>
        </div>
      </div>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Button variant="ghost" size="lg" className="h-11 px-5 text-sm text-muted-foreground" onClick={onBack}>{tr("Back")}</Button>
        <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={() => { clearStored(FOCUS_TIMER_KEY); onPark(note, worked()); }}>{tr("Stop here for now")}</Button>
        {left > 0 && <Button size="lg" className="h-11 px-6 text-sm" onClick={finish}><Check /> {tr("Complete the step")}</Button>}
      </div>
    </section>
  );
}

/** Shown in place of the timer when a step is checked off: nothing continues until the user chooses. */
export function StepDone({ doneTitle, projectTitle, next, onNext, onDone }: {
  doneTitle: string; projectTitle: string; next: Task | undefined; onNext: () => void; onDone: () => void;
}) {
  return (
    <section className="animate-fade-up mx-auto max-w-2xl text-center">
      <p className={eyebrow}>{projectTitle}</p>
      <span className="mx-auto mt-8 grid h-14 w-14 place-items-center rounded-full bg-success-soft text-success-deep"><Check size={26} /></span>
      <h1 className="mt-6 text-4xl leading-[1.1] md:text-[42px] lg:text-5xl">{tr("Well done, one step completed")}</h1>
      <p className="mt-4 text-muted-foreground">{doneTitle}</p>
      <div className="mt-10 rounded-2xl border bg-card p-7 text-left sm:p-8">
        <h2 className="text-2xl">{tr("What would you like to do now?")}</h2>
        {next
          ? <><p className={eyebrow + " mt-6"}>{tr("Next step")}</p><p className="mt-2 text-[19px] font-medium leading-[1.35]">{next.title}</p></>
          : <p className="mt-3 text-sm text-muted-foreground">{tr("Nothing more is waiting for you here today.")}</p>}
        <div className="mt-7 flex flex-wrap gap-3">
          {next && <Button size="lg" className="h-11 px-6 text-sm" onClick={onNext}>{tr("Move on to the next step")} <ArrowRight /></Button>}
          <Button variant={next ? "outline" : "default"} size="lg" className="h-11 px-6 text-sm" onClick={onDone}>{tr("Done for now")}</Button>
        </div>
      </div>
    </section>
  );
}
