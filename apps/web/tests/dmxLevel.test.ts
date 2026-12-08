import assert from "node:assert/strict";
import { dmxToPercent, DMX_MAX } from "../src/lib/dmxLevel";

// Spécification S9 : bornes 0 et 255, arrondi, hors plage, valeurs invalides.
const cas: Array<[string, number, number]> = [
  ["borne basse 0 -> 0 %", 0, 0],
  ["borne haute 255 -> 100 %", 255, 100],
  ["milieu 127,5 arrondi à 50 %", 127.5, 50],
  ["128 arrondi à 50 %", 128, 50],
  ["1 DMX -> 0 % (0,39 arrondi)", 1, 0],
  ["2 DMX -> 1 % (0,78 arrondi)", 2, 1],
  ["254 DMX -> 100 % (99,6 arrondi)", 254, 100],
  ["hors plage basse -20 -> 0 %", -20, 0],
  ["hors plage haute 300 -> 100 %", 300, 100],
  ["NaN -> 0 %", Number.NaN, 0],
  ["Infinity -> 0 %", Number.POSITIVE_INFINITY, 0],
  ["-Infinity -> 0 %", Number.NEGATIVE_INFINITY, 0],
];

for (const [nom, entree, attendu] of cas) {
  assert.equal(dmxToPercent(entree), attendu, nom);
}

assert.equal(DMX_MAX, 255);
// Non-régression : en plage, le résultat est identique à l'ancienne formule
// Math.round((x / 255) * 100) utilisée partout avant S9, pour chaque entier 0 à 255.
for (let v = 0; v <= 255; v += 1) {
  assert.equal(dmxToPercent(v), Math.round((v / 255) * 100), `écart avec l'ancienne formule à ${v}`);
}
// Le résultat est toujours un entier entre 0 et 100.
for (let v = -10; v <= 265; v += 1) {
  const p = dmxToPercent(v);
  assert.ok(Number.isInteger(p) && p >= 0 && p <= 100, `hors bornes pour ${v} : ${p}`);
}

console.log("dmxLevel : tous les checks passent");
