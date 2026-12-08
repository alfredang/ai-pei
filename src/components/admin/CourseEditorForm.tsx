"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FUNDING_OPTIONS, fundingColor } from "@/lib/funding";

export type CourseModuleData = {
  /** The stored module's id; absent on a module added in the form. */
  id?: number;
  title: string;
  kind: string; // "" | "foundation" | "elective"
  details: string;
  sessions: string;
  duration: string;
  registrationLink: string;
};

export type CourseFormData = {
  id: number;
  title: string;
  slug: string;
  courseCode: string;
  gobusinessApplicationRef: string;
  status: "draft" | "published" | "archived";
  summary: string;
  certificate: string;
  overview: string;
  outcomes: string;
  whoShouldEnroll: string;
  assessment: string;
  priceExclGst: string;
  priceInclGst: string;
  fundingTags: string[];
  brochureUrl: string;
  heroImage: string;
  seoTitle: string;
  seoDescription: string;
  metaTitle: string;
  metaDescription: string;
  metaKeywords: string; // comma-separated
  modules: CourseModuleData[];
};

export function emptyModule(): CourseModuleData {
  return {
    title: "",
    kind: "",
    details: "",
    sessions: "",
    duration: "",
    registrationLink: "",
  };
}

type LiveSeo = { title: string; description: string; keywords: string };

type Props = {
  initial: CourseFormData;
  /** `moduleIds`: the saved modules' ids, in order (blank rows are not saved). */
  save: (data: CourseFormData) => Promise<{ slug: string; moduleIds?: number[] }>;
  /** What the public page shows when the SEO meta fields are empty. */
  liveSeo?: LiveSeo;
};

const COVER_STYLES = [
  { key: "matrix", label: "Matrix green" },
  { key: "mint", label: "Mint light" },
  { key: "midnight", label: "Midnight blue" },
] as const;

const inputCls =
  "w-full px-3 py-2 bg-white/5 border border-white/10 rounded focus:outline-none focus:border-(--color-cyan) text-sm";
const labelCls = "text-xs uppercase tracking-wide text-(--color-muted)";

export function CourseEditorForm({ initial, save, liveSeo }: Props) {
  const router = useRouter();
  const [data, setData] = useState<CourseFormData>(initial);
  const [pending, startTransition] = useTransition();
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  function update<K extends keyof CourseFormData>(key: K, value: CourseFormData[K]) {
    setData((d) => ({ ...d, [key]: value }));
  }

  function updateModule(i: number, patch: Partial<CourseModuleData>) {
    setData((d) => ({
      ...d,
      modules: d.modules.map((m, idx) => (idx === i ? { ...m, ...patch } : m)),
    }));
  }

  function addModule() {
    setData((d) => ({ ...d, modules: [...d.modules, emptyModule()] }));
  }

  function removeModule(i: number) {
    setData((d) => ({ ...d, modules: d.modules.filter((_, idx) => idx !== i) }));
  }

  function moveModule(i: number, dir: -1 | 1) {
    setData((d) => {
      const next = [...d.modules];
      const j = i + dir;
      if (j < 0 || j >= next.length) return d;
      [next[i], next[j]] = [next[j], next[i]];
      return { ...d, modules: next };
    });
  }

  function toggleFunding(tag: string) {
    setData((d) => ({
      ...d,
      fundingTags: d.fundingTags.includes(tag)
        ? d.fundingTags.filter((t) => t !== tag)
        : [...d.fundingTags, tag],
    }));
  }

  function submit() {
    startTransition(async () => {
      const res = await save(data);
      setSavedAt(new Date());
      // Give modules added in this save their ids, so the next save updates
      // them instead of adding them again.
      const ids = res?.moduleIds;
      if (ids) {
        setData((d) => ({
          ...d,
          modules: d.modules
            .filter((m) => m.title.trim() || m.details.trim())
            .map((m, i) => ({ ...m, id: ids[i] })),
        }));
      }
      // Slug may have been normalised/changed server-side — keep the URL in sync
      // and reflect the freshly-saved data.
      if (res?.slug) {
        if (res.slug !== data.slug) {
          setData((d) => ({ ...d, slug: res.slug }));
          router.replace(`/admin/courses/${res.slug}/edit`);
        } else {
          router.refresh();
        }
      }
    });
  }

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      {/* Main column */}
      <div className="lg:col-span-2 space-y-4">
        <div>
          <label className={labelCls}>Course title</label>
          <input
            value={data.title}
            onChange={(e) => update("title", e.target.value)}
            className="w-full px-3 py-2 text-2xl font-bold bg-white/5 border border-white/10 rounded focus:outline-none focus:border-(--color-cyan)"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Slug</label>
            <input
              value={data.slug}
              onChange={(e) => update("slug", e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="course-code" className={labelCls}>Course code</label>
            <input
              id="course-code"
              value={data.courseCode}
              onChange={(e) => update("courseCode", e.target.value)}
              placeholder="TGS-2025060519"
              className={`${inputCls} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="gobusiness-application-ref" className={labelCls}>GoBusiness application reference</label>
            <input
              id="gobusiness-application-ref"
              value={data.gobusinessApplicationRef}
              onChange={(e) => update("gobusinessApplicationRef", e.target.value)}
              maxLength={64}
              aria-describedby="gobusiness-application-ref-help"
              className={`${inputCls} font-mono`}
            />
            <p id="gobusiness-application-ref-help" className="mt-1 text-xs text-(--color-muted)">Staff use only</p>
          </div>
        </div>

        <div>
          <label className={labelCls}>Summary (shown on listing cards)</label>
          <textarea
            value={data.summary}
            onChange={(e) => update("summary", e.target.value)}
            rows={2}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Course overview — “What’s This Course About”</label>
          <textarea
            value={data.overview}
            onChange={(e) => update("overview", e.target.value)}
            rows={8}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Program outcomes (one per line)</label>
          <textarea
            value={data.outcomes}
            onChange={(e) => update("outcomes", e.target.value)}
            rows={5}
            placeholder={"Develop a solid foundation in IT support…\nAcquire job-ready cybersecurity skills…"}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Who should enroll (one per line)</label>
          <textarea
            value={data.whoShouldEnroll}
            onChange={(e) => update("whoShouldEnroll", e.target.value)}
            rows={4}
            placeholder={"Aspiring cybersecurity professionals\nCareer switchers…"}
            className={inputCls}
          />
        </div>

        {/* Modules */}
        <div id="modules" className="scroll-mt-24 glass rounded-xl p-4 space-y-4 border border-(--color-cyan)/20">
          <div className="flex items-center justify-between">
            <h3 className="font-bold">Modules</h3>
            <button
              type="button"
              onClick={addModule}
              className="px-3 py-1.5 text-xs rounded bg-(--color-cyan)/20 border border-(--color-cyan)/40 hover:bg-(--color-cyan)/30"
            >
              + Add module
            </button>
          </div>

          {data.modules.length === 0 && (
            <p className="text-sm text-(--color-muted)">No modules yet. Click “+ Add module”.</p>
          )}

          {data.modules.map((m, i) => (
            <div
              key={i}
              className="rounded-lg border border-white/10 bg-white/5 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-(--color-muted)">Module {i + 1}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveModule(i, -1)}
                    disabled={i === 0}
                    className="px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-xs disabled:opacity-30"
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => moveModule(i, 1)}
                    disabled={i === data.modules.length - 1}
                    className="px-2 py-1 rounded border border-white/10 hover:bg-white/10 text-xs disabled:opacity-30"
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removeModule(i)}
                    className="px-2 py-1 rounded border border-red-500/30 text-red-400 hover:bg-red-500/10 text-xs"
                    title="Remove module"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-[1fr_auto] gap-3">
                <div>
                  <label className={labelCls}>Module title</label>
                  <input
                    value={m.title}
                    onChange={(e) => updateModule(i, { title: e.target.value })}
                    placeholder="CompTIA Security+"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Type</label>
                  <select
                    value={m.kind}
                    onChange={(e) => updateModule(i, { kind: e.target.value })}
                    className={inputCls}
                  >
                    <option value="" className="bg-(--color-bg-elevated) text-white">
                      —
                    </option>
                    <option value="foundation" className="bg-(--color-bg-elevated) text-white">
                      Foundation
                    </option>
                    <option value="elective" className="bg-(--color-bg-elevated) text-white">
                      Elective
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className={labelCls}>Details</label>
                <textarea
                  value={m.details}
                  onChange={(e) => updateModule(i, { details: e.target.value })}
                  rows={3}
                  className={inputCls}
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Sessions</label>
                  <input
                    value={m.sessions}
                    onChange={(e) => updateModule(i, { sessions: e.target.value })}
                    placeholder="3 sessions"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Duration</label>
                  <input
                    value={m.duration}
                    onChange={(e) => updateModule(i, { duration: e.target.value })}
                    placeholder="16 hours / 2 days"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className={labelCls}>Registration link (optional)</label>
                <input
                  value={m.registrationLink}
                  onChange={(e) => updateModule(i, { registrationLink: e.target.value })}
                  placeholder="https://…"
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Sidebar */}
      <aside className="space-y-4">
        <div className="glass rounded-xl p-4 space-y-3">
          <h3 className="font-bold">Publish</h3>
          <label className="block">
            <span className="text-xs text-(--color-muted)">Status</span>
            <select
              value={data.status}
              onChange={(e) =>
                update("status", e.target.value as CourseFormData["status"])
              }
              className="w-full mt-1 px-3 py-2 bg-white/5 border border-white/10 rounded"
            >
              <option value="draft" className="bg-(--color-bg-elevated) text-white">
                Draft
              </option>
              <option value="published" className="bg-(--color-bg-elevated) text-white">
                Published
              </option>
              <option value="archived" className="bg-(--color-bg-elevated) text-white">
                Archived
              </option>
            </select>
          </label>
          <button
            onClick={submit}
            disabled={pending}
            className="admin-btn w-full disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save"}
          </button>
          {savedAt && (
            <p className="text-xs text-neon-cyan">Saved {savedAt.toLocaleTimeString()}</p>
          )}
        </div>

        <div className="glass rounded-xl p-4 space-y-3">
          <h3 className="font-bold text-sm">Pricing & funding</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Fee (excl. GST)</label>
              <input
                value={data.priceExclGst}
                onChange={(e) => update("priceExclGst", e.target.value)}
                placeholder="$9,000.00"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Fee (incl. GST)</label>
              <input
                value={data.priceInclGst}
                onChange={(e) => update("priceInclGst", e.target.value)}
                placeholder="$9,810.00"
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className={labelCls}>Assessment</label>
            <input
              value={data.assessment}
              onChange={(e) => update("assessment", e.target.value)}
              placeholder="Written Exam, Practical Exam (2 hrs)"
              className={inputCls}
            />
          </div>
          <div>
            <span className={labelCls}>Funding schemes</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {FUNDING_OPTIONS.map((tag) => {
                const on = data.fundingTags.includes(tag);
                const color = fundingColor(tag);
                return (
                  <button
                    type="button"
                    key={tag}
                    onClick={() => toggleFunding(tag)}
                    style={
                      on
                        ? { backgroundColor: color, borderColor: color, color: "#fff" }
                        : { borderColor: color, color: "var(--color-text)" }
                    }
                    className="px-2.5 py-1 rounded-full text-xs font-medium border transition hover:opacity-90"
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className={labelCls}>Brochure URL (optional)</label>
            <input
              value={data.brochureUrl}
              onChange={(e) => update("brochureUrl", e.target.value)}
              placeholder="https://…"
              className={`${inputCls} font-mono`}
            />
          </div>
        </div>

        <div className="glass rounded-xl p-4 space-y-3">
          <h3 className="font-bold text-sm">Certificate</h3>
          <textarea
            value={data.certificate}
            onChange={(e) => update("certificate", e.target.value)}
            rows={4}
            placeholder="Certificate of Completion from Tertiary Infotech…"
            className={inputCls}
          />
        </div>

        <SeoMetaSection data={data} update={update} liveSeo={liveSeo} />
        <CourseImageSection data={data} update={update} saved={initial.id > 0} savedSlug={initial.slug} />
      </aside>
    </div>
  );
}

type Update = <K extends keyof CourseFormData>(key: K, value: CourseFormData[K]) => void;

function Counter({ n, max }: { n: number; max: number }) {
  return <span className={`text-xs ${n > max ? "text-amber-400" : "text-(--color-muted)"}`}>{n}/{max}</span>;
}

/** Title, description and keywords for search engines and link previews. */
function SeoMetaSection({ data, update, liveSeo }: { data: CourseFormData; update: Update; liveSeo?: LiveSeo }) {
  const kwCount = data.metaKeywords.split(",").map((k) => k.trim()).filter(Boolean).length;
  return (
    <div className="glass rounded-xl p-4 space-y-3">
      <div>
        <h3 className="font-bold text-sm">SEO meta</h3>
        <p className="text-xs text-(--color-muted) mt-1">
          Leave a field empty to keep what the page uses now (shown in grey). The site adds &ldquo;| Tertiary Infotech Academy&rdquo; to the title.
        </p>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="meta-title" className={labelCls}>Meta title</label>
          <Counter n={data.metaTitle.length} max={60} />
        </div>
        <input
          id="meta-title"
          value={data.metaTitle}
          onChange={(e) => update("metaTitle", e.target.value)}
          placeholder={liveSeo?.title ?? "Advanced Certificate in … in Singapore"}
          maxLength={255}
          className={inputCls}
        />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="meta-description" className={labelCls}>Meta description</label>
          <Counter n={data.metaDescription.length} max={160} />
        </div>
        <textarea
          id="meta-description"
          value={data.metaDescription}
          onChange={(e) => update("metaDescription", e.target.value)}
          placeholder={liveSeo?.description || "One or two sentences that sell the course in search results."}
          rows={4}
          className={inputCls}
        />
      </div>
      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="meta-keywords" className={labelCls}>Meta keywords</label>
          <span className="text-xs text-(--color-muted)">{kwCount} keyword{kwCount === 1 ? "" : "s"}</span>
        </div>
        <textarea
          id="meta-keywords"
          value={data.metaKeywords}
          onChange={(e) => update("metaKeywords", e.target.value)}
          placeholder={liveSeo?.keywords || "advanced certificate in cyber security, cyber security course Singapore, …"}
          rows={3}
          className={inputCls}
        />
        <p className="text-xs text-(--color-muted) mt-1">Separate keywords with commas. Lead with the main search phrase.</p>
      </div>
      <div className="rounded border border-white/10 bg-white/5 p-3 text-sm">
        <div className="text-xs uppercase tracking-wide text-(--color-muted) mb-1">Search preview</div>
        <div className="text-(--color-cyan) font-semibold truncate">{(data.metaTitle || liveSeo?.title || data.title) + " | Tertiary Infotech Academy"}</div>
        <div className="text-xs text-emerald-300 truncate">www.tertiaryinfotech.edu.sg › courses › {data.slug || "…"}</div>
        <div className="text-xs text-(--color-muted) line-clamp-2">{data.metaDescription || liveSeo?.description || data.summary}</div>
      </div>
    </div>
  );
}

/** Course image: generate a branded cover (1200 × 630) or paste an image URL. */
function CourseImageSection({ data, update, saved, savedSlug }: { data: CourseFormData; update: Update; saved: boolean; savedSlug: string }) {
  const [style, setStyle] = useState<(typeof COVER_STYLES)[number]["key"]>("matrix");
  const [nonce, setNonce] = useState(0);
  const preview = `/api/course-cover/${encodeURIComponent(savedSlug)}?style=${style}${nonce ? `&v=${nonce}` : ""}`;
  return (
    <div className="glass rounded-xl p-4 space-y-3">
      <div>
        <h3 className="font-bold text-sm">Course image</h3>
        <p className="text-xs text-(--color-muted) mt-1">Used for link previews (social media, WhatsApp) and course cards.</p>
      </div>
      {data.heroImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={data.heroImage} alt="Current course image" className="w-full rounded border border-white/10" />
      )}
      <div>
        <label htmlFor="hero-image" className={labelCls}>Image URL</label>
        <input
          id="hero-image"
          value={data.heroImage}
          onChange={(e) => update("heroImage", e.target.value)}
          placeholder="https://… or generate one below"
          className={`${inputCls} font-mono`}
        />
      </div>
      <div className="border-t border-white/10 pt-3 space-y-2">
        <div className="font-semibold text-sm">Image generator</div>
        {!saved ? (
          <p className="text-xs text-(--color-muted)">Save the course first, then generate its image here.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Image style">
              {COVER_STYLES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="radio"
                  aria-checked={style === s.key}
                  onClick={() => setStyle(s.key)}
                  className={`px-2.5 py-1 rounded-full text-xs border ${style === s.key ? "border-(--color-cyan) text-(--color-cyan)" : "border-white/15 text-(--color-text) hover:bg-white/10"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Generated course image preview" className="w-full aspect-[1200/630] rounded border border-white/10 bg-white/5" />
            <p className="text-xs text-(--color-muted)">Uses the saved title and course code. Save first if you changed them, then refresh.</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => update("heroImage", `/api/course-cover/${encodeURIComponent(savedSlug)}?style=${style}&v=${Date.now().toString(36)}`)}
                className="px-3 py-1.5 rounded bg-neon-blue/30 border border-neon-blue/50 hover:bg-neon-blue/40 text-xs font-medium"
              >
                Use this image
              </button>
              <button type="button" onClick={() => setNonce(Date.now())} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/10 text-xs">
                Refresh
              </button>
              <a href={`${preview}&download=1`} className="px-3 py-1.5 rounded border border-white/10 hover:bg-white/10 text-xs">
                Download PNG
              </a>
            </div>
            <p className="text-xs text-(--color-muted)">&ldquo;Use this image&rdquo; fills the URL above; click Save to apply it.</p>
          </>
        )}
      </div>
    </div>
  );
}
