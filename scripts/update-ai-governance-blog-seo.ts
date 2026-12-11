// Keyword and class-format update for the AI governance course promotion post
// (8 Dec 2026): targets "AI security", "AI governance", "AI cyber security" and
// "AI security management", and states the class format (live instructor-led
// online, 3 evenings a week, 7pm to 10pm SGT, highly hands-on).
//   npx tsx --env-file=.env scripts/update-ai-governance-blog-seo.ts
// Re-runnable: an edit whose result is already in the post is skipped.
// Then push the post to production through POST /api/admin/sync/posts.
import { generateJSON } from "@tiptap/html";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Image from "@tiptap/extension-image";
import { eq } from "drizzle-orm";
import { db } from "../src/db";
import { posts } from "../src/db/schema";

const SLUG = "ai-security-governance-course-promotion-2027";
const WSQ_AI_SECURITY = "https://www.tertiarycourses.com.sg/wsq-ai-security-professional.html";
const SCHEDULE = "3 evenings a week from 7pm to 10pm Singapore time";

const edits: [string, string][] = [
  // Second instalment after Module 1 (owner, 11 Dec 2026).
  ["<strong>Two months after the first class</strong> pay the remaining", "<strong>After Module 1</strong> pay the remaining"],
  [
    "covers those decisions. The January 2027 intake is part-time and fully live online, with a promotional course fee of",
    `covers those decisions, from AI governance to hands-on AI cyber security controls. The January 2027 intake is part-time and taught live online by an instructor, ${SCHEDULE}, with a promotional course fee of`,
  ],
  [
    "Classes are delivered live online, and Admissions confirms the exact timetable and invoicing during enrolment.",
    `Classes are taught live online by an instructor, ${SCHEDULE}, and Admissions confirms the class days and invoicing during enrolment.`,
  ],
  [
    "<h2>What an AI security review looks like</h2>",
    `<h2>How the live online classes run</h2>
<ul>
  <li><strong>Live and instructor-led.</strong> An instructor teaches every session in real time, so you can ask questions and discuss the AI systems your organisation uses.</li>
  <li><strong>Three evenings a week, 7pm to 10pm.</strong> Classes run in Singapore time (SGT, GMT+8): 39 sessions of 3 hours, so you can study after work.</li>
  <li><strong>Highly hands-on and practical.</strong> You work through AI launch decisions, AI cyber security risk assessments, supplier reviews and control designs rather than only listening to lectures.</li>
</ul>

<h2>What AI security management looks like in practice</h2>`,
  ],
  ["<h2>The four pillars the programme covers</h2>", "<h2>The four pillars of AI security the programme covers</h2>"],
  [
    "<h2>Who should consider the programme?</h2>\n<p>AI security engineers and cybersecurity practitioners can build on their technical experience by learning to connect safeguards with risk and policy decisions.",
    // "AI security" links to the WSQ AI Security Professional course (owner, 8 Dec 2026).
    `<h2>Who should take this AI security and AI governance course?</h2>\n<p><a href="${WSQ_AI_SECURITY}" target="_blank" rel="noopener noreferrer">AI security</a> engineers and cyber security practitioners can build on their technical experience by learning to connect AI cyber security safeguards with risk and policy decisions.`,
  ],
  [
    "<p>Yes. The programme is part-time and fully live online. If you are planning around work or family commitments, ask Admissions for the live session timetable before you enrol.</p>",
    `<p>Yes. The programme is part-time and taught live online by an instructor, ${SCHEDULE} (SGT, GMT+8). If you live in another time zone, check how those hours fall locally, and ask Admissions which days the classes run before you enrol.</p>`,
  ],
];

async function main() {
  const [post] = await db.select().from(posts).where(eq(posts.slug, SLUG)).limit(1);
  if (!post?.contentHtml) throw new Error(`post ${SLUG} not found`);
  let html = post.contentHtml;
  for (const [from, to] of edits) {
    if (html.includes(to)) continue;
    const count = html.split(from).length - 1;
    if (count !== 1) throw new Error(`expected one match, found ${count}: ${from.slice(0, 70)}`);
    html = html.replace(from, to);
  }
  await db
    .update(posts)
    .set({
      title: "AI Security & AI Governance Course Promotion for 2027",
      seoTitle: "AI Security & AI Governance Course: 2027 Promotion",
      seoDescription:
        "January 2027 AI security and AI governance course: live instructor-led online, 3 evenings a week, 7pm to 10pm SGT, hands-on. S$1,090 incl. GST promotion.",
      seoKeywords:
        "AI security, AI governance, AI cyber security, AI security management, AI security and governance course promotion, AI governance management, AI security course Singapore, live online AI security course, January 2027 intake",
      excerpt:
        "Study AI security and AI governance management with Tertiary Infotech Academy. The January 2027 course is taught live online by an instructor, 3 evenings a week from 7pm to 10pm SGT, with a promotional fee of S$1,090 including GST.",
      contentHtml: html,
      content: generateJSON(html, [StarterKit, Link, Image]),
      updatedAt: new Date(),
    })
    .where(eq(posts.id, post.id));
  console.log(`updated ${SLUG}: ${edits.length} edits, ${html.length} chars`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
