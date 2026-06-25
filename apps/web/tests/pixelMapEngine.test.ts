/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const {
  pixelColorAt,
  computePixelColors,
  hexToRgb,
  DEFAULT_PIXELMAP_CONFIG,
} = require("../src/lib/pixelMapEngine");

const TYPES = ["solid", "sweep", "pulse", "rainbow"];

// (0) DEFAULT_PIXELMAP_CONFIG conforme au contrat.
assert.equal(DEFAULT_PIXELMAP_CONFIG.type, "solid");
assert.equal(DEFAULT_PIXELMAP_CONFIG.colorA, "#22d3ee");
assert.equal(DEFAULT_PIXELMAP_CONFIG.colorB, "#f43f5e");
assert.equal(DEFAULT_PIXELMAP_CONFIG.speed, 1);

// (a) solid => colorA exact, quels que soient temps/position.
{
  const cfg = { type: "solid", colorA: "#22d3ee", colorB: "#f43f5e", speed: 1 };
  const expected = hexToRgb("#22d3ee"); // { r:34, g:211, b:238 }
  assert.deepEqual(expected, { r: 34, g: 211, b: 238 });
  for (let t = 0; t < 5000; t += 311) {
    for (const x of [0, 0.25, 0.5, 0.73, 1]) {
      for (const y of [0, 0.4, 1]) {
        const c = pixelColorAt(cfg, t, x, y);
        assert.deepEqual(c, expected, `solid doit rendre colorA exact (t=${t}, x=${x}, y=${y})`);
      }
    }
  }
}

// (b) Déterminisme : mêmes entrées => même sortie sur les 4 types.
{
  for (const type of TYPES) {
    const cfg = { type, colorA: "#22d3ee", colorB: "#f43f5e", speed: 1.7 };
    const c1 = pixelColorAt(cfg, 1234, 0.42, 0.18);
    const c2 = pixelColorAt(cfg, 1234, 0.42, 0.18);
    assert.deepEqual(c1, c2, `déterminisme attendu pour ${type}`);
  }
}

// (c) Bornes 0..255 entiers sur les 4 types, positions et temps variés, configs extrêmes.
{
  for (const type of TYPES) {
    for (const speed of [0, 0.5, 1, 4, 100, -2]) {
      for (let t = 0; t < 6000; t += 271) {
        for (const x of [0, 0.13, 0.5, 0.87, 1, -0.3, 1.4]) {
          for (const y of [0, 0.5, 1, -0.2, 1.6]) {
            const c = pixelColorAt(
              { type, colorA: "#ffffff", colorB: "#000000", speed },
              t,
              x,
              y,
            );
            for (const ch of ["r", "g", "b"]) {
              assert.ok(
                Number.isInteger(c[ch]) && c[ch] >= 0 && c[ch] <= 255,
                `borne dépassée ${ch}=${c[ch]} (${type}, speed=${speed}, t=${t}, x=${x}, y=${y})`,
              );
            }
          }
        }
      }
    }
  }
}

// (d) sweep varie avec x (à un instant donné, deux x distincts => couleurs différentes).
{
  const cfg = { type: "sweep", colorA: "#000000", colorB: "#ffffff", speed: 1 };
  // gradient horizontal : x=0 -> proche A (noir), x=0.5 -> proche B (blanc) à t=0.
  const c0 = pixelColorAt(cfg, 0, 0, 0.5);
  const c1 = pixelColorAt(cfg, 0, 0.5, 0.5);
  assert.notDeepEqual(c0, c1, "sweep doit varier avec x");
  // y n'a aucun effet sur sweep.
  const cy0 = pixelColorAt(cfg, 0, 0.3, 0);
  const cy1 = pixelColorAt(cfg, 0, 0.3, 1);
  assert.deepEqual(cy0, cy1, "sweep ne dépend pas de y");
}

// (e) rainbow varie avec x.
{
  const cfg = { type: "rainbow", colorA: "#22d3ee", colorB: "#f43f5e", speed: 4 };
  let found = false;
  for (let i = 0; i < 10 && !found; i++) {
    const x = i / 10;
    const a = pixelColorAt(cfg, 0, 0, 0.5);
    const b = pixelColorAt(cfg, 0, x, 0.5);
    if (a.r !== b.r || a.g !== b.g || a.b !== b.b) found = true;
  }
  assert.ok(found, "rainbow doit varier avec x");
}

// (f) sweep/rainbow varient aussi dans le temps (champ animé).
{
  const sweep = { type: "sweep", colorA: "#000000", colorB: "#ffffff", speed: 1 };
  let movedSweep = false;
  for (let t = 0; t < 1000 && !movedSweep; t += 50) {
    const a = pixelColorAt(sweep, 0, 0.3, 0.5);
    const b = pixelColorAt(sweep, t, 0.3, 0.5);
    if (a.r !== b.r || a.g !== b.g || a.b !== b.b) movedSweep = true;
  }
  assert.ok(movedSweep, "sweep doit défiler dans le temps");
}

// (g) hexToRgb robuste.
{
  assert.deepEqual(hexToRgb("#22d3ee"), { r: 34, g: 211, b: 238 });
  assert.deepEqual(hexToRgb("#22D3EE"), { r: 34, g: 211, b: 238 }, "casse indifférente");
  assert.deepEqual(hexToRgb("  #22d3ee  "), { r: 34, g: 211, b: 238 }, "espaces tolérés");
  assert.deepEqual(hexToRgb("22d3ee"), { r: 34, g: 211, b: 238 }, "sans #");
  assert.deepEqual(hexToRgb("#fff"), { r: 255, g: 255, b: 255 }, "format court #rgb");
  assert.deepEqual(hexToRgb("#f00"), { r: 255, g: 0, b: 0 }, "format court #rgb rouge");
  // invalides => noir
  for (const bad of ["", "#", "#xyz", "#12", "#1234567", "nope", "#gggggg", null, undefined, 42]) {
    assert.deepEqual(hexToRgb(bad), { r: 0, g: 0, b: 0 }, `invalide => noir: ${String(bad)}`);
  }
}

// (h) computePixelColors == appels unitaires.
{
  const cfg = { type: "pulse", colorA: "#22d3ee", colorB: "#f43f5e", speed: 2 };
  const positions = [
    { x: 0, y: 0 },
    { x: 0.5, y: 0.5 },
    { x: 1, y: 1 },
    { x: 0.3, y: 0.7 },
  ];
  const batch = computePixelColors(cfg, 999, positions);
  assert.equal(batch.length, positions.length);
  positions.forEach((p, i) => {
    assert.deepEqual(batch[i], pixelColorAt(cfg, 999, p.x, p.y), `batch[${i}] doit égaler pixelColorAt`);
  });
}

console.log("pixelMapEngine tests passed");
