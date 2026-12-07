// ─────────────────────────────────────────────────────────────────────────
// groupSelectors.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:unit (découvert par tests/run-all.ts)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  buildGroupCreatePayload,
  buildGroupPayload,
  dbIdFromSelectionKey,
  fixtureDbId,
  getGroupById,
  getGroupForFixture,
  insertGroupState,
  isServerGroupId,
  makeLocalGroupId,
  moveFixturesToGroup,
  removeGroupState,
  remapGroupId,
  resolveGroupAlias,
  resolveSelectionKeys,
  setGroupFixtureIds,
  type CanvasNodeRef,
  type FixtureRef,
} from "../src/lib/groupSelectors";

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

const fixtures: FixtureRef[] = [
  { id: 1, nodeId: "fixture-1" },
  { id: 2 },
  { id: 7, nodeId: "fixture-7" },
];
const canvas: CanvasNodeRef[] = [{ id: "fixture-1712345", data: { fixtureId: 2 } }];

type G = { id: string; name: string; color: string; fixtureIds: string[]; order: number };
const groups = (): G[] => [
  { id: "10", name: "Face", color: "#fff", fixtureIds: ["1", "2"], order: 0 },
  { id: "11", name: "Douche", color: "#3b82f6", fixtureIds: ["7"], order: 1 },
  { id: "groupe-local", name: "Local", color: "#22d3ee", fixtureIds: [], order: 2 },
];

// ── fixtureDbId ──
test("fixtureDbId renvoie l'id DB numérique", () => {
  assert.equal(fixtureDbId({ id: 7 }), 7);
});

test("fixtureDbId refuse un id non entier ou non positif", () => {
  assert.equal(fixtureDbId({ id: 0 }), null);
  assert.equal(fixtureDbId({ id: -3 }), null);
  assert.equal(fixtureDbId({ id: 1.5 }), null);
  assert.equal(fixtureDbId({ id: Number.NaN }), null);
});

// ── dbIdFromSelectionKey ──
test("dbIdFromSelectionKey convertit un nodeId fixture-<id>", () => {
  assert.equal(dbIdFromSelectionKey("fixture-7", fixtures), 7);
});

test("dbIdFromSelectionKey convertit un id numérique connu", () => {
  assert.equal(dbIdFromSelectionKey("2", fixtures), 2);
});

test("dbIdFromSelectionKey convertit un nœud canevas via data.fixtureId", () => {
  assert.equal(dbIdFromSelectionKey("fixture-1712345", fixtures, canvas), 2);
});

test("dbIdFromSelectionKey renvoie null pour une clé inconnue (aucune supposition)", () => {
  assert.equal(dbIdFromSelectionKey("fixture-999", fixtures), null);
  assert.equal(dbIdFromSelectionKey("42", fixtures), null);
  assert.equal(dbIdFromSelectionKey("abc", fixtures), null);
  assert.equal(dbIdFromSelectionKey("fixture-1712345", fixtures), null);
});

test("resolveSelectionKeys sépare les ids résolus et les clés refusées", () => {
  const result = resolveSelectionKeys(["fixture-1", "fixture-1", "bogus", "7"], fixtures);
  assert.deepEqual(result, { ids: [1, 7], refused: ["bogus"] });
});

// ── getGroupForFixture / getGroupById ──
test("getGroupForFixture renvoie le groupe qui contient l'id", () => {
  assert.equal(getGroupForFixture(groups(), 2)?.id, "10");
  assert.equal(getGroupForFixture(groups(), 7)?.id, "11");
});

test("getGroupForFixture renvoie undefined si aucun groupe ne le contient", () => {
  assert.equal(getGroupForFixture(groups(), 99), undefined);
});

test("getGroupById retrouve un groupe par id", () => {
  assert.equal(getGroupById(groups(), "11")?.name, "Douche");
  assert.equal(getGroupById(groups(), 10)?.name, "Face");
  assert.equal(getGroupById(groups(), "nope"), undefined);
});

// ── moveFixturesToGroup (exclusivité) ──
test("moveFixturesToGroup retire le projecteur de l'ancien groupe", () => {
  const result = moveFixturesToGroup(groups(), ["2"], "11");
  assert.ok(result);
  assert.deepEqual(result.groups.find((g) => g.id === "10")?.fixtureIds, ["1"]);
  assert.deepEqual(result.groups.find((g) => g.id === "11")?.fixtureIds, ["7", "2"]);
});

test("moveFixturesToGroup garantit un seul groupe par projecteur", () => {
  const result = moveFixturesToGroup(groups(), ["1", "2", "7"], "groupe-local");
  assert.ok(result);
  const owners = result.groups.flatMap((g) => g.fixtureIds.map((id) => [id, g.id] as const));
  const ids = owners.map(([id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(getGroupForFixture(result.groups, 1)?.id, "groupe-local");
});

test("moveFixturesToGroup n'ajoute pas de doublon et ne signale que les groupes modifiés", () => {
  const result = moveFixturesToGroup(groups(), ["1", "1"], "10");
  assert.ok(result);
  assert.deepEqual(result.groups.find((g) => g.id === "10")?.fixtureIds, ["1", "2"]);
  assert.deepEqual(result.changed, []);
});

test("moveFixturesToGroup renvoie changed = seulement les groupes touchés", () => {
  const result = moveFixturesToGroup(groups(), ["7"], "10");
  assert.ok(result);
  assert.deepEqual(result.changed.map((g) => g.id).sort(), ["10", "11"]);
});

test("moveFixturesToGroup renvoie null si le groupe cible n'existe pas", () => {
  assert.equal(moveFixturesToGroup(groups(), ["1"], "absent"), null);
});

test("moveFixturesToGroup ne modifie pas le tableau d'origine", () => {
  const source = groups();
  moveFixturesToGroup(source, ["2"], "11");
  assert.deepEqual(source[0].fixtureIds, ["1", "2"]);
});

// ── remapGroupId (id local -> id serveur) ──
test("remapGroupId conserve niveau, mute, couleur et sélection", () => {
  const state = {
    dmxGroups: [{ id: "local-1", name: "G", color: "#22d3ee", fixtureIds: [], order: 0 }],
    groupLevels: { "local-1": 35 },
    groupMutes: { "local-1": true },
    groupColors: { "local-1": "#ff0000" },
    selectedStageGroup: "local-1",
  };
  const next = remapGroupId(state, "local-1", "12");
  assert.equal(next.dmxGroups[0].id, "12");
  assert.equal(next.groupLevels["12"], 35);
  assert.equal(next.groupMutes["12"], true);
  assert.equal(next.groupColors["12"], "#ff0000");
  assert.equal(next.selectedStageGroup, "12");
  assert.equal("local-1" in next.groupLevels, false);
  assert.equal("local-1" in next.groupColors, false);
});

test("remapGroupId laisse la sélection inchangée si elle pointait ailleurs", () => {
  const state = {
    dmxGroups: [{ id: "local-1", name: "G", color: "#22d3ee", fixtureIds: [], order: 0 }],
    groupLevels: {},
    groupMutes: {},
    groupColors: {},
    selectedStageGroup: "autre",
  };
  assert.equal(remapGroupId(state, "local-1", "12").selectedStageGroup, "autre");
});

test("remapGroupId applique les valeurs par défaut si l'ancien id n'avait pas de valeur", () => {
  const state = {
    dmxGroups: [{ id: "local-1", name: "G", color: "#123456", fixtureIds: [], order: 0 }],
    groupLevels: {},
    groupMutes: {},
    groupColors: {},
    selectedStageGroup: null,
  };
  const next = remapGroupId(state, "local-1", "12");
  assert.equal(next.groupLevels["12"], 80);
  assert.equal(next.groupMutes["12"], false);
  assert.equal(next.groupColors["12"], "#123456");
});

// ── buildGroupPayload (plus de filtrage silencieux) ──
test("buildGroupPayload convertit les clés de sélection en ids DB", () => {
  const result = buildGroupPayload(
    { id: "12", name: "Face", color: "#fff", backendZone: "Face", fixtureIds: ["fixture-1", "fixture-7"] },
    fixtures,
  );
  assert.deepEqual(result, {
    ok: true,
    payload: { id: 12, name: "Face", role: "Face", color: "#fff", fixtureIds: [1, 7] },
  });
});

test("buildGroupPayload refuse et liste les clés non convertibles", () => {
  const result = buildGroupPayload(
    { id: "12", name: "G", color: "#fff", fixtureIds: ["fixture-1", "fixture-404"] },
    fixtures,
  );
  assert.deepEqual(result, { ok: false, refused: ["fixture-404"] });
});

test("buildGroupPayload omet l'id pour un groupe local non encore créé", () => {
  const result = buildGroupPayload({ id: "groupe-local", name: "G", color: "#fff", fixtureIds: [] }, fixtures);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.payload.id, undefined);
});

// ── Annulation / rétablissement des groupes ──
type RG = { id: string; name: string; color: string; fixtureIds: string[]; order: number; backendZone?: string };
const restoreState = (groupsIn: RG[]) => ({
  dmxGroups: groupsIn,
  groupLevels: { "10": 50, "11": 70 } as Record<string, number>,
  groupMutes: { "10": false, "11": true } as Record<string, boolean>,
  groupColors: { "10": "#fff", "11": "#3b82f6" } as Record<string, string>,
  selectedStageGroup: null as string | null,
});

test("buildGroupCreatePayload omet toujours l'id, même si le groupe en avait un", () => {
  const result = buildGroupCreatePayload(
    { id: "10", name: "Face", color: "#fff", backendZone: "Face", fixtureIds: ["fixture-1", "fixture-7"] },
    fixtures,
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.payload.id, undefined);
    assert.deepEqual(result.payload.fixtureIds, [1, 7]);
    assert.equal(result.payload.role, "Face");
    assert.equal(result.payload.name, "Face");
  }
});

test("buildGroupCreatePayload refuse les clés inconnues sans les filtrer", () => {
  const result = buildGroupCreatePayload({ id: "10", name: "G", color: "#fff", fixtureIds: ["fixture-404"] }, fixtures);
  assert.deepEqual(result, { ok: false, refused: ["fixture-404"] });
});

test("isServerGroupId distingue id serveur et id local", () => {
  assert.equal(isServerGroupId("12"), true);
  assert.equal(isServerGroupId("0"), false);
  assert.equal(isServerGroupId("12a"), false);
  assert.equal(isServerGroupId(makeLocalGroupId("local", 1234, "x")), false);
});

test("resolveGroupAlias suit les chaînes et s'arrête sur un cycle", () => {
  const aliases = new Map([["local-a", "local-b"], ["local-b", "12"]]);
  assert.equal(resolveGroupAlias(aliases, "local-a"), "12");
  assert.equal(resolveGroupAlias(aliases, "99"), "99");
  const cyclic = new Map([["x", "y"], ["y", "x"]]);
  assert.ok(["x", "y"].includes(resolveGroupAlias(cyclic, "x")));
});

test("removeGroupState retire niveau, mute, couleur, renumérote et vide la sélection visée", () => {
  const state = restoreState([
    { id: "10", name: "A", color: "#fff", fixtureIds: ["1"], order: 0 },
    { id: "11", name: "B", color: "#3b82f6", fixtureIds: ["7"], order: 1 },
  ]);
  const next = removeGroupState({ ...state, selectedStageGroup: "10" }, "10");
  assert.deepEqual(next.dmxGroups.map((g) => [g.id, g.order]), [["11", 0]]);
  assert.equal("10" in next.groupLevels, false);
  assert.equal("10" in next.groupMutes, false);
  assert.equal("10" in next.groupColors, false);
  assert.equal(next.groupLevels["11"], 70);
  assert.equal(next.selectedStageGroup, null);
});

test("insertGroupState réinsère à la position d'origine avec ses valeurs et renumérote", () => {
  const state = restoreState([
    { id: "11", name: "B", color: "#3b82f6", fixtureIds: [], order: 0 },
  ]);
  const restored: RG = { id: "10", name: "A", color: "#fff", fixtureIds: [], order: 0 };
  const next = insertGroupState(state, restored, 0, { level: 50, mute: false, color: "#fff" }, true);
  assert.deepEqual(next.dmxGroups.map((g) => [g.id, g.order]), [["10", 0], ["11", 1]]);
  assert.equal(next.groupLevels["10"], 50);
  assert.equal(next.groupMutes["10"], false);
  assert.equal(next.selectedStageGroup, "10");
});

test("insertGroupState ne duplique pas un groupe déjà présent", () => {
  const state = restoreState([{ id: "10", name: "A", color: "#fff", fixtureIds: [], order: 0 }]);
  const next = insertGroupState(state, { id: "10", name: "A", color: "#fff", fixtureIds: [], order: 0 }, 0, { level: 1, mute: true, color: "#000" }, false);
  assert.equal(next.dmxGroups.length, 1);
  assert.equal(next.groupLevels["10"], 50);
});

test("setGroupFixtureIds ne touche que les groupes listés", () => {
  const groupsIn: RG[] = [
    { id: "10", name: "A", color: "#fff", fixtureIds: ["1"], order: 0 },
    { id: "11", name: "B", color: "#000", fixtureIds: ["7"], order: 1 },
  ];
  const next = setGroupFixtureIds(groupsIn, [{ id: "10", fixtureIds: ["1", "2"] }]);
  assert.deepEqual(next[0].fixtureIds, ["1", "2"]);
  assert.equal(next[1], groupsIn[1]);
});

test("aller-retour : déplacer puis restaurer les appartenances rétablit l'état exact", () => {
  const before: RG[] = [
    { id: "10", name: "A", color: "#fff", fixtureIds: ["1", "2"], order: 0 },
    { id: "11", name: "B", color: "#000", fixtureIds: ["7"], order: 1 },
    { id: "12", name: "C", color: "#111", fixtureIds: [], order: 2 },
  ];
  const moved = moveFixturesToGroup(before, ["2", "7"], "12");
  assert.ok(moved);
  const undone = setGroupFixtureIds(moved!.groups, [
    { id: "10", fixtureIds: ["1", "2"] },
    { id: "11", fixtureIds: ["7"] },
    { id: "12", fixtureIds: [] },
  ]);
  assert.deepEqual(undone, before);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
