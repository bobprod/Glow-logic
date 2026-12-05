// ─────────────────────────────────────────────────────────────────────────
// sceneMotionPlayer.ts — fait tourner le mouvement d'un pad tant qu'il est actif.
//
// Un timer par pad. Il appelle `apply` avec l'état DMX du mouvement à chaque tick
// (le store fournit `apply`, qui écrit sur la sortie). Arrêter le timer ne touche
// pas aux canaux : c'est au store de remettre la scène à son état d'arrêt.
// ─────────────────────────────────────────────────────────────────────────

import type { LightRecWrite } from './lightRec';
import { motionWritesAt, type SceneMotion } from './sceneMotion';

const timers = new Map<number, ReturnType<typeof setInterval>>();

/** Démarre (ou redémarre) la lecture en boucle du mouvement d'un pad. */
export function startSceneMotionPlayback(
  padId: number,
  motion: SceneMotion,
  apply: (writes: LightRecWrite[]) => void,
  now: () => number = Date.now,
  tickMs = 40,
): void {
  stopSceneMotionPlayback(padId);
  const startedAt = now();
  const tick = () => apply(motionWritesAt(motion, now() - startedAt));
  tick();
  timers.set(padId, setInterval(tick, tickMs));
}

/** Arrête la lecture d'un pad. Sans effet s'il ne joue pas. */
export function stopSceneMotionPlayback(padId: number): void {
  const timer = timers.get(padId);
  if (timer === undefined) return;
  clearInterval(timer);
  timers.delete(padId);
}

export function isSceneMotionPlaying(padId: number): boolean {
  return timers.has(padId);
}
