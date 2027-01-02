/** Status as coloured text with a symbol (never a chip, never colour alone). */

const CLASS: Record<string, [string, string]> = {
  scheduled: ["○ Scheduled", "status-warn"],
  confirmed: ["✓ Confirmed", "status-ok"],
  ongoing: ["● Ongoing", "status-ok"],
  completed: ["✓ Completed", "status-muted"],
  cancelled: ["✕ Cancelled", "status-bad"],
};

const MEMBER: Record<string, [string, string]> = {
  enrolled: ["✓ Enrolled", "status-ok"],
  pending: ["… Pending", "status-warn"],
  withdrawn: ["✕ Withdrawn", "status-bad"],
  completed: ["✓ Completed", "status-muted"],
  walkin: ["◇ Walk-in", "status-info"],
};

const ATTENDANCE: Record<string, [string, string]> = {
  present: ["✓ Present", "status-ok"],
  late: ["◔ Late", "status-warn"],
  absent: ["✕ Absent", "status-bad"],
  excused: ["– Excused", "status-muted"],
};

const RESULT: Record<string, [string, string]> = {
  C: ["✓ Competent (C)", "status-ok"],
  NYC: ["✕ Not yet competent (NYC)", "status-bad"],
};

function Text({ map, value }: { map: Record<string, [string, string]>; value: string | null | undefined }) {
  const [label, cls] = (value && map[value]) || [value ?? "—", "status-muted"];
  return <span className={`status-text ${cls}`}>{label}</span>;
}

export const ClassStatus = ({ status }: { status: string }) => <Text map={CLASS} value={status} />;
export const MemberStatus = ({ status }: { status: string }) => <Text map={MEMBER} value={status} />;
export const AttendanceStatus = ({ status }: { status: string | null }) => <Text map={ATTENDANCE} value={status} />;
export const ExamResult = ({ result }: { result: string | null }) =>
  result ? <Text map={RESULT} value={result} /> : <span className="status-text status-warn">… Awaiting grade</span>;
