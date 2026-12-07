// ─────────────────────────────────────────────────────────────────────────
// lookCapture.test.ts — « Enregistrer le look » photographie l'état des projecteurs patchés.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { captureLook } from "../src/lib/lookCapture";

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("lookCapture\n");

const live = new Map<string, number>([["1:41", 255], ["1:42", 200], ["1:45", 10], ["2:1", 128]]);
const read = (u: number, c: number) => live.get(`${u}:${c}`) ?? 0;

check("capture tous les canaux d'un projecteur, zéros compris", () => {
  const look = captureLook([{ universe: 1, start_address: 41, total_channels: 7 }], read);
  assert.equal(look.channelCount, 7);
  assert.equal(look.activeCount, 3);
  assert.deepEqual(look.dmxValues, { 41: 255, 42: 200, 43: 0, 44: 0, 45: 10, 46: 0, 47: 0 });
  assert.deepEqual(look.dmxCommands, []);
});

check("l'univers 2 va dans dmxCommands, l'univers 1 dans dmxValues", () => {
  const look = captureLook([
    { universe: 1, start_address: 41, total_channels: 1 },
    { universe: 2, start_address: 1, total_channels: 2 },
  ], read);
  assert.deepEqual(look.dmxValues, { 41: 255 });
  assert.deepEqual(look.dmxCommands, [
    { universe: 2, channel: 1, value: 128 },
    { universe: 2, channel: 2, value: 0 },
  ]);
});

check("aucun projecteur : look vide", () => {
  const look = captureLook([], read);
  assert.equal(look.channelCount, 0);
  assert.equal(look.activeCount, 0);
});

check("deux projecteurs qui se chevauchent : un canal n'est compté qu'une fois", () => {
  const look = captureLook([
    { universe: 1, start_address: 41, total_channels: 3 },
    { universe: 1, start_address: 42, total_channels: 3 },
  ], read);
  assert.equal(look.channelCount, 4);
});

check("valeurs bornées 0–255, canaux hors 1–512 ignorés, NaN → 0", () => {
  const look = captureLook([{ universe: 1, start_address: 511, total_channels: 5 }], (_u, c) => (c === 511 ? 999 : c === 512 ? Number.NaN : 5));
  assert.equal(look.dmxValues[511], 255);
  assert.equal(look.dmxValues[512], 0);
  assert.equal(look.channelCount, 2);
});

console.log(failures === 0 ? "\n✅ lookCapture : tous les checks passent" : `\n❌ lookCapture : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
