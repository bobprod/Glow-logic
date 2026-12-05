import assert from "node:assert/strict";
import {
  DEFAULT_EFFECT_LAYER,
  applyMaxIntensity,
  composeEffectLayers,
  effectiveGroupLevel,
  effectLayerValue,
  hasActiveEffectLayers,
  layersForPad,
  normalizeMaxIntensity,
  setPadLayersEnabled,
  type EffectLayer,
} from "../src/lib/effectLayers";

const layer = (patch: Partial<EffectLayer> = {}): EffectLayer => ({
  id: patch.id ?? "L",
  ...DEFAULT_EFFECT_LAYER,
  targets: [{ universe: 1, channel: 10 }],
  ...patch,
});

const ctx = { bpm: 120, timeMs: 1234 };

// (a) Bornage du plafond : entier-like 0..100, valeurs absentes ou non finies = 100.
assert.equal(normalizeMaxIntensity(undefined), 100);
assert.equal(normalizeMaxIntensity(Number.NaN), 100);
assert.equal(normalizeMaxIntensity(-5), 0);
assert.equal(normalizeMaxIntensity(150), 100);
assert.equal(normalizeMaxIntensity(49.6), 50);

// (b) applyMaxIntensity : 100 % = inchangé, 0 % = 0, 50 % de 255 = 128, jamais hors 0..255.
assert.equal(applyMaxIntensity(200, 100), 200);
assert.equal(applyMaxIntensity(200, undefined), 200);
assert.equal(applyMaxIntensity(200, 0), 0);
assert.equal(applyMaxIntensity(255, 50), 128);
assert.equal(applyMaxIntensity(100, 50), 100);
assert.equal(applyMaxIntensity(300, 100), 255);
assert.equal(applyMaxIntensity(-10, 100), 0);
assert.equal(applyMaxIntensity(Number.NaN, 100), 0);
for (let v = 0; v <= 255; v += 17) {
  for (let p = 0; p <= 100; p += 10) {
    const out = applyMaxIntensity(v, p);
    assert.ok(out >= 0 && out <= 255 && Number.isInteger(out), `bornage hors plage: ${out} (v=${v}, p=${p})`);
    assert.ok(out <= v, "le plafond ne doit jamais augmenter la valeur");
  }
}

// (c) Niveau de groupe plafonné (sortie vers le serveur).
assert.equal(effectiveGroupLevel(80, 50), 50);
assert.equal(effectiveGroupLevel(30, 50), 30);
assert.equal(effectiveGroupLevel(80, undefined), 80);
assert.equal(effectiveGroupLevel(150, 100), 100);
assert.equal(effectiveGroupLevel(-4, 100), 0);

// (d) Déterminisme et bornes d'une couche.
const wave = layer({ waveform: "sawUp", amount: 1, center: 200, chase: 1, chaseGroup: 1, shape: 0.5 });
assert.equal(effectLayerValue(wave, 2, 5, ctx), effectLayerValue(wave, 2, 5, ctx));
for (let t = 0; t < 4000; t += 53) {
  const v = effectLayerValue(wave, 1, 4, { bpm: 128, timeMs: t });
  assert.ok(Number.isInteger(v) && v >= 0 && v <= 255, `valeur hors plage ${v}`);
}

// (e) Délai : décaler de 1 mesure à 120 BPM (2000 ms) = retarder le temps de 2000 ms.
const plain = layer({ amount: 0.8, speedBars: 1 });
const delayed = layer({ amount: 0.8, speedBars: 1, delayBars: 1 });
assert.equal(
  effectLayerValue(delayed, 0, 1, { bpm: 120, timeMs: 5000 }),
  effectLayerValue(plain, 0, 1, { bpm: 120, timeMs: 3000 }),
);

// (f) Sens inverse : direction -1 sur l'index i équivaut à direction +1 sur l'index (n-1-i).
const chasing = layer({ waveform: "sine", amount: 0.9, chase: 1, speedBars: 2 });
const reversed = layer({ waveform: "sine", amount: 0.9, chase: 1, speedBars: 2, direction: -1 });
assert.equal(
  effectLayerValue(reversed, 0, 4, { bpm: 110, timeMs: 777 }),
  effectLayerValue(chasing, 3, 4, { bpm: 110, timeMs: 777 }),
);

// (g) Plafond de groupe : ne s'applique qu'au canal intensité, jamais à pan/tilt.
const capped = layer({ id: "cap", groupId: "face", amount: 1, center: 255, waveform: "square", channel: "intensity" });
const writesCapped = composeEffectLayers([capped], { ...ctx, groupMaxIntensity: { face: 0 } });
assert.equal(writesCapped[0].value, 0, "intensité plafonnée à 0 %");

const panLayer = layer({ id: "pan", groupId: "face", channel: "pan", amount: 1, center: 255, waveform: "square" });
const panFree = composeEffectLayers([panLayer], ctx);
const panCapped = composeEffectLayers([panLayer], { ...ctx, groupMaxIntensity: { face: 0 } });
assert.equal(panCapped[0].value, panFree[0].value, "pan/tilt ne subit pas le plafond d'intensité");

// (h) Combinaison « replace » : la dernière couche écrase la précédente sur la même cible.
const first = layer({ id: "a", amount: 0, center: 40 });
const second = layer({ id: "b", amount: 0, center: 180 });
const replaced = composeEffectLayers([first, second], ctx);
assert.equal(replaced.length, 1);
assert.equal(replaced[0].value, 180);
assert.equal(replaced[0].layerId, "b");

// (i) Combinaison « add » : la valeur précédente reçoit l'écart (valeur - centre) de la couche.
const base = layer({ id: "base", amount: 0, center: 100 });
const ripple = layer({ id: "ripple", blend: "add", waveform: "sine", amount: 0.5, center: 128, speedBars: 1 });
const rippleValue = effectLayerValue(ripple, 0, 1, ctx);
const added = composeEffectLayers([base, ripple], ctx);
assert.equal(added[0].value, Math.max(0, Math.min(255, Math.round(100 + (rippleValue - 128)))));

// (j) Ordre des couches : les couches désactivées et sans cible sont ignorées.
const off = layer({ id: "off", enabled: false, amount: 0, center: 10 });
const empty = layer({ id: "empty", targets: [], amount: 0, center: 10 });
const onlyOn = composeEffectLayers([off, empty, layer({ id: "on", amount: 0, center: 90 })], ctx);
assert.equal(onlyOn.length, 1);
assert.equal(onlyOn[0].value, 90);

// (k) Canaux invalides ignorés ; sorties uniques par (univers, canal).
const badChannel = layer({ id: "bad", targets: [{ universe: 1, channel: 0 }, { universe: 2, channel: 5 }] });
const outs = composeEffectLayers([badChannel], ctx);
assert.deepEqual(outs.map((w) => [w.universe, w.channel]), [[2, 5]]);

// (l) Pads E1..E8 : sélection et activation par pad sans toucher aux autres couches.
const padA = layer({ id: "p1", padSlot: 1, enabled: false });
const padB = layer({ id: "p2", padSlot: 2, enabled: true });
const plainC = layer({ id: "p0", padSlot: null, enabled: false });
assert.deepEqual(layersForPad([padA, padB, plainC], 1).map((l) => l.id), ["p1"]);
const toggled = setPadLayersEnabled([padA, padB, plainC], 1, true);
assert.equal(toggled[0].enabled, true);
assert.equal(toggled[1].enabled, true);
assert.equal(toggled[2].enabled, false);
assert.equal(hasActiveEffectLayers([padA, padB, plainC]), true);
assert.equal(hasActiveEffectLayers([padA, plainC]), false);

console.log("effectLayers.test.ts : OK");
