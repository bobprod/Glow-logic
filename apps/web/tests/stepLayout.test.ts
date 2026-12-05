// ─────────────────────────────────────────────────────────────────────────
// stepLayout.test.ts — chaque étape DESIGN n'affiche que ses propres outils.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { stepLayout, stepHasPanels } from "../src/lib/stepLayout";

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("stepLayout\n");

check("Patch : aucun plan, aucune timeline", () => {
  const l = stepLayout("patch");
  assert.equal(l.stage, "none");
  assert.equal(l.timeline, "hidden");
});

check("Placer : plan en édition + métriques, sans timeline ni looks", () => {
  const l = stepLayout("place");
  assert.equal(l.stage, "edit");
  assert.equal(l.buildMetrics, true);
  assert.equal(l.timeline, "hidden");
  assert.equal(l.looksPanel, false);
  assert.equal(l.controlsDrawer, false);
});

check("Programmer : plan en sélection + réglages + looks, sans timeline", () => {
  const l = stepLayout("program");
  assert.equal(l.stage, "select");
  assert.equal(l.controlsDrawer, true);
  assert.equal(l.looksPanel, true);
  assert.equal(l.timeline, "hidden");
  assert.equal(l.buildMetrics, false);
});

check("Séquencer : timeline en grand, sans plan", () => {
  const l = stepLayout("sequence");
  assert.equal(l.timeline, "fill");
  assert.equal(l.stage, "none");
  assert.equal(l.looksPanel, false);
});

check("Mode Smart (Perform) : la timeline reste en bandeau bas", () => {
  for (const step of ["patch", "place", "program", "sequence", "advanced"] as const) {
    assert.equal(stepLayout(step, "smart").timeline, "dock", step);
  }
});

check("Raccourcis : Maj+Tab et 1/2 seulement à l'étape Programmer", () => {
  assert.deepEqual(stepHasPanels("program"), { bottom: true, right: true });
  assert.deepEqual(stepHasPanels("place"), { bottom: false, right: false });
  assert.deepEqual(stepHasPanels("sequence"), { bottom: false, right: false });
});

console.log(failures === 0 ? "\n✅ stepLayout : tous les checks passent" : `\n❌ stepLayout : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
