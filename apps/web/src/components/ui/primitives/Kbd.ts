import { createElement, type ReactNode } from "react";

// Touche de raccourci affichée (phase 4), par exemple « Maj+Espace ».

export type KbdProps = {
  children: ReactNode;
  className?: string;
};

export function Kbd({ children, className = "" }: KbdProps) {
  return createElement(
    "kbd",
    {
      className: `rounded border border-zinc-600 bg-zinc-800 px-1.5 py-0.5 font-mono text-xs text-zinc-200 ${className}`.trim(),
    },
    children,
  );
}
