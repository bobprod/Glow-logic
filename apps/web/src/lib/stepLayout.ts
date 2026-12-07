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

/** Contenu du tiroir droit : chaque fenêtre choisit le sien, la structure reste la même. */
export type RightDrawerContent = "none" | "looks" | "fixtures" | "placement";

/** Contenu du tiroir bas : « Réglages » (Programmer) ou fiche du projecteur (Patch, Placer). */
export type BottomDrawerContent = "none" | "controls" | "position";

export interface StepLayout {
  stage: StageRole;
  timeline: TimelinePlacement;
  /** Tiroir droit (272 px, repliable). */
  rightDrawer: RightDrawerContent;
  /** Tiroir bas (hauteur de Programmer, repliable). */
  bottomDrawer: BottomDrawerContent;
  /** Métriques du plan (fixtures visibles, hors plan, groupes). */
  buildMetrics: boolean;
  /** Raccourci de compatibilité : vrai si un tiroir bas est affiché. */
  controlsDrawer: boolean;
  /** Raccourci de compatibilité : vrai si un tiroir droit est affiché. */
  looksPanel: boolean;
}

const NONE: StepLayout = {
  stage: "none",
  timeline: "hidden",
  rightDrawer: "none",
  bottomDrawer: "none",
  buildMetrics: false,
  controlsDrawer: false,
  looksPanel: false,
};

function withDrawers(base: StepLayout, rightDrawer: RightDrawerContent, bottomDrawer: BottomDrawerContent): StepLayout {
  return {
    ...base,
    rightDrawer,
    bottomDrawer,
    controlsDrawer: bottomDrawer !== "none",
    looksPanel: rightDrawer !== "none",
  };
}

export function stepLayout(step: DesignStep, appMode: AppModeName = "creator"): StepLayout {
  // Hors DESIGN (mode Smart / Perform), la timeline reste en bandeau bas comme avant.
  if (appMode !== "creator") return { ...NONE, timeline: "dock" };

  switch (step) {
    case "patch":
      return withDrawers({ ...NONE }, "fixtures", "controls");
    case "place":
      // Le panneau « Patch Build » est retiré : ses infos sont dans le tiroir droit « À placer ».
      return withDrawers({ ...NONE, stage: "edit", buildMetrics: false }, "placement", "position");
    case "program":
      return withDrawers({ ...NONE, stage: "select" }, "looks", "controls");
    case "sequence":
      return { ...NONE, timeline: "fill" };
    case "advanced":
    default:
      return { ...NONE };
  }
}

/** Raccourcis Maj+Tab (tiroir bas) et 1/2 (tiroir droit) : actifs dès que l'étape a le tiroir. */
export function stepHasPanels(step: DesignStep): { bottom: boolean; right: boolean } {
  const layout = stepLayout(step, "creator");
  return { bottom: layout.bottomDrawer !== "none", right: layout.rightDrawer !== "none" };
}
