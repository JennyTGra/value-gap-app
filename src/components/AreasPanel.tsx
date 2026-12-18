import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { areaContents, WEEKDAYS, type AppData, type Area, type Routine } from "@/lib/valuegap";

const eyebrow = "text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground";
const field = "w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const cadence = (r: Routine) => (r.days.length ? [...r.days].sort().map((d) => WEEKDAYS[d]).join(", ") : "Varje dag");

type Props = {
  data: AppData;
  onAdd: (name: string) => string; onRename: (id: string, name: string) => void; onRemove: (id: string) => void;
  onMoveProject: (id: string, areaId: string | null) => void; onMoveRoutine: (id: string, areaId: string | null) => void;
  onOpen: (projectId: string) => void;
};

/** Areas organise the overview. They never add anything to today's view. */
export default function AreasPanel(props: Props) {
  const { data } = props;
  const [name, setName] = useState("");
  const add = () => { if (name.trim()) { props.onAdd(name.trim()); setName(""); } };
  const loose = areaContents(data, null);
  const hasLoose = loose.active.length + loose.archived.length + loose.routines.length > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <p className="text-sm leading-relaxed text-muted-foreground">Samla projekt och rutiner som hör ihop, till exempel Studier eller Ypper. Områden ordnar översikten – dagens vy förblir lika lugn.</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Nytt område, t.ex. Studier" aria-label="Namn på nytt område" className={field} />
        <Button variant="outline" disabled={!name.trim()} onClick={add}><Plus /> Skapa område</Button>
      </div>
      {!data.areas.length && <p className="text-sm text-muted-foreground">Inga områden än. Skapa ett, så kan du flytta dit dina projekt och rutiner.</p>}
      {data.areas.map((a) => <AreaCard key={a.id} area={a} {...props} />)}
      {hasLoose && <AreaCard area={null} {...props} />}
    </div>
  );
}

function AreaCard({ area, data, ...props }: Props & { area: Area | null }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(area?.name ?? "");
  const { active, archived, routines } = areaContents(data, area?.id ?? null);
  const label = area?.name ?? "Utan område";
  const Move = ({ title, value, onMove }: { title: string; value: string | undefined; onMove: (areaId: string | null) => void }) => (
    <select aria-label={`Område för ${title}`} value={data.areas.some((x) => x.id === value) ? value : ""} onChange={(e) => onMove(e.target.value || null)}
      className="max-w-32 shrink-0 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground outline-hidden focus:ring-2 focus:ring-ring">
      <option value="">Utan område</option>
      {data.areas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  const row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-background px-4 py-3 text-sm";
  const empty = "text-sm text-muted-foreground";
  return (
    <section aria-label={label} className="min-w-0 rounded-2xl border bg-card p-5 sm:p-6">
      {editing && area ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Områdets namn" className={field}
            onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { props.onRename(area.id, name.trim()); setEditing(false); } }} />
          <Button size="sm" disabled={!name.trim()} onClick={() => { props.onRename(area.id, name.trim()); setEditing(false); }}><Check /> Spara</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Avbryt</Button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-serif text-lg font-medium tracking-tight">{label}</h3>
          {area && (
            <span className="flex shrink-0 items-center gap-3 text-muted-foreground">
              <button aria-label={`Byt namn på ${area.name}`} className="hover:text-foreground" onClick={() => { setName(area.name); setEditing(true); }}><Pencil size={13} /></button>
              <button aria-label={`Ta bort området ${area.name}`} title="Projekt och rutiner ligger kvar, utan område" className="hover:text-foreground" onClick={() => props.onRemove(area.id)}><X size={14} /></button>
            </span>
          )}
        </div>
      )}

      <p className={eyebrow + " mt-5"}>Pågående satsningar (Projekt)</p>
      <ul className="mt-2 grid gap-2">
        {active.length ? active.map((p) => (
          <li key={p.id} className={row}>
            <button className="min-w-0 text-left hover:underline" onClick={() => props.onOpen(p.id)}><span className="block truncate font-medium">{p.title}</span><span className="text-xs text-muted-foreground">{p.paused ? "Vilar" : "Pågår"} · Öppna översikt</span></button>
            <Move title={p.title} value={p.areaId} onMove={(id) => props.onMoveProject(p.id, id)} />
          </li>
        )) : <li className={empty}>Inga pågående projekt här.</li>}
      </ul>

      <p className={eyebrow + " mt-5"}>Kontinuerliga rutiner</p>
      <ul className="mt-2 grid gap-2">
        {routines.length ? routines.map((r) => (
          <li key={r.id} className={row}>
            <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{cadence(r)}</span></span>
            <Move title={r.name} value={r.areaId} onMove={(id) => props.onMoveRoutine(r.id, id)} />
          </li>
        )) : <li className={empty}>Inga rutiner här.</li>}
      </ul>

      {archived.length > 0 && (
        <details className="mt-5">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">Avslutade projekt ({archived.length})</summary>
          <ul className="mt-2 grid gap-2">
            {archived.map((p) => (
              <li key={p.id} className={row}>
                <button className="flex min-w-0 items-center gap-2 text-left hover:underline" onClick={() => props.onOpen(p.id)}><Check size={14} className="shrink-0 text-success-deep" /><span className="truncate">{p.title}</span></button>
                <Move title={p.title} value={p.areaId} onMove={(id) => props.onMoveProject(p.id, id)} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
