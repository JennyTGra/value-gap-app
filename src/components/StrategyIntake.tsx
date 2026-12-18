import { tr } from "@/lib/i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import AreaPicker from "@/components/AreaPicker";
import LinksEditor from "@/components/LinksEditor";
import { draftGuardrailsWithAI, getOpenAIKey, proposeStrategyStepsWithAI } from "@/lib/openaiPlan";
import { cleanLinks, draftGuardrails, draftTrigger, suggestRoutineSteps, uid, WEEKDAYS, type Area, type Routine } from "@/lib/valuegap";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const field = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const STEPS = ["Purpose & strategic context", "Rhythm & commitment", "Principles & No-Gos", "Fine-tuning & your own approval"];
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

type Line = { id: string; text: string; ok: boolean };
const toLines = (texts: string[] | undefined, min: number): Line[] => {
  const out = (texts ?? []).map((text) => ({ id: uid(), text, ok: false }));
  while (out.length < min) out.push({ id: uid(), text: "", ok: false });
  return out;
};
const filled = (l: Line[]) => l.filter((x) => x.text.trim());

/** The four-step intake for a long-term bet. Nothing is saved until the user has approved every line. */
export default function StrategyIntake({ initial, areas, onAddArea, onSave, onCancel }: {
  initial: Routine | null; areas: Area[]; onAddArea: (name: string) => string; onSave: (r: Routine) => void; onCancel: () => void;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initial?.name ?? "");
  const [areaId, setAreaId] = useState<string | null>(initial?.areaId ?? null);
  const [purpose, setPurpose] = useState(initial?.purpose ?? "");
  const [links, setLinks] = useState(initial?.links ?? []);
  const [autoOpen, setAutoOpen] = useState(initial?.autoOpenLinks !== false);
  const [milestone, setMilestone] = useState(initial?.milestone ?? "");
  const [days, setDays] = useState<number[]>(initial ? (initial.days.length ? initial.days : ALL_DAYS) : []);
  const [principles, setPrinciples] = useState(() => toLines(initial?.principles, 2));
  const [noGos, setNoGos] = useState(() => toLines(initial?.noGos, 2));
  const [steps, setSteps] = useState<Line[]>(() => (initial?.steps ?? []).map((s) => ({ id: s.id, text: s.title, ok: false })));
  const [trigger, setTrigger] = useState<Line>({ id: "trigger", text: initial?.trigger ?? "", ok: false });
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");

  const context = () => `${tr("Effort")}: ${name.trim()}\n${tr("Purpose and strategy")}: ${purpose.trim()}${milestone ? `\n${tr("Milestone")}: ${milestone}` : ""}\n${tr("Days")}: ${[...days].sort().map((d) => tr(WEEKDAYS[d] ?? "")).join(", ")}`;
  const guardText = () => `\n${tr("Principles")}: ${filled(principles).map((l) => l.text.trim()).join("; ")}\nNo-Gos: ${filled(noGos).map((l) => l.text.trim()).join("; ")}`;

  const draft = async () => {
    setNote(""); setLoading(true);
    let d = draftGuardrails(), from = tr("the built-in template");
    if (getOpenAIKey()) { try { d = await draftGuardrailsWithAI(context()); from = "AI"; } catch { from = tr("the built-in template, because the AI didn't respond"); } }
    const merge = (own: Line[], texts: string[]) => toLines([...filled(own).map((l) => l.text), ...texts].slice(0, 3), 2);
    setPrinciples(merge(principles, d.principles)); setNoGos(merge(noGos, d.noGos));
    setNote(tr("Drafts from {from}. Rewrite them until they are your own.", { from }));
    setLoading(false);
  };
  const propose = async () => {
    setNote(""); setLoading(true);
    let titles = suggestRoutineSteps(name), trig = "", from = tr("the built-in template");
    if (getOpenAIKey()) { try { const r = await proposeStrategyStepsWithAI(context() + guardText()); titles = r.steps; trig = r.trigger; from = "AI"; } catch { from = tr("the built-in template, because the AI didn't respond"); } }
    setSteps(titles.map((text) => ({ id: uid(), text, ok: false })));
    setTrigger({ id: "trigger", text: trig || draftTrigger(titles[0] ?? ""), ok: false });
    setNote(tr("Suggestions from {from}.", { from }));
    setLoading(false);
  };
  const toFinal = () => {
    setPrinciples(filled(principles)); setNoGos(filled(noGos)); setNote(""); setStep(3);
    if (!steps.length) void propose(); else if (!trigger.text.trim()) setTrigger({ ...trigger, text: draftTrigger(steps[0]?.text ?? "") });
  };

  const all = [...filled(principles), ...filled(noGos), ...filled(steps), ...(trigger.text.trim() ? [trigger] : [])];
  const approved = all.filter((l) => l.ok).length;
  const ready = [
    name.trim().length > 0 && purpose.trim().length >= 3,
    days.length > 0,
    filled(principles).length >= 2 && filled(noGos).length >= 2,
    !loading && filled(steps).length > 0 && trigger.text.trim().length > 0 && approved === all.length,
  ][step];

  const save = () => onSave({
    ...(initial ?? {}), id: initial?.id ?? uid(), name: name.trim(), createdAt: initial?.createdAt ?? new Date().toISOString(),
    days: days.length === 7 ? [] : [...days].sort(),
    steps: filled(steps).map((l) => { const old = initial?.steps.find((s) => s.id === l.id); return { ...(old?.note ? { note: old.note } : {}), id: l.id, title: l.text.trim() }; }),
    areaId: areaId ?? undefined, links: cleanLinks(links), autoOpenLinks: autoOpen, purpose: purpose.trim(), milestone: milestone || undefined,
    principles: filled(principles).map((l) => l.text.trim()), noGos: filled(noGos).map((l) => l.text.trim()), trigger: trigger.text.trim(),
  });

  /** Editable lines; with `approve` each line also carries the user's own check mark. */
  const Lines = (title: string, hint: string, list: Line[], set: (l: Line[]) => void, opts: { approve: boolean; max: number; placeholder: string }) => (
    <fieldset className="mt-9">
      <legend className="text-lg font-medium">{title}</legend>
      <p className="mt-1 text-sm text-muted-foreground">{hint}</p>
      <ul className="mt-4 grid gap-2.5">
        {list.map((l, i) => (
          <li key={l.id} className={`grid items-center gap-2.5 ${opts.approve ? "grid-cols-[auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto]"}`}>
            {opts.approve && <Approve line={l} onToggle={() => set(list.map((x) => (x.id === l.id ? { ...x, ok: !x.ok } : x)))} />}
            <input value={l.text} aria-label={`${title} ${i + 1}`} placeholder={opts.placeholder} className={field}
              onChange={(e) => set(list.map((x) => (x.id === l.id ? { ...x, text: e.target.value, ok: false } : x)))} />
            <button type="button" aria-label={`${tr("Remove")} ${title} ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => set(list.filter((x) => x.id !== l.id))}><X size={15} /></button>
          </li>
        ))}
      </ul>
      {list.length < opts.max && <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => set([...list, { id: uid(), text: "", ok: false }])}><Plus /> {tr("Add line")}</Button>}
    </fieldset>
  );

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 px-4 py-6 sm:py-12">
      <div role="dialog" aria-modal="true" aria-labelledby="strategy-title" className="animate-fade-up mx-auto w-full max-w-2xl rounded-2xl border bg-card p-6 sm:p-10">
        <p className={eyebrow}>{tr("Strategic routine · Step")} {step + 1} {tr("of 4")}</p>
        <h2 id="strategy-title" className="mt-3 text-2xl sm:text-3xl">{tr(STEPS[step] ?? "")}</h2>

        {step === 0 && (
          <>
            <label htmlFor="strategy-purpose" className="mt-8 block text-lg font-medium">{tr("What are you building in the long run, and what is the core of your strategy right now?")}</label>
            <p className="mt-1 text-sm text-muted-foreground">{tr("Write freely, and feel free to write a lot. The more you share, the sharper and more realistic the suggestions become.")}</p>
            <textarea id="strategy-purpose" autoFocus rows={6} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder={tr("e.g. I am building Ypper into an app that small teams want to pay for. Right now it is all about getting the first ten testers…")} className={field + " mt-3 resize-y text-base leading-relaxed"} />
            <label htmlFor="strategy-name" className="mt-9 block text-lg font-medium">{tr("What should the routine be called?")}</label>
            <input id="strategy-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("e.g. Show up for Ypper")} className={field + " mt-3 text-base"} />
            <p className="mt-9 text-lg font-medium">{tr("Which area does it belong to?")}</p>
            <div className="mt-3"><AreaPicker areas={areas} value={areaId} onChange={setAreaId} onCreate={onAddArea} /></div>
            <label htmlFor="strategy-milestone" className="mt-9 block text-lg font-medium">{tr("End date or milestone, if any (optional)")}</label>
            <input id="strategy-milestone" type="date" value={milestone} onChange={(e) => setMilestone(e.target.value)} className="mt-3 rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
            <p className="mt-9 text-lg font-medium">{tr("Work tools & links (optional)")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{tr("Apps and pages you use in the routine, e.g. a note in Obsidian.")}</p>
            <div className="mt-3"><LinksEditor links={links} onChange={setLinks} auto={autoOpen} onAuto={setAutoOpen} /></div>
          </>
        )}

        {step === 1 && (
          <>
            <p className="mt-8 text-lg font-medium">{tr("Which days does this routine belong to?")}</p>
            <p className="mt-1 text-sm text-muted-foreground">{tr("Choose the days you want to stand by. A day that doesn't happen counts as rest – nothing counts against you.")}</p>
            <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label={tr("Weekdays")}>
              {WEEKDAYS.map((d, i) => {
                const on = days.includes(i);
                return <button key={d} type="button" aria-pressed={on} className={pill(on)} onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}>{tr(d)}</button>;
              })}
            </div>
            <p role="status" className="mt-5 text-sm text-muted-foreground">{days.length === 0 ? tr("Choose at least one day.") : days.length === 7 ? tr("Every day.") : days.length === 1 ? tr("1 day a week.") : tr("{n} days a week.", { n: days.length })}</p>
          </>
        )}

        {step === 2 && (
          <>
            {Lines(tr("Principles"), tr("2–3 principles to lean on, e.g. \"Focus on distribution before new features\"."), principles, setPrinciples, { approve: false, max: 3, placeholder: tr("One principle at a time") })}
            {Lines("No-Gos", tr("2–3 things you deliberately refrain from, e.g. \"No fiddling with fonts until the texts are published\"."), noGos, setNoGos, { approve: false, max: 3, placeholder: tr("Something you choose to leave out") })}
            <Button type="button" variant="outline" size="sm" className="mt-7" disabled={loading} onClick={draft}>{loading ? <Loader2 className="animate-spin" /> : <Sparkles />} {tr("Get a draft with AI")}</Button>
            <p className="mt-2 text-xs text-muted-foreground">{tr("The drafts are only a start. You read through and approve each line in the next step.")}</p>
          </>
        )}

        {step === 3 && (
          <>
            <p className="mt-6 rounded-xl bg-champagne/50 px-4 py-3 text-sm leading-relaxed">{tr("AI has helped with the structure – adjust the words so the strategy feels 100% doable and your own.")}</p>
            {loading ? (
              <p role="status" className="mt-9 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> {tr("Preparing step suggestions…")}</p>
            ) : (
              <>
                {Lines(tr("Steps in the routine"), tr("Concrete steps for each session. They can take the time they need."), steps, setSteps, { approve: true, max: 6, placeholder: tr("A step") })}
                <fieldset className="mt-9">
                  <legend className="text-lg font-medium">{tr("If–Then trigger")}</legend>
                  <p className="mt-1 text-sm text-muted-foreground">{tr("A sentence that links the routine to something that already happens in your day.")}</p>
                  <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5">
                    <span className="mt-2.5"><Approve line={trigger} onToggle={() => setTrigger({ ...trigger, ok: !trigger.ok })} /></span>
                    <textarea rows={2} value={trigger.text} aria-label={tr("If–Then trigger")} onChange={(e) => setTrigger({ ...trigger, text: e.target.value, ok: false })} className={field + " resize-none leading-relaxed"} />
                  </div>
                </fieldset>
                {Lines(tr("Principles"), tr("Do they still hold?"), principles, setPrinciples, { approve: true, max: 3, placeholder: tr("One principle at a time") })}
                {Lines("No-Gos", tr("What you choose to leave out."), noGos, setNoGos, { approve: true, max: 3, placeholder: tr("Something you choose to leave out") })}
                <Button type="button" variant="ghost" size="sm" className="mt-6" onClick={propose}><Sparkles /> {tr("Suggest new steps")}</Button>
              </>
            )}
          </>
        )}

        {note && <p role="status" className="mt-4 text-xs text-muted-foreground">{note}</p>}
        {step === 3 && !loading && <p role="status" className="mt-8 text-sm text-muted-foreground">{approved} {tr("of")} {all.length} {tr("lines approved. Tick each line when it feels like your own.")}</p>}
        <div className={`${step === 3 && !loading ? "mt-4" : "mt-10"} flex flex-wrap items-center justify-between gap-3 border-t pt-6`}>
          <Button type="button" variant="ghost" onClick={step === 0 ? onCancel : () => { setNote(""); setStep(step - 1); }}>{step === 0 ? tr("Cancel") : tr("Back")}</Button>
          {step < 3
            ? <Button type="button" disabled={!ready} onClick={step === 2 ? toFinal : () => { setNote(""); setStep(step + 1); }}>{tr("Continue")} <ArrowRight /></Button>
            : <Button type="button" className="h-auto min-h-10 whitespace-normal py-2" disabled={!ready} onClick={save}><Check /> {tr("Approve strategy & activate routine")}</Button>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Approve({ line, onToggle }: { line: Line; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={line.ok} aria-label={`${tr("Approve:")} ${line.text.trim() || tr("empty line")}`} disabled={!line.text.trim()} onClick={onToggle}
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border transition disabled:opacity-40 ${line.ok ? "border-success bg-success text-success-foreground" : "bg-card hover:bg-secondary"}`}>
      {line.ok && <Check size={14} />}
    </button>
  );
}
