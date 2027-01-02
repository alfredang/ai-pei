/**
 * Signed PEI-Student Contracts are kept in Google Drive, never on the server
 * (owner's rule, 11 Dec 2026):
 *
 *   35 Tertiary PEI Projects / <course> / Classes / <start date YYYYMMDD>_<Course Run ID> / Student Contracts / <contract>.pdf
 *
 * The course folder is "<Course Code> - <Title>" (title only while the course
 * has no code), as for the WSQ courses. The class folder (owner's rule, 2 Jan
 * 2027) is e.g. "20270104_TGS-2026065022-01-2027". Drive access is
 * the Gmail OAuth account (sales@tertiarycourses.com.sg, which owns the root
 * folder; its token carries the Drive scope).
 */
import { Readable } from "node:stream";
import { google, type drive_v3 } from "googleapis";
import { getCredential } from "@/lib/secrets";

/** "35 Tertiary PEI Projects" in the sales@ Drive. */
export const PEI_DRIVE_ROOT = "1kJeVl-3xx7NrWoM5dUjk9d6TW5AbrFbY";
export const CONTRACTS_FOLDER = "Student Contracts";
const CLASSES_FOLDER = "Classes";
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

/** "<start date YYYYMMDD>_<Course Run ID>"; the Course Run ID alone while the class has no start date. */
export function classFolderName(cls: { startDate: string | null; runCode: string }): string {
  return cls.startDate ? `${cls.startDate.replaceAll("-", "")}_${cls.runCode}` : cls.runCode;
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
  const classesId = await folder(drive, courseId, CLASSES_FOLDER);
  // Matched on the Course Run ID, so the folder survives a change of start date.
  const classId = await folder(drive, classesId, classFolderName(p.cls), (n) => n === p.cls.runCode || n.endsWith(`_${p.cls.runCode}`));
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
