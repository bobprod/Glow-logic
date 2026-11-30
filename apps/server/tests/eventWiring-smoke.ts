import assert from "node:assert/strict";

// ============================================================
// eventWiring — non-régression des événements auparavant morts
// ------------------------------------------------------------
// - applyBlackout (partagé socket + OSC /glow/blackout) émet bien smart:blackout.
// - ingestSyncClock (utilisé par /glow/bpm et smart:bpm) met à jour l'horloge serveur.
// Exécution : `npm run test:wiring` (base temporaire via test-env).
// ============================================================

import { applyBlackout } from "../services/liveControl";
import { ingestSyncClock, getSyncClockState } from "../services/syncClock";

type Emitted = { event: string; payload: unknown };
const emitted: Emitted[] = [];
// Faux serveur Socket.IO : on enregistre seulement les émissions.
const fakeIo = { emit: (event: string, payload: unknown) => { emitted.push({ event, payload }); } } as any;

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("eventWiring-smoke\n");

check("blackout : applyBlackout(true) émet smart:blackout {active:true}", () => {
  emitted.length = 0;
  applyBlackout(fakeIo, true);
  const hit = emitted.find((e) => e.event === "smart:blackout");
  assert.ok(hit, "aucun smart:blackout émis");
  assert.deepEqual(hit!.payload, { active: true });
});

check("blackout : applyBlackout(false) émet smart:blackout {active:false}", () => {
  emitted.length = 0;
  applyBlackout(fakeIo, false);
  const hit = emitted.find((e) => e.event === "smart:blackout");
  assert.deepEqual(hit?.payload, { active: false });
});

check("bpm : ingestSyncClock met à jour le tempo serveur (source unique)", () => {
  ingestSyncClock({ bpm: 140, source: "manual" });
  assert.equal(getSyncClockState().bpm, 140);
});

check("bpm : valeur hors bornes clampée 20..300", () => {
  ingestSyncClock({ bpm: 999, source: "manual" });
  assert.equal(getSyncClockState().bpm, 300);
  ingestSyncClock({ bpm: 128, source: "manual" });
});

check("bpm : valeur non numérique ignorée (tempo inchangé)", () => {
  ingestSyncClock({ bpm: 128, source: "manual" });
  ingestSyncClock({ bpm: NaN, source: "manual" });
  assert.equal(getSyncClockState().bpm, 128);
});

console.log(failures === 0 ? "\n✅ eventWiring-smoke : tous les checks passent" : `\n❌ eventWiring-smoke : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
