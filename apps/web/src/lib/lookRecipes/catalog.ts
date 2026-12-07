// catalog.ts — catalogue de départ : 20 recettes prêtes à l'emploi.
// Court et soigné : chaque recette doit se voir tout de suite sur scène.

import type { Capability, LookRecipe, Rgb, RecipeCategory, StrobeLevel } from "./types";

const RED: Rgb = [255, 30, 30];
const BLUE: Rgb = [30, 60, 255];
const WHITE: Rgb = [255, 255, 255];

export const CATEGORY_LABELS: Record<RecipeCategory, string> = {
  ambiance: "Ambiances",
  couleur: "Couleurs",
  mouvement: "Mouvement",
  impact: "Impacts",
};

// Ordre d'affichage des catégories.
export const CATEGORY_ORDER: RecipeCategory[] = ["ambiance", "couleur", "mouvement", "impact"];

export const CAPABILITY_NEEDS: Record<Capability, string> = {
  rgb: "des projecteurs RVB",
  movement: "des lyres",
  strobe: "un projecteur avec strobe",
};

export const RECIPES: LookRecipe[] = [
  // ── Ambiances : fixes, douces, pour entrer en soirée ────────────────────────
  {
    id: "ambiance-chaude",
    name: "Chaude",
    description: "Orange doux et fixe. Pour accueillir les invités.",
    category: "ambiance",
    energy: 2,
    color: { kind: "solid", rgb: [255, 120, 30] },
    level: 0.7,
    requires: ["rgb"],
  },
  {
    id: "ambiance-froide",
    name: "Froide",
    description: "Bleu profond et fixe, intensité douce.",
    category: "ambiance",
    energy: 2,
    color: { kind: "solid", rgb: [30, 120, 255] },
    level: 0.7,
    requires: ["rgb"],
  },
  {
    id: "ambiance-discrete",
    name: "Discrète",
    description: "Blanc chaud très faible. Pour parler, dîner, attendre.",
    category: "ambiance",
    energy: 1,
    color: { kind: "solid", rgb: [255, 190, 120] },
    level: 0.25,
    requires: ["rgb"],
  },
  {
    id: "ambiance-club",
    name: "Club violet",
    description: "Violet franc et fixe. L'ambiance de piste.",
    category: "ambiance",
    energy: 3,
    color: { kind: "solid", rgb: [150, 40, 255] },
    level: 0.85,
    requires: ["rgb"],
  },
  {
    id: "ambiance-lagon",
    name: "Lagon",
    description: "Turquoise fixe, frais et lumineux.",
    category: "ambiance",
    energy: 2,
    color: { kind: "solid", rgb: [0, 220, 200] },
    level: 0.7,
    requires: ["rgb"],
  },

  // ── Couleurs : une couleur franche sur tous les projecteurs RVB ─────────────
  { id: "couleur-rouge", name: "Rouge", description: "Rouge pur sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: RED }, requires: ["rgb"] },
  { id: "couleur-vert", name: "Vert", description: "Vert pur sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: [0, 255, 60] }, requires: ["rgb"] },
  { id: "couleur-bleu", name: "Bleu", description: "Bleu pur sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: BLUE }, requires: ["rgb"] },
  { id: "couleur-magenta", name: "Magenta", description: "Rose vif sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: [255, 0, 160] }, requires: ["rgb"] },
  { id: "couleur-jaune", name: "Jaune", description: "Jaune vif sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: [255, 210, 0] }, requires: ["rgb"] },
  { id: "couleur-cyan", name: "Cyan", description: "Bleu clair électrique sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: [0, 230, 255] }, requires: ["rgb"] },
  { id: "couleur-blanc", name: "Blanc", description: "Blanc plein sur tous les projecteurs.", category: "couleur", energy: 3, color: { kind: "solid", rgb: WHITE }, requires: ["rgb"] },
  {
    id: "couleur-spectre",
    name: "Spectre",
    description: "Arc-en-ciel fluide qui passe d'un projecteur à l'autre.",
    category: "couleur",
    energy: 4,
    color: { kind: "rainbow", seconds: 8, spread: 1 },
    requires: ["rgb"],
  },
  {
    id: "couleur-respiration",
    name: "Respiration",
    description: "Violet bleu qui monte et descend doucement, toutes les 4 secondes.",
    category: "couleur",
    energy: 2,
    color: { kind: "solid", rgb: [90, 60, 255] },
    pulse: { seconds: 4, min: 0.15 },
    requires: ["rgb"],
  },
  {
    id: "couleur-alternance",
    name: "Rouge et bleu",
    description: "Un projecteur sur deux en rouge, les autres en bleu.",
    category: "couleur",
    energy: 3,
    color: { kind: "alternate", rgbs: [RED, BLUE] },
    requires: ["rgb"],
  },

  // ── Mouvement : les lyres dessinent un motif, les autres projecteurs ne bougent pas ──
  {
    id: "mouvement-cercle",
    name: "Cercle",
    description: "Les lyres tracent un cercle, décalées l'une de l'autre. Jaune chaud.",
    category: "mouvement",
    energy: 3,
    affects: "movers",
    color: { kind: "solid", rgb: [255, 200, 60] },
    mover: { shape: "circle", width: 0.25, height: 0.25, seconds: 6, spread: 0.5 },
    requires: ["movement"],
  },
  {
    id: "mouvement-huit",
    name: "Huit",
    description: "Les lyres dessinent un huit couché, violet clair.",
    category: "mouvement",
    energy: 3,
    affects: "movers",
    color: { kind: "solid", rgb: [190, 80, 255] },
    mover: { shape: "eight", width: 0.3, height: 0.2, seconds: 8, spread: 0.5 },
    requires: ["movement"],
  },
  {
    id: "mouvement-eventail",
    name: "Éventail",
    description: "Les lyres balayent la salle de gauche à droite, cyan.",
    category: "mouvement",
    energy: 3,
    affects: "movers",
    color: { kind: "solid", rgb: [0, 230, 255] },
    mover: { shape: "line", width: 0.35, height: 0, seconds: 4, spread: 0.5 },
    requires: ["movement"],
  },

  // ── Impacts : forts et courts, pour les temps forts ─────────────────────────
  {
    id: "impact-rouge-sol",
    name: "Rouge au sol",
    description: "Tout en rouge, strobe à 50 %, lyres braquées vers le sol.",
    category: "impact",
    energy: 5,
    color: { kind: "solid", rgb: RED },
    strobe: 0.5,
    mover: { position: "sol" },
    requires: ["rgb", "strobe"],
  },
  {
    id: "impact-flash-blanc",
    name: "Flash blanc",
    description: "Éclairs blancs rapides. À réserver aux temps forts.",
    category: "impact",
    energy: 5,
    color: { kind: "solid", rgb: WHITE },
    strobe: 0.8,
    requires: ["rgb", "strobe"],
  },
];

export function getRecipe(id: string): LookRecipe | undefined {
  return RECIPES.find((recipe) => recipe.id === id);
}

export function recipeStrobeLevel(recipe: LookRecipe): StrobeLevel {
  const strobe = recipe.strobe ?? 0;
  if (strobe <= 0) return "none";
  if (strobe < 0.35) return "slow";
  if (strobe < 0.7) return "mid";
  return "fast";
}

// Libellé « Nécessite des lyres » pour une liste de capacités manquantes.
export function needLabel(missing: Capability[]): string {
  if (missing.length === 0) return "";
  return `Nécessite ${missing.map((capability) => CAPABILITY_NEEDS[capability]).join(" et ")}`;
}
