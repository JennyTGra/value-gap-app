import { useState } from "react";
import { AppWindow, ExternalLink, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openLink } from "@/lib/links";
import { isWebLink, linkLabel, normalizeLink, uid, type ResourceLink } from "@/lib/valuegap";

const field = "w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

/** Quiet shortcuts to the apps and pages a project or routine uses. */
export function LinkBar({ links, held = 0, center = false, className = "" }: { links: ResourceLink[] | undefined; held?: number; center?: boolean; className?: string }) {
  if (!links?.length) return null;
  return (
    <div className={className}>
      <ul aria-label="Arbetsverktyg" className={`flex flex-wrap gap-2 ${center ? "justify-center" : ""}`}>
        {links.map((l) => {
          const web = isWebLink(l.url);
          return (
            <li key={l.id} className="min-w-0 max-w-full">
              <a href={l.url} {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                onClick={(e) => { if (!web) { e.preventDefault(); openLink(l.url); } }}
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-sm transition hover:border-foreground/30">
                {web ? <ExternalLink size={13} className="shrink-0 text-muted-foreground" /> : <AppWindow size={13} className="shrink-0 text-muted-foreground" />}
                <span className="truncate">{l.title}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {held > 0 && (
        <p role="status" className={`mt-2 text-xs leading-relaxed text-muted-foreground ${center ? "text-center" : ""}`}>
          Webbläsaren höll tillbaka {held === 1 ? "en länk" : `${held} länkar`}. Öppna {held === 1 ? "den" : "dem"} här, eller tillåt popup-fönster för Ypper så öppnas allt på en gång nästa gång.
        </p>
      )}
    </div>
  );
}

/** Add, rename and remove work tools, and choose whether they open by themselves. */
export default function LinksEditor({ links, onChange, auto, onAuto }: {
  links: ResourceLink[]; onChange: (links: ResourceLink[]) => void; auto: boolean; onAuto: (on: boolean) => void;
}) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");
  const add = () => {
    if (!draft.trim()) return;
    const url = normalizeLink(draft);
    if (!url) { setHint("Det där ser inte ut som en länk än. Prova t.ex. https://notion.so/… eller obsidian://open?vault=…"); return; }
    onChange([...links, { id: uid(), title: linkLabel(url), url }]);
    setDraft(""); setHint("");
  };
  const patch = (id: string, change: Partial<ResourceLink>) => onChange(links.map((l) => (l.id === id ? { ...l, ...change } : l)));
  return (
    <div role="group" aria-label="Arbetsverktyg och länkar">
      {links.length > 0 && (
        <ul className="mb-3 grid gap-3">
          {links.map((l, i) => (
            <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
              <input value={l.title} onChange={(e) => patch(l.id, { title: e.target.value })} aria-label={`Namn på länk ${i + 1}`} placeholder="Namn" className={field} />
              <button type="button" aria-label={`Ta bort länk ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground sm:order-3" onClick={() => onChange(links.filter((x) => x.id !== l.id))}><X size={15} /></button>
              <input value={l.url} onChange={(e) => patch(l.id, { url: e.target.value })} aria-label={`Adress till länk ${i + 1}`} className={field + " col-span-2 text-muted-foreground sm:order-2 sm:col-span-1"} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setHint(""); }} onBlur={add}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder="Klistra in en länk, t.ex. https://… eller obsidian://…" aria-label="Ny länk" className={field} />
        <Button type="button" variant="ghost" size="sm" disabled={!draft.trim()} onClick={add}><Plus /> Lägg till</Button>
      </div>
      {hint && <p role="status" className="mt-2 text-xs text-muted-foreground">{hint}</p>}
      {links.length > 0 && (
        <button type="button" role="switch" aria-checked={auto} onClick={() => onAuto(!auto)} className="mt-4 flex w-full items-center justify-between gap-4 rounded-xl border bg-background px-4 py-3.5 text-left text-sm transition hover:bg-secondary">
          <span className="min-w-0"><span className="font-medium">Öppna automatiskt när jag börjar</span><span className="block text-xs text-muted-foreground">Dina verktyg öppnas i samma stund som du startar ett steg eller ett pass.</span></span>
          <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${auto ? "bg-primary" : "bg-border"}`}><span className={`h-5 w-5 rounded-full bg-card transition-transform ${auto ? "translate-x-5" : ""}`} /></span>
        </button>
      )}
    </div>
  );
}
