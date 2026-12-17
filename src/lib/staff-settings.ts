import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

/** Read several string settings at once; missing keys come back as "". */
export async function readSettings<K extends string>(keys: readonly K[]): Promise<Record<K, string>> {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys as readonly string[] as string[]));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  // writeSettings stores strings, but Drizzle's jsonb column parses a stored string that is
  // itself JSON ("{…}", "7", "true") back into a value: turn that back into its text, or
  // class_email_jobs reads as "" and every class email job looks switched off.
  const text = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : JSON.stringify(v));
  return Object.fromEntries(keys.map((k) => [k, text(map.get(k))])) as Record<
    K,
    string
  >;
}

/** Upsert string settings. */
export async function writeSettings(entries: Record<string, string>): Promise<void> {
  for (const [key, value] of Object.entries(entries)) {
    await db
      .insert(settings)
      .values({ key, value: value as unknown as object })
      .onConflictDoUpdate({ target: settings.key, set: { value: value as unknown as object, updatedAt: new Date() } });
  }
}
