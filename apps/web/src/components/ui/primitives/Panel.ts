import { createElement, type ReactNode } from "react";

// Panneau de section (phase 4) : un titre visible, relié au contenu par un libellé accessible.

export type PanelProps = {
  title: string;
  children?: ReactNode;
  className?: string;
};

export function Panel({ title, children, className = "" }: PanelProps) {
  return createElement(
    "section",
    {
      "aria-label": title,
      className: `rounded-lg border border-zinc-800 bg-zinc-900 p-3 ${className}`.trim(),
    },
    createElement("h2", { className: "mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400" }, title),
    children,
  );
}
