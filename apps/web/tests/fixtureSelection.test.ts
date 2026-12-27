// Sélection de projecteurs : une seule source de vérité, partagée par le Patch, Programmer et le plan.
import assert from "node:assert/strict";
import { createStore } from "zustand/vanilla";
import { createUISlice, type UISlice } from "../src/store/slices/uiSlice";

const makeStore = () => createStore<UISlice>()(createUISlice);
const selection = (store: ReturnType<typeof makeStore>) => {
  const { selectedFixtureId, selectedFixtureIds, selectedStageGroup } = store.getState();
  return { id: selectedFixtureId, ids: selectedFixtureIds, group: selectedStageGroup };
};
const EMPTY = { id: null, ids: [], group: null };

// Choix par défaut : seulement tant que rien n'a été choisi
let store = makeStore();
store.getState().selectDefaultFixture("fixture-1");
assert.deepEqual(selection(store), { id: "fixture-1", ids: ["fixture-1"], group: null });

// Une sélection vidée reste vide, quelle que soit la façon de la vider
const clears: Array<(s: UISlice) => void> = [
  (s) => s.selectFixture(null),
  (s) => s.clearFixtureSelection(),
  (s) => s.selectFixtures([]),
  (s) => s.toggleFixtureSelection("fixture-1"),
];
for (const clear of clears) {
  store = makeStore();
  store.getState().selectDefaultFixture("fixture-1");
  clear(store.getState());
  store.getState().selectDefaultFixture("fixture-1");
  assert.deepEqual(selection(store), EMPTY);
}

// Groupe et projecteurs s'excluent, dans les deux sens
store = makeStore();
store.getState().selectFixtures(["fixture-1", "fixture-2"]);
store.getState().setSelectedStageGroup("10");
assert.deepEqual(selection(store), { id: null, ids: [], group: "10" });
store.getState().selectFixture("fixture-2");
assert.deepEqual(selection(store), { id: "fixture-2", ids: ["fixture-2"], group: null });
store.getState().setSelectedStageGroup("10");
store.getState().toggleFixtureSelection("fixture-1");
assert.deepEqual(selection(store), { id: "fixture-1", ids: ["fixture-1"], group: null });

// Fermer le groupe ne touche pas aux projecteurs choisis, et ne ramène pas le choix par défaut
store.getState().setSelectedStageGroup(null);
assert.deepEqual(selection(store), { id: "fixture-1", ids: ["fixture-1"], group: null });

// Sélection multiple : le projecteur principal fait toujours partie de la liste
store.getState().selectFixtures(["fixture-1", "fixture-2"]);
assert.equal(selection(store).id, "fixture-2");
store.getState().selectFixtures(["fixture-1", "fixture-2"], "fixture-1");
assert.equal(selection(store).id, "fixture-1");
store.getState().selectFixtures(["fixture-1"], "fixture-9");
assert.equal(selection(store).id, "fixture-1");

console.log("fixtureSelection: OK");
