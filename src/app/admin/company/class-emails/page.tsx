import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin-role";
import {
  CLASS_EMAIL_JOBS,
  CLASS_EMAIL_KINDS,
  type ClassEmailKind,
  type JobConfig,
  getJobConfigs,
  recentClassEmailLog,
  runClassEmails,
  saveJobConfigs,
} from "@/lib/class-emails";
import { getTemplateAddressing, parseAddressList } from "@/lib/email-templates";
import { Notice, PageHeading, StatusPill } from "@/components/admin/StaffForm";

export const dynamic = "force-dynamic";

const SELF = "/admin/company/class-emails";
const isKind = (v: unknown): v is ClassEmailKind => CLASS_EMAIL_KINDS.includes(v as ClassEmailKind);

async function saveJobs(formData: FormData) {
  "use server";
  await requireStaff(["admin"]);
  const current = await getJobConfigs();
  const next = {} as Record<ClassEmailKind, JobConfig>;
  for (const k of CLASS_EMAIL_KINDS) {
    const days = Number(formData.get(`${k}_days`));
    const time = String(formData.get(`${k}_time`) ?? "");
    next[k] = {
      on: formData.get(`${k}_on`) === "on",
      days: k === "certificate" ? 0 : Number.isInteger(days) && days >= 1 && days <= 60 ? days : current[k].days,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : current[k].time,
    };
  }
  await saveJobConfigs(next);
  revalidatePath(SELF);
  redirect(`${SELF}?msg=` + encodeURIComponent("Schedule saved."));
}

async function runNow(formData: FormData) {
  "use server";
  await requireStaff(["admin"]);
  const kind = formData.get("kind");
  if (!isKind(kind)) redirect(SELF);
  let text: string;
  try {
    const s = await runClassEmails(kind);
    text = `${CLASS_EMAIL_JOBS[kind].label}: ${s.sent} sent${s.errors ? `, ${s.errors} error(s)` : ""}.`;
  } catch (e) {
    redirect(`${SELF}?err=` + encodeURIComponent(e instanceof Error ? e.message : String(e)));
  }
  revalidatePath(SELF);
  redirect(`${SELF}?msg=` + encodeURIComponent(text));
}

const STATUS_TONE = { sent: "ok", would_send: "ok", nothing_new: "off", error: "warn" } as const;
const STATUS_TEXT = { sent: "Sent", would_send: "Due", nothing_new: "Nothing new", error: "Error" } as const;

export default async function ClassEmailsPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; preview?: string }> }) {
  await requireStaff(["admin"]);
  const { msg, err, preview } = await searchParams;
  const [cfg, log] = await Promise.all([getJobConfigs(), recentClassEmailLog()]);
  const addressing = Object.fromEntries(
    await Promise.all(CLASS_EMAIL_KINDS.map(async (k) => [k, await getTemplateAddressing(CLASS_EMAIL_JOBS[k].template)] as const)),
  ) as Record<ClassEmailKind, { to: string; cc: string }>;
  let dry: Awaited<ReturnType<typeof runClassEmails>> | null = null;
  let dryErr: string | null = null;
  if (isKind(preview)) {
    try {
      dry = await runClassEmails(preview, { dryRun: true });
    } catch (e) {
      dryErr = e instanceof Error ? e.message : String(e);
    }
  }

  return (
    <div className="max-w-5xl grid gap-6">
      <div>
        <Notice msg={msg} err={err} />
        <PageHeading
          title="Class Emails"
          description="Emails the LMS sends to each class on a schedule, as in the TMS. Each job is off until you switch it on. Only enrolled students receive them: the confirmation and welcome once their contract has been sent, the certificate once it is signed; and nobody gets the same email twice."
        />
      </div>

      <form action={saveJobs} className="glass divide-y divide-white/10">
        {CLASS_EMAIL_KINDS.map((k) => {
          const job = CLASS_EMAIL_JOBS[k];
          const a = addressing[k];
          return (
            <div key={k} className="p-5 grid gap-3 md:grid-cols-[1fr_auto] md:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="font-semibold">{job.label}</h3>
                  {cfg[k].on ? <StatusPill tone="ok">On</StatusPill> : <StatusPill tone="off">Off</StatusPill>}
                  <Link href={`/admin/company/email-templates/${job.template}`} className="text-sm text-(--color-cyan) hover:underline">
                    Edit template, CC list, send a test →
                  </Link>
                </div>
                <p className="text-sm text-(--color-muted) mt-1">
                  {k === "certificate"
                    ? `To each student, CC ${parseAddressList(a.cc).valid.join(", ") || "nobody"}, with the module's Certificate of Achievement attached. Sent from ${cfg[k].time} SGT on a day after the module's last session, once the student is Competent in the module's exams.`
                    : `To ${a.to || "(not set)"}, CC ${parseAddressList(a.cc).valid.join(", ") || "nobody"}, students in Bcc. Sent from ${cfg[k].time} SGT, ${cfg[k].days} days before the class starts${k === "welcome" ? "; a student added later gets it until the class ends" : "; a student added later gets it until the day before the class starts"}.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name={`${k}_on`} defaultChecked={cfg[k].on} className="size-4" /> On
                </label>
                {k !== "certificate" && (
                  <label className="flex items-center gap-2">
                    <input type="number" name={`${k}_days`} min={1} max={60} defaultValue={cfg[k].days} className="w-16 px-2 py-1.5 bg-white/3 border border-white/10 rounded-lg" />
                    days before
                  </label>
                )}
                <label className="flex items-center gap-2">
                  from
                  <input type="time" name={`${k}_time`} defaultValue={cfg[k].time} className="px-2 py-1.5 bg-white/3 border border-white/10 rounded-lg" />
                </label>
              </div>
            </div>
          );
        })}
        <div className="p-5 flex justify-end">
          <button className="btn-primary">Save schedule</button>
        </div>
      </form>

      <div className="glass p-5 grid gap-4">
        <h3 className="kicker">Check who is due</h3>
        <div className="flex flex-wrap gap-2">
          {CLASS_EMAIL_KINDS.map((k) => (
            <Link key={k} href={`${SELF}?preview=${k}`} className="px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5 transition">
              Preview: {CLASS_EMAIL_JOBS[k].label}
            </Link>
          ))}
        </div>
        {dryErr && <p className="text-sm text-(--ui-bad)">{dryErr}</p>}
        {dry && (
          <div className="grid gap-3">
            <p className="text-sm">
              <strong>{CLASS_EMAIL_JOBS[dry.kind].label}</strong>: nothing is sent by a preview.{" "}
              {dry.classes.length === 0 && "No class is in its window today."}
            </p>
            {dry.classes.length > 0 && (
              <table className="w-full text-sm">
                <thead className="text-left text-(--color-muted)">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Class</th>
                    <th className="py-1.5 pr-3 font-medium">Status</th>
                    <th className="py-1.5 font-medium">Students due</th>
                  </tr>
                </thead>
                <tbody>
                  {dry.classes.map((c) => (
                    <tr key={c.classId} className="border-t border-white/10 align-top">
                      <td className="py-2 pr-3 font-mono">{c.runCode}</td>
                      <td className="py-2 pr-3">
                        <StatusPill tone={STATUS_TONE[c.status]}>{STATUS_TEXT[c.status]}</StatusPill>
                      </td>
                      <td className="py-2">{c.error ?? (c.recipients.join(", ") || "none")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {dry.classes.some((c) => c.status === "would_send") && (
              <form action={runNow}>
                <input type="hidden" name="kind" value={dry.kind} />
                <button className="btn-primary">Send what is due now</button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="glass p-5">
        <h3 className="kicker mb-3">Recent sends</h3>
        {log.length === 0 ? (
          <p className="text-sm text-(--color-muted)">No class email has been sent yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-(--color-muted)">
              <tr>
                <th className="py-1.5 pr-3 font-medium">When (SGT)</th>
                <th className="py-1.5 pr-3 font-medium">Email</th>
                <th className="py-1.5 pr-3 font-medium">Class</th>
                <th className="py-1.5 pr-3 font-medium">Student</th>
                <th className="py-1.5 font-medium">Result</th>
              </tr>
            </thead>
            <tbody>
              {log.map((r) => (
                <tr key={r.id} className="border-t border-white/10 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {r.createdAt.toLocaleString("en-SG", { timeZone: "Asia/Singapore", dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="py-2 pr-3">{isKind(r.job) ? CLASS_EMAIL_JOBS[r.job].label : r.job}</td>
                  <td className="py-2 pr-3 font-mono">{r.runCode ?? "—"}</td>
                  <td className="py-2 pr-3">{r.student ?? "—"}</td>
                  <td className="py-2">{r.status === "error" ? `Error: ${r.detail ?? ""}` : r.status === "sent" ? "Sent" : "Sending"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
