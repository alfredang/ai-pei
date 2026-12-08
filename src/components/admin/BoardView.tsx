/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { BOARDS, getBoardMembersOf, type BoardKey } from "@/lib/boards";

/** One board for the Principal: what it does and who sits on it. */
export async function BoardView({ board }: { board: BoardKey }) {
  const info = BOARDS.find((b) => b.key === board)!;
  const members = await getBoardMembersOf(board);

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <h2 className="text-2xl font-bold font-display">{info.name}</h2>
        <p className="text-sm text-(--color-muted) mt-1">{info.lead}</p>
      </div>

      <section className="glass p-6">
        <h3 className="kicker mb-3">Duties</h3>
        <ul className="space-y-2 list-disc pl-5 text-sm">
          {info.duties.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="text-lg font-semibold">
            {info.name} members <span className="text-(--color-muted) font-normal">({members.length})</span>
          </h3>
          <div className="flex gap-4 text-sm">
            <Link href="/admin/company/boards" className="text-(--color-cyan) hover:underline">
              Edit members
            </Link>
            <Link href="/admin/company/minutes" className="text-(--color-cyan) hover:underline">
              Board minutes
            </Link>
          </div>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {members.map((m) => (
            <li key={m.name} className="glass p-5 flex gap-4">
              {m.photoUrl ? (
                <img src={m.photoUrl} alt="" className="w-16 h-16 rounded-full object-cover shrink-0" />
              ) : (
                <div className="w-16 h-16 rounded-full shrink-0 grid place-items-center border border-(--color-border) text-xs text-(--color-muted)">
                  No photo
                </div>
              )}
              <div className="min-w-0">
                <p className="font-semibold">{m.name}</p>
                {m.role && <p className="text-xs text-(--color-cyan) mt-0.5">{m.role}</p>}
                {m.credentials && <p className="text-sm text-(--color-muted) mt-1">{m.credentials}</p>}
                {m.summary && <p className="text-sm mt-2">{m.summary}</p>}
                {m.linkedinUrl && (
                  <a href={m.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-(--color-cyan) hover:underline mt-2 inline-block">
                    LinkedIn profile ↗
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
