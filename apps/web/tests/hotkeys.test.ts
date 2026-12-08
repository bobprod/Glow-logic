import assert from "node:assert/strict";
import {
  SHORTCUTS,
  findDuplicates,
  findShortcut,
  matchesKeys,
  parseKeys,
  type ShortcutDef,
} from "../src/lib/hotkeys/registry";

// Spécification (phase 4) : le registre reprend les touches actuelles de Smart,
// Espace seul ne coupe rien, B et Maj+Espace basculent le blackout, et aucun raccourci ne se double.

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

console.log("hotkeys\n");

test("Espace seul ne déclenche aucun raccourci (D7 résolu)", () => {
  assert.equal(findShortcut({ key: " " }, SHORTCUTS, "smart"), undefined);
});

test("Maj+Espace déclenche le blackout", () => {
  assert.equal(findShortcut({ key: " ", shiftKey: true }, SHORTCUTS, "smart")?.id, "blackout-shift-space");
});

test("b et B déclenchent le blackout", () => {
  assert.equal(findShortcut({ key: "b" }, SHORTCUTS, "smart")?.id, "blackout-b");
  assert.equal(findShortcut({ key: "B", shiftKey: true }, SHORTCUTS, "smart")?.id, "blackout-b");
});

test("Ctrl+b ne déclenche pas le blackout", () => {
  assert.equal(findShortcut({ key: "b", ctrlKey: true }, SHORTCUTS, "smart"), undefined);
});

test("Alt+Maj+Espace déclenche le blackout (comportement conservé : seul Maj compte)", () => {
  assert.equal(findShortcut({ key: " ", shiftKey: true, altKey: true }, SHORTCUTS, "smart")?.id, "blackout-shift-space");
});

test("Ctrl+L bascule le verrou (comportement conservé : modificateurs ignorés)", () => {
  assert.equal(findShortcut({ key: "l", ctrlKey: true }, SHORTCUTS, "smart")?.id, "show-lock");
});

test("Ctrl+flèche change de morceau (comportement conservé)", () => {
  assert.equal(findShortcut({ key: "ArrowRight", ctrlKey: true }, SHORTCUTS, "smart")?.id, "playlist-next");
});

test("flèches et touche l", () => {
  assert.equal(findShortcut({ key: "ArrowRight" }, SHORTCUTS)?.id, "playlist-next");
  assert.equal(findShortcut({ key: "ArrowLeft" }, SHORTCUTS)?.id, "playlist-prev");
  assert.equal(findShortcut({ key: "l" }, SHORTCUTS)?.id, "show-lock");
});

test("touches 1 à 9 : une par pad", () => {
  assert.equal(findShortcut({ key: "1" }, SHORTCUTS)?.id, "pad-1");
  assert.equal(findShortcut({ key: "9" }, SHORTCUTS)?.id, "pad-9");
  assert.equal(findShortcut({ key: "0" }, SHORTCUTS), undefined);
});

test("aucun doublon dans le registre", () => {
  assert.deepEqual(findDuplicates(SHORTCUTS), []);
});

test("un doublon est détecté dans le même périmètre", () => {
  const defs: ShortcutDef[] = [
    { id: "a", keys: "x", scope: "smart", labelKey: "k" },
    { id: "b", keys: "X", scope: "smart", labelKey: "k" },
  ];
  assert.deepEqual(findDuplicates(defs), ["a / b"]);
});

test("le même raccourci dans deux périmètres différents n'est pas un doublon", () => {
  const defs: ShortcutDef[] = [
    { id: "a", keys: "x", scope: "global", labelKey: "k" },
    { id: "b", keys: "x", scope: "smart", labelKey: "k" },
  ];
  assert.deepEqual(findDuplicates(defs), []);
});

test("parseKeys lit les modificateurs et traduit Space", () => {
  assert.deepEqual(parseKeys("Shift+Space"), { key: " ", shift: true, ctrl: false, alt: false, meta: false });
});

test("matchesKeys : Maj+lettre exige Maj", () => {
  assert.equal(matchesKeys("Shift+b", { key: "b" }), false);
  assert.equal(matchesKeys("Shift+b", { key: "B", shiftKey: true }), true);
});

if (echecs > 0) {
  console.error(`\n❌ hotkeys : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ hotkeys : tous les checks passent");
