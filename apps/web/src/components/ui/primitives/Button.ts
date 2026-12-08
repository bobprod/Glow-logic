import { createElement, type ButtonHTMLAttributes } from "react";

// Bouton de base de l'interface (phase 4). Règles communes :
// - cible tactile d'au moins 44 px (classe .touch-target de globals.css) ;
// - anneau de focus visible au clavier ;
// - type="button" par défaut, pour ne pas soumettre un formulaire par accident.

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export const BUTTON_BASE =
  "touch-target inline-flex items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 " +
  "disabled:cursor-not-allowed disabled:opacity-40";

export const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-blue-600 text-white hover:bg-blue-500",
  secondary: "bg-zinc-800 text-zinc-100 hover:bg-zinc-700",
  danger: "bg-red-600 text-white hover:bg-red-500",
  ghost: "bg-transparent text-zinc-200 hover:bg-zinc-800",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
};

// Assemble les classes : base, variante, puis classes fournies par l'appelant.
export function buttonClassName(variant: ButtonVariant = "secondary", extra = ""): string {
  return [BUTTON_BASE, BUTTON_VARIANTS[variant], extra].filter(Boolean).join(" ");
}

export function Button({ variant = "secondary", className = "", type = "button", ...rest }: ButtonProps) {
  return createElement("button", {
    ...rest,
    type,
    className: buttonClassName(variant, className),
  });
}
