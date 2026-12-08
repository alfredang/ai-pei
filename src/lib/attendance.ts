import { inflateSync } from "node:zlib";
/**
 * E-Attendance (as on tertiarycourses.com.sg): one permanent, signed check-in
 * QR per class; the server picks the session from the Singapore clock; the
 * student or teacher signs with a finger and the signature is kept with the
 * attendance mark.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { classSessions } from "@/db/schema";
import { todaySgt } from "@/lib/lms";

// Check-in opens 30 minutes before a session and closes when it ends;
// a student who checks in more than 15 minutes after the start is late.
export const CHECKIN_OPENS_BEFORE = 30;
export const LATE_AFTER = 15;

/** Signs the check-in link so class links cannot be guessed. */
export function checkinSig(classId: number): string {
  const key = process.env.AUTH_SECRET ?? "";
  return createHmac("sha256", key).update(`attendance-checkin:${classId}`).digest("hex").slice(0, 24);
}

export function checkinPath(classId: number): string {
  return `/lms/checkin/${classId}/${checkinSig(classId)}`;
}

export function checkinSigValid(classId: number, sig: string): boolean {
  const a = Buffer.from(sig);
  const b = Buffer.from(checkinSig(classId));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Minutes since midnight for "HH:MM". */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Current time in Singapore as minutes since midnight. */
export function nowSgtMinutes(): number {
  const t = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Singapore", hour12: false, hour: "2-digit", minute: "2-digit" });
  return toMinutes(t);
}

type SessionTimes = { sessionDate: string; startTime: string | null; endTime: string | null };

/** Whether a session accepts check-in now, and the status a student would get. */
export function checkInWindow(s: SessionTimes): { status: "present" | "late" } | null {
  if (s.sessionDate !== todaySgt()) return null;
  const now = nowSgtMinutes();
  const start = s.startTime ? toMinutes(s.startTime) : 0;
  const end = s.endTime ? toMinutes(s.endTime) : 24 * 60;
  if (now < start - CHECKIN_OPENS_BEFORE || now > end) return null;
  return { status: s.startTime && now > start + LATE_AFTER ? "late" : "present" };
}

/** The session of this class that is open for check-in now, if any. */
export async function openSession(classId: number) {
  const today = await db
    .select()
    .from(classSessions)
    .where(and(eq(classSessions.classId, classId), eq(classSessions.sessionDate, todaySgt())))
    .orderBy(asc(classSessions.startTime));
  return today.find((s) => checkInWindow(s)) ?? null;
}

const MAX_SIGNATURE_BYTES = 300 * 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * A signature from the pad: a PNG data URL, at most 300 KB, 50–3000 × 20–3000
 * px. Returns the normalised data URL, or null when it is not acceptable.
 */
export function validateSignature(raw: FormDataEntryValue | null): string | null {
  const v = String(raw ?? "");
  const prefix = "data:image/png;base64,";
  if (!v.startsWith(prefix)) return null;
  const b64 = v.slice(prefix.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length < 100 || bytes.length > MAX_SIGNATURE_BYTES) return null;
  if (!bytes.subarray(0, 8).equals(PNG_MAGIC) || bytes.toString("ascii", 12, 16) !== "IHDR") return null;
  const w = bytes.readUInt32BE(16);
  const h = bytes.readUInt32BE(20);
  if (w < 50 || w > 3000 || h < 20 || h > 3000) return null;
  if (!hasInk(bytes, w, h)) return null;
  return prefix + bytes.toString("base64");
}

/**
 * True when the PNG holds a real stroke: at least 120 inked pixels. Reads the
 * 8-bit RGBA, non-interlaced PNG a canvas produces; any other PNG layout is
 * let through, since it cannot be judged here.
 */
function hasInk(png: Buffer, w: number, h: number): boolean {
  try {
    if (png[24] !== 8 || png[25] !== 6 || png[28] !== 0 || w * h > 4_000_000) return true;
    const idat: Buffer[] = [];
    for (let off = 8; off + 12 <= png.length; ) {
      const len = png.readUInt32BE(off);
      const type = png.toString("ascii", off + 4, off + 8);
      if (type === "IDAT") idat.push(png.subarray(off + 8, off + 8 + len));
      if (type === "IEND") break;
      off += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const stride = w * 4;
    if (raw.length < (stride + 1) * h) return true;
    let prev = Buffer.alloc(stride);
    let ink = 0;
    for (let y = 0; y < h; y++) {
      const filter = raw[y * (stride + 1)];
      const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
      for (let x = 0; x < stride; x++) {
        const a = x >= 4 ? row[x - 4] : 0;
        const b = prev[x];
        const c = x >= 4 ? prev[x - 4] : 0;
        let add = 0;
        if (filter === 1) add = a;
        else if (filter === 2) add = b;
        else if (filter === 3) add = (a + b) >> 1;
        else if (filter === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        row[x] = (row[x] + add) & 255;
      }
      for (let x = 0; x < stride; x += 4) {
        // Ink is an opaque, dark pixel (the pad draws dark strokes on a clear canvas).
        if (row[x + 3] > 60 && row[x] + row[x + 1] + row[x + 2] < 540) ink++;
      }
      if (ink >= 120) return true;
      prev = row;
    }
    return false;
  } catch {
    return true;
  }
}
