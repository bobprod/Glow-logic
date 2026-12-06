// Tests du lecteur de mouvement (démarrage, ticks, arrêt). Lancer : npx ts-node --transpile-only --compiler-options "{\"module\":\"CommonJS\"}" tests/sceneMotionPlayer.test.ts
import assert from 'node:assert/strict';
import { isSceneMotionPlaying, startSceneMotionPlayback, stopSceneMotionPlayback } from '../src/lib/sceneMotionPlayer';
import type { SceneMotion } from '../src/lib/sceneMotion';

const motion: SceneMotion = {
  durationMs: 200,
  frames: [
    { offsetMs: 0, writes: [{ universe: 1, channel: 1, value: 10 }] },
    { offsetMs: 100, writes: [{ universe: 1, channel: 1, value: 90 }] },
  ],
};

const now = () => 0;
const applied: number[] = [];
const apply = (writes: { value: number }[]) => applied.push(writes[0].value);

// Démarrage : une écriture immédiate à t = 0, puis le pad joue.
startSceneMotionPlayback(7, motion, apply, now, 10_000); // tick long : on contrôle les ticks à la main
assert.equal(isSceneMotionPlaying(7), true);
assert.deepEqual(applied, [10], 'un premier tick immédiat au démarrage');
console.log('✅ démarrage : premier état écrit tout de suite, le pad joue');

stopSceneMotionPlayback(7);
assert.equal(isSceneMotionPlaying(7), false);
console.log('✅ arrêt : le pad ne joue plus');

// Arrêter un pad qui ne joue pas ne fait rien.
assert.doesNotThrow(() => stopSceneMotionPlayback(99));
console.log('✅ arrêt sans lecture : sans effet');

// Redémarrer le même pad remplace la lecture précédente (pas de double timer).
startSceneMotionPlayback(8, motion, apply, now, 10_000);
startSceneMotionPlayback(8, motion, apply, now, 10_000);
assert.equal(isSceneMotionPlaying(8), true);
stopSceneMotionPlayback(8);
assert.equal(isSceneMotionPlaying(8), false);
console.log('✅ redémarrage : une seule lecture par pad');

console.log('\nTous les tests sceneMotionPlayer passent.');
