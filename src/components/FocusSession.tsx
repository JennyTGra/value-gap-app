import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Pause, Play, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LinkBar } from "@/components/LinksEditor";
import type { ResourceLink, Task } from "@/lib/valuegap";
import {
  calmClock, clearStored, clock, EXACT_CLOCK_KEY, FOCUS_TIMER_KEY, progressOf, isPaused, loadStored, pauseCountdown, playChime, resumeCountdown, saveStored,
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
  // The clock is quiet by default: whole minutes and a thin line. Exact seconds are a choice.
  const [exact, setExact] = useState(false);
  const [lengths, setLengths] = useState(false);
  const [pad, setPad] = useState(() => scratch.trim().length > 0);
  // Stopping without finishing: a note, the minutes that were given, and nothing more.
  const [leaving, setLeaving] = useState<{ minutes: string; measured: number; wasRunning: boolean } | null>(null);
  const paused = isPaused(countdown);
  const left = secondsLeft(countdown, Date.now());
  const before = useRef(left);

  const worked = () => spent + elapsedSeconds(length, countdown, Date.now());
  const restart = (minutes: number) => setTimer({ length: minutes, countdown: startCountdown(minutes, Date.now()), spent: worked() });
  // Pausing only stops the clock: the step stays open and nothing is left behind.
  const togglePause = () => setTimer((t) => ({ ...t, countdown: isPaused(t.countdown) ? resumeCountdown(t.countdown, Date.now()) : pauseCountdown(t.countdown, Date.now()) }));
  const finish = () => { clearStored(FOCUS_TIMER_KEY); onComplete(worked()); };
  // Works at any time, also at 00:00: the clock stands still while the note is written.
  const startLeaving = () => {
    const measured = Math.round(worked() / 60);
    const wasRunning = !paused && left > 0;
    if (wasRunning) togglePause();
    setLeaving({ minutes: String(measured), measured, wasRunning });
  };
  const keepGoing = () => { if (leaving?.wasRunning) togglePause(); setLeaving(null); };
  const stopHere = () => {
    if (!leaving) return;
    const typed = Math.max(0, Math.round(Number(leaving.minutes) || 0));
    // The measured seconds are kept as they are unless the user corrected the minutes.
    const seconds = typed === leaving.measured ? worked() : typed * 60;
    clearStored(FOCUS_TIMER_KEY);
    onPark(note, seconds);
  };

  useEffect(() => { setExact(loadStored<boolean>(EXACT_CLOCK_KEY) === true); }, []);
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

  const quiet = "text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
  const field = "mt-2 w-full rounded-xl border bg-background p-4 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring";

  return (
    <section className="animate-fade-up mx-auto max-w-xl">
      <p className={eyebrow + " text-center"}>{projectTitle}</p>
      <h1 className="mt-5 text-center text-4xl leading-[1.1] md:text-[42px]">{task.title}</h1>

      <div className="mt-10 flex flex-col items-center gap-3">
        <div aria-hidden="true" className="h-0.5 w-full max-w-56 overflow-hidden rounded-full bg-border">
          <div className="h-full rounded-full bg-foreground/50 transition-[width] duration-1000 ease-linear" style={{ width: `${progressOf(length, left) * 100}%` }} />
        </div>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span role="timer" aria-label={tr("Time remaining")} className="tabular-nums">{exact ? clock(left) : calmClock(left)}</span>
          {paused && left > 0 && <span>· {tr("Paused")}</span>}
          <button type="button" className="text-xs underline underline-offset-4 hover:text-foreground" aria-pressed={exact} onClick={() => { saveStored(EXACT_CLOCK_KEY, !exact); setExact(!exact); }}>{exact ? tr("Hide exact time") : tr("Show exact time")}</button>
        </p>
      </div>

      {/* The tools sit right under the timer, always in reach. */}
      <LinkBar links={links} held={heldLinks} center className="mt-6" />

      {!leaving && left > 0 && (
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Button variant={paused ? "default" : "outline"} size="lg" className="h-11 px-6 text-sm" onClick={togglePause}>{paused ? <><Play /> {tr("Resume")}</> : <><Pause /> {tr("Pause")}</>}</Button>
          <Button variant={paused ? "outline" : "default"} size="lg" className="h-11 px-6 text-sm" onClick={finish}><Check /> {tr("Complete the step")}</Button>
        </div>
      )}

      {!leaving && paused && left > 0 && (
        <div role="region" aria-labelledby="pause-title" className="animate-fade-up mt-8 rounded-2xl border bg-card p-6 sm:p-8">
          <h2 id="pause-title" className="text-2xl">{tr("Paused – you are still on this step")}</h2>
          <p role="status" className="mt-2 text-sm text-muted-foreground">{tr("Time stands still until you resume.")}</p>
          <label htmlFor="pause-note" className="mt-5 block text-sm font-medium">{tr("Where were you? (optional)")}</label>
          <textarea id="pause-note" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => onNote(note)} rows={2} placeholder={tr("A quick note for when you come back")} className={field} />
        </div>
      )}

      {!leaving && left === 0 && (
        <div role="status" className="mt-10 rounded-2xl border bg-card px-6 py-7 text-center">
          <p className="mb-5 font-medium">{tr("The focus session is over. What feels right now?")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => restart(length)}>{tr("I'm in flow – continue the focus session")}</Button>
            <Button variant="outline" onClick={startLeaving}><Pause /> {tr("Pause & write a note")}</Button>
            <Button variant="outline" onClick={finish}><Check /> {tr("Done with the step")}</Button>
          </div>
        </div>
      )}

      {leaving && (
        <div role="region" aria-labelledby="leave-title" className="animate-fade-up mt-10 rounded-2xl border bg-card p-6 sm:p-8">
          <h2 id="leave-title" className="text-2xl">{tr("Stop here for now")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{tr("The step stays open and waits for you. The time you gave it counts.")}</p>
          <label htmlFor="leave-note" className="mt-5 block text-sm font-medium">{tr("Where were you? (optional)")}</label>
          <textarea id="leave-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={tr("A quick note for when you come back")} className={field} />
          <label htmlFor="leave-minutes" className="mt-5 block text-sm font-medium">{tr("Minutes you worked on this step")}</label>
          <input id="leave-minutes" type="number" min={0} inputMode="numeric" value={leaving.minutes} onChange={(e) => setLeaving({ ...leaving, minutes: e.target.value })}
            className="mt-2 w-28 rounded-xl border bg-background px-4 py-2.5 text-sm tabular-nums outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="mt-7 flex flex-wrap gap-3">
            <Button size="lg" className="h-11 px-6 text-sm" onClick={stopHere}><Save /> {tr("Save & stop here")}</Button>
            <Button variant="ghost" size="lg" className="h-11 px-5 text-sm text-muted-foreground" onClick={keepGoing}>{tr("Keep working")}</Button>
          </div>
        </div>
      )}

      {!leaving && (
        <div className="mt-12 flex flex-wrap justify-center gap-x-6 gap-y-3">
          <button type="button" className={quiet} aria-expanded={lengths} onClick={() => setLengths(!lengths)}>{tr("Change length")}</button>
          <button type="button" className={quiet} aria-expanded={pad} onClick={() => setPad(!pad)}>{tr("Scratchpad")}</button>
          <button type="button" className={quiet} onClick={startLeaving}>{tr("Stop here for now")}</button>
          <button type="button" className={quiet} onClick={onBack}>{tr("Back")}</button>
        </div>
      )}

      {!leaving && lengths && (
        <div className="animate-fade-up mt-5 flex flex-wrap items-center justify-center gap-1" role="group" aria-label={tr("Session length")}>
          {[5, 15, 25, 45].map((m) => <Button key={m} variant={length === m ? "secondary" : "ghost"} size="sm" aria-pressed={length === m} onClick={() => { restart(m); setLengths(false); }}>{m} {tr("min")}</Button>)}
        </div>
      )}

      {pad && (
        <div className="animate-fade-up mt-8 overflow-hidden rounded-2xl border bg-card">
          <textarea aria-label={tr("Scratchpad")} value={scratch} onChange={(e) => { setScratch(e.target.value); setSaved(false); }} rows={5} placeholder={tr("Capture a thought…")} className="block w-full resize-none bg-transparent px-6 py-5 text-sm leading-relaxed outline-hidden" />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-6 py-3">
            <p role="status" className={`flex min-w-0 items-center gap-2 text-sm ${saved ? "text-success-deep" : "text-muted-foreground"}`}>
              {saved ? <><Check size={15} className="shrink-0" /> {tr("Saved. You'll find the note in the Idea & Thought Archive in the menu.")}</> : scratch.trim() ? tr("Not saved yet.") : ""}
            </p>
            <Button variant="outline" size="sm" className="ml-auto" disabled={!scratch.trim()} onClick={() => { onSave(); setSaved(true); }}><Save /> {tr("Save note")}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Shown after stopping on a step that is not finished: the effort is named, and nothing continues by itself. */
export function StepParked({ title, minutes, projectTitle, onToday, onDone }: {
  title: string; minutes: number; projectTitle: string; onToday: () => void; onDone: () => void;
}) {
  return (
    <section aria-live="polite" className="animate-fade-up mx-auto max-w-2xl text-center">
      <p className={eyebrow}>{projectTitle}</p>
      <span className="mx-auto mt-8 grid h-14 w-14 place-items-center rounded-full bg-success-soft text-success-deep"><Check size={26} /></span>
      <h1 className="mt-6 text-4xl leading-[1.1] md:text-[42px]">
        {minutes >= 1 ? (minutes === 1 ? tr("Well done – you put 1 minute into this step. It counts.") : tr("Well done – you put {n} minutes into this step. It counts.", { n: minutes })) : tr("Saved. The step waits where you left it.")}
      </h1>
      <p className="mt-4 text-muted-foreground">{title}</p>
      <p className="mt-2 text-sm text-muted-foreground">{minutes >= 1 ? tr("It is saved in your work log, and the step stays open for next time.") : tr("You can pick it up again whenever you like.")}</p>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <Button size="lg" className="h-11 px-6 text-sm" onClick={onToday}>{tr("Back to today")}</Button>
        <Button variant="outline" size="lg" className="h-11 px-6 text-sm" onClick={onDone}>{tr("Done for now")}</Button>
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
