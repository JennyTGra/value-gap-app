import { tr } from "@/lib/i18n";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Compass, Loader2, Pencil, Plus, Sparkles, StickyNote, X } from "lucide-react";
import AreaPicker from "@/components/AreaPicker";
import LinksEditor, { LinkBar } from "@/components/LinksEditor";
import StrategyIntake from "@/components/StrategyIntake";
import { Button } from "@/components/ui/button";
import { getOpenAIKey, suggestRoutineStepsWithAI } from "@/lib/openaiPlan";
import { cleanLinks, hasStrategy, suggestRoutineSteps, uid, WEEKDAYS, type Area, type Routine } from "@/lib/valuegap";

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;
const field = "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
export const frequencyLabel = (r: Routine) => (r.days.length ? [...r.days].sort().map((d) => tr(WEEKDAYS[d] ?? "")).join(", ") : tr("Every day"));

/** A small fold-out note on one routine step, for picking up where you left off. */
export function StepNote({ note, label, onSave }: { note: string; label: string; onSave: (note: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(note);
  if (open) {
    return (
      <div className="mt-2">
        <textarea autoFocus rows={2} value={text} onChange={(e) => setText(e.target.value)} aria-label={`${tr("Note for")} ${label}`}
          placeholder={tr("Where are you in the step? What will you do first next time?")}
          className="block w-full resize-none rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
        <div className="mt-2 flex gap-1">
          <Button size="sm" onClick={() => { onSave(text); setOpen(false); }}>{tr("Save note")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{tr("Cancel")}</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-1">
      {note && <p className="mb-1 whitespace-pre-wrap rounded-lg bg-champagne/40 px-3 py-2 text-[13px] leading-relaxed">{note}</p>}
      <button aria-label={`${note ? tr("Edit note") : tr("Add note")} ${tr("for")} ${label}`} onClick={() => { setText(note); setOpen(true); }}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        <StickyNote size={12} /> {note ? tr("Edit note") : tr("Add note")}
      </button>
    </div>
  );
}

/** The user's own guardrails, folded away until doubt creeps in. Read-only on purpose: no re-planning mid-session. */
export function StrategyNote({ routine }: { routine: Routine }) {
  if (!hasStrategy(routine)) return null;
  const list = (title: string, items: string[] | undefined) => !!items?.length && (
    <div><p className={eyebrow}>{title}</p><ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
  );
  return (
    <details className="rounded-xl border bg-background px-4 py-3 text-left text-sm">
      <summary className="cursor-pointer text-muted-foreground hover:text-foreground">{tr("My strategy & No-Gos")}</summary>
      <div className="mt-4 grid gap-5 pb-1">
        {routine.trigger && <p className="rounded-lg bg-champagne/40 px-3 py-2 leading-relaxed">{routine.trigger}</p>}
        {list(tr("Principles"), routine.principles)}
        {list("No-Gos", routine.noGos)}
      </div>
    </details>
  );
}

function Editor({ initial, areas, onAddArea, onSave, onCancel }: { initial: Routine | null; areas: Area[]; onAddArea: (name: string) => string; onSave: (r: Routine) => void; onCancel: () => void }) {
  const [areaId, setAreaId] = useState<string | null>(initial?.areaId ?? null);
  const [name, setName] = useState(initial?.name ?? "");
  const [links, setLinks] = useState(initial?.links ?? []);
  const [autoOpen, setAutoOpen] = useState(initial?.autoOpenLinks !== false);
  const [some, setSome] = useState((initial?.days.length ?? 0) > 0);
  const [days, setDays] = useState<number[]>(initial?.days ?? []);
  const [steps, setSteps] = useState(initial?.steps ?? []);
  const [own, setOwn] = useState("");
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState("");
  const [hint, setHint] = useState("");
  const add = (titles: string[]) => setSteps((s) => [...s, ...titles.map((title) => ({ id: uid(), title }))]);
  const addOwn = () => { if (own.trim()) { add([own.trim()]); setOwn(""); } };
  const suggest = async () => {
    setNote("");
    if (!getOpenAIKey()) { add(suggestRoutineSteps(name)); setNote(tr("Suggestions from the built-in template. Change them freely.")); return; }
    setLoading(true);
    try { add(await suggestRoutineStepsWithAI(name)); setNote(tr("Suggestions from AI. Change them freely.")); }
    catch { add(suggestRoutineSteps(name)); setNote(tr("The AI didn't respond, so the suggestions come from the built-in template.")); }
    setLoading(false);
  };
  // Nothing is checked while typing: an empty name is fine until the routine is saved.
  const save = () => {
    if (!name.trim()) { setHint(tr("Give the routine a name and we'll save it.")); return; }
    if (some && !days.length) { setHint(tr("Choose at least one day, or choose Repeat every day.")); return; }
    onSave({
      ...(initial ?? {}), areaId: areaId ?? undefined, links: cleanLinks(links), autoOpenLinks: autoOpen,
      id: initial?.id ?? uid(), name: name.trim(), days: some ? days : [], createdAt: initial?.createdAt ?? new Date().toISOString(),
      steps: [...steps, ...(own.trim() ? [{ id: uid(), title: own }] : [])].map((s) => ({ ...s, title: s.title.trim() })).filter((s) => s.title),
    });
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-background/95 px-4 py-6 sm:py-12">
      <div role="dialog" aria-modal="true" aria-labelledby="routine-title" className="animate-fade-up mx-auto w-full max-w-2xl rounded-2xl border bg-card p-6 sm:p-10">
        <p className={eyebrow}>{tr("Routines & Presence")}</p>
        <h2 id="routine-title" className="mt-3 text-2xl sm:text-3xl">{initial ? tr("Edit routine") : tr("New routine")}</h2>

        <label htmlFor="routine-name" className="mt-8 block text-lg font-medium">{tr("What do you want to do regularly?")}</label>
        <input id="routine-name" autoFocus value={name} onChange={(e) => { setName(e.target.value); setHint(""); }} placeholder={tr("e.g. Show up on social media")} className={field + " mt-3 text-base"} />

        <p className="mt-9 text-lg font-medium">{tr("How often?")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button aria-pressed={!some} className={pill(!some)} onClick={() => { setSome(false); setHint(""); }}>{tr("Repeat every day")}</button>
          <button aria-pressed={some} className={pill(some)} onClick={() => setSome(true)}>{tr("Certain days")}</button>
        </div>
        {some && (
          <div className="mt-3 flex flex-wrap gap-2">
            {WEEKDAYS.map((d, i) => {
              const on = days.includes(i);
              return <button key={d} aria-pressed={on} className={pill(on)} onClick={() => { setDays(on ? days.filter((x) => x !== i) : [...days, i]); setHint(""); }}>{tr(d)}</button>;
            })}
          </div>
        )}

        <p className="mt-9 text-lg font-medium">{tr("Area (optional)")}</p>
        <div className="mt-3"><AreaPicker areas={areas} value={areaId} onChange={setAreaId} onCreate={onAddArea} /></div>

        <p className="mt-9 text-lg font-medium">{tr("Work tools & links (optional)")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tr("Apps and pages you use in the routine, e.g. a note in Obsidian.")}</p>
        <div className="mt-3"><LinksEditor links={links} onChange={setLinks} auto={autoOpen} onAuto={setAutoOpen} /></div>

        <p className="mt-9 text-lg font-medium">{tr("Steps in the routine")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{tr("The steps can take the time they need.")}</p>
        <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2.5">
          {steps.map((s, i) => (
            <li key={s.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2.5">
              <span className="text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <input value={s.title} aria-label={`${tr("Step")} ${i + 1}`} onChange={(e) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))} className={field} />
              <button aria-label={`${tr("Remove step")} ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}><X size={15} /></button>
            </li>
          ))}
        </ul>
        <div className="mt-3 grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2.5">
          <Plus size={14} className="text-muted-foreground" />
          <input value={own} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOwn()} placeholder={tr("Add your own step")} aria-label={tr("Add your own step")} className={field} />
          <Button variant="ghost" size="sm" disabled={!own.trim()} onClick={addOwn}>{tr("Add")}</Button>
        </div>
        <Button variant="outline" size="sm" className="mt-5" disabled={!name.trim() || loading} onClick={suggest}>
          {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} {tr("Get suggestions with AI")}
        </Button>
        {note && <p role="status" className="mt-2 text-xs text-muted-foreground">{note}</p>}

        {hint && <p role="status" className="mt-8 rounded-xl bg-champagne/50 px-4 py-3 text-sm">{hint}</p>}
        <div className={`${hint ? "mt-4" : "mt-10"} flex items-center justify-end gap-2 border-t pt-6`}>
          <Button variant="ghost" onClick={onCancel}>{tr("Cancel")}</Button>
          <Button onClick={save}>{tr("Save routine")}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export default function RoutinesPanel({ routines, areas, onAddArea, onSave, onRemove }: { routines: Routine[]; areas: Area[]; onAddArea: (name: string) => string; onSave: (r: Routine) => void; onRemove: (id: string) => void }) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [strategy, setStrategy] = useState<string | "new" | null>(null);
  const initial = routines.find((r) => r.id === editing) ?? null;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">{tr("Recurring habits, such as showing up regularly. A day without the routine is just a day – nothing counts against you.")}</p>
      {routines.map((r) => (
        <div key={r.id} className="min-w-0 rounded-2xl border bg-card p-5 text-sm sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 text-base font-medium">{r.name}</span>
            <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
              <button aria-label={`${tr("Edit")} ${r.name}`} className="hover:text-foreground" onClick={() => setEditing(r.id)}><Pencil size={13} /></button>
              <button aria-label={`${tr("Remove")} ${r.name}`} className="hover:text-foreground" onClick={() => onRemove(r.id)}><X size={14} /></button>
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{[areas.find((a) => a.id === r.areaId)?.name, frequencyLabel(r), `${r.steps.length} ${tr("steps")}`].filter(Boolean).join(" · ")}</p>
          {r.steps.length > 0 && <ol className="mt-4 list-decimal space-y-1.5 pl-5 leading-relaxed text-muted-foreground">{r.steps.map((s) => <li key={s.id}>{s.title}</li>)}</ol>}
          <LinkBar links={r.links} className="mt-4" />
          <div className="mt-4"><StrategyNote routine={r} /></div>
          <button className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => setStrategy(r.id)}><Compass size={12} /> {hasStrategy(r) ? tr("Review the strategy") : tr("Add strategy & No-Gos")}</button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setEditing("new")}><Plus /> {tr("New routine")}</Button>
        <Button onClick={() => setStrategy("new")}><Compass /> {tr("New strategic routine")}</Button>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{tr("A strategic routine suits long-term efforts, such as writing a book or building an app: you set the purpose, days, principles and No-Gos.")}</p>
      {strategy && <StrategyIntake key={strategy} initial={routines.find((r) => r.id === strategy) ?? null} areas={areas} onAddArea={onAddArea} onCancel={() => setStrategy(null)} onSave={(x) => { onSave(x); setStrategy(null); }} />}
      {editing && <Editor key={editing} areas={areas} onAddArea={onAddArea} initial={initial} onCancel={() => setEditing(null)} onSave={(x) => { onSave(x); setEditing(null); }} />}
    </div>
  );
}
