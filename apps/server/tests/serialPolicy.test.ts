import assert from "node:assert/strict";

// ============================================================
// serialPolicy — règles sans matériel (PHASE 1, S1 et S8)
// - S1 : un seul émetteur série (bridge Python ou USB direct), le plus récent gagne ;
// - S8 : erreurs de port traduites en action, texte d'origine sinon.
// Exécution : `npm run test:serial`.
// ============================================================

process.env.NODE_ENV = process.env.NODE_ENV || "test";

import { resolveSerialExclusion, describeSerialError } from "../core/outputs/serialPolicy";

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

console.log("serialPolicy\n");

const OFF = { python: false, usbDmx: false };
const PY = { python: true, usbDmx: false };
const USB = { python: false, usbDmx: true };

check("S1 : une seule sortie active, rien n'est coupé", () => {
  const r = resolveSerialExclusion(OFF, { usbDmx: true });
  assert.deepEqual({ python: r.python, usbDmx: r.usbDmx, disabled: r.disabled }, { python: false, usbDmx: true, disabled: null });
});

check("S1 : activer l'USB direct pendant que le Python tourne coupe le Python", () => {
  const r = resolveSerialExclusion(PY, { usbDmx: true });
  assert.deepEqual({ python: r.python, usbDmx: r.usbDmx, disabled: r.disabled }, { python: false, usbDmx: true, disabled: "python" });
});

check("S1 : activer le Python pendant que l'USB direct tourne coupe l'USB", () => {
  const r = resolveSerialExclusion(USB, { python: true });
  assert.deepEqual({ python: r.python, usbDmx: r.usbDmx, disabled: r.disabled }, { python: true, usbDmx: false, disabled: "usbDmx" });
});

check("S1 : au démarrage avec les deux prêts, le bridge Python gagne", () => {
  const r = resolveSerialExclusion(OFF, { python: true, usbDmx: true });
  assert.deepEqual({ python: r.python, usbDmx: r.usbDmx, disabled: r.disabled }, { python: true, usbDmx: false, disabled: "usbDmx" });
});

check("S1 : désactiver une sortie ne coupe rien d'autre", () => {
  const r = resolveSerialExclusion({ python: true, usbDmx: false }, { python: false });
  assert.deepEqual({ python: r.python, usbDmx: r.usbDmx, disabled: r.disabled }, { python: false, usbDmx: false, disabled: null });
});

check("S1 : jamais deux émetteurs actifs après une demande, quelle qu'elle soit", () => {
  const states = [OFF, PY, USB, { python: true, usbDmx: true }];
  const requests = [{}, { python: true }, { python: false }, { usbDmx: true }, { usbDmx: false }, { python: true, usbDmx: true }, { python: false, usbDmx: false }];
  for (const current of states) {
    for (const requested of requests) {
      const r = resolveSerialExclusion(current, requested);
      assert.ok(!(r.python && r.usbDmx), `deux émetteurs pour ${JSON.stringify(current)} + ${JSON.stringify(requested)}`);
    }
  }
});

check("S8 : accès refusé / occupé → message d'action avec le port", () => {
  const msg = describeSerialError("PermissionError: [Errno 13] Access is denied", "COM5");
  assert.ok(msg && msg.includes("COM5") && msg.includes("occupé"), String(msg));
});

check("S8 : port introuvable → message de câble et de numéro COM", () => {
  const msg = describeSerialError("FileNotFoundError: could not find COM7", "COM7");
  assert.ok(msg && msg.includes("introuvable"), String(msg));
});

check("S8 : erreur inconnue → null (le texte d'origine est gardé)", () => {
  assert.equal(describeSerialError("valeur inattendue dans le paquet", "COM5"), null);
  assert.equal(describeSerialError("", "COM5"), null);
});

console.log(failures === 0 ? "\n✅ serialPolicy : tous les checks passent" : `\n❌ serialPolicy : ${failures} échec(s)`);
process.exit(failures === 0 ? 0 : 1);
