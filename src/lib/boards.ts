/**
 * The Academic Board and the Examination Board, as registered with the
 * regulator. Members are edited on /admin/company/boards (settings key
 * `aeb_members`); the list below is the fallback and the first-time content,
 * taken from the appointment letters of 25 April 2025 and the members' CVs.
 */
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

export type BoardMember = {
  name: string;
  /** Role on the boards, e.g. "Member, Academic Board and Examination Board". */
  role: string;
  /** Degrees and main credentials, one line. */
  credentials: string;
  summary: string;
  photoUrl: string;
  linkedinUrl: string;
};

export const BOARD_SETTING_KEY = "aeb_members";
export const BOARD_MAX_MEMBERS = 8;
const BOTH = "Member, Academic Board and Examination Board";

export const DEFAULT_BOARD_MEMBERS: BoardMember[] = [
  {
    name: "Dr Alfred Ang",
    role: `Principal · ${BOTH}`,
    credentials: "PhD (NUS), MEng and MSc (NTU), MBA (U21Global)",
    summary:
      "More than 20 years in AI, digital transformation and curriculum development. He has led the development of over 500 accredited courses and holds certifications across AI, cloud, cyber security and project management, with more than 20 peer-reviewed publications and 10 industrial patents.",
    photoUrl: "",
    linkedinUrl: "https://www.linkedin.com/in/angchewhoe/",
  },
  {
    name: "Dr Alvin Ang Wei Hern",
    role: BOTH,
    credentials: "PhD in Operations Research, MSc and BEng (NTU)",
    summary:
      "A data science and analytics educator with a doctorate in Operations Research from Nanyang Technological University. He holds the Advanced Certificate in Learning and Performance (ACLP) and a series of IBM data science credentials, and teaches Python, statistics and optimisation.",
    photoUrl: "",
    linkedinUrl: "https://www.linkedin.com/in/dr-alvin/",
  },
  {
    name: "Dr Muhammed Siraj",
    role: BOTH,
    credentials: "PhD (Universiti Putra Malaysia), MSc ICT (Aalborg University)",
    summary:
      "A cyber security trainer and practitioner with over 15 years in IT. His doctoral research is in security in computing and blockchain technology. He is a Certified Ethical Hacker (CEH) and Computer Hacking Forensic Investigator (CHFI), and has headed university IT services.",
    photoUrl: "",
    linkedinUrl: "",
  },
];

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const httpsLink = (v: unknown) => {
  const s = str(v, 1000);
  return /^https:\/\/[^\s]+$/.test(s) ? s : "";
};

/** Keep only well-formed members; links must be https. */
export function cleanBoardMembers(raw: unknown): BoardMember[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m) => {
      const o = (m ?? {}) as Record<string, unknown>;
      return {
        name: str(o.name, 120),
        role: str(o.role, 200),
        credentials: str(o.credentials, 300),
        summary: str(o.summary, 900),
        photoUrl: httpsLink(o.photoUrl),
        linkedinUrl: httpsLink(o.linkedinUrl),
      };
    })
    .filter((m) => m.name.length > 1)
    .slice(0, BOARD_MAX_MEMBERS);
}

export async function getBoardMembers(): Promise<BoardMember[]> {
  try {
    const [row] = await db.select().from(settings).where(eq(settings.key, BOARD_SETTING_KEY)).limit(1);
    const members = cleanBoardMembers(row?.value);
    return members.length ? members : DEFAULT_BOARD_MEMBERS;
  } catch {
    return DEFAULT_BOARD_MEMBERS;
  }
}

export async function saveBoardMembers(members: BoardMember[]): Promise<void> {
  const value = cleanBoardMembers(members) as unknown as object;
  await db
    .insert(settings)
    .values({ key: BOARD_SETTING_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: new Date() } });
}
