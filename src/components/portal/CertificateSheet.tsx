import { FINAL } from "@/lib/certificates";

const SERIF = { fontFamily: 'Georgia, "Times New Roman", serif' } as const;
const NAVY = "#0b4f71";

export type CertificateData = {
  certNo: string;
  moduleId: number;
  title: string;
  issuedAt: Date;
  courseTitle: string;
  holder: string;
};

/** One certificate in the academy's design (sample: Advanced Certificate in Cyber Security), letter landscape. */
export function CertificateSheet({
  cert,
  brandName,
  signer,
}: {
  cert: CertificateData;
  brandName: string;
  signer: { name: string; title: string; signatureUrl: string };
}) {
  const row = { c: cert, courseTitle: cert.courseTitle, holder: cert.holder };
  const brand = { fullName: brandName };
  const isFinal = row.c.moduleId === FINAL;
  // "Module 1: CompTIA Security+" → "CompTIA Security+" on the certificate itself.
  const award = (row.c.title || row.courseTitle).replace(/^module\s*\d+\s*[:\-–]\s*/i, "");
  const issued = row.c.issuedAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Singapore" });
  // "Advanced Certificate in Cyber Security" → two lines, as on the sample.
  const split = /^(advanced certificate)\s+(in\s+.+)$/i.exec(award);

  return (
    <article
      className="relative mx-auto w-full max-w-[1100px] aspect-[11/8.5] overflow-hidden bg-[#fff] text-[#1f2a33] shadow-lg print:shadow-none print:max-w-none print:w-[11in] print:h-[8.5in]"
      style={SERIF}
      aria-label={`Certificate ${row.c.certNo}`}
    >
      {/* Header band */}
      <div className="absolute inset-x-0 top-0 h-[11%] flex items-center justify-end pr-[3%]" style={{ background: NAVY }}>
        <span className="text-[#fff] text-[clamp(1rem,3.2vw,2.3rem)]">{brand.fullName}</span>
      </div>

      {/* Frame lines */}
      <div className="absolute left-[5.5%] top-[11%] bottom-[13%] w-[1.2%] border-x-2 border-[#1f2a33]" aria-hidden />
      <div className="absolute left-[5.5%] right-0 bottom-[13%] h-[1.2%] border-y-2 border-[#1f2a33]" aria-hidden />
      <div className="absolute left-0 w-[59%] top-[29.5%] border-t-2 border-[#1f2a33]" aria-hidden />
      <div className="absolute left-[60.5%] top-[32%] bottom-0 border-l-[3px] border-[#1f2a33]" aria-hidden />

      {/* Left: holder and award */}
      <div className="absolute left-[9.5%] top-[17%] right-[42%]">
        <div className="font-bold uppercase tracking-tight text-[clamp(1.1rem,3.4vw,2.5rem)] leading-none text-[#3b4650]">{row.holder}</div>
      </div>
      <div className="absolute left-[9.5%] right-[42%] top-[33%] text-center text-[clamp(.75rem,1.7vw,1.25rem)] leading-snug text-[#3b4650]">
        {isFinal ? "is hereby awarded the" : "has successfully completed the module"}
      </div>
      <div className="absolute left-[7%] right-[42%] top-[50%] text-center font-bold text-[clamp(1.05rem,3vw,2.3rem)] leading-tight">
        {split ? (
          <>
            <div className="capitalize">{split[1]}</div>
            <div>{split[2]}</div>
          </>
        ) : (
          <div>{award}</div>
        )}
        {!isFinal && (
          <div className="mt-[3%] font-normal text-[clamp(.7rem,1.5vw,1.1rem)] text-[#3b4650]">of the {row.courseTitle}</div>
        )}
      </div>

      {/* Right: emblem, ID, date, signature */}
      <div className="absolute left-[63%] top-[27%] w-[16%] aspect-square rounded-full flex items-center justify-center" style={{ background: NAVY }} aria-hidden>
        <span className="text-[#fff] font-bold text-[clamp(2rem,7vw,5.5rem)] leading-none" style={{ fontFamily: "Arial, sans-serif" }}>T</span>
      </div>
      <div className="absolute left-[65%] top-[52%] text-[#1f2a33]" style={{ fontFamily: "Arial, sans-serif" }}>
        <div className="font-bold text-[clamp(.65rem,1.4vw,1.05rem)]">{row.c.certNo}</div>
        <div className="text-[clamp(.4rem,.8vw,.62rem)] text-[#c0392b] uppercase">Certificate No.</div>
        <div className="mt-[.4em] font-bold text-[clamp(.65rem,1.4vw,1.05rem)]">{issued}</div>
        <div className="text-[clamp(.4rem,.8vw,.62rem)] text-[#c0392b] uppercase">Certification Date</div>
      </div>
      <div className="absolute left-[63.5%] top-[66%] w-[26%] text-center">
        {signer.signatureUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={signer.signatureUrl} alt={`Signature of ${signer.name}`} className="mx-auto h-[clamp(2rem,6vw,4.2rem)] w-auto object-contain" />
        ) : (
          <div className="h-[clamp(2rem,6vw,4.2rem)]" />
        )}
        <div className="text-[clamp(.45rem,.95vw,.75rem)] text-[#c0392b]">
          {signer.name ? `${signer.name}, ${signer.title}` : signer.title}
        </div>
      </div>
    </article>
  );
}
