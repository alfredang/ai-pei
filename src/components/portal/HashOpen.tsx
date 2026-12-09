"use client";

import { useEffect } from "react";

/**
 * The class page's section menu, as on ai-mms: a "#section" link scrolls to the
 * section and opens it if it is collapsed (also for a "#section" in the address).
 */
export function HashOpen() {
  useEffect(() => {
    const open = (id: string) => {
      const el = document.getElementById(id);
      if (el instanceof HTMLDetailsElement) el.open = true;
    };
    if (location.hash) open(decodeURIComponent(location.hash.slice(1)));
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#"]');
      const href = a?.getAttribute("href");
      if (href && href.length > 1) open(decodeURIComponent(href.slice(1)));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
