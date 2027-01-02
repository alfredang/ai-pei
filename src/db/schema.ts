import {
  pgTable,
  serial,
  text,
  varchar,
  timestamp,
  jsonb,
  integer,
  boolean,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

export const statusEnum = pgEnum("status", ["draft", "published", "archived"]);
export const roleEnum = pgEnum("role", ["admin", "editor", "author"]);
export const leadStatusEnum = pgEnum("lead_status", [
  "new",
  "follow_up",
  "contacted",
  "qualified",
  "converted",
  "lost",
]);
export const categoryTypeEnum = pgEnum("category_type", ["page", "post"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  // Legacy single role, kept in step via legacyRoleFor(); `roles` is the source of truth.
  role: roleEnum("role").notNull().default("admin"),
  // student | teacher | developer | marketing | admin — see src/lib/roles.ts
  roles: text("roles").array().notNull().default(sql`'{}'::text[]`),
  phone: varchar("phone", { length: 50 }),
  // Identity document for PEI records (attendance sheet, contract). Staff and Principal views only.
  idType: varchar("id_type", { length: 16 }), // nric | fin | passport
  idNumber: varchar("id_number", { length: 32 }),
  nationality: varchar("nationality", { length: 64 }),
  // My Profile (edited by the person themself)
  photoUrl: text("photo_url"),
  jobTitle: varchar("job_title", { length: 120 }),
  secondaryEmail: varchar("secondary_email", { length: 255 }),
  linkedinUrl: text("linkedin_url"),
  bio: text("bio"),
  active: boolean("active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  type: categoryTypeEnum("type").notNull().default("post"),
});

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
});

// Generic SEO + content fields shared by pages and posts
const contentColumns = {
  slug: varchar("slug", { length: 255 }).notNull(),
  title: varchar("title", { length: 500 }).notNull(),
  excerpt: text("excerpt"),
  content: jsonb("content").notNull(), // TipTap JSON
  contentHtml: text("content_html"), // Rendered HTML cache
  status: statusEnum("status").notNull().default("draft"),
  seoTitle: varchar("seo_title", { length: 500 }),
  seoDescription: text("seo_description"),
  seoKeywords: text("seo_keywords"),
  ogImage: text("og_image"),
  canonicalUrl: text("canonical_url"),
  noIndex: boolean("no_index").notNull().default(false),
  authorId: integer("author_id").references(() => users.id),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
};

export const pages = pgTable(
  "pages",
  {
    id: serial("id").primaryKey(),
    ...contentColumns,
    categoryId: integer("category_id").references(() => categories.id),
  },
  (t) => [uniqueIndex("pages_slug_uq").on(t.slug)],
);

export const posts = pgTable(
  "posts",
  {
    id: serial("id").primaryKey(),
    ...contentColumns,
    featuredImage: text("featured_image"),
    categoryId: integer("category_id").references(() => categories.id),
    readingTime: integer("reading_time"),
    viewCount: integer("view_count").notNull().default(0),
    featured: boolean("featured").notNull().default(false),
  },
  (t) => [
    uniqueIndex("posts_slug_uq").on(t.slug),
    index("posts_status_published_idx").on(t.status, t.publishedAt),
  ],
);

export const postTags = pgTable(
  "post_tags",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("post_tags_pk").on(t.postId, t.tagId)],
);

export const courses = pgTable(
  "courses",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 255 }).notNull(),
    title: varchar("title", { length: 500 }).notNull(),
    courseCode: varchar("course_code", { length: 64 }),
    gobusinessApplicationRef: varchar("gobusiness_application_ref", { length: 64 }),
    certificate: text("certificate"), // certification awarded
    summary: text("summary"), // short blurb for listing cards
    overview: text("overview"), // "What's This Course About"
    outcomes: text("outcomes"), // Program Outcomes (one bullet per line)
    whoShouldEnroll: text("who_should_enroll"), // Who Should Enroll (one bullet per line)
    assessment: varchar("assessment", { length: 255 }),
    priceExclGst: varchar("price_excl_gst", { length: 50 }),
    priceInclGst: varchar("price_incl_gst", { length: 50 }),
    fundingTags: jsonb("funding_tags").$type<string[]>().default([]),
    brochureUrl: text("brochure_url"),
    heroImage: text("hero_image"),
    status: statusEnum("status").notNull().default("draft"),
    sortOrder: integer("sort_order").notNull().default(0),
    seoTitle: varchar("seo_title", { length: 500 }),
    seoDescription: text("seo_description"),
    // SEO meta set by a Developer in the course editor. When filled, these win
    // over the built-in keyword SEO and the legacy seo_* fields.
    metaTitle: varchar("meta_title", { length: 255 }),
    metaDescription: text("meta_description"),
    metaKeywords: text("meta_keywords"), // comma-separated
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("courses_slug_uq").on(t.slug)],
);

export const courseModules = pgTable(
  "course_modules",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 500 }).notNull(),
    kind: varchar("kind", { length: 32 }), // 'foundation' | 'elective'
    details: text("details"),
    sessions: varchar("sessions", { length: 255 }),
    duration: varchar("duration", { length: 255 }),
    registrationLink: text("registration_link"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("course_modules_course_idx").on(t.courseId)],
);

// ─── LMS ────────────────────────────────────────────────────────────────────
// Course content (built by Developers) hangs off `courses`; a class is one run
// of a course with its own Course Run ID, members, sessions and exams.

export const courseLessons = pgTable(
  "course_lessons",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    // The course module this lesson belongs to (null = not grouped).
    moduleId: integer("module_id").references(() => courseModules.id, { onDelete: "set null" }),
    title: varchar("title", { length: 500 }).notNull(),
    body: text("body"), // plain text / simple HTML notes
    videoUrl: text("video_url"),
    durationMinutes: integer("duration_minutes"),
    // The quiz at the end of the topic: multiple-choice questions, `answer` = index of the correct option.
    quiz: jsonb("quiz").$type<{ q: string; options: string[]; answer: number }[]>().notNull().default([]),
    // Sub topics with URL links, embedded videos and the quiz, as the ai-mms Lesson builder (src/lib/lesson-content.ts).
    content: jsonb("content").$type<{ title: string; links: { type: "web" | "yt" | "qz"; title: string; url: string }[] }[]>().notNull().default([]),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("course_lessons_course_idx").on(t.courseId)],
);

// audience: 'all' (students + teachers) | 'teacher' (teacher-only, e.g. lesson plan)
export const courseMaterials = pgTable(
  "course_materials",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 500 }).notNull(),
    url: text("url").notNull(),
    audience: varchar("audience", { length: 16 }).notNull().default("all"),
    // The module it belongs to; null = the whole course (shown in every module).
    moduleId: integer("module_id").references(() => courseModules.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("course_materials_course_idx").on(t.courseId)],
);

// status: scheduled | confirmed | ongoing | completed | cancelled
export const classes = pgTable(
  "classes",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "restrict" }),
    // The one course module this class runs (a module is a class); null = an older class that runs the whole course.
    moduleId: integer("module_id").references(() => courseModules.id, { onDelete: "set null" }),
    runCode: varchar("run_code", { length: 32 }).notNull(), // Course Run ID, e.g. C000123
    title: varchar("title", { length: 500 }),
    startDate: varchar("start_date", { length: 10 }), // YYYY-MM-DD
    endDate: varchar("end_date", { length: 10 }),
    schedule: varchar("schedule", { length: 255 }), // e.g. Mon, Wed, Fri 7–10 PM SGT
    mode: varchar("mode", { length: 16 }).notNull().default("online"),
    meetingUrl: text("meeting_url"),
    whatsappUrl: text("whatsapp_url"), // class WhatsApp group invite link
    venue: varchar("venue", { length: 255 }),
    status: varchar("status", { length: 16 }).notNull().default("scheduled"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("classes_run_code_uq").on(t.runCode), index("classes_course_idx").on(t.courseId)],
);

// role: student | teacher ; status: enrolled | pending | withdrawn | completed
export const classMembers = pgTable(
  "class_members",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 16 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("enrolled"),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("class_members_uq").on(t.classId, t.userId, t.role),
    index("class_members_user_idx").on(t.userId),
  ],
);

export const classSessions = pgTable(
  "class_sessions",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    sessionDate: varchar("session_date", { length: 10 }).notNull(), // YYYY-MM-DD
    startTime: varchar("start_time", { length: 5 }), // HH:MM SGT
    endTime: varchar("end_time", { length: 5 }),
    title: varchar("title", { length: 255 }),
    // The course lesson this session delivers (set by "Generate timetable"): ties the session to its module.
    lessonId: integer("lesson_id").references(() => courseLessons.id, { onDelete: "set null" }),
    // The module of a session that delivers no lesson: the module's exam sessions.
    moduleId: integer("module_id").references(() => courseModules.id, { onDelete: "set null" }),
  },
  (t) => [index("class_sessions_class_idx").on(t.classId)],
);

// status: present | absent | late | excused
export const attendance = pgTable(
  "attendance",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull(),
    method: varchar("method", { length: 16 }).notNull().default("teacher"), // teacher | self | qr (student check-in)
    reason: varchar("reason", { length: 255 }), // reason of absence
    markedById: integer("marked_by_id").references(() => users.id, { onDelete: "set null" }),
    markedAt: timestamp("marked_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("attendance_uq").on(t.sessionId, t.userId)],
);

export const announcements = pgTable(
  "announcements",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body").notNull(),
    linkUrl: text("link_url"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("announcements_class_idx").on(t.classId)],
);

// An exam belongs to a course (written by a Developer) and is opened per class
// by the Teacher. status: draft | published
export const exams = pgTable(
  "exams",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 500 }).notNull(),
    instructions: text("instructions"),
    durationMinutes: integer("duration_minutes"),
    passMark: integer("pass_mark").notNull().default(50), // percent of total marks
    // The module this exam assesses; null = the whole course (counts towards the final certificate).
    moduleId: integer("module_id").references(() => courseModules.id, { onDelete: "set null" }),
    // mcq | written | practical | case_study | assignment (src/lib/exam-kinds.ts)
    kind: varchar("kind", { length: 16 }).notNull().default("mcq"),
    // Optional assessment link (question paper as a Google Doc or Form), shown with the exam.
    linkUrl: text("link_url"),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("exams_course_idx").on(t.courseId)],
);

// kind: mcq | short. `answer` is the MCQ option index (as text) or a model
// answer for short questions — never sent to students.
export const examQuestions = pgTable(
  "exam_questions",
  {
    id: serial("id").primaryKey(),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).notNull().default("mcq"),
    prompt: text("prompt").notNull(),
    options: jsonb("options").$type<string[]>().notNull().default([]),
    answer: text("answer"),
    marks: integer("marks").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("exam_questions_exam_idx").on(t.examId)],
);

// A student's attempt at a topic quiz (course_lessons.quiz) in a class; every attempt is kept.
export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id")
      .notNull()
      .references(() => courseLessons.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<number[]>().notNull().default([]),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("quiz_attempts_class_idx").on(t.classId, t.lessonId)],
);

// Which exams are open in which class (the Teacher opens/closes them).
export const classExams = pgTable(
  "class_exams",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    isOpen: boolean("is_open").notNull().default(false),
    openedAt: timestamp("opened_at"),
  },
  (t) => [uniqueIndex("class_exams_uq").on(t.classId, t.examId)],
);

// result: C (competent) | NYC (not yet competent) | null until graded
export const examSubmissions = pgTable(
  "exam_submissions",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    examId: integer("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<Record<string, string>>().notNull().default({}),
    autoScore: integer("auto_score"),
    score: integer("score"),
    totalMarks: integer("total_marks"),
    result: varchar("result", { length: 8 }),
    feedback: text("feedback"),
    submittedAt: timestamp("submitted_at").defaultNow().notNull(),
    gradedById: integer("graded_by_id").references(() => users.id, { onDelete: "set null" }),
    gradedAt: timestamp("graded_at"),
    // The assessor's sign-off, as signed: a copy of their signature, name and time.
    assessorSignature: text("assessor_signature"), // PNG data URL
    assessorName: varchar("assessor_name", { length: 255 }),
    assessorSignedAt: timestamp("assessor_signed_at"),
  },
  (t) => [uniqueIndex("exam_submissions_uq").on(t.classId, t.examId, t.userId)],
);

// Each assessor's saved signature, drawn once on the Grading Roster.
export const assessorSignatures = pgTable("assessor_signatures", {
  userId: integer("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  image: text("image").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Signatures captured at check-in (QR page) or by the teacher on the
// attendance tab. image is a validated PNG data URL. signer_role: student | teacher
export const attendanceSignatures = pgTable(
  "attendance_signatures",
  {
    id: serial("id").primaryKey(),
    sessionId: integer("session_id")
      .notNull()
      .references(() => classSessions.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    signerRole: varchar("signer_role", { length: 16 }).notNull(),
    // Kept as signed: the name at the time, and who was signed in when it was captured.
    signerName: varchar("signer_name", { length: 255 }),
    capturedById: integer("captured_by_id").references(() => users.id, { onDelete: "set null" }),
    image: text("image").notNull(),
    signedAt: timestamp("signed_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("attendance_signatures_uq").on(t.sessionId, t.userId, t.signerRole)],
);

// One course feedback form per student per class (rating 1–5).
export const classFeedback = pgTable(
  "class_feedback",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    // Per-question ratings (1–5) keyed by the question id in src/lib/feedback.ts.
    ratings: jsonb("ratings").$type<Record<string, number>>().notNull().default({}),
    comments: text("comments"),
    // The course module the feedback is about; 0 = the whole course.
    moduleId: integer("module_id").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("class_feedback_module_uq").on(t.classId, t.userId, t.moduleId)],
);

// Certificates for a class: one per module of the course (module_id = the
// course_modules id) and one final certificate (module_id = 0). `title` is
// what the certificate awards, kept as issued.
export const certificates = pgTable(
  "certificates",
  {
    id: serial("id").primaryKey(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moduleId: integer("module_id").notNull().default(0),
    title: varchar("title", { length: 500 }).notNull().default(""),
    certNo: varchar("cert_no", { length: 64 }).notNull(),
    issuedAt: timestamp("issued_at").defaultNow().notNull(),
    issuedById: integer("issued_by_id").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => [
    uniqueIndex("certificates_member_uq").on(t.classId, t.userId, t.moduleId),
    uniqueIndex("certificates_no_uq").on(t.certNo),
  ],
);

export const courseFavourites = pgTable(
  "course_favourites",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("course_favourites_uq").on(t.userId, t.courseId)],
);

// PEI-Student Contract for one student in one class (Standard PEI-Student
// Contract v4.1 + Form 12 advisory note). `data` holds the Schedule A–D
// fields as agreed; it is frozen once the student signs.
// status: draft | sent | signed | void
export const studentContracts = pgTable(
  "student_contracts",
  {
    id: serial("id").primaryKey(),
    contractNo: varchar("contract_no", { length: 64 }).notNull(),
    classId: integer("class_id")
      .notNull()
      .references(() => classes.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    studentSignature: text("student_signature"), // PNG data URL
    signedName: varchar("signed_name", { length: 255 }),
    signedAt: timestamp("signed_at"),
    form12AcknowledgedAt: timestamp("form12_acknowledged_at"),
    sentAt: timestamp("sent_at"),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("student_contracts_no_uq").on(t.contractNo),
    uniqueIndex("student_contracts_member_uq").on(t.classId, t.userId),
    index("student_contracts_user_idx").on(t.userId),
  ],
);

// Minutes of an Academic Board / Examination Board meeting. `items` are the
// numbered discussion items. Signing by the Principal freezes the minutes.
// board: academic | examination | joint ; status: draft | signed
export type MinuteItem = { title: string; discussion: string; action: string; owner: string; due: string };
export const boardMinutes = pgTable(
  "board_minutes",
  {
    id: serial("id").primaryKey(),
    refNo: varchar("ref_no", { length: 32 }).notNull(),
    board: varchar("board", { length: 16 }).notNull().default("joint"),
    meetingDate: varchar("meeting_date", { length: 10 }).notNull(), // YYYY-MM-DD
    startTime: varchar("start_time", { length: 5 }),
    endTime: varchar("end_time", { length: 5 }),
    venue: varchar("venue", { length: 255 }),
    chair: varchar("chair", { length: 255 }),
    attendees: text("attendees"), // one per line
    absent: text("absent"), // one per line
    items: jsonb("items").$type<MinuteItem[]>().notNull().default([]),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    signature: text("signature"), // PNG data URL
    signedName: varchar("signed_name", { length: 255 }),
    signedTitle: varchar("signed_title", { length: 255 }),
    signedAt: timestamp("signed_at"),
    signedById: integer("signed_by_id").references(() => users.id, { onDelete: "set null" }),
    createdById: integer("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("board_minutes_ref_uq").on(t.refNo), index("board_minutes_date_idx").on(t.meetingDate)],
);

// Student billing (recorded by an admin). status: unpaid | paid | void
export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    classId: integer("class_id").references(() => classes.id, { onDelete: "set null" }),
    invoiceNo: varchar("invoice_no", { length: 64 }).notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("SGD"),
    status: varchar("status", { length: 16 }).notNull().default("unpaid"),
    issuedOn: varchar("issued_on", { length: 10 }).notNull(), // YYYY-MM-DD
    paidOn: varchar("paid_on", { length: 10 }),
    documentUrl: text("document_url"),
    // QuickBooks Invoice Subflow (src/lib/quickbooks-invoices.ts): one invoice per
    // Schedule B instalment of a signed contract. qbo_status: creating | created | sent
    contractId: integer("contract_id").references(() => studentContracts.id, { onDelete: "set null" }),
    instalment: integer("instalment"), // 1-based, as listed in Schedule B
    dueOn: varchar("due_on", { length: 10 }), // YYYY-MM-DD; null when Schedule B's due text has no date
    qboInvoiceId: varchar("qbo_invoice_id", { length: 32 }),
    qboStatus: varchar("qbo_status", { length: 16 }),
    qboSentAt: timestamp("qbo_sent_at"),
    qboError: text("qbo_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("invoices_no_uq").on(t.invoiceNo),
    index("invoices_user_idx").on(t.userId),
    uniqueIndex("invoices_contract_instalment_uq").on(t.contractId, t.instalment).where(sql`contract_id IS NOT NULL`),
  ],
);

// Teacher payouts (recorded by an admin). status: pending | paid
export const teacherPayouts = pgTable(
  "teacher_payouts",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    classId: integer("class_id").references(() => classes.id, { onDelete: "set null" }),
    description: varchar("description", { length: 500 }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("SGD"),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    paidOn: varchar("paid_on", { length: 10 }),
    reference: varchar("reference", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("teacher_payouts_user_idx").on(t.userId)],
);

// One-time sign-in codes. `purpose` is login | register; a register code
// carries the pending registration in `payload` until the code is confirmed.
export const loginCodes = pgTable(
  "login_codes",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    codeHash: varchar("code_hash", { length: 128 }).notNull(),
    purpose: varchar("purpose", { length: 16 }).notNull().default("login"),
    payload: jsonb("payload"),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: timestamp("expires_at").notNull(),
    usedAt: timestamp("used_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("login_codes_email_idx").on(t.email, t.purpose)],
);

export const menus = pgTable("menus", {
  id: serial("id").primaryKey(),
  location: varchar("location", { length: 50 }).notNull().unique(), // 'header' | 'footer'
  name: varchar("name", { length: 255 }).notNull(),
});

export const menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  menuId: integer("menu_id")
    .notNull()
    .references(() => menus.id, { onDelete: "cascade" }),
  parentId: integer("parent_id"),
  label: varchar("label", { length: 255 }).notNull(),
  href: text("href").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  openInNewTab: boolean("open_in_new_tab").notNull().default(false),
});

export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  filename: varchar("filename", { length: 500 }).notNull(),
  path: text("path").notNull(),
  alt: text("alt"),
  mime: varchar("mime", { length: 100 }),
  width: integer("width"),
  height: integer("height"),
  sizeBytes: integer("size_bytes"),
  uploadedById: integer("uploaded_by_id").references(() => users.id),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
});

export const leads = pgTable(
  "leads",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 50 }),
    company: varchar("company", { length: 255 }),
    message: text("message"),
    source: varchar("source", { length: 100 }), // page slug
    status: leadStatusEnum("status").notNull().default("new"),
    notes: text("notes"),
    score: integer("score"), // 1-10, computed at intake / backfill
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("leads_status_created_idx").on(t.status, t.createdAt)],
);

export const leadBlocklist = pgTable(
  "lead_blocklist",
  {
    id: serial("id").primaryKey(),
    pattern: varchar("pattern", { length: 255 }).notNull(), // email or *@domain glob
    kind: varchar("kind", { length: 16 }).notNull(), // 'block' | 'allow'
    reason: text("reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("lead_blocklist_pattern_uq").on(t.pattern, t.kind),
    index("lead_blocklist_kind_idx").on(t.kind),
  ],
);

// Affiliates who refer international students. `code` is the ?ref= value in
// their tracking link — treat it as immutable once shared.
export const affiliates = pgTable("affiliates", {
  id: serial("id").primaryKey(),
  code: varchar("code", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  country: varchar("country", { length: 100 }),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Exploratory applications submitted via /apply.html. `affiliateCode` keeps
// the raw ?ref= value even if it didn't match an active affiliate.
export const affiliateReferrals = pgTable(
  "affiliate_referrals",
  {
    id: serial("id").primaryKey(),
    affiliateId: integer("affiliate_id").references(() => affiliates.id, {
      onDelete: "set null",
    }),
    affiliateCode: varchar("affiliate_code", { length: 64 }),
    name: varchar("name", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 50 }).notNull(),
    nationality: varchar("nationality", { length: 100 }).notNull(),
    program: varchar("program", { length: 500 }).notNull(),
    preferredStart: varchar("preferred_start", { length: 50 }).notNull(),
    mode: varchar("mode", { length: 20 }), // "Online" | "Physical"; null on rows before the field existed
    message: text("message"),
    // For the admissions check and the PEI-Student Contract (programme
    // registration form); null on /apply.html rows. The ID number is shown to
    // Admin and Principal only (canSeeIdentity).
    idType: varchar("id_type", { length: 16 }), // passport | nric | fin
    idNumber: varchar("id_number", { length: 32 }),
    dateOfBirth: varchar("date_of_birth", { length: 10 }), // YYYY-MM-DD
    highestQualification: varchar("highest_qualification", { length: 100 }),
    qualificationDetails: varchar("qualification_details", { length: 500 }),
    workExperienceYears: integer("work_experience_years"),
    // new | contacted | batch_confirmed | contract_sent | enrolled | withdrawn
    status: varchar("status", { length: 32 }).notNull().default("new"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("affiliate_referrals_affiliate_idx").on(t.affiliateId),
    index("affiliate_referrals_created_idx").on(t.createdAt),
  ],
);

export const settings = pgTable("settings", {
  key: varchar("key", { length: 100 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const blogScheduleRuns = pgTable("blog_schedule_runs", {
  id: serial("id").primaryKey(),
  runAt: timestamp("run_at").defaultNow().notNull(),
  trigger: varchar("trigger", { length: 16 }).notNull(), // cron | http | manual
  status: varchar("status", { length: 16 }).notNull(),   // ok | skipped | error
  videoId: varchar("video_id", { length: 32 }),
  videoTitle: text("video_title"),
  videoUrl: text("video_url"),
  postId: integer("post_id").references(() => posts.id, { onDelete: "set null" }),
  postSlug: varchar("post_slug", { length: 255 }),
  durationMs: integer("duration_ms"),
  errorMessage: text("error_message"),
});

export const redirects = pgTable("redirects", {
  id: serial("id").primaryKey(),
  fromPath: varchar("from_path", { length: 1000 }).notNull().unique(),
  toPath: varchar("to_path", { length: 1000 }).notNull(),
  statusCode: integer("status_code").notNull().default(301),
});

// Relations
export const postsRelations = relations(posts, ({ one, many }) => ({
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  category: one(categories, {
    fields: [posts.categoryId],
    references: [categories.id],
  }),
  tags: many(postTags),
}));

export const postTagsRelations = relations(postTags, ({ one }) => ({
  post: one(posts, { fields: [postTags.postId], references: [posts.id] }),
  tag: one(tags, { fields: [postTags.tagId], references: [tags.id] }),
}));

export const pagesRelations = relations(pages, ({ one }) => ({
  author: one(users, { fields: [pages.authorId], references: [users.id] }),
}));

export const coursesRelations = relations(courses, ({ many }) => ({
  modules: many(courseModules),
}));

export const courseModulesRelations = relations(courseModules, ({ one }) => ({
  course: one(courses, {
    fields: [courseModules.courseId],
    references: [courses.id],
  }),
}));
