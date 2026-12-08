/**
 * Course image generator: a branded 1200 × 630 PNG for a course, drawn from
 * its saved title and code (no external image service). Published courses are
 * public (the image is their link preview); drafts need a staff session.
 *
 *   /api/course-cover/<slug>?style=matrix|mint|midnight[&module=N][&download=1]
 *
 * `module=N` draws the cover of the course's Nth module (by its order).
 */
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

const STYLES = {
  matrix: { bg: "linear-gradient(135deg, #04140d 0%, #0a2a1c 55%, #0f3d29 100%)", text: "#ffffff", muted: "#9fd8bb", accent: "#34d399", grid: "rgba(52,211,153,0.10)", chip: "rgba(52,211,153,0.16)" },
  mint: { bg: "linear-gradient(135deg, #f2fbf6 0%, #dff5e9 60%, #c9eedb 100%)", text: "#0b1f17", muted: "#3d5f4f", accent: "#047857", grid: "rgba(4,120,87,0.09)", chip: "rgba(4,120,87,0.10)" },
  midnight: { bg: "linear-gradient(135deg, #070b1f 0%, #121a45 55%, #1d2b6b 100%)", text: "#ffffff", muted: "#b7c3f5", accent: "#7dd3fc", grid: "rgba(125,211,252,0.10)", chip: "rgba(125,211,252,0.16)" },
} as const;
type StyleKey = keyof typeof STYLES;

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

  const m = /^advanced certificate in\s+(.+)$/i.exec(c.title.trim());
  let kicker = m ? "Advanced Certificate in" : "Course";
  let main = m ? m[1] : c.title.trim();
  const moduleN = Number(url.searchParams.get("module")) || 0;
  if (moduleN > 0) {
    const mods = await db
      .select({ title: courseModules.title })
      .from(courseModules)
      .where(eq(courseModules.courseId, c.id))
      .orderBy(asc(courseModules.sortOrder), asc(courseModules.id));
    const mod = mods[moduleN - 1];
    if (!mod) return new Response("Not found", { status: 404 });
    kicker = `Module ${moduleN} of ${mods.length}`;
    main = mod.title.replace(/^module\s*\d+\s*[:.\-–]\s*/i, "").trim() || mod.title;
  }
  const size = main.length > 48 ? 58 : main.length > 30 ? 70 : 84;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          backgroundImage: `linear-gradient(${st.grid} 1px, transparent 1px), linear-gradient(90deg, ${st.grid} 1px, transparent 1px), ${st.bg}`,
          backgroundSize: "48px 48px, 48px 48px, 100% 100%",
          color: st.text,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: st.accent,
              color: styleKey === "mint" ? "#ffffff" : "#04140d",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 34,
              fontWeight: 800,
            }}
          >
            T
          </div>
          <div style={{ fontSize: 30, fontWeight: 700 }}>Tertiary Infotech Academy</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: st.accent, fontWeight: 700 }}>{kicker}</div>
          <div style={{ fontSize: size, fontWeight: 800, lineHeight: 1.05, maxWidth: 1050 }}>{main}</div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 24, color: st.muted }}>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: st.chip, color: st.text }}>Live online</div>
            <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: st.chip, color: st.text }}>Singapore</div>
            {c.courseCode ? (
              <div style={{ display: "flex", padding: "8px 18px", borderRadius: 999, background: st.chip, color: st.text }}>{c.courseCode}</div>
            ) : null}
          </div>
          <div style={{ display: "flex" }}>tertiaryinfotech.edu.sg</div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": isPublic ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" : "private, no-store",
        ...(url.searchParams.get("download") === "1" ? { "Content-Disposition": `attachment; filename="${slug}${moduleN ? `-module-${moduleN}` : ""}-${styleKey}.png"` } : {}),
      },
    },
  );
  return image;
}
