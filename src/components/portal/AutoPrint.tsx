"use client";

import { useEffect } from "react";

/** Opens the print window once the page has drawn ("Download" = save as PDF there). */
export function AutoPrint() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, []);
  return null;
}
