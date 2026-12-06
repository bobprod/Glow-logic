import assert from "node:assert/strict";

// ============================================================
// midiClock — calcul pur BPM et phase depuis les horodatages (PHASE 2)
// Aucun port MIDI réel : on fournit des horodatages en millisecondes.
// Exécution : `npm run test:midi`.
// ============================================================

import { bpmFromClockTimes, MidiClockDecoder } from "../core/inputs/midiClock";

let failures = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`  ❌ ${name}\n     ${(err as Error).message}`);
  }
}

const PULSE_MS_AT_120 = 500 / 24;

function pulses(count: number, intervalMs: number, startMs = 0): number[] {
  return Array.from({ length: count }, (_, i) => startMs + i * intervalMs);
}

check("(a) BPM exact : 25 impulsions à 120 bpm donnent 120", () => {
  const bpm = bpmFromClockTimes(pulses(25, PULSE_MS_AT_120));
  assert.ok(bpm !== null);
  assert.ok(Math.abs(bpm - 120) < 0.01, `reçu ${bpm}`);
});

check("(b) gigue : un écart de ±0,5 ms ne déplace pas le BPM de plus de 0,5", () => {
  const times = pulses(49, PULSE_MS_AT_120).map((t, i) => t + (i % 2 === 0 ? 0.5 : -0.5));
  const bpm = bpmFromClockTimes(times);
  assert.ok(bpm !== null);
  assert.ok(Math.abs(bpm - 120) < 0.5, `reçu ${bpm}`);
});

check("(c) moins de deux horodatages : pas de BPM", () => {
  assert.equal(bpmFromClockTimes([]), null);
  assert.equal(bpmFromClockTimes([1000]), null);
});

check("(d) tempo hors plage 20-300 : pas de BPM", () => {
  // 10 bpm : un temps dure 6 s, soit une impulsion toutes les 250 ms (6000 / 24).
  assert.equal(bpmFromClockTimes(pulses(5, 250)), null);
});

check("(e) décodeur : Start remet la phase à zéro, Stop et Continue sont reconnus", () => {
  const decoder = new MidiClockDecoder();
  const start = decoder.push(0xfa, 0);
  assert.equal(start?.event, "start");
  assert.equal(start?.phase, 0);
  assert.equal(decoder.push(0xfc, 10)?.event, "stop");
  assert.equal(decoder.push(0xfb, 20)?.event, "continue");
});

check("(f) décodeur : la phase vaut (impulsion mod 24) / 24, un battement tous les 24 pulses", () => {
  const decoder = new MidiClockDecoder();
  decoder.push(0xfa, 0);
  const times = pulses(25, PULSE_MS_AT_120);
  const updates = times.map((t) => decoder.push(0xf8, t));
  assert.equal(updates[0]?.phase, 0);
  assert.equal(updates[12]?.phase, 0.5);
  assert.equal(updates[24]?.phase, 0);
});

check("(g) décodeur : le BPM est fourni dès qu'il y a deux impulsions, proche de 120 après 25", () => {
  const decoder = new MidiClockDecoder();
  decoder.push(0xfa, 0);
  const times = pulses(25, PULSE_MS_AT_120);
  let last = decoder.push(0xf8, times[0]);
  assert.equal(last?.bpm, undefined);
  for (let i = 1; i < times.length; i += 1) last = decoder.push(0xf8, times[i]);
  assert.ok(last?.bpm !== undefined && Math.abs(last.bpm - 120) < 0.01, `reçu ${last?.bpm}`);
});

check("(h) décodeur : un message qui n'est pas temporel (note on 0x90) est ignoré", () => {
  const decoder = new MidiClockDecoder();
  assert.equal(decoder.push(0x90, 0), null);
});

console.log(failures === 0 ? "\n✅ midiClockMath : tous les checks passent" : `\n❌ midiClockMath : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
