import { SignaturePad } from "@/components/portal/SignaturePad";

/** The acknowledgements, name and signature under a released contract (LMS page and private link). */
export function ContractSignForm({ action, error, defaultName }: { action: (formData: FormData) => Promise<void>; error?: string; defaultName: string }) {
  return (
    <form id="sign" action={action} className="portal-panel p-5 grid gap-4 max-w-2xl mx-auto w-full print:hidden">
      <div>
        <h2 className="font-display text-lg font-semibold">Sign the contract</h2>
        <p className="text-sm text-(--color-muted)">Your signature is placed on the contract and on the Form 12 Advisory Note, dated today.</p>
      </div>
      {error && <p className="status-text status-bad">{error}</p>}
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" name="form12" required className="mt-1 w-5 h-5 accent-[#047857]" />
        <span>I have read and understood the Advisory Note to Students (Form 12), and the academy has explained it to me.</span>
      </label>
      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" name="agree" required className="mt-1 w-5 h-5 accent-[#047857]" />
        <span>I have read the PEI-Student Contract and its Schedules A to E, and I agree to its terms.</span>
      </label>
      <div>
        <label htmlFor="signedName" className="portal-label">Full name (as in NRIC, FIN or passport)</label>
        <input id="signedName" name="signedName" required minLength={2} maxLength={255} defaultValue={defaultName} className="portal-input" />
      </div>
      <SignaturePad submitLabel="Sign the contract" />
    </form>
  );
}
