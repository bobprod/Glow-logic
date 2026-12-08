import { createElement } from "react";

// Curseur de niveau (phase 4). Un libellé est obligatoire. La valeur est toujours bornée,
// même si l'appelant envoie une valeur hors plage ou non numérique.

export type FaderProps = {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (next: number) => void;
  className?: string;
};

// Borne une valeur à [min, max] ; une valeur non numérique revient au minimum.
export function clampFader(value: number, min = 0, max = 100): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function Fader({ label, value, min = 0, max = 100, step = 1, onChange, className = "" }: FaderProps) {
  const valeur = clampFader(value, min, max);
  return createElement("input", {
    type: "range",
    "aria-label": label,
    min,
    max,
    step,
    value: valeur,
    className: `touch-target w-full accent-blue-500 ${className}`.trim(),
    onChange: (e: { target: { value: string } }) => onChange(clampFader(Number(e.target.value), min, max)),
  });
}
