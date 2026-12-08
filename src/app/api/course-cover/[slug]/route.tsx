/**
 * Course image generator: a branded 1200 × 630 PNG for a course, drawn from
 * its saved title and code (no external image service). Published courses are
 * public (the image is their link preview); drafts need a staff session.
 *
 *   /api/course-cover/<slug>?style=matrix|mint|midnight[&module=N][&download=1]
 *
 * `module=N` draws the cover of the course's Nth module (by its order). The
 * banner text is the course title, or the module title, exactly as the card
 * below it shows it. Fonts and the mark are in public/og.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { and, inArray } from "drizzle-orm";
import { classMembers, classes, courseModules, courses } from "@/db/schema";
import { isAdminRequest } from "@/lib/admin-guard";
import { getCurrentUser } from "@/lib/session";

/** A signed-in student or teacher of one of the course's classes may see a draft course's cover (LMS class cards). */
async function isClassMember(courseId: number) {
  const user = await getCurrentUser();
  if (!user) return false;
  const [row] = await db
    .select({ id: classMembers.id })
    .from(classMembers)
    .innerJoin(classes, eq(classes.id, classMembers.classId))
    .where(and(eq(classes.courseId, courseId), eq(classMembers.userId, user.id), inArray(classMembers.status, ["enrolled", "completed"])))
    .limit(1);
  return !!row;
}

/**
 * Palettes. "midnight" is the ai-mms course cover (ai-mms
 * app/code/local/MMD/CourseImage/Model/Cover.php): a midnight-to-brand-blue
 * gradient with a soft bloom, a faint dot grid, a cyan top bar and corner
 * rings, the round "T" mark and the title centred in Inter Bold. The other two
 * keep the same layout in green and in mint.
 */
const STYLES = {
  midnight: { top: "#05102A", mid: "#0D2A5E", bottom: "#1F4A8F", bloom: "rgba(59,111,196,0.55)", accent: "#59EBFD", text: "#ffffff", dot: "rgba(89,235,253,0.16)", ring: "rgba(89,235,253,0.20)", chip: "rgba(5,16,42,0.62)", shadow: "0 2px 6px rgba(0,0,0,0.45)" },
  matrix: { top: "#04140d", mid: "#0a2a1c", bottom: "#0f3d29", bloom: "rgba(52,211,153,0.30)", accent: "#34d399", text: "#ffffff", dot: "rgba(52,211,153,0.16)", ring: "rgba(52,211,153,0.20)", chip: "rgba(4,20,13,0.62)", shadow: "0 2px 6px rgba(0,0,0,0.45)" },
  mint: { top: "#f2fbf6", mid: "#dff5e9", bottom: "#c9eedb", bloom: "rgba(4,120,87,0.12)", accent: "#047857", text: "#0b1f17", dot: "rgba(4,120,87,0.14)", ring: "rgba(4,120,87,0.18)", chip: "rgba(255,255,255,0.72)", shadow: "none" },
} as const;
type StyleKey = keyof typeof STYLES;

const asset = (name: string) => readFile(join(process.cwd(), "public/og", name));
let assets: Promise<[Buffer, Buffer, string]> | null = null;
/** Inter Bold and SemiBold (as in ai-mms) and the "T" mark, read once per server. */
function loadAssets() {
  assets ??= Promise.all([asset("Inter-Bold.ttf"), asset("Inter-SemiBold.ttf"), asset("tertiary-mark.png")]).then(
    ([bold, semi, mark]) => [bold, semi, `data:image/png;base64,${mark.toString("base64")}`],
  );
  return assets;
}

/** Title size for 1 to 4 centred lines on the 1200 × 630 canvas. */
function titleSize(title: string) {
  const n = title.length;
  return n <= 22 ? 80 : n <= 36 ? 70 : n <= 56 ? 60 : n <= 80 ? 52 : 44;
}

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const url = new URL(req.url);
  const styleKey = (url.searchParams.get("style") ?? "matrix") as StyleKey;
  const st = STYLES[styleKey] ?? STYLES.matrix;

  const [c] = await db
    .select({ id: courses.id, title: courses.title, courseCode: courses.courseCode, status: courses.status })
    .from(courses)
    .where(eq(courses.slug, decodeURIComponent(slug)))
    .limit(1);
  if (!c) return new Response("Not found", { status: 404 });
  const isPublic = c.status === "published";
  if (!isPublic && !(await isAdminRequest()) && !(await isClassMember(c.id))) return new Response("Not found", { status: 404 });

  // The banner shows the course's own title, or the module's title as the
  // module card shows it, so the cover and the card always match.
  let main = c.title.trim();
  const moduleN = Number(url.searchParams.get("module")) || 0;
  if (moduleN > 0) {
    const mods = await db
      .select({ title: courseModules.title })
      .from(courseModules)
      .where(eq(courseModules.courseId, c.id))
      .orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
    const mod = mods[moduleN - 1];
    if (!mod) return new Response("Not found", { status: 404 });
    main = mod.title.trim();
  }
  const size = titleSize(main);
  const chips = ["Live online", "Singapore", ...(c.courseCode ? [c.courseCode] : [])];
  const [bold, semi, mark] = await loadAssets();

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          position: "relative",
          backgroundColor: st.mid,
          backgroundImage: `radial-gradient(circle, ${st.dot} 1.5px, transparent 2px), radial-gradient(ellipse 60% 55% at 62% 40%, ${st.bloom}, transparent), linear-gradient(180deg, ${st.top} 0%, ${st.mid} 50%, ${st.bottom} 100%)`,
          backgroundSize: "30px 30px, 100% 100%, 100% 100%",
          color: st.text,
          fontFamily: "Inter",
        }}
      >
        {[270, 330, 390, 450].map((d) => (
          <div key={d} style={{ position: "absolute", left: -45 - d / 2, top: 585 - d / 2, width: d, height: d, borderRadius: d, border: `1.5px solid ${st.ring}` }} />
        ))}
        <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: 4, background: st.accent }} />

        <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "52px 60px 0" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={mark} width={62} height={62} alt="" />
          <div style={{ fontSize: 25, fontWeight: 700 }}>Tertiary Infotech Academy</div>
        </div>

        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 70px" }}>
          <div style={{ display: "flex", textAlign: "center", justifyContent: "center", fontSize: size, fontWeight: 700, lineHeight: 1.12, textShadow: st.shadow }}>{main}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 14, paddingBottom: 46 }}>
          {chips.map((label) => (
            <div
              key={label}
              style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 20px", borderRadius: 999, border: `2px solid ${st.accent}`, background: st.chip, fontSize: 19, fontWeight: 600 }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 10, background: st.accent }} />
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: "Inter", data: bold, weight: 700, style: "normal" },
        { name: "Inter", data: semi, weight: 600, style: "normal" },
      ],
      headers: {
        "Cache-Control": isPublic ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" : "private, no-store",
        ...(url.searchParams.get("download") === "1" ? { "Content-Disposition": `attachment; filename="${slug}${moduleN ? `-module-${moduleN}` : ""}-${styleKey}.png"` } : {}),
      },
    },
  );
  return image;
}
