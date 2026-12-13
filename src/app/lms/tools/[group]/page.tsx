import Link from "next/link";
import { notFound } from "next/navigation";
import { HiArrowTopRightOnSquare } from "react-icons/hi2";
import { requirePortalUser } from "@/lib/lms";
import { toolGroup } from "@/lib/portal-tools";
import { TOOL_ICONS } from "@/components/portal/tool-icons";

export async function generateMetadata({ params }: { params: Promise<{ group: string }> }) {
  const g = toolGroup((await params).group);
  return { title: g?.label ?? "Tools" };
}

/** A tools group's card page, as ai-lms-tms's tools pages: every card opens its tool in a new tab. */
export default async function ToolGroupPage({ params }: { params: Promise<{ group: string }> }) {
  const { group } = await params;
  await requirePortalUser(`/lms/tools/${group}`);
  const g = toolGroup(group);
  if (!g) notFound();

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/lms/tools" className="text-sm text-(--color-muted) hover:text-(--color-text)">
          ← All tools
        </Link>
        <h1 className="page-title">{g.label}</h1>
      </div>
      {"items" in g ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {g.items.map((t) => {
            const Icon = TOOL_ICONS[t.icon];
            return (
              <li key={t.href + t.label}>
                <a href={t.href} target="_blank" rel="noopener noreferrer" className="portal-panel tool-card">
                  <span className="tool-card-icon" aria-hidden>
                    <Icon className="w-6 h-6" />
                  </span>
                  <span className="font-semibold text-lg">{t.label}</span>
                  {t.description && <span className="text-sm text-(--color-muted)">{t.description}</span>}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {g.groups.map((c) => (
            <section key={c.category} className="portal-panel p-5 grid gap-3 content-start">
              <div>
                <h2 className="font-semibold text-lg">{c.category}</h2>
                {c.description && <p className="text-sm text-(--color-muted)">{c.description}</p>}
              </div>
              <ul className="flex flex-wrap gap-2">
                {c.items.map((t) => (
                  <li key={t.href + t.label}>
                    <a href={t.href} target="_blank" rel="noopener noreferrer" className="portal-btn-ghost inline-flex items-center gap-1.5">
                      {t.label}
                      <HiArrowTopRightOnSquare className="w-3.5 h-3.5" aria-hidden />
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
