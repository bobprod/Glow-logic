// ─────────────────────────────────────────────────────────────────────────
// sceneMotion.ts — mouvement enregistré d'une scène (lyres qui bougent, couleurs).
//
// Logique pure (aucune dépendance React ni store) : testable sous node.
//   • on capture les écritures DMX pendant qu'on programme (réutilise lightRec) ;
//   • une fois arrêtée, la capture devient un SceneMotion lié à un pad ;
//   • à la lecture, motionWritesAt donne l'état DMX à un instant donné, en boucle.
//
// Chaque image enregistrée contient TOUS les canaux suivis à cet instant : l'état
// à un instant t est donc la dernière image dont l'offset est <= t.
// ─────────────────────────────────────────────────────────────────────────

import {
  pushLightRecSample,
  startLightRecCapture,
  type LightRecCapture,
  type LightRecFrame,
  type LightRecWrite,
} from './lightRec';

/** Mouvement d'une scène : durée de la boucle et images horodatées. */
export interface SceneMotion {
  durationMs: number;
  frames: LightRecFrame[];
}

/** Démarre une capture de mouvement (la capture commence à t = 0). */
export function startSceneMotionCapture(): LightRecCapture {
  return startLightRecCapture('scene-motion', 0);
}

/** Ajoute l'état courant des canaux suivis à la capture. Retourne true si une image a été ajoutée. */
export function sampleSceneMotion(
  capture: LightRecCapture,
  tMs: number,
  writes: LightRecWrite[],
): boolean {
  return pushLightRecSample(capture, tMs, writes);
}

/**
 * Termine la capture. Null si rien n'a été enregistré ou si la durée est nulle.
 * Les images sont copiées pour que la scène ne partage pas d'objets avec la capture.
 */
export function finishSceneMotionCapture(capture: LightRecCapture, endMs: number): SceneMotion | null {
  const durationMs = Math.round(endMs - capture.startMs);
  if (capture.frames.length === 0 || durationMs <= 0) return null;
  return {
    durationMs,
    frames: capture.frames.map((frame) => ({
      offsetMs: frame.offsetMs,
      writes: frame.writes.map((write) => ({ ...write })),
    })),
  };
}

/**
 * État DMX du mouvement à l'instant elapsedMs, en boucle sur durationMs.
 * Avant la première image, ou sans image, renvoie une liste vide.
 */
export function motionWritesAt(motion: SceneMotion, elapsedMs: number): LightRecWrite[] {
  if (motion.frames.length === 0 || motion.durationMs <= 0) return [];
  const t = ((elapsedMs % motion.durationMs) + motion.durationMs) % motion.durationMs;
  let current: LightRecFrame | null = null;
  for (const frame of motion.frames) {
    if (frame.offsetMs > t) break;
    current = frame;
  }
  return current ? current.writes : [];
}
