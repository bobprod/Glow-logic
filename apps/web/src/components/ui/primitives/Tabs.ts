import { createElement } from "react";

// Onglets accessibles (phase 4) : rôle tablist/tab, état annoncé (aria-selected),
// navigation au clavier par flèches (gauche/droite, avec retour en boucle).

export type TabItem = { id: string; label: string };

// Index de l'onglet suivant selon la touche (fonction pure, testable).
export function nextTabIndex(current: number, count: number, key: string): number {
  if (count <= 0) return -1;
  if (key === "ArrowRight") return (current + 1) % count;
  if (key === "ArrowLeft") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return current;
}

export type TabsProps = {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  className?: string;
};

export function Tabs({ tabs, value, onChange, label, className = "" }: TabsProps) {
  const index = tabs.findIndex((t) => t.id === value);
  return createElement(
    "div",
    {
      role: "tablist",
      "aria-label": label,
      className: `flex gap-1 ${className}`.trim(),
      onKeyDown: (e: { key: string; preventDefault: () => void }) => {
        const suivant = nextTabIndex(index < 0 ? 0 : index, tabs.length, e.key);
        if (suivant < 0 || suivant === index) return;
        e.preventDefault();
        onChange(tabs[suivant].id);
      },
    },
    ...tabs.map((tab) => {
      const actif = tab.id === value;
      return createElement(
        "button",
        {
          key: tab.id,
          type: "button",
          role: "tab",
          "aria-selected": actif,
          tabIndex: actif ? 0 : -1,
          className: [
            "touch-target rounded-md px-3 text-sm font-medium transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400",
            actif ? "bg-zinc-700 text-white" : "text-zinc-400 hover:bg-zinc-800",
          ].join(" "),
          onClick: () => onChange(tab.id),
        },
        tab.label,
      );
    }),
  );
}
