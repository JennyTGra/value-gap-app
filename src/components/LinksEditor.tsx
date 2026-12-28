import { tr } from "@/lib/i18n";
import { useState } from "react";
import { AppWindow, Bookmark, BookmarkCheck, Check, ExternalLink, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { openLink, rememberOpened } from "@/lib/links";
import { addFromLibrary, dropTool, inLibrary, isWebLink, linkLabel, normalizeLink, saveTool, uid, type ResourceLink } from "@/lib/valuegap";

const field = "w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-ring";

/** Quiet shortcuts to the apps and pages a project or routine uses. */
/** `held` are the links the browser kept from opening by themselves: they are marked until the user opens them. */
export function LinkBar({ links, held = [], center = false, className = "" }: { links: ResourceLink[] | undefined; held?: ResourceLink[]; center?: boolean; className?: string }) {
  const [opened, setOpened] = useState<string[]>([]);
  if (!links?.length) return null;
  const waiting = held.filter((h) => !opened.includes(h.id) && links.some((l) => l.id === h.id));
  return (
    <div className={className}>
      <ul aria-label={tr("Work tools")} className={`flex flex-wrap gap-2 ${center ? "justify-center" : ""}`}>
        {links.map((l) => {
          const web = isWebLink(l.url);
          return (
            <li key={l.id} className="min-w-0 max-w-full">
              <a href={l.url} {...(web ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                onClick={(e) => { setOpened((o) => [...o, l.id]); if (web) rememberOpened(l.url); else { e.preventDefault(); openLink(l.url); } }}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-sm transition hover:border-foreground/30 ${waiting.some((h) => h.id === l.id) ? "border-ochre" : ""}`}>
                {web ? <ExternalLink size={13} className="shrink-0 text-muted-foreground" /> : <AppWindow size={13} className="shrink-0 text-muted-foreground" />}
                <span className="truncate">{l.title}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {waiting.length > 0 && (
        <p role="status" className={`mt-2 text-xs leading-relaxed text-muted-foreground ${center ? "text-center" : ""}`}>
          {tr("Your browser opens one tab at a time. Click to open: {names}.", { names: waiting.map((h) => h.title).join(", ") })} {tr("Allow pop-ups for Ypper and everything opens at once next time.")}
        </p>
      )}
    </div>
  );
}

/** Add, rename and remove work tools, and choose whether they open by themselves. */
/** `library` is the user's own saved tools: one click adds one, and the bookmark on a link keeps it for next time. */
export default function LinksEditor({ links, onChange, auto = true, onAuto, library, onLibrary }: {
  links: ResourceLink[]; onChange: (links: ResourceLink[]) => void; auto?: boolean; onAuto?: (on: boolean) => void;
  library?: ResourceLink[]; onLibrary?: (tools: ResourceLink[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");
  const add = () => {
    if (!draft.trim()) return;
    const url = normalizeLink(draft);
    if (!url) { setHint(tr("That doesn't look like a link yet. Try e.g. https://notion.so/… or obsidian://open?vault=…")); return; }
    onChange([...links, { id: uid(), title: linkLabel(url), url }]);
    setDraft(""); setHint("");
  };
  const patch = (id: string, change: Partial<ResourceLink>) => onChange(links.map((l) => (l.id === id ? { ...l, ...change } : l)));
  return (
    <div role="group" aria-label={tr("Work tools and links")}>
      {library && library.length > 0 && (
        <div className="mb-4">
          <p className="text-xs text-muted-foreground">{tr("My tools – add with one click")}</p>
          <ul aria-label={tr("My tools")} className="mt-2 flex flex-wrap gap-2">
            {library.map((t) => {
              const added = links.some((l) => l.url === t.url);
              return (
                <li key={t.id} className="min-w-0 max-w-full">
                  <button type="button" disabled={added} aria-label={`${tr("Add")} ${t.title}`} onClick={() => onChange(addFromLibrary(links, t))}
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border bg-card px-3.5 py-1.5 text-sm transition hover:border-foreground/30 disabled:text-muted-foreground disabled:hover:border-border">
                    {added ? <Check size={13} className="shrink-0 text-success-deep" /> : <Plus size={13} className="shrink-0 text-muted-foreground" />}
                    <span className="truncate">{t.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {links.length > 0 && (
        <ul className="mb-3 grid gap-3">
          {links.map((l, i) => (
            <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
              <input value={l.title} onChange={(e) => patch(l.id, { title: e.target.value })} aria-label={`${tr("Name of link")} ${i + 1}`} placeholder={tr("Name")} className={field} />
              <span className="flex items-center sm:order-3">
                {library && onLibrary && (() => {
                  const kept = inLibrary(library, l.url);
                  return (
                    <button type="button" aria-pressed={kept} aria-label={`${kept ? tr("Remove from my tools: link") : tr("Save to my tools: link")} ${i + 1}`} title={kept ? tr("Saved in My tools") : tr("Save to My tools")}
                      className={`grid h-8 w-8 place-items-center rounded-full hover:bg-secondary hover:text-foreground ${kept ? "text-ochre" : "text-muted-foreground"}`}
                      onClick={() => onLibrary(kept ? dropTool(library, l.url) : saveTool(library, l))}>{kept ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}</button>
                  );
                })()}
                <button type="button" aria-label={`${tr("Remove link")} ${i + 1}`} className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground" onClick={() => onChange(links.filter((x) => x.id !== l.id))}><X size={15} /></button>
              </span>
              <input value={l.url} onChange={(e) => patch(l.id, { url: e.target.value })} aria-label={`${tr("Address of link")} ${i + 1}`} className={field + " col-span-2 text-muted-foreground sm:order-2 sm:col-span-1"} />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setHint(""); }} onBlur={add}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={tr("Paste a link, e.g. https://… or obsidian://…")} aria-label={tr("New link")} className={field} />
        <Button type="button" variant="ghost" size="sm" disabled={!draft.trim()} onClick={add}><Plus /> {tr("Add")}</Button>
      </div>
      {hint && <p role="status" className="mt-2 text-xs text-muted-foreground">{hint}</p>}
      {library && onLibrary && library.length === 0 && links.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{tr("Use the bookmark to keep a link in My tools. Next time you add it with one click.")}</p>}
      {links.length > 0 && onAuto && (
        <button type="button" role="switch" aria-checked={auto} onClick={() => onAuto(!auto)} className="mt-4 flex w-full items-center justify-between gap-4 rounded-xl border bg-background px-4 py-3.5 text-left text-sm transition hover:bg-secondary">
          <span className="min-w-0"><span className="font-medium">{tr("Open automatically when I start")}</span><span className="block text-xs text-muted-foreground">{tr("Your tools open the moment you start a step or a session.")}</span></span>
          <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${auto ? "bg-primary" : "bg-border"}`}><span className={`h-5 w-5 rounded-full bg-card transition-transform ${auto ? "translate-x-5" : ""}`} /></span>
        </button>
      )}
    </div>
  );
}
