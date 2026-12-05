import assert from "node:assert/strict";
import { applyDmxSnapshot, dmxChannelStore, getDmxChannel, setDmxBlackout, setDmxChannel, subscribeDmxStore } from "../src/lib/dmxLiveStore";

let failures = 0;
function test(label: string, fn: () => void): void {
  try { fn(); console.log(`✅ ${label}`); }
  catch (err) { failures++; console.log(`❌ ${label} — ${err instanceof Error ? err.message : String(err)}`); }
}

test("set/get par univers et canal", () => {
  setDmxChannel(1, 5, 200);
  assert.equal(getDmxChannel(1, 5), 200);
  assert.equal(getDmxChannel(2, 5), 0);
});

test("blackout : tout s'affiche à 0, la valeur réelle est conservée", () => {
  setDmxChannel(1, 7, 99);
  setDmxBlackout(true);
  assert.equal(getDmxChannel(1, 7), 0);
  setDmxBlackout(false);
  assert.equal(getDmxChannel(1, 7), 99);
});

test("snapshot : remplace l'état et une seule notification", () => {
  let calls = 0;
  const off = subscribeDmxStore(() => calls++);
  applyDmxSnapshot({ blackout: false, universes: { "1": { "1": 10, "2": 20 }, "2": { "3": 30 } } });
  off();
  assert.equal(calls, 1);
  assert.equal(getDmxChannel(1, 2), 20);
  assert.equal(getDmxChannel(2, 3), 30);
  assert.equal(dmxChannelStore.has("1:5"), false);
});

test("snapshot en blackout : affichage à 0", () => {
  applyDmxSnapshot({ blackout: true, universes: { "1": { "1": 255 } } });
  assert.equal(getDmxChannel(1, 1), 0);
  setDmxBlackout(false);
  assert.equal(getDmxChannel(1, 1), 255);
});

if (failures > 0) { console.log(`\n${failures} test(s) en échec`); process.exit(1); }
console.log("\ndmxLiveStore : tous les tests passent");
