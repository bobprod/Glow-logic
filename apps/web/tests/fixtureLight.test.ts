import assert from "node:assert/strict";
import {
  classifyLightType,
  createFixtureLight,
  lightChannelsOf,
  lightChannelsOfFixture,
  type LightChannel,
} from "../src/lib/fixtureLight";

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

// Faux moteur DMX : une carte univers:adresse → valeur.
function banc() {
  const valeurs = new Map<string, number>();
  const light = createFixtureLight({
    get: (u, a) => valeurs.get(`${u}:${a}`) ?? 0,
    set: (u, a, v) => { valeurs.set(`${u}:${a}`, v); },
  });
  const lire = (a: number) => valeurs.get(`1:${a}`) ?? 0;
  const ecrire = (a: number, v: number) => { valeurs.set(`1:${a}`, v); };
  return { light, lire, ecrire };
}

// PAR : gradateur + RGB (adresses 1 à 4). COB : gradateur + RGB + deux blancs (adresses 10 à 15).
const par: LightChannel[] = [
  { universe: 1, address: 1, type: "dimmer" },
  { universe: 1, address: 2, type: "red" },
  { universe: 1, address: 3, type: "green" },
  { universe: 1, address: 4, type: "blue" },
];
const cob: LightChannel[] = [
  { universe: 1, address: 10, type: "dimmer" },
  { universe: 1, address: 11, type: "red" },
  { universe: 1, address: 12, type: "green" },
  { universe: 1, address: 13, type: "blue" },
  { universe: 1, address: 14, type: "white" },
  { universe: 1, address: 15, type: "white" },
];

test("allumé = gradateur > 0 ; sans gradateur, une couleur > 0", () => {
  const { light, ecrire } = banc();
  assert.equal(light.isLit(par), false);
  ecrire(1, 10);
  assert.equal(light.isLit(par), true);
  const rgb: LightChannel[] = [{ universe: 1, address: 20, type: "red" }, { universe: 1, address: 21, type: "blue" }];
  assert.equal(light.isLit(rgb), false);
  ecrire(21, 5);
  assert.equal(light.isLit(rgb), true);
  assert.equal(light.isLit([]), false);
});

test("Éteindre met tout à 0, Allumer rend exactement les valeurs d'avant", () => {
  const { light, lire, ecrire } = banc();
  ecrire(1, 200); ecrire(2, 255); ecrire(3, 40); ecrire(4, 0);
  light.lightOff(par);
  assert.deepEqual([1, 2, 3, 4].map(lire), [0, 0, 0, 0]);
  assert.equal(light.isLit(par), false);
  light.lightOn(par);
  assert.deepEqual([1, 2, 3, 4].map(lire), [200, 255, 40, 0]);
  assert.equal(light.isLit(par), true);
});

test("COB : les deux blancs sont éteints et rendus, pas seulement le premier", () => {
  const { light, lire, ecrire } = banc();
  ecrire(10, 255); ecrire(14, 120); ecrire(15, 90);
  light.lightOff(cob);
  assert.equal(lire(14), 0);
  assert.equal(lire(15), 0);
  light.lightOn(cob);
  assert.equal(lire(14), 120);
  assert.equal(lire(15), 90);
});

test("sans mémoire, tout éteint : gradateur et couleurs à fond (sinon il resterait noir)", () => {
  const { light, lire } = banc();
  light.lightOn(par);
  assert.deepEqual([1, 2, 3, 4].map(lire), [255, 255, 255, 255]);
});

test("sans mémoire mais une couleur déjà réglée : on ne touche pas aux couleurs", () => {
  const { light, lire, ecrire } = banc();
  ecrire(4, 180); // bleu déjà choisi, gradateur à 0
  light.lightOn(par);
  assert.equal(lire(1), 255, "le gradateur monte");
  assert.equal(lire(4), 180, "le bleu reste");
  assert.equal(lire(2), 0, "pas de rouge ajouté");
});

test("un second Éteindre n'efface pas la mémoire", () => {
  const { light, lire, ecrire } = banc();
  ecrire(1, 150); ecrire(2, 255);
  light.lightOff(par);
  light.lightOff(par);
  light.lightOn(par);
  assert.equal(lire(1), 150);
  assert.equal(lire(2), 255);
});

test("une ancienne couleur oubliée ne revient pas : rouge puis bleu, Allumer rend le bleu seul", () => {
  const { light, lire, ecrire } = banc();
  ecrire(1, 255); ecrire(2, 255);
  light.lightOff(par);
  light.lightOn(par);
  // L'utilisateur passe au bleu, puis éteint et rallume.
  ecrire(2, 0); ecrire(4, 255);
  light.lightOff(par);
  light.lightOn(par);
  assert.equal(lire(2), 0, "le rouge ne revient pas");
  assert.equal(lire(4), 255);
});

test("Allumer rend les valeurs mais garantit que le projecteur éclaire", () => {
  const { light, lire, ecrire } = banc();
  // Éteint alors que le gradateur était déjà à 0 : seules les couleurs sont retenues.
  ecrire(2, 255); ecrire(3, 255);
  light.lightOff(par);
  light.lightOn(par);
  assert.equal(lire(2), 255);
  assert.equal(lire(1), 255, "le gradateur est relevé, sinon le projecteur resterait noir");
});

test("chaque projecteur a sa propre mémoire", () => {
  const { light, lire, ecrire } = banc();
  ecrire(1, 100); ecrire(10, 50);
  light.lightOff(par);
  light.lightOff(cob);
  light.lightOn(cob);
  assert.equal(lire(10), 50);
  assert.equal(lire(1), 0, "le PAR reste éteint");
  light.lightOn(par);
  assert.equal(lire(1), 100);
});

test("la valeur maximale d'un canal est respectée", () => {
  const { light, lire } = banc();
  light.lightOn([{ universe: 1, address: 30, type: "dimmer", max: 200 }]);
  assert.equal(lire(30), 200);
});

test("classification : par type, par nom, et on ignore pan/strobe et les canaux fins", () => {
  assert.equal(classifyLightType({ type: "dimmer" }), "dimmer");
  assert.equal(classifyLightType({ type: "intensity" }), "dimmer");
  assert.equal(classifyLightType({ type: "red" }), "red");
  assert.equal(classifyLightType({ name: "Master Dimmer" }), "dimmer");
  assert.equal(classifyLightType({ name: "Warm White" }), "white");
  assert.equal(classifyLightType({ type: "pan", name: "Pan" }), null);
  assert.equal(classifyLightType({ type: "strobe", name: "Strobe / Red" }), null);
  assert.equal(classifyLightType({ type: "dimmer", name: "Dimmer Fine" }), null);
  assert.equal(classifyLightType({ name: "Gobo wheel" }), null);
});

test("carte et tiroir trouvent les mêmes canaux, que la liste ait des types ou seulement des noms", () => {
  const avecTypes = [
    { channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "green" },
    { channel: 4, type: "blue" }, { channel: 5, type: "strobe" },
  ];
  const avecNoms = [
    { channel: 1, name: "Master Dimmer" }, { channel: 2, name: "Red" }, { channel: 3, name: "Green" },
    { channel: 4, name: "Blue" }, { channel: 5, name: "Strobe" },
  ];
  const a = lightChannelsOf(avecTypes, 1, 41);
  const b = lightChannelsOf(avecNoms, 1, 41);
  assert.deepEqual(a.map((c) => [c.address, c.type]), [[41, "dimmer"], [42, "red"], [43, "green"], [44, "blue"]]);
  assert.deepEqual(a, b);
  // Projecteur patché : adresse de départ lue depuis startAddress ou start_address.
  assert.deepEqual(lightChannelsOfFixture({ universe: 1, start_address: 41, channels: avecTypes }), a);
  assert.deepEqual(lightChannelsOfFixture({ universe: 1, startAddress: 41, channels: avecNoms }), a);
});

console.log(echecs === 0 ? "\n✅ fixtureLight : tous les tests passent" : `\n❌ fixtureLight : ${echecs} échec(s)`);
if (echecs > 0) process.exit(1);
