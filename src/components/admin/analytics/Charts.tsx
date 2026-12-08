"use client";

/**
 * Hand-drawn SVG charts for the analytics dashboard (no chart library, as in
 * the group's LMS). Colours are the `--chart-*` tokens from globals.css.
 */
import { useEffect, useRef, useState } from "react";

export const CHART = {
  blue: "var(--chart-1)",
  green: "var(--chart-2)",
  violet: "var(--chart-3)",
  amber: "var(--chart-4)",
  rose: "var(--chart-5)",
  slate: "var(--chart-6)",
} as const;

export type Series = { key: string; label: string; color: string; type: "bar" | "line" };

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Bars and lines over time buckets, with a hover tooltip and a clickable legend. */
export function TrendChart({
  labels,
  series,
  data,
  format = (v: number) => v.toLocaleString("en-SG"),
  height = 280,
  summary,
}: {
  labels: string[];
  series: Series[];
  data: Record<string, number[]>;
  format?: (v: number) => string;
  height?: number;
  /** Text alternative for screen readers. */
  summary: string;
}) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const shown = series.filter((s) => !off.includes(s.key));
  const bars = shown.filter((s) => s.type === "bar");
  const lines = shown.filter((s) => s.type === "line");

  const padL = 52;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const n = Math.max(1, labels.length);
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const band = plotW / n;
  const max = niceMax(Math.max(1, ...shown.flatMap((s) => data[s.key] ?? [])));
  const y = (v: number) => padT + plotH - (v / max) * plotH;
  const cx = (i: number) => padL + band * i + band / 2;
  const groupW = Math.min(band * 0.7, 46);
  const barW = bars.length ? groupW / bars.length : 0;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));

  return (
    <div>
      <div ref={ref} className="relative w-full select-none" style={{ height }} onMouseLeave={() => setHover(null)}>
        <svg width={width} height={height} role="img" aria-label={summary}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke="var(--color-border)" strokeWidth={1} />
              <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" fill="var(--color-muted)" fontSize={11}>
                {format(t)}
              </text>
            </g>
          ))}
          {hover !== null && <rect x={padL + band * hover} y={padT} width={band} height={plotH} fill="var(--ui-row-hover)" />}
          {bars.map((s, si) => (
            <g key={s.key}>
              {(data[s.key] ?? []).map((v, i) => (
                <rect
                  key={i}
                  x={cx(i) - groupW / 2 + si * barW}
                  y={y(v)}
                  width={Math.max(1, barW - (bars.length > 1 ? 2 : 0))}
                  height={Math.max(0, padT + plotH - y(v))}
                  rx={2}
                  fill={s.color}
                  opacity={hover === null || hover === i ? 0.95 : 0.55}
                />
              ))}
            </g>
          ))}
          {lines.map((s) => {
            const pts = (data[s.key] ?? []).map((v, i) => [cx(i), y(v)] as const);
            return (
              <g key={s.key}>
                <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={s.color} strokeWidth={2.25} strokeLinejoin="round" />
                {pts.map(([px, py], i) => (
                  <circle key={i} cx={px} cy={py} r={hover === i ? 4.5 : n > 40 ? 0 : 2.75} fill={s.color} />
                ))}
              </g>
            );
          })}
          <line x1={padL} x2={width - padR} y1={padT + plotH} y2={padT + plotH} stroke="var(--color-border)" />
          {labels.map((l, i) =>
            i % every === 0 ? (
              <text key={i} x={cx(i)} y={height - 8} textAnchor="middle" fill="var(--color-muted)" fontSize={11}>
                {l}
              </text>
            ) : null,
          )}
          {labels.map((_, i) => (
            <rect key={i} x={padL + band * i} y={padT} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
          ))}
        </svg>
        {hover !== null && (
          <div
            className="chart-tooltip"
            style={{ top: 4, left: cx(hover) + 182 > width ? Math.max(0, cx(hover) - 182) : cx(hover) + 12 }}
          >
            <div className="font-semibold mb-1">{labels[hover]}</div>
            {shown.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-1.5 text-(--color-muted)">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
                  {s.label}
                </span>
                <span className="font-semibold tabular-nums">{format((data[s.key] ?? [])[hover] ?? 0)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
        {series.map((s) => {
          const isOff = off.includes(s.key);
          return (
            <button
              key={s.key}
              type="button"
              aria-pressed={!isOff}
              onClick={() => setOff((o) => (isOff ? o.filter((k) => k !== s.key) : o.length + 1 < series.length ? [...o, s.key] : o))}
              className={`flex min-h-8 items-center gap-1.5 text-sm text-(--color-muted) hover:text-(--color-text) ${isOff ? "line-through opacity-50" : ""}`}
            >
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export type BarRow = { key: string; label: string; value: number; hint?: string };

/** Ranked horizontal bars. With `onSelect`, a row is a filter button. */
export function HBarList({
  rows,
  color,
  selected,
  onSelect,
  format = (v: number) => v.toLocaleString("en-SG"),
  empty = "Nothing recorded for this period.",
}: {
  rows: BarRow[];
  color: string;
  selected?: string | null;
  onSelect?: (key: string) => void;
  format?: (v: number) => string;
  empty?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-(--color-muted) py-6">{empty}</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => {
        const dim = selected != null && selected !== r.key;
        const inner = (
          <>
            <span className="block text-sm truncate text-left" title={r.label}>
              {r.label}
            </span>
            <span className="flex items-center gap-2">
              <span className="h-5 rounded-r" style={{ width: `${Math.max(2, (r.value / max) * 82)}%`, background: color, opacity: dim ? 0.35 : 0.95 }} />
              <span className="text-sm font-semibold tabular-nums">{format(r.value)}</span>
              {r.hint && <span className="text-xs text-(--color-muted)">{r.hint}</span>}
            </span>
          </>
        );
        return (
          <li key={r.key}>
            {onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(r.key)}
                aria-pressed={selected === r.key}
                className="block w-full rounded-md px-2 py-1 hover:bg-(--ui-row-hover) focus-visible:outline-2 focus-visible:outline-(--color-cyan)"
              >
                {inner}
              </button>
            ) : (
              <div className="px-2 py-1">{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export type Slice = { key: string; label: string; value: number; color: string };

/** Donut with the total (or the hovered slice's share) in the middle. */
export function DonutChart({ slices, unit, empty = "Nothing recorded for this period." }: { slices: Slice[]; unit: string; empty?: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total) return <p className="text-sm text-(--color-muted) py-6">{empty}</p>;
  const size = 180;
  const r = 68;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const active = slices.find((s) => s.key === hover);
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={slices.map((s) => `${s.label} ${s.value}`).join(", ")}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {slices
            .filter((s) => s.value > 0)
            .map((s) => {
              const len = (s.value / total) * c;
              const el = (
                <circle
                  key={s.key}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hover === s.key ? 34 : 28}
                  strokeDasharray={`${len} ${c - len}`}
                  strokeDashoffset={-acc}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                />
              );
              acc += len;
              return el;
            })}
        </g>
        <text x="50%" y="47%" textAnchor="middle" fontSize={26} fontWeight={700} fill="var(--color-text)">
          {active ? `${Math.round((active.value / total) * 100)}%` : total.toLocaleString("en-SG")}
        </text>
        <text x="50%" y="60%" textAnchor="middle" fontSize={11} fill="var(--color-muted)">
          {active ? active.label : unit}
        </text>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center gap-2" onMouseEnter={() => setHover(s.key)} onMouseLeave={() => setHover(null)}>
            <span className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color }} />
            <span className="text-(--color-muted)">{s.label}</span>
            <span className="font-semibold tabular-nums">{s.value.toLocaleString("en-SG")}</span>
            <span className="text-xs text-(--color-muted)">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
