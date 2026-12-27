import express, { Router } from "express";
import multer from "multer";
import { saveProject, getProjects, getProjectById, getProjectStorageHealth, repairProjectStorage, deleteProject, saveFixture, saveFixturePosition, saveFixturePatch, getFixtures, getFixtureById, deleteFixture, saveFixtureGroup, getFixtureGroups, getFixtureGroupById, deleteFixtureGroup, FixtureGroupLimitError, InvalidFixtureIdsError, saveVenueProfile, getVenueProfiles, getVenueProfileById, deleteVenueProfile, saveLibraryItem, getLibraryItems, getLibraryItemById, deleteLibraryItem,  type LibraryItemKind, type LibraryItemScope, } from "../services/database";
import { parseFixtureProfileFile, } from "../services/fixtureProfileParser";
import { buildProjectPackage, importProjectPackage, } from "../services/projectPackage";
import { addSupportLog, } from "../services/supportLog";


// Art-Net numérote jusqu'à 32 768 univers.
const MAX_UNIVERSE = 32768;

function isDmxInteger(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max;
}

// Routes données : projets, fixtures, groupes, profils de salle, bibliothèque.
// Montées dans index.ts au même endroit qu'avant (après les routes système et llmRouter).
// `onPatchChange` est appelé après chaque création, modification ou suppression d'une fiche.
export function createDataRouter(onPatchChange: () => void = () => {}): Router {
  const router = Router();

  const profileUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 },
  });
  const projectPackageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 250 * 1024 * 1024 },
  });

router.get("/api/projects", (req, res) => {
  try {
    const projects = getProjects();
    res.json(projects);
  } catch (error) {
    res
      .status(500)
      .json({ error: "Erreur lors de la récupération des projets" });
  }
});

router.get("/api/projects/health", (_req, res) => {
  try {
    res.json(getProjectStorageHealth());
  } catch (error: any) {
    res.status(500).json({ error: "Erreur diagnostic stockage projets", details: error.message });
  }
});

router.post("/api/projects/health/ai", async (_req, res) => {
  try {
    const health = getProjectStorageHealth();
    const { callConfiguredLLM } = require("../services/anomalyDetector");
    const systemPrompt = [
      "Tu es l'assistant IA de maintenance de Glow Logic.",
      "Analyse uniquement le diagnostic de stockage projets fourni.",
      "Ne propose jamais de suppression automatique.",
      "Si une reparation est utile, propose des actions non destructives et verifiables.",
      "Reponds en francais, avec 3 sections courtes: Verdict, Risques, Actions recommandees.",
    ].join(" ");
    const prompt = `Diagnostic stockage projets Glow Logic:\n${JSON.stringify(health, null, 2)}\n\nContexte: ces projets servent a des shows lumiere/DJ. Il faut proteger les shows fonctionnels et eviter toute action destructive automatique.`;
    const analysis = await callConfiguredLLM(prompt, systemPrompt);
    res.json({
      ok: true,
      health,
      analysis,
      mode: "advisory_only",
    });
  } catch (error: any) {
    res.status(500).json({
      ok: false,
      error: "Analyse IA indisponible",
      details: error.message,
      mode: "advisory_only",
    });
  }
});

router.post("/api/projects/repair", (req, res) => {
  try {
    const dryRun = req.body?.dryRun !== false;
    const report = repairProjectStorage(dryRun);
    res.json(report);
  } catch (error: any) {
    res.status(500).json({ error: "Reparation stockage projets impossible", details: error.message });
  }
});

function sendProjectPackage(res: express.Response, pack: { filename: string; buffer: Buffer }) {
  res.setHeader("Content-Type", "application/vnd.glowlogic.project+zip");
  res.setHeader("Content-Disposition", `attachment; filename="${pack.filename.replace(/"/g, "")}"`);
  res.setHeader("Content-Length", String(pack.buffer.length));
  res.send(pack.buffer);
}

router.post("/api/projects/export", (req, res) => {
  try {
    const projectState = req.body?.projectState || req.body?.data;
    if (!projectState || typeof projectState !== "object" || Array.isArray(projectState)) {
      return res.status(400).json({ error: "projectState obligatoire" });
    }
    const pack = buildProjectPackage({
      name: typeof req.body?.name === "string" ? req.body.name : undefined,
      projectState,
    });
    addSupportLog("PROJECTS", `Project package exported from payload: ${pack.manifest.name}`, "info", {
      bytes: pack.buffer.length,
      counts: pack.manifest.counts,
    });
    sendProjectPackage(res, pack);
  } catch (error: any) {
    addSupportLog("PROJECTS", `Project package export failed: ${error.message}`, "error");
    res.status(500).json({ error: "Export .glowproject impossible", details: error.message });
  }
});

router.get("/api/projects/:id/export", (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID projet invalide" });
    }
    const pack = buildProjectPackage({ projectId: id });
    addSupportLog("PROJECTS", `Project package exported: ${pack.manifest.name}`, "info", {
      projectId: id,
      bytes: pack.buffer.length,
      counts: pack.manifest.counts,
    });
    sendProjectPackage(res, pack);
  } catch (error: any) {
    const status = error.message === "Projet introuvable" ? 404 : 500;
    addSupportLog("PROJECTS", `Project package export failed: ${error.message}`, "error");
    res.status(status).json({ error: "Export .glowproject impossible", details: error.message });
  }
});

router.post("/api/projects/import", projectPackageUpload.single("project"), (req, res) => {
  try {
    const buffer = req.file?.buffer || (Buffer.isBuffer(req.body) ? req.body : null);
    if (!buffer) {
      return res.status(400).json({ error: "Fichier .glowproject obligatoire dans le champ project" });
    }
    const imported = importProjectPackage(buffer, {
      name: typeof req.body?.name === "string" && req.body.name.trim() ? req.body.name.trim() : undefined,
      mergeDatabase: req.body?.mergeDatabase === undefined ? true : req.body.mergeDatabase !== "false",
    });
    addSupportLog("PROJECTS", `Project package imported: ${imported.manifest.name}`, "info", imported.imported);
    res.json(imported);
  } catch (error: any) {
    addSupportLog("PROJECTS", `Project package import failed: ${error.message}`, "error");
    res.status(400).json({ error: "Import .glowproject impossible", details: error.message });
  }
});

router.get("/api/projects/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID projet invalide" });
    }
    const project = getProjectById(id);
    if (project) res.json(project);
    else res.status(404).json({ error: "Projet non trouvé" });
  } catch (error) {
    res.status(500).json({ error: "Erreur lors du chargement du projet" });
  }
});

router.post("/api/projects", (req, res) => {
  try {
    const { name, data } = req.body;
    const cleanName = String(name || "").trim();
    if (!cleanName || !data || typeof data !== "object") {
      return res.status(400).json({ error: "Nom et données obligatoires" });
    }
    const id = saveProject(cleanName, data);
    res.json({ id, success: true, schemaVersion: Number(data.version || data.schemaVersion || 1) });
  } catch (error: any) {
    res.status(500).json({ error: "Erreur lors de la sauvegarde du projet", details: error.message });
  }
});

router.delete("/api/projects/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: "ID projet invalide" });
    }
    const result = deleteProject(id);
    res.json({ success: true, deleted: result.changes > 0 });
  } catch (error) {
    res.status(500).json({ error: "Erreur lors de la suppression" });
  }
});

// ── REST API — Fixtures (patchs DMX) ─────────────────────────
router.get("/api/fixtures", (_req, res) => {
  try {
    res.json(getFixtures());
  } catch {
    res
      .status(500)
      .json({ error: "Erreur lors de la récupération des fixtures" });
  }
});

router.get("/api/fixtures/:id", (req, res) => {
  try {
    const fixture = getFixtureById(parseInt(req.params.id));
    if (fixture) res.json(fixture);
    else res.status(404).json({ error: "Fixture introuvable" });
  } catch {
    res.status(500).json({ error: "Erreur lors du chargement" });
  }
});

router.post("/api/fixtures", (req, res) => {
  try {
    const { id, name, manufacturer, channels, notes, startAddress, modes, gridPosition, category, universe } = req.body;
    if (!name || !Array.isArray(channels)) {
      return res.status(400).json({ error: "Nom et channels obligatoires" });
    }
    if (universe !== undefined && !isDmxInteger(universe, MAX_UNIVERSE)) {
      return res.status(400).json({ error: "Univers invalide" });
    }
    const savedId = saveFixture(
      name, channels, manufacturer, notes,
      id ? Number(id) : undefined,
      startAddress ? Number(startAddress) : undefined,
      Array.isArray(modes) ? modes : undefined,
      gridPosition && typeof gridPosition === "object" ? gridPosition : undefined,
      typeof category === "string" && category ? category : undefined,
      universe ?? (id ? undefined : 1), // « jamais enregistré » est réservé aux fiches d'avant ce champ
    );
    onPatchChange();
    res.json({ id: savedId, success: true });
  } catch (error) {
    console.error("[Fixtures] save error:", error);
    res.status(500).json({ error: "Erreur lors de la sauvegarde de la fixture" });
  }
});

router.put("/api/fixtures/:id/position", (req, res) => {
  try {
    const { x, y, z } = req.body?.gridPosition ?? {};
    if (![x, y, z ?? 0].every((value) => typeof value === "number" && Number.isFinite(value))) {
      return res.status(400).json({ error: "Position x et y obligatoires" });
    }
    if (!saveFixturePosition(Number(req.params.id), { x, y, z: z ?? 0 })) {
      return res.status(404).json({ error: "Fixture introuvable" });
    }
    res.json({ success: true });
  } catch (error) {
    console.error("[Fixtures] position save error:", error);
    res.status(500).json({ error: "Erreur lors de la sauvegarde de la position" });
  }
});

// Univers, numéro, nom et présence dans le patch : seule route que l'écran Patch utilise pour les modifier.
router.put("/api/fixtures/:id/patch", (req, res) => {
  try {
    const { universe, startAddress, name, patched } = req.body ?? {};
    if (universe !== undefined && !isDmxInteger(universe, MAX_UNIVERSE)) {
      return res.status(400).json({ error: "Univers invalide" });
    }
    if (startAddress !== undefined && !isDmxInteger(startAddress, 512)) {
      return res.status(400).json({ error: "Numero DMX invalide (1 a 512)" });
    }
    if (name !== undefined && (typeof name !== "string" || !name.trim())) {
      return res.status(400).json({ error: "Nom invalide" });
    }
    if (patched !== undefined && typeof patched !== "boolean") {
      return res.status(400).json({ error: "patched doit etre vrai ou faux" });
    }
    if (!saveFixturePatch(Number(req.params.id), { universe, startAddress, name: name?.trim(), patched })) {
      return res.status(404).json({ error: "Fixture introuvable" });
    }
    onPatchChange();
    res.json({ success: true });
  } catch (error) {
    console.error("[Fixtures] patch save error:", error);
    res.status(500).json({ error: "Erreur lors de la sauvegarde du patch" });
  }
});

router.post("/api/fixtures/import-profile", profileUpload.single("profile"), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Fichier profil manquant (champ profile)" });
    }

    const parsed = parseFixtureProfileFile(req.file.originalname, req.file.buffer);
    const firstMode = parsed.modes.find((mode) => mode.channels.length > 0) || parsed.modes[0];
    if (!firstMode || firstMode.channels.length === 0) {
      return res.status(400).json({ error: "Aucun canal DMX detecte dans ce profil" });
    }

    const savedId = saveFixture(
      parsed.model,
      firstMode.channels,
      parsed.manufacturer,
      `${parsed.type} · import ${parsed.sourceFormat.toUpperCase()} · ${parsed.modes.length} mode(s)`,
      undefined,
      1,
      parsed.modes,
    );
    onPatchChange();
    saveLibraryItem(
      "fixture_profile",
      "user",
      `${parsed.manufacturer} ${parsed.model}`.trim(),
      parsed,
      `${parsed.type} · ${parsed.sourceFormat.toUpperCase()} · ${parsed.modes.length} mode(s)`,
      [parsed.sourceFormat, "fixture", "import"],
    );
    addSupportLog("FIXTURES", `Fixture profile imported: ${parsed.manufacturer} ${parsed.model}`, "info", {
      format: parsed.sourceFormat,
      modes: parsed.modes.length,
      channels: firstMode.channels.length,
    });
    res.json({ success: true, id: savedId, fixture: getFixtureById(savedId), profile: parsed });
  } catch (err: any) {
    addSupportLog("FIXTURES", `Fixture profile import failed: ${err.message}`, "warning");
    res.status(400).json({ error: "Import profil impossible", details: err.message });
  }
});

router.delete("/api/fixtures/:id", (req, res) => {
  try {
    deleteFixture(parseInt(req.params.id));
    onPatchChange();
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Erreur lors de la suppression" });
  }
});

// ── Fixture Groups API ────────────────────────────────────────
router.get("/api/fixture-groups", (_req, res) => {
  try {
    res.json(getFixtureGroups());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/fixture-groups/:id", (req, res) => {
  try {
    const group = getFixtureGroupById(parseInt(req.params.id));
    if (!group) return res.status(404).json({ error: "Groupe introuvable" });
    res.json(group);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post("/api/fixture-groups", (req, res) => {
  try {
    const { id, name, role, color, fixtureIds } = req.body;
    if (!name || !Array.isArray(fixtureIds)) {
      return res.status(400).json({ error: "name et fixtureIds obligatoires" });
    }
    const savedId = saveFixtureGroup(
      String(name),
      fixtureIds,
      role ? String(role) : null,
      color ? String(color) : "#06b6d4",
      id ? Number(id) : undefined,
    );
    res.json(getFixtureGroupById(savedId));
  } catch (err) {
    if (err instanceof InvalidFixtureIdsError) {
      return res.status(400).json({
        error: err.message,
        invalidFixtureIds: err.invalid,
        duplicateFixtureIds: err.duplicates,
      });
    }
    if (err instanceof FixtureGroupLimitError) {
      return res.status(409).json({ error: err.message });
    }
    res.status(500).json({ error: String(err) });
  }
});

router.delete("/api/fixture-groups/:id", (req, res) => {
  try {
    deleteFixtureGroup(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/venue-profiles", (_req, res) => {
  try {
    res.json(getVenueProfiles());
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/venue-profiles/:id", (req, res) => {
  try {
    const profile = getVenueProfileById(parseInt(req.params.id));
    if (!profile) return res.status(404).json({ error: "Venue profile not found" });
    res.json(profile);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post("/api/venue-profiles", (req, res) => {
  try {
    const { id, name, data } = req.body;
    if (!name) return res.status(400).json({ error: "Name is required" });
    const savedId = saveVenueProfile(String(name), data || {}, id ? Number(id) : undefined);
    res.status(201).json(getVenueProfileById(savedId));
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.delete("/api/venue-profiles/:id", (req, res) => {
  try {
    deleteVenueProfile(parseInt(req.params.id));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get("/api/library", (req, res) => {
  try {
    const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
    const scope = typeof req.query.scope === "string" ? req.query.scope : undefined;
    res.json(getLibraryItems(kind, scope));
  } catch (err: any) {
    addSupportLog("LIBRARY", `Library list failed: ${err.message}`, "error");
    res.status(500).json({ error: "Erreur bibliotheque", details: err.message });
  }
});

router.get("/api/library/export", (_req, res) => {
  try {
    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      app: "Glow Logic",
      items: getLibraryItems().filter((item) => item.scope !== "system"),
    });
  } catch (err: any) {
    addSupportLog("LIBRARY", `Library export failed: ${err.message}`, "error");
    res.status(500).json({ error: "Export bibliotheque impossible", details: err.message });
  }
});

router.get("/api/library/:id", (req, res) => {
  const item = getLibraryItemById(Number(req.params.id));
  if (!item) return res.status(404).json({ error: "Item introuvable" });
  res.json(item);
});

router.post("/api/library", (req, res) => {
  try {
    const { id, kind, scope = "user", name, description, tags = [], data } = req.body as {
      id?: number;
      kind?: LibraryItemKind;
      scope?: LibraryItemScope;
      name?: string;
      description?: string;
      tags?: string[];
      data?: any;
    };
    if (!kind || !name) return res.status(400).json({ error: "kind et name obligatoires" });
    if (!["fixture_profile", "look_preset", "show_template", "venue_template"].includes(kind)) {
      return res.status(400).json({ error: "kind invalide" });
    }
    if (!["user", "community"].includes(scope)) {
      return res.status(400).json({ error: "scope invalide pour ecriture" });
    }
    const savedId = saveLibraryItem(kind, scope, name, data || {}, description, Array.isArray(tags) ? tags : [], id);
    addSupportLog("LIBRARY", `Library item saved: ${name}`, "info", { kind, scope });
    res.json(getLibraryItemById(savedId));
  } catch (err: any) {
    addSupportLog("LIBRARY", `Library save failed: ${err.message}`, "error");
    res.status(500).json({ error: "Sauvegarde bibliotheque impossible", details: err.message });
  }
});

router.post("/api/library/import", (req, res) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const saved = items
      .filter((item: any) => item.kind && item.name)
      .map((item: any) => saveLibraryItem(
        item.kind,
        item.scope === "community" ? "community" : "user",
        item.name,
        item.data || {},
        item.description,
        Array.isArray(item.tags) ? item.tags : [],
      ));
    addSupportLog("LIBRARY", `Library import completed: ${saved.length} item(s)`, "info");
    res.json({ success: true, imported: saved.length });
  } catch (err: any) {
    addSupportLog("LIBRARY", `Library import failed: ${err.message}`, "error");
    res.status(500).json({ error: "Import bibliotheque impossible", details: err.message });
  }
});

router.delete("/api/library/:id", (req, res) => {
  try {
    const result = deleteLibraryItem(Number(req.params.id));
    res.json({ success: result.changes > 0 });
  } catch (err: any) {
    addSupportLog("LIBRARY", `Library delete failed: ${err.message}`, "error");
    res.status(500).json({ error: "Suppression bibliotheque impossible", details: err.message });
  }
});
  return router;
}
