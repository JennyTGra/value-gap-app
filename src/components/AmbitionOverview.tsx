import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, Clock, Pencil, Plus } from "lucide-react";
import PhaseEditor, { cleanPhases, phaseLabel } from "@/components/PhaseEditor";
import LinksEditor, { LinkBar } from "@/components/LinksEditor";
import { addDays, cleanLinks, currentPhaseIndex, todaysChoices, type AppData, type Project, type Phase } from "@/lib/valuegap";

const ease = "cubic-bezier(0.16,1,0.3,1)";
const label = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const panel = "rounded-xl border bg-card p-7";

const pct = (ph: Phase) =>
  ph.tasks.length ? Math.round((ph.tasks.filter((t) => t.done).length / ph.tasks.length) * 100) : 0;
export const totalPct = (p: Project) => {
  const all = p.phases.flatMap((x) => x.tasks);
  return all.length ? Math.round((all.filter((t) => t.done).length / all.length) * 100) : 0;
};
const phaseName = (ph: Phase, i: number) => `Fas ${i + 1}: ${phaseLabel(ph)}`;

export default function AmbitionOverview(props: {
  data: AppData;
  project: Project;
  today: string;
  onBack: () => void;
  onCloseDown: () => void;
  onFocus: (taskId: string) => void;
  onDefer: (taskId: string) => void;
  onEdit: (patch: Partial<Project>) => void;
  onAddNote: (text: string) => void;
  onRemoveNote: (id: string) => void;
}) {
  const { data, project: p, today } = props;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(p.title);
  const [deadline, setDeadline] = useState(p.deadline ?? "");
  const [phases, setPhases] = useState(p.phases);
  const [links, setLinks] = useState(p.links ?? []);
  const [autoOpen, setAutoOpen] = useState(p.autoOpenLinks !== false);
  const [resolved, setResolved] = useState(false);
  const steps = todaysChoices(p, today);
  const ai = Math.min(currentPhaseIndex(p), p.phases.length - 1);
  const progress = totalPct(p);
  const taskNames = new Set(p.phases.flatMap((ph) => ph.tasks.map((t) => t.title)));
  const wins = data.historyLog.filter((e) => e.date === today && e.status === "COMPLETED" && (e.ambitionId ? e.ambitionId === p.id : e.taskName && taskNames.has(e.taskName)));


  return (
    <>
      <div
        className="space-y-6 animate-fade-up"
      >
        <div>
          <Button variant="ghost" size="sm" onClick={props.onBack} className="-ml-3.5 text-muted-foreground hover:text-foreground">
            <ArrowLeft /> Tillbaka
          </Button>
          <p className={label + " mt-5"}>Ambitionsöversikt</p>
        </div>

        <section>
          {editing ? (
            <div className="space-y-4">
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-xl border bg-card px-4 py-3 font-serif text-2xl tracking-tight outline-hidden focus:ring-2 focus:ring-ring" />
              <label className="block text-sm text-muted-foreground">
                Måldatum
                <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className="mt-2 block rounded-xl border bg-card px-4 py-2.5 text-foreground outline-hidden focus:ring-2 focus:ring-ring" />
              </label>
              <div className="pt-4">
                <p className={label}>Arbetsverktyg &amp; länkar</p>
                <p className="mb-4 mt-1 text-xs text-muted-foreground">Appar och sidor du använder i projektet, t.ex. Notion eller Obsidian.</p>
                <LinksEditor links={links} onChange={setLinks} auto={autoOpen} onAuto={setAutoOpen} />
              </div>
              <div className="pt-4">
                <p className={label}>Faser och steg</p>
                <p className="mb-4 mt-1 text-xs text-muted-foreground">Byt namn på faserna och skriv om, lägg till eller ta bort steg.</p>
                <PhaseEditor phases={phases} onChange={setPhases} />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <Button onClick={() => { props.onEdit({ title: title.trim() || p.title, deadline: deadline || null, phases: cleanPhases(phases), links: cleanLinks(links), autoOpenLinks: autoOpen }); setEditing(false); }}>Spara ändringar</Button>
                <Button variant="ghost" onClick={() => setEditing(false)}>Avbryt</Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0">
                  <h1 className="text-4xl leading-[1.1] md:text-[42px] lg:text-5xl">{p.title}</h1>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {p.deadline ? `Måldatum: ${new Date(p.deadline + "T12:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "long", year: "numeric" })}` : "Inget måldatum"}
                    <span className="mx-2 text-border">|</span>Aktiv fas: Fas {ai + 1}{p.phases[ai] ? ` (${phaseLabel(p.phases[ai])})` : ""}
                  </p>
                </div>
                <Button onClick={() => { setTitle(p.title); setDeadline(p.deadline ?? ""); setPhases(p.phases); setLinks(p.links ?? []); setAutoOpen(p.autoOpenLinks !== false); setEditing(true); }} variant="outline" size="sm" className="mt-1 shrink-0">
                  <Pencil /> Redigera
                </Button>
              </div>
              <LinkBar links={p.links} className="mt-5" />
              <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-secondary">
                <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${progress}%`, transitionTimingFunction: ease }} />
              </div>
              <p className="mt-2.5 text-xs tabular-nums text-muted-foreground">{progress} % åstadkommit</p>
            </>
          )}
          {!editing && <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button size="lg" className="h-11 px-6 text-sm" disabled={!steps[0]} onClick={() => steps[0] && props.onFocus(steps[0].id)}>Se nästa steg</Button>
            <Button variant="ghost" size="lg" className="h-11 px-5 text-sm text-muted-foreground" onClick={() => setResolved(true)}>Avsluta – jag är nöjd</Button>
          </div>}
        </section>

        <div>
          <section className="border-t pt-6">
            <h2 className={label}>Nästa steg</h2>
            <p className="mt-1 text-xs text-muted-foreground">Max 2 mikrosteg, under 5 min</p>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              {steps.length === 0 && (
                <p className="text-sm text-muted-foreground">{progress === 100 ? "Hela planen är genomförd." : "Inget mer för idag. Vila är också framsteg."}</p>
              )}
              {steps.map((t) => (
                <div key={t.id} className={panel}>
                  <p className="text-[19px] font-medium leading-[1.35]">{t.title}</p>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock size={12} /> &lt; 5 min · Fas {p.phases.findIndex((ph) => ph.tasks.some((task) => task.id === t.id)) + 1}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {!editing && <section className="rounded-xl border bg-card p-7">
          <h2 className={label}>Hela planen (4 faser)</h2>
          <p className="mt-1 text-xs text-muted-foreground">Öppna en fas för att se stegen. Välj Redigera högst upp för att ändra dem.</p>
          <div className="mt-3 divide-y">
            {p.phases.map((ph, i) => {
              const v = pct(ph);
              const status = v === 100 ? "Slutförd" : i === ai ? "Aktiv" : "Planerad";
              return (
                <details key={ph.id} open={i === ai} className="py-3">
                  <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm">
                    <span className={`min-w-0 ${i === ai ? "font-medium" : ""}`}>{phaseName(ph, i)}</span>
                    <span className={`shrink-0 rounded-full border px-3 py-1 text-xs tabular-nums ${i === ai ? "border-ochre/40 text-foreground" : "text-muted-foreground"}`}>{status} {v}%</span>
                  </summary>
                  <ul className="mt-3 grid gap-2 pb-1 pl-1 text-sm text-muted-foreground sm:grid-cols-2">
                    {ph.tasks.map((t) => (
                      <li key={t.id} className="flex items-start gap-2">
                        <span className={`mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border ${t.done ? "border-sand-deep" : ""}`}>
                          {t.done && <Check size={10} className="text-sand-deep" />}
                        </span>
                        <span className="min-w-0">{t.title}</span>
                      </li>
                    ))}
                    {!ph.tasks.length && <li>Inga steg i den här fasen än.</li>}
                  </ul>
                </details>
              );
            })}
          </div>
        </section>}

        <div className="grid gap-5 md:grid-cols-2">
          <Notes data={data} project={p} onAdd={props.onAddNote} onRemove={props.onRemoveNote} />
          <HistoryCard data={data} today={today} taskNames={taskNames} ambitionId={p.id} />
        </div>
      </div>

      {resolved && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-background px-6 py-10">
          <div role="dialog" aria-modal="true" aria-label="Dagens sammanfattning" className="animate-fade-up mx-auto w-full max-w-lg rounded-2xl border bg-card p-8 sm:p-10">
            <p className={label}>Loopen är stängd</p>
            <h2 className="mt-4 text-2xl sm:text-3xl">Bra jobbat för idag.</h2>
            <p className="mt-3 leading-relaxed text-muted-foreground">Du har flyttat din ambition framåt och kan stänga skärmen med gott samvete.</p>
            <hr className="my-7" />
            <p className={label}>Det här har du åstadkommit idag</p>
            {wins.length ? (
              <ul className="mt-4 space-y-2">{wins.map((w, i) => <li key={i} className="flex items-start gap-2.5"><Check size={15} className="mt-1 shrink-0 text-success-deep" /> <span className="min-w-0">{w.taskName}</span></li>)}</ul>
            ) : <p className="mt-4 text-muted-foreground">Du gav dig själv utrymme idag. Det räknas också.</p>}
            <p className="mt-6 text-sm text-muted-foreground">{progress} % av hela planen är nu genomförd.</p>
            <hr className="my-7" />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="lg" className="h-11 px-6 text-sm" onClick={props.onCloseDown}>Stäng ner för idag</Button>
              <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setResolved(false)}>Inte riktigt klar än</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Notes({ data, project, onAdd, onRemove }: { data: AppData; project: Project; onAdd: (t: string) => void; onRemove: (id: string) => void }) {
  const [text, setText] = useState("");
  const [adding, setAdding] = useState(false);
  const notes = data.scratchpadBank.filter((n) => n.ambitionId ? n.ambitionId === project.id : n.project === project.title);
  return (
    <section className={panel + " min-w-0"}>
      <h2 className={label}>Mina anteckningar och idéarkiv</h2>
      <p className="mt-1 text-xs text-muted-foreground">Samlad yta för kontext och tankar</p>
      <ul className="mt-4 max-h-56 space-y-3 overflow-y-auto text-sm leading-relaxed">
        {notes.length === 0 && !adding && <li className="text-muted-foreground">Här samlas dina tankar, länkar och insikter.</li>}
        {notes.map((n) => (
          <li key={n.id} className="group flex gap-3">
            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-sand-deep" />
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap break-words">
                {/^https?:\/\//.test(n.text) ? <a href={n.text} target="_blank" rel="noreferrer" className="underline">{n.text}</a> : n.text}
              </p>
              <button className="mt-1 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline" onClick={() => onRemove(n.id)}>Ta bort</button>
            </div>
          </li>
        ))}
      </ul>
      <div className="grid transition-[grid-template-rows] duration-300" style={{ gridTemplateRows: adding ? "1fr" : "0fr", transitionTimingFunction: ease }}>
        <div className="overflow-hidden">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="En tanke, en länk, en insikt..."
            className="mt-4 w-full resize-none rounded-xl border bg-background px-4 py-3 text-sm leading-relaxed outline-hidden focus:ring-2 focus:ring-ring" />
          <div className="mt-3 flex items-center gap-2 pb-1">
            <Button size="sm" disabled={!text.trim()} onClick={() => { onAdd(text.trim()); setText(""); setAdding(false); }}>Spara</Button>
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Avbryt</Button>
          </div>
        </div>
      </div>
      {!adding && (
        <Button variant="outline" size="sm" onClick={() => setAdding(true)} className="mt-5">
          <Plus /> Lägg till ny anteckning/länk
        </Button>
      )}
    </section>
  );
}

function HistoryCard({ data, today, taskNames, ambitionId }: { data: AppData; today: string; taskNames: Set<string>; ambitionId: string }) {
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, -i)), [today]);
  const dayLabel = (d: string) =>
    d === today ? "Idag" : d === addDays(today, -1) ? "Igår" : new Date(d + "T12:00:00").toLocaleDateString("sv-SE", { day: "numeric", month: "short" });
  return (
    <section className={panel + " min-w-0"}>
      <h2 className={label}>Senast gjort (skamfri historik)</h2>
      <ul className="mt-4 max-h-56 space-y-3 overflow-y-auto text-sm leading-relaxed">
        {days.flatMap((d) => {
          const items = data.historyLog.filter((e) => e.date === d && e.status === "COMPLETED" && (e.ambitionId ? e.ambitionId === ambitionId : e.taskName && taskNames.has(e.taskName)));
          if (items.length)
            return items.map((x, i) => (
              <li key={d + i} className="flex gap-3">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-sand-deep" />
                <span><span className="font-medium">{dayLabel(d)}:</span> {/^(Dök upp|Du dök upp)/.test(x.taskName ?? "") ? x.taskName : `Slutförde mikrosteget "${x.taskName}"`}</span>
              </li>
            ));
          if (d === today) return [];
          return [
            <li key={d} className="flex gap-3 text-muted-foreground">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-border" />
              <span><span className="font-medium text-foreground">{dayLabel(d)}:</span> ANDRA PRIORITERINGAR (Planerad återhämtning – bevarade din kognitiva energi)</span>
            </li>,
          ];
        })}
      </ul>
    </section>
  );
}
