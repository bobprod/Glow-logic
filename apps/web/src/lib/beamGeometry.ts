// ─────────────────────────────────────────────────────────────────────────
// beamGeometry.ts — géométrie pure d'un faisceau de projecteur (sans three.js).
//
// Sert au simulateur 3D : où le faisceau touche le sol, quelle taille a la tache lumineuse,
// quelle longueur de cône dessiner, et quelle opacité selon le niveau. Testé en node.
//
// Repère : x = droite, y = haut, z = vers le public. Le sol est le plan y = 0.
// ─────────────────────────────────────────────────────────────────────────

export type Vec3 = [number, number, number];

export interface FloorHit {
  /** Point d'impact au sol (repère monde). */
  x: number;
  z: number;
  /** Distance entre la source et le sol, le long du faisceau. */
  distance: number;
  /** Rayon de la tache perpendiculaire au faisceau. */
  radius: number;
  /** Étirement de la tache dans le sens horizontal du faisceau (1 = faisceau vertical). */
  stretch: number;
  /** Orientation horizontale du faisceau (rotation autour de y). */
  yaw: number;
}

/** Plus petite pente descendante acceptée : en dessous, le faisceau est jugé parallèle au sol. */
const MIN_DESCENT = 0.02;
/** Au-delà de cet étirement la tache est une traînée infinie : on la borne. */
const MIN_INCIDENCE = 0.15;

/**
 * Direction du faisceau d'une tête mobile. `pan` tourne autour de y, puis `tilt` autour de x.
 * `side` = -1 : lyre suspendue (le faisceau pointe vers le bas à tilt 0),
 *           +1 : lyre posée au sol (le faisceau pointe vers le haut à tilt 0).
 */
export function headDirection(pan: number, tilt: number, side: 1 | -1): Vec3 {
  const sinT = Math.sin(tilt);
  return [side * sinT * Math.sin(pan), side * Math.cos(tilt), side * sinT * Math.cos(pan)];
}

/** Impact d'un faisceau sur le sol, ou null s'il ne descend pas vers le sol. */
export function beamFloorHit(origin: Vec3, dir: Vec3, halfAngle: number): FloorHit | null {
  const length = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(length > 1e-6) || !(origin[1] > 0)) return null;
  const nx = dir[0] / length;
  const ny = dir[1] / length;
  const nz = dir[2] / length;
  if (ny > -MIN_DESCENT) return null;

  const distance = origin[1] / -ny;
  const incidence = Math.max(-ny, MIN_INCIDENCE); // 1 = vertical
  return {
    x: origin[0] + nx * distance,
    z: origin[2] + nz * distance,
    distance,
    radius: Math.max(0.05, distance * Math.tan(halfAngle)),
    stretch: 1 / incidence,
    yaw: Math.atan2(nx, nz),
  };
}

/** Longueur du cône à dessiner : jusqu'au sol s'il y en a un, sinon une longueur de repli. */
export function beamLength(hit: FloorHit | null, fallback: number, max = 40): number {
  return Math.min(hit ? hit.distance : fallback, max);
}

/** Demi-angle d'un faisceau (rad) d'après la valeur DMX de zoom (0 = serré, 255 = large). */
export function beamHalfAngle(zoom: number | undefined, narrow = 0.07, wide = 0.45, fallback = 0.16): number {
  if (zoom === undefined || !Number.isFinite(zoom)) return fallback;
  const t = Math.max(0, Math.min(255, zoom)) / 255;
  return narrow + t * (wide - narrow);
}

/** Opacité du faisceau visible : nulle sous le seuil (lyre éteinte), puis progressive. */
export function beamOpacity(level: number, max = 0.4): number {
  if (!Number.isFinite(level) || level <= 0.01) return 0;
  return Math.min(1, level) ** 1.2 * max;
}
