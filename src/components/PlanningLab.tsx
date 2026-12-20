import { tr } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Grow } from "@/components/PhaseEditor";
import { getOpenAIKey, PlanError } from "@/lib/openaiPlan";
import {
  LAB_AREAS, LAB_BANDWIDTH, LAB_PITFALLS, clearLab, editLabStep, emptyLab, generateLabPlan, intakeReady, loadLab, ownership,
  saveLab, templateLabPlan, type LabArea, type LabIntake, type LabPlan, type LabState,
} from "@/lib/lab/lab";

const card = "rounded-xl border bg-card";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const pageTitle = "text-4xl leading-[1.1] md:text-[42px] lg:text-5xl";
const field = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const inline = "w-full resize-none rounded-lg border border-transparent bg-transparent px-2 py-1 leading-relaxed outline-hidden hover:border-border focus:border-border focus:bg-card focus:ring-2 focus:ring-ring";

export const SandboxBadge = () => (
  <span className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{tr("Sandbox")}</span>
);

const GOAL_HINT: Record<LabArea, string> = {
  exam: "e.g. Pass the statistics exam: chapters 1–8, with most weight on regression",
  essay: "e.g. A 3,000-word paper on remote work and wellbeing, based on five articles",
  venture: "e.g. Get the first ten paying users for my booking tool",
};
const STATE_HINT: Record<LabArea, string> = {
  exam: "e.g. I have read half of the course literature",
  essay: "e.g. I have a topic but no outline",
  venture: "e.g. I have a first sketch but no users",
};

function Choice({ label, options, value, onChange }: { label: string; options: string[]; value: number | null; onChange: (i: number) => void }) {
  return (
    <fieldset className="mt-10 first-of-type:mt-6">
      <legend className="text-lg font-medium">{label}</legend>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {options.map((opt, i) => {
          const [name, sub] = tr(opt).split("|");
          return (
            <button key={opt} type="button" aria-pressed={value === i} onClick={() => onChange(i)}
              className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition ${value === i ? "border-sand-deep bg-champagne/60" : "bg-background hover:bg-secondary"}`}>
              <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${value === i ? "border-primary bg-primary text-primary-foreground" : ""}`}>
                {value === i && <Check size={10} />}
              </span>
              <span className="min-w-0 font-medium">{name}{sub && <span className="mt-1 block text-xs font-normal leading-relaxed text-muted-foreground">{sub}</span>}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** A sandbox for trying research-based plans. It keeps its own state and never touches the app's data. */
export default function PlanningLab({ today, onBack }: { today: string; onBack: () => void }) {
  const [state, setState] = useState<LabState>(emptyLab);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => { setState(loadLab()); setLoaded(true); }, []);
  useEffect(() => { if (loaded) saveLab(state); }, [state, loaded]);

  const { intake, plan, step } = state;
  const set = (patch: Partial<LabIntake>) => setState((s) => ({ ...s, intake: { ...s.intake, ...patch } }));
  const go = (n: number) => { setError(""); setState((s) => ({ ...s, step: n })); window.scrollTo(0, 0); };
  const setPlan = (fn: (p: LabPlan) => LabPlan) => setState((s) => (s.plan ? { ...s, plan: fn(s.plan) } : s));
  const clear = () => {
    if (!window.confirm(tr("Clear the test plan and your answers here? Your projects and routines are not affected."))) return;
    clearLab(); setState(emptyLab()); setOpen({}); setError(""); window.scrollTo(0, 0);
  };
  const build = async (useAi: boolean) => {
    setError("");
    const done = (p: LabPlan) => { setOpen({}); setState((s) => ({ ...s, plan: p, step: 3 })); window.scrollTo(0, 0); };
    if (!useAi || !getOpenAIKey()) { done(templateLabPlan(intake)); return; }
    setLoading(true);
    try { done(await generateLabPlan(intake, today)); }
    catch (e) { setError(e instanceof PlanError ? e.message : tr("Something went wrong while building the test plan.")); }
    finally { setLoading(false); }
  };

  const area = LAB_AREAS.find((a) => a.id === intake.area);
  const showPlan = step === 3 && plan;

  return (
    <section className="animate-fade-up">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="-ml-3"><Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft /> {tr("Back to Ypper")}</Button></div>
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={clear}><RotateCcw /> {tr("Clear test plan")}</Button>
      </div>

      {!showPlan && (
        <div className="mx-auto mt-8 max-w-2xl">
          <p className={`${eyebrow} flex flex-wrap items-center gap-2.5`}>
            <span>{tr("Planning Lab · Step {n} of 3", { n: Math.min(step, 2) + 1 })}</span><SandboxBadge />
          </p>

          {step === 0 && (
            <>
              <h1 className={pageTitle + " mt-3"}>{tr("Try a research-based plan")}</h1>
              <p className="mt-4 text-muted-foreground">{tr("A separate place for experiments. Nothing here reads or changes your projects, routines or history.")}</p>
              <div role="group" aria-label={tr("What are you planning?")} className="mt-9">
                <p className="text-lg font-medium">{tr("What are you planning?")}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {LAB_AREAS.map((a) => (
                    <button key={a.id} type="button" aria-pressed={intake.area === a.id} onClick={() => set(intake.area === a.id ? {} : { area: a.id, pitfall: null })}
                      className={`rounded-full border px-5 py-2.5 text-sm transition ${intake.area === a.id ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`}>{tr(a.label)}</button>
                  ))}
                </div>
                {area && <p className="mt-3 text-sm text-muted-foreground">{tr(area.sub)}</p>}
              </div>
              <p className="mt-9 text-lg font-medium">{tr("What do you want to accomplish?")}</p>
              <p className="mt-1 text-sm text-muted-foreground">{tr("Write it as it comes: course goals, the essay topic or a business milestone.")}</p>
              <textarea rows={4} value={intake.goal} onChange={(e) => set({ goal: e.target.value })} aria-label={tr("What do you want to accomplish?")}
                placeholder={tr(GOAL_HINT[intake.area ?? "exam"])}
                className={`${card} mt-4 w-full resize-y p-6 text-base leading-relaxed outline-hidden focus:ring-2 focus:ring-ring`} />
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                {plan ? <button className="text-sm text-muted-foreground hover:text-foreground" onClick={() => go(3)}>{tr("Show the test plan")}</button> : <span />}
                <Button size="lg" disabled={!intake.area || intake.goal.trim().length < 3} onClick={() => go(1)}>{tr("Continue")} <ArrowRight /></Button>
              </div>
            </>
          )}

          {step === 1 && (
            <div className={`${card} mt-4 p-6 sm:p-10`}>
              <fieldset>
                <legend className="text-lg font-medium">{tr("Where are you right now?")}</legend>
                <p className="mt-1 text-sm text-muted-foreground">{tr("One sentence is enough. The plan starts from here, not from zero.")}</p>
                <input value={intake.state} onChange={(e) => set({ state: e.target.value })} aria-label={tr("Current state")}
                  placeholder={tr(STATE_HINT[intake.area ?? "exam"])} className={field + " mt-3"} />
              </fieldset>
              <Choice label={tr("How much focus energy do you have per day right now?")} options={LAB_BANDWIDTH} value={intake.bandwidth} onChange={(i) => set({ bandwidth: i })} />
              <fieldset className="mt-10">
                <legend className="text-lg font-medium">{tr("Target date (optional)")}</legend>
                <p className="mt-1 text-sm text-muted-foreground">{tr("The exam, the hand-in or the launch milestone. The phases are planned backwards from it.")}</p>
                <input type="date" min={today} value={intake.deadline} onChange={(e) => set({ deadline: e.target.value })} aria-label={tr("Target date")}
                  className="mt-3 rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
              </fieldset>
              <div className="mt-12 flex items-center justify-between gap-3">
                <button className="text-sm text-muted-foreground hover:text-foreground" onClick={() => go(0)}>{tr("Back")}</button>
                <Button size="lg" disabled={intake.bandwidth === null} onClick={() => go(2)}>{tr("Continue")} <ArrowRight /></Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className={`${card} mt-4 p-6 sm:p-10`}>
              <Choice label={tr("What usually slows you down before the finish line?")} options={LAB_PITFALLS[intake.area ?? "exam"]} value={intake.pitfall} onChange={(i) => set({ pitfall: i })} />
              <fieldset className="mt-10">
                <legend className="text-lg font-medium">{tr("How important is this to you right now?")}</legend>
                <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <button key={n} type="button" aria-pressed={intake.priority === n} aria-label={`${tr("Priority")} ${n}`} onClick={() => set({ priority: n })}
                      className={`h-11 rounded-xl border text-sm tabular-nums transition active:scale-[0.96] ${intake.priority === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-secondary"}`}>{n}</button>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{tr("Not that important")}</span><span>{tr("Very important")}</span></div>
              </fieldset>
              <fieldset className="mt-10">
                <legend className="text-lg font-medium">{tr("A first micro-step (optional)")}</legend>
                <p className="mt-1 text-sm text-muted-foreground">{tr("If you already know a first step of under 5 minutes, it leads the plan in your own words.")}</p>
                <input value={intake.micro} onChange={(e) => set({ micro: e.target.value })} aria-label={tr("A first micro-step")}
                  placeholder={tr("e.g. Write a rough heading in the draft")} className={field + " mt-3"} />
              </fieldset>
              <div className="mt-12 flex flex-wrap items-center justify-between gap-3">
                <button className="text-sm text-muted-foreground hover:text-foreground" onClick={() => go(1)}>{tr("Back")}</button>
                <Button size="lg" className="h-auto min-h-12 whitespace-normal py-2" disabled={!intakeReady(intake) || loading} onClick={() => build(true)}>
                  {loading ? <><Loader2 className="animate-spin" /> {tr("Building your test plan in 4 calm phases…")}</> : <>{tr("Create test plan")} <ArrowRight /></>}
                </Button>
              </div>
              {error && (
                <div role="alert" className="mt-6 rounded-xl border bg-background p-5 text-sm">
                  <p>{error}</p>
                  <button className="mt-3 text-sm underline underline-offset-4" onClick={() => build(false)}>{tr("Use the built-in template instead")}</button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {showPlan && (() => {
        const own = ownership(plan);
        return (
          <div className="mt-8">
            <p className={`${eyebrow} flex flex-wrap items-center gap-2.5`}>
              <span>{tr("Planning Lab")} · {tr(LAB_AREAS.find((a) => a.id === plan.area)?.label ?? "")}</span><SandboxBadge />
            </p>
            <h1 className={pageTitle + " mt-3"}>{plan.title || tr("Your test plan")}</h1>
            {plan.summary && <p className="mt-4 max-w-2xl text-muted-foreground">{plan.summary}</p>}
            {plan.calibration && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{plan.calibration}</p>}
            <p className="mt-6 max-w-2xl rounded-xl bg-champagne/50 px-4 py-3 text-sm leading-relaxed">
              {plan.source === "template"
                ? tr("This plan comes from Ypper's built-in template. Save an AI key under the cog in the corner to get one written from your answers. Either way, rewrite the steps until they feel like your own.")
                : tr("AI has helped with the structure. Rewrite the steps until they feel 100% doable and your own.")}
            </p>

            <ol className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5">
              {plan.phases.map((ph, pi) => {
                const isOpen = open[ph.id] ?? pi === 0;
                return (
                  <li key={ph.id} className={`${card} min-w-0 p-7`}>
                    <button type="button" aria-expanded={isOpen} onClick={() => setOpen((o) => ({ ...o, [ph.id]: !isOpen }))}
                      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-4 text-left">
                      <span className="pt-1.5 text-[11px] font-semibold tabular-nums tracking-[0.18em] text-ochre">{String(pi + 1).padStart(2, "0")}</span>
                      <span className="min-w-0">
                        <span className="block text-[19px] font-medium leading-[1.35]">{ph.name}</span>
                        {ph.guideline && <span className="mt-1.5 block text-sm leading-relaxed text-muted-foreground">{ph.guideline}</span>}
                        <span className="mt-4 block text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                          {pi === 0 ? tr("Now") : tr("Later")} · {ph.steps.length === 1 ? tr("1 step") : tr("{n} steps", { n: ph.steps.length })}
                        </span>
                      </span>
                      <ChevronDown size={18} className={`mt-1 shrink-0 text-muted-foreground transition ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && (
                      <ul className="mt-6 grid gap-3">
                        {ph.steps.map((st, si) => (
                          <li key={st.id} className={`rounded-xl border p-4 transition ${st.owned ? "border-success/50 bg-success-soft/50" : "bg-background"}`}>
                            <Grow value={st.text} aria-label={`${tr("Micro-step")} ${pi + 1}.${si + 1}`} className={inline + " text-base"}
                              onChange={(e) => setPlan((p) => editLabStep(p, st.id, { text: e.target.value }))} />
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-2">
                              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                {st.tag && <span className={eyebrow}>{st.tag}</span>}
                                <span className="text-xs text-muted-foreground">{tr("About {n} min", { n: st.minutes })}</span>
                              </span>
                              <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                                <input type="checkbox" checked={st.owned} className="h-4 w-4 accent-primary"
                                  onChange={(e) => setPlan((p) => editLabStep(p, st.id, { owned: e.target.checked }))} />
                                {tr("I take ownership of this step")}
                              </label>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>

            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div className={`${card} min-w-0 p-7`}>
                <p className={eyebrow}>{tr("If–Then trigger")}</p>
                <Grow value={plan.trigger} aria-label={tr("If–Then trigger")} placeholder={tr("If [situation], then [small first action].")} className={inline + " -mx-2 mt-3 text-base"}
                  onChange={(e) => setPlan((p) => ({ ...p, trigger: e.target.value }))} />
              </div>
              <div className={`${card} min-w-0 p-7`}>
                <p className={eyebrow}>{tr("Guardrail")}</p>
                <Grow value={plan.guardrail} aria-label={tr("Guardrail")} placeholder={tr("What protects the plan on a low-energy day?")} className={inline + " -mx-2 mt-3 text-base"}
                  onChange={(e) => setPlan((p) => ({ ...p, guardrail: e.target.value }))} />
              </div>
            </div>

            <p role="status" className="mt-8 text-sm text-muted-foreground">
              {own.owned === own.total
                ? tr("Every step is yours now. The plan stays here in the sandbox.")
                : tr("{owned} of {total} steps are yours so far. Tick a step when it feels like your own.", own)}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-6">
              <Button variant="outline" onClick={() => go(0)}>{tr("Adjust my answers")}</Button>
              <p className="text-xs text-muted-foreground">{tr("Everything here is saved only in this browser, apart from your projects.")}</p>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
