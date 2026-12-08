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

/** Save and apply a theme choice; every switcher on the page follows it. */
export function chooseTheme(next: ThemePref) {
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  apply(next);
  window.dispatchEvent(new CustomEvent<ThemePref>("ti-theme", { detail: next }));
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

  useEffect(() => {
    const onTheme = (e: Event) => setPref((e as CustomEvent<ThemePref>).detail);
    window.addEventListener("ti-theme", onTheme);
    return () => window.removeEventListener("ti-theme", onTheme);
  }, []);

  return (
    <div role="radiogroup" aria-label="Theme" className={`theme-switch ${className}`}>
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={pref === o.value} onClick={() => chooseTheme(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
