// iconSpec.ts — ce que l'icône d'une recette doit montrer, déduit de la recette elle-même.
// PUR. LookIcon.tsx dessine ensuite cette description en SVG : aucune image à fabriquer,
// et l'icône reflète toujours les réglages (couleur, mouvement, strobe).

import type { LookRecipe, MotionShape } from "./types";

export interface IconSpec {
  // Nombre de faisceaux dessinés.
  beams: number;
  // Couleurs des faisceaux, « #rrggbb », reprises en tournant.
  colors: string[];
  // « down » : faisceaux courts braqués vers le sol.
  aim: "up" | "down";
  // Trajectoire à montrer (cercle en pointillés, éventail…), « none » si les faisceaux ne bougent pas.
  motion: "none" | MotionShape;
  // Les faisceaux se lèvent et se baissent l'un après l'autre (arc-en-ciel).
  wave: boolean;
  // Les faisceaux respirent tous ensemble.
  pulse: boolean;
  // Montre un éclair de strobe.
  strobe: boolean;
  // Intensité, 0 à 1 : sert à assombrir l'icône d'une ambiance douce.
  level: number;
}

const RAINBOW = ["#ff2a2a", "#2aff5a", "#2a5aff"];

const hex = (rgb: readonly number[]): string =>
  `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

export function iconSpecFor(recipe: LookRecipe): IconSpec {
  const color = recipe.color;
  const colors = !color
    ? ["#ffffff"]
    : color.kind === "solid"
      ? [hex(color.rgb)]
      : color.kind === "alternate"
        ? color.rgbs.map(hex)
        : RAINBOW;
  const shape = recipe.mover?.shape;
  return {
    beams: shape ? 2 : color?.kind === "rainbow" ? 5 : 4,
    colors,
    aim: recipe.mover?.position === "sol" ? "down" : "up",
    motion: shape ?? "none",
    wave: color?.kind === "rainbow",
    pulse: recipe.pulse !== undefined,
    strobe: (recipe.strobe ?? 0) > 0,
    level: recipe.level ?? 1,
  };
}
