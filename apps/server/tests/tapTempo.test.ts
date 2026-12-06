import assert from "node:assert/strict";

// ============================================================
// tapTempo — BPM à partir de tapotements (PHASE 2)
// Temps injecté par l'appelant (aucun Date.now()).
// Exécution : `npm run test:tap`.
// ============================================================

import { TapTempo } from "../core/inputs/tap";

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

check("(a) un seul tap ne donne pas de BPM", () => {
  const tap = new TapTempo();
  assert.equal(tap.tap(0), null);
});

check("(b) deux taps à 500 ms donnent 120 bpm", () => {
  const tap = new TapTempo();
  tap.tap(0);
  const bpm = tap.tap(500);
  assert.ok(bpm !== null && Math.abs(bpm - 120) < 1e-9, `reçu ${bpm}`);
});

check("(c) quatre taps réguliers donnent 120 bpm", () => {
  const tap = new TapTempo();
  let bpm: number | null = null;
  for (const t of [0, 500, 1000, 1500]) bpm = tap.tap(t);
  assert.ok(bpm !== null && Math.abs(bpm - 120) < 1e-9, `reçu ${bpm}`);
});

check("(d) fenêtre glissante : seuls les 8 derniers intervalles comptent", () => {
  const tap = new TapTempo({ windowSize: 8 });
  let t = 0;
  tap.tap(t);
  for (let i = 0; i < 4; i += 1) { t += 1000; tap.tap(t); }
  let bpm: number | null = null;
  for (let i = 0; i < 8; i += 1) { t += 500; bpm = tap.tap(t); }
  assert.ok(bpm !== null && Math.abs(bpm - 120) < 1e-9, `reçu ${bpm}`);
});

check("(e) pause au-delà de resetAfterMs : l'historique repart de zéro", () => {
  const tap = new TapTempo({ resetAfterMs: 2000 });
  tap.tap(0);
  tap.tap(500);
  assert.equal(tap.tap(3000), null, "le tap après une longue pause ne donne pas de BPM");
  const bpm = tap.tap(3500);
  assert.ok(bpm !== null && Math.abs(bpm - 120) < 1e-9, `reçu ${bpm}`);
});

check("(f) double tap absurde (< 200 ms, soit plus de 300 bpm) est ignoré", () => {
  const tap = new TapTempo();
  tap.tap(0);
  tap.tap(500);
  const before = tap.tap(1000);
  const afterDouble = tap.tap(1050);
  assert.ok(before !== null && Math.abs(before - 120) < 1e-9);
  assert.equal(afterDouble, before, "le double tap ne modifie pas l'estimation");
});

check("(g) reset() vide l'historique", () => {
  const tap = new TapTempo();
  tap.tap(0);
  tap.tap(500);
  tap.reset();
  assert.equal(tap.tap(1000), null);
});

console.log(failures === 0 ? "\n✅ tapTempo : tous les checks passent" : `\n❌ tapTempo : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
