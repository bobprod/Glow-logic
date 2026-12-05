import assert from "node:assert/strict";
import { collectFixtureValues, colorWheelRgb, fixtureOutput, valueKeyForChannelType } from "../src/lib/fixtureOutput";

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

test("dimmer 0 : éteint", () => {
  const o = fixtureOutput({ dimmer: 0, red: 255, green: 255, blue: 255 });
  assert.equal(o.lit, false);
  assert.equal(o.level, 0);
  assert.equal(o.css, "rgb(0, 0, 0)");
});

test("dimmer 255 blanc : plein", () => {
  const o = fixtureOutput({ dimmer: 255, red: 255, green: 255, blue: 255 });
  assert.equal(o.lit, true);
  assert.equal(o.level, 1);
  assert.equal(o.css, "rgb(255, 255, 255)");
});

test("dimmer à 50 % : couleur atténuée", () => {
  const o = fixtureOutput({ dimmer: 128, red: 255, green: 0, blue: 0 });
  assert.ok(Math.abs(o.level - 128 / 255) < 1e-9);
  assert.equal(o.css, "rgb(128, 0, 0)");
});

test("canaux absents : ouvert par défaut (blanc plein)", () => {
  assert.equal(fixtureOutput({}).css, "rgb(255, 255, 255)");
});

test("roue de couleurs : rouge à 15, blanc à 0", () => {
  assert.deepEqual(colorWheelRgb(15), [1, 0, 0]);
  assert.deepEqual(colorWheelRgb(0), [1, 1, 1]);
});

test("roue de couleurs pilote la couleur", () => {
  const o = fixtureOutput({ dimmer: 255, color_wheel: 125 });
  assert.equal(o.css, "rgb(0, 0, 255)");
});

test("blanc s'ajoute au RVB, borné à 1", () => {
  const o = fixtureOutput({ dimmer: 255, red: 200, green: 0, blue: 0, white: 255 });
  assert.equal(o.r, 1);
  assert.equal(o.g, 1);
});

test("ambre : orange chaud", () => {
  const o = fixtureOutput({ dimmer: 255, red: 0, green: 0, blue: 0, amber: 255 });
  assert.equal(o.css, "rgb(255, 161, 0)");
});

test("strobe : seuil à 10", () => {
  assert.equal(fixtureOutput({ strobe: 10 }).strobing, false);
  assert.equal(fixtureOutput({ strobe: 11 }).strobing, true);
});

test("valueKeyForChannelType", () => {
  assert.equal(valueKeyForChannelType("intensity"), "dimmer");
  assert.equal(valueKeyForChannelType("color"), "color_wheel");
  assert.equal(valueKeyForChannelType("inconnu"), null);
});

test("collectFixtureValues : adresse absolue", () => {
  const store = new Map<string, number>([["1:13", 200], ["1:14", 50]]);
  const v = collectFixtureValues(1, 13, [{ channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "x" }],
    (u, c) => store.get(`${u}:${c}`) ?? 0);
  assert.deepEqual(v, { dimmer: 200, red: 50 });
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec`);
  process.exit(1);
}
console.log("\nfixtureOutput : tous les tests passent");
