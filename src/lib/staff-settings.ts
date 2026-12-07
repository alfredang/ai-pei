import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

/** Read several string settings at once; missing keys come back as "". */
export async function readSettings<K extends string>(keys: readonly K[]): Promise<Record<K, string>> {
  const rows = await db.select().from(settings).where(inArray(settings.key, keys as readonly string[] as string[]));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return Object.fromEntries(keys.map((k) => [k, typeof map.get(k) === "string" ? (map.get(k) as string) : ""])) as Record<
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
