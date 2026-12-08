#!/usr/bin/env node
/**
 * Guardrail for the back office (/admin, /lms), as ai-lms-tms's check-design-tokens:
 * colours come from the tokens in src/app/globals.css, never from classes written
 * for the dark public site. In the light back office `--color-white` is ink, so
 * `text-white/50` is half-transparent ink (unreadable hints and labels) and a
 * gradient button with no text colour gets dark text on blue.
 *
 *   node scripts/check-backoffice-tokens.mjs     (exit 1 on a violation; runs in `npm run build`)
 *
 * Use instead: text-(--color-muted) for hints and labels, text-(--color-text) for
 * text, and the admin-btn / admin-btn-ghost / portal-btn classes for buttons.
 * A deliberate exception can carry `backoffice-tokens-allow` on its line.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIRS = ["src/app/admin", "src/app/lms", "src/components/admin", "src/components/portal"];
// Shared with public pages (certificate view, /studentlogin, /apply): the public site keeps its own look.
const PUBLIC_SHARED = new Set(["CertificateSheet.tsx", "PortalLogin.tsx", "PrintButton.tsx", "ProcessSteps.tsx"]);

const RULES = [
  [/(?:^|[\s"'`{])(?:[a-z-]+:)*text-white\/\d+/, "faint white text (use text-(--color-muted) or text-(--color-text))"],
  [/\bbg-gradient-to-\w+/, "gradient fill (use admin-btn or a token background)"],
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".tsx") && !PUBLIC_SHARED.has(e.name)) out.push(p);
  }
  return out;
}

const problems = [];
for (const file of DIRS.flatMap((d) => walk(path.join(ROOT, d)))) {
  fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (line.includes("backoffice-tokens-allow")) return;
    for (const [re, why] of RULES) if (re.test(line)) problems.push(`${path.relative(ROOT, file)}:${i + 1}  ${why}`);
  });
}

if (problems.length) {
  console.error(`Back-office design tokens: ${problems.length} problem(s)\n` + problems.map((p) => "  " + p).join("\n"));
  process.exit(1);
}
console.log("Back-office design tokens: ok");
