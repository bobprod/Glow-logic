// ─────────────────────────────────────────────────────────────────────────
// effectPresets.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:effects  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { DEFAULT_OSC_CONFIG, oscillatorValue, type OscillatorConfig } from "../src/lib/oscillatorEngine";
import {
  EFFECT_PRESETS,
  PAN_TILT_CIRCLE_RATIO,
  getEffectPreset,
  resolveEffect,
  type FixtureLike,
} from "../src/lib/effectPresets";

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

const cfg = (patch: Partial<OscillatorConfig> = {}): OscillatorConfig => ({ ...DEFAULT_OSC_CONFIG, ...patch });
const at = (config: OscillatorConfig, index: number, count: number, timeMs = 700) =>
  oscillatorValue(config, { index, count, bpm: 120, timeMs });

// ── Moteur : groupement et bornes ─────────────────────────────────────────

test("Groupement : 20 membres par paquets de 5 → 4 phases distinctes, identiques dans un paquet", () => {
  const config = cfg({ chase: 1, group: 5, amount: 1 });
  const values = Array.from({ length: 20 }, (_, i) => at(config, i, 20));
  for (let g = 0; g < 4; g++) {
    const packet = values.slice(g * 5, g * 5 + 5);
    assert.ok(packet.every((v) => v === packet[0]), `paquet ${g}: ${packet}`);
  }
  assert.equal(new Set(values).size, 4);
});

test("Groupement absent ou ≤ 1 : valeurs identiques au comportement historique", () => {
  for (let i = 0; i < 8; i++) {
    const base = at(cfg({ chase: 0.7 }), i, 8, 1234);
    assert.equal(at(cfg({ chase: 0.7, group: 1 }), i, 8, 1234), base);
    assert.equal(at(cfg({ chase: 0.7, group: 0 }), i, 8, 1234), base);
    assert.equal(at(cfg({ chase: 0.7, group: NaN }), i, 8, 1234), base);
  }
});

test("Groupement plus grand que le nombre de membres : tous au même paquet", () => {
  const values = Array.from({ length: 6 }, (_, i) => at(cfg({ chase: 1, group: 99 }), i, 6));
  assert.equal(new Set(values).size, 1);
});

test("Bornes min/max : la valeur reste dans la plage sur tout le cycle", () => {
  const config = cfg({ amount: 1, center: 128, min: 30, max: 200 });
  for (let t = 0; t < 4000; t += 37) {
    const v = at(config, 0, 1, t);
    assert.ok(v >= 30 && v <= 200, `t=${t} v=${v}`);
  }
});

test("Bornes absentes : l'onde atteint ses extrêmes (comportement historique)", () => {
  const values = Array.from({ length: 200 }, (_, k) => at(cfg({ amount: 1 }), 0, 1, k * 20));
  assert.ok(Math.min(...values) <= 2 && Math.max(...values) >= 254);
});

test("Bornes min > max : inversées, jamais de valeur hors plage", () => {
  const config = cfg({ amount: 1, min: 200, max: 30 });
  for (let t = 0; t < 2000; t += 41) {
    const v = at(config, 0, 1, t);
    assert.ok(v >= 30 && v <= 200, `v=${v}`);
  }
});

// ── Bibliothèque ──────────────────────────────────────────────────────────

test("Bibliothèque : identifiants uniques et réglages valides", () => {
  assert.equal(new Set(EFFECT_PRESETS.map((p) => p.id)).size, EFFECT_PRESETS.length);
  for (const preset of EFFECT_PRESETS) {
    assert.ok(preset.layers.length > 0, preset.id);
    for (const layer of preset.layers) {
      const c = layer.config;
      if (c.amount !== undefined) assert.ok(c.amount >= 0 && c.amount <= 1, `${preset.id} amount`);
      if (c.speedBars !== undefined) assert.ok(c.speedBars > 0, `${preset.id} speedBars`);
      if (c.min !== undefined) assert.ok(c.min >= 0 && c.min <= 255, `${preset.id} min`);
      if (c.max !== undefined) assert.ok(c.max >= 0 && c.max <= 255, `${preset.id} max`);
    }
  }
  assert.ok(getEffectPreset("spectre"));
  assert.equal(getEffectPreset("inconnu"), undefined);
});

const par = (start: number, x?: number, universe = 1): FixtureLike => ({
  startAddress: start,
  universe,
  gridPosition: x === undefined ? undefined : { x },
  channels: [
    { channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "green" },
    { channel: 4, type: "blue" }, { channel: 5, type: "white" }, { channel: 6, type: "strobe" },
  ],
});
const mover = (start: number, x?: number): FixtureLike => ({
  startAddress: start,
  gridPosition: x === undefined ? undefined : { x },
  channels: [
    { channel: 1, type: "pan" }, { channel: 3, type: "tilt" }, { channel: 6, type: "dimmer" },
    { channel: 8, type: "color_wheel" }, { channel: 9, type: "gobo" },
  ],
});

test("Spectre sur 3 PAR : couches R/V/B + dimmer à fond, un canal par fixture, adresses absolues exactes", () => {
  const { layers, missingRoles } = resolveEffect(getEffectPreset("spectre")!, [par(1), par(7), par(13)]);
  assert.deepEqual(missingRoles, []);
  assert.deepEqual(layers.map((l) => l.role), ["red", "green", "blue", "dimmer"]);
  assert.deepEqual(layers[0].channels, [2, 8, 14]);
  assert.deepEqual(layers[1].channels, [3, 9, 15]);
  assert.deepEqual(layers[2].channels, [4, 10, 16]);
  assert.deepEqual(layers[3].channels, [1, 7, 13]);
  assert.equal(at(cfg(layers[3].config), 0, 3, 555), 255); // dimmer fixe à 255
});

test("Couche d'appoint : un RVB sans dimmer joue l'effet sans signaler de rôle manquant", () => {
  const rgbOnly: FixtureLike = {
    startAddress: 1,
    channels: [{ channel: 1, type: "red" }, { channel: 2, type: "green" }, { channel: 3, type: "blue" }],
  };
  const { layers, missingRoles } = resolveEffect(getEffectPreset("spectre")!, [rgbOnly]);
  assert.deepEqual(layers.map((l) => l.role), ["red", "green", "blue"]);
  assert.deepEqual(missingRoles, []);
});

test("Spectre : les trois couleurs sont décalées d'un tiers de cycle (sinus à 0, 120°, 240°)", () => {
  const { layers } = resolveEffect(getEffectPreset("spectre")!, [par(1)]);
  const [r, g, b] = layers.map((l) => at(cfg(l.config), 0, 1, 0));
  assert.ok(Math.abs(r - 128) <= 1);
  assert.ok(Math.abs(g - Math.round(128 + 127 * Math.sin((2 * Math.PI) / 3))) <= 1);
  assert.ok(Math.abs(b - Math.round(128 + 127 * Math.sin((4 * Math.PI) / 3))) <= 1);
});

test("Ordre gauche → droite : trié sur la position x du plan de feu, ordre du patch sinon", () => {
  const fixtures = [par(1, 80), par(7, 20), par(13, 50)];
  const { layers } = resolveEffect(getEffectPreset("vague-dimmer")!, fixtures);
  assert.deepEqual(layers[0].channels, [7, 13, 1]);
  const noPosition = resolveEffect(getEffectPreset("vague-dimmer")!, [par(1), par(7), par(13)]);
  assert.deepEqual(noPosition.layers[0].channels, [1, 7, 13]);
});

test("Poursuite sur des PAR : seule la couche dimmer reste, pan et tilt sont signalés manquants", () => {
  const { layers, missingRoles } = resolveEffect(getEffectPreset("poursuite")!, [par(1), par(7)]);
  assert.deepEqual(layers.map((l) => l.role), ["dimmer"]);
  assert.deepEqual(missingRoles.sort(), ["pan", "tilt"]);
});

test("Cercle de lyres : pan, tilt et gobo (borné) sur les lyres, un canal par lyre", () => {
  const { layers } = resolveEffect(getEffectPreset("cercle-lyres")!, [mover(1), mover(13)]);
  assert.deepEqual(layers.map((l) => l.role), ["pan", "tilt", "gobo", "dimmer"]);
  assert.deepEqual(layers[0].channels, [1, 13]);
  assert.deepEqual(layers[1].channels, [3, 15]);
  assert.deepEqual(layers[2].channels, [9, 21]);
  assert.equal(layers[2].config.min, 30);
  assert.equal(layers[2].config.max, 200);
});

test("Presets circulaires : amplitude du pan = amplitude du tilt × 270/540, donc un cercle rond", () => {
  assert.equal(PAN_TILT_CIRCLE_RATIO, 0.5);
  for (const id of ["poursuite", "cercle-lyres"]) {
    const preset = getEffectPreset(id)!;
    const pan = preset.layers.find((l) => l.role === "pan")!.config;
    const tilt = preset.layers.find((l) => l.role === "tilt")!.config;
    assert.ok(Math.abs((pan.amount as number) - (tilt.amount as number) * PAN_TILT_CIRCLE_RATIO) < 1e-9, id);
    assert.equal(pan.speedBars, tilt.speedBars, `${id}: même période`);
    assert.equal(Math.abs((tilt.phase as number) - (pan.phase as number)), 0.25, `${id}: quadrature`);
  }
});

test("Cercle : sur une lyre 540°/270°, les excursions angulaires du pan et du tilt sont égales", () => {
  const preset = getEffectPreset("poursuite")!;
  const pan = cfg(preset.layers.find((l) => l.role === "pan")!.config);
  const tilt = cfg(preset.layers.find((l) => l.role === "tilt")!.config);
  let panMin = 255, panMax = 0, tiltMin = 255, tiltMax = 0;
  for (let t = 0; t < 8000; t += 10) {
    const p = at(pan, 0, 1, t); const q = at(tilt, 0, 1, t);
    panMin = Math.min(panMin, p); panMax = Math.max(panMax, p);
    tiltMin = Math.min(tiltMin, q); tiltMax = Math.max(tiltMax, q);
  }
  const panDegrees = ((panMax - panMin) / 255) * 540;
  const tiltDegrees = ((tiltMax - tiltMin) / 255) * 270;
  assert.ok(Math.abs(panDegrees - tiltDegrees) <= 3, `pan ${panDegrees}° vs tilt ${tiltDegrees}°`);
});

test("Fixtures hors univers 1 : ignorées et comptées (le pilote n'écrit que dans l'univers 1)", () => {
  const result = resolveEffect(getEffectPreset("vague-dimmer")!, [par(1), par(1, undefined, 2)]);
  assert.equal(result.skippedOtherUniverse, 1);
  assert.deepEqual(result.layers[0].channels, [1]);
});

test("Rouge → Blanc : rouge fixe à 255, vert et bleu par paquets de 5 fixtures", () => {
  const fixtures = Array.from({ length: 20 }, (_, i) => par(1 + i * 6, i));
  const { layers } = resolveEffect(getEffectPreset("rouge-blanc")!, fixtures);
  const [r, g] = layers;
  assert.equal(layers.length, 4); // rouge, vert, bleu, dimmer à fond
  assert.ok(Array.from({ length: 20 }, (_, i) => at(cfg(r.config), i, 20)).every((v) => v === 255));
  const green = Array.from({ length: 20 }, (_, i) => at(cfg(g.config), i, 20));
  assert.equal(new Set(green).size, 4);
  assert.ok(green.slice(0, 5).every((v) => v === green[0]));
});

test("Sélection vide ou sans canal adressable : aucune couche, aucun plantage", () => {
  assert.deepEqual(resolveEffect(getEffectPreset("spectre")!, []).layers, []);
  const bare: FixtureLike = { startAddress: 1, channels: [] };
  const result = resolveEffect(getEffectPreset("spectre")!, [bare]);
  assert.deepEqual(result.layers, []);
  assert.deepEqual(result.missingRoles, ["red", "green", "blue"]); // le dimmer d'appoint n'est pas signalé
});

test("Canal hors de 1..512 : écarté", () => {
  const far: FixtureLike = { startAddress: 510, channels: [{ channel: 6, type: "dimmer" }] };
  assert.deepEqual(resolveEffect(getEffectPreset("vague-dimmer")!, [far]).layers, []);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
