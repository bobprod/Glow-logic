import { createElement, type ButtonHTMLAttributes } from "react";
import { buttonClassName } from "./Button";

// Interrupteur marche/arrêt (phase 4). Il s'annonce comme un « switch » avec son état
// (aria-checked) : l'état n'est pas indiqué par la couleur seule. Un libellé est obligatoire.

export type ToggleProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "children"> & {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
};

// Valeur suivante de l'interrupteur (fonction pure, testable).
export function nextToggleValue(checked: boolean): boolean {
  return !checked;
}

export function Toggle({ checked, onChange, label, className = "", ...rest }: ToggleProps) {
  return createElement(
    "button",
    {
      ...rest,
      type: "button",
      role: "switch",
      "aria-checked": checked,
      "aria-label": label,
      className: buttonClassName(checked ? "primary" : "secondary", `px-4 ${className}`.trim()),
      onClick: () => onChange(nextToggleValue(checked)),
    },
    label,
    createElement("span", { "aria-hidden": true }, checked ? " · activé" : " · désactivé"),
  );
}
