import { fmtAxisMoney, fmtMoney } from '../engine/util';

export interface Series {
  name: string;
  color: string;
  dash?: string;
  points: { x: number; y: number }[];
}

function niceRange(min: number, max: number) {
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const span = max - min;
  const step = Math.pow(10, Math.floor(Math.log10(span / 4)));
  const mult = [1, 2, 2.5, 5, 10].find((m) => span / (step * m) <= 5) ?? 10;
  const s = step * mult;
  return { lo: Math.floor(min / s) * s, hi: Math.ceil(max / s) * s, step: s };
}

/** Линейный график денег. Серии различаются цветом и типом линии/маркера. */
export function LineChart({
  series,
  xMax,
  title,
  xLabel = (x: number) => (x === 0 ? 'Старт' : `М${x}`),
  tickEvery = 1,
}: {
  series: Series[];
  xMax: number;
  title: string;
  xLabel?: (x: number) => string;
  tickEvery?: number;
}) {
  const isTick = (x: number) => x % tickEvery === 0;
  const W = 640;
  const H = 260;
  const P = { l: 70, r: 16, t: 16, b: 34 };
  const ys = series.flatMap((s) => s.points.map((p) => p.y));
  // Линейный график: ось подстраивается под данные (ноль показывается, если деньги уходят в минус)
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  const pad = Math.max(1, (yMax - yMin) * 0.15);
  const { lo, hi, step } = niceRange(yMin < 0 ? Math.min(0, yMin - pad) : Math.max(0, yMin - pad), yMax + pad);
  const x = (v: number) => P.l + (v / Math.max(1, xMax)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(v);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis-zero' : 'grid'} />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {fmtAxisMoney(t, step)}
            </text>
          </g>
        ))}
        {Array.from({ length: xMax + 1 }, (_, i) => i)
          .filter(isTick)
          .map((i) => (
            <g key={i}>
              {tickEvery > 1 && i > 0 && <line x1={x(i)} x2={x(i)} y1={P.t} y2={H - P.b} className="grid" />}
              <text x={x(i)} y={H - 10} textAnchor="middle" className="tick">
                {xLabel(i)}
              </text>
            </g>
          ))}
        {series.map((s, si) => (
          <g key={s.name}>
            <polyline fill="none" stroke={s.color} strokeWidth={2.5} strokeDasharray={s.dash} points={s.points.map((p) => `${x(p.x)},${y(p.y)}`).join(' ')} />
            {s.points.filter((p, pi) => isTick(p.x) || pi === s.points.length - 1).map((p) =>
              si % 2 === 0 ? (
                <circle key={p.x} cx={x(p.x)} cy={y(p.y)} r={4} fill={s.color}>
                  <title>{`${s.name}, ${xLabel(p.x)}: ${fmtMoney(p.y)}`}</title>
                </circle>
              ) : (
                <rect key={p.x} x={x(p.x) - 4} y={y(p.y) - 4} width={8} height={8} fill={s.color}>
                  <title>{`${s.name}, ${xLabel(p.x)}: ${fmtMoney(p.y)}`}</title>
                </rect>
              ),
            )}
          </g>
        ))}
      </svg>
      <figcaption className="legend">
        {series.map((s, i) => (
          <span key={s.name} className="legend-item">
            <svg width="26" height="10" aria-hidden="true">
              <line x1="0" x2="26" y1="5" y2="5" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} />
              {i % 2 === 0 ? <circle cx="13" cy="5" r="3.5" fill={s.color} /> : <rect x="9.5" y="1.5" width="7" height="7" fill={s.color} />}
            </svg>
            {s.name}
          </span>
        ))}
      </figcaption>
      <details className="chart-data">
        <summary>Данные графика текстом</summary>
        <table className="table">
          <thead>
            <tr>
              <th>Точка</th>
              {series.map((s) => (
                <th key={s.name}>{s.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: xMax + 1 }, (_, i) => i)
              .filter(isTick)
              .map((i) => (
              <tr key={i}>
                <td>{xLabel(i)}</td>
                {series.map((s) => {
                  const p = s.points.find((q) => q.x === i);
                  return <td key={s.name}>{p ? fmtMoney(p.y) : '— (не рассчитан)'}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Столбцы выручки и расходов по месяцам. */
export function BarChart({ rows, title }: { rows: { label: string; revenue: number; costs: number }[]; title: string }) {
  const W = 640;
  const H = 240;
  const P = { l: 70, r: 16, t: 12, b: 30 };
  const max = Math.max(1, ...rows.flatMap((r) => [r.revenue, r.costs]));
  const { hi, step } = niceRange(0, max);
  const y = (v: number) => P.t + (1 - v / hi) * (H - P.t - P.b);
  const gw = (W - P.l - P.r) / Math.max(1, rows.length);
  const bw = Math.min(28, gw / 3);
  const ticks: number[] = [];
  for (let v = 0; v <= hi + step / 2; v += step) ticks.push(v);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} className="grid" />
            <text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="tick">
              {fmtAxisMoney(t, step)}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = P.l + gw * i + gw / 2;
          return (
            <g key={r.label}>
              <rect x={cx - bw - 2} y={y(r.revenue)} width={bw} height={y(0) - y(r.revenue)} className="bar-rev">
                <title>{`${r.label}: выручка ${fmtMoney(r.revenue)}`}</title>
              </rect>
              <rect x={cx + 2} y={y(r.costs)} width={bw} height={y(0) - y(r.costs)} className="bar-cost">
                <title>{`${r.label}: расходы ${fmtMoney(r.costs)}`}</title>
              </rect>
              <text x={cx} y={H - 10} textAnchor="middle" className="tick">
                {r.label}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="legend">
        <span className="legend-item">
          <span className="swatch bar-rev" /> Выручка
        </span>
        <span className="legend-item">
          <span className="swatch bar-cost" /> Все расходы (штриховка)
        </span>
      </figcaption>
    </figure>
  );
}
