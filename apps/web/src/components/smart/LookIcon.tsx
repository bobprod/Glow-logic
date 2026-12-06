"use client";

import React from "react";
import type { IconSpec } from "../../lib/lookRecipes/iconSpec";

// Icône d'une recette : faisceaux colorés, trajectoire de lyre, éclair de strobe.
// Dessinée à partir de la recette (voir iconSpec.ts). Les animations ne tournent qu'au survol
// de la carte (règles `.lk-card:hover …` dans LookLibrary).

const WIDTH = 100;
const HEIGHT = 56;

const EIGHT_PATH = "M50 24 C58 10 78 10 78 24 C78 38 58 38 50 24 C42 10 22 10 22 24 C22 38 42 38 50 24 Z";
const DIAMOND_PATH = "M50 6 L76 24 L50 42 L24 24 Z";

export default function LookIcon({ spec }: { spec: IconSpec }) {
  const top = spec.aim === "down" ? 36 : 10;
  const half = spec.aim === "down" ? 5 : 8;
  const fan = spec.motion === "line" || spec.motion === "circle";

  const beams = Array.from({ length: spec.beams }, (_, i) => {
    const ox = ((i + 0.5) * WIDTH) / spec.beams;
    const tx = ox + (fan ? (i - (spec.beams - 1) / 2) * 10 : 0);
    const color = spec.colors[i % spec.colors.length];
    const beam = (
      <>
        <polygon
          points={`${ox - 2},${HEIGHT} ${ox + 2},${HEIGHT} ${tx + half},${top} ${tx - half},${top}`}
          fill={color}
          fillOpacity={0.5}
        />
        <ellipse cx={tx} cy={top} rx={half} ry={2.5} fill={color} />
      </>
    );
    return spec.wave ? (
      <g key={i} className="lk-breathe" style={{ transformOrigin: `${ox}px ${HEIGHT}px`, animationDelay: `${i * 0.15}s` }}>
        {beam}
      </g>
    ) : (
      <g key={i}>{beam}</g>
    );
  });

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" style={{ display: "block" }} aria-hidden="true" focusable="false">
      <rect width={WIDTH} height={HEIGHT} fill="#0b0f1c" />
      <g opacity={0.35 + 0.65 * spec.level} className={spec.pulse ? "lk-pulse" : undefined}>
        {spec.motion === "line" ? (
          <g className="lk-sway" style={{ transformOrigin: `50px ${HEIGHT}px` }}>{beams}</g>
        ) : (
          beams
        )}
      </g>
      {spec.motion === "circle" && (
        <>
          <circle cx="50" cy="24" r="16" fill="none" stroke="#fff" strokeOpacity={0.35} strokeDasharray="2 3" />
          <g className="lk-spin" style={{ transformOrigin: "50px 24px" }}>
            <circle cx="50" cy="8" r="2.6" fill="#fff" />
          </g>
        </>
      )}
      {spec.motion === "eight" && (
        <path className="lk-dash" d={EIGHT_PATH} fill="none" stroke="#fff" strokeOpacity={0.45} strokeDasharray="2 3" />
      )}
      {spec.motion === "diamond" && (
        <path className="lk-dash" d={DIAMOND_PATH} fill="none" stroke="#fff" strokeOpacity={0.45} strokeDasharray="2 3" />
      )}
      {spec.strobe && <path className="lk-flash" d="M86 6l-6 10h4l-3 9 9-12h-5z" fill="#fff" />}
    </svg>
  );
}
