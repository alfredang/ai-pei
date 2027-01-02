/**
 * The Execution tab of an Agentic Workflow: what actually happened, read from the
 * portal's own records (send logs, contracts, invoices, attendance and so on).
 * Read only. No fee amounts (Principal may open these pages; fees are Admin-only)
 * and no lead or subscriber names (Marketing's and Admin's data).
 */
import { desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";

export type ExecutionState = "success" | "failed" | "pending";
export type Execution = { at: string; title: string; detail: string; state: ExecutionState; link: string | null };

const LIMIT = 25;

type Row = { at: Date | string | null; title: string | null; detail: string | null; state: ExecutionState; link: string | null };

const run = async (query: SQL): Promise<Row[]> => {
  const res = (await db.execute(query)) as unknown as { rows?: Row[] } | Row[];
  return Array.isArray(res) ? res : (res.rows ?? []);
};

const classEmails = (jobs: string) => sql`
  select l.created_at as at, coalesce(u.name, 'Send failed') as title,
         concat_ws(' · ', l.job, c.run_code, l.detail) as detail,
         case l.status when 'sent' then 'success' when 'error' then 'failed' else 'pending' end as state,
         '/admin/classes/' || l.class_id as link
  from class_email_log l left join users u on u.id = l.user_id left join classes c on c.id = l.class_id
  where l.job in (select unnest(string_to_array(${jobs}, ','))) order by l.id desc limit ${LIMIT}`;

const members = (where: SQL) => sql`
  select m.joined_at as at, u.name as title, concat_ws(' · ', m.role, m.status, c.run_code) as detail,
         case m.status when 'pending' then 'pending' else 'success' end as state, '/admin/classes/' || c.id as link
  from class_members m join users u on u.id = m.user_id join classes c on c.id = m.class_id
  where m.status <> 'walkin' and (${where}) order by m.joined_at desc limit ${LIMIT}`;

const contracts = sql`
  select s.updated_at as at, u.name as title, concat_ws(' · ', s.contract_no, s.status) as detail,
         case s.status when 'signed' then 'success' when 'void' then 'failed' else 'pending' end as state,
         '/admin/enrolments/' || s.id as link
  from student_contracts s join users u on u.id = s.user_id order by s.updated_at desc limit ${LIMIT}`;

const invoiceRows = (where: SQL) => sql`
  select coalesce(i.qbo_sent_at, i.created_at) as at, u.name as title,
         concat_ws(' · ', i.invoice_no, i.status, i.qbo_status, 'due ' || i.due_on) as detail,
         case when i.status = 'paid' then 'success' when i.qbo_error is not null then 'failed' else 'pending' end as state,
         case when i.contract_id is null then '/admin/classes/' || i.class_id else '/admin/enrolments/' || i.contract_id end as link
  from invoices i join users u on u.id = i.user_id where ${where} order by i.id desc limit ${LIMIT}`;

const classRows = (where: SQL) => sql`
  select c.created_at as at, c.run_code as title,
         concat_ws(' · ', c.status, c.start_date || ' to ' || c.end_date, (select count(*) from class_sessions s where s.class_id = c.id) || ' sessions') as detail,
         case c.status when 'scheduled' then 'pending' when 'cancelled' then 'failed' else 'success' end as state,
         '/admin/classes/' || c.id as link
  from classes c where ${where} order by c.created_at desc limit ${LIMIT}`;

const QUERIES: Record<string, SQL> = {
  "enrolment-contract": contracts,
  "self-registration": members(sql`true`),
  "teacher-assignment": classEmails("teacher"),
  "class-creation": classRows(sql`true`),
  "google-calendar-sync": classRows(sql`c.status <> 'cancelled'`),
  "class-cancellation": classEmails("cancellation"),
  "class-reschedule": classEmails("reschedule"),
  "withdrawal-refund": classEmails("withdrawal"),
  "class-emails": classEmails("confirmation,welcome"),
  "class-reminder": classEmails("confirmation"),
  "welcome-email": classEmails("welcome"),
  certificates: sql`
    select x.issued_at as at, u.name as title, concat_ws(' · ', x.cert_no, x.title) as detail, 'success' as state,
           '/admin/classes/' || x.class_id as link
    from certificates x join users u on u.id = x.user_id order by x.issued_at desc limit ${LIMIT}`,
  "e-attendance": sql`
    select a.signed_at as at, coalesce(a.signer_name, u.name) as title,
           concat_ws(' · ', a.signer_role, c.run_code, s.session_date) as detail, 'success' as state,
           '/lms/classes/' || c.id as link
    from attendance_signatures a join class_sessions s on s.id = a.session_id join classes c on c.id = s.class_id
    join users u on u.id = a.user_id order by a.signed_at desc limit ${LIMIT}`,
  "course-feedback": sql`
    select f.updated_at as at, c.run_code as title, 'Rating ' || f.rating || ' of 5' as detail, 'success' as state,
           '/lms/classes/' || c.id as link
    from class_feedback f join classes c on c.id = f.class_id order by f.updated_at desc limit ${LIMIT}`,
  "exam-grading": sql`
    select coalesce(x.graded_at, x.submitted_at) as at, u.name as title, concat_ws(' · ', e.title, x.result) as detail,
           case when x.result is null then 'pending' when x.result = 'C' then 'success' else 'failed' end as state,
           '/lms/classes/' || x.class_id as link
    from exam_submissions x join users u on u.id = x.user_id join exams e on e.id = x.exam_id
    order by 1 desc limit ${LIMIT}`,
  "quickbooks-invoice": invoiceRows(sql`i.qbo_status is not null`),
  "instalment-invoices": invoiceRows(sql`i.instalment > 1`),
  "payment-receipt": classEmails("receipt"),
  "teacher-payout": sql`
    select p.created_at as at, u.name as title, concat_ws(' · ', p.description, p.status, p.reference) as detail,
           case p.status when 'paid' then 'success' else 'pending' end as state, '/admin/classes/' || p.class_id as link
    from teacher_payouts p join users u on u.id = p.user_id order by p.created_at desc limit ${LIMIT}`,
  "board-minutes": sql`
    select updated_at as at, ref_no as title, concat_ws(' · ', board, meeting_date, status) as detail,
           case status when 'signed' then 'success' else 'pending' end as state, '/admin/company/minutes/' || id as link
    from board_minutes order by updated_at desc limit ${LIMIT}`,
  "lead-capture": sql`
    select created_at as at, 'Website lead' as title, source as detail, 'success' as state, '/admin/leads' as link
    from leads order by created_at desc limit ${LIMIT}`,
};

/** The latest runs of a workflow; empty when it keeps no record of its own. Never throws. */
export async function workflowExecutions(id: string): Promise<Execution[]> {
  const query = QUERIES[id];
  if (!query) return [];
  try {
    return (await run(query)).map((r) => ({
      at: r.at ? new Date(r.at).toISOString() : "",
      title: r.title ?? "",
      detail: r.detail ?? "",
      state: r.state,
      link: r.link,
    }));
  } catch (err) {
    console.error(`[workflows] execution log of ${id} not read:`, err instanceof Error ? err.message : err);
    return [];
  }
}
