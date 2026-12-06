// ─────────────────────────────────────────────────────────────────────────
// lookColor.test.ts — la carte d'un look affiche la couleur réellement enregistrée.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import { lookColor } from "../src/lib/lookColor";

let failures = 0;
function check(name: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${name}`); }
  catch (err) { failures += 1; console.error(`  ❌ ${name}\n     ${(err as Error).message}`); }
}

console.log("lookColor\n");

const par = {
  universe: 1,
  start_address: 1,
  channels: [
    { channel: 1, type: "dimmer" },
    { channel: 2, type: "red" },
    { channel: 3, type: "green" },
    { channel: 4, type: "blue" },
  ],
};

check("rouge plein à pleine intensité", () => {
  assert.equal(lookColor({ dmxValues: { 1: 255, 2: 255, 3: 0, 4: 0 } }, [par]), "rgb(255, 0, 0)");
});

check("le gradateur assombrit la couleur", () => {
  assert.equal(lookColor({ dmxValues: { 1: 128, 2: 0, 3: 0, 4: 255 } }, [par]), "rgb(0, 0, 128)");
});

check("projecteur éteint : pas de couleur", () => {
  assert.equal(lookColor({ dmxValues: { 1: 0, 2: 255, 3: 255, 4: 255 } }, [par]), null);
});

check("moyenne de deux projecteurs (dont un dans un autre univers)", () => {
  const second = { ...par, universe: 2, start_address: 10 };
  const color = lookColor(
    {
      dmxValues: { 1: 255, 2: 200, 3: 0, 4: 0 },
      dmxCommands: [
        { universe: 2, channel: 10, value: 255 },
        { universe: 2, channel: 11, value: 0 },
        { universe: 2, channel: 12, value: 0 },
        { universe: 2, channel: 13, value: 100 },
      ],
    },
    [par, second],
  );
  assert.equal(color, "rgb(100, 0, 50)");
});

check("projecteur sans canaux RVB (lyre à roue) : ignoré", () => {
  assert.equal(lookColor({ dmxValues: { 1: 255 } }, [{ universe: 1, start_address: 1, channels: [{ channel: 1, type: "dimmer" }] }]), null);
});

console.log(failures === 0 ? "\n✅ lookColor : tous les checks passent" : `\n❌ lookColor : ${failures} échec(s)`);
if (failures > 0) process.exit(1);
