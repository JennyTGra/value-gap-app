import { tr } from "@/lib/i18n";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Area } from "@/lib/valuegap";

const pill = (on: boolean) =>
  `rounded-full border px-4 py-2 text-sm transition ${on ? "border-primary bg-accent font-medium" : "bg-card hover:bg-secondary"}`;

/** Choose which area something belongs to, or name a new one on the spot. */
export default function AreaPicker({ areas, value, onChange, onCreate, label = tr("Area") }: {
  areas: Area[]; value: string | null; onChange: (id: string | null) => void; onCreate: (name: string) => string; label?: string;
}) {
  const [name, setName] = useState("");
  const create = () => { const n = name.trim(); if (!n) return; onChange(onCreate(n)); setName(""); };
  return (
    <div role="group" aria-label={label}>
      <div className="flex flex-wrap gap-2">
        {areas.map((a) => <button key={a.id} type="button" aria-pressed={value === a.id} className={pill(value === a.id)} onClick={() => onChange(a.id)}>{a.name}</button>)}
        <button type="button" aria-pressed={value === null} className={pill(value === null)} onClick={() => onChange(null)}>{tr("No area")}</button>
      </div>
      <div className="mt-3 grid max-w-sm grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); create(); } }}
          placeholder={tr("New area, e.g. Studies")} aria-label={tr("New area")}
          className="w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring" />
        <Button type="button" variant="ghost" size="sm" disabled={!name.trim()} onClick={create}><Plus /> {tr("Add")}</Button>
      </div>
    </div>
  );
}
