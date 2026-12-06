// types.ts — vocabulaire des « recettes de look » prêtes à l'emploi.
//
// Une recette décrit ce qu'on veut voir (une couleur, un mouvement, un strobe) SANS numéro de canal :
// la résolution (resolve.ts) la traduit en valeurs DMX selon le patch de l'utilisateur.
// PUR : aucune API navigateur, testable sous node.

export type Rgb = readonly [number, number, number];

export type RecipeCategory = "ambiance" | "couleur" | "mouvement" | "impact";

// Ce qu'un projecteur doit savoir faire pour jouer une recette.
export type Capability = "rgb" | "movement" | "strobe";

export type ColorSpec =
  | { kind: "solid"; rgb: Rgb }
  // Une couleur par projecteur, en alternance (rouge, bleu, rouge, bleu…).
  | { kind: "alternate"; rgbs: readonly Rgb[] }
  // Arc-en-ciel animé : un tour de teinte en `seconds`, décalé d'un projecteur à l'autre (`spread` 0 à 1).
  | { kind: "rainbow"; seconds: number; spread: number };

export type MotionShape = "circle" | "eight" | "line" | "diamond";

export type PositionPreset = "centre" | "face" | "public" | "sol" | "plafond";

export interface MoverSpec {
  // Position de départ (ou centre du motif). Défaut : centre.
  position?: PositionPreset;
  // Motif parcouru en boucle. Absent : la lyre reste à sa position.
  shape?: MotionShape;
  // Amplitude du motif, en fraction de la course totale (0 à 1).
  width?: number;
  height?: number;
  // Durée d'un tour, en secondes.
  seconds?: number;
  // Décalage entre lyres : 0 = toutes ensemble, 1 = réparties sur un tour complet.
  spread?: number;
}

// Respiration : l'intensité monte et descend en `seconds`, entre `min` (0 à 1) et le niveau de la recette.
export interface PulseSpec {
  seconds: number;
  min: number;
}

export interface LookRecipe {
  id: string;
  name: string;
  // Une phrase pour un débutant.
  description: string;
  category: RecipeCategory;
  // 1 = très doux, 5 = très énergique (sert au tri selon l'ambiance de la soirée).
  energy: 1 | 2 | 3 | 4 | 5;
  color?: ColorSpec;
  // Niveau de lumière de base, 0 à 1 (défaut 1).
  level?: number;
  pulse?: PulseSpec;
  mover?: MoverSpec;
  // Strobe : 0 (fixe) à 1 (le plus rapide). 0,5 = « strobe à 50 % ».
  strobe?: number;
  // « movers » : la couleur et la lumière ne concernent que les lyres (PAR et barres laissés tels quels).
  affects?: "all" | "movers";
  // Capacités indispensables : sans elles, la recette est grisée.
  requires: Capability[];
}

// Réglages de l'utilisateur sur une recette.
export interface RecipeParams {
  // 0 à 100 : multiplie le niveau de la recette.
  intensity: number;
}

export const DEFAULT_PARAMS: RecipeParams = { intensity: 100 };

// Référence gardée sur un pad créé depuis une recette.
export interface RecipeRef {
  id: string;
  params: RecipeParams;
}

export type StrobeLevel = "none" | "slow" | "mid" | "fast";
