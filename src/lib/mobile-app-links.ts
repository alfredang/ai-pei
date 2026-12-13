import { db } from "@/db";
import { settings } from "@/db/schema";
import { inArray } from "drizzle-orm";

/**
 * Store links for the TIA LMS mobile apps, shown as "App Store" / "Google Play"
 * buttons in the LMS top bar. Set in Settings → Company Info (env
 * MOBILE_APP_IOS_URL / MOBILE_APP_ANDROID_URL as fallback). An empty or
 * non-store link shows no button, so an app still in review links nowhere.
 */
export type MobileAppLinks = { ios: string | null; android: string | null };

function storeLink(value: unknown, host: string): string | null {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname === host ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function getMobileAppLinks(): Promise<MobileAppLinks> {
  let rows: { key: string; value: unknown }[] = [];
  try {
    rows = await db
      .select({ key: settings.key, value: settings.value })
      .from(settings)
      .where(inArray(settings.key, ["mobile_app_ios_url", "mobile_app_android_url"]));
  } catch {
    // DB unreachable: fall back to the environment.
  }
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  return {
    ios: storeLink(get("mobile_app_ios_url"), "apps.apple.com") ?? storeLink(process.env.MOBILE_APP_IOS_URL, "apps.apple.com"),
    android:
      storeLink(get("mobile_app_android_url"), "play.google.com") ??
      storeLink(process.env.MOBILE_APP_ANDROID_URL, "play.google.com"),
  };
}
