import { tr } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Plus, Trash2 } from "lucide-react";
import { moveStep, uid, type Phase } from "@/lib/valuegap";

export const phaseLabel = (ph: Phase) => ph.title.split(" · ")[1] ?? ph.title;

/** Trim what was typed and drop empty steps before a plan is saved. */
export const cleanPhases = (phases: Phase[]): Phase[] =>
  phases.map((ph, i) => ({
    ...ph,
    title: `Phase ${i + 1} · ${phaseLabel(ph).trim() || tr("Unnamed")}`,
    tasks: ph.tasks.map((t) => ({ ...t, title: t.title.trim() })).filter((t) => t.title),
  }));

/** A text field that grows with its text, so a long step is always fully visible while editing. */
export function Grow(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + 2}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

const iconBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent";
const DRAG_TYPE = "application/x-ypper-step";

/**
 * Edit phases and steps. Steps can be dragged by their handle within and between phases, or moved with
 * the arrows and the "Move to phase" list. `moved` is true when a change was a move, so the caller can save it at once.
 */
export default function PhaseEditor({ phases, onChange, firstId }: { phases: Phase[]; onChange: (p: Phase[], moved?: boolean) => void; firstId?: string | undefined }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<{ phaseId: string; index: number } | null>(null);
  const patch = (id: string, fn: (ph: Phase) => Phase) => onChange(phases.map((ph) => (ph.id === id ? fn(ph) : ph)));
  const move = (taskId: string, phaseId: string, index: number) => onChange(moveStep(phases, taskId, phaseId, index), true);
  const aim = (phaseId: string, index: number) => setOver((o) => (o && o.phaseId === phaseId && o.index === index ? o : { phaseId, index }));
  const end = () => { setDrag(null); setOver(null); };
  const drop = () => { if (drag && over) move(drag, over.phaseId, over.index); end(); };
  const line = <span aria-hidden="true" data-drop-line className="pointer-events-none absolute inset-x-0 h-0.5 rounded-full bg-ochre" />;
  return (
    <ol className="grid gap-5">
      {phases.map((ph, pi) => {
        const target = drag !== null && over?.phaseId === ph.id;
        return (
        <li key={ph.id} data-phase={pi + 1} className={`min-w-0 rounded-xl border bg-card p-5 transition-colors sm:p-7 ${target ? "border-ochre" : ""}`}
          onDragOver={(e) => {
            if (!drag) return;
            e.preventDefault();
            const list = e.currentTarget.querySelector("ul")?.getBoundingClientRect();
            aim(ph.id, list && e.clientY < list.top ? 0 : ph.tasks.length);
          }}
          onDrop={(e) => { if (!drag) return; e.preventDefault(); drop(); }}>
          <div className="flex items-center gap-3">
            <span className="shrink-0 text-[11px] font-semibold tabular-nums tracking-[0.18em] text-ochre">{String(pi + 1).padStart(2, "0")}</span>
            <input value={phaseLabel(ph)} aria-label={`${tr("Name of phase")} ${pi + 1}`} placeholder={tr("Phase name")}
              onChange={(e) => patch(ph.id, (x) => ({ ...x, title: `Phase ${pi + 1} · ${e.target.value}` }))}
              className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[19px] font-medium leading-[1.35] outline-hidden hover:border-border focus:border-border focus:ring-2 focus:ring-ring" />
          </div>
          <ul className="mt-4 grid gap-1.5">
            {ph.tasks.map((t, ti) => (
              <li key={t.id} data-step className={`relative rounded-xl border px-1.5 py-1.5 transition-colors ${drag === t.id ? "border-ochre bg-background" : "border-transparent"}`}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault(); e.stopPropagation();
                  const r = e.currentTarget.getBoundingClientRect();
                  aim(ph.id, ti + (e.clientY > r.top + r.height / 2 ? 1 : 0));
                }}
                onDrop={(e) => { if (!drag) return; e.preventDefault(); e.stopPropagation(); drop(); }}>
                {target && over?.index === ti && <span className="absolute inset-x-0 -top-1">{line}</span>}
                {target && over?.index === ph.tasks.length && ti === ph.tasks.length - 1 && <span className="absolute inset-x-0 -bottom-1">{line}</span>}
                <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
                  <span draggable title={tr("Drag to move the step")} aria-label={tr("Drag step {s} in phase {p}", { p: pi + 1, s: ti + 1 })} role="img"
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(DRAG_TYPE, t.id);
                      const rowEl = e.currentTarget.closest("li");
                      if (rowEl) e.dataTransfer.setDragImage(rowEl, 16, 16);
                      // Marked a moment later: changing the row during dragstart can cancel the drag.
                      setTimeout(() => setDrag(t.id), 0);
                    }}
                    onDragEnd={end}
                    className="mt-1.5 grid h-8 w-6 shrink-0 cursor-grab place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground active:cursor-grabbing">
                    <GripVertical size={16} />
                  </span>
                  <div className="min-w-40 flex-1">
                    <Grow value={t.title} aria-label={tr("Phase {p}, step {s}", { p: pi + 1, s: ti + 1 })} placeholder={tr("Describe the step")}
                      autoFocus={!t.title}
                      onChange={(e) => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.map((y) => (y.id === t.id ? { ...y, title: e.target.value.replace(/\n/g, " ") } : y)) }))}
                      className="block w-full resize-none overflow-hidden rounded-xl border bg-background px-3.5 py-2.5 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
                    {t.id === firstId && <p className="mt-1.5 px-1 text-xs text-muted-foreground">{tr("Your first micro-step · < 5 min")}</p>}
                    {t.done && <p className="mt-1.5 flex items-center gap-1.5 px-1 text-xs text-success-deep"><Check size={12} /> {tr("Completed")}</p>}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-0.5 pt-1">
                    <button type="button" className={iconBtn} disabled={ti === 0} aria-label={tr("Move step {s} in phase {p} up", { p: pi + 1, s: ti + 1 })} onClick={() => move(t.id, ph.id, ti - 1)}><ArrowUp size={15} /></button>
                    <button type="button" className={iconBtn} disabled={ti === ph.tasks.length - 1} aria-label={tr("Move step {s} in phase {p} down", { p: pi + 1, s: ti + 1 })} onClick={() => move(t.id, ph.id, ti + 2)}><ArrowDown size={15} /></button>
                    <select value="" aria-label={tr("Move step {s} in phase {p} to another phase", { p: pi + 1, s: ti + 1 })}
                      onChange={(e) => { const to = phases.find((x) => x.id === e.target.value); if (to) move(t.id, to.id, to.tasks.length); }}
                      className="mx-1 h-8 w-34 shrink-0 rounded-full border bg-card px-2.5 text-xs text-muted-foreground outline-hidden hover:text-foreground focus:ring-2 focus:ring-ring">
                      <option value="" disabled>{tr("Move to phase…")}</option>
                      {phases.map((x, xi) => x.id !== ph.id && <option key={x.id} value={x.id}>{xi + 1}. {phaseLabel(x) || tr("Unnamed")}</option>)}
                    </select>
                    <button type="button" aria-label={tr("Remove step {s} in phase {p}", { p: pi + 1, s: ti + 1 })} className={iconBtn}
                      onClick={() => patch(ph.id, (x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) }))}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
            {!ph.tasks.length && <li className={`relative rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground ${target ? "border-ochre" : ""}`}>{tr("No steps here yet. Add one, or move a step here.")}</li>}
          </ul>
          <button type="button" onClick={() => patch(ph.id, (x) => ({ ...x, tasks: [...x.tasks, { id: uid(), title: "", minutes: 5 }] }))}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground transition hover:bg-secondary hover:text-foreground">
            <Plus size={14} /> {tr("Add step")}
          </button>
        </li>
        );
      })}
    </ol>
  );
}
