// ─────────────────────────────────────────────────────────────────────────
// stepLayout.ts — quelles zones sont visibles à chaque étape du mode DESIGN.
// Fonction pure (sans React) : une seule source de vérité pour AppShell et les tests.
//
// Chaque étape répond à UNE question :
//   patch    « Qu'ai-je ? »            → liste des appareils, placement en cours
//   program  « Où et quelle ambiance ? » → plan de feu (sélection ou édition), réglages, looks
//   sequence « Dans quel ordre ? »     → timeline en grand
// ─────────────────────────────────────────────────────────────────────────

import type { DesignStep } from "../store/slices/uiSlice";

export type AppModeName = "smart" | "creator";

/** Plan de feu : "plan" = présent (choisir, ou éditer via le bouton Edit), "none" = absent. */
export type StageRole = "none" | "plan";

/** Où est affichée la timeline : "dock" = bandeau bas, "fill" = toute la zone centrale, "hidden" = absente. */
export type TimelinePlacement = "dock" | "fill" | "hidden";

/** Contenu du tiroir droit : chaque fenêtre choisit le sien, la structure reste la même. */
export type RightDrawerContent = "none" | "looks" | "fixtures";

/** Contenu du tiroir bas : « Réglages » (Programmer) ou barre du projecteur (Patch). */
export type BottomDrawerContent = "none" | "controls";

export interface StepLayout {
  stage: StageRole;
  timeline: TimelinePlacement;
  /** Tiroir droit (272 px, repliable). */
  rightDrawer: RightDrawerContent;
  /** Tiroir bas (hauteur de Programmer, repliable). */
  bottomDrawer: BottomDrawerContent;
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
    case "program":
      return withDrawers({ ...NONE, stage: "plan" }, "looks", "controls");
    case "sequence":
      return { ...NONE, timeline: "fill" };
    default:
      // Étape inconnue (ancienne sauvegarde) : rien à afficher ; le rehydratage la ramène à Programmer.
      return { ...NONE };
  }
}

/** Raccourcis Maj+Tab (tiroir bas) et 1/2 (tiroir droit) : actifs dès que l'étape a le tiroir. */
export function stepHasPanels(step: DesignStep): { bottom: boolean; right: boolean } {
  const layout = stepLayout(step, "creator");
  return { bottom: layout.bottomDrawer !== "none", right: layout.rightDrawer !== "none" };
}
