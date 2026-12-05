"use client";
import React, { useMemo } from "react";
import useStore from "../../store/useStore";
import { spreadClipCurve, type SpreadClipConfig } from "../../lib/spreadClip";

/**
 * Courbe d'intensité d'un clip « vague » : montre, dans le clip, la montée et la descente de
 * chaque projecteur (déphasage visible). La tête de lecture de la timeline la traverse.
 * Au plus 4 courbes sont tracées (premier, dernier et deux intermédiaires) pour rester lisible.
 */
export default function SpreadClipCurve({ spread, duration }: { spread: SpreadClipConfig; duration: number }) {
  const bpm = useStore((s) => s.bpm);

  const lines = useMemo(() => {
    const series = spreadClipCurve(spread, duration, bpm, 96);
    const n = series.length;
    if (n === 0) return [];
    const picks = n <= 4 ? series.map((_, i) => i) : [0, Math.round((n - 1) / 3), Math.round(((n - 1) * 2) / 3), n - 1];
    return picks.map((index) =>
      series[index].map((v, i, arr) => `${((i / (arr.length - 1)) * 100).toFixed(2)},${(100 - (v / 255) * 100).toFixed(2)}`).join(" "),
    );
  }, [spread, duration, bpm]);

  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      {lines.map((points, i) => (
        <polyline
          key={i}
          points={points}
          fill="none"
          stroke="white"
          strokeOpacity={0.35 + 0.15 * (i % 2)}
          strokeWidth={1.2}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
