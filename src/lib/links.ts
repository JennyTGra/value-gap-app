import { isWebLink, type ResourceLink } from "./valuegap";

/** Open one work tool. Browser-only: call it straight from a click, or the browser holds it back. */
export function openLink(url: string): boolean {
  if (isWebLink(url)) {
    const tab = window.open(url, "_blank");
    if (!tab) return false;
    tab.opener = null;
    return true;
  }
  // App addresses (obsidian://…) are handed to the computer without leaving Ypper.
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.src = url;
  document.body.appendChild(frame);
  setTimeout(() => frame.remove(), 4000);
  return true;
}

/** Open several at once and report how many the browser held back. */
export const openLinks = (links: ResourceLink[]) => links.filter((l) => !openLink(l.url)).length;
