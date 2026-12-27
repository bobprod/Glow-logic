// Lancer : npm run test:unit (tests/run-all.ts)
import assert from "node:assert/strict";
import { LevelOutput } from "../src/lib/levelOutput";

const face = (value: number) => ({ key: "face", zone: "Face", value });
const fond = (key: string, value: number) => ({ key, zone: "Fond", value });

const sortie = new LevelOutput();
assert.deepEqual(sortie.changed([face(204), fond("lateral", 204), fond("contre", 100)]), [], "ouvrir l'écran n'envoie rien");
assert.deepEqual(sortie.sent(), [], "et il n'y a rien à renvoyer");
assert.deepEqual(sortie.changed([face(204), fond("lateral", 204), fond("contre", 100)]), [], "réafficher non plus, même à deux groupes sur une zone");
assert.deepEqual(sortie.changed([face(120), fond("lateral", 204), fond("contre", 100)]), [face(120)], "seul le groupe réglé part");
assert.deepEqual(sortie.changed([face(120), { key: "nouveau", zone: "Bar", value: 204 }]), [], "un groupe découvert ensuite n'allume rien");
assert.deepEqual(sortie.sent(), [face(120)], "serveur redémarré : on renvoie ce qui a été réglé");
console.log("levelOutput.test.ts OK");
