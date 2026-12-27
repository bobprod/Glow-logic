import express from "express";
import multer from "multer";
import { createServer } from "http";
import { Server } from "socket.io";
import { initArtNetHost } from "./services/artnet";
import { initSacn } from "./services/sacn";
import { dmxRouter } from "./services/dmxRouter";
import { usbDmx } from "./services/usbDmx";
import { DEFAULT_PYTHON_DMX_PORT, pythonDmx } from "./services/pythonDmx";
import { detectDmxPort } from "./services/dmxPortDetect";
import { registerLiveControlHandlers } from "./services/liveControl";
import { startOscControl } from "./services/oscControl";
import { llmRouter } from "./routes/llm";
import { createSystemRouter } from "./routes/system";
import { createDataRouter } from "./routes/data";
import { createHardwareRouter } from "./routes/hardware";
import { createFixtureScanRouter } from "./routes/fixtureScan";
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
app.use(createDataRouter(() => {
  dmxRouter.refreshDangerousChannels();
  // Chaque navigateur relit les fiches : tous affichent le même patch.
  io.emit("patch_changed");
}));


app.use(createFixtureScanRouter());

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
  // Envoi USB direct depuis Node : expérimental, désactivé par défaut (le pont Python gère l'USB)
  if (process.env.GLOW_EXPERIMENTAL_NODE_USB === "1") usbDmx.loadConfig();
  dmxRouter.loadConfig();

  // OSC bidirectional control surface (tablet: TouchOSC/Lemur) — additive, namespace /glow/*
  startOscControl(io);

  // Start Python DMX Bridge (primary DMX output — configurable, defaults to the current test rig)
  // Le port est détecté sur la machine (adaptateur FTDI / DOREMiDi / ENTTEC) ; le réglage
  // enregistré n'est gardé que s'il existe encore. Sinon on retombe sur le défaut.
  const configuredDmxPort = getSetting("python_dmx_port") || getSetting("usb_dmx_port") || "";
  usbDmx.updateConfig(false, "", 1); // Release the FTDI port for the Python bridge.
  void detectDmxPort(configuredDmxPort)
    .catch((err) => {
      console.error("⚠️ [DMX] Détection des ports impossible :", err);
      return { port: null, source: "none" as const, reason: "détection impossible" };
    })
    .then((choice) => {
      const pythonDmxPort = choice.port ?? DEFAULT_PYTHON_DMX_PORT;
      console.log(`🔌 [DMX] Pont Python sur ${pythonDmxPort} — ${choice.reason}`);
      pythonDmx.start(pythonDmxPort);
    });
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
