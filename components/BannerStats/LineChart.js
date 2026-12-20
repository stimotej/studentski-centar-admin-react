import React, { useEffect, useRef, useState } from "react";
import dayjs from "dayjs";

/**
 * A small dependency-free line chart: one line per series over a run of days,
 * with a hover crosshair that lists every series' value for that day.
 *
 *   <LineChart days={["2026-12-01", …]} format={(v) => v}
 *     series={[{ key, label, color, values: [12, null, 30, …] }]} />
 *
 * A null value is a day with no data for that series (e.g. a banner that was
 * not running yet): the line breaks there instead of dropping to zero.
 */

const HEIGHT = 260;
const PAD = { top: 12, right: 16, bottom: 28, left: 52 };

// A round step that splits 0..max into about `ticks` intervals.
const niceStep = (max, ticks = 4) => {
  if (!(max > 0)) return 1;
  const raw = max / ticks;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const n = raw / magnitude;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * magnitude;
};

const useWidth = () => {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
};

const LineChart = ({ days, series, format = (v) => v }) => {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);

  const n = days.length;
  const max = Math.max(0, ...series.flatMap((s) => s.values).filter((v) => v !== null));
  const step = niceStep(max);
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i) => PAD.left + (n > 1 ? (i / (n - 1)) * innerW : innerW / 2);
  const y = (v) => PAD.top + innerH - (v / top) * innerH;

  // At most ~7 date labels, always including the first and last day.
  const labelEvery = Math.max(1, Math.ceil(n / 7));
  const labels = days
    .map((day, i) => ({ day, i }))
    .filter(({ i }) => i % labelEvery === 0 || i === n - 1)
    .filter(({ i }, k, all) => i === n - 1 || all[k + 1]?.i - i > labelEvery / 2);

  const onMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = event.clientX - box.left - PAD.left;
    const i = n > 1 ? Math.round((position / innerW) * (n - 1)) : 0;
    setHover(i >= 0 && i < n ? i : null);
  };

  return (
    <div ref={ref} className="relative w-full" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="#e5e7eb"
              />
              <text
                x={PAD.left - 8}
                y={y(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize="12"
                fill="#6b7280"
              >
                {format(tick)}
              </text>
            </g>
          ))}
          {labels.map(({ day, i }) => (
            <text
              key={day}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              fontSize="12"
              fill="#6b7280"
            >
              {dayjs(day).format("D.M.")}
            </text>
          ))}
          {hover !== null && (
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke="#9ca3af"
              strokeDasharray="4 4"
            />
          )}
          {series.map((s) => (
            <g key={s.key}>
              <path
                d={s.values
                  .map((v, i) =>
                    v === null
                      ? ""
                      : `${i && s.values[i - 1] !== null ? "L" : "M"}${x(i)},${y(v)}`,
                  )
                  .join("")}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {(n === 1 || hover !== null) && s.values[hover ?? 0] !== null && (
                <circle
                  cx={x(hover ?? 0)}
                  cy={y(s.values[hover ?? 0])}
                  r="4"
                  fill="white"
                  stroke={s.color}
                  strokeWidth="2.5"
                />
              )}
            </g>
          ))}
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-lg border border-gray-200 bg-white p-3 text-sm shadow-lg"
          style={
            x(hover) > width / 2
              ? { right: width - x(hover) + 12 }
              : { left: x(hover) + 12 }
          }
        >
          <div className="mb-1 font-semibold">
            {dayjs(days[hover]).format("dddd, D. M. YYYY.")}
          </div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: s.color }}
                />
                {s.label}
              </span>
              <span className="font-medium tabular-nums">
                {s.values[hover] === null ? "–" : format(s.values[hover])}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default LineChart;
