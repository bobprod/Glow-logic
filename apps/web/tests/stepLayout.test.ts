// ─────────────────────────────────────────────────────────────────────────
// stepLayout.test.ts — chaque étape DESIGN n'affiche que ses propres outils.
// Trois étapes : Patch, Programmer (plan + placement inclus), Séquencer.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { stepLayout, stepHasPanels } from "../src/lib/stepLayout";

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("stepLayout\n");

check("Patch : aucun plan, aucune timeline, liste à droite et barre en bas", () => {
  const l = stepLayout("patch");
  assert.equal(l.stage, "none");
  assert.equal(l.timeline, "hidden");
  assert.equal(l.rightDrawer, "fixtures");
  assert.equal(l.bottomDrawer, "controls");
});

check("Programmer : plan de feu (sélection ou édition), Looks à droite, CONTROLES en bas", () => {
  const l = stepLayout("program");
  assert.equal(l.stage, "plan");
  assert.equal(l.rightDrawer, "looks");
  assert.equal(l.bottomDrawer, "controls");
  assert.equal(l.controlsDrawer, true);
  assert.equal(l.looksPanel, true);
  assert.equal(l.timeline, "hidden");
});

check("Séquencer : timeline en grand, sans plan ni tiroirs", () => {
  const l = stepLayout("sequence");
  assert.equal(l.timeline, "fill");
  assert.equal(l.stage, "none");
  assert.equal(l.rightDrawer, "none");
  assert.equal(l.bottomDrawer, "none");
});

check("Mode Smart (Perform) : la timeline reste en bandeau bas", () => {
  for (const step of ["patch", "program", "sequence", "advanced"] as const) {
    assert.equal(stepLayout(step, "smart").timeline, "dock", step);
  }
});

check("Raccourcis : Maj+Tab et 1/2 actifs sur Patch et Programmer, pas sur Séquencer", () => {
  assert.deepEqual(stepHasPanels("patch"), { bottom: true, right: true });
  assert.deepEqual(stepHasPanels("program"), { bottom: true, right: true });
  assert.deepEqual(stepHasPanels("sequence"), { bottom: false, right: false });
});

console.log(failures === 0 ? "\n✅ stepLayout : tous les checks passent" : `\n❌ stepLayout : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
