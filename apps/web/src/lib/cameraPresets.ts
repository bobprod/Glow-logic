// ─────────────────────────────────────────────────────────────────────────
// cameraPresets.ts — points de vue prédéfinis du visualiseur 3D (ISO, FACE, DESSUS, CÔTÉ).
// Fonctions pures : position et cible calculées à partir des bornes de la scène, sans valeur
// codée en dur liée à un patch particulier.
// ─────────────────────────────────────────────────────────────────────────

export type Vec3 = [number, number, number];
export type CameraViewId = "iso" | "front" | "top" | "side";

export interface SceneBounds {
  min: Vec3;
  max: Vec3;
}

export interface CameraView {
  id: CameraViewId;
  position: Vec3;
  target: Vec3;
}

export const CAMERA_VIEWS: { id: CameraViewId; label: string; title: string }[] = [
  { id: "iso", label: "ISO", title: "Vue isométrique : 3/4 avant, en hauteur" },
  { id: "front", label: "FACE", title: "Face : regard depuis la salle vers la scène" },
  { id: "top", label: "DESSUS", title: "Dessus : plan vertical au-dessus de la scène" },
  { id: "side", label: "CÔTÉ", title: "Côté : profil de la scène" },
];

// Bornes utilisées quand le patch ne contient aucune fixture positionnée.
export const DEFAULT_SCENE_BOUNDS: SceneBounds = {
  min: [-6, 0, -4],
  max: [6, 6, 6],
};

// Direction depuis la cible vers la caméra (non normalisée).
// La scène s'étend vers +z (la salle) ; le mur de scène est en z = -2 (StageEnvironment).
const VIEW_DIRECTIONS: Record<CameraViewId, Vec3> = {
  iso: [1, 0.8, 1],
  front: [0, 0.25, 1],
  top: [0, 1, 0.02], // léger décalage en z : évite un lookAt dégénéré à la verticale
  side: [1, 0.25, 0],
};

// Bornes de OrbitControls dans ThreeCanvas/CameraRig (minDistance 3, maxDistance 50) avec marge.
const MIN_DISTANCE = 4;
const MAX_DISTANCE = 48;

const DEFAULT_FOV_DEG = 45;
const FIT_MARGIN = 1.15;

/**
 * Bornes englobant les points (positions des projecteurs), étendues de `padding` mètres
 * en x et z. Le sol reste à y = 0. Sans point, renvoie `fallback`.
 */
export function sceneBoundsFromPoints(
  points: Vec3[],
  fallback: SceneBounds = DEFAULT_SCENE_BOUNDS,
  padding = 1,
): SceneBounds {
  const finite = points.filter((p) => p.every((v) => Number.isFinite(v)));
  if (finite.length === 0) return fallback;

  const min: Vec3 = [Infinity, 0, Infinity];
  const max: Vec3 = [-Infinity, 0, -Infinity];
  for (const [x, y, z] of finite) {
    min[0] = Math.min(min[0], x);
    max[0] = Math.max(max[0], x);
    min[2] = Math.min(min[2], z);
    max[2] = Math.max(max[2], z);
    max[1] = Math.max(max[1], y);
  }
  min[0] -= padding;
  max[0] += padding;
  min[2] -= padding;
  max[2] += padding;
  max[1] = Math.max(max[1] + padding, 2);
  return { min, max };
}

/**
 * Position et cible d'un point de vue. La caméra recule juste assez pour que la sphère
 * englobant les bornes tienne dans le champ vertical (fovDeg).
 */
export function cameraViewFor(
  id: CameraViewId,
  bounds: SceneBounds = DEFAULT_SCENE_BOUNDS,
  fovDeg = DEFAULT_FOV_DEG,
): CameraView {
  const target: Vec3 = [
    (bounds.min[0] + bounds.max[0]) / 2,
    (bounds.min[1] + bounds.max[1]) / 2,
    (bounds.min[2] + bounds.max[2]) / 2,
  ];
  const half: Vec3 = [
    (bounds.max[0] - bounds.min[0]) / 2,
    (bounds.max[1] - bounds.min[1]) / 2,
    (bounds.max[2] - bounds.min[2]) / 2,
  ];
  const radius = Math.max(Math.hypot(half[0], half[1], half[2]), 1);
  const halfFov = (fovDeg * Math.PI) / 360;
  const distance = clamp((radius * FIT_MARGIN) / Math.sin(halfFov), MIN_DISTANCE, MAX_DISTANCE);

  const dir = VIEW_DIRECTIONS[id];
  const length = Math.hypot(dir[0], dir[1], dir[2]);
  const position: Vec3 = [
    target[0] + (dir[0] / length) * distance,
    target[1] + (dir[1] / length) * distance,
    target[2] + (dir[2] / length) * distance,
  ];
  return { id, position, target };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
