import assert from "node:assert/strict";

// ============================================================
// Adaptateurs httpSync et audio (PHASE 2)
// httpSync reprend les bornes de ingestSyncClock (services/syncClock.ts).
// Exécution : `npm run test:inputs`.
// ============================================================

import { parseHttpSyncInput } from "../core/inputs/httpSync";
import { parseAudioTempoEstimate } from "../core/inputs/audio";

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`  ❌ ${name}\n     ${(err as Error).message}`);
  }
}

check("(a) httpSync : bpm borné à 20-300, phase bornée à 0-1, confiance par défaut 1", () => {
  const high = parseHttpSyncInput({ bpm: 500 }, 0);
  assert.equal(high.bpm, 300);
  assert.equal(parseHttpSyncInput({ bpm: 5 }, 0).bpm, 20);
  assert.equal(parseHttpSyncInput({ phase: 1.7 }, 0).phase, 1);
  assert.equal(parseHttpSyncInput({ phase: -0.2 }, 0).phase, 0);
  assert.equal(parseHttpSyncInput({ bpm: 120 }, 0).confidence, 1);
  assert.equal(parseHttpSyncInput({ bpm: 120, confidence: 2 }, 0).confidence, 1);
});

check("(b) httpSync : valeurs non numériques ignorées, source et horodatage conservés", () => {
  const obs = parseHttpSyncInput({ bpm: "abc", phase: undefined }, 42);
  assert.equal(obs.bpm, undefined);
  assert.equal(obs.phase, undefined);
  assert.equal(obs.source, "httpSync");
  assert.equal(obs.at, 42);
});

check("(c) audio : estimation valide acceptée", () => {
  const obs = parseAudioTempoEstimate({ bpm: 120, confidence: 0.7 }, 5);
  assert.deepEqual(obs, { source: "audio", at: 5, bpm: 120, confidence: 0.7 });
});

check("(d) audio : estimation invalide rejetée (bpm hors plage, confiance absente, bpm non numérique)", () => {
  assert.equal(parseAudioTempoEstimate({ bpm: 500, confidence: 0.7 }, 0), null);
  assert.equal(parseAudioTempoEstimate({ bpm: 120 }, 0), null);
  assert.equal(parseAudioTempoEstimate({ bpm: "abc", confidence: 0.7 }, 0), null);
  assert.equal(parseAudioTempoEstimate(null, 0), null);
});

console.log(failures === 0 ? "\n✅ tempoInputs : tous les checks passent" : `\n❌ tempoInputs : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
