// ─────────────────────────────────────────────────────────────────────────
// symmetry.ts — symétrie du pan sur une sélection de lyres (bouton « SYM »).
//
// Les lyres sont rangées de gauche à droite sur le plan de feu. La moitié gauche reçoit le pan
// tel quel, la moitié droite le pan inversé (255 − pan) : un seul geste ouvre ou ferme l'éventail
// de façon symétrique. Avec un nombre impair, la lyre du milieu reste du côté « normal ».
// Le tilt n'est jamais inversé : il n'a pas de gauche/droite.
// ─────────────────────────────────────────────────────────────────────────

export interface SymmetryTarget {
  id: string;
  /** Position horizontale sur le plan de feu (0..100). Absente = ordre d'arrivée conservé. */
  x?: number;
}

export type SymmetrySide = "normal" | "mirror";

/** Canaux concernés par la symétrie : le pan et son canal fin (sinon le fin ne suivrait pas). */
export const MIRRORED_CHANNEL_TYPES = ["pan", "pan_fine"] as const;

export function isMirroredChannel(type: string): boolean {
  return (MIRRORED_CHANNEL_TYPES as readonly string[]).includes(type);
}

export function clampDmx(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Côté de chaque lyre : la moitié droite (au sens du plan de feu) est en miroir. */
export function symmetrySides(targets: SymmetryTarget[]): Map<string, SymmetrySide> {
  const ordered = targets
    .map((target, index) => ({ target, index }))
    .sort((a, b) => {
      const ax = a.target.x;
      const bx = b.target.x;
      if (typeof ax === "number" && typeof bx === "number" && ax !== bx) return ax - bx;
      return a.index - b.index; // tri stable : à égalité ou sans position, l'ordre d'arrivée
    })
    .map((entry) => entry.target);

  const mirrored = Math.floor(ordered.length / 2);
  const firstMirrored = ordered.length - mirrored;
  const sides = new Map<string, SymmetrySide>();
  ordered.forEach((target, rank) => sides.set(target.id, rank >= firstMirrored ? "mirror" : "normal"));
  return sides;
}

/** Valeur DMX à envoyer à une lyre pour une consigne de pan donnée. */
export function sidedValue(value: number, side: SymmetrySide): number {
  const v = clampDmx(value);
  return side === "mirror" ? 255 - v : v;
}

/** Consigne de pan → valeur par lyre (clé = id de la lyre). */
export function symmetricPanValues(value: number, targets: SymmetryTarget[]): Record<string, number> {
  const sides = symmetrySides(targets);
  const result: Record<string, number> = {};
  targets.forEach((target) => {
    result[target.id] = sidedValue(value, sides.get(target.id) ?? "normal");
  });
  return result;
}
