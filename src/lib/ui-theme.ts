// Back-office theme (admin and LMS). Light is the default; each person can
// pick light, dark or "system" (follow the device), kept in a cookie.
export const THEME_COOKIE = "ti_theme";
export type ThemePref = "light" | "dark" | "system";

export function parseThemePref(raw: string | undefined | null): ThemePref {
  return raw === "dark" || raw === "system" ? raw : "light";
}

// Runs before first paint: resolves "system" to the device setting.
export const THEME_BOOT_SCRIPT =
  "(function(){var e=document.currentScript&&document.currentScript.parentElement;" +
  "if(e&&e.dataset.themePref==='system'){e.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}})();";
