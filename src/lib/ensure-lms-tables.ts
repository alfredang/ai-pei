import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureCourseTables } from "./ensure-course-tables";

/**
 * Idempotently provision the LMS schema: multi-role users, classes, members,
 * sessions, attendance, announcements, lessons, materials, exams and sign-in
 * codes. Production has no migrate step and its DB is not reachable from a dev
 * machine, so POST /api/admin/sync/migrate calls this. Safe to run repeatedly.
 *
 * Mirrors src/db/schema.ts — change both together.
 */
export async function ensureLmsTables(): Promise<string[]> {
  const ran: string[] = [];
  await ensureCourseTables();

  // ── users: multi-role + profile columns ────────────────────────────────
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS roles text[] NOT NULL DEFAULT '{}'::text[]`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone varchar(50)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at timestamp`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS id_type varchar(16)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS id_number varchar(32)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS nationality varchar(64)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS photo_url text`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title varchar(120)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS secondary_email varchar(255)`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS linkedin_url text`);
  await db.execute(sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text`);

  // One-time backfill from the legacy single role (admin → admin,
  // editor/author → marketing). Guarded by a settings flag so a user whose
  // roles an admin later clears is never silently given a role again.
  const flag = await db.execute(sql`SELECT 1 FROM settings WHERE key = 'lms:roles_backfilled'`);
  if (flag.rows.length === 0) {
    await db.execute(sql`
      UPDATE users
         SET roles = CASE role::text WHEN 'admin' THEN ARRAY['admin'] ELSE ARRAY['marketing'] END
       WHERE cardinality(roles) = 0
    `);
    await db.execute(sql`
      INSERT INTO settings (key, value, updated_at) VALUES ('lms:roles_backfilled', 'true'::jsonb, now())
      ON CONFLICT (key) DO NOTHING
    `);
    ran.push("users.roles backfilled from legacy role");
  }
  ran.push("users.roles/phone/id/active/last_login_at");

  // ── course content ─────────────────────────────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS course_lessons (
      id serial PRIMARY KEY,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title varchar(500) NOT NULL,
      body text,
      video_url text,
      duration_minutes integer,
      sort_order integer NOT NULL DEFAULT 0
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS course_lessons_course_idx ON course_lessons (course_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS course_materials (
      id serial PRIMARY KEY,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title varchar(500) NOT NULL,
      url text NOT NULL,
      audience varchar(16) NOT NULL DEFAULT 'all',
      sort_order integer NOT NULL DEFAULT 0
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS course_materials_course_idx ON course_materials (course_id)`);
  ran.push("course_lessons, course_materials");

  // ── classes ────────────────────────────────────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS classes (
      id serial PRIMARY KEY,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
      run_code varchar(32) NOT NULL,
      title varchar(500),
      start_date varchar(10),
      end_date varchar(10),
      schedule varchar(255),
      mode varchar(16) NOT NULL DEFAULT 'online',
      meeting_url text,
      venue varchar(255),
      status varchar(16) NOT NULL DEFAULT 'scheduled',
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS classes_run_code_uq ON classes (run_code)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS classes_course_idx ON classes (course_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS class_members (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role varchar(16) NOT NULL,
      status varchar(16) NOT NULL DEFAULT 'enrolled',
      joined_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS class_members_uq ON class_members (class_id, user_id, role)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS class_members_user_idx ON class_members (user_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS class_sessions (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      session_date varchar(10) NOT NULL,
      start_time varchar(5),
      end_time varchar(5),
      title varchar(255)
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS class_sessions_class_idx ON class_sessions (class_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS attendance (
      id serial PRIMARY KEY,
      session_id integer NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status varchar(16) NOT NULL,
      marked_by_id integer REFERENCES users(id) ON DELETE SET NULL,
      marked_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS attendance_uq ON attendance (session_id, user_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS announcements (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      author_id integer REFERENCES users(id) ON DELETE SET NULL,
      title varchar(255) NOT NULL,
      body text NOT NULL,
      link_url text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS announcements_class_idx ON announcements (class_id)`);
  ran.push("classes, class_members, class_sessions, attendance, announcements");

  // ── exams ──────────────────────────────────────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS exams (
      id serial PRIMARY KEY,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      title varchar(500) NOT NULL,
      instructions text,
      duration_minutes integer,
      pass_mark integer NOT NULL DEFAULT 50,
      status varchar(16) NOT NULL DEFAULT 'draft',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS exams_course_idx ON exams (course_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS exam_questions (
      id serial PRIMARY KEY,
      exam_id integer NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      kind varchar(16) NOT NULL DEFAULT 'mcq',
      prompt text NOT NULL,
      options jsonb NOT NULL DEFAULT '[]'::jsonb,
      answer text,
      marks integer NOT NULL DEFAULT 1,
      sort_order integer NOT NULL DEFAULT 0
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS exam_questions_exam_idx ON exam_questions (exam_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS class_exams (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      exam_id integer NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      is_open boolean NOT NULL DEFAULT false,
      opened_at timestamp
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS class_exams_uq ON class_exams (class_id, exam_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS exam_submissions (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      exam_id integer NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers jsonb NOT NULL DEFAULT '{}'::jsonb,
      auto_score integer,
      score integer,
      total_marks integer,
      result varchar(8),
      feedback text,
      submitted_at timestamp NOT NULL DEFAULT now(),
      graded_by_id integer REFERENCES users(id) ON DELETE SET NULL,
      graded_at timestamp
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS exam_submissions_uq ON exam_submissions (class_id, exam_id, user_id)`);
  ran.push("exams, exam_questions, class_exams, exam_submissions");

  // ── portal: self check-in, feedback, certificates, favourites, billing ─
  await db.execute(sql`ALTER TABLE attendance ADD COLUMN IF NOT EXISTS method varchar(16) NOT NULL DEFAULT 'teacher'`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS class_feedback (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating integer NOT NULL,
      comments text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS certificates (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      module_id integer NOT NULL DEFAULT 0,
      title varchar(500) NOT NULL DEFAULT '',
      cert_no varchar(64) NOT NULL,
      issued_at timestamp NOT NULL DEFAULT now(),
      issued_by_id integer REFERENCES users(id) ON DELETE SET NULL
    )`);
  // Module certificates: an early build had one certificate per class.
  await db.execute(sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS module_id integer NOT NULL DEFAULT 0`);
  await db.execute(sql`ALTER TABLE certificates ADD COLUMN IF NOT EXISTS title varchar(500) NOT NULL DEFAULT ''`);
  await db.execute(sql`DROP INDEX IF EXISTS certificates_uq`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS certificates_member_uq ON certificates (class_id, user_id, module_id)`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS certificates_no_uq ON certificates (cert_no)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS course_favourites (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS course_favourites_uq ON course_favourites (user_id, course_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS invoices (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id integer REFERENCES classes(id) ON DELETE SET NULL,
      invoice_no varchar(64) NOT NULL,
      description varchar(500) NOT NULL,
      amount_cents integer NOT NULL,
      currency varchar(3) NOT NULL DEFAULT 'SGD',
      status varchar(16) NOT NULL DEFAULT 'unpaid',
      issued_on varchar(10) NOT NULL,
      paid_on varchar(10),
      document_url text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS invoices_no_uq ON invoices (invoice_no)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS invoices_user_idx ON invoices (user_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS teacher_payouts (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      class_id integer REFERENCES classes(id) ON DELETE SET NULL,
      description varchar(500) NOT NULL,
      amount_cents integer NOT NULL,
      currency varchar(3) NOT NULL DEFAULT 'SGD',
      status varchar(16) NOT NULL DEFAULT 'pending',
      paid_on varchar(10),
      reference varchar(255),
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS teacher_payouts_user_idx ON teacher_payouts (user_id)`);
  ran.push("attendance.method, class_feedback, certificates, course_favourites, invoices, teacher_payouts");

  // ── e-attendance: QR check-in signatures, reason of absence ───────────
  await db.execute(sql`ALTER TABLE attendance ADD COLUMN IF NOT EXISTS reason varchar(255)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS attendance_signatures (
      id serial PRIMARY KEY,
      session_id integer NOT NULL REFERENCES class_sessions(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      signer_role varchar(16) NOT NULL,
      image text NOT NULL,
      signed_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS attendance_signatures_uq ON attendance_signatures (session_id, user_id, signer_role)`);
  ran.push("attendance.reason, attendance_signatures");

  // ── courses: SEO meta from the course editor ───────────────────────────
  await db.execute(sql`ALTER TABLE courses ADD COLUMN IF NOT EXISTS meta_title varchar(255)`);
  await db.execute(sql`ALTER TABLE courses ADD COLUMN IF NOT EXISTS meta_description text`);
  await db.execute(sql`ALTER TABLE courses ADD COLUMN IF NOT EXISTS meta_keywords text`);
  ran.push("courses.meta_title, meta_description, meta_keywords");

  // ── class delivery: WhatsApp group, lessons by module, feedback questions ─
  await db.execute(sql`ALTER TABLE classes ADD COLUMN IF NOT EXISTS whatsapp_url text`);
  await db.execute(sql`ALTER TABLE course_lessons ADD COLUMN IF NOT EXISTS module_id integer REFERENCES course_modules(id) ON DELETE SET NULL`);
  await db.execute(sql`ALTER TABLE class_feedback ADD COLUMN IF NOT EXISTS ratings jsonb NOT NULL DEFAULT '{}'::jsonb`);
  ran.push("classes.whatsapp_url, course_lessons.module_id, class_feedback.ratings");

  // ── enrolment: PEI-Student Contract ────────────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS student_contracts (
      id serial PRIMARY KEY,
      contract_no varchar(64) NOT NULL,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status varchar(16) NOT NULL DEFAULT 'draft',
      data jsonb NOT NULL DEFAULT '{}'::jsonb,
      student_signature text,
      signed_name varchar(255),
      signed_at timestamp,
      form12_acknowledged_at timestamp,
      sent_at timestamp,
      created_by_id integer REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS student_contracts_no_uq ON student_contracts (contract_no)`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS student_contracts_member_uq ON student_contracts (class_id, user_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS student_contracts_user_idx ON student_contracts (user_id)`);
  ran.push("student_contracts");

  // ── Academic and Examination Board minutes ─────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS board_minutes (
      id serial PRIMARY KEY,
      ref_no varchar(32) NOT NULL,
      board varchar(16) NOT NULL DEFAULT 'joint',
      meeting_date varchar(10) NOT NULL,
      start_time varchar(5),
      end_time varchar(5),
      venue varchar(255),
      chair varchar(255),
      attendees text,
      absent text,
      items jsonb NOT NULL DEFAULT '[]'::jsonb,
      status varchar(16) NOT NULL DEFAULT 'draft',
      signature text,
      signed_name varchar(255),
      signed_title varchar(255),
      signed_at timestamp,
      signed_by_id integer REFERENCES users(id) ON DELETE SET NULL,
      created_by_id integer REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS board_minutes_ref_uq ON board_minutes (ref_no)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS board_minutes_date_idx ON board_minutes (meeting_date)`);
  ran.push("board_minutes");

  // ── attendance signatures: who signed, as signed ───────────────────────
  await db.execute(sql`ALTER TABLE attendance_signatures ADD COLUMN IF NOT EXISTS signer_name varchar(255)`);
  await db.execute(
    sql`ALTER TABLE class_sessions ADD COLUMN IF NOT EXISTS lesson_id integer REFERENCES course_lessons(id) ON DELETE SET NULL`,
  );
  await db.execute(sql`ALTER TABLE exams ADD COLUMN IF NOT EXISTS module_id integer REFERENCES course_modules(id) ON DELETE SET NULL`);
  await db.execute(
    sql`ALTER TABLE attendance_signatures ADD COLUMN IF NOT EXISTS captured_by_id integer REFERENCES users(id) ON DELETE SET NULL`,
  );

  // ── exam grading: the assessor's signature ─────────────────────────────
  await db.execute(sql`ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS assessor_signature text`);
  await db.execute(sql`ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS assessor_name varchar(255)`);
  await db.execute(sql`ALTER TABLE exam_submissions ADD COLUMN IF NOT EXISTS assessor_signed_at timestamp`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS assessor_signatures (
      user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      image text NOT NULL,
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  ran.push("exam_submissions.assessor_*, assessor_signatures");

  // ── sign-in codes ──────────────────────────────────────────────────────
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS login_codes (
      id serial PRIMARY KEY,
      email varchar(255) NOT NULL,
      code_hash varchar(128) NOT NULL,
      purpose varchar(16) NOT NULL DEFAULT 'login',
      payload jsonb,
      attempts integer NOT NULL DEFAULT 0,
      expires_at timestamp NOT NULL,
      used_at timestamp,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS login_codes_email_idx ON login_codes (email, purpose)`);
  ran.push("login_codes");

  // ── classes by module: courseware and feedback per module ──────────────
  // A material with no module belongs to the whole course; feedback module 0 is the whole course.
  await db.execute(sql`ALTER TABLE course_materials ADD COLUMN IF NOT EXISTS module_id integer REFERENCES course_modules(id) ON DELETE SET NULL`);
  await db.execute(sql`ALTER TABLE class_feedback ADD COLUMN IF NOT EXISTS module_id integer NOT NULL DEFAULT 0`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS class_feedback_module_uq ON class_feedback (class_id, user_id, module_id)`);
  await db.execute(sql`DROP INDEX IF EXISTS class_feedback_uq`);
  await db.execute(sql`ALTER TABLE classes ADD COLUMN IF NOT EXISTS module_id integer REFERENCES course_modules(id) ON DELETE SET NULL`);
  ran.push("course_materials.module_id, class_feedback.module_id, classes.module_id");

  // ── topic quizzes; exam sessions belong to their module ────────────────
  await db.execute(sql`ALTER TABLE course_lessons ADD COLUMN IF NOT EXISTS quiz jsonb NOT NULL DEFAULT '[]'::jsonb`);
  await db.execute(sql`ALTER TABLE class_sessions ADD COLUMN IF NOT EXISTS module_id integer REFERENCES course_modules(id) ON DELETE SET NULL`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id serial PRIMARY KEY,
      class_id integer NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      lesson_id integer NOT NULL REFERENCES course_lessons(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      answers jsonb NOT NULL DEFAULT '[]'::jsonb,
      score integer NOT NULL,
      total integer NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS quiz_attempts_class_idx ON quiz_attempts (class_id, lesson_id)`);
  ran.push("course_lessons.quiz, class_sessions.module_id, quiz_attempts");

  // ── exam type (MCQ, Written Exam, Practical Exam, Case Study, Assignment) and assessment link ──
  // When the type column is first added, a paper with written answers becomes a Written Exam.
  await db.execute(sql`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'exams' AND column_name = 'kind') THEN
        ALTER TABLE exams ADD COLUMN kind varchar(16) NOT NULL DEFAULT 'mcq';
        UPDATE exams SET kind = 'written' WHERE EXISTS (SELECT 1 FROM exam_questions q WHERE q.exam_id = exams.id AND q.kind = 'short');
      END IF;
    END $$`);
  await db.execute(sql`ALTER TABLE exams ADD COLUMN IF NOT EXISTS link_url text`);
  ran.push("exams.kind, exams.link_url");

  // ── a topic's sub topics, links, videos and quiz (ai-mms Lesson builder) ──
  await db.execute(sql`ALTER TABLE course_lessons ADD COLUMN IF NOT EXISTS content jsonb NOT NULL DEFAULT '[]'::jsonb`);
  ran.push("course_lessons.content");

  // ── invoices: QuickBooks Invoice Subflow (one invoice per Schedule B instalment) ─
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS contract_id integer REFERENCES student_contracts(id) ON DELETE SET NULL`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS instalment integer`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS due_on varchar(10)`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_invoice_id varchar(32)`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_status varchar(16)`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_sent_at timestamp`);
  await db.execute(sql`ALTER TABLE invoices ADD COLUMN IF NOT EXISTS qbo_error text`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS invoices_contract_instalment_uq ON invoices (contract_id, instalment) WHERE contract_id IS NOT NULL`);
  ran.push("invoices.contract_id, instalment, due_on, qbo_*");

  return ran;
}
