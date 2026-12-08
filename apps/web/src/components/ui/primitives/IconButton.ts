import { createElement } from "react";
import { buttonClassName, type ButtonProps } from "./Button";

// Bouton à icône seule. Un libellé accessible (aria-label) est obligatoire :
// sans lui, un lecteur d'écran ne peut rien annoncer.
export type IconButtonProps = Omit<ButtonProps, "aria-label"> & {
  "aria-label": string;
};

export function IconButton({ variant = "ghost", className = "", type = "button", ...rest }: IconButtonProps) {
  return createElement("button", {
    ...rest,
    type,
    className: buttonClassName(variant, `aspect-square px-0 ${className}`.trim()),
  });
}
