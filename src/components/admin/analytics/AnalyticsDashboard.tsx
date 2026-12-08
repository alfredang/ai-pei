"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { AnalyticsFacts } from "@/lib/analytics";
import { CHART, DonutChart, HBarList, TrendChart, type BarRow } from "./Charts";

type Period = "all" | "ytd" | "3" | "6" | "12" | "24";
const PERIODS: { value: Period; label: string }[] = [
  { value: "3", label: "Last 3 months" },
  { value: "6", label: "Last 6 months" },
  { value: "12", label: "Last 12 months" },
  { value: "24", label: "Last 24 months" },
  { value: "ytd", label: "This year" },
  { value: "all", label: "All time" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const money = (cents: number) => `S$${(cents / 100).toLocaleString("en-SG", { maximumFractionDigits: 0 })}`;
const moneyAxis = (cents: number) => {
  const v = cents / 100;
  return v >= 1_000_000 ? `S$${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `S$${Math.round(v / 1000)}k` : `S$${Math.round(v)}`;
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);

/** Start day of the period, and of the equal period before it (for the change figures). */
function rangeFor(period: Period, today: string, earliest: string) {
  if (period === "all") return { from: earliest, prevFrom: null as string | null };
  const t = parse(today);
  if (period === "ytd") return { from: `${t.getFullYear()}-01-01`, prevFrom: `${t.getFullYear() - 1}-01-01` };
  const months = Number(period);
  const from = new Date(t.getFullYear(), t.getMonth() - months + 1, 1);
  const prev = new Date(from.getFullYear(), from.getMonth() - months, 1);
  return { from: iso(from), prevFrom: iso(prev) };
}

function buckets(from: string, to: string, gran: "month" | "week") {
  const keys: string[] = [];
  const labels: string[] = [];
  const end = parse(to);
  if (gran === "month") {
    const d = parse(from);
    d.setDate(1);
    while (d <= end && keys.length < 120) {
      keys.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
      labels.push(d.toLocaleString("en-GB", { month: "short", year: "2-digit" }));
      d.setMonth(d.getMonth() + 1);
    }
  } else {
    const d = monday(parse(from));
    while (d <= end && keys.length < 160) {
      keys.push(iso(d));
      labels.push(`${d.getDate()} ${d.toLocaleString("en-GB", { month: "short" })}`);
      d.setDate(d.getDate() + 7);
    }
  }
  return { keys, labels };
}
function monday(d: Date) {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
const bucketKey = (day: string, gran: "month" | "week") => (gran === "month" ? day.slice(0, 7) : iso(monday(parse(day))));

function Kpi({ label, value, sub, change }: { label: string; value: string; sub?: string; change?: number | null }) {
  return (
    <div className="glass rounded-xl p-5">
      <div className="text-sm text-(--color-muted)">{label}</div>
      <div className="mt-1 text-3xl font-bold text-(--color-cyan) tabular-nums">{value}</div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-(--color-muted)">
        {change != null && (
          <span className={change >= 0 ? "kpi-up" : "kpi-down"}>
            {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%<span className="sr-only"> against the period before</span>
          </span>
        )}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

function Panel({ title, sub, tools, children, wide }: { title: string; sub?: string; tools?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  return (
    <section className={`glass rounded-xl p-5 sm:p-6 ${wide ? "lg:col-span-2" : ""}`}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {sub && <p className="text-xs text-(--color-muted) mt-0.5">{sub}</p>}
        </div>
        {tools}
      </div>
      {children}
    </section>
  );
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="theme-switch">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function AnalyticsDashboard({ facts, showFees }: { facts: AnalyticsFacts; showFees: boolean }) {
  const [period, setPeriod] = useState<Period>("12");
  const [course, setCourse] = useState<number | null>(null);
  const [gran, setGran] = useState<"month" | "week">("month");

  const view = useMemo(() => {
    const today = facts.today;
    const allDays = [...facts.enrolments, ...facts.invoices, ...facts.leads].map((r) => r.d).filter(Boolean).sort();
    const earliest = allDays[0] ?? `${today.slice(0, 4)}-01-01`;
    const { from, prevFrom } = rangeFor(period, today, earliest);
    const inNow = (d: string | null) => !!d && d >= from && d <= today;
    const inPrev = (d: string | null) => !!d && prevFrom !== null && d >= prevFrom && d < from;
    const byCourse = <T extends { c: number }>(rows: T[]) => (course === null ? rows : rows.filter((r) => r.c === course));

    const enrol = byCourse(facts.enrolments).filter((r) => r.s !== "withdrawn");
    const inv = byCourse(facts.invoices).filter((r) => r.s !== "void");
    const att = byCourse(facts.attendance);
    const exams = byCourse(facts.exams);
    const fb = byCourse(facts.feedback);
    const certs = byCourse(facts.certificates);
    const contracts = byCourse(facts.contracts);
    const classes = byCourse(facts.classes);

    const count = <T extends { d: string }>(rows: T[], test: (d: string | null) => boolean) => rows.filter((r) => test(r.d)).length;
    const change = (now: number, prev: number) => (prevFrom === null || !prev ? null : Math.round(((now - prev) / prev) * 100));

    const enrolNow = count(enrol, inNow);
    const enrolPrev = count(enrol, inPrev);

    const attNow = att.filter((r) => inNow(r.d));
    const attTotal = attNow.reduce((a, r) => a + r.n, 0);
    const attBy = (s: string) => attNow.filter((r) => r.s === s).reduce((a, r) => a + r.n, 0);
    const attended = attBy("present") + attBy("late");

    const examsNow = exams.filter((r) => inNow(r.d));
    const competent = examsNow.filter((r) => r.r === "C").length;

    const fbNow = fb.filter((r) => inNow(r.d));
    const fbAvg = fbNow.length ? fbNow.reduce((a, r) => a + r.r, 0) / fbNow.length : null;

    const collected = inv.filter((r) => r.s === "paid" && inNow(r.p ?? r.d)).reduce((a, r) => a + r.a, 0);
    const collectedPrev = inv.filter((r) => r.s === "paid" && inPrev(r.p ?? r.d)).reduce((a, r) => a + r.a, 0);
    const outstanding = inv.filter((r) => r.s === "unpaid").reduce((a, r) => a + r.a, 0);

    const active = classes.filter((c) => c.status !== "completed" && c.status !== "cancelled" && (!c.end || c.end >= today) && (!c.start || c.start <= today));
    const upcoming = classes.filter((c) => c.status !== "cancelled" && c.start && c.start > today);

    // Trend
    const b = buckets(from, today, gran);
    const idx = new Map(b.keys.map((k, i) => [k, i]));
    const zero = () => b.keys.map(() => 0);
    const add = (arr: number[], day: string | null, n = 1) => {
      if (!inNow(day)) return;
      const i = idx.get(bucketKey(day as string, gran));
      if (i !== undefined) arr[i] += n;
    };
    const tEnrol = zero();
    const tLeads = zero();
    const tCerts = zero();
    const tInvoiced = zero();
    const tCollected = zero();
    enrol.forEach((r) => add(tEnrol, r.d));
    if (course === null) facts.leads.forEach((r) => add(tLeads, r.d));
    certs.forEach((r) => add(tCerts, r.d));
    inv.forEach((r) => {
      add(tInvoiced, r.d, r.a);
      if (r.s === "paid") add(tCollected, r.p ?? r.d, r.a);
    });

    // Per course (the ranking ignores the course filter so it can be the filter)
    const title = new Map(facts.courses.map((c) => [c.id, c.title]));
    const perCourse = new Map<number, number>();
    facts.enrolments.filter((r) => r.s !== "withdrawn" && inNow(r.d)).forEach((r) => perCourse.set(r.c, (perCourse.get(r.c) ?? 0) + 1));
    const courseRows: BarRow[] = [...perCourse.entries()]
      .sort((a, z) => z[1] - a[1])
      .slice(0, 12)
      .map(([id, n]) => ({ key: String(id), label: title.get(id) ?? `Course ${id}`, value: n }));

    const contractRows: BarRow[] = ["draft", "sent", "signed", "void"].map((s) => ({
      key: s,
      label: { draft: "Draft", sent: "Sent, waiting for signature", signed: "Signed", void: "Void" }[s] as string,
      value: contracts.filter((r) => r.s === s && inNow(r.d)).length,
    }));

    const src = new Map<string, number>();
    facts.leads.filter((r) => inNow(r.d)).forEach((r) => src.set(r.src, (src.get(r.src) ?? 0) + 1));
    const leadRows: BarRow[] = [...src.entries()].sort((a, z) => z[1] - a[1]).slice(0, 8).map(([k, n]) => ({ key: k, label: k, value: n }));
    const leadsNow = course === null ? count(facts.leads, inNow) : null;

    return {
      from,
      labels: b.labels,
      keys: b.keys,
      kpis: {
        enrolNow,
        enrolChange: change(enrolNow, enrolPrev),
        active: active.length,
        upcoming: upcoming.length,
        attRate: pct(attended, attTotal),
        attTotal,
        cRate: pct(competent, examsNow.length),
        examsN: examsNow.length,
        fbAvg,
        fbN: fbNow.length,
        collected,
        collectedChange: change(collected, collectedPrev),
        outstanding,
        certs: count(certs, inNow),
        leadsNow,
      },
      trend: { enrol: tEnrol, leads: tLeads, certs: tCerts, invoiced: tInvoiced, collected: tCollected },
      attendance: [
        { key: "present", label: "Present", value: attBy("present"), color: CHART.green },
        { key: "late", label: "Late", value: attBy("late"), color: CHART.amber },
        { key: "excused", label: "Excused", value: attBy("excused"), color: CHART.slate },
        { key: "absent", label: "Absent", value: attBy("absent"), color: CHART.rose },
      ],
      results: [
        { key: "C", label: "Competent", value: competent, color: CHART.green },
        { key: "NYC", label: "Not yet competent", value: examsNow.length - competent, color: CHART.rose },
      ],
      courseRows,
      contractRows,
      leadRows,
      classList: [...active, ...upcoming].slice(0, 12),
      title,
    };
  }, [facts, period, course, gran]);

  const k = view.kpis;
  const periodLabel = PERIODS.find((p) => p.value === period)?.label ?? "";
  const courseTitle = course === null ? null : (view.title.get(course) ?? "Course");

  function exportCsv() {
    const head = ["Period", "Students enrolled", "Enquiries", "Certificates issued", ...(showFees ? ["Fees invoiced (SGD)", "Fees collected (SGD)"] : [])];
    const rows = view.labels.map((l, i) => [
      l,
      view.trend.enrol[i],
      view.trend.leads[i],
      view.trend.certs[i],
      ...(showFees ? [(view.trend.invoiced[i] / 100).toFixed(2), (view.trend.collected[i] / 100).toFixed(2)] : []),
    ]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `academy-analytics-${facts.today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="space-y-6">
      <div className="glass rounded-xl p-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-(--color-muted)">Period</span>
          <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="bo-select">
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm min-w-0">
          <span className="text-(--color-muted)">Course</span>
          <select value={course ?? ""} onChange={(e) => setCourse(e.target.value ? Number(e.target.value) : null)} className="bo-select max-w-[22rem]">
            <option value="">All courses</option>
            {facts.courses.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </label>
        {(course !== null || period !== "12") && (
          <button type="button" className="text-sm text-(--color-cyan) hover:underline min-h-9" onClick={() => { setCourse(null); setPeriod("12"); }}>
            Reset filters
          </button>
        )}
        <button type="button" onClick={exportCsv} className="portal-btn ml-auto px-4">
          Export CSV
        </button>
        <p className="basis-full text-xs text-(--color-muted)" aria-live="polite">
          Showing: {periodLabel}{courseTitle ? ` · ${courseTitle}` : " · all courses"} · as at {parse(facts.today).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </p>
      </div>

      <div className={`grid grid-cols-2 gap-4 ${showFees ? "lg:grid-cols-3" : "lg:grid-cols-5"}`}>
        <Kpi label="Students enrolled" value={k.enrolNow.toLocaleString("en-SG")} change={k.enrolChange} sub={k.leadsNow !== null ? `${k.leadsNow} enquiries` : undefined} />
        <Kpi label="Classes running" value={String(k.active)} sub={`${k.upcoming} upcoming`} />
        <Kpi label="Attendance rate" value={k.attRate === null ? "—" : `${k.attRate}%`} sub={k.attTotal ? `${k.attTotal.toLocaleString("en-SG")} marks` : "No attendance yet"} />
        <Kpi label="Competent rate" value={k.cRate === null ? "—" : `${k.cRate}%`} sub={k.examsN ? `${k.examsN} graded exams · ${k.certs} certificates` : "No graded exams yet"} />
        <Kpi label="Course feedback" value={k.fbAvg === null ? "—" : `${k.fbAvg.toFixed(1)} / 5`} sub={k.fbN ? `${k.fbN} responses` : "No responses yet"} />
        {showFees && <Kpi label="Fees collected" value={money(k.collected)} change={k.collectedChange} sub={`${money(k.outstanding)} outstanding`} />}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          wide
          title="Enrolments and enquiries"
          sub="Students given a class place, website enquiries and certificates issued"
          tools={<Segmented label="Group by" value={gran} onChange={setGran} options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }]} />}
        >
          <TrendChart
            labels={view.labels}
            summary={`Enrolments by ${gran}: ${view.trend.enrol.reduce((a, v) => a + v, 0)} in total over ${view.labels.length} ${gran}s.`}
            series={[
              { key: "enrol", label: "Students enrolled", color: CHART.blue, type: "bar" },
              { key: "leads", label: "Enquiries", color: CHART.green, type: "line" },
              { key: "certs", label: "Certificates issued", color: CHART.violet, type: "line" },
            ]}
            data={view.trend}
          />
        </Panel>

        {showFees && (
          <Panel wide title="Course fees" sub="Invoiced by issue date, collected by payment date">
            <TrendChart
              labels={view.labels}
              summary={`Fees invoiced ${money(view.trend.invoiced.reduce((a, v) => a + v, 0))}, collected ${money(view.trend.collected.reduce((a, v) => a + v, 0))}.`}
              series={[
                { key: "invoiced", label: "Invoiced", color: CHART.blue, type: "bar" },
                { key: "collected", label: "Collected", color: CHART.green, type: "bar" },
              ]}
              data={view.trend}
              format={moneyAxis}
            />
          </Panel>
        )}

        <Panel title="Enrolments by course" sub="Select a course to filter the whole dashboard">
          <HBarList
            rows={view.courseRows}
            color={CHART.blue}
            selected={course === null ? null : String(course)}
            onSelect={(key) => setCourse(course === Number(key) ? null : Number(key))}
            empty="No student was enrolled in this period."
          />
        </Panel>

        <Panel title="Attendance" sub="Every mark recorded for sessions in the period">
          <DonutChart slices={view.attendance} unit="marks" empty="No attendance was recorded in this period." />
        </Panel>

        <Panel title="Assessment results" sub="Graded exam submissions">
          <DonutChart slices={view.results} unit="graded" empty="No exam was graded in this period." />
        </Panel>

        <Panel title="Student contracts" sub="PEI-Student Contracts created in the period, by status">
          <HBarList rows={view.contractRows.filter((r) => r.value > 0)} color={CHART.violet} empty="No contract was created in this period." />
        </Panel>

        <Panel title="Where enquiries come from" sub="Website forms, by page">
          <HBarList rows={course === null ? view.leadRows : []} color={CHART.amber} empty={course === null ? "No enquiry in this period." : "Enquiries are not linked to a course."} />
        </Panel>

        <Panel title="Classes running and upcoming" tools={<Link href="/admin/classes" className="text-sm text-(--color-cyan) hover:underline">All classes →</Link>}>
          {view.classList.length === 0 ? (
            <p className="text-sm text-(--color-muted) py-6">No class is running or scheduled.</p>
          ) : (
            <ul className="divide-y divide-(--color-border)">
              {view.classList.map((c) => (
                <li key={c.id}>
                  <Link href={`/admin/classes/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-(--color-cyan)">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.title}</span>
                      <span className="block text-xs text-(--color-muted)">
                        {c.run} · {c.start ?? "no start date"}{c.end ? ` to ${c.end}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm tabular-nums">{c.students} students</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
