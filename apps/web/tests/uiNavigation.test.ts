// ─────────────────────────────────────────────────────────────────────────
// uiNavigation.test.ts — non-régression : proView et designStep sont indépendants.
//   Exécution :  npm run test:all  (depuis apps/web, via run-all.ts)
// Avant : setDesignStep forçait proView (vue Manuel/Smart) à chaque changement
// d'étape Design, ce qui faisait diverger la navigation affichée.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { createUISlice, type UISlice } from "../src/store/slices/uiSlice";

// Store minimal sans zustand : même contrat set/get que le slice utilise.
function makeSlice(): { state: UISlice } {
  const holder = { state: {} as UISlice };
  const set = (partial: Partial<UISlice> | ((s: UISlice) => Partial<UISlice>)) => {
    const patch = typeof partial === "function" ? partial(holder.state) : partial;
    holder.state = { ...holder.state, ...patch };
  };
  const get = () => holder.state;
  holder.state = (createUISlice as unknown as (s: typeof set, g: typeof get, a: unknown) => UISlice)(set, get, undefined);
  return holder;
}

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("uiNavigation\n");

check("setDesignStep ne modifie pas proView", () => {
  const h = makeSlice();
  h.state.setProView("visualizer");
  h.state.setDesignStep("program");
  assert.equal(h.state.designStep, "program");
  assert.equal(h.state.proView, "visualizer", "proView ne doit pas suivre l'étape Design");
});

check("setDesignStep('advanced') ne force pas proView='canvas'", () => {
  const h = makeSlice();
  h.state.setProView("patch");
  h.state.setDesignStep("advanced");
  assert.equal(h.state.designStep, "advanced");
  assert.equal(h.state.proView, "patch");
});

check("setProView reste indépendant de designStep", () => {
  const h = makeSlice();
  h.state.setDesignStep("sequence");
  h.state.setProView("canvas");
  assert.equal(h.state.designStep, "sequence");
  assert.equal(h.state.proView, "canvas");
});

console.log(failures === 0 ? "\n✅ uiNavigation : tous les checks passent" : `\n❌ uiNavigation : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
