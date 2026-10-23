// ─────────────────────────────────────────────────────────────────────────
// fixtureState.test.ts — test node SANS dépendance (node:assert/strict).
//   Exécution :  npm run test:fixturestate  (depuis apps/web)
// ─────────────────────────────────────────────────────────────────────────

import assert from "node:assert/strict";
import {
  mixLayers,
  nearestWheelSlot,
  rawToFixtureStates,
  renderFixture,
  type ChannelWrite,
  type FixtureState,
  type KeyedFixture,
  type MixLayer,
  type RawWrite,
  type RenderFixture,
} from "../src/lib/fixtureState";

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

// Valeur écrite sur l'adresse absolue d'un canal.
const at = (writes: ChannelWrite[], channel: number) => writes.find((w) => w.channel === channel)?.value;

// PAR RGB simple à l'adresse 10 : R=10, V=11, B=12
const par: RenderFixture = {
  universe: 1, startAddress: 10,
  channels: [
    { channel: 1, type: "red" }, { channel: 2, type: "green" }, { channel: 3, type: "blue" },
  ],
};
// PAR avec dimmer + RVB + blanc à l'adresse 20
const parDimW: RenderFixture = {
  universe: 1, startAddress: 20,
  channels: [
    { channel: 1, type: "dimmer" }, { channel: 2, type: "red" }, { channel: 3, type: "green" },
    { channel: 4, type: "blue" }, { channel: 5, type: "white" }, { channel: 6, type: "strobe", defaultVal: 0 },
  ],
};
// Lyre 16 bits + roue + dimmer + gobo à l'adresse 100
const wheelSlots = [
  { name: "Rouge", color: "#ff0000", dmx: 10 },
  { name: "Vert", color: "#00ff00", dmx: 20 },
  { name: "Bleu", color: "#0000ff", dmx: 30 },
  { name: "Blanc", color: "#ffffff", dmx: 0 },
];
const head: RenderFixture = {
  universe: 2, startAddress: 100,
  channels: [
    { channel: 1, type: "pan" }, { channel: 2, type: "pan_fine" },
    { channel: 3, type: "tilt" }, { channel: 4, type: "tilt_fine" },
    { channel: 5, type: "color_wheel" }, { channel: 6, type: "gobo", defaultVal: 7 },
    { channel: 7, type: "dimmer" },
  ],
  calibration: { colorWheel: wheelSlots },
};

// ─── Rendu : dimmer / couleur ────────────────────────────────────────────
test("RVB sans dimmer : le niveau multiplie la couleur", () => {
  const w = renderFixture(par, { level: 50, color: { r: 255, g: 100, b: 0 } });
  assert.equal(at(w, 10), 128);
  assert.equal(at(w, 11), 50);
  assert.equal(at(w, 12), 0);
});

test("Adresses absolues = adresse de départ + canal − 1, univers conservé", () => {
  const w = renderFixture(head, { pan: 0 });
  assert.deepEqual(w.map((x) => x.channel), [100, 101, 102, 103, 104, 105, 106]);
  assert.ok(w.every((x) => x.universe === 2));
});

test("Avec dimmer : le niveau va sur le dimmer, la couleur reste pleine", () => {
  const w = renderFixture(parDimW, { level: 50, color: { r: 255, g: 0, b: 0 } });
  assert.equal(at(w, 20), 128); // dimmer
  assert.equal(at(w, 21), 255); // rouge non atténué
});

test("Extraction du blanc : la part commune RVB passe sur le canal blanc", () => {
  const w = renderFixture(parDimW, { level: 100, color: { r: 255, g: 200, b: 100 } });
  assert.equal(at(w, 24), 100); // blanc = min(r,g,b)
  assert.equal(at(w, 21), 155); // 255 − 100
  assert.equal(at(w, 22), 100); // 200 − 100
  assert.equal(at(w, 23), 0);   // 100 − 100
});

test("Un niveau seul n'allume pas le RVB en blanc", () => {
  const rgbOnly = renderFixture(par, { level: 100 });
  assert.equal(at(rgbOnly, 10), 0);
  assert.equal(at(rgbOnly, 11), 0);
  const withDimmer = renderFixture(parDimW, { level: 100 });
  assert.equal(at(withDimmer, 20), 255); // seul le dimmer bouge
  assert.equal(at(withDimmer, 21), 0);
});

test("Canal non mentionné : valeur par défaut du profil", () => {
  const w = renderFixture(head, { level: 100 });
  assert.equal(at(w, 105), 7); // gobo, defaultVal 7
});

test("État vide : tout aux défauts, rien d'imposé", () => {
  const w = renderFixture(parDimW, {});
  assert.ok(w.every((x) => x.value === 0));
});

// ─── Rendu : pan / tilt ──────────────────────────────────────────────────
test("Pan/tilt 16 bits : octets grossier et fin", () => {
  const w = renderFixture(head, { pan: 0x1234, tilt: 0xabcd });
  assert.equal(at(w, 100), 0x12);
  assert.equal(at(w, 101), 0x34);
  assert.equal(at(w, 102), 0xab);
  assert.equal(at(w, 103), 0xcd);
});

test("Inversion et limites de pan", () => {
  const cal = { ...head, calibration: { panInvert: true, panMin: 10000, panMax: 60000 } };
  const inv = renderFixture(cal, { pan: 0 });          // inversé = 65535, borné à 60000
  assert.equal((at(inv, 100)! << 8) | at(inv, 101)!, 60000);
  const lo = renderFixture(cal, { pan: 65535 });        // inversé = 0, borné à 10000
  assert.equal((at(lo, 100)! << 8) | at(lo, 101)!, 10000);
});

test("Échange pan/tilt", () => {
  const swapped = { ...head, calibration: { panTiltSwap: true } };
  const w = renderFixture(swapped, { pan: 0x1100, tilt: 0x2200 });
  assert.equal(at(w, 100), 0x22); // le pan reçoit le tilt demandé
  assert.equal(at(w, 102), 0x11);
});

test("Sans canaux fins : 8 bits grossiers seulement", () => {
  const coarse: RenderFixture = { startAddress: 1, channels: [{ channel: 1, type: "pan" }] };
  assert.equal(at(renderFixture(coarse, { pan: 0x8000 }), 1), 0x80);
});

// ─── Rendu : roue, paramètres, raw ───────────────────────────────────────
test("Roue : slot de teinte la plus proche", () => {
  assert.equal(at(renderFixture(head, { color: { r: 255, g: 30, b: 0 } }), 104), 10);   // rouge
  assert.equal(at(renderFixture(head, { color: { r: 10, g: 250, b: 40 } }), 104), 20);  // vert
  assert.equal(at(renderFixture(head, { color: { r: 20, g: 20, b: 250 } }), 104), 30);  // bleu
});

test("Roue : blanc → slot blanc, noir → la roue ne bouge pas", () => {
  assert.equal(nearestWheelSlot(wheelSlots, { r: 250, g: 250, b: 250 })?.name, "Blanc");
  assert.equal(nearestWheelSlot(wheelSlots, { r: 0, g: 0, b: 0 }), null);
  assert.equal(nearestWheelSlot(undefined, { r: 255, g: 0, b: 0 }), null);
  const w = renderFixture(head, { color: { r: 0, g: 0, b: 0 } });
  assert.equal(at(w, 104), 0); // défaut, pas de saut de roue
});

test("Paramètre explicite : prioritaire sur la roue dérivée", () => {
  const w = renderFixture(head, { color: { r: 255, g: 0, b: 0 }, params: { color_wheel: 99, gobo: 42 } });
  assert.equal(at(w, 104), 99);
  assert.equal(at(w, 105), 42);
});

test("raw : priorité maximale, ignoré hors du profil", () => {
  const w = renderFixture(parDimW, { level: 100, color: { r: 255, g: 0, b: 0 }, raw: { 1: 33, 6: 200, 99: 5 } });
  assert.equal(at(w, 20), 33);   // écrase le dimmer dérivé
  assert.equal(at(w, 25), 200);  // strobe
  assert.equal(w.length, 6);     // le canal 99 n'a rien créé
});

test("Valeurs toujours bornées à 0–255 entiers", () => {
  const w = renderFixture(par, { level: 500, color: { r: 900, g: -50, b: NaN } });
  for (const x of w) assert.ok(Number.isInteger(x.value) && x.value >= 0 && x.value <= 255);
});

// ─── Mélange de looks ────────────────────────────────────────────────────
const layer = (id: string, weight: number, launchedAt: number, states: Record<string, FixtureState>): MixLayer =>
  ({ id, weight, launchedAt, states });

test("Rouge + bleu = rose à pleine intensité", () => {
  const mixed = mixLayers([
    layer("a", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("b", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
  ]).f;
  assert.deepEqual(mixed.color, { r: 255, g: 0, b: 255 });
  assert.equal(mixed.level, 100);
});

test("Un look à 50 % : couleur normalisée, intensité 50", () => {
  const mixed = mixLayers([layer("a", 0.5, 1, { f: { color: { r: 255, g: 0, b: 0 } } })]).f;
  assert.deepEqual(mixed.color, { r: 255, g: 0, b: 0 });
  assert.equal(mixed.level, 50);
});

test("Fader du look × niveau de la fixture", () => {
  const mixed = mixLayers([layer("a", 0.5, 1, { f: { level: 50, color: { r: 0, g: 255, b: 0 } } })]).f;
  assert.equal(mixed.level, 25);
});

test("Look à poids 0 ou fixture absente : ne contribue pas", () => {
  const mixed = mixLayers([
    layer("off", 0, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("on", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } }, g: { color: { r: 1, g: 2, b: 3 } } }),
  ]);
  assert.deepEqual(mixed.f.color, { r: 0, g: 0, b: 255 });
  assert.ok(mixed.g);
});

test("Pan/tilt/params : le dernier lancé gagne, champ par champ", () => {
  const mixed = mixLayers([
    layer("recent", 1, 5, { f: { pan: 40000, params: { gobo: 9 } } }),
    layer("old", 1, 1, { f: { pan: 1000, tilt: 2000, params: { gobo: 3, zoom: 50 } } }),
  ]).f;
  assert.equal(mixed.pan, 40000);          // le plus récent
  assert.equal(mixed.tilt, 2000);          // seul l'ancien le définit : conservé
  assert.deepEqual(mixed.params, { gobo: 9, zoom: 50 });
});

test("Roue : la couleur du look dominant sert de référence", () => {
  const mixed = mixLayers([
    layer("weak", 0.2, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
    layer("strong", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
  ]).f;
  assert.deepEqual(mixed.wheelColor, { r: 255, g: 0, b: 0 });
  // Rendu de bout en bout : la lyre prend la roue ROUGE, pas un mauve de mélange
  assert.equal(at(renderFixture(head, mixed), 104), 10);
});

test("Mélange → rendu : rouge + bleu sur un PAR = R et B pleins", () => {
  const mixed = mixLayers([
    layer("a", 1, 1, { f: { color: { r: 255, g: 0, b: 0 } } }),
    layer("b", 1, 2, { f: { color: { r: 0, g: 0, b: 255 } } }),
  ]).f;
  const w = renderFixture(par, mixed);
  assert.deepEqual([at(w, 10), at(w, 11), at(w, 12)], [255, 0, 255]);
});

test("Mélange : un look sans couleur (niveau seul) n'est pas perdu quand un autre apporte une couleur", () => {
  const mixed = mixLayers([
    layer("niveau", 1, 1, { f: { level: 80 } }),
    layer("couleur", 1, 2, { f: { color: { r: 255, g: 0, b: 0 }, level: 30 } }),
  ]).f;
  assert.deepEqual(mixed.color, { r: 255, g: 0, b: 0 });
  assert.equal(mixed.level, 80); // le plus haut des deux
});

test("Mélange : niveau seul sans aucune couleur reste inchangé", () => {
  const mixed = mixLayers([layer("a", 1, 1, { f: { level: 40 } }), layer("b", 1, 2, { f: { level: 70 } })]).f;
  assert.equal(mixed.level, 70);
  assert.equal(mixed.color, undefined);
});

test("Aucun look actif : rien", () => {
  assert.deepEqual(mixLayers([]), {});
});

// ─── Rendu : touchedOnly ─────────────────────────────────────────────────
test("touchedOnly : seuls les canaux décrits par l'état sont renvoyés", () => {
  const w = renderFixture(head, { pan: 0x1234 }, { touchedOnly: true });
  assert.deepEqual(w.map((x) => x.channel).sort((a, b) => a - b), [100, 101]); // pan + pan_fine, ni gobo ni dimmer
  assert.deepEqual(renderFixture(head, {}, { touchedOnly: true }), []);
});

test("touchedOnly : un défaut de profil n'est pas écrit, un raw l'est", () => {
  const w = renderFixture(head, { raw: { 6: 9 } }, { touchedOnly: true });
  assert.deepEqual(w, [{ universe: 2, channel: 105, value: 9 }]);
});

// ─── Conversion scène brute → états ──────────────────────────────────────
const keyed = (key: string, f: RenderFixture): KeyedFixture => ({ ...f, key });
const parK = keyed("par", par);              // u1, 10..12  RVB
const dimWK = keyed("dimw", parDimW);        // u1, 20..25  dimmer RVB blanc strobe
const headK = keyed("head", head);           // u2, 100..106
const w1 = (universe: number, channel: number, value: number): RawWrite => ({ universe, channel, value });

// Rend toutes les fixtures converties et renvoie "univers:canal" → valeur.
function roundTrip(writes: RawWrite[], fixtures: KeyedFixture[]) {
  const { states, unmapped } = rawToFixtureStates(writes, fixtures);
  const out = new Map<string, number>();
  for (const f of fixtures) {
    const st = states[f.key];
    if (!st) continue;
    for (const x of renderFixture(f, st, { touchedOnly: true })) out.set(`${x.universe}:${x.channel}`, x.value);
  }
  return { states, unmapped, out };
}

// Vérifie la garantie : mêmes valeurs sur les canaux cités, et AUCUN canal en plus.
function assertFidelity(writes: RawWrite[], fixtures: KeyedFixture[]) {
  const { out, unmapped } = roundTrip(writes, fixtures);
  const unmappedKeys = new Set(unmapped.map((u) => `${u.universe}:${u.channel}`));
  const expected = new Map<string, number>();
  for (const x of writes) if (!unmappedKeys.has(`${x.universe}:${x.channel}`)) expected.set(`${x.universe}:${x.channel}`, x.value);
  for (const [key, value] of expected) assert.equal(out.get(key), value, `canal ${key} : attendu ${value}, obtenu ${out.get(key)}`);
  for (const key of out.keys()) assert.ok(expected.has(key), `canal ${key} écrit alors que la scène ne le cite pas`);
}

test("Conversion : RVB complet sur un PAR sans dimmer → couleur sémantique", () => {
  const { states } = rawToFixtureStates([w1(1, 10, 255), w1(1, 11, 80), w1(1, 12, 0)], [parK]);
  assert.deepEqual(states.par.color, { r: 255, g: 80, b: 0 });
  assert.equal(states.par.raw, undefined);
  assertFidelity([w1(1, 10, 255), w1(1, 11, 80), w1(1, 12, 0)], [parK]);
});

test("Conversion : dimmer + RVB + blanc complets → niveau, couleur, blanc explicite", () => {
  const writes = [w1(1, 20, 127), w1(1, 21, 200), w1(1, 22, 100), w1(1, 23, 50), w1(1, 24, 33)];
  const { states } = rawToFixtureStates(writes, [dimWK]);
  assert.ok(Math.abs(states.dimw.level! - (127 / 255) * 100) < 1e-9);
  assert.deepEqual(states.dimw.color, { r: 200, g: 100, b: 50 });
  assert.equal(states.dimw.params?.white, 33);
  assertFidelity(writes, [dimWK]);
});

test("Conversion : RVB sans dimmer cité sur une fixture à dimmer → raw (le dimmer n'est pas forcé)", () => {
  const writes = [w1(1, 21, 255), w1(1, 22, 0), w1(1, 23, 0), w1(1, 24, 0)];
  const { states, out } = roundTrip(writes, [dimWK]);
  assert.equal(states.dimw.color, undefined);
  assert.equal(out.has("1:20"), false); // le dimmer n'est PAS touché
  assertFidelity(writes, [dimWK]);
});

test("Conversion : dimmer seul → niveau seul", () => {
  const writes = [w1(1, 20, 255)];
  const { states } = rawToFixtureStates(writes, [dimWK]);
  assert.equal(states.dimw.level, 100);
  assert.equal(states.dimw.color, undefined);
  assertFidelity(writes, [dimWK]);
});

test("Conversion : blanc non cité sur fixture RVBW → raw (pas d'extraction du blanc)", () => {
  const writes = [w1(1, 20, 255), w1(1, 21, 200), w1(1, 22, 100), w1(1, 23, 50)];
  const { states } = rawToFixtureStates(writes, [dimWK]);
  assert.equal(states.dimw.color, undefined);
  assertFidelity(writes, [dimWK]);
});

test("Conversion : pan/tilt 16 bits complets → positions sémantiques", () => {
  const writes = [w1(2, 100, 0x12), w1(2, 101, 0x34), w1(2, 102, 0xab), w1(2, 103, 0xcd)];
  const { states } = rawToFixtureStates(writes, [headK]);
  assert.equal(states.head.pan, 0x1234);
  assert.equal(states.head.tilt, 0xabcd);
  assertFidelity(writes, [headK]);
});

test("Conversion : pan grossier seul alors que le fin existe → raw (le fin n'est pas mis à 0)", () => {
  const writes = [w1(2, 100, 0x40)];
  const { states, out } = roundTrip(writes, [headK]);
  assert.equal(states.head.pan, undefined);
  assert.equal(out.has("2:101"), false);
  assertFidelity(writes, [headK]);
});

test("Conversion : roue, gobo, dimmer d'une lyre → paramètres explicites", () => {
  const writes = [w1(2, 104, 30), w1(2, 105, 42), w1(2, 106, 200)];
  const { states } = rawToFixtureStates(writes, [headK]);
  assert.equal(states.head.params?.color_wheel, 30);
  assert.equal(states.head.params?.gobo, 42);
  assert.ok(states.head.level! > 78 && states.head.level! < 79);
  assertFidelity(writes, [headK]);
});

test("Conversion : second canal d'un même type → raw ; type libre (custom) → paramètre", () => {
  const twin: KeyedFixture = {
    key: "twin", universe: 1, startAddress: 50,
    channels: [{ channel: 1, type: "gobo" }, { channel: 2, type: "gobo" }, { channel: 3, type: "custom" }],
  };
  const writes = [w1(1, 50, 10), w1(1, 51, 20), w1(1, 52, 30)];
  const { states } = rawToFixtureStates(writes, [twin]);
  assert.equal(states.twin.params?.gobo, 10);
  assert.equal(states.twin.params?.custom, 30);   // premier (et seul) canal de ce type
  assert.deepEqual(states.twin.raw, { 2: 20 });    // le second gobo ne peut pas être adressé par type
  assertFidelity(writes, [twin]);
});

test("Conversion : écritures hors de toute fixture → unmapped, intactes", () => {
  const { states, unmapped } = rawToFixtureStates([w1(1, 400, 77), w1(3, 10, 5), w1(1, 10, 255)], [parK]);
  assert.deepEqual(unmapped, [w1(1, 400, 77), w1(3, 10, 5)]);
  assert.deepEqual(Object.keys(states), ["par"]);
});

test("Conversion : deux fixtures sur la même adresse reçoivent chacune la valeur", () => {
  const a = keyed("a", { universe: 1, startAddress: 1, channels: [{ channel: 1, type: "dimmer" }] });
  const b = keyed("b", { universe: 1, startAddress: 1, channels: [{ channel: 1, type: "strobe" }] });
  const { states } = rawToFixtureStates([w1(1, 1, 200)], [a, b]);
  assert.ok(states.a.level! > 78);
  assert.equal(states.b.params?.strobe, 200);
});

test("Conversion : scène vide → rien", () => {
  assert.deepEqual(rawToFixtureStates([], [parK]), { states: {}, unmapped: [] });
});

// Générateur déterministe pour le test aléatoire.
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("Fidélité aléatoire : 600 fixtures/scènes générées, valeurs identiques et aucun canal en plus", () => {
  const TYPES = ["dimmer", "intensity", "red", "green", "blue", "white", "amber", "uv", "pan", "pan_fine",
    "tilt", "tilt_fine", "strobe", "shutter", "zoom", "gobo", "prism", "color_wheel", "focus", "speed", "macro", "custom"];
  const rand = rng(1234);
  for (let i = 0; i < 600; i++) {
    const fixtures: KeyedFixture[] = [];
    const count = 1 + Math.floor(rand() * 3);
    for (let n = 0; n < count; n++) {
      const size = 1 + Math.floor(rand() * 12);
      fixtures.push({
        key: `f${n}`, universe: 1 + Math.floor(rand() * 2), startAddress: 1 + Math.floor(rand() * 40),
        channels: Array.from({ length: size }, (_, c) => ({ channel: c + 1, type: TYPES[Math.floor(rand() * TYPES.length)] })),
      });
    }
    const writes: RawWrite[] = [];
    for (const f of fixtures) {
      for (const ch of f.channels) {
        if (rand() < 0.6) writes.push(w1(f.universe ?? 1, (f.startAddress ?? 1) + ch.channel - 1, Math.floor(rand() * 256)));
      }
    }
    if (rand() < 0.3) writes.push(w1(1, 500 + Math.floor(rand() * 10), Math.floor(rand() * 256))); // hors fixture
    // Deux fixtures qui se chevauchent peuvent citer la même adresse avec deux valeurs : la dernière gagne côté scène
    const last = new Map<string, RawWrite>();
    for (const x of writes) last.set(`${x.universe}:${x.channel}`, x);
    try {
      assertFidelity([...last.values()], fixtures);
    } catch (err) {
      throw new Error(`itération ${i} : ${(err as Error).message}`);
    }
  }
});

if (failures > 0) {
  console.log(`\n${failures} test(s) en échec.`);
} else {
  console.log("\nTous les tests passent.");
}
process.exit(failures ? 1 : 0);
