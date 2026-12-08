import "./test-env";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import Database from "better-sqlite3";
import {
  saveFixtureGroup,
  getFixtureGroups,
  getFixtureGroupById,
  deleteFixtureGroup,
  runFixtureGroupMigrations,
  getDatabasePath,
  FixtureGroupLimitError,
  InvalidFixtureIdsError,
} from "../services/database";
import { createDataRouter } from "../routes/data";

// ============================================================
// Groupes de projecteurs (phase 1 serveur)
// ------------------------------------------------------------
// - exclusivite : un projecteur appartient a un seul groupe ;
// - migration des doublons (le groupe le plus recent garde le projecteur) ;
// - lettres A-H, erreur 409 au 9e groupe ;
// - rejet 400 des identifiants invalides (jamais de suppression silencieuse) ;
// - la base utilisee est la base temporaire, jamais apps/glow_logic.db.
// Execution : `npm run test:groups` (base temporaire via test-env).
// ============================================================

let failures = 0;
async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`  ❌ ${name}\n     ${(err as Error).message}`);
  }
}

const dbFile = getDatabasePath();
const realDbFile = path.resolve(__dirname, "../../glow_logic.db");

function rawDb(): Database.Database {
  const c = new Database(dbFile);
  c.pragma("busy_timeout = 5000");
  return c;
}

function resetGroups() {
  const c = rawDb();
  c.prepare("DELETE FROM fixture_groups").run();
  c.close();
}

function groupByName(name: string) {
  const group = getFixtureGroups().find((g) => g.name === name);
  assert.ok(group, `groupe "${name}" introuvable`);
  return group;
}

console.log("fixtureGroups — tests\n");

async function main() {
  await check("(a) base de test : jamais apps/glow_logic.db", () => {
    assert.notEqual(path.resolve(dbFile).toLowerCase(), realDbFile.toLowerCase());
    assert.ok(
      path.resolve(dbFile).toLowerCase().startsWith(path.resolve(os.tmpdir()).toLowerCase()),
      `base hors dossier temporaire : ${dbFile}`,
    );
  });

  await check("(b) exclusivite : un projecteur ajoute a G2 disparait de G1", () => {
    resetGroups();
    const g1 = saveFixtureGroup("G1", [1, 2, 3]);
    saveFixtureGroup("G2", [3, 4]);
    assert.deepEqual(getFixtureGroupById(g1)?.fixtureIds, [1, 2]);
    assert.deepEqual(groupByName("G2").fixtureIds, [3, 4]);
  });

  await check("(b2) exclusivite a la mise a jour (update par id)", () => {
    resetGroups();
    const g1 = saveFixtureGroup("U1", [10]);
    const g2 = saveFixtureGroup("U2", []);
    saveFixtureGroup("U2", [10], null, "#06b6d4", g2);
    assert.deepEqual(getFixtureGroupById(g1)?.fixtureIds, []);
    assert.deepEqual(getFixtureGroupById(g2)?.fixtureIds, [10]);
  });

  await check("(c) migration des doublons : le groupe le plus recent garde le projecteur", () => {
    resetGroups();
    const c = rawDb();
    const insert = c.prepare(
      "INSERT INTO fixture_groups (name, fixture_ids, slot, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    );
    insert.run("Ancien", "[5,6]", "A", "2026-01-01 10:00:00", "2026-01-01 10:00:00");
    insert.run("Recent", "[6,7]", "B", "2026-01-02 10:00:00", "2026-02-01 10:00:00");
    c.close();
    runFixtureGroupMigrations();
    assert.deepEqual(groupByName("Ancien").fixtureIds, [5]);
    assert.deepEqual(groupByName("Recent").fixtureIds, [6, 7]);
    // Idempotent : une seconde execution ne change rien.
    runFixtureGroupMigrations();
    assert.deepEqual(groupByName("Ancien").fixtureIds, [5]);
  });

  await check("(d) lettres : A-H attribuees dans l'ordre, 9e groupe = erreur", () => {
    resetGroups();
    const slots: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      const id = saveFixtureGroup(`Lettre ${i}`, []);
      slots.push(String(getFixtureGroupById(id)?.slot));
    }
    assert.deepEqual(slots, ["A", "B", "C", "D", "E", "F", "G", "H"]);
    assert.throws(() => saveFixtureGroup("Neuvieme", []), FixtureGroupLimitError);
    assert.equal(getFixtureGroups().length, 8, "le 9e groupe ne doit pas etre cree");
  });

  await check("(d2) une lettre liberee (suppression) est reattribuee", () => {
    const groupC = getFixtureGroups().find((g) => g.slot === "C");
    assert.ok(groupC);
    deleteFixtureGroup(groupC.id);
    const id = saveFixtureGroup("Remplacant", []);
    assert.equal(getFixtureGroupById(id)?.slot, "C");
  });

  await check("(e) migration : groupes existants sans lettre, par ordre de creation", () => {
    resetGroups();
    const c = rawDb();
    const insert = c.prepare("INSERT INTO fixture_groups (name, fixture_ids, created_at, updated_at) VALUES (?, '[]', ?, ?)");
    insert.run("Cree en second", "2026-01-02 09:00:00", "2026-01-02 09:00:00");
    insert.run("Cree en premier", "2026-01-01 09:00:00", "2026-01-01 09:00:00");
    c.close();
    runFixtureGroupMigrations();
    assert.equal(groupByName("Cree en premier").slot, "A");
    assert.equal(groupByName("Cree en second").slot, "B");
  });

  await check("(f) rejet : identifiant non numerique, negatif ou decimal = erreur, rien d'enregistre", () => {
    resetGroups();
    let caught: unknown = null;
    try {
      saveFixtureGroup("Invalide", [1, "abc", -2, 1.5] as unknown[]);
    } catch (err) {
      caught = err;
    }
    assert.ok(caught instanceof InvalidFixtureIdsError, "InvalidFixtureIdsError attendue");
    assert.deepEqual((caught as InvalidFixtureIdsError).invalid, ["abc", -2, 1.5]);
    assert.equal(getFixtureGroups().length, 0);
  });

  await check("(f2) doublon refuse ; chaine de chiffres acceptee", () => {
    assert.throws(() => saveFixtureGroup("Doublon", [1, 1]), InvalidFixtureIdsError);
    const id = saveFixtureGroup("Chaine", ["12", 13] as unknown[]);
    assert.deepEqual(getFixtureGroupById(id)?.fixtureIds, [12, 13]);
  });

  // ── Routes HTTP ──
  const app = express();
  app.use(express.json());
  app.use(createDataRouter());
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const port = (server.address() as { port: number }).port;
  const post = (body: unknown) =>
    fetch(`http://127.0.0.1:${port}/api/fixture-groups`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  try {
    await check("(g) POST avec id non numerique = 400 avec la liste des valeurs refusees", async () => {
      resetGroups();
      const res = await post({ name: "HTTP invalide", fixtureIds: [1, "abc", -2] });
      const body = (await res.json()) as { invalidFixtureIds?: unknown[] };
      assert.equal(res.status, 400);
      assert.deepEqual(body.invalidFixtureIds, ["abc", -2]);
      assert.equal(getFixtureGroups().length, 0);
    });

    await check("(g2) POST valide = 200", async () => {
      resetGroups();
      const res = await post({ name: "HTTP valide", fixtureIds: [12, 13] });
      const body = (await res.json()) as { fixtureIds: number[]; slot: string };
      assert.equal(res.status, 200);
      assert.deepEqual(body.fixtureIds, [12, 13]);
      assert.equal(body.slot, "A");
    });

    await check("(g3) POST 9e groupe = 409 '8 groupes maximum'", async () => {
      resetGroups();
      for (let i = 0; i < 8; i += 1) saveFixtureGroup(`Plein ${i}`, []);
      const res = await post({ name: "Neuvieme HTTP", fixtureIds: [] });
      const body = (await res.json()) as { error: string };
      assert.equal(res.status, 409);
      assert.match(body.error, /8 groupes maximum/);
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    resetGroups();
  }

  console.log(
    failures === 0
      ? "\n✅ fixtureGroups : tous les checks passent"
      : `\n❌ fixtureGroups : ${failures} échec(s)`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

void main();
