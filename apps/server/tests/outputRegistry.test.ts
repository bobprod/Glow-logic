import assert from "node:assert/strict";

// ============================================================
// outputRegistry — smoke test du registre de sorties (PHASE 1)
// ------------------------------------------------------------
// - écritures routées par univers (un adaptateur ne reçoit que ses univers) ;
// - un adaptateur mémoire capture les trames (copie, pas de référence) ;
// - une sortie en erreur n'empêche pas les autres ;
// - les sorties désactivées ne reçoivent rien.
// Exécution : `npm run test:outputs` (base temporaire via test-env).
// ============================================================

process.env.NODE_ENV = process.env.NODE_ENV || "test";

import { OutputRegistry, outputRegistry, type OutputAdapter } from "../core/outputs/registry";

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

interface Frame { universe: number; values: number[]; changed: number[] | undefined }

function memoryAdapter(id: OutputAdapter["id"], universes: number[] | "all", frames: Frame[]): OutputAdapter {
  return {
    id,
    universes: () => universes,
    write(universe, buffer, changed) {
      frames.push({ universe, values: Array.from(buffer), changed: changed ? [...changed] : undefined });
    },
    health: () => ({ ready: true }),
  };
}

console.log("outputRegistry — smoke test\n");

check("(a) enregistrement : un identifiant ne peut pas être enregistré deux fois", () => {
  const registry = new OutputRegistry();
  registry.register(memoryAdapter("artNet", "all", []));
  assert.throws(() => registry.register(memoryAdapter("artNet", "all", [])), /déjà enregistrée/);
});

check("(b) écritures par univers : seul l'adaptateur déclaré reçoit la trame", () => {
  const registry = new OutputRegistry();
  const framesA: Frame[] = [];
  const framesB: Frame[] = [];
  registry.register(memoryAdapter("usbDmx", [1], framesA));
  registry.register(memoryAdapter("sacn", "all", framesB));

  const buffer = new Uint8Array(512);
  buffer[9] = 200;
  registry.writeUniverse(1, buffer, { changed: [9] });
  registry.writeUniverse(3, buffer, { changed: [9] });

  assert.equal(framesA.length, 1, "usbDmx ne doit recevoir que l'univers 1");
  assert.equal(framesA[0].universe, 1);
  assert.equal(framesA[0].values[9], 200);
  assert.deepEqual(framesA[0].changed, [9]);
  assert.equal(framesB.length, 2, "sacn reçoit tous les univers");
  assert.deepEqual(framesB.map((f) => f.universe), [1, 3]);
});

check("(c) adaptateur mémoire : la trame capturée est une copie", () => {
  const registry = new OutputRegistry();
  const frames: Frame[] = [];
  registry.register(memoryAdapter("artNet", "all", frames));
  const buffer = new Uint8Array(512);
  buffer[0] = 10;
  registry.writeUniverse(2, buffer);
  buffer[0] = 99; // mutation après écriture : la trame capturée ne doit pas changer
  assert.equal(frames[0].values[0], 10);
});

check("(d) erreur d'une sortie : isolée, les autres écrivent quand même", () => {
  const registry = new OutputRegistry();
  const frames: Frame[] = [];
  registry.register({
    id: "python",
    universes: () => [1],
    write() { throw new Error("bridge KO"); },
    health: () => ({ ready: false, message: "Bridge Python non pret" }),
  });
  registry.register(memoryAdapter("artNet", "all", frames));

  const results = registry.writeUniverse(1, new Uint8Array(512));
  const python = results.find((r) => r.id === "python");
  const artNet = results.find((r) => r.id === "artNet");
  assert.equal(python?.ok, false);
  assert.equal((python?.error as Error).message, "bridge KO");
  assert.equal(artNet?.ok, true);
  assert.equal(frames.length, 1);
});

check("(e) sorties désactivées : aucune écriture", () => {
  const registry = new OutputRegistry();
  const frames: Frame[] = [];
  registry.register(memoryAdapter("sacn", "all", frames));
  const results = registry.writeUniverse(1, new Uint8Array(512), { enabled: () => false });
  assert.equal(results.length, 0);
  assert.equal(frames.length, 0);
});

check("(f) registre par défaut : quatre sorties dans l'ordre historique", () => {
  assert.deepEqual(outputRegistry.ids(), ["python", "artNet", "usbDmx", "sacn"]);
});

console.log(failures === 0 ? "\n✅ outputRegistry : tous les checks passent" : `\n❌ outputRegistry : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
