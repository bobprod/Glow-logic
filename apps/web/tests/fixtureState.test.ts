// ─────────────────────────────────────────────────────────────────────────
// fixtureState.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:fixturestate  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  mixLayers,
  nearestWheelSlot,
  renderFixture,
  type ChannelWrite,
  type FixtureState,
  type MixLayer,
  type RenderFixture,
} from "../src/lib/fixtureState";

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

// Valeur écrite sur l'adresse absolue d'un canal.
const at = (writes: ChannelWrite[], channel: number) => writes.find((w) => w.channel === channel)?.value;

// PAR RGB simple à l'adresse 10 : R=10, V=11, B=12
const par: RenderFixture = {
  universe: 1, startAddress: 10,
  channels: [
    { channel: 1, type: "red" }, { channel: 2, type: "green" }, { channel: 3, type: "blue" },
  ],
};
// PAR avec dimmer + RVB + blanc à l'adresse 20
const parDimW: RenderFixture = {
  universe: 1, startAddress: 20,
  channels: [
    { channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "green" },
    { channel: 4, type: "blue" }, { channel: 5, type: "white" }, { channel: 6, type: "strobe", defaultVal: 0 },
  ],
};
// Lyre 16 bits + roue + dimmer + gobo à l'adresse 100
const wheelSlots = [
  { name: "Rouge", color: "#ff0000", dmx: 10 },
  { name: "Vert", color: "#00ff00", dmx: 20 },
  { name: "Bleu", color: "#0000ff", dmx: 30 },
  { name: "Blanc", color: "#ffffff", dmx: 0 },
];
const head: RenderFixture = {
  universe: 2, startAddress: 100,
  channels: [
    { channel: 1, type: "pan" }, { channel: 2, type: "pan_fine" },
    { channel: 3, type: "tilt" }, { channel: 4, type: "tilt_fine" },
    { channel: 5, type: "color_wheel" }, { channel: 6, type: "gobo", defaultVal: 7 },
    { channel: 7, type: "dimmer" },
  ],
  calibration: { colorWheel: wheelSlots },
};

// ─── Rendu : dimmer / couleur ────────────────────────────────────────────
test("RVB sans dimmer : le niveau multiplie la couleur", () => {
  const w = renderFixture(par, { level: 50, color: { r: 255, g: 100, b: 0 } });
  assert.equal(at(w, 10), 128);
  assert.equal(at(w, 11), 50);
  assert.equal(at(w, 12), 0);
});

test("Adresses absolues = adresse de départ + canal − 1, univers conservé", () => {
  const w = renderFixture(head, { pan: 0 });
  assert.deepEqual(w.map((x) => x.channel), [100, 101, 102, 103, 104, 105, 106]);
  assert.ok(w.every((x) => x.universe === 2));
});

test("Avec dimmer : le niveau va sur le dimmer, la couleur reste pleine", () => {
  const w = renderFixture(parDimW, { level: 50, color: { r: 255, g: 0, b: 0 } });
  assert.equal(at(w, 20), 128); // dimmer
  assert.equal(at(w, 21), 255); // rouge non atténué
});

test("Extraction du blanc : la part commune RVB passe sur le canal blanc", () => {
  const w = renderFixture(parDimW, { level: 100, color: { r: 255, g: 200, b: 100 } });
  assert.equal(at(w, 24), 100); // blanc = min(r,g,b)
  assert.equal(at(w, 21), 155); // 255 − 100
  assert.equal(at(w, 22), 100); // 200 − 100
  assert.equal(at(w, 23), 0);   // 100 − 100
});

test("Un niveau seul n'allume pas le RVB en blanc", () => {
  const rgbOnly = renderFixture(par, { level: 100 });
  assert.equal(at(rgbOnly, 10), 0);
  assert.equal(at(rgbOnly, 11), 0);
  const withDimmer = renderFixture(parDimW, { level: 100 });
  assert.equal(at(withDimmer, 20), 255); // seul le dimmer bouge
  assert.equal(at(withDimmer, 21), 0);
});

test("Canal non mentionné : valeur par défaut du profil", () => {
  const w = renderFixture(head, { level: 100 });
  assert.equal(at(w, 105), 7); // gobo, defaultVal 7
});

test("État vide : tout aux défauts, rien d'imposé", () => {
  const w = renderFixture(parDimW, {});
  assert.ok(w.every((x) => x.value === 0));
});

// ─── Rendu : pan / tilt ──────────────────────────────────────────────────
test("Pan/tilt 16 bits : octets grossier et fin", () => {
  const w = renderFixture(head, { pan: 0x1234, tilt: 0xabcd });
  assert.equal(at(w, 100), 0x12);
  assert.equal(at(w, 101), 0x34);
  assert.equal(at(w, 102), 0xab);
  assert.equal(at(w, 103), 0xcd);
});

test("Inversion et limites de pan", () => {
  const cal = { ...head, calibration: { panInvert: true, panMin: 10000, panMax: 60000 } };
  const inv = renderFixture(cal, { pan: 0 });          // inversé = 65535, borné à 60000
  assert.equal((at(inv, 100)! << 8) | at(inv, 101)!, 60000);
  const lo = renderFixture(cal, { pan: 65535 });        // inversé = 0, borné à 10000
  assert.equal((at(lo, 100)! << 8) | at(lo, 101)!, 10000);
});

test("Échange pan/tilt", () => {
  const swapped = { ...head, calibration: { panTiltSwap: true } };
  const w = renderFixture(swapped, { pan: 0x1100, tilt: 0x2200 });
  assert.equal(at(w, 100), 0x22); // le pan reçoit le tilt demandé
  assert.equal(at(w, 102), 0x11);
});

test("Sans canaux fins : 8 bits grossiers seulement", () => {
  const coarse: RenderFixture = { startAddress: 1, channels: [{ channel: 1, type: "pan" }] };
  assert.equal(at(renderFixture(coarse, { pan: 0x8000 }), 1), 0x80);
});

// ─── Rendu : roue, paramètres, raw ───────────────────────────────────────
test("Roue : slot de teinte la plus proche", () => {
  assert.equal(at(renderFixture(head, { color: { r: 255, g: 30, b: 0 } }), 104), 10);   // rouge
  assert.equal(at(renderFixture(head, { color: { r: 10, g: 250, b: 40 } }), 104), 20);  // vert
  assert.equal(at(renderFixture(head, { color: { r: 20, g: 20, b: 250 } }), 104), 30);  // bleu
});

test("Roue : blanc → slot blanc, noir → la roue ne bouge pas", () => {
  assert.equal(nearestWheelSlot(wheelSlots, { r: 250, g: 250, b: 250 })?.name, "Blanc");
  assert.equal(nearestWheelSlot(wheelSlots, { r: 0, g: 0, b: 0 }), null);
  assert.equal(nearestWheelSlot(undefined, { r: 255, g: 0, b: 0 }), null);
  const w = renderFixture(head, { color: { r: 0, g: 0, b: 0 } });
  assert.equal(at(w, 104), 0); // défaut, pas de saut de roue
});

test("Paramètre explicite : prioritaire sur la roue dérivée", () => {
  const w = renderFixture(head, { color: { r: 255, g: 0, b: 0 }, params: { color_wheel: 99, gobo: 42 } });
  assert.equal(at(w, 104), 99);
  assert.equal(at(w, 105), 42);
});

test("raw : priorité maximale, ignoré hors du profil", () => {
  const w = renderFixture(parDimW, { level: 100, color: { r: 255, g: 0, b: 0 }, raw: { 1: 33, 6: 200, 99: 5 } });
  assert.equal(at(w, 20), 33);   // écrase le dimmer dérivé
  assert.equal(at(w, 25), 200);  // strobe
  assert.equal(w.length, 6);     // le canal 99 n'a rien créé
});

test("Valeurs toujours bornées à 0–255 entiers", () => {
  const w = renderFixture(par, { level: 500, color: { r: 900, g: -50, b: NaN } });
  for (const x of w) assert.ok(Number.isInteger(x.value) && x.value >= 0 && x.value <= 255);
});

// ─── Mélange de looks ────────────────────────────────────────────────────
const layer = (id: string, weight: number, launchedAt: number, states: Record<string, FixtureState>): MixLayer =>
  ({ id, weight, launchedAt, states });

test("Rouge + bleu = rose à pleine intensité", () => {
  const mixed = mixLayers([
    layer("a", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("b", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
  ]).f;
  assert.deepEqual(mixed.color, { r: 255, g: 0, b: 255 });
  assert.equal(mixed.level, 100);
});

test("Un look à 50 % : couleur normalisée, intensité 50", () => {
  const mixed = mixLayers([layer("a", 0.5, 1, { f: { color: { r: 255, g: 0, b: 0 } } })]).f;
  assert.deepEqual(mixed.color, { r: 255, g: 0, b: 0 });
  assert.equal(mixed.level, 50);
});

test("Fader du look × niveau de la fixture", () => {
  const mixed = mixLayers([layer("a", 0.5, 1, { f: { level: 50, color: { r: 0, g: 255, b: 0 } } })]).f;
  assert.equal(mixed.level, 25);
});

test("Look à poids 0 ou fixture absente : ne contribue pas", () => {
  const mixed = mixLayers([
    layer("off", 0, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("on", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } }, g: { color: { r: 1, g: 2, b: 3 } } }),
  ]);
  assert.deepEqual(mixed.f.color, { r: 0, g: 0, b: 255 });
  assert.ok(mixed.g);
});

test("Pan/tilt/params : le dernier lancé gagne, champ par champ", () => {
  const mixed = mixLayers([
    layer("recent", 1, 5, { f: { pan: 40000, params: { gobo: 9 } } }),
    layer("old", 1, 1, { f: { pan: 1000, tilt: 2000, params: { gobo: 3, zoom: 50 } } }),
  ]).f;
  assert.equal(mixed.pan, 40000);          // le plus récent
  assert.equal(mixed.tilt, 2000);          // seul l'ancien le définit : conservé
  assert.deepEqual(mixed.params, { gobo: 9, zoom: 50 });
});

test("Roue : la couleur du look dominant sert de référence", () => {
  const mixed = mixLayers([
    layer("weak", 0.2, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
    layer("strong", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
  ]).f;
  assert.deepEqual(mixed.wheelColor, { r: 255, g: 0, b: 0 });
  // Rendu de bout en bout : la lyre prend la roue ROUGE, pas un mauve de mélange
  assert.equal(at(renderFixture(head, mixed), 104), 10);
});

test("Mélange → rendu : rouge + bleu sur un PAR = R et B pleins", () => {
  const mixed = mixLayers([
    layer("a", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("b", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
  ]).f;
  const w = renderFixture(par, mixed);
  assert.deepEqual([at(w, 10), at(w, 11), at(w, 12)], [255, 0, 255]);
});

test("Aucun look actif : rien", () => {
  assert.deepEqual(mixLayers([]), {});
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
