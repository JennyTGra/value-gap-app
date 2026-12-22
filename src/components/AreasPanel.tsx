import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Check, Pencil, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { areaContents, WEEKDAYS, type AppData, type Area, type Routine } from "@/lib/valuegap";

const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.18em] text-ochre";
const field = "w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";
const cadence = (r: Routine) => (r.days.length ? [...r.days].sort().map((d) => tr(WEEKDAYS[d] ?? "")).join(", ") : tr("Every day"));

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
      <p className="text-sm leading-relaxed text-muted-foreground">{tr("Group projects and routines that belong together, such as Studies or Ypper.")}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder={tr("New area, e.g. Studies")} aria-label={tr("Name of new area")} className={field} />
        <Button variant="outline" disabled={!name.trim()} onClick={add}><Plus /> {tr("Create area")}</Button>
      </div>
      {!data.areas.length && <p className="text-sm text-muted-foreground">{tr("No areas yet. Create one and you can move your projects and routines there.")}</p>}
      {data.areas.map((a) => <AreaCard key={a.id} area={a} {...props} />)}
      {hasLoose && <AreaCard area={null} {...props} />}
    </div>
  );
}

function AreaCard({ area, data, ...props }: Props & { area: Area | null }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(area?.name ?? "");
  const { active, archived, routines } = areaContents(data, area?.id ?? null);
  const label = area?.name ?? tr("No area");
  const Move = ({ title, value, onMove }: { title: string; value: string | undefined; onMove: (areaId: string | null) => void }) => (
    <select aria-label={`${tr("Area for")} ${title}`} value={data.areas.some((x) => x.id === value) ? value : ""} onChange={(e) => onMove(e.target.value || null)}
      className="h-8 max-w-32 shrink-0 rounded-full border bg-background px-2.5 text-xs text-muted-foreground outline-hidden hover:text-foreground focus:ring-2 focus:ring-ring">
      <option value="">{tr("No area")}</option>
      {data.areas.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
  // Quiet lines instead of boxes inside boxes.
  const row = "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t py-3 text-sm first:border-t-0";
  const empty = "py-3 text-sm text-muted-foreground";
  return (
    <section aria-label={label} className="min-w-0 rounded-xl border bg-card p-7">
      {editing && area ? (
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label={tr("Area name")} className={field}
            onKeyDown={(e) => { if (e.key === "Enter" && name.trim()) { props.onRename(area.id, name.trim()); setEditing(false); } }} />
          <Button size="sm" disabled={!name.trim()} onClick={() => { props.onRename(area.id, name.trim()); setEditing(false); }}><Check /> {tr("Save")}</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{tr("Cancel")}</Button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-[19px] font-medium leading-[1.35]">{label}</h3>
          {area && (
            <span className="-mr-2 flex shrink-0 items-center text-muted-foreground">
              <button aria-label={`${tr("Rename")} ${area.name}`} className="grid h-8 w-8 place-items-center rounded-full hover:bg-secondary hover:text-foreground" onClick={() => { setName(area.name); setEditing(true); }}><Pencil size={13} /></button>
              <button aria-label={`${tr("Remove the area")} ${area.name}`} title={tr("Projects and routines stay, without an area")} className="grid h-8 w-8 place-items-center rounded-full hover:bg-secondary hover:text-foreground" onClick={() => props.onRemove(area.id)}><X size={14} /></button>
            </span>
          )}
        </div>
      )}

      <p className={eyebrow + " mt-6"}>{tr("Ongoing efforts (Projects)")}</p>
      <ul className="mt-1">
        {active.length ? active.map((p) => (
          <li key={p.id} className={row}>
            <button className="min-w-0 text-left hover:underline" onClick={() => props.onOpen(p.id)}><span className="block truncate font-medium">{p.title}</span><span className="text-xs text-muted-foreground">{p.paused ? tr("Paused") : tr("Ongoing")} {tr("· Open overview")}</span></button>
            <Move title={p.title} value={p.areaId} onMove={(id) => props.onMoveProject(p.id, id)} />
          </li>
        )) : <li className={empty}>{tr("No ongoing projects here.")}</li>}
      </ul>

      <p className={eyebrow + " mt-6"}>{tr("Continuous routines")}</p>
      <ul className="mt-1">
        {routines.length ? routines.map((r) => (
          <li key={r.id} className={row}>
            <span className="min-w-0"><span className="block truncate font-medium">{r.name}</span><span className="text-xs text-muted-foreground">{cadence(r)}</span></span>
            <Move title={r.name} value={r.areaId} onMove={(id) => props.onMoveRoutine(r.id, id)} />
          </li>
        )) : <li className={empty}>{tr("No routines here.")}</li>}
      </ul>

      {archived.length > 0 && (
        <details className="mt-6 border-t pt-4">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">{tr("Finished projects (")}{archived.length})</summary>
          <ul className="mt-1">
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
