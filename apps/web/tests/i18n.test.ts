import assert from "node:assert/strict";
import { fr, type TranslationKey } from "../src/lib/i18n/fr";
import { en } from "../src/lib/i18n/en";
import { translate } from "../src/lib/i18n";
import { SHORTCUTS } from "../src/lib/hotkeys/registry";

// Spécification (phase 4) : français et anglais ont exactement les mêmes clés,
// aucun libellé vide, et chaque libellé du registre de raccourcis existe.

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

console.log("i18n\n");

test("fr et en ont exactement les mêmes clés", () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
});

test("aucun libellé vide", () => {
  for (const [cle, texte] of Object.entries({ ...fr, ...en })) {
    assert.ok(texte.trim().length > 0, `libellé vide : ${cle}`);
  }
});

test("chaque libellé du registre de raccourcis existe en français", () => {
  for (const def of SHORTCUTS) {
    assert.ok(def.labelKey in fr, `clé absente : ${def.labelKey}`);
  }
});

test("translate : langue demandée, repli sur le français", () => {
  assert.equal(translate("shortcut.blackout", "en"), "Blackout");
  assert.equal(translate("shortcut.playlistNext", "fr"), "Morceau suivant");
  assert.equal(translate("shortcut.playlistNext"), "Morceau suivant");
});

test("français avec accents (« Déclencher le pad »)", () => {
  assert.ok(fr["shortcut.pad"].includes("é"));
});

if (echecs > 0) {
  console.error(`\n❌ i18n : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ i18n : tous les checks passent");
