import { sql } from "drizzle-orm";
import { db } from "@/db";

/**
 * Idempotently create the Marketing / Company Settings tables. Production has
 * no migrate step, so src/instrumentation.ts runs this at boot after
 * ensureLmsTables(). Mirrors src/db/staff-schema.ts — change both together.
 */
export async function ensureStaffTables(): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id serial PRIMARY KEY,
      email varchar(255) NOT NULL,
      name varchar(255),
      status varchar(16) NOT NULL DEFAULT 'subscribed',
      source varchar(100),
      token varchar(64) NOT NULL,
      created_at timestamp NOT NULL DEFAULT now(),
      unsubscribed_at timestamp
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_email_uq ON newsletter_subscribers (email)`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS newsletter_subscribers_token_uq ON newsletter_subscribers (token)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS newsletter_campaigns (
      id serial PRIMARY KEY,
      subject varchar(255) NOT NULL,
      html text NOT NULL DEFAULT '',
      status varchar(16) NOT NULL DEFAULT 'draft',
      sent_count integer NOT NULL DEFAULT 0,
      failed_count integer NOT NULL DEFAULT 0,
      created_by varchar(255),
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      sent_at timestamp
    )`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS newsletter_sends (
      id serial PRIMARY KEY,
      campaign_id integer NOT NULL REFERENCES newsletter_campaigns(id) ON DELETE CASCADE,
      subscriber_id integer NOT NULL REFERENCES newsletter_subscribers(id) ON DELETE CASCADE,
      status varchar(16) NOT NULL,
      error text,
      sent_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS newsletter_sends_uq ON newsletter_sends (campaign_id, subscriber_id)`);

  // The affiliate tables came from an early migration that production never
  // ran; affiliate_payouts below refers to them.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS affiliates (
      id serial PRIMARY KEY,
      code varchar(64) NOT NULL CONSTRAINT affiliates_code_unique UNIQUE,
      name varchar(255) NOT NULL,
      email varchar(255),
      phone varchar(50),
      country varchar(100),
      notes text,
      active boolean NOT NULL DEFAULT true,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS affiliate_referrals (
      id serial PRIMARY KEY,
      affiliate_id integer CONSTRAINT affiliate_referrals_affiliate_id_affiliates_id_fk REFERENCES affiliates(id) ON DELETE SET NULL,
      affiliate_code varchar(64),
      name varchar(255) NOT NULL,
      email varchar(255) NOT NULL,
      phone varchar(50) NOT NULL,
      nationality varchar(100) NOT NULL,
      program varchar(500) NOT NULL,
      preferred_start varchar(50) NOT NULL,
      mode varchar(20),
      message text,
      status varchar(32) NOT NULL DEFAULT 'new',
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`ALTER TABLE affiliate_referrals ADD COLUMN IF NOT EXISTS mode varchar(20)`);
  await db.execute(sql`
    ALTER TABLE affiliate_referrals
      ADD COLUMN IF NOT EXISTS id_type varchar(16),
      ADD COLUMN IF NOT EXISTS id_number varchar(32),
      ADD COLUMN IF NOT EXISTS date_of_birth varchar(10),
      ADD COLUMN IF NOT EXISTS highest_qualification varchar(100),
      ADD COLUMN IF NOT EXISTS qualification_details varchar(500),
      ADD COLUMN IF NOT EXISTS work_experience_years integer`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS affiliate_referrals_affiliate_idx ON affiliate_referrals (affiliate_id)`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS affiliate_referrals_created_idx ON affiliate_referrals (created_at)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS affiliate_payouts (
      id serial PRIMARY KEY,
      affiliate_id integer NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
      amount numeric(12,2) NOT NULL,
      currency varchar(8) NOT NULL DEFAULT 'SGD',
      referral_count integer NOT NULL DEFAULT 0,
      reference varchar(255),
      notes text,
      paid_at timestamp NOT NULL DEFAULT now(),
      created_by varchar(255)
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS affiliate_payouts_affiliate_idx ON affiliate_payouts (affiliate_id)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS email_templates (
      key varchar(64) PRIMARY KEY,
      subject varchar(255) NOT NULL,
      html text NOT NULL,
      updated_at timestamp NOT NULL DEFAULT now(),
      updated_by varchar(255)
    )`);
  await db.execute(sql`ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS to_list text`);
  await db.execute(sql`ALTER TABLE email_templates ADD COLUMN IF NOT EXISTS cc_list text`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS class_email_log (
      id serial PRIMARY KEY,
      job varchar(32) NOT NULL,
      class_id integer NOT NULL,
      user_id integer,
      module_id integer NOT NULL DEFAULT -1,
      status varchar(16) NOT NULL,
      detail text,
      created_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS class_email_log_class_idx ON class_email_log (class_id, job)`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS class_email_log_once ON class_email_log (job, class_id, user_id, module_id) WHERE user_id IS NOT NULL`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS testimonials (
      id serial PRIMARY KEY,
      name varchar(255) NOT NULL,
      role varchar(255),
      country varchar(100),
      course varchar(255),
      quote text NOT NULL,
      rating integer,
      photo_url varchar(1000),
      consent boolean NOT NULL DEFAULT false,
      published boolean NOT NULL DEFAULT false,
      featured boolean NOT NULL DEFAULT false,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS testimonials_published_idx ON testimonials (published, sort_order)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS blog_workflow (
      post_id integer PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
      state varchar(24) NOT NULL,
      scheduled_for timestamp,
      feedback text,
      decisions jsonb NOT NULL DEFAULT '{}'::jsonb,
      course_id integer REFERENCES courses(id) ON DELETE SET NULL,
      brief text,
      submitted_by varchar(255),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS blog_workflow_state_idx ON blog_workflow (state, scheduled_for)`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS blog_queue (
      id serial PRIMARY KEY,
      course_id integer NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      topics text,
      links text,
      sort_order integer NOT NULL DEFAULT 0,
      created_by varchar(255),
      created_at timestamp NOT NULL DEFAULT now()
    )`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS workflow_escalations (
      id serial PRIMARY KEY,
      kind varchar(48) NOT NULL,
      ref varchar(160) NOT NULL,
      workflow varchar(64) NOT NULL,
      detail text,
      link varchar(500),
      status varchar(16) NOT NULL DEFAULT 'open',
      count integer NOT NULL DEFAULT 1,
      first_at timestamptz NOT NULL DEFAULT now(),
      last_at timestamptz NOT NULL DEFAULT now(),
      emailed_at timestamptz,
      resolved_at timestamptz,
      resolved_by varchar(255)
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS workflow_escalations_open_uq ON workflow_escalations (kind, ref) WHERE status = 'open'`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS workflow_escalations_workflow_idx ON workflow_escalations (workflow, status)`);
}
