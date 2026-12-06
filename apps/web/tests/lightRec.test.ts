// ─────────────────────────────────────────────────────────────────────────
// lightRec.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:lightrec  (depuis apps/web)
// Aucune trame DMX réelle : on teste uniquement la logique pure.
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  assignLightRecLanes,
  channelsForLightRecTarget,
  copyLightRecClip,
  findOverlappingLightRecClips,
  finishLightRecCapture,
  lightRecClipEnvelope,
  nextLightRecName,
  pushLightRecSample,
  sampleLightRecClip,
  sampleLightRecTrack,
  splitLightRecClip,
  startLightRecCapture,
  type LightRecClip,
} from "../src/lib/lightRec";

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

const clip = (over: Partial<LightRecClip> = {}): LightRecClip => ({
  id: "c1",
  trackId: "t1",
  name: "REC 1",
  startMs: 0,
  durationMs: 4000,
  frames: [{ offsetMs: 0, writes: [{ universe: 1, channel: 1, value: 255 }] }],
  intensity: 1,
  color: null,
  fadeInMs: 0,
  fadeOutMs: 0,
  enabled: true,
  ...over,
});

const valueOf = (writes: { universe: number; channel: number; value: number }[], channel: number) =>
  writes.find((w) => w.channel === channel)?.value;

test("numérotation REC n : max + 1, ignore les autres noms", () => {
  assert.equal(nextLightRecName([]), "REC 1");
  assert.equal(nextLightRecName(["REC 1", "REC 2"]), "REC 3");
  assert.equal(nextLightRecName(["Face", "REC 5"]), "REC 6");
  assert.equal(nextLightRecName(["REC 2", "REC 1"]), "REC 3");
});

test("canaux d'un projecteur et d'un groupe (union, sans doublon, hors plage ignorés)", () => {
  const fixtures = [
    { id: 1, universe: 1, startAddress: 1, channelCount: 3 },
    { id: 2, universe: 1, startAddress: 4, channelCount: 3 },
    { id: 3, universe: 1, startAddress: 511, channelCount: 5 },
  ];
  const groups = [{ id: "g1", fixtureIds: [1, 2] }];
  assert.deepEqual(
    channelsForLightRecTarget("fixture", "1", fixtures, groups).map((c) => c.channel),
    [1, 2, 3],
  );
  assert.deepEqual(
    channelsForLightRecTarget("group", "g1", fixtures, groups).map((c) => c.channel),
    [1, 2, 3, 4, 5, 6],
  );
  assert.deepEqual(
    channelsForLightRecTarget("fixture", "3", fixtures, groups).map((c) => c.channel),
    [511, 512],
  );
});

test("capture : ne garde que les changements, clip créé avec la bonne durée", () => {
  const cap = startLightRecCapture("t1", 1000);
  const a = [{ universe: 1, channel: 1, value: 0 }];
  assert.equal(pushLightRecSample(cap, 1000, a), true);
  assert.equal(pushLightRecSample(cap, 1100, a), false);
  assert.equal(pushLightRecSample(cap, 1200, [{ universe: 1, channel: 1, value: 200 }]), true);
  assert.equal(cap.frames.length, 2);
  const made = finishLightRecCapture(cap, 3000, "c9", "REC 1");
  assert.ok(made);
  assert.equal(made.durationMs, 2000);
  assert.equal(made.startMs, 1000);
  assert.equal(made.trackId, "t1");
});

test("capture vide ou de durée nulle : aucun clip", () => {
  assert.equal(finishLightRecCapture(startLightRecCapture("t1", 0), 500, "c", "REC 1"), null);
  const cap = startLightRecCapture("t1", 0);
  pushLightRecSample(cap, 0, [{ universe: 1, channel: 1, value: 5 }]);
  assert.equal(finishLightRecCapture(cap, 0, "c", "REC 1"), null);
});

test("interpolation entre snapshots : 0 -> 255 à mi-chemin vaut 128", () => {
  const c = clip({
    durationMs: 1000,
    frames: [
      { offsetMs: 0, writes: [{ universe: 1, channel: 1, value: 0 }] },
      { offsetMs: 1000, writes: [{ universe: 1, channel: 1, value: 255 }] },
    ],
  });
  assert.equal(valueOf(sampleLightRecClip(c, 500), 1), 128);
  assert.equal(valueOf(sampleLightRecClip(c, 0), 1), 0);
});

test("enveloppe : fondu d'entrée, fondu de sortie, désactivé, hors clip", () => {
  const c = clip({ durationMs: 2000, fadeInMs: 1000, fadeOutMs: 1000 });
  assert.equal(lightRecClipEnvelope(c, 500), 0.5);
  assert.equal(lightRecClipEnvelope(c, 1500), 0.5);
  assert.equal(lightRecClipEnvelope(c, 1000), 1);
  assert.equal(lightRecClipEnvelope(c, -1), 0);
  assert.equal(lightRecClipEnvelope(c, 2000), 0);
  assert.equal(lightRecClipEnvelope({ ...c, enabled: false }, 1000), 0);
});

test("intensité et couleur : la couleur remplace R/G/B, l'intensité multiplie tout", () => {
  const c = clip({
    intensity: 0.5,
    color: "#00ff00",
    frames: [{ offsetMs: 0, writes: [
      { universe: 1, channel: 1, value: 255 },
      { universe: 1, channel: 2, value: 255 },
    ] }],
  });
  const role = (_u: number, ch: number) => (ch === 2 ? "green" as const : null);
  const out = sampleLightRecClip(c, 0, role);
  assert.equal(valueOf(out, 1), 128);
  assert.equal(valueOf(out, 2), 128);
  assert.equal(valueOf(sampleLightRecClip(c, 0), 2), 128);
});

test("clip désactivé ou hors plage : aucune écriture", () => {
  assert.deepEqual(sampleLightRecClip(clip({ enabled: false }), 100), []);
  assert.deepEqual(sampleLightRecClip(clip(), 5000), []);
  assert.deepEqual(sampleLightRecClip(clip({ startMs: 1000 }), 500), []);
});

test("fondu entre deux clips d'une même piste (crossfade)", () => {
  const a = clip({ id: "a", startMs: 0, durationMs: 4000 });
  const b = clip({
    id: "b",
    startMs: 2000,
    durationMs: 4000,
    fadeInMs: 2000,
    frames: [{ offsetMs: 0, writes: [{ universe: 1, channel: 1, value: 0 }] }],
  });
  // À 3000 ms : b est à mi-fondu (0.5). Valeur attendue : 255 * 0.5 + 0 * 0.5 = 128.
  assert.equal(valueOf(sampleLightRecTrack([a, b], "t1", 3000), 1), 128);
  // À 2000 ms : b démarre à 0 : seul a compte.
  assert.equal(valueOf(sampleLightRecTrack([a, b], "t1", 2000), 1), 255);
});

test("fondu de sortie sans successeur : tend vers le noir", () => {
  const a = clip({ durationMs: 1000, fadeOutMs: 1000 });
  // À 500 ms : enveloppe 0.5 -> 255 * 0.5 = 128 (base noire).
  assert.equal(valueOf(sampleLightRecTrack([a], "t1", 500), 1), 128);
  // Après la fin : plus aucune écriture (la couche appelante relâche les canaux).
  assert.deepEqual(sampleLightRecTrack([a], "t1", 1500), []);
});

test("sampleLightRecTrack ignore les clips des autres pistes", () => {
  const other = clip({ id: "x", trackId: "t2" });
  assert.deepEqual(sampleLightRecTrack([other], "t1", 100), []);
});

test("chevauchement : détection et voies d'affichage", () => {
  const a = clip({ id: "a", startMs: 0, durationMs: 1000 });
  const b = clip({ id: "b", startMs: 500, durationMs: 1000 });
  const c = clip({ id: "c", startMs: 2000, durationMs: 500 });
  const d = clip({ id: "d", trackId: "t2", startMs: 0, durationMs: 1000 });
  assert.deepEqual(findOverlappingLightRecClips([a, b, c, d], a).map((x) => x.id), ["b"]);
  assert.deepEqual(findOverlappingLightRecClips([a, b, c, d], c), []);
  const lanes = assignLightRecLanes([a, b, c, d]);
  assert.equal(lanes.get("a"), 0);
  assert.equal(lanes.get("b"), 1);
  assert.equal(lanes.get("c"), 0);
  assert.equal(lanes.get("d"), 0);
});

test("Couper au curseur : deux morceaux qui couvrent exactement le clip", () => {
  const c = clip({
    durationMs: 2000,
    frames: [
      { offsetMs: 0, writes: [{ universe: 1, channel: 1, value: 0 }] },
      { offsetMs: 1000, writes: [{ universe: 1, channel: 1, value: 200 }] },
    ],
  });
  assert.equal(splitLightRecClip(c, 0, "REC 1", "REC 2", "c2"), null);
  assert.equal(splitLightRecClip(c, 2000, "REC 1", "REC 2", "c2"), null);
  const parts = splitLightRecClip(c, 1500, "REC 1", "REC 2", "c2");
  assert.ok(parts);
  const [left, right] = parts;
  assert.equal(left.id, "c1");
  assert.equal(left.durationMs, 1500);
  assert.equal(right.id, "c2");
  assert.equal(right.startMs, 1500);
  assert.equal(right.durationMs, 500);
  assert.equal(right.name, "REC 2");
  // Continuité : le morceau droit commence à la valeur qu'avait le clip à la coupe.
  assert.equal(valueOf(sampleLightRecClip(right, 1500), 1), valueOf(sampleLightRecClip(c, 1500), 1));
});

test("Copier vers une autre piste : même début, nouvelle piste", () => {
  const c = clip({ startMs: 700 });
  const copy = copyLightRecClip(c, "t2", "c3");
  assert.equal(copy.trackId, "t2");
  assert.equal(copy.startMs, 700);
  assert.equal(copy.id, "c3");
  assert.notEqual(copy.frames, c.frames);
});
test("Fondu d'entrée/sortie et intensité : bornes sûres", () => {
  const c = clip({ intensity: 3 });
  assert.equal(valueOf(sampleLightRecClip(c, 10), 1), 255);
});

if (failures > 0) {
  console.error(`\n${failures} test(s) en échec.`);
  process.exit(1);
}
console.log("\nTous les tests lightRec passent.");
