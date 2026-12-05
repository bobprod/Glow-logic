// Tests du mouvement de scène (capture, fin de capture, lecture en boucle). Lancer : npx ts-node --transpile-only --compiler-options "{\"module\":\"CommonJS\"}" tests/sceneMotion.test.ts
import assert from 'node:assert/strict';
import {
  finishSceneMotionCapture,
  motionWritesAt,
  sampleSceneMotion,
  startSceneMotionCapture,
} from '../src/lib/sceneMotion';

// Capture : pan (canal 1) qui passe de 0 à 100 à 100 ms, puis 200 à 200 ms.
const capture = startSceneMotionCapture();
sampleSceneMotion(capture, 0, [{ universe: 1, channel: 1, value: 0 }]);
sampleSceneMotion(capture, 50, [{ universe: 1, channel: 1, value: 0 }]); // pas de changement : ignoré
sampleSceneMotion(capture, 100, [{ universe: 1, channel: 1, value: 100 }]);
sampleSceneMotion(capture, 200, [{ universe: 1, channel: 1, value: 200 }]);

const motion = finishSceneMotionCapture(capture, 300);
assert.ok(motion, 'une capture avec des images doit produire un mouvement');
assert.equal(motion.durationMs, 300);
assert.equal(motion.frames.length, 3, 'l\'image sans changement doit être ignorée');
console.log('✅ capture : images sans changement ignorées, durée = fin - début');

// Lecture : état à un instant donné = dernière image dont l\'offset est <= t.
assert.equal(motionWritesAt(motion, 0)[0].value, 0);
assert.equal(motionWritesAt(motion, 99)[0].value, 0);
assert.equal(motionWritesAt(motion, 150)[0].value, 100);
assert.equal(motionWritesAt(motion, 250)[0].value, 200);
console.log('✅ lecture : valeur correcte entre les images');

// Boucle : 310 ms = 10 ms dans la boucle, donc la valeur de départ.
assert.equal(motionWritesAt(motion, 310)[0].value, 0);
assert.equal(motionWritesAt(motion, 450)[0].value, 100);
console.log('✅ boucle : le temps revient au début après la durée');

// Copie : modifier la scène ne modifie pas la capture.
motion.frames[0].writes[0].value = 42;
assert.equal(capture.frames[0].writes[0].value, 0);
console.log('✅ copie : la scène ne partage pas les objets de la capture');

// Cas vides.
assert.equal(finishSceneMotionCapture(startSceneMotionCapture(), 500), null);
assert.deepEqual(motionWritesAt({ durationMs: 100, frames: [] }, 50), []);
assert.equal(finishSceneMotionCapture(capture, capture.startMs), null);
console.log('✅ cas vides : pas de capture, pas d\'images ou durée nulle');

console.log('\nTous les tests sceneMotion passent.');
