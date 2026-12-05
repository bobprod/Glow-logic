// ─────────────────────────────────────────────────────────────────────────
// stepLayout.ts — quelles zones sont visibles à chaque étape du mode DESIGN.
// Fonction pure (sans React) : une seule source de vérité pour AppShell et les tests.
//
// Chaque étape répond à UNE question :
//   patch    « Qu'ai-je ? »            → liste des appareils
//   place    « Où sont-ils ? »         → plan de feu en ÉDITION
//   program  « Quelle ambiance ? »     → plan en SÉLECTION + réglages + looks
//   sequence « Dans quel ordre ? »     → timeline en grand
// ─────────────────────────────────────────────────────────────────────────

import type { DesignStep } from "../store/slices/uiSlice";

export type AppModeName = "smart" | "creator";

/** Rôle du plan de feu : "edit" = déplacer/ajouter, "select" = choisir un projecteur, "none" = absent. */
export type StageRole = "none" | "edit" | "select";

/** Où est affichée la timeline : "dock" = bandeau bas, "fill" = toute la zone centrale, "hidden" = absente. */
export type TimelinePlacement = "dock" | "fill" | "hidden";

export interface StepLayout {
  stage: StageRole;
  timeline: TimelinePlacement;
  /** Tiroir bas « Réglages » (FixtureController). */
  controlsDrawer: boolean;
  /** Panneau droit « Looks ». */
  looksPanel: boolean;
  /** Métriques du plan (fixtures visibles, hors plan, groupes). */
  buildMetrics: boolean;
}

const NONE: StepLayout = {
  stage: "none",
  timeline: "hidden",
  controlsDrawer: false,
  looksPanel: false,
  buildMetrics: false,
};

export function stepLayout(step: DesignStep, appMode: AppModeName = "creator"): StepLayout {
  // Hors DESIGN (mode Smart / Perform), la timeline reste en bandeau bas comme avant.
  if (appMode !== "creator") return { ...NONE, timeline: "dock" };

  switch (step) {
    case "place":
      return { ...NONE, stage: "edit", buildMetrics: true };
    case "program":
      return { ...NONE, stage: "select", controlsDrawer: true, looksPanel: true };
    case "sequence":
      return { ...NONE, timeline: "fill" };
    case "patch":
    case "advanced":
    default:
      return { ...NONE };
  }
}

/** Raccourcis Maj+Tab (tiroir bas) et 1/2 (panneau droit) : actifs seulement si l'étape a ces panneaux. */
export function stepHasPanels(step: DesignStep): { bottom: boolean; right: boolean } {
  const layout = stepLayout(step, "creator");
  return { bottom: layout.controlsDrawer, right: layout.looksPanel };
}
