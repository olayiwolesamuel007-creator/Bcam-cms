"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export interface AttendancePoint {
  id: string;
  label: string;
  title: string;
  value: number;
}

const HEIGHT = 200;
const PAD = { top: 16, right: 20, bottom: 26, left: 34 };

function smoothLine(coords: Array<{ x: number; y: number }>) {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let path = `M ${coords[0].x} ${coords[0].y}`;
  for (let index = 0; index < coords.length - 1; index += 1) {
    const from = coords[index];
    const to = coords[index + 1];
    const midX = (from.x + to.x) / 2;
    path += ` C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
  }
  return path;
}

/**
 * Lightweight SVG line chart for attendance per program. Renders at the measured
 * pixel width so labels stay crisp at every breakpoint, with keyboard-focusable
 * points that reveal a tooltip.
 */
export function AttendanceChart({ points }: { points: AttendancePoint[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const update = () => setWidth(Math.max(280, Math.round(element.getBoundingClientRect().width)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const geometry = useMemo(() => {
    const plotW = Math.max(1, width - PAD.left - PAD.right);
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const maxValue = points.reduce((max, point) => Math.max(max, point.value), 0);
    const step = Math.max(1, Math.ceil(maxValue / 4));
    const yMax = step * 4;
    const xAt = (index: number) =>
      points.length <= 1 ? PAD.left + plotW / 2 : PAD.left + (plotW * index) / (points.length - 1);
    const yAt = (value: number) => PAD.top + plotH - (value / yMax) * plotH;
    const coords = points.map((point, index) => ({ x: xAt(index), y: yAt(point.value) }));
    const line = smoothLine(coords);
    const baseY = PAD.top + plotH;
    const area =
      coords.length === 0
        ? ""
        : coords.length === 1
          ? `M ${coords[0].x - 22} ${baseY} L ${coords[0].x - 22} ${coords[0].y} L ${coords[0].x + 22} ${coords[0].y} L ${coords[0].x + 22} ${baseY} Z`
          : `${line} L ${coords[coords.length - 1].x} ${baseY} L ${coords[0].x} ${baseY} Z`;
    const ticks = [0, step * 2, yMax];
    const leftAt = (index: number) =>
      index === 0 ? 0 : (coords[index - 1].x + coords[index].x) / 2;
    const rightAt = (index: number) =>
      index === points.length - 1 ? width : (coords[index].x + coords[index + 1].x) / 2;
    return { plotW, plotH, yMax, xAt, yAt, coords, line, area, ticks, baseY, leftAt, rightAt };
  }, [points, width]);

  if (points.length === 0) {
    return (
      <div className="flex h-[200px] items-center justify-center text-sm text-muted">
        No attendance records yet.
      </div>
    );
  }

  const labelEvery = width < 420 && points.length > 4 ? 2 : 1;
  const activePoint = active !== null ? points[active] : null;
  const activeCoord = active !== null ? geometry.coords[active] : null;
  const lastIndex = points.length - 1;

  return (
    <div ref={wrapRef} className="relative w-full select-none" onMouseLeave={() => setActive(null)}>
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-label="Attendance by program"
        className="block overflow-visible"
      >
        {geometry.ticks.map((tick) => {
          const y = geometry.yAt(tick);
          return (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y}
                y2={y}
                stroke={tick === 0 ? "var(--line-strong)" : "var(--line)"}
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={11}
                fill="var(--faint)"
              >
                {tick.toLocaleString()}
              </text>
            </g>
          );
        })}

        <path d={geometry.area} fill="var(--accent-soft)" />
        <path
          d={geometry.line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.length === 1 ? (
          <circle cx={geometry.coords[0].x} cy={geometry.coords[0].y} r={4} fill="var(--accent)" />
        ) : (
          <circle
            cx={geometry.coords[lastIndex].x}
            cy={geometry.coords[lastIndex].y}
            r={3.5}
            fill="var(--accent)"
            stroke="var(--surface)"
            strokeWidth={2}
          />
        )}

        {points.map((point, index) => {
          const isLast = index === lastIndex;
          const isCrowdedBeforeLast =
            labelEvery > 1 && index === lastIndex - 1 && lastIndex % labelEvery !== 0;
          if (!isLast && (index % labelEvery !== 0 || isCrowdedBeforeLast)) return null;
          return (
            <text
              key={point.id}
              x={geometry.coords[index].x}
              y={HEIGHT - 4}
              textAnchor="middle"
              fontSize={11}
              fill="var(--faint)"
            >
              {point.label}
            </text>
          );
        })}

        {activeCoord ? (
          <g>
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={PAD.top}
              y2={geometry.baseY}
              stroke="var(--line-strong)"
              strokeDasharray="3 3"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={5}
              fill="var(--surface)"
              stroke="var(--accent)"
              strokeWidth={2.5}
            />
          </g>
        ) : null}
      </svg>

      {points.map((point, index) => (
        <button
          key={point.id}
          type="button"
          className="absolute top-0 z-10 cursor-default bg-transparent focus:outline-none"
          style={{
            left: `${geometry.leftAt(index)}px`,
            width: `${Math.max(1, geometry.rightAt(index) - geometry.leftAt(index))}px`,
            height: `${HEIGHT}px`,
          }}
          onMouseEnter={() => setActive(index)}
          onFocus={() => setActive(index)}
          onBlur={() => setActive((current) => (current === index ? null : current))}
          aria-label={`${point.title}: ${point.value.toLocaleString()} attended`}
        />
      ))}

      {activePoint && activeCoord ? (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2.5 py-2 text-xs text-canvas shadow-lift"
          style={{
            left: `${Math.min(Math.max(activeCoord.x, 88), width - 88)}px`,
            top: `${Math.max(46, activeCoord.y - 12)}px`,
          }}
        >
          <p className="max-w-44 truncate font-medium">{activePoint.title}</p>
          <p className="mt-0.5 opacity-80">
            {activePoint.value.toLocaleString()} attended · {activePoint.label}
          </p>
        </div>
      ) : null}
    </div>
  );
}
