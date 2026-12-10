import Image from "next/image";
import { HiAcademicCap, HiArrowUpRight, HiBriefcase, HiClipboardDocumentCheck, HiCog6Tooth, HiShieldCheck } from "react-icons/hi2";
import { Container } from "@/components/layout/Container";

const pathwayIcons = {
  leadership: HiBriefcase,
  governance: HiShieldCheck,
  engineering: HiCog6Tooth,
};

export type CareerPathway = {
  title: string;
  description: string;
  icon: keyof typeof pathwayIcons;
  roles: string[];
};

export type CourseTrainer = {
  name: string;
  qualification: string;
  conferredBy: string;
  appointment: string;
  programme: string;
  modules: string[];
  portraitUrl?: string;
  profileUrl?: string;
  linkedinUrl?: string;
  summary?: string;
  highlights?: string[];
};

function RoleList({ roles }: { roles: string[] }) {
  return (
    <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
      {roles.map((role) => (
        <li key={role} className="flex items-start gap-2.5 text-sm leading-relaxed font-semibold text-(--color-text)">
          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-(--color-cyan)" />
          <span>{role}</span>
        </li>
      ))}
    </ul>
  );
}

function TrainerProfile({ trainer }: { trainer: CourseTrainer }) {
  return (
    <article className="overflow-hidden rounded-xl border border-(--color-border) bg-(--color-bg-elevated) md:grid md:grid-cols-[1.05fr_1fr]">
      <div data-theme="dark" className="bg-(--color-bg-elevated) p-5 text-(--color-text) lg:p-6">
        <div className="flex flex-wrap items-center gap-4 sm:flex-nowrap">
          {trainer.portraitUrl ? (
            <Image
              src={trainer.portraitUrl}
              alt={`Portrait of ${trainer.name}`}
              width={128}
              height={128}
              className="aspect-square w-24 shrink-0 rounded-lg border border-white/20 object-cover sm:w-32"
            />
          ) : (
            <div aria-hidden className="grid size-16 shrink-0 place-items-center rounded-lg border border-white/20 bg-(--color-bg)">
              <HiAcademicCap className="size-8 text-(--color-cyan)" />
            </div>
          )}
          <div>
            <h3 className="font-display text-2xl leading-tight font-extrabold sm:text-3xl">{trainer.name}</h3>
            <p className="mt-2 text-sm leading-snug font-semibold text-(--color-cyan)">{trainer.qualification}</p>
            <p className="mt-1 text-sm text-(--color-muted)">{trainer.conferredBy}</p>
            <p className="mt-1.5 text-sm text-(--color-muted)">Appointment: {trainer.appointment}</p>
          </div>
        </div>
        {trainer.summary && <p className="mt-3.5 max-w-lg text-sm leading-relaxed text-(--color-muted)">{trainer.summary}</p>}
        {trainer.highlights && trainer.highlights.length > 0 && (
          <ul className="mt-3 grid max-w-lg gap-1.5">
            {trainer.highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm leading-relaxed text-(--color-text)">
                <HiShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-(--color-cyan)" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
        {(trainer.profileUrl || trainer.linkedinUrl) && (
          <div className="mt-2 flex flex-wrap gap-x-5">
            {trainer.profileUrl && (
              <a href={trainer.profileUrl} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-(--color-cyan) underline-offset-4 hover:underline">
                Academic Board profile <HiArrowUpRight className="size-3.5" aria-hidden />
              </a>
            )}
            {trainer.linkedinUrl && (
              <a href={trainer.linkedinUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-(--color-cyan) underline-offset-4 hover:underline">
                LinkedIn profile <HiArrowUpRight className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
        )}
      </div>
      <div className="p-5 lg:p-6">
        <h4 className="font-display text-lg font-bold">Modules taught</h4>
        <p className="mt-1 text-sm leading-relaxed text-(--color-muted)">{trainer.programme}</p>
        <ul className="mt-3 divide-y divide-(--color-border)">
          {trainer.modules.map((module) => (
            <li className="flex items-start gap-3 py-2 text-sm leading-relaxed font-semibold" key={module}>
              <HiClipboardDocumentCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-(--color-cyan)" />
              <span>{module}</span>
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

export function CourseCareersAndTrainers({
  roles,
  pathways,
  trainers,
}: {
  roles: string[];
  pathways?: CareerPathway[];
  trainers: CourseTrainer[];
}) {
  return (
    <>
      <section id="job-roles" aria-labelledby="course-job-roles" className="border-t border-(--color-border)">
        <Container width="default">
          <div className="overflow-hidden rounded-xl border border-(--color-border) bg-(--color-bg-elevated) lg:grid lg:grid-cols-[0.65fr_1.35fr]">
            <div className="border-b border-(--color-border) bg-(--color-bg-deeper) p-5 sm:p-6 lg:border-e lg:border-b-0">
              <HiBriefcase aria-hidden className="mb-3 size-9 text-(--color-cyan)" />
              <h2 id="course-job-roles" className="font-display text-[clamp(1.65rem,3vw,2.5rem)] leading-tight font-extrabold">Job roles</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-(--color-muted)">
                {pathways
                  ? "Use what you learn to lead AI security programmes, assess risk, or design safeguards for AI systems."
                  : "Explore roles where you can apply the skills covered in this programme."}
              </p>
            </div>
            {pathways ? (
              <div className="divide-y divide-(--color-border)">
                {pathways.map(({ title, description, icon, roles }) => {
                  const Icon = pathwayIcons[icon];
                  return (
                    <article key={title} className="grid grid-cols-[auto_1fr] gap-3 p-4 transition-colors hover:bg-(--color-bg) sm:gap-4 sm:px-6">
                      <span className="grid size-10 place-items-center rounded-lg bg-(--color-bg-deeper) text-(--color-cyan)">
                        <Icon aria-hidden className="size-5" />
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-bold">{title}</h3>
                        <p className="mt-0.5 text-sm leading-relaxed text-(--color-muted)">{description}</p>
                        <div className="mt-2"><RoleList roles={roles} /></div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 sm:p-6"><RoleList roles={roles} /></div>
            )}
          </div>
        </Container>
      </section>

      {trainers.length > 0 && (
        <section id="programme-trainers" aria-labelledby="course-trainers">
          <Container width="default">
            <h2 id="course-trainers" className="mb-3 font-display text-[clamp(1.65rem,3vw,2.5rem)] leading-tight font-extrabold">
              {trainers.length === 1 ? "Meet your teacher" : "Meet your teachers"}
            </h2>
            <div className="grid gap-3">
              {trainers.map((trainer) => <TrainerProfile key={trainer.name} trainer={trainer} />)}
            </div>
          </Container>
        </section>
      )}
    </>
  );
}
