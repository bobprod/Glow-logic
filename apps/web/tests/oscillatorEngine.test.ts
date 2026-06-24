/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const {
  oscillatorValue,
  DEFAULT_OSC_CONFIG,
} = require("../src/lib/oscillatorEngine");

// (a) Déterminisme : mêmes entrées -> même sortie.
const cfg = { ...DEFAULT_OSC_CONFIG, waveform: "sine", amount: 0.8, speedBars: 1, chase: 0.5, shape: 0.3, center: 128 };
const opts = { index: 2, count: 5, bpm: 120, timeMs: 1234 };
const v1 = oscillatorValue(cfg, opts);
const v2 = oscillatorValue(cfg, opts);
assert.equal(v1, v2);

// (b) Bornes 0..255 sur toutes les formes d'onde, divers temps et configs extrêmes.
const waveforms = ["sine", "square", "triangle", "sawUp", "sawDown"];
for (const waveform of waveforms) {
  for (let shape = 0; shape <= 1.0001; shape += 0.25) {
    for (let t = 0; t < 4000; t += 37) {
      const value = oscillatorValue(
        { waveform, amount: 1, speedBars: 0.5, chase: 1, shape, center: 200 },
        { index: 3, count: 8, bpm: 174, timeMs: t },
      );
      assert.ok(Number.isInteger(value), `valeur entière attendue pour ${waveform}`);
      assert.ok(value >= 0 && value <= 255, `borne dépassée: ${value} (${waveform}, shape=${shape}, t=${t})`);
    }
  }
}

// center extrême + amount max ne sort jamais des bornes (saturation haute et basse).
{
  const hi = oscillatorValue({ ...DEFAULT_OSC_CONFIG, waveform: "sawUp", amount: 1, center: 255 }, { index: 0, count: 1, bpm: 120, timeMs: 0 });
  assert.ok(hi >= 0 && hi <= 255);
  const lo = oscillatorValue({ ...DEFAULT_OSC_CONFIG, waveform: "sine", amount: 1, center: 0 }, { index: 0, count: 1, bpm: 120, timeMs: 4 * 500 });
  assert.ok(lo >= 0 && lo <= 255);
}

// (c) Chase : count>1, chase>0, à un timeMs donné deux index distincts diffèrent.
{
  const chaseCfg = { waveform: "sine", amount: 1, speedBars: 1, chase: 0.6, shape: 0, center: 128 };
  // On cherche un timeMs où la dérivée de l'onde est non nulle pour garantir la différence.
  let foundDifference = false;
  for (let t = 0; t < 2000 && !foundDifference; t += 50) {
    const a = oscillatorValue(chaseCfg, { index: 0, count: 6, bpm: 120, timeMs: t });
    const b = oscillatorValue(chaseCfg, { index: 3, count: 6, bpm: 120, timeMs: t });
    if (a !== b) foundDifference = true;
  }
  assert.ok(foundDifference, "chase doit produire des valeurs distinctes entre index sur la durée");

  // Vérifie aussi un instant précis non trivial.
  const ta = oscillatorValue(chaseCfg, { index: 1, count: 4, bpm: 120, timeMs: 250 });
  const tb = oscillatorValue(chaseCfg, { index: 2, count: 4, bpm: 120, timeMs: 250 });
  assert.notEqual(ta, tb);
}

// (d) amount=0 -> toujours = round(center), quels que soient forme/temps/index.
{
  for (const waveform of waveforms) {
    for (let t = 0; t < 3000; t += 123) {
      const value = oscillatorValue(
        { waveform, amount: 0, speedBars: 1, chase: 0.9, shape: 0.7, center: 137 },
        { index: 2, count: 5, bpm: 128, timeMs: t },
      );
      assert.equal(value, 137, `amount=0 doit donner center (${waveform}, t=${t})`);
    }
  }
  // center non entier -> round.
  const rounded = oscillatorValue({ waveform: "sine", amount: 0, speedBars: 1, chase: 0, shape: 0, center: 100.6 }, { index: 0, count: 1, bpm: 120, timeMs: 999 });
  assert.equal(rounded, 101);
}

console.log("oscillatorEngine tests passed");
