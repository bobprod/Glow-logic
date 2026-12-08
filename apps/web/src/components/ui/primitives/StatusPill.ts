import { createElement } from "react";

// Étiquette d'état (phase 4). L'état est toujours écrit en toutes lettres :
// la couleur seule ne suffit jamais (règle d'accessibilité).

export type StatusTone = "ok" | "warning" | "error" | "neutral";

export const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  ok: "bg-emerald-900/60 text-emerald-200 border-emerald-700",
  warning: "bg-amber-900/60 text-amber-200 border-amber-700",
  error: "bg-red-900/60 text-red-200 border-red-700",
  neutral: "bg-zinc-800 text-zinc-300 border-zinc-600",
};

export type StatusPillProps = {
  tone: StatusTone;
  label: string;
  className?: string;
};

export function StatusPill({ tone, label, className = "" }: StatusPillProps) {
  return createElement(
    "span",
    {
      className: [
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
        STATUS_TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" "),
      "data-tone": tone,
    },
    createElement("span", { "aria-hidden": true }, "●"),
    createElement("span", null, label),
  );
}
