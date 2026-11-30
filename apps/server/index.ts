import express from "express";
import multer from "multer";
import { createServer } from "http";
import { Server } from "socket.io";
import { initArtNetHost } from "./services/artnet";
import { initSacn } from "./services/sacn";
import { dmxRouter } from "./services/dmxRouter";
import { usbDmx } from "./services/usbDmx";
import { DEFAULT_PYTHON_DMX_PORT, pythonDmx } from "./services/pythonDmx";
import { registerLiveControlHandlers } from "./services/liveControl";
import { startOscControl } from "./services/oscControl";
import { llmRouter } from "./routes/llm";
import { createSystemRouter } from "./routes/system";
import { createDataRouter } from "./routes/data";
import { createHardwareRouter } from "./routes/hardware";
import { getSetting } from "./services/database";
import { scanDmxManual } from "./services/ocr";
import { enhanceFixtureWithLLM } from "./services/fixture-ai";
import { addSupportLog } from "./services/supportLog";
import { outputHealth } from "./services/outputHealth";
import {
  ensureApiToken,
  getAllowedOrigins,
  isLoopback,
  maskToken,
  regenerateApiToken,
  requireAuth,
  requireSocketAuth,
} from "./middleware/auth";

const app = express();
addSupportLog("SERVER", "Glow Logic server starting", "info", {
  node: process.version,
  platform: process.platform,
});

// ── Global error guards — prevent native module crashes from killing the server ──
process.on("uncaughtException", (err) => {
  console.error("⚠️  [UNCAUGHT EXCEPTION — server kept alive]:", err.message);
  addSupportLog("SERVER", `Exception non gérée : ${err.message}`, "error", { stack: err.stack });
  try {
    const { addAnomaly } = require("./services/anomalyDetector");
    addAnomaly("SERVER", `Exception non gérée : ${err.message}`, "error");
  } catch {}
});

process.on("unhandledRejection", (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  console.error("⚠️  [UNHANDLED REJECTION — server kept alive]:", msg);
  addSupportLog("SERVER", `Rejet non géré : ${msg}`, "error");
  try {
    const { addAnomaly } = require("./services/anomalyDetector");
    addAnomaly("SERVER", `Rejet non géré : ${msg}`, "error");
  } catch {}
});

app.use(express.json({ limit: "10mb" })); // Essential for parsing project JSON data
ensureApiToken();

// CORS local explicite: accès tablette conserve via token, origines navigateur limitees.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();
  if (origin && allowedOrigins.includes(origin)) {
    res.header("Access-Control-Allow-Origin", origin);
  }
  res.header("Vary", "Origin");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
// Multer : upload d'image en memoire (max 10 Mo)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Seules les images sont acceptees"));
    }
    cb(null, true);
  },
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (!origin || getAllowedOrigins().includes(origin)) return callback(null, true);
      return callback(new Error("origin_not_allowed"));
    },
  },
});
io.use(requireSocketAuth);

function getDmxOutputStatus() {
  return outputHealth.getSnapshot(dmxRouter.getOutputs());
}

function emitDmxOutputStatus() {
  io.emit("dmx_output_status", getDmxOutputStatus());
}

outputHealth.onChange(emitDmxOutputStatus);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "glow-logic-api" });
});

app.post("/api/auth/bootstrap", (req, res) => {
  if (!isLoopback(req)) {
    addSupportLog("AUTH", "Bootstrap token refuse hors loopback", "warning", {
      ip: req.ip || req.socket.remoteAddress,
    });
    return res.status(403).json({ error: "loopback_required" });
  }
  const token = ensureApiToken();
  return res.json({ token });
});

app.use("/api", (req, res, next) => {
  if (req.method === "GET" && req.path === "/health") return next();
  if (req.method === "POST" && req.path === "/auth/bootstrap") return next();
  return requireAuth(req, res, next);
});

app.get("/api/auth/token", (_req, res) => {
  const token = ensureApiToken();
  res.json({ token, masked: maskToken(token), allowedOrigins: getAllowedOrigins() });
});

app.post("/api/auth/regenerate", (_req, res) => {
  const token = regenerateApiToken();
  io.disconnectSockets(true);
  res.json({ token, masked: maskToken(token), allowedOrigins: getAllowedOrigins() });
});

app.use(createSystemRouter(io));

app.use(llmRouter);
app.use(createDataRouter());


// OCR + LLM Vision scan : upload d'une photo du manuel DMX
// Accepte 1 à 8 images : champ "images" (multi) OU "image" (compat single)
const scanUpload = upload.fields([
  { name: "images", maxCount: 8 },
  { name: "image", maxCount: 1 },
]);

app.post("/api/fixtures/scan", scanUpload, async (req, res) => {
  try {
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    const files: Express.Multer.File[] = [
      ...(filesMap?.images ?? []),
      ...(filesMap?.image ?? []),
    ];

    if (files.length === 0) {
      return res.status(400).json({ error: 'Aucune image fournie (champ "images" ou "image")' });
    }

    console.log(`[OCR] Scan de ${files.length} image(s)...`);

    // Phase 1 : OCR Tesseract sur chaque image, on combine le texte
    const ocrResults = await Promise.all(files.map((f) => scanDmxManual(f.buffer)));
    const combinedText = ocrResults
      .map((r, i) => `=== PAGE ${i + 1} ===\n${r.rawText}`)
      .join("\n\n");
    const avgConfidence = ocrResults.reduce((s, r) => s + r.confidence, 0) / ocrResults.length;
    // Channels OCR : on prend l'union (par numéro de canal) de toutes les pages
    const ocrChannelsMap = new Map<number, any>();
    for (const r of ocrResults) {
      for (const ch of r.channels) {
        if (!ocrChannelsMap.has(ch.channel)) ocrChannelsMap.set(ch.channel, ch);
      }
    }
    const ocrChannels = [...ocrChannelsMap.values()].sort((a, b) => a.channel - b.channel);
    const fixtureName = ocrResults.find((r) => r.fixtureName)?.fixtureName;

    console.log(`[OCR] ${ocrChannels.length} channels uniques (confiance moy ${avgConfidence.toFixed(1)}%)`);

    const ocrPayload = {
      channels: ocrChannels,
      rawText: combinedText,
      confidence: avgConfidence,
      fixtureName,
      totalChannels: ocrChannels.length,
    };

    // Phase 2 : LLM (vision si supportée) — config depuis frontend ou DB
    let ai: any = undefined;
    const reqProvider  = req.body?.llmProvider  as string | undefined;
    const reqKey       = req.body?.llmKey       as string | undefined;
    const reqModel     = req.body?.llmModel     as string | undefined;
    const reqBaseURL   = req.body?.llmBaseURL   as string | undefined;
    const reqApiFormat = req.body?.llmApiFormat as string | undefined;

    const provider = reqProvider || getSetting("default_llm_provider") || "";
    const apiKey   = reqKey      || (provider ? getSetting(`${provider}_key`) : null);

    console.log(`[Scan] provider="${provider}" hasKey=${!!apiKey} model="${reqModel || ""}" images=${files.length}`);

    if (provider && apiKey) {
      const baseURL    = reqBaseURL   || getSetting(`${provider}_baseURL`) || "";
      const apiFormat  = reqApiFormat || getSetting(`${provider}_apiFormat`) || "openai-compatible";
      const savedModel = reqModel     || getSetting(`${provider}_model`) || "";

      const images = files.map((f) => ({
        base64: f.buffer.toString("base64"),
        mimeType: f.mimetype || "image/jpeg",
      }));

      const { result: aiResult, reason: aiReason } = await enhanceFixtureWithLLM(
        combinedText, images, provider, apiKey, baseURL, apiFormat, savedModel,
      );

      if (aiResult) {
        console.log(`[Fixture-AI] OK: ${aiResult.manufacturer} ${aiResult.model} — ${aiResult.modes.length} mode(s)`);
        ai = aiResult;
      } else {
        console.warn(`[Fixture-AI] Fallback OCR — raison: ${aiReason}`);
      }

      res.json({
        ...ocrPayload,
        ...(ai ? { ai } : {}),
        scanInfo: {
          usedAI:         !!ai,
          aiProvider:     provider || null,
          imageCount:     files.length,
          fallbackReason: ai ? null : (aiReason || null),
        },
      });
      return;
    }

    // Pas de clé — OCR seul
    res.json({
      ...ocrPayload,
      scanInfo: { usedAI: false, aiProvider: null, imageCount: files.length, fallbackReason: "no_key" },
    });
  } catch (error) {
    console.error("[OCR] error:", error);
    res.status(500).json({ error: "Erreur lors du scan", detail: String(error) });
  }
});

app.post("/api/fixtures/scan-text", async (req, res) => {
  try {
    const {
      rawText,
      llmProvider,
      llmKey,
      llmModel,
      llmBaseURL,
      llmApiFormat
    } = req.body;

    if (!rawText || !rawText.trim()) {
      return res.status(400).json({ error: "Texte brut manquant." });
    }

    const provider = llmProvider || getSetting("default_llm_provider") || "";
    const apiKey   = llmKey      || (provider ? getSetting(`${provider}_key`) : null);

    if (!provider || !apiKey) {
      return res.status(400).json({ error: "Clé API non configurée. Veuillez configurer vos clés dans les réglages." });
    }

    const baseURL    = llmBaseURL   || getSetting(`${provider}_baseURL`) || "";
    const apiFormat  = llmApiFormat || getSetting(`${provider}_apiFormat`) || "openai-compatible";
    const model      = llmModel     || getSetting(`${provider}_model`) || "";

    console.log(`[Scan Text] provider="${provider}" hasKey=${!!apiKey} model="${model}" textLength=${rawText.length}`);

    const { result: aiResult, reason: aiReason } = await enhanceFixtureWithLLM(
      rawText, [], provider, apiKey, baseURL, apiFormat, model
    );

    if (aiResult) {
      res.json({
        success: true,
        ai: aiResult,
        scanInfo: {
          usedAI: true,
          aiProvider: provider,
          imageCount: 0,
          fallbackReason: null
        }
      });
    } else {
      res.status(500).json({
        error: "L'IA n'a pas pu décoder ce footprint.",
        reason: aiReason
      });
    }
  } catch (error) {
    console.error("[Scan Text] error:", error);
    res.status(500).json({ error: "Erreur lors de l'analyse du texte", detail: String(error) });
  }
});

app.use(createHardwareRouter(io, getDmxOutputStatus));

// ============================================================

io.on("connection", (socket) => {
  console.log("🎨 Client connecté :", socket.id);

  // ── PRO MODE: Nodal Canvas ─────────────────────────────
  // Reçoit les commandes DMX brutes depuis les noeuds React Flow
  socket.emit("dmx_output_status", getDmxOutputStatus());

  socket.on(
    "dmx_update",
    (data: { universe: number; channel: number; value: number }) => {
      const { universe, channel, value } = data;

      // Unified dispatch to all active outputs (QLC+ OSC, Art-Net, USB DMX)
      dmxRouter.setChannel(universe, channel, value);

      // Sync à tous les clients connectés (y compris l'expéditeur pour le visualizer)
      io.emit("dmx_sync", data);
    },
  );

  registerLiveControlHandlers(io, socket);

  socket.on("acp_message", (message: Record<string, unknown>) => {
    const messageType = typeof message?.type === "string" ? message.type : undefined;
    const messageFrom = typeof message?.from === "string" ? message.from : socket.id;
    const payload = {
      ...message,
      relayId: `acp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      receivedAt: new Date().toISOString(),
      from: messageFrom,
    };
    addSupportLog("ACP", "Message relaye", "info", {
      relayId: payload.relayId,
      from: messageFrom,
      type: messageType,
    });
    socket.broadcast.emit("acp_message", payload);
  });

  socket.on("disconnect", () => {
    console.log("❌ Client déconnecté :", socket.id);
  });
});

const PORT = Number(process.env.GLOW_SERVER_PORT || 3005);
let serverStarted = false;
let dmxOutputHeartbeat: ReturnType<typeof setInterval> | null = null;

export function startServer(port = PORT) {
  if (serverStarted) return httpServer;
  serverStarted = true;

  httpServer.listen(port, "0.0.0.0", () => {
    if (!dmxOutputHeartbeat) {
      dmxOutputHeartbeat = setInterval(emitDmxOutputStatus, 5000);
      dmxOutputHeartbeat.unref?.();
    }

    if (process.env.NODE_ENV === "test") {
      console.log(`Glow Logic API test server running on http://localhost:${port}`);
      return;
    }

  initArtNetHost();
  initSacn();
  usbDmx.loadConfig();
  dmxRouter.loadConfig();

  // OSC bidirectional control surface (tablet: TouchOSC/Lemur) — additive, namespace /glow/*
  startOscControl(io);

  // Start Python DMX Bridge (primary DMX output — configurable, defaults to the current test rig)
  const pythonDmxPort = getSetting("python_dmx_port") || getSetting("usb_dmx_port") || DEFAULT_PYTHON_DMX_PORT;
  usbDmx.updateConfig(false, "", 1); // Release the FTDI port for the Python bridge.
  pythonDmx.start(pythonDmxPort);
  pythonDmx.on("ready", () => {
    dmxRouter.setOutputs({ python: true, usbDmx: false });
    outputHealth.reportConfigChange();
    io.emit("dmx_bridge_status", { ready: true });
  });
  pythonDmx.on("error", (err) => {
    console.error("⚠️ [Python DMX Bridge Error]", err);
    dmxRouter.setOutputs({ python: false });
    outputHealth.reportError("python", err);
    io.emit("dmx_bridge_status", { ready: false, error: String(err) });
  });

  console.log(`🚀 Glow Logic Engine running on http://localhost:${port}`);
  console.log(`🔗  DMX Router → Art-Net / sACN / USB-DMX / Python bridge`);
  });

  return httpServer;
}

if (require.main === module) {
  startServer();
}
