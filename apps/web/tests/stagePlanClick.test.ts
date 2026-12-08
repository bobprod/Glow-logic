// ─────────────────────────────────────────────────────────────────────────
// stagePlanClick.test.ts — décision du clic sur la pastille texte d'un projecteur du plan.
//   Exécution :  npm run test:unit (découvert par tests/run-all.ts)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { resolveFixtureClick, type FixtureRef, type GroupRef } from "../src/lib/groupSelectors";

let failures = 0;
function test(label: string, fn: () => void): void {
  try {
    fn();
    console.log(`✅ ${label}`);
  } catch (err) {
    failures++;
    console.log(`❌ ${label} — ${err instanceof Error ? err.message : String(err)}`);
  }
}

type G = GroupRef & { name: string };
const groups = (): G[] => [
  { id: "10", name: "Face", fixtureIds: ["1"] },
  { id: "11", name: "Piste", fixtureIds: ["2"] },
];

test("projecteur dans un groupe : la pastille ouvre le groupe", () => {
  const fixture: FixtureRef = { id: 1, nodeId: "fixture-1" };
  const result = resolveFixtureClick(fixture, groups());
  assert.equal(result.target, "group");
  assert.equal(result.group?.name, "Face");
});

test("projecteur sans groupe : la pastille sélectionne le projecteur", () => {
  const fixture: FixtureRef = { id: 9, nodeId: "fixture-9" };
  const result = resolveFixtureClick(fixture, groups());
  assert.equal(result.target, "fixture");
  assert.equal(result.group, undefined);
});

test("le nodeId seul ne rattache pas au groupe (id DB uniquement)", () => {
  const groupWithNodeId: G[] = [{ id: "10", name: "Face", fixtureIds: ["fixture-1"] }];
  const fixture: FixtureRef = { id: 1, nodeId: "fixture-1" };
  assert.equal(resolveFixtureClick(fixture, groupWithNodeId).target, "fixture");
});

test("résultat stable : deux appels identiques donnent la même décision", () => {
  const fixture: FixtureRef = { id: 2, nodeId: "fixture-2" };
  const a = resolveFixtureClick(fixture, groups());
  const b = resolveFixtureClick(fixture, groups());
  assert.equal(a.target, b.target);
  assert.equal(a.group?.id, b.group?.id);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
