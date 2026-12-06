// Machine à modes (phase 3) — module pur, sans effets de bord.
//
// Modes de base :
//   MANUAL  : l'opérateur contrôle depuis le PC (pads, faders).
//   DJ_AUTO : la lumière suit le tempo et les phrases musicales.
//   AMBIENT : repli sans horloge (pas de BPM, ni phrases).
//
// Surcharges (priment sur le mode) :
//   BLACKOUT : tout à zéro.
//   PANIC    : sortie figée sur la dernière valeur sûre (géré par l'appelant).
//
// Règles :
//   - Un changement de mode demandé est mis en attente et appliqué à la mesure
//     suivante (jamais au milieu d'une mesure).
//   - Une action manuelle en DJ_AUTO prend la main pendant N mesures (« takeover »),
//     puis DJ_AUTO reprend automatiquement.

export type Mode = "MANUAL" | "DJ_AUTO" | "AMBIENT";
export type Override = "NONE" | "BLACKOUT" | "PANIC";

export interface ModeState {
  readonly mode: Mode;
  readonly pending: Mode | null;
  readonly override: Override;
  /** Numéro de mesure jusqu'auquel la prise de main manuelle est active, ou null. */
  readonly takeoverUntilBar: number | null;
  /** Mesure courante, mise à jour par onBar(). */
  readonly bar: number;
}

export const MODES: readonly Mode[] = ["MANUAL", "DJ_AUTO", "AMBIENT"];

export const createModeState = (initial: Mode = "MANUAL"): ModeState => ({
  mode: initial,
  pending: null,
  override: "NONE",
  takeoverUntilBar: null,
  bar: 0,
});

/** Demande un changement de mode, appliqué à la prochaine mesure. */
export const requestMode = (state: ModeState, next: Mode): ModeState => {
  if (!MODES.includes(next)) throw new Error(`mode inconnu : ${String(next)}`);
  if (next === state.mode) return { ...state, pending: null };
  return { ...state, pending: next };
};

/** Appelé à chaque nouvelle mesure. Applique le mode en attente et expire la prise de main. */
export const onBar = (state: ModeState, bar: number): ModeState => {
  const applied = state.pending ?? state.mode;
  const takeoverActive = state.takeoverUntilBar !== null && bar <= state.takeoverUntilBar;
  return {
    ...state,
    bar,
    mode: applied,
    pending: null,
    takeoverUntilBar: takeoverActive ? state.takeoverUntilBar : null,
  };
};

/** Active une surcharge (BLACKOUT, PANIC) ou la retire avec NONE. */
export const setOverride = (state: ModeState, override: Override): ModeState => ({
  ...state,
  override,
});

/** Prise de main manuelle pendant `bars` mesures à partir de la mesure courante. */
export const takeover = (state: ModeState, bars: number): ModeState => {
  if (!Number.isInteger(bars) || bars < 1) throw new Error("takeover : nombre de mesures invalide");
  return { ...state, takeoverUntilBar: state.bar + bars };
};

/** Mode réellement appliqué aux sorties, en tenant compte des surcharges et de la prise de main. */
export const effectiveMode = (state: ModeState): Mode | Override => {
  if (state.override !== "NONE") return state.override;
  if (state.takeoverUntilBar !== null && state.mode === "DJ_AUTO") return "MANUAL";
  return state.mode;
};
