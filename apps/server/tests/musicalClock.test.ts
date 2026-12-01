import assert from "node:assert/strict";

// ============================================================
// musicalClock — tests de l'horloge musicale (PHASE 2)
// ------------------------------------------------------------
// Temps factice : l'horloge reçoit now() de l'appelant, jamais Date.now().
// - accumulateur de phase (temps, mesure, phrase) ;
// - recalage à chaque battement externe (tap, phase httpSync) ;
// - arbitrage par priorité, maintien de N mesures puis repli ;
// - verrouillage manuel ;
// - décalage light_sync_offset_ms appliqué aux battements ;
// - événements tick (30 Hz max), beat, bar, phrase.
// Exécution : `npm run test:clock` (base temporaire via test-env).
// ============================================================

import { MusicalClock, type BeatEvent } from "../core/musicalClock";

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

function makeClock(options: Partial<ConstructorParameters<typeof MusicalClock>[0]> = {}) {
  const time = { t: 0 };
  const clock = new MusicalClock({ now: () => time.t, initialBpm: 120, ...options });
  return { clock, time };
}

function near(actual: number, expected: number, tolerance = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `attendu ${expected}, reçu ${actual}`);
}

check("(a) accumulateur de phase : temps, mesure et phrase suivent le tempo", () => {
  const { clock, time } = makeClock({ initialBpm: 120 });
  time.t = 1250;
  clock.advance();
  let state = clock.getState();
  assert.equal(state.beat, 2);
  near(state.phase, 0.5);
  assert.equal(state.bar, 0);
  assert.equal(state.phrase, 0);

  time.t = 2000;
  clock.advance();
  state = clock.getState();
  assert.equal(state.beat, 4);
  assert.equal(state.bar, 1);

  time.t = 8000;
  clock.advance();
  state = clock.getState();
  assert.equal(state.beat, 16);
  assert.equal(state.bar, 4);
  assert.equal(state.phrase, 1);
});

check("(b) événements : onBeat, onBar et onPhrase se déclenchent une fois par battement, mesure, phrase", () => {
  const { clock, time } = makeClock({ initialBpm: 120 });
  const beats: BeatEvent[] = [];
  let bars = 0;
  let phrases = 0;
  clock.onBeat((event) => beats.push(event));
  clock.onBar(() => { bars += 1; });
  clock.onPhrase(() => { phrases += 1; });
  for (let t = 0; t <= 8000; t += 10) {
    time.t = t;
    clock.advance();
  }
  assert.equal(beats.length, 16);
  assert.equal(beats[0].beat, 1);
  assert.equal(beats[15].beat, 16);
  assert.equal(bars, 4);
  assert.equal(phrases, 1);
});

check("(c) recalage par tap : le battement tapé devient le temps zéro de la mesure", () => {
  const { clock, time } = makeClock({ initialBpm: 128 });
  time.t = 1000;
  clock.observe({ source: "tap", at: 1000, bpm: 120, beat: true });
  let state = clock.getState();
  assert.equal(state.source, "tap");
  assert.equal(state.bpm, 120);
  near(state.phase, 0);

  // Un battement plus tard, à 120 bpm, la phase suit le nouveau tempo depuis le tap.
  time.t = 1250;
  clock.advance();
  state = clock.getState();
  near(state.phase, 0.5);
});

check("(d) recalage par phase httpSync : la phase fournie est respectée", () => {
  const { clock } = makeClock({ initialBpm: 120 });
  clock.observe({ source: "httpSync", at: 1000, bpm: 120, phase: 0.25 });
  const state = clock.getState();
  assert.equal(state.source, "httpSync");
  near(state.phase, 0.25);
});

check("(e) priorité : tap l'emporte sur httpSync, qui est ignoré tant que tap est vivant", () => {
  const { clock, time } = makeClock({ initialBpm: 128 });
  time.t = 0;
  clock.observe({ source: "httpSync", at: 0, bpm: 100 });
  assert.equal(clock.getState().source, "httpSync");
  assert.equal(clock.getState().bpm, 100);

  clock.observe({ source: "tap", at: 10, bpm: 120, beat: true });
  assert.equal(clock.getState().source, "tap");
  assert.equal(clock.getState().bpm, 120);

  clock.observe({ source: "httpSync", at: 20, bpm: 90 });
  assert.equal(clock.getState().source, "tap");
  assert.equal(clock.getState().bpm, 120);
});

check("(f) maintien : la source se tait, l'horloge garde son tempo N mesures puis se replie", () => {
  const { clock, time } = makeClock({ initialBpm: 128, holdBars: 2 });
  clock.observe({ source: "tap", at: 0, bpm: 120, beat: true });
  // Un tempo de 120 bpm et 4 temps par mesure : 2 mesures = 4000 ms.
  clock.observe({ source: "httpSync", at: 3500, bpm: 100 });

  time.t = 3000;
  clock.advance();
  assert.equal(clock.getState().source, "tap");
  assert.equal(clock.getState().bpm, 120);

  time.t = 4000;
  clock.advance();
  assert.equal(clock.getState().source, "tap");

  time.t = 4001;
  clock.advance();
  assert.equal(clock.getState().source, "httpSync", "repli sur la source suivante encore vivante");
  assert.equal(clock.getState().bpm, 100);
});

check("(g) repli complet : aucune source vivante, l'horloge continue à son dernier tempo", () => {
  const { clock, time } = makeClock({ initialBpm: 128 });
  clock.observe({ source: "tap", at: 0, bpm: 120, beat: true });
  time.t = 10000;
  clock.advance();
  const state = clock.getState();
  assert.equal(state.source, null);
  assert.equal(state.bpm, 120);
  assert.equal(state.beat, 20);
});

check("(h) confiance : une estimation audio sous le seuil est ignorée", () => {
  const { clock } = makeClock({ initialBpm: 128, minConfidence: 0.5 });
  clock.observe({ source: "audio", at: 0, bpm: 90, confidence: 0.2 });
  assert.equal(clock.getState().source, null);
  assert.equal(clock.getState().bpm, 128);

  clock.observe({ source: "audio", at: 0, bpm: 90, confidence: 0.8 });
  assert.equal(clock.getState().source, "audio");
  assert.equal(clock.getState().bpm, 90);
});

check("(i) verrou manuel : le tempo verrouillé ignore les observations", () => {
  const { clock, time } = makeClock({ initialBpm: 128 });
  clock.lockTempo(140);
  clock.observe({ source: "tap", at: 100, bpm: 100, beat: true });
  let state = clock.getState();
  assert.equal(state.locked, true);
  assert.equal(state.source, "manual");
  assert.equal(state.bpm, 140);

  time.t = 1000;
  clock.advance();
  assert.equal(clock.getState().beat, 2);

  clock.unlockTempo();
  assert.equal(clock.getState().locked, false);
});

check("(j) décalage light_sync_offset_ms : les battements partent offset ms plus tôt", () => {
  const { clock, time } = makeClock({ initialBpm: 120, lightSyncOffsetMs: 50 });
  const beats: BeatEvent[] = [];
  clock.onBeat((event) => beats.push(event));

  time.t = 449;
  clock.advance();
  assert.equal(beats.length, 0, "pas de battement avant 450 ms");
  assert.equal(clock.getState().beat, 0);

  time.t = 450;
  clock.advance();
  assert.equal(beats.length, 1);
  assert.equal(beats[0].beat, 1);
  assert.equal(clock.getState().beat, 1);
});

check("(k) tick : au plus 30 Hz", () => {
  const { clock, time } = makeClock({ initialBpm: 120 });
  let ticks = 0;
  clock.onTick(() => { ticks += 1; });
  for (let t = 0; t <= 1000; t += 1) {
    time.t = t;
    clock.advance();
  }
  assert.ok(ticks >= 29 && ticks <= 31, `attendu entre 29 et 31 ticks sur 1 s, reçu ${ticks}`);
});

check("(l) désabonnement : une fonction retournée par on... arrête les événements", () => {
  const { clock, time } = makeClock({ initialBpm: 120 });
  let beats = 0;
  const off = clock.onBeat(() => { beats += 1; });
  time.t = 600;
  clock.advance();
  assert.equal(beats, 1);
  off();
  time.t = 1200;
  clock.advance();
  assert.equal(beats, 1);
});

console.log(failures === 0 ? "\n✅ musicalClock : tous les checks passent" : `\n❌ musicalClock : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
