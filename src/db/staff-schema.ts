/**
 * Tables behind the staff back office's Marketing and Company Settings pages.
 * Kept apart from schema.ts (owned by the LMS work); both are listed in
 * drizzle.config.ts. Production has no migrate step, so
 * src/lib/ensure-staff-tables.ts creates these at boot — change both together.
 */
import {
  pgTable,
  serial,
  varchar,
  text,
  integer,
  numeric,
  timestamp,
  boolean,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { affiliates, courses, posts } from "./schema";

// subscribed | unsubscribed
export const newsletterSubscribers = pgTable(
  "newsletter_subscribers",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 255 }),
    status: varchar("status", { length: 16 }).notNull().default("subscribed"),
    source: varchar("source", { length: 100 }),
    // Random token for the one-click unsubscribe link.
    token: varchar("token", { length: 64 }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    unsubscribedAt: timestamp("unsubscribed_at"),
  },
  (t) => [
    uniqueIndex("newsletter_subscribers_email_uq").on(t.email),
    uniqueIndex("newsletter_subscribers_token_uq").on(t.token),
  ],
);

// draft | sending | sent
export const newsletterCampaigns = pgTable("newsletter_campaigns", {
  id: serial("id").primaryKey(),
  subject: varchar("subject", { length: 255 }).notNull(),
  html: text("html").notNull().default(""),
  status: varchar("status", { length: 16 }).notNull().default("draft"),
  sentCount: integer("sent_count").notNull().default(0),
  failedCount: integer("failed_count").notNull().default(0),
  createdBy: varchar("created_by", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  sentAt: timestamp("sent_at"),
});

// One row per recipient per campaign, so a resumed send never mails anyone twice.
// sent | failed
export const newsletterSends = pgTable(
  "newsletter_sends",
  {
    id: serial("id").primaryKey(),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => newsletterCampaigns.id, { onDelete: "cascade" }),
    subscriberId: integer("subscriber_id")
      .notNull()
      .references(() => newsletterSubscribers.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull(),
    error: text("error"),
    sentAt: timestamp("sent_at").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("newsletter_sends_uq").on(t.campaignId, t.subscriberId)],
);

export const affiliatePayouts = pgTable(
  "affiliate_payouts",
  {
    id: serial("id").primaryKey(),
    affiliateId: integer("affiliate_id")
      .notNull()
      .references(() => affiliates.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull().default("SGD"),
    referralCount: integer("referral_count").notNull().default(0),
    reference: varchar("reference", { length: 255 }),
    notes: text("notes"),
    paidAt: timestamp("paid_at").defaultNow().notNull(),
    createdBy: varchar("created_by", { length: 255 }),
  },
  (t) => [index("affiliate_payouts_affiliate_idx").on(t.affiliateId)],
);

// Editable transactional emails. `key` is fixed in code (see src/lib/email-templates.ts).
export const emailTemplates = pgTable("email_templates", {
  key: varchar("key", { length: 64 }).primaryKey(),
  subject: varchar("subject", { length: 255 }).notNull(),
  html: text("html").notNull(),
  // Addressed templates only (class emails): null = the template's default To / CC.
  toList: text("to_list"),
  ccList: text("cc_list"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  updatedBy: varchar("updated_by", { length: 255 }),
});

// One row per student per class email sent (src/lib/class-emails.ts): the claim that
// stops a second send. status: sending | sent | error (an error row has no user).
export const classEmailLog = pgTable(
  "class_email_log",
  {
    id: serial("id").primaryKey(),
    job: varchar("job", { length: 32 }).notNull(), // confirmation | welcome | certificate
    classId: integer("class_id").notNull(),
    userId: integer("user_id"),
    moduleId: integer("module_id").notNull().default(-1), // the certificate's module; -1 for class emails
    status: varchar("status", { length: 16 }).notNull(),
    detail: text("detail"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [
    index("class_email_log_class_idx").on(t.classId, t.job),
    uniqueIndex("class_email_log_once").on(t.job, t.classId, t.userId, t.moduleId).where(sql`user_id IS NOT NULL`),
  ],
);

// Student testimonials collected and approved by Marketing.
export const testimonials = pgTable(
  "testimonials",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    role: varchar("role", { length: 255 }), // e.g. "Student, Advanced Certificate in Cyber Security"
    country: varchar("country", { length: 100 }),
    course: varchar("course", { length: 255 }),
    quote: text("quote").notNull(),
    rating: integer("rating"), // 1-5, optional
    photoUrl: varchar("photo_url", { length: 1000 }),
    // Written consent to publish is required before `published` may be set.
    consent: boolean("consent").notNull().default(false),
    published: boolean("published").notNull().default(false),
    featured: boolean("featured").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("testimonials_published_idx").on(t.published, t.sortOrder)],
);

// Blog review pipeline (parity with the storefront's auto-blog): a post waiting
// for approval, sent back with changes, or approved for a Tue/Fri publish slot.
// The post itself stays `draft` until it is published. One row per post.
// pending_review | changes_requested | scheduled
export const blogWorkflow = pgTable(
  "blog_workflow",
  {
    postId: integer("post_id")
      .primaryKey()
      .references(() => posts.id, { onDelete: "cascade" }),
    state: varchar("state", { length: 24 }).notNull(),
    scheduledFor: timestamp("scheduled_for"),
    feedback: text("feedback"),
    // { "reviewer@email": "approve" | "changes" }
    decisions: jsonb("decisions").$type<Record<string, string>>().notNull().default({}),
    // The course the article promotes; lets "Request changes" regenerate it.
    courseId: integer("course_id").references(() => courses.id, { onDelete: "set null" }),
    brief: text("brief"),
    submittedBy: varchar("submitted_by", { length: 255 }),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("blog_workflow_state_idx").on(t.state, t.scheduledFor)],
);

// Admin-curated topic queue: which course to write about next, with direction.
export const blogQueue = pgTable("blog_queue", {
  id: serial("id").primaryKey(),
  courseId: integer("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "cascade" }),
  topics: text("topics"),
  links: text("links"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdBy: varchar("created_by", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// One row per open item at an Agentic Workflows escalation checkpoint
// (src/lib/escalations.ts, src/lib/escalation-points.ts). status: open | resolved.
// At most one open row per (kind, ref); it is emailed at most once a day.
export const workflowEscalations = pgTable(
  "workflow_escalations",
  {
    id: serial("id").primaryKey(),
    kind: varchar("kind", { length: 48 }).notNull(),
    ref: varchar("ref", { length: 160 }).notNull(),
    workflow: varchar("workflow", { length: 64 }).notNull(),
    detail: text("detail"),
    link: varchar("link", { length: 500 }),
    status: varchar("status", { length: 16 }).notNull().default("open"),
    count: integer("count").notNull().default(1),
    firstAt: timestamp("first_at", { withTimezone: true }).defaultNow().notNull(),
    lastAt: timestamp("last_at", { withTimezone: true }).defaultNow().notNull(),
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: varchar("resolved_by", { length: 255 }),
  },
  (t) => [
    uniqueIndex("workflow_escalations_open_uq").on(t.kind, t.ref).where(sql`status = 'open'`),
    index("workflow_escalations_workflow_idx").on(t.workflow, t.status),
  ],
);
