# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Company

- **Legal name**: Tertiary Infotech Academy Pte Ltd
- **Short name / brand**: **Tertiary Infotech Academy** (not "Tertiary Infotech")
- Use the short name in UI copy, page titles, OG/Twitter metadata, footer, and lead-notification emails. The legal name is for schema.org `Organization`, T&Cs, and invoices only.

## Commands

```bash
npm run dev            # Next.js dev server (Turbopack) on http://localhost:3068
npm run build          # Production build
npm run start          # Run the production build locally on http://localhost:3068
npm run lint           # Next lint (note: ESLint isn't configured at the root; Next's wrapper is what's used)

npm run db:push        # Apply src/db/schema.ts to local Postgres (dev only)
npm run db:migrate     # Run generated migrations (prod-safe)
npm run db:generate    # Generate migrations from schema changes
npm run db:studio      # Drizzle Studio (DB browser)

npm run seed:admin     # Seed initial admin user + default menus + settings (one-time)
```

There is no test suite — verification is `npm run build` + browser smoke-testing the dev server. The Next build also runs the TS type-check, so it's the canonical "is this broken" gate.

**Port**: this project runs on **3068**, not Next's default 3000 — ports 3000 and 3070 are used by other local apps. Both `dev` and `start` pass `-p 3068`; if you run a local `.env`, pin `AUTH_URL` and `NEXT_PUBLIC_SITE_URL` to `http://localhost:3068`. If you change the port, update all three in lockstep or Auth.js will silently issue cookies for the wrong host.

### Ad-hoc TS scripts

`scripts/*.ts` are run via `tsx`. `tsx` does **not** auto-load `.env`. Either invoke them through the npm scripts (which pass `--env-file=.env`) or source the env first:

```bash
set -a; source .env; set +a; npx tsx scripts/<name>.ts
```

The `DATABASE_URL` in `.env` points at local Postgres. The production DB hostname is a Coolify-internal Docker service name and **is not routable from outside** — direct DB access from a developer machine is impossible. Use the sync API instead (see below).

## Architecture

Self-hosted CMS on Next.js 16 App Router + Drizzle (Postgres) + Auth.js v5. The README has the feature list and folder layout; the points below capture invariants that aren't obvious from one file.

### CMS content is DB-driven with hardcoded fallbacks

Several UI surfaces render from the DB **with a code-level fallback** that takes over on DB failure. When the user asks you to change one of these, you usually have to update the DB **AND** the fallback **AND** any seeder script that recreates it. Otherwise the change is invisible in some environments.

- **Header / footer nav** — [src/components/layout/Navbar.tsx](src/components/layout/Navbar.tsx) reads `menus` + `menu_items` from Postgres; on failure or empty result it falls back to the `FALLBACK` const in the same file. The canonical "rebuild the menu from code" script is [scripts/reset-header-menu.ts](scripts/reset-header-menu.ts) — when you rename a menu item you usually need to touch three places: DB row, `FALLBACK`, and the reset script.
- **Site brand (name, logo)** — [src/lib/site-settings.ts](src/lib/site-settings.ts) reads `settings` rows; defaults are inline.
- **Course SEO / cover** — `courses.meta_title`, `meta_description`, `meta_keywords` (edited in the course editor) override the code-level `COURSE_KEYWORD_SEO` and the legacy `seo_*` fields in `generateMetadata`; empty means unchanged. `/api/course-cover/<slug>?style=matrix|mint|midnight` draws a 1200×630 cover with `next/og` (published courses public, drafts staff-only).
- **Pages + Posts** — fully DB-only via `pages` / `posts` (no code fallback). Slug is the natural key; status is `draft|published|archived`.

### Credentials & secrets pipeline

`AUTH_SECRET` is load-bearing — it both signs Auth.js sessions **and** derives (via SHA-256) the AES-256-GCM key for the admin credentials vault. Rotating `AUTH_SECRET` makes every encrypted credential undecryptable; if you must rotate it, re-save every credential in `/admin/settings/credentials` afterwards.

Credential lookup pattern, used for Gmail OAuth, Anthropic OAuth, Firecrawl, Tavily — see [src/lib/secrets.ts](src/lib/secrets.ts):

1. `getCredential(key)` first reads `settings` where `key = 'cred:<name>'` and decrypts.
2. Falls back to the matching `process.env.<NAME>` if no DB row.
3. Returns null if neither.

When adding a new secret, **prefer DB-stored** (extend `CredentialKey`, add an `/admin/settings/credentials` field). Only fall back to env if the value is needed before the DB is reachable (e.g. `DATABASE_URL` itself, `AUTH_SECRET`, `SYNC_API_TOKEN`). The `.env` file should stay minimal — boot-time vars only. Operational config (Gmail, lead-notification email, AI tokens) lives in `/admin/settings`.

**Outbound email** ([src/lib/email.ts](src/lib/email.ts)) has two transports: Gmail OAuth (`gmail_*`, tried first) and SMTP (`smtp_host`, `smtp_port`, `smtp_user`, `smtp_password`, `smtp_from`; env fallbacks `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`). SMTP is used when Gmail OAuth is not set and as the fallback when a Gmail send fails. Sign-in codes fail with a 502 when neither works; the reason is logged as `[login-codes] email not sent`.

### Local → Remote DB sync

The production DB isn't directly reachable. To push local CMS data (menus, settings, pages, posts, taxonomy) to production, use the dedicated sync layer:

- **HTTPS API**: `POST /api/admin/sync/{menus,settings,taxonomy,pages,posts}` under [src/app/api/admin/sync/](src/app/api/admin/sync/).
- **Auth**: shared by [src/lib/sync-auth.ts](src/lib/sync-auth.ts) — accepts **either** `Authorization: Bearer <SYNC_API_TOKEN>` (matching env on both sides) or `Authorization: Basic <base64(email:password)>` (validated against the `users` table via bcrypt). Fails closed.
- **CLI**: [scripts/push-to-remote.ts](scripts/push-to-remote.ts) — reads local DB, resolves FKs by natural key (authors by email, categories/tags by slug), POSTs in dependency order (`taxonomy → settings → menus → pages → posts`). The CLI auto-picks bearer if `SYNC_API_TOKEN` is set locally, otherwise Basic with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- **Email and calendar settings from the LMS**: [scripts/port-lms-settings.ts](scripts/port-lms-settings.ts) reads ai-lms-tms's `training_provider` row (`LMS_DATABASE_URL`) and posts Gmail OAuth, SMTP and the calendar to `POST /api/admin/sync/credentials`, which accepts only those keys and encrypts them with the server's own `AUTH_SECRET`. Dry run by default; `--apply` sends.
- **Slash command**: `/push-to-remote [resource...|all]` — wraps the CLI with a preview + confirmation flow. See [.claude/commands/push-to-remote.md](.claude/commands/push-to-remote.md).

To extend the sync surface to a new table, follow the pattern in [.claude/skills/remote-db-sync/SKILL.md](.claude/skills/remote-db-sync/SKILL.md): natural-key upsert, Zod-bounded payload, register the resource in `scripts/push-to-remote.ts` in the correct FK-dependency order.

### AI features run through the Claude Agent SDK with OAuth subscription auth

The admin AI Assist buttons ([src/app/api/ai/assist](src/app/api/ai/assist)) use `@anthropic-ai/claude-agent-sdk` rather than the metered Anthropic API. The `anthropic_auth_token` (an `sk-ant-oat-...` OAuth subscription token from `claude setup-token`) is read via `getCredential()` and injected into the SDK subprocess env by [src/lib/anthropic-auth.ts](src/lib/anthropic-auth.ts) — it's never exposed to the browser. No per-call API billing.

**HARD POLICY — DO NOT VIOLATE:**
- **Never** call the Anthropic Messages API (`https://api.anthropic.com/v1/messages`) directly from this codebase.
- **Never** add an Anthropic API key (`sk-ant-api*`) anywhere — not in env, not in DB credentials, not in code.
- The **only** LLM path in this app is the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`) authenticated with the OAuth **subscription** token (`sk-ant-oat*`) stored under `anthropic_auth_token` in the encrypted credentials store.
- The public Nemo chatbot was removed on 2026-12-08 (`/api/chat`, its harness, knowledge file and settings page): do not bring it back without being asked.

### Public route layout & SEO

- Single landing page composes section components from [src/components/sections/](src/components/sections/) — `SERVICES` in [src/lib/site-content.ts](src/lib/site-content.ts) is the source of truth for the services grid; items can carry an optional `href` to make the card route to a dedicated page (see the SSG ATO example).
- `[slug]` (dynamic CMS page) and `blog/[slug]` consult `redirects` first before 404'ing so moved URLs keep working.
- Each public route exports `metadata` (or `generateMetadata`) plus inline JSON-LD via `dangerouslySetInnerHTML`. `sitemap.ts` enumerates hardcoded routes + DB-published pages and posts.
- The SEO conventions for this codebase (canonical URL, OG, money keywords, schema choices per page type, British/Singapore spelling) are in [.claude/skills/seo-audit/SKILL.md](.claude/skills/seo-audit/SKILL.md) — load that skill whenever creating or auditing a public route.

### Lead capture

Every public form (contact form, SSG ATO consultation form, etc.) POSTs to `/api/contact` with `{ name, email, phone?, company?, message, source }`. The `source` field identifies which page/magnet produced the lead — set it per form (e.g. `"home"`, `"ssg-ato-page"`). Submissions land in `leads` and also send a Gmail notification via the OAuth2 credentials stored in the vault. The lead-magnet conventions for this codebase (ICPs, form-field rules, page anatomy) are in [.claude/skills/lead-magnets/SKILL.md](.claude/skills/lead-magnets/SKILL.md).

### LMS portal, roles and sign-in

The site doubles as the PEI's LMS. Public sign-in pages: `/studentlogin` (students and teachers only, the navbar "Log in"; a staff-only account is refused, and the page has no staff link. The old `/learnerlogin` serves the same page without a redirect, because browsers cached the earlier permanent `/studentlogin → /learnerlogin` and the mobile apps link there) and `/adminlogin` (staff; `/admin/login` 301s there). Both default to a 6-digit email code ([src/lib/login-codes.ts](src/lib/login-codes.ts), HMAC-hashed, 10 min, 5 tries, single use), with password as the alternative and Google on `/adminlogin` only (the button is always shown; it works once a Google OAuth client is saved in Settings → Credentials (redirect URI `https://www.tertiaryinfotech.edu.sg/api/auth/callback/google`).

- **My Profile**: [MyProfile.tsx](src/components/portal/MyProfile.tsx) is one page at two addresses, `/admin/profile` (any staff role) and `/lms/profile`; its actions are in [src/lib/profile-actions.ts](src/lib/profile-actions.ts) and only ever edit the signed-in user's own row (`photo_url`, `job_title`, `secondary_email`, `linkedin_url`, `bio`). It also carries the "View as" role switch and the theme switch.
- **Roles** live in `users.roles text[]` (`student`, `teacher`, `developer`, `marketing`, `admin`, `principal`); one person can hold several and switches with "View as". Who does what (owner's rule, 8 Dec 2026): **Admin** runs daily operation and maintenance (class management, website pages/categories/tags/menus/media, users, Settings, exams); **Principal** owns the LMS's configuration and analytics (dashboard, Academic Governance, Company Settings) and no longer has Exams or the Class Management menu; **Marketing** has only Newsletter, Blog (Posts), Affiliates and Leads; **Developer** builds courses and exams. Admin is listed before Principal. On `/admin/users` the Principal manages every account (staff included); an Admin sees and manages students and teachers only and cannot grant a staff role (`scopeOf`, `targetUser`). [src/lib/roles.ts](src/lib/roles.ts) is the single source: landing page per role, which `/admin` routes each staff role may open (`canAccessAdminRoute`), `safeNext`. The legacy `users.role` enum is kept in step via `legacyRoleFor` only for old code paths.
- **One session** for everyone: the HMAC cookie `ti_admin_session` (or the Auth.js JWT after Google) → [src/lib/session.ts](src/lib/session.ts) `getCurrentUser()`, which re-reads the user row on every request. The access rule for both sign-in pages is `decideAccess` in [src/lib/portal-auth.ts](src/lib/portal-auth.ts). Every server action re-checks the role (`requireStaff`, `requirePortalUser`, `teacherContext`).
- **Model**: course → lessons, materials (`audience` all|teacher), exams (MCQ auto-marked, short answers graded C/NYC) → classes (Course Run ID `C######`) → members, sessions, attendance, announcements, class exams, submissions. Self-registration on `/studentlogin` needs a Course Run ID; students are enrolled at once, teachers stay `pending` until an admin approves them on `/admin/classes/<id>`.
- **Production tables**: there is no migrate step on deploy, so [src/instrumentation.ts](src/instrumentation.ts) runs the idempotent `ensureLmsTables()` at every server boot (logs `[boot] LMS tables ready`; it must stay in `src/`, a root `instrumentation.ts` is ignored). `POST /api/admin/sync/migrate` (Bearer `SYNC_API_TOKEN`, or Basic with a production admin's email and password; the Basic check reads `users` with `to_jsonb` so it works before `roles` exists) runs the same thing by hand. `ensureLmsTables()` ([src/lib/ensure-lms-tables.ts](src/lib/ensure-lms-tables.ts)), which also backfills `roles` once from the legacy `role` (admin → Admin, editor/author → Marketing). Keep it in step with `src/db/schema.ts`: verify by pushing the old schema to a scratch DB, running `ensure-lms.ts`, and diffing columns/indexes/constraints against a fresh `drizzle-kit push`.
- **Local dev**: this shell exports `NODE_ENV=production`; `next dev` then loops on Fast Refresh full reloads (and rewrites `tsconfig.json`). Start dev with `unset NODE_ENV` first. Without Gmail credentials, sign-in codes are printed to the dev-server console (`DEV code for …`). The same `NODE_ENV=production` makes `npm install` prune devDependencies (TypeScript, Tailwind): install with `NODE_ENV=development npm install --legacy-peer-deps --include=dev` (`--legacy-peer-deps` as in the Dockerfile).
- **E-attendance, certificates, billing**: each class has one permanent HMAC-signed check-in link `/lms/checkin/<classId>/<sig>` ([src/lib/attendance.ts](src/lib/attendance.ts); open from 30 min before a session's start, late after 15 min, SGT). Students sign on a canvas (`attendance_signatures`); a teacher on the same QR signs as trainer. Printable PEI sheet at `/lms/classes/<id>/attendance-sheet` (+ `/export` CSV). Identity documents (`users.id_type`, `id_number`, `nationality`, edited on `/admin/users`) appear only to Admin and Principal (`canSeeIdentity`): never on student-facing or public output. Certificates ([src/lib/certificates.ts](src/lib/certificates.ts)): one per course module plus a final one (`module_id = 0`), auto-issued when a class is marked completed; signatory from Company Settings `principal_*`. Invoices and teacher payouts are admin-only on `/admin/classes/<id>`. The QR uses the request origin, never `NEXT_PUBLIC_SITE_URL` (inlined at build time).
- **Course content from the proposals**: [src/lib/course-proposals.ts](src/lib/course-proposals.ts) holds the modules and session counts of every registered course (written from the course proposals, which are now kept outside the repo). `ensureCourseContent()` ([src/lib/course-content.ts](src/lib/course-content.ts)) runs at boot after the table checks and only adds: a missing course (as a draft), modules for a course with none, and lessons (`course_lessons.module_id`) for a course with none, once per course (`settings` key `lms:course_content_seeded`). It never rewrites stored modules; where they differ from the proposal, `/admin/courses/<slug>/lms` shows both and offers "Replace modules and lessons with the proposal" (refused once the course has a class). Lessons are topics (three per module, `src/lib/course-topics.ts`, by proposal position or, where the stored module titles differ from the proposal, by stored title); there is no "Module assessment" lesson: the assessment is the module's exam. "Generate timetable" on `/admin/classes/<id>` gives each topic as many sessions as its hours fill, then the module's exam sessions (`class_sessions.module_id` set, `lesson_id` null, from the "+ N assessment" in the module's sessions text, else one). A topic's content is built on the Developer's module page with the ai-mms-style Lesson builder ([LessonBuilder.tsx](src/components/admin/LessonBuilder.tsx)): sub topics with URL links, YouTube videos and the topic's quiz item, stored in `course_lessons.content` ([src/lib/lesson-content.ts](src/lib/lesson-content.ts); a topic saved before it is read from `video_url` and `quiz`); a topic with class sessions or quiz attempts cannot be deleted there. A topic can end with a quiz (`course_lessons.quiz`, multiple choice, edited from the builder's "Edit Quiz"); students take it at `/lms/classes/<id>/quiz/<lessonId>` as often as they like (`quiz_attempts`), and the teacher's overview ends with Quiz Results (best score per topic, ranked; `classQuizBoard` in `src/lib/quiz.ts`) and `/lms/classes/<id>/leaderboard`. Quizzes never affect certificates. Each exam has a type (`exams.kind`: MCQ, Written Exam, Practical Exam, Case Study, Assignment; [src/lib/exam-kinds.ts](src/lib/exam-kinds.ts)) and an optional exam link (`exams.link_url`, the question paper), both set by the Developer in `/admin/exams`; the trainer publishes or unpublishes a ready exam for the class (`class_exams.is_open`) from the class page's Exam section or its exams page (`?tab=exams`), and a student sees only published exams and those already submitted. The Exam Briefing shown above it is the `exam_briefing` setting (Academic Governance → Exam Briefing, Admin and Principal), with an online-class default in code. The class page has no tab bar (owner's rule, 9 Dec 2026, "follow ai-mms"): it is one page of collapsible `Fold`s ([Fold.tsx](src/components/portal/Fold.tsx)), all closed on load, with a section menu under Class details whose `#id` links scroll to a section and open it ([HashOpen.tsx](src/components/portal/HashOpen.tsx)); Course Feedback (QR, link, "View All Reviews") sits beside the Certificate. Attendance (every student of the chosen session), announcements, exams, feedback reviews, certificates and the roster are pages of their own at `?tab=…` with "← Back to class"; `?tab=lessons` and `?tab=materials` show the class page. A topic's quiz has a full-screen QR at `/lms/classes/<id>/qr?show=quiz&lesson=<id>`. Hierarchy is Certificate course → modules → topics, and a module page is a course of its own: no module switcher there (the breadcrumb leads back to the whole course), and Module progress and Upcoming sessions show only on the whole-course view (no `?module`); a module page lists its topics directly as collapsed rows, the whole-course view nests them under collapsed modules.
- **Enrolment and the PEI-Student Contract**: `/admin/enrolments` (Admin, Principal) enrols a student (account, class place, draft contract) via [src/lib/enrolment.ts](src/lib/enrolment.ts). The contract ([src/lib/contracts.ts](src/lib/contracts.ts), table `student_contracts`, statuses draft → sent → signed, or void) is the Standard PEI-Student Contract v4.1 (SWDA, in force 1 July 2026; its wording, not the older approved sample's) plus Form 12, rendered by [ContractDocument.tsx](src/components/portal/ContractDocument.tsx): the clause wording is the regulator's and is never edited, only the Schedule fields. "Release" emails the student the link (`student_contract` template; a failed email is reported, never thrown); the student acknowledges Form 12 and signs at `/lms/contracts/<id>`, which freezes it and dates it that day. Print or save as PDF from the same page. Only the student it belongs to and the Admin or Principal can open a contract (it carries the ID number). The exception is the private signing link (owner, 11 Dec 2026): `/contract-sign/<id>/<exp>.<sig>` ([src/lib/contract-sign.ts](src/lib/contract-sign.ts)), shown with its QR code on `/admin/enrolments/<id>`, lets its holder read and sign with no sign-in. It lasts 14 days, shows only a confirmation once signed, and stops when the contract is voided or released afresh. Both pages sign through `signContract()`.
- **Scheduled class emails** (owner, 13 Dec 2026, "as ai-lms-tms"): [src/lib/class-emails.ts](src/lib/class-emails.ts), started from `instrumentation.ts` (the only scheduled job; a check every 5 min). Jobs `confirmation` (7 days before start), `welcome` (3 days) from 10:00 SGT, `certificate` from 18:30; each off until switched on at `/admin/company/class-emails` (setting `class_email_jobs`). Confirmation and welcome: one message per class, To/CC from the template (`email_templates.to_list`/`cc_list`, defaults support@ and CC danny@ + angch@), students in Bcc; certificate: To each student, PDF from `/certificate-view` via headless Chromium ([src/lib/certificate-pdf.ts](src/lib/certificate-pdf.ts)), only once the module's sessions are over and the student is Competent. Recipients are enrolled students whose contract for the class is sent or signed (owner, 16 Dec 2026), and for the certificate email signed only; teachers and To/CC are never in Bcc; the app-review course is skipped. Every send is claimed first in `class_email_log` (partial unique index on job, class, user, module), so two servers during a deploy cannot double-send.
- **Agentic Workflows** (`/admin/agentic-workflows`, Admin and Principal; as ai-lms-tms): documentation of the automated processes (applications, enrolment and contract, self-registration, calendar sync, class emails, certificates, e-attendance, leads, blog, newsletter), defined in one typed file, [src/lib/agentic-workflows.ts](src/lib/agentic-workflows.ts), each naming its source files. When one of those processes changes, change its entry in the same commit. Only the class email workflows show Active / Inactive / Stopped ([src/lib/agentic-workflow-status.ts](src/lib/agentic-workflow-status.ts): the `class_email_jobs` switches and the latest `class_email_log` row); the rest show their trigger. Email recipients are described by where they are kept, never written out.
- **Enrolment step visuals**: [ProcessSteps.tsx](src/components/portal/ProcessSteps.tsx) draws the numbered steps on `/apply` (guide for applicants), `/lms` (the student's own progress, from `studentEnrolmentSteps` in [src/lib/enrolment-steps.ts](src/lib/enrolment-steps.ts)) and `/admin/enrolments` (the process with live counts).
- **PEI record rules in code**: a user with class, contract, attendance, exam, fee or certificate records cannot be deleted on `/admin/users` (records are kept five years; switch the account off instead). Certificates carry the registered PEI name (`company_name`), never the brand name, and the final certificate reads "is hereby awarded the". The PEI registration skill is imported at `.claude/skills/pei-application/` for local use and is gitignored (it holds client correspondence).
- **Class links**: [src/lib/class-links.ts](src/lib/class-links.ts): `classes.whatsapp_url` accepts only `https://chat.whatsapp.com/<code>`; each session has an "Add to Google Calendar" link, and `/lms/calendar` offers a signed per-user iCalendar feed (`/api/lms/calendar/<userId>/<sig>.ics`) for Google Calendar's "add by URL". Google Calendar sync ([src/lib/google-calendar.ts](src/lib/google-calendar.ts)) is on once `google_calendar_id` is saved in Settings → Credentials: every class session becomes an event on that calendar (the Gmail OAuth account, whose token needs the Calendar scope), with the live class link and the enrolled members as guests (never emailed). Event ids are derived (`tiapei<classId>s<sessionId>`), so there is no column for them; a sync runs after class, session and member changes via `after()`, and from "Sync to Google Calendar" on `/admin/classes/<id>`. `/lms/classes/<id>/qr?show=checkin|feedback|whatsapp` is the teacher's full-screen QR. **Three calendars** (owner, 14 Dec 2026): the Student Calendar and Teacher Calendar (`/lms/calendar`, by active role) show only the user's own confirmed classes (`CONFIRMED_CLASS_STATUSES` in `src/lib/lms.ts`: confirmed, ongoing, completed; a scheduled class is "pending"), and so do the iCalendar feed and the mobile `calendar` route; the Teacher Calendar also lists each class's assigned teachers and students (name, status, email, phone, as the class roster; `loadCalendar(..., { people: "teacher" })` never loads contracts, so no Enrolment ID or contract status reaches a teacher); the Admin Calendar (`/admin/calendar`, Admin and Principal; `/lms/calendar` redirects there for them) shows every status with a Confirmed / Pending / Cancelled filter, each class's assigned teachers and its students with their Enrolment ID (the contract number, linked to `/admin/enrolments/<id>`). All three follow ai-lms-tms's calendar format (Prev / Today / Next, Day / Week / Month, Monday-first grid, status-coloured chips; clicking a session chip opens that session's pop-up, clicking a day opens the day's, and each pop-up ends with a "Go to class" button) in one client component, [ClassCalendar.tsx](src/components/portal/ClassCalendar.tsx), fed by `loadCalendar()` in [src/lib/calendar.ts](src/lib/calendar.ts) (people only for the Admin Calendar); each shows a class's Course Run ID, course title and code, mode of teaching, venue and Google Meet link. Course feedback is three 1–5 questions ([src/lib/feedback.ts](src/lib/feedback.ts)) stored in `class_feedback.ratings`; `rating` is their rounded average.
- **Back-office shell**: `/admin` and `/lms` share one top bar, [PortalHeader.tsx](src/components/portal/PortalHeader.tsx) with [HeaderTools.tsx](src/components/portal/HeaderTools.tsx) (theme toggle, "View As" pill, avatar menu, SGT clock), and one footer, [BackOfficeFooter.tsx](src/components/portal/BackOfficeFooter.tsx) ("Powered by", version from `package.json`). The sidebar ([SidebarShell.tsx](src/app/admin/_components/SidebarShell.tsx)) is shared by `/admin` and `/lms`: groups open and close on their heading and the whole bar collapses to an icon rail. The `/lms` menus per role (student, teacher, oversight) are in [src/lib/portal-nav.ts](src/lib/portal-nav.ts). The student and teacher sidebars also carry ai-lms-tms's full TOOLS catalogue ([src/lib/portal-tools.ts](src/lib/portal-tools.ts), copied from ai-lms-tms `components/toolsData.ts` and its tools card pages; keep the two in step), drawn by [ToolsMenu.tsx](src/components/portal/ToolsMenu.tsx) through SidebarShell's `tools` prop, with card pages at `/lms/tools/<key>` and an index at `/lms/tools` (the phone menu's "Tools"). Top bars as ai-lms-tms: student = My Classes + store pills; teacher = My Classes, Timer, Whiteboard, Poll + store pills. Admin and Principal get the store pills too, on `/admin` and `/lms` (owner, 16 Dec 2026); Developer and Marketing do not. The `/admin` menu is grouped by function and built from `ALL_NAV` in `src/app/admin/layout.tsx`, filtered by the active role: add a page there with its `group` and roles, and to the prefixes in `src/lib/roles.ts`. Company Settings and Settings have no tab bars: their pages are sidebar items in the "Company Settings" (Admin, Principal) and "Site Settings" (Admin) groups.
- **Role checks, three layers, all required**: the layout check (`canAccessAdminRoute`) does not run on client-side navigation and never covers server actions. So every `/admin` page calls `requireStaff([...])` first, every server action calls it again as its first line, and every `/api` route uses `hasStaffRole([...])` (not `isAdminRequest`, which only means "some staff"). Data a role may not see is removed on the server, never just hidden in a client component (the dashboard strips invoices for non-Admins).
- **Analytics dashboard** (`/admin`, Principal and Admin): `getAnalyticsFacts()` in [src/lib/analytics.ts](src/lib/analytics.ts) returns dated facts; [AnalyticsDashboard.tsx](src/components/admin/analytics/AnalyticsDashboard.tsx) filters and draws them in the browser with the hand-drawn SVG charts in `Charts.tsx` (no chart library; colours are the `--chart-1..6` tokens). Fees are Admin-only.
- **Academic Board and Examination Board**: members live in the `aeb_members` setting ([src/lib/boards.ts](src/lib/boards.ts), defaults in code); each member carries `boards` (`academic`, `examination`; members saved before the split sit on both). Edited on `/admin/company/boards`, shown per board on `/admin/company/academic-board` and `/admin/company/examination-board` (Principal, Admin) and on the public `/academic-and-examination-board`. Board minutes ([src/lib/board-minutes.ts](src/lib/board-minutes.ts), table `board_minutes`, `/admin/company/minutes`): a draft is generated from LMS records of the period, edited, then signed on a canvas by a user holding the `principal` role, which freezes it. "Download PDF" is the browser's print-to-PDF.
- **Long courses: modules, progress and certificates**: a session belongs to a module through `class_sessions.lesson_id` (set by "Generate timetable"; older sessions fall back to lesson order) and an exam to a module through `exams.module_id` (null = whole course). `classProgress()` in [src/lib/progress.ts](src/lib/progress.ts) feeds [ModuleTimeline.tsx](src/components/portal/ModuleTimeline.tsx) (student home, and the class overview's whole-course view only) and the module tags on `/lms/calendar`. `issueEarnedCertificates()` in `certificates.ts` issues a module certificate once the module's sessions are over and the student is Competent in every exam of that module, and the final certificate once every module is earned and the whole-course exams are Competent. `/lms/training-hours` counts a teacher's session as clocked once they sign it as trainer.
- **A module is a class** (owner's rule, 8 Dec 2026): an Advanced Certificate has 3–4 modules and each module runs as its own class (`classes.module_id`: own Course Run ID, roster, teachers, timetable, contract and invoices). "New class" on `/admin/classes` creates one class per module; `classProgress()` and `classAwards()` then cover that module only, and the course's final certificate is issued in whichever class completes the set (`finalDue` in `certificates.ts`: every module certificate held, from any class of the course). A class with no `module_id` is an older whole-course class, which `/lms` still splits into one card per module. There is no Diploma level yet (planned for 2027: a diploma will group several Advanced Certificates). `/lms` opens on "My Courses": one card per certificate course the user studies or teaches (oversight roles: every course with a class). A course card opens `/lms?course=<slug>`, which shows one card per module from `classProgress()` (its own sessions, dates, current/upcoming/past phase and a progress bar of sessions held, plus the student's attendance; the course card carries the course's bar), and a module card opens `/lms/classes/<id>?module=N` (N = the module's position). With `module` set, the lessons, courseware, exams, feedback and certificate sections show that module only; without it they show the whole course. Courseware belongs to a module through `course_materials.module_id` (null = whole course, shown in every module; set on `/admin/courses/<slug>/lms`), feedback through `class_feedback.module_id` (0 = whole course; one response per student per module). Attendance, announcements and the timetable stay class-wide. Forms that redirect carry a hidden `module` field (`moduleQuery`).
- **Mobile API** (`/api/mobile/v1`, for the TIA LMS iOS and Android apps): sign-in is the same 6-digit email code (`auth/send-code`, `auth/verify`), which returns a bearer token ([src/lib/mobile-auth.ts](src/lib/mobile-auth.ts): HMAC with `AUTH_SECRET`, 180 days, user row re-read on every call; the web cookie is not accepted as a token). `X-TIA-Role: student|teacher` picks the view. Routes: `me`, `classes`, `classes/<id>` (progress, timetable, announcements, courseware; teacher-only materials are removed for students), `calendar?from&to`, `certificates`. `certificates/<id>/link` returns a 30-minute signed link to `/certificate-view/<id>/<exp>.<sig>`, which shows that one certificate without a web sign-in (the dot in the last segment keeps it out of the middleware's `.html` redirect). The apps live outside this repo: `~/projects/tertiary/mobile/iOS/tiapeiapp` (SwiftUI) and `~/projects/tertiary/mobile/Android/tiapeiapp` (Kotlin, Compose), bundle and application id `com.tertiaryinfotech.tiapeiapp`. Every route starts with `mobileUser(req)` and reuses the web's access helpers (`listMyClasses`, `getClassForUser`). Store reviewers cannot receive the email code, so one demo student account signs in with a fixed code ([src/lib/review-login.ts](src/lib/review-login.ts), setting `app_review_login` = `{ email, codeHash }`, mobile API only; roles `student`, or `student` + `teacher` when every class it teaches is in the demo course `demo-course-app-review` (class C900001), so reviewers see both views); delete the setting to switch it off.
- **E-attendance marks**: a student with no mark is unmarked (counted absent on the sheet), never present by default. A QR check-in overwrites only an absent or excused mark. Signatures must contain ink (`hasInk` in `attendance.ts`) and store who signed and who captured (`attendance_signatures.signer_name`, `captured_by_id`). The teacher's attendance page refreshes every 20 s until the form is edited ([AttendanceLive.tsx](src/components/portal/AttendanceLive.tsx)).
- **Server actions cannot close over a function**: a helper used inside an inline `"use server"` action must live at module scope (take ids as arguments), or the page logs "Functions cannot be passed directly to Client Components" and the action breaks.
- **Light LMS pages**: the theme maps `--color-white` to ink, so `bg-white`/`text-white` render dark; use `bg-[#fff]`/`text-[#fff]` for paper surfaces (certificates, sheets, signature pads, QR).

### Design system

Light mint public pages with a dark animated matrix-green hero. The back office (`/admin` and `/lms`, wrapper `data-ui="backend"`) uses the group's back-office look (as ai-lms-tms and ai-mms: pale blue page, white surfaces, navy ink, blue actions, Inter), light by default; each person picks Light, Dark or System with `ThemeSwitcher` (cookie `ti_theme`, [src/lib/ui-theme.ts](src/lib/ui-theme.ts)). Colours come only from the tokens in `globals.css` (`--color-*`, `--ui-*`), each with a light and a dark value: never hard-code a colour in a back-office page. As in ai-lms-tms, the back office uses one font (Inter; `font-mono` is mapped to it, with aligned digits) and one page heading (`.page-title`); hints and labels use `text-(--color-muted)`, never `text-white/NN` (in the light theme that is faint ink). `scripts/check-backoffice-tokens.mjs` runs in `npm run build` and fails on faint white text or gradient fills in back-office files. Tailwind 4 with `@theme` design tokens in [src/app/globals.css](src/app/globals.css) — colors are CSS vars consumed as `(--color-cyan)`, `(--color-purple)`, etc. Utility classes: `glass`, `card-hover`, `btn-primary`, `kicker`, `gradient-text`, `gradient-text-warm`, `glow-blob`. Fonts: Exo 2 (display), Inter (sans), JetBrains Mono (mono) — already loaded in [src/app/layout.tsx](src/app/layout.tsx) via `next/font`; do not re-import Google Fonts elsewhere. All UI work in this repo should follow [.claude/skills/tia-frontend-design-site/SKILL.md](.claude/skills/tia-frontend-design-site/SKILL.md) together with the user-level `tia-frontend-design` skill.

## Deployment

Production runs on Coolify with the multi-stage [Dockerfile](Dockerfile) (Node 22 Alpine, Next `standalone` output). Pushing to `main` on GitHub triggers an auto-redeploy. Environment variables are managed in Coolify's UI, **not** committed.

Coolify env vars vs `.env`:
- Local `.env` and Coolify env should agree on `AUTH_SECRET` (required for cross-environment credential decryption) and `SYNC_API_TOKEN` (if using bearer auth for the sync API).
- `DATABASE_URL` differs per environment (Coolify provides its own; local points to localhost).
- `REMOTE_SYNC_URL` is local-only (used by the CLI to target prod).
- Everything else (Gmail OAuth, Anthropic token, lead-notification email) should live in `/admin/settings`, not env.

## Behavioral Guidelines

Behavioral guidelines to reduce common LLM coding mistakes (adapted from [andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills/blob/main/CLAUDE.md)).

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

### 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

### 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
