'use client';
/**
 * Small, dependency-free charts following the dataviz method:
 * - single-series marks use the validated brand green (#2f7d4f light / #4fae78 dark)
 * - bars ≤ 24px thick, 4px rounded data-end, square at the baseline, values at the tip
 * - hairline recessive grid, text in text tokens (never the series colour)
 * - every chart has a hover/focus tooltip AND a table view, so nothing is hover-gated
 */
import { Table2, BarChart3 } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils';

const SERIES = 'var(--chart-series, #2f7d4f)';

function useTooltip() {
  const [tip, setTip] = React.useState<{ x: number; y: number; label: string; value: string } | null>(null);
  const node = tip ? (
    <div role="tooltip" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-pop" style={{ left: tip.x, top: tip.y - 8 }}>
      <div className="text-sm font-semibold text-ink">{tip.value}</div>
      <div className="text-ink-muted">{tip.label}</div>
    </div>
  ) : null;
  return { setTip, node };
}

/** Frame with title + chart/table toggle. */
export function ChartFrame({ title, subtitle, children, table, className }: { title: string; subtitle?: string; children: React.ReactNode; table: { headers: [string, string]; rows: [string, string][] }; className?: string }) {
  const [asTable, setAsTable] = React.useState(false);
  return (
    <figure className={cn('rounded-lg border border-line bg-white p-5', className)}>
      <figcaption className="mb-4 flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-ink">{title}</p>
          {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
        </div>
        <button type="button" onClick={() => setAsTable((v) => !v)} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 text-xs text-ink-muted hover:bg-sand-50" aria-pressed={asTable}>
          {asTable ? <BarChart3 className="size-3.5" aria-hidden /> : <Table2 className="size-3.5" aria-hidden />}
          {asTable ? 'Chart' : 'Table'}
        </button>
      </figcaption>
      {asTable ? (
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-1.5 font-medium">{table.headers[0]}</th><th className="py-1.5 text-right font-medium">{table.headers[1]}</th></tr></thead>
          <tbody>{table.rows.map(([a, b]) => <tr key={a} className="border-b border-line last:border-0"><td className="py-1.5">{a}</td><td className="py-1.5 text-right tabular-nums">{b}</td></tr>)}</tbody>
        </table>
      ) : (
        children
      )}
    </figure>
  );
}

/** Vertical columns, one series. */
export function ColumnChart({ data, format, height = 220, ariaLabel }: { data: { label: string; value: number }[]; format: (n: number) => string; height?: number; ariaLabel: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(480);
  React.useEffect(() => {
    const ro = new ResizeObserver(([e]) => e && setW(e.contentRect.width));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const { setTip, node } = useTooltip();
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const top = 22, bottom = 24, left = 44;
  const plotH = height - top - bottom;
  const band = (w - left) / Math.max(1, data.length);
  const barW = Math.min(24, band * 0.5);
  const ticks = [0, nice / 2, nice];
  return (
    <div ref={ref} className="relative">
      <svg width={w} height={height} role="img" aria-label={ariaLabel}>
        {ticks.map((tk) => {
          const y = top + plotH - (tk / nice) * plotH;
          return (
            <g key={tk}>
              <line x1={left} x2={w} y1={y} y2={y} stroke="#e2e8e3" strokeWidth={1} />
              <text x={left - 6} y={y + 4} textAnchor="end" className="fill-ink-muted text-[11px]">{compact(tk)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / nice) * plotH;
          const x = left + i * band + (band - barW) / 2;
          const y = top + plotH - h;
          const last = i === data.length - 1;
          return (
            <g key={d.label}>
              <path d={roundedTop(x, y, barW, h, 4)} fill={SERIES} />
              {/* larger hit target than the mark */}
              <rect x={left + i * band} y={top} width={band} height={plotH} fill="transparent" tabIndex={0} aria-label={`${d.label}: ${format(d.value)}`}
                onPointerMove={() => setTip({ x: x + barW / 2, y, label: d.label, value: format(d.value) })} onPointerLeave={() => setTip(null)}
                onFocus={() => setTip({ x: x + barW / 2, y, label: d.label, value: format(d.value) })} onBlur={() => setTip(null)} />
              {last && <text x={x + barW / 2} y={y - 6} textAnchor="middle" className="fill-ink text-[11px] font-semibold">{format(d.value)}</text>}
              <text x={x + barW / 2} y={height - 6} textAnchor="middle" className="fill-ink-muted text-[11px]">{d.label}</text>
            </g>
          );
        })}
      </svg>
      {node}
    </div>
  );
}

/** Horizontal bars with labels and values at the tip — good for ranked categories. */
export function BarList({ data, format = (n) => n.toLocaleString() }: { data: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const { setTip, node } = useTooltip();
  return (
    <div className="relative">
      <ul className="space-y-2">
        {data.map((d) => (
          <li key={d.label} className="grid grid-cols-[minmax(0,10rem)_1fr] items-center gap-3 text-sm">
            <span className="truncate text-ink-muted" title={d.label}>{d.label}</span>
            <span className="flex items-center gap-2"
              onPointerMove={(e) => { const r = (e.currentTarget.offsetParent as HTMLElement).getBoundingClientRect(); setTip({ x: e.clientX - r.left, y: e.clientY - r.top, label: d.label, value: format(d.value) }); }}
              onPointerLeave={() => setTip(null)}>
              <span className="block h-3 rounded-r-[4px]" style={{ width: `${Math.max(2, (d.value / max) * 85)}%`, background: SERIES }} aria-hidden />
              <span className="tabular-nums text-ink">{format(d.value)}</span>
            </span>
          </li>
        ))}
      </ul>
      {node}
    </div>
  );
}

/** Line + 10% area wash with a snapping crosshair. One series. */
export function LineChart({ data, height = 180, ariaLabel, format = (n) => String(n) }: { data: { label: string; value: number }[]; height?: number; ariaLabel: string; format?: (n: number) => string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(480);
  const [hover, setHover] = React.useState<number | null>(null);
  React.useEffect(() => {
    const ro = new ResizeObserver(([e]) => e && setW(e.contentRect.width));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const top = 12, bottom = 22, left = 32, right = 8;
  const nice = niceMax(Math.max(1, ...data.map((d) => d.value)));
  const plotH = height - top - bottom;
  const step = (w - left - right) / Math.max(1, data.length - 1);
  const pts = data.map((d, i) => [left + i * step, top + plotH - (d.value / nice) * plotH] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const area = `${line}L${left + (data.length - 1) * step},${top + plotH}L${left},${top + plotH}Z`;
  const h = hover !== null ? pts[hover] : null;
  return (
    <div ref={ref} className="relative">
      <svg width={w} height={height} role="img" aria-label={ariaLabel}
        onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round((e.clientX - r.left - left) / step); setHover(Math.max(0, Math.min(data.length - 1, i))); }}
        onPointerLeave={() => setHover(null)}>
        {[0, nice].map((tk) => { const y = top + plotH - (tk / nice) * plotH; return <g key={tk}><line x1={left} x2={w - right} y1={y} y2={y} stroke="#e2e8e3" /><text x={left - 6} y={y + 4} textAnchor="end" className="fill-ink-muted text-[11px]">{compact(tk)}</text></g>; })}
        <path d={area} fill={SERIES} opacity={0.1} />
        <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {data.length > 0 && <text x={left} y={height - 4} className="fill-ink-muted text-[11px]">{data[0]!.label}</text>}
        {data.length > 1 && <text x={w - right} y={height - 4} textAnchor="end" className="fill-ink-muted text-[11px]">{data[data.length - 1]!.label}</text>}
        {h && (
          <>
            <line x1={h[0]} x2={h[0]} y1={top} y2={top + plotH} stroke="#94a39a" strokeWidth={1} />
            <circle cx={h[0]} cy={h[1]} r={4} fill={SERIES} stroke="#fff" strokeWidth={2} />
          </>
        )}
      </svg>
      {h && hover !== null && (
        <div role="tooltip" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-pop" style={{ left: h[0], top: h[1] - 8 }}>
          <div className="text-sm font-semibold text-ink">{format(data[hover]!.value)}</div>
          <div className="text-ink-muted">{data[hover]!.label}</div>
        </div>
      )}
    </div>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function niceMax(n: number) {
  const p = 10 ** Math.floor(Math.log10(n));
  return Math.ceil(n / p) * p;
}
function compact(n: number) {
  return n >= 10_000 ? `${Math.round(n / 1000)}K` : n.toLocaleString();
}
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  const rr = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}
