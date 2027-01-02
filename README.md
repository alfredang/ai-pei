<div align="center">

# AI-Powered CMS

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://postgresql.org/)
[![Drizzle](https://img.shields.io/badge/Drizzle-ORM-C5F74F?logo=drizzle)](https://orm.drizzle.team/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Auth.js](https://img.shields.io/badge/Auth.js-v5-EB5424)](https://authjs.dev/)
[![Anthropic](https://img.shields.io/badge/Claude_Agent_SDK-D4A574?logo=anthropic&logoColor=white)](https://www.anthropic.com/)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![License](https://img.shields.io/badge/License-Proprietary-red)](#license)
[![Live Demo](https://img.shields.io/badge/Live_Demo-tertiaryinfotech.edu.sg-22D3EE?logo=vercel&logoColor=white)](https://www.tertiaryinfotech.edu.sg/)

**Customizable frontend and backend, AI-driven content generation, a self-running weekly auto-blog scheduler, and SEO + lead-generation built into every page — powered by Claude Code. No vendor lock-in.**

🌐 **Live demo:** [https://www.tertiaryinfotech.edu.sg/](https://www.tertiaryinfotech.edu.sg/)

</div>

## Screenshot

![Homepage with the animated fibre-optic globe hero](screenshot.png)

## About

AI-Powered CMS is a production-grade marketing platform built on Next.js 16, engineered for **organic traffic and lead capture**. Every public route ships with full SEO metadata (canonical, OG, Twitter) and JSON-LD structured data (`Organization`, `Article`, `LocalBusiness`, `Service`, `FAQPage`, `HowTo`, `BreadcrumbList`). Every page is a lead funnel: dedicated service landing pages with visual timelines, sticky lead forms, and a Gmail-OAuth lead-notification pipeline that delivers submissions to your sales inbox within seconds.

Frontend and backend are fully **customizable** from the admin — hero copy, KPI cards, section headings, service-page content, FAQs, menu, social links, brand identity — all editable without redeploys. AI-driven content generation is built in: admin **AI Assist** drafts, rewrites, summarizes and proposes SEO metadata. All AI is powered by your **Claude subscription OAuth token** through the official Claude Agent SDK — **no metered API billing, no vendor lock-in**.

The portal is built entirely in React and TypeScript on Next.js, with PostgreSQL as its only database.

## Key Features

### SEO built into every route
- Per-route `generateMetadata` — title, description, canonical URL, OG (with image + locale + type), Twitter card
- Sitewide **EducationalOrganization** JSON-LD with social `sameAs[]`, taxID, postal address
- **Course** (with `EducationalOccupationalCredential`, `courseMode: Online`) + **BreadcrumbList** JSON-LD on every `/courses/<slug>` page; **CollectionPage** on the `/courses` catalogue
- **Keyword landing pages** — one page per target keyword: *Higher Education in Singapore* → `/study-in-singapore`, *Advanced Certificate in Artificial Intelligence in Singapore* → `/advanced-certificate-in-artificial-intelligence` (hub of the five AI programmes, **CollectionPage** + **ItemList** schema), *…Cyber Security in Singapore* → the cyber course page, *…Blockchain in Singapore* → `/advanced-certificate-in-blockchain`, *…Quantum Computing in Singapore* → the quantum course page. [`src/lib/course-categories.ts`](src/lib/course-categories.ts) holds the discipline → page map used for keyword-anchored internal links (homepage hero, programmes section, `/courses` hub)
- **Keyword-targeted course copy** — [`src/lib/keyword-seo.ts`](src/lib/keyword-seo.ts) maps target keywords to pages (*AI certifications* / *advanced AI certifications* → `/courses`, *advanced AI audit certification* → AI Audit and Assurance, *Advanced Certificate in Cyber Security in Singapore* / *advanced cyber security certification* → Cyber Security, *Advanced Certificate in Quantum Computing in Singapore* → Applied Quantum Computing and Qiskit Programming). It supplies the title, meta description, an H1 tagline, a bold-keyword intro section and an FAQ (with **FAQPage** schema); `**keyword**` markers render bold via [`KeywordContent.tsx`](src/components/sections/KeywordContent.tsx)
- **Article** + **BreadcrumbList** schema on every blog post (author, datePublished, dateModified, image, mainEntityOfPage)
- **LocalBusiness** schema on `/contact` with opening hours
- **Service** + **HowTo** + **FAQPage** + **BreadcrumbList** schema on every service landing page
- Dynamic `sitemap.xml` + `robots.txt`, regenerated on every content edit via `revalidatePath`
- British / Singapore English spelling baked into the SEO skill
- **ICA-compliant study messaging** — every programme is stated as **live online** (study from anywhere). Pass/visa copy follows the Immigration & Checkpoints Authority's published rules: part-time courses do not lead to a Student's Pass, and a Short-Term Visit Pass does not cover a multi-module course — with links to the official ICA pages

### Lead generation in every page
- **Dedicated service landing pages** with visual 5-step timeline, sticky lead form, FAQ accordion, benefits grid
- **Persistent CTAs** — sticky Get-a-Quote button (desktop), tap-to-call + WhatsApp icons (mobile), floating WhatsApp click-to-chat widget (cute female course-assistant avatar) on every public page
- **Source-tagged forms** — every form POSTs to `/api/contact` with a `source` label so leads are attributable per page
- **Gmail OAuth2 notification pipeline** — every submission lands in `/admin/leads` *and* emails sales in under 1 second
- **Lead-magnet skill** — built-in conventions for ICP targeting, form-field rules, page anatomy
- **Lead score 1-10** — every inbound submission is scored by message length, keenness keywords (urgent / quote / demo / RFP / budget / …), phone + company completeness, and red-flag penalties (all-caps, repeated chars, `test test`, etc.). Score is computed at intake and backfilled for legacy leads — see [src/lib/lead-score.ts](src/lib/lead-score.ts)
- **Blocklist / Allowlist** — admin-managed glob patterns (`*@163.com`, `spam*@*`, exact emails) decide whether a submission persists. Allow rules always override block rules so known real clients (e.g. `*@haileck.com`) cannot be auto-spammed. Blocked submissions return `200 ok` silently — see [/admin/leads/blocklist](src/app/admin/leads/blocklist/page.tsx)

### CMS — customizable frontend and backend
- **Visual editor everywhere** — hero copy, KPI cards, section headings, service-page content, menus, brand identity, social links, FAQ, contact info — all DB-driven, all editable from `/admin/settings`
- **TipTap rich editor** with image upload, slash commands, draft / published / archived states
- **Pages + Posts + Categories + Tags + Menus + Media + Leads + Blocklist + Redirects + Settings** — full CRUD in `/admin`
- **Featured posts** — admin toggles a star on the posts table to surface a post in the homepage Featured strip; the homepage shows three Featured + three Latest articles, automatically de-duplicated
- **Pages admin** — search (title/slug), status filter, sort (newest / oldest / A→Z), multi-select with bulk delete + bulk status change, pagination at 25/page; each row has per-row View + Edit
- **Tags admin** — compact table view with post-count column, search box, sort (popular / name / slug), pagination at 50/page
- **Dashboard cards** — clickable KPI tiles plus dedicated panels for 10 Most Popular Tags, 5 Latest Posts, and 5 Latest Leads
- **Encrypted credentials vault** — AES-256-GCM at rest, eye-reveal for admins, one-click env → DB migration
- **Portfolio / Bespoke-Apps pages** — split page-vs-blog categories, a dedicated Portfolio category, lead-gen project pages auto-populated from `alfredang/<repo>` GitHub repos, each carrying a live GitHub repo badge and a lead form
- **Local ⇄ Remote DB sync** — push menus, settings, pages, posts, taxonomy from local to production via a bearer-token API (preserving `createdAt`); pull leads from production back to local (`scripts/pull-leads.ts`); idempotent prod-side schema migration runner at `POST /api/admin/sync/migrate`

### AI built in — Admin AI Assist
- **Floating WhatsApp widget** on every public page ([src/components/ui/WhatsAppWidget.tsx](src/components/ui/WhatsAppWidget.tsx)) — a pulsing click-to-chat launcher, shown as a cute female course-assistant avatar ([public/images/chat-avatar.svg](public/images/chat-avatar.svg), blinking-eyes SVG) with a WhatsApp badge, that opens a WhatsApp conversation (`wa.me/6588666375`) with a pre-filled course enquiry, routing visitors straight to a human
- **Lead score 1-10 with qualification factors** ([src/lib/lead-score.ts](src/lib/lead-score.ts)) — base + length + keenness keywords + contact-detail bonuses, plus five regex-based qualification factors (specific service named, use-case clarity, budget intent, timeline urgency, implementation interest) capped at +3.
- **Admin AI Assist** — `Draft post`, `Rewrite`, `Summarize`, `Suggest SEO meta` powered by the same Claude Agent SDK
- **Subscription-only — no metered API**: the only LLM path in the codebase is `@anthropic-ai/claude-agent-sdk` authenticated with a `sk-ant-oat-*` OAuth subscription token. No `sk-ant-api-*` keys, no `https://api.anthropic.com` calls — see [CLAUDE.md](CLAUDE.md) for the policy
- **Production-safe SDK bundling** — `next.config.ts` force-includes `node_modules/@anthropic-ai/**` via `outputFileTracingIncludes` so the native CLI binary (linux-x64 / arm64) ships in the standalone Docker image

### Automation — self-running scheduled agents
- **Weekly SEO + lead-gen auto-blog** — a boot-time scheduler watches a configured YouTube channel/playlist, picks the latest video, and drafts a fully SEO-wired, internally-linked blog post on a weekly cadence — no human in the loop. Every generated post is engineered for **organic search and lead capture**:
  - SEO title + meta description + keyword set picked by the agent
  - Per-post `Article` + `BreadcrumbList` JSON-LD, OG image, canonical URL, British/Singapore spelling
  - Deep internal links to service pages (LMS / TMS / ATO / TPQA / AI Solutions) so the post funnels traffic into lead-capture surfaces
  - In-body and bottom-of-post **lead-magnet CTAs** routing to `/contact` with `source` tagged for attribution
  - Branded R2-hosted cover image auto-generated from the post title
- **Hourly local → prod DB sync** — content edited locally is pushed to production every hour over the bearer-token sync API, so the live site self-heals from the source-of-truth DB
- **Resilient by design** — `blog_schedule_runs` is created on boot and every run is recorded; the schedule page loads tolerantly even before the first run exists, and a failed run never blocks the next one
- **`POST /api/admin/sync/posts` debug probe** — a GET variant inspects what would sync without mutating prod

### Visual programme discovery
- High-contrast dark green Register Now buttons with white text in desktop and mobile navigation
- Four original, coordinated technology images in `public/images/programmes/` — cybersecurity, artificial intelligence, blockchain and quantum computing; optimized WebP assets served with responsive Next.js Image sizing and descriptive alt text
- Full-width programme grid with image banners, green overlays, discipline accents, clear course links and a single-column mobile layout
- **Course promotion on `/courses`**: while the 2027 offer runs, a hero banner ([`CoursesPromoBanner.tsx`](src/components/sections/CoursesPromoBanner.tsx)) announces the confirmed Batch 1 run (Jan–Apr 2027) of the Advanced Certificate in AI Security and Governance Management at the promotional fee, and the course leads its category as a featured card; the course page and its registration form show the standard fee struck through beside the promotional fee. Prices and dates come from [`src/lib/ai-governance-intake.ts`](src/lib/ai-governance-intake.ts) and the promotion hides itself once the offer ends
- **Programme registration page** (`/courses/<slug>/register.html`, the affiliate-link target): asks only for what the PEI-Student Contract needs (full name as in NRIC or passport, ID type and number) plus email, phone and nationality; the student self-declares the entry requirements and Admissions checks them before the contract is sent ([`ProgrammeRegistrationForm.tsx`](src/components/sections/ProgrammeRegistrationForm.tsx))
- Compact homepage sections with no chips or centred template layouts: labels are plain text, Career Outcomes and the FAQs use mirrored splits and joined panels, and card grids leave no orphan rows
- Larger custom illustrated feature icons and a contrasting Singapore feature section
- India and Vietnam online-learning admissions imagery with a prominent short programme enquiry form
- Ten original editorial blog banners shared by homepage cards, the journal index, article heroes and social metadata; custom CMS images retain precedence

### LMS for the PEI — class delivery, enrolment and contracts

- **Roles**: Student, Teacher, Developer, Marketing, Principal and Admin; one person can hold several and switch view. Staff sign in at `/adminlogin` (email code, password, or Google once an OAuth client is saved), students and teachers at `/studentlogin` (email code, or self-registration with a Course Run ID)
- **Course content from the course proposals**: every Advanced Certificate has its modules and session-by-session lessons, seeded at server boot from [src/lib/course-proposals.ts](src/lib/course-proposals.ts) (additive only); Developers browse the Advanced Certificates as cards, open one to see its modules as cards, and build each module like a course of its own: a Lesson builder (topics, sub topics, URL links, embedded videos and an end-of-topic quiz, reordered by dragging), courseware, and exams with a type (MCQ, Written Exam, Practical Exam, Case Study, Assignment) and an optional exam link
- **Classes**: Course Run ID, members, a generated timetable (one session per lesson), the virtual class link, a WhatsApp group link with QR, announcements, courseware, exams the teacher publishes or unpublishes for the class, under an Exam Briefing set in Academic Governance (MCQ auto-marked, short answers graded C/NYC), module and final certificates, invoices and teacher payouts
- **E-attendance**: one signed check-in QR per class; students sign with a finger and are marked present or late, the teacher signs on the same QR; printable signed attendance sheet and CSV export
- **Calendars** (ai-lms-tms format: Prev / Today / Next, Day / Week / Month, status-coloured chips, day pop-up): the **Student Calendar** and **Teacher Calendar** show the person's own confirmed classes, past, current and upcoming, with Course Run ID, course title and code, mode of teaching, venue and Google Meet link; the **Admin Calendar** (Admin, Principal) shows every class, Confirmed, Pending and Cancelled, with status, teacher and search filters, a day table and each class's assigned teachers and students with their Enrolment IDs. All three mark Singapore public holidays (MOM's gazetted list, with in-lieu Mondays) on the day, in the pop-up and in the day view. "Add to Google Calendar" on every session, and on all three calendars the toolbar (beside Day / Week / Month) carries "Add to Google Calendar", an "Apple or Outlook" menu (Outlook.com, Outlook for work or school, Apple Calendar) and "Copy ICS link" for the person's private iCalendar feed; with a calendar chosen in Settings → Credentials, every class session is also written to the academy's Google Calendar with the class members as guests
- **Role-based back office**: one top bar (theme, "View As", profile, Singapore time) and a sidebar grouped by function that shows only what the active role may open (Company Settings and Site Settings are sidebar groups, with no tab bars); every page, server action and API route checks the role again on the server
- **Analytics dashboard**: the Principal and Admin open on interactive academy analytics (enrolments, attendance, assessment results, feedback, contracts, enquiries; course fees for Admins), filtered by period and course, with CSV export
- **Long-course LMS**: students and teachers get a role-based, collapsible sidebar (My Classes, Student or Teacher Calendar, Browse Courses, Certificates, Payment History; Training Hours and Payouts for teachers), a "This week" list, a module timeline per class and module tags in the calendar; a certificate of completion per module and a final Advanced Certificate, viewed or downloaded from Certificates
- **My Classes**: counts of current, upcoming and past classes (by the class dates in Singapore time), tabs for each, search by title or Course Run ID, and course-cover cards or a list, each course and module card with its own progress bar; each class page is one page of collapsible sections, as on ai-mms (course and class details and a section menu, beside e-attendance, announcements, the live class link, the WhatsApp group, courseware, lessons, exams, course feedback before the exam, the certificate (students only) and quiz results; course and class details start open), with module progress and upcoming sessions on the whole-course page only; attendance, the grading roster, exam grading, feedback reviews, certificates and the roster open as pages of their own. The class page follows "View As": someone who teaches a class and also studies in it or oversees it (Admin, Principal) sees the view, and the role label, they chose
- **Mobile API** (`/api/mobile/v1`): token sign-in by email code, profile, classes with module progress, timetable, calendar and certificates (each opened through a 30-minute signed link), for the TIA LMS iOS and Android apps; a demo account with a fixed code (student, and teacher of the demo class only) serves the app stores' reviewers
- **Academic Board and Examination Board**: a page for each board with its duties and members in the Principal's area; public page `/academic-and-examination-board.html` with the boards at a glance, the Principal's profile beside the other members (photo, summary, LinkedIn) and each board's duties with its members, edited in Company Settings; board minutes are generated from the LMS records of a period, edited, signed on screen by the Principal and saved as a PDF
- **Scheduled class emails** (Company Settings → Class Emails, as in ai-lms-tms): a class confirmation 7 days before a class starts and a "Welcome to TIA PEI LMS" email 3 days before (10:00 SGT), one per class to the support address with a CC list and every student whose contract has been sent or signed in Bcc; and, at 18:30 on a day after each module ends, a congratulations email to each Competent student with the module's Certificate of Achievement attached as a PDF. Each job is opt-in, nobody gets an email twice, and every template's To, CC and wording are editable with a test send to any address
- **Classroom tools**: the student and teacher sidebars carry the group LMS's TOOLS catalogue (card pages at `/lms/tools`); the teacher's top bar adds Timer, Whiteboard and Poll, and App Store / Google Play buttons appear in the top bar for students, teachers, Admin and Principal once the TIA LMS store links are saved in Company Details
- **Grading Roster** (teachers, as in ai-lms-tms): each student's exam and feedback boxes tick themselves on submission; the assessor draws a signature once and ticks Assessor Sign to put it on the student's submitted exams, which the student sees with the result
- **Course feedback**: a QR to a three-question form (learning objectives, teacher, learning environment) with per-question averages for the teacher
- **Student enrolment and the PEI-Student Contract**: `/admin/enrolments` creates the student's account, class place and a draft Standard PEI-Student Contract (version 4.1, Schedules A to E) with the Form 12 Advisory Note, pre-filled from the class and the course proposal, with checks on the instalment limit and totals. The contract is emailed to the student, who acknowledges Form 12 and signs online at `/lms/contracts/<id>`, then prints it or saves it as a PDF. Numbered step visuals guide each side: applicants on `/apply`, the student's own progress on `/lms`, and the admin process with live counts on `/admin/enrolments`

### Agentic Workflows — every automated process, as a live flow chart

- **Admin → Agentic Workflows** (`/admin/agentic-workflows`, Admin and Principal), as in ai-lms-tms: each automated process is an animated flow chart, with steps, decisions (YES/NO), emails, the steps where a person acts, and red **E-numbered escalation checkpoints** showing who is alerted. Tabs: Flows, Email Alerts (the checkpoints and the open items, with Mark resolved), Emails, Code. Share any page by its link (`/admin/agentic-workflows/<workflow>`). Every workflow has its own id and page; the sidebar groups and category sub-groups close on their heading even while they hold the page you are on.
- Categories in the sidebar: **Admissions & Enrolment** (Programme Application, Enrolment and PEI-Student Contract, Self-Registration), **Class Delivery** (Google Calendar Sync subflow, Class Emails, Certificates, E-Attendance Check-in), **Finance** (QuickBooks Invoice Subflow, Instalment Invoices and Payments), **Marketing** (Lead Capture, Blog Review Pipeline, YouTube to Blog, Newsletter).
- Each workflow shows a live **Active / Inactive / Stopped** status. Escalations are real: where a flow stops, the item is recorded and the Escalation Alert email goes out (at most once a day per item). A checkpoint drawn on two charts (the QuickBooks sends) is filed under the chart that reached it, so the hourly instalment clock's failures show on Instalment Invoices. The charts match the code step for step: keep [src/lib/agentic-workflows.ts](src/lib/agentic-workflows.ts) in step with the code it describes.
- Student Applications (`/admin/affiliates/referrals`) open for Admin, Principal and Marketing, since Admin and the Principal enrol from them. Saving Site Settings → Blog Schedule arms only the YouTube-to-blog cron (also re-armed at every server start while it is switched on), and Settings → DB Sync only its own (never at boot).

### QuickBooks — student invoices

- **Company Settings → QuickBooks** connects the portal's own Intuit app. When a student signs the PEI-Student Contract, QuickBooks makes one invoice per Schedule B instalment and emails the first; an hourly clock emails later instalments before they fall due and marks payments made in QuickBooks.
- Kept apart from ai-lms-tms's QuickBooks: its own Intuit app and vault-only keys (no `QBO_*` env), its own `PEI…` invoice numbers and "(PEI)" customers, and Disconnect never revokes at Intuit.

### Design standard
- UI work follows two Claude Code skills: the user-level `tia-frontend-design` (group rules) and [`.claude/skills/tia-frontend-design-site`](.claude/skills/tia-frontend-design-site/SKILL.md) (this site's theme, components and known violations)
- Light theme by default, an animated hero, generated images instead of library images, no dead space and no template look
- The back office (`/admin`, `/lms`) follows the ai-lms-tms design system: its light and dark palette, one font (Inter) and one page-title style. `npm run build` first runs `scripts/check-backoffice-tokens.mjs`, which fails on faint `text-white/NN` text or gradient fills in back-office files
- PEI vocabulary everywhere the school speaks (site, LMS, blog, AI prompts): **students**, **teachers**, **exams**, **school** and **Principal**, never learners, trainers, assessments or training provider. Regulator wording (contract clauses, Examination Board duties), subject terms such as risk assessment, and code names and routes (`/learnerlogin`) are kept. Check with the `pei-application` skill's `scripts/check_pei_vocabulary.py`

### Platform — auth, security, design
- **Auth.js v5** — credentials provider with bcrypt, JWT sessions, persistent 10-year sliding cookie, middleware-protected `/admin/*`
- **Never-logout admin** — cookie-presence guard everywhere; no code path in the admin chrome calls `auth()` and risks emitting a clearing `Set-Cookie`
- **My Profile and View as** — `/admin/profile` and `/lms/profile` share one page: photo, job title, contact details, password, theme, and a "View as" switch for people who hold several roles
- **Back-office theme** — `/admin` and `/lms` share the group's back-office look (pale blue page, white surfaces, navy ink, blue actions, Inter), light by default, with a Light / Dark / System switch per person
- **Green design system** — light mint-white pages with deep-green ink and emerald / teal accents, a dark matrix digital-rain hero with a futuristic rotating **fibre-optic globe** (Canvas 2D, zero dependencies — discipline-coloured light pulses race between world cities and the Singapore hub, HUD rings, orbiting satellites, holographic scan sweep; pauses off-screen and honours `prefers-reduced-motion`), branded green blog covers, Exo 2 + Inter, custom Tailwind 4 design tokens (dark scope kept for the hero; the back office has its own light and dark tokens)

## Tech Stack

| Layer | Technology |
|----------|-----------|
| **Framework** | Next.js 16 (App Router, Server Components, Server Actions, Turbopack) |
| **Runtime** | Node.js 22 (Alpine) · React 19 |
| **Language** | TypeScript 5 (strict) |
| **Database** | PostgreSQL 16 via Drizzle ORM 0.36 + drizzle-kit 0.30 |
| **Auth** | Auth.js v5 (credentials provider + bcrypt, JWT sessions) |
| **AI (admin assist)** | Anthropic **Claude Agent SDK** — OAuth subscription token, no per-call billing |
| **Editor** | TipTap 2 with image upload + slash commands |
| **Email** | Gmail OAuth2 (via `googleapis`), with SMTP (Nodemailer) as the alternative and fallback |
| **Encryption** | AES-256-GCM (Node `crypto`) for credentials at rest |
| **UI** | Tailwind CSS 4 (light green theme + dark matrix hero) · Canvas 2D hero globe · Framer Motion 12 · react-icons · custom design tokens |
| **Validation** | Zod 3 |
| **Deploy** | Coolify · multi-stage `Dockerfile` (Node 22 Alpine) · Next.js `standalone` output |

## Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                       Public site (Next.js)                        │
│   Globe hero · Programmes · Careers · Admissions · Blog · Leads    │
└────────────────────────────┬───────────────────────────────────────┘
                             │
┌────────────────────────────▼───────────────────────────────────────┐
│                      Admin (Next.js /admin)                        │
│   TipTap editor · AI Assist · Media · Menus · Settings             │
│   Encrypted credentials vault (AES-256-GCM)                        │
└────────────────────────────┬───────────────────────────────────────┘
                             │
┌────────────────────────────▼───────────────────────────────────────┐
│                          Data Layer                                │
│   PostgreSQL (Drizzle ORM) · local /public/uploads · Gmail OAuth2  │
│   Encrypted secrets in `settings` table                            │
└────────────────────────────────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- **Node.js** 22+ (matches the production `Dockerfile`)
- **PostgreSQL** 15+
- **Claude subscription** — generate an OAuth token locally with `claude setup-token`

### Installation

```bash
git clone https://github.com/alfredang/ai-pei.git
cd ai-pei

cp .env.example .env
# Fill DATABASE_URL, AUTH_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD,
# GMAIL_* or SMTP_* (optional), ANTHROPIC_AUTH_TOKEN (optional — can also set in admin UI)

npm install
npm run db:push       # create tables from src/db/schema.ts
npm run seed:admin    # creates admin user + default header/footer menus
npm run dev
```

Visit:
- `http://localhost:3068` — public site
- `http://localhost:3068/admin` — admin (redirects to `/admin/login`)

## Configuring AI Assist

1. Generate a Claude OAuth subscription token: `claude setup-token`
2. In the admin, go to **Settings → Credentials** and paste the `sk-ant-oat-…` token

## Folder Layout

```
src/
  app/
    page.tsx                  Landing (HomeHero, ValueProps, WhyChooseInstitute, Programs, CareersOutcomes, Admissions, FeaturedPosts, FAQ, CTA, ContactForm)
    blog/[slug]/page.tsx      Single post
    [slug]/page.tsx           Dynamic CMS page (with redirects lookup)
    courses/page.tsx          Course catalogue grouped by discipline (AI, Cyber Security, Blockchain, Quantum)
    courses/[slug]/page.tsx   Course detail — DB course + modules, fee, job roles, teachers, keyword SEO block
    study-in-singapore/       "Higher Education in Singapore" pillar — ICA-accurate study-from-overseas guidance
    advanced-certificate-in-artificial-intelligence/  AI discipline hub (five AI Advanced Certificates)
    advanced-certificate-in-blockchain/               Blockchain discipline landing page
    admin/
      posts/                  Filterable + paginated post list, TipTap editor
      pages/                  Same for pages
      categories/             Category CRUD
      tags/                   Tag CRUD
      menus/                  Header + footer menu builder
      media/                  Media library
      leads/                  Lead inbox
      settings/
        page.tsx              General (site title, tagline, contact email)
        company/              Brand identity (short name, full name, logo)
        credentials/          Encrypted credentials vault
    api/
      auth/[...nextauth]/     NextAuth handlers
      contact/                Lead form + Gmail OAuth2 email
      ai/assist/              Admin AI Assist — Claude Agent SDK
      credentials/            Encrypted credentials CRUD
      upload/                 Media upload
    sitemap.ts                Generated from DB
    robots.ts
  components/
    layout/                   Navbar, Footer (DB-driven menus), Container
    sections/                 HomeHero · FiberGlobe · Programs · FaqSection · CourseRegisterForm · KeywordContent · FeaturedPosts · ContactForm · …
    admin/                    Editor, PostEditorForm, AIAssistButton, MediaUploader, CredentialsForm
  db/                         Drizzle schema + connection
  lib/
    auth.ts                   Auth.js v5 setup
    anthropic-auth.ts         buildClaudeEnv() for the Agent SDK subprocess
    secrets.ts                AES-256-GCM credentials vault
    site-content.ts           Static feature copy
    globe-land.ts             Base64 2° land mask (Natural Earth 110m) for the hero globe
    keyword-seo.ts            Keyword → page map: SEO titles, descriptions, bold-keyword copy, FAQs
    course-categories.ts      Course → discipline grouping + discipline keyword landing pages
    course-fee.ts             Course fee = modules × $1,800 (excl. / incl. GST)
    site-settings.ts          Brand identity loader
    ai/claude.ts              Admin AI Assist runner
scripts/
  seed-admin.ts               Admin user + default menus + settings
  seed-categories.ts          Default category taxonomy
  reset-header-menu.ts        Rewrite header menu items
```

## Scripts

| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server (Turbopack) on http://localhost:3068 |
| `npm run build` | Back-office token check, then the production build (also the TypeScript check) |
| `npm run check:tokens` | Back-office token check on its own |
| `npm run start` | Production server on http://localhost:3068 |
| `npm run db:push` | Apply schema to DB (dev only) |
| `npm run db:migrate` | Run migrations (production) |
| `npm run seed:admin` | Seed admin user + default menus |

## Course Proposals

Each registered course's write-up, Academic Board approval, e-learning checklist, sample certificate and marketing set are kept outside this repo (moved out in December 2026); the LMS seeds its modules and lessons from [src/lib/course-proposals.ts](src/lib/course-proposals.ts), which was written from them. The [`courses/`](courses/) folder holds the proposal template ([`courses/template.doc`](courses/template.doc)). AI-authoring context for the repo lives in [`CLAUDE.md`](CLAUDE.md) and the [`.claude/`](.claude/) skills and commands.

## Deployment

### Coolify (default)

The repo ships with a production-ready multi-stage `Dockerfile` (Node 22 Alpine, Next.js `standalone` output). Coolify builds straight from it — no nixpacks, no Buildpacks.

1. Provision a Postgres service in Coolify and note the `DATABASE_URL`.
2. Create an application from this repo — Coolify picks up the `Dockerfile` automatically.
3. Set the environment variables (see `.env.example`).
4. First deploy: SSH in and run `npm run db:push && npm run seed:admin`.
5. Add the custom domain once a staging URL is verified.

### Other platforms

Standard Next.js `standalone` build — the same `Dockerfile` runs on any container host (Fly.io, Railway, Render, ECS, Kubernetes). For Vercel, deploy directly without the Dockerfile.

## Security Notes

- **Credentials at rest**: every value stored in the credentials vault is encrypted with AES-256-GCM, keyed off `AUTH_SECRET` (SHA-256). Plaintext is never returned to the browser once saved.
- **Admin auth**: `/admin/*` is protected by Auth.js middleware; non-`/admin/login` requests without a session redirect to login.
- **AI Assist**: the OAuth token is read server-side and injected into the Agent SDK subprocess env; it never reaches the browser.

## License

Proprietary / All Rights Reserved.
