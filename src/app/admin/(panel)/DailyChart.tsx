"use client";

import { useState } from "react";
import styles from "./dashboard.module.css";

interface Point {
  day: string; // YYYY-MM-DD
  value: number;
}

const W = 560;
const H = 200;
const PAD = { top: 20, right: 6, bottom: 26, left: 34 };
const fmtDay = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** Single-series daily column chart. Hover or focus a column for its value. */
export function DailyChart({ title, data, unit, format = (n) => n.toLocaleString("en-IN") }: { title: string; data: Point[]; unit: string; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  // Whole-number gridlines only: these are counts.
  const ticks = Number.isInteger(nice / 2) ? [0, nice / 2, nice] : [0, nice];
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const slot = plotW / data.length;
  const gap = Math.min(2 + slot * 0.25, 10);
  const barW = Math.max(2, slot - gap);
  const y = (v: number) => PAD.top + plotH - (v / nice) * plotH;
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const labelEvery = Math.ceil(data.length / 6);

  return (
    <figure className={styles.chart}>
      <figcaption className={styles.chartTitle}>{title}</figcaption>
      <div className={styles.chartBox}>
        <svg viewBox={`0 0 ${W} ${H}`} className={styles.svg} role="img" aria-label={`${title}, daily`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className={styles.grid} />
              <text x={PAD.left - 8} y={y(t)} className={styles.axis} textAnchor="end" dominantBaseline="middle">
                {format(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = PAD.left + i * slot + gap / 2;
            const h = Math.max(d.value > 0 ? 2 : 0, (d.value / nice) * plotH);
            const top = PAD.top + plotH - h;
            const r = Math.min(4, barW / 2, h);
            return (
              <g
                key={d.day}
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${fmtDay(d.day)}: ${format(d.value)} ${unit}`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                className={styles.col}
              >
                {/* Hit area: the full column slot, not just the painted bar. */}
                <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="transparent" />
                {h > 0 && (
                  <path
                    d={`M${x},${PAD.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${PAD.top + plotH} Z`}
                    className={`${styles.bar} ${hover === i ? styles.barHover : ""}`}
                  />
                )}
                {i === peak && d.value > 0 && (
                  <text x={x + barW / 2} y={top - 6} textAnchor="middle" className={styles.peak}>
                    {format(d.value)}
                  </text>
                )}
                {i % labelEvery === 0 && (
                  <text x={x + barW / 2} y={H - 6} textAnchor="middle" className={styles.axis}>
                    {fmtDay(d.day)}
                  </text>
                )}
              </g>
            );
          })}
          <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} className={styles.baseline} />
        </svg>
        {hover !== null && (
          <div
            className={styles.tip}
            style={{ left: `${((PAD.left + (hover + 0.5) * slot) / W) * 100}%`, top: `${(y(data[hover].value) / H) * 100}%` }}
          >
            <strong>{format(data[hover].value)}</strong> {unit}
            <span>{fmtDay(data[hover].day)}</span>
          </div>
        )}
      </div>
      <details className={styles.tableToggle}>
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th>Day</th>
              <th>{unit}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <td>{fmtDay(d.day)}</td>
                <td>{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function niceMax(v: number) {
  if (v <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 4, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}
