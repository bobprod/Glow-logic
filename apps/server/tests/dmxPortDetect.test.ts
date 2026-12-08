import assert from "node:assert/strict";
import { pickDmxPort, isDmxAdapter, listDmxPortCandidates, SerialPortInfo } from "../services/dmxPortDetect";

// Spécification : le port enregistré est gardé s'il existe, sinon on prend l'adaptateur FTDI/DMX.
const doremidi: SerialPortInfo = { path: "COM7", vendorId: "0403", manufacturer: "FTDI" };
const arduino: SerialPortInfo = { path: "COM3", vendorId: "2341", manufacturer: "Arduino" };
const bluetooth: SerialPortInfo = { path: "COM4", vendorId: undefined, manufacturer: undefined };

let echecs = 0;
function test(nom: string, fn: () => void) {
  try { fn(); console.log(`  ✅ ${nom}`); }
  catch (err) { echecs += 1; console.error(`  ❌ ${nom}\n     ${(err as Error).message}`); }
}

console.log("dmxPortDetect\n");

test("un DOREMiDi/FTDI branché sur COM7 est trouvé sans réglage", () => {
  const c = pickDmxPort([arduino, doremidi, bluetooth]);
  assert.equal(c.port, "COM7");
  assert.equal(c.source, "detected");
});

test("le port enregistré est gardé s'il est encore présent, même si un autre adaptateur existe", () => {
  const autre: SerialPortInfo = { path: "COM9", vendorId: "0403", manufacturer: "FTDI" };
  const c = pickDmxPort([doremidi, autre], "COM9");
  assert.equal(c.port, "COM9");
  assert.equal(c.source, "configured");
});

test("un port enregistré absent (COM5 après un changement de câble) est remplacé par l'adaptateur trouvé", () => {
  const c = pickDmxPort([doremidi], "COM5");
  assert.equal(c.port, "COM7");
  assert.equal(c.source, "detected");
  assert.ok(c.reason.includes("COM5") && c.reason.includes("COM7"), c.reason);
});

test("aucun adaptateur DMX : pas de port (l'appelant garde son défaut)", () => {
  const c = pickDmxPort([arduino, bluetooth]);
  assert.equal(c.port, null);
  assert.equal(c.source, "none");
});

test("aucun port du tout", () => {
  assert.equal(pickDmxPort([]).port, null);
});

test("plusieurs adaptateurs : le premier est retenu et la raison les liste", () => {
  const second: SerialPortInfo = { path: "COM8", vendorId: "0403", manufacturer: "FTDI" };
  const c = pickDmxPort([doremidi, second]);
  assert.equal(c.port, "COM7");
  assert.ok(c.reason.includes("COM8"), c.reason);
});

test("reconnaît FTDI par le fabricant même sans VID, et ENTTEC par le nom", () => {
  assert.equal(isDmxAdapter({ path: "COM1", manufacturer: "FTDI" }), true);
  assert.equal(isDmxAdapter({ path: "COM1", manufacturer: "ENTTEC USB" }), true);
  assert.equal(isDmxAdapter(arduino), false);
});

test("la liste proposée ne garde que les adaptateurs DMX ; sans adaptateur, tous les ports", () => {
  assert.deepEqual(listDmxPortCandidates([arduino, doremidi, bluetooth]).map((p) => p.path), ["COM7"]);
  assert.deepEqual(listDmxPortCandidates([arduino, bluetooth]).map((p) => p.path), ["COM3", "COM4"]);
});

if (echecs > 0) {
  console.error(`\n❌ dmxPortDetect : ${echecs} échec(s)`);
  process.exit(1);
}
console.log("\n✅ dmxPortDetect : tous les checks passent");
