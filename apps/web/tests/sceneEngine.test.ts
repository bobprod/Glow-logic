// ─────────────────────────────────────────────────────────────────────────
// sceneEngine.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:sceneengine  (depuis apps/web)
//
// Le cœur du test : une RÉFÉRENCE qui reproduit fidèlement l'ancienne logique du
// store (smartModeSlice.triggerSmartPad : application avec masque + master, et
// deactivatePadDmx) est comparée au nouveau moteur sur des scènes aléatoires.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { applyMaster } from "../src/lib/masterScale";
import {
  buildFrame,
  buildRelease,
  buildTypeLookup,
  padToScene,
  planFlash,
  toCrossfadeTargets,
  toKeyedFixtures,
  type Frame,
  type PadLike,
} from "../src/lib/sceneEngine";
import type { KeyedFixture } from "../src/lib/fixtureState";
import { isContinuousChannel } from "../src/lib/crossfadeEngine";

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

// ─── RÉFÉRENCE : ancienne logique du store, recopiée ─────────────────────
function legacyChannelType(fixtures: KeyedFixture[], universe: number, channel: number): string | undefined {
  for (const f of fixtures) {
    if ((f.universe ?? 1) !== universe) continue;
    const start = f.startAddress ?? f.start_address ?? 1;
    for (const ch of f.channels) if (start + ch.channel - 1 === channel) return ch.type;
  }
  return undefined;
}

function legacyActivate(pad: PadLike, fixtures: KeyedFixture[], master: number): Map<string, number> {
  const out = new Map<string, number>();
  const mask = pad.enabledChannels;
  const enabled = (channel: number) => mask === undefined || mask.includes(channel);
  for (const [chStr, val] of Object.entries(pad.dmxValues ?? {})) {
    const channel = Number(chStr);
    if (!enabled(channel)) continue;
    out.set(`1:${channel}`, applyMaster(Number(val), legacyChannelType(fixtures, 1, channel), master));
  }
  for (const c of pad.dmxCommands ?? []) {
    if (!enabled(c.channel)) continue;
    out.set(`${c.universe}:${c.channel}`, applyMaster(c.value, legacyChannelType(fixtures, c.universe, c.channel), master));
  }
  return out;
}

const LEGACY_INTENSITY = ["dimmer", "red", "green", "blue", "white", "amber", "uv", "strobe", "shutter", "intensity"];
function legacyDeactivate(pad: PadLike, fixtures: KeyedFixture[]): Set<string> {
  const zeroed = new Set<string>();
  const intensityChannels = new Set<number>();
  const intensityCommands = new Set<string>();
  for (const f of fixtures) {
    const universe = f.universe ?? 1;
    const start = f.startAddress ?? f.start_address ?? 1;
    for (const ch of f.channels) {
      if (LEGACY_INTENSITY.includes(ch.type)) {
        intensityChannels.add(start + ch.channel - 1);
        intensityCommands.add(`${universe}:${start + ch.channel - 1}`);
      }
    }
  }
  for (const chStr of Object.keys(pad.dmxValues ?? {})) {
    const ch = Number(chStr);
    if (intensityChannels.has(ch) || ch === 6 || ch === 7) zeroed.add(`1:${ch}`);
  }
  for (const c of pad.dmxCommands ?? []) {
    if (intensityCommands.size === 0 || intensityCommands.has(`${c.universe}:${c.channel}`)) zeroed.add(`${c.universe}:${c.channel}`);
  }
  return zeroed;
}

const frameMap = (frame: Frame) => new Map(frame.writes.map((w) => [`${w.universe}:${w.channel}`, w.value]));

// ─── Générateur déterministe ─────────────────────────────────────────────
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TYPES_WITH_INTENSITY = ["dimmer", "intensity", "red", "green", "blue", "white", "amber", "uv", "pan", "pan_fine",
  "tilt", "tilt_fine", "strobe", "shutter", "zoom", "gobo", "prism", "color_wheel", "focus", "speed", "macro", "custom"];
const TYPES_NO_INTENSITY = ["pan", "pan_fine", "tilt", "tilt_fine", "zoom", "gobo", "prism", "color_wheel", "focus", "speed", "macro", "custom"];

// Fixtures placées bout à bout dans l'univers 1 (pas de chevauchement), comme un vrai patch.
function randomPatch(rand: () => number, types: string[]): KeyedFixture[] {
  const fixtures: KeyedFixture[] = [];
  let address = 1 + Math.floor(rand() * 10);
  const count = Math.floor(rand() * 4); // 0 à 3 fixtures (0 = patch vide, cas de la démo)
  for (let n = 0; n < count; n++) {
    const size = 1 + Math.floor(rand() * 10);
    fixtures.push({
      key: `f${n}`, universe: 1, startAddress: address,
      channels: Array.from({ length: size }, (_, c) => ({ channel: c + 1, type: types[Math.floor(rand() * types.length)] })),
    });
    address += size + Math.floor(rand() * 4);
  }
  return fixtures;
}

// Patch quelconque : univers 1 ou 2, adresses qui se chevauchent (cas réel de ce projet).
function randomWildPatch(rand: () => number, types: string[]): KeyedFixture[] {
  const count = Math.floor(rand() * 4);
  return Array.from({ length: count }, (_, n) => ({
    key: `w${n}`, universe: 1 + Math.floor(rand() * 2), startAddress: 1 + Math.floor(rand() * 40),
    channels: Array.from({ length: 1 + Math.floor(rand() * 12) }, (_, c) => ({ channel: c + 1, type: types[Math.floor(rand() * types.length)] })),
  }));
}

function randomPad(rand: () => number, withMask: boolean): PadLike {
  const dmxValues: Record<number, number> = {};
  const n = Math.floor(rand() * 25);
  for (let i = 0; i < n; i++) dmxValues[1 + Math.floor(rand() * 60)] = Math.floor(rand() * 256);
  const dmxCommands: Array<{ universe: number; channel: number; value: number }> = [];
  const m = Math.floor(rand() * 15);
  for (let i = 0; i < m; i++) dmxCommands.push({ universe: 1 + Math.floor(rand() * 2), channel: 1 + Math.floor(rand() * 60), value: Math.floor(rand() * 256) });
  const pad: PadLike = {};
  if (rand() < 0.9) pad.dmxValues = dmxValues;
  if (rand() < 0.7) pad.dmxCommands = dmxCommands;
  if (withMask && rand() < 0.6) pad.enabledChannels = Array.from({ length: Math.floor(rand() * 40) }, () => 1 + Math.floor(rand() * 60));
  return pad;
}

// ─── Équivalence avec l'ancienne logique ─────────────────────────────────
test("Équivalence d'application : 1000 scènes (masque, master, patchs rangés ou chevauchants)", () => {
  const rand = rng(2026);
  for (let i = 0; i < 1000; i++) {
    const pool = rand() < 0.8 ? TYPES_WITH_INTENSITY : TYPES_NO_INTENSITY;
    const fixtures = rand() < 0.5 ? randomPatch(rand, pool) : randomWildPatch(rand, pool);
    const pad = randomPad(rand, true);
    const master = [255, 255, 128, 0, 200][Math.floor(rand() * 5)];
    const legacy = legacyActivate(pad, fixtures, master);
    const engine = frameMap(buildFrame([padToScene(pad)], fixtures, master));
    try {
      assert.deepEqual([...engine.entries()].sort(), [...legacy.entries()].sort());
    } catch (err) {
      throw new Error(`itération ${i} (master ${master}, masque ${JSON.stringify(pad.enabledChannels)}) : ${(err as Error).message.split("\n").slice(0, 8).join(" | ")}`);
    }
  }
});

test("Équivalence de coupure : 1000 scènes sans masque, patchs rangés ou chevauchants, avec ou sans intensité", () => {
  const rand = rng(77);
  for (let i = 0; i < 1000; i++) {
    const pool = rand() < 0.7 ? TYPES_WITH_INTENSITY : TYPES_NO_INTENSITY;
    const fixtures = rand() < 0.5 ? randomPatch(rand, pool) : randomWildPatch(rand, pool);
    const pad = randomPad(rand, false);
    const frame = buildFrame([padToScene(pad)], fixtures, 255);
    const legacy = legacyDeactivate(pad, fixtures);
    const engine = new Set(buildRelease(frame, { writes: [] }, fixtures).map((w) => `${w.universe}:${w.channel}`));
    try {
      assert.deepEqual([...engine].sort(), [...legacy].sort());
    } catch (err) {
      throw new Error(`itération ${i} : ${(err as Error).message.split("\n").slice(0, 8).join(" | ")}`);
    }
  }
});

test("La coupure ne remet à 0 que des valeurs de 0", () => {
  const rand = rng(5);
  const fixtures = randomPatch(rand, TYPES_WITH_INTENSITY);
  const frame = buildFrame([padToScene(randomPad(rand, false))], fixtures, 255);
  assert.ok(buildRelease(frame, { writes: [] }, fixtures).every((w) => w.value === 0));
});

// ─── Cas ciblés ──────────────────────────────────────────────────────────
const lyre: KeyedFixture = {
  key: "lyre", universe: 1, startAddress: 1,
  channels: [
    { channel: 1, type: "pan" }, { channel: 2, type: "pan_fine" }, { channel: 3, type: "tilt" },
    { channel: 4, type: "tilt_fine" }, { channel: 5, type: "gobo" }, { channel: 6, type: "dimmer" },
  ],
};
const par: KeyedFixture = {
  key: "par", universe: 1, startAddress: 20,
  channels: [{ channel: 1, type: "red" }, { channel: 2, type: "green" }, { channel: 3, type: "blue" }],
};

test("Master : n'atténue que les canaux d'intensité", () => {
  const frame = buildFrame([padToScene({ dmxValues: { 5: 200, 6: 200 } })], [lyre], 128);
  const m = frameMap(frame);
  assert.equal(m.get("1:5"), 200);                         // gobo inchangé
  assert.equal(m.get("1:6"), Math.round(200 * 128 / 255)); // dimmer atténué
});

test("Masque : un canal masqué n'est pas écrit (il garde sa valeur courante)", () => {
  const frame = buildFrame([padToScene({ dmxValues: { 1: 10, 5: 20, 6: 30 }, enabledChannels: [6] })], [lyre], 255);
  assert.deepEqual(frame.writes.map((w) => w.channel), [6]);
});

test("Masque vide : aucune écriture", () => {
  assert.deepEqual(buildFrame([padToScene({ dmxValues: { 1: 10 }, enabledChannels: [] })], [lyre], 255).writes, []);
});

test("Coupure : l'intensité repasse à 0, pan/gobo gardent leur valeur", () => {
  const frame = buildFrame([padToScene({ dmxValues: { 1: 100, 5: 20, 6: 255 } })], [lyre], 255);
  const rel = buildRelease(frame, { writes: [] }, [lyre]);
  assert.deepEqual(rel.map((w) => `${w.channel}=${w.value}`), ["6=0"]);
});

test("Coupure avec masque : seuls les canaux réellement écrits sont coupés", () => {
  const frame = buildFrame([padToScene({ dmxValues: { 6: 255 }, enabledChannels: [] })], [lyre], 255);
  assert.deepEqual(buildRelease(frame, { writes: [] }, [lyre]), []); // la scène n'a rien écrit
});

test("Coupure : un canal encore piloté par la scène suivante n'est pas remis à 0", () => {
  const prev = buildFrame([padToScene({ dmxValues: { 6: 255 } })], [lyre], 255);
  const next = buildFrame([padToScene({ dmxValues: { 6: 100 } })], [lyre], 255);
  assert.deepEqual(buildRelease(prev, next, [lyre]), []);
});

test("Patch vide (démo) : canaux 6 et 7 de dmxValues et toutes les commandes repassent à 0", () => {
  const pad: PadLike = { dmxValues: { 1: 127, 6: 255, 7: 50 }, dmxCommands: [{ universe: 1, channel: 9, value: 255 }] };
  const rel = buildRelease(buildFrame([padToScene(pad)], [], 255), { writes: [] }, []);
  assert.deepEqual(rel.map((w) => `${w.universe}:${w.channel}`).sort(), ["1:6", "1:7", "1:9"]);
});

test("Fixtures qui se chevauchent : le vert d'un PAR au canal 3 est coupé même si la 1re fixture y a un tilt", () => {
  const beam: KeyedFixture = { key: "beam", universe: 1, startAddress: 1, channels: [
    { channel: 1, type: "pan" }, { channel: 2, type: "pan_fine" }, { channel: 3, type: "tilt" }] };
  const rgb: KeyedFixture = { key: "rgb", universe: 1, startAddress: 1, channels: [
    { channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "green" }] };
  const frame = buildFrame([padToScene({ dmxValues: { 3: 127 } })], [beam, rgb], 255);
  assert.equal(frameMap(frame).get("1:3"), 127);
  const rel = buildRelease(frame, { writes: [] }, [beam, rgb]);
  assert.deepEqual(rel.map((w) => `${w.universe}:${w.channel}=${w.value}`), ["1:3=0"]);
});

test("Types de canaux : première fixture couvrant l'adresse", () => {
  const typeOf = buildTypeLookup([lyre, par]);
  assert.equal(typeOf(1, 6), "dimmer");
  assert.equal(typeOf(1, 20), "red");
  assert.equal(typeOf(2, 6), undefined);
});

test("Fondu : cibles continues/discrètes selon le type", () => {
  const frame = buildFrame([padToScene({ dmxValues: { 5: 10, 6: 20 } })], [lyre], 255);
  const targets = toCrossfadeTargets(frame.writes, isContinuousChannel);
  const gobo = targets.find((t) => t.channel === 5)!;
  const dimmer = targets.find((t) => t.channel === 6)!;
  assert.equal(gobo.continuous, false); // le gobo « snappe »
  assert.equal(dimmer.continuous, true);
});

// ─── Plusieurs scènes : mélange ──────────────────────────────────────────
test("Deux scènes : rouge + bleu sur un PAR = R et B pleins (mélange additif)", () => {
  const a = padToScene({ dmxValues: { 20: 255, 21: 0, 22: 0 } }, "rouge");
  const b = padToScene({ dmxValues: { 20: 0, 21: 0, 22: 255 } }, "bleu");
  const m = frameMap(buildFrame([a, b], [par], 255));
  assert.deepEqual([m.get("1:20"), m.get("1:21"), m.get("1:22")], [255, 0, 255]);
});

test("Deux scènes : la dernière lancée gagne sur le pan", () => {
  const a = padToScene({ dmxValues: { 1: 0x10, 2: 0x00 } }, "a");
  const b = padToScene({ dmxValues: { 1: 0x80, 2: 0x00 } }, "b");
  const m = frameMap(buildFrame([a, b], [lyre], 255));
  assert.equal(m.get("1:1"), 0x80);
});

test("Fader d'une scène : 50 % donne la moitié d'intensité sur une fixture sans dimmer, teinte intacte", () => {
  const scene = { ...padToScene({ dmxValues: { 20: 255, 21: 0, 22: 0 } }, "r"), weight: 0.5 };
  const other = { ...padToScene({ dmxValues: { 20: 0, 21: 255, 22: 0 } }, "g"), weight: 0 };
  const m = frameMap(buildFrame([scene, other], [par], 255));
  assert.deepEqual([m.get("1:20"), m.get("1:21"), m.get("1:22")], [128, 0, 0]); // rouge à 50 %, vert (poids 0) absent
});

test("Adaptateurs : un pad devient une scène (valeurs puis commandes, la dernière gagne)", () => {
  const scene = padToScene({ dmxValues: { 5: 10 }, dmxCommands: [{ universe: 1, channel: 5, value: 99 }], enabledChannels: [5] }, 7);
  assert.equal(scene.id, 7);
  assert.deepEqual(scene.mask, [5]);
  const m = frameMap(buildFrame([scene], [], 255));
  assert.equal(m.get("1:5"), 99);
});

test("Adaptateurs : fixtures du store → fixtures du moteur", () => {
  const kf = toKeyedFixtures([
    { id: 3, nodeId: "n3", universe: 2, startAddress: 10, channels: [{ channel: 1, type: "dimmer", name: "x" }] },
    { id: 4, start_address: 5, channels: [] },
  ]);
  assert.deepEqual(kf[0], { key: "n3", universe: 2, startAddress: 10, channels: [{ channel: 1, type: "dimmer" }] });
  assert.deepEqual(kf[1], { key: "4", universe: 1, startAddress: 5, channels: [] });
});

// Simule la séquence « superposée » du store : activer/couper des pads, trame après trame.
function layeredSequence(pads: PadLike[], toggles: number[], fixtures: KeyedFixture[], master = 255) {
  let active: number[] = [];
  let last: Frame = { writes: [] };
  const steps: Array<{ active: number[]; frame: Map<string, number>; released: string[] }> = [];
  for (const index of toggles) {
    active = active.includes(index) ? active.filter((i) => i !== index) : [...active, index];
    const scenes = active.map((i, order) => ({ ...padToScene(pads[i], i), launchedAt: order }));
    const next = scenes.length > 0 ? buildFrame(scenes, fixtures, master) : { writes: [] };
    const released = buildRelease(last, next, fixtures).map((w) => `${w.universe}:${w.channel}`);
    steps.push({ active: [...active], frame: frameMap(next), released });
    last = next;
  }
  return steps;
}

test("Superposition : deux scènes actives se mélangent, couper l'une laisse l'autre intacte", () => {
  const pads: PadLike[] = [
    { dmxValues: { 20: 255, 21: 0, 22: 0 } },   // rouge
    { dmxValues: { 20: 0, 21: 0, 22: 255 } },   // bleu
  ];
  const [a, ab, b] = layeredSequence(pads, [0, 1, 0], [par]);
  assert.deepEqual([a.frame.get("1:20"), a.frame.get("1:21"), a.frame.get("1:22")], [255, 0, 0]);
  assert.deepEqual([ab.frame.get("1:20"), ab.frame.get("1:21"), ab.frame.get("1:22")], [255, 0, 255]); // rose
  assert.deepEqual([b.frame.get("1:20"), b.frame.get("1:21"), b.frame.get("1:22")], [0, 0, 255]);      // bleu seul
});

test("Superposition : couper une scène remet à 0 ses canaux d'intensité qui ne sont plus pilotés", () => {
  const pads: PadLike[] = [
    { dmxValues: { 6: 255 } },                  // dimmer de la lyre
    { dmxValues: { 5: 40 } },                   // gobo seulement
  ];
  const [on0, on1, off0] = layeredSequence(pads, [0, 1, 0], [lyre]);
  assert.equal(on0.frame.get("1:6"), 255);
  assert.deepEqual(on1.frame.get("1:6"), 255);      // les deux sont actives : le dimmer reste
  assert.deepEqual(off0.released, ["1:6"]);         // on coupe la scène 0 : son dimmer repasse à 0, pas le gobo
  assert.equal(off0.frame.get("1:5"), 40);
});

test("Superposition : toutes les scènes coupées → tout ce qui était piloté en intensité repasse à 0", () => {
  const pads: PadLike[] = [{ dmxValues: { 5: 10, 6: 200 } }];
  const [, off] = layeredSequence(pads, [0, 0], [lyre]);
  assert.deepEqual(off.active, []);
  assert.deepEqual(off.released, ["1:6"]);   // gobo (canal 5) garde sa valeur
  assert.equal(off.frame.size, 0);
});

test("Superposition : la dernière scène lancée gagne sur le pan, y compris après un retour", () => {
  const pads: PadLike[] = [
    { dmxValues: { 1: 0x10, 2: 0x00 } },
    { dmxValues: { 1: 0x80, 2: 0x00 } },
  ];
  const [, ab, , aba] = layeredSequence(pads, [0, 1, 1, 1], [lyre]);
  assert.equal(ab.frame.get("1:1"), 0x80);   // B lancé après A
  assert.equal(aba.frame.get("1:1"), 0x80);  // B coupé puis relancé : redevient le dernier
});

test("Superposition : master appliqué au mélange, pas aux paramètres", () => {
  const pads: PadLike[] = [{ dmxValues: { 5: 200, 6: 200 } }];
  const [step] = layeredSequence(pads, [0], [lyre], 128);
  assert.equal(step.frame.get("1:5"), 200);
  assert.equal(step.frame.get("1:6"), Math.round(200 * 128 / 255));
});

// Mini « sortie DMX » pour tester le flash comme le fait le store (setChannel / getChannel / snapshot).
function fakeOutput(initial: Record<string, number> = {}) {
  const values = new Map<string, number>(Object.entries(initial));
  return {
    get: (u: number, c: number) => values.get(`${u}:${c}`) ?? 0,
    set: (u: number, c: number, v: number) => { values.set(`${u}:${c}`, v); },
    dump: () => Object.fromEntries([...values.entries()].sort()),
  };
}

test("Flash : l'appui applique la scène, le relâchement restaure exactement l'état d'avant", () => {
  const out = fakeOutput({ "1:1": 7, "1:5": 33, "1:6": 100 });          // l'état courant de la console
  const frame = buildFrame([padToScene({ dmxValues: { 1: 200, 5: 10, 6: 255 } })], [lyre], 255);
  const plan = planFlash(frame, out.get);
  plan.apply.forEach((w) => out.set(w.universe, w.channel, w.value));    // appui
  assert.deepEqual(out.dump(), { "1:1": 200, "1:5": 10, "1:6": 255 });
  plan.snapshot.forEach((s) => out.set(s.universe, s.channel, s.value)); // relâchement
  assert.deepEqual(out.dump(), { "1:1": 7, "1:5": 33, "1:6": 100 });
});

test("Flash : un canal que la scène n'écrit pas n'est ni modifié ni restauré", () => {
  const out = fakeOutput({ "1:2": 9, "1:6": 50 });
  const frame = buildFrame([padToScene({ dmxValues: { 6: 255 } })], [lyre], 255);
  const plan = planFlash(frame, out.get);
  assert.deepEqual(plan.snapshot.map((s) => `${s.universe}:${s.channel}`), ["1:6"]);
  plan.apply.forEach((w) => out.set(w.universe, w.channel, w.value));
  plan.snapshot.forEach((s) => out.set(s.universe, s.channel, s.value));
  assert.equal(out.get(1, 2), 9);
});

test("Flash : une valeur courante absente (0) est restaurée à 0 ; masque et master respectés", () => {
  const out = fakeOutput();
  const frame = buildFrame([padToScene({ dmxValues: { 5: 200, 6: 200 }, enabledChannels: [6] })], [lyre], 128);
  const plan = planFlash(frame, out.get);
  assert.deepEqual(plan.apply.map((w) => `${w.channel}=${w.value}`), [`6=${Math.round(200 * 128 / 255)}`]); // gobo masqué
  plan.apply.forEach((w) => out.set(w.universe, w.channel, w.value));
  plan.snapshot.forEach((s) => out.set(s.universe, s.channel, s.value));
  assert.equal(out.get(1, 6), 0);
});

test("Flash : même valeurs que l'application normale de la scène", () => {
  const rand = rng(404);
  for (let i = 0; i < 300; i++) {
    const fixtures = randomPatch(rand, TYPES_WITH_INTENSITY);
    const pad = randomPad(rand, true);
    const frame = buildFrame([padToScene(pad)], fixtures, 255);
    const flashed = new Map(planFlash(frame, () => 0).apply.map((w) => [`${w.universe}:${w.channel}`, w.value]));
    assert.deepEqual([...flashed.entries()].sort(), [...legacyActivate(pad, fixtures, 255).entries()].sort());
  }
});

test("Entrées vides et scène sans écriture", () => {
  assert.deepEqual(buildFrame([], [lyre], 255).writes, []);
  assert.deepEqual(buildFrame([padToScene({})], [lyre], 255).writes, []);
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
