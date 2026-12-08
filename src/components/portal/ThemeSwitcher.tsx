"use client";

import { useEffect, useState } from "react";
import { THEME_COOKIE, type ThemePref } from "@/lib/ui-theme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function apply(pref: ThemePref) {
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll<HTMLElement>('[data-ui="backend"]').forEach((el) => {
    el.dataset.themePref = pref;
    el.dataset.theme = dark ? "dark" : "light";
  });
}

export function ThemeSwitcher({ initial, className = "" }: { initial: ThemePref; className?: string }) {
  const [pref, setPref] = useState<ThemePref>(initial);

  // Follow the device while "System" is chosen.
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  function choose(next: ThemePref) {
    setPref(next);
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    apply(next);
  }

  return (
    <div role="radiogroup" aria-label="Theme" className={`theme-switch ${className}`}>
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={pref === o.value} onClick={() => choose(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
