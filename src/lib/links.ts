import { isWebLink, type ResourceLink } from "./valuegap";

/** Which tools were opened during this visit. Kept per browser tab, outside the app-data sync. */
const OPENED_KEY = "ypper_opened_links";

export function openedLinks(): string[] {
  try {
    const list: unknown = JSON.parse(sessionStorage.getItem(OPENED_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}

export function rememberOpened(url: string): void {
  try {
    const list = openedLinks();
    if (!list.includes(url)) sessionStorage.setItem(OPENED_KEY, JSON.stringify([...list, url]));
  } catch {}
}

/** Open one work tool. Browser-only: call it straight from a click, or the browser holds it back. */
export function openLink(url: string): boolean {
  if (isWebLink(url)) {
    const tab = window.open(url, "_blank");
    if (!tab) return false;
    tab.opener = null;
    rememberOpened(url);
    return true;
  }
  // App addresses (obsidian://…) are handed to the computer without leaving Ypper.
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = url;
  document.body.appendChild(frame);
  setTimeout(() => frame.remove(), 4000);
  rememberOpened(url);
  return true;
}

/** Open several at once and return the ones the browser held back, so they can be offered one click each. */
export const openLinks = (links: ResourceLink[]) => links.filter((l) => !openLink(l.url));
