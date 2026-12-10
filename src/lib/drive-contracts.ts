/**
 * Signed PEI-Student Contracts are kept in Google Drive, never on the server
 * (owner's rule, 11 Dec 2026):
 *
 *   35 Tertiary PEI Projects / <course> / <start date>-<teachers> / Student Contracts / <contract>.pdf
 *
 * The course folder is "<Course Code> - <Title>" (title only while the course
 * has no code), as for the WSQ courses. The class folder is the class's start
 * date and teachers, e.g. "4 Jan 2027-Dr. Alfred Ang"; an existing folder for
 * the same date is reused even if the teachers changed since. Drive access is
 * the Gmail OAuth account (sales@tertiarycourses.com.sg, which owns the root
 * folder; its token carries the Drive scope).
 */
import { Readable } from "node:stream";
import { and, asc, eq } from "drizzle-orm";
import { google, type drive_v3 } from "googleapis";
import { db } from "@/db";
import { classMembers, users } from "@/db/schema";
import { formatDate } from "@/lib/lms";
import { getCredential } from "@/lib/secrets";

/** "35 Tertiary PEI Projects" in the sales@ Drive. */
export const PEI_DRIVE_ROOT = "1kJeVl-3xx7NrWoM5dUjk9d6TW5AbrFbY";
export const CONTRACTS_FOLDER = "Student Contracts";
const FOLDER = "application/vnd.google-apps.folder";

async function driveClient(): Promise<drive_v3.Drive> {
  const [clientId, clientSecret, refreshToken] = await Promise.all([
    getCredential("gmail_client_id"),
    getCredential("gmail_client_secret"),
    getCredential("gmail_refresh_token"),
  ]);
  if (!clientId || !clientSecret || !refreshToken) throw new Error("Google OAuth (Settings → Credentials) is not set");
  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });
  return google.drive({ version: "v3", auth });
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");

/** The child folder `name` of `parentId` (or the first one `match` accepts), created when there is none. */
async function folder(drive: drive_v3.Drive, parentId: string, name: string, match?: (n: string) => boolean): Promise<string> {
  const { data } = await drive.files.list({
    q: `'${parentId}' in parents and mimeType = '${FOLDER}' and trashed = false`,
    fields: "files(id,name)",
    pageSize: 200,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  const hit = data.files?.find((f) => f.name === name) ?? (match ? data.files?.find((f) => f.name && match(f.name)) : undefined);
  if (hit?.id) return hit.id;
  const created = await drive.files.create({
    requestBody: { name, mimeType: FOLDER, parents: [parentId] },
    fields: "id",
    supportsAllDrives: true,
  });
  return created.data.id!;
}

/** "<Course Code> - <Title>", or the title while the course has no real code. */
export function courseFolderName(course: { title: string; courseCode: string | null }): string {
  const code = (course.courseCode ?? "").trim();
  return code && !/X{3,}/.test(code) ? `${code} - ${course.title}` : course.title;
}

/** The course's folder under the PEI root (also used to set up every approved course's folder). */
export async function courseFolder(course: { title: string; courseCode: string | null }, drive?: drive_v3.Drive): Promise<string> {
  const d = drive ?? (await driveClient());
  // Match on the title too, so the folder survives a course code being added later.
  return folder(d, PEI_DRIVE_ROOT, courseFolderName(course), (n) => n === course.title || n.endsWith(` - ${course.title}`));
}

async function teacherNames(classId: number): Promise<string> {
  const rows = await db
    .select({ name: users.name })
    .from(classMembers)
    .innerJoin(users, eq(users.id, classMembers.userId))
    .where(and(eq(classMembers.classId, classId), eq(classMembers.role, "teacher")))
    .orderBy(asc(classMembers.id));
  return rows.map((r) => r.name).join(" & ") || "Teacher TBC";
}

/**
 * Put a signed contract PDF in its class's Student Contracts folder; a second
 * filing of the same contract replaces the file. Returns the file's Drive link.
 */
export async function fileContractInDrive(p: {
  course: { title: string; courseCode: string | null };
  cls: { id: number; startDate: string | null; runCode: string };
  fileName: string;
  pdf: Buffer;
}): Promise<string> {
  const drive = await driveClient();
  const courseId = await courseFolder(p.course, drive);
  const date = p.cls.startDate ? formatDate(p.cls.startDate) : p.cls.runCode;
  const classId = await folder(drive, courseId, `${date}-${await teacherNames(p.cls.id)}`, (n) => n.startsWith(`${date}-`));
  const contractsId = await folder(drive, classId, CONTRACTS_FOLDER);
  const { data } = await drive.files.list({
    q: `'${contractsId}' in parents and name = '${q(p.fileName)}' and trashed = false`,
    fields: "files(id)",
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  const media = { mimeType: "application/pdf", body: Readable.from(p.pdf) };
  const existing = data.files?.[0]?.id;
  const res = existing
    ? await drive.files.update({ fileId: existing, media, fields: "id,webViewLink", supportsAllDrives: true })
    : await drive.files.create({
        requestBody: { name: p.fileName, parents: [contractsId], mimeType: "application/pdf" },
        media,
        fields: "id,webViewLink",
        supportsAllDrives: true,
      });
  return res.data.webViewLink ?? `https://drive.google.com/file/d/${res.data.id}/view`;
}
