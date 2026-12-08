import { spawn, ChildProcess } from "child_process";
import * as path from "path";
import { EventEmitter } from "events";
import { getSetting } from "./database";
import { describeSerialError } from "../core/outputs/serialPolicy";

// ================================================================
// Python DMX Bridge — Glow Logic v2
// Utilise SetCommBreak/ClearCommBreak Windows API via Python
// pour générer le signal BREAK correct pour les dongles FTDI UTD-10
// ================================================================

const BRIDGE_SCRIPT = path.join(__dirname, "..", "dmx_bridge.py");
export const DEFAULT_PYTHON_DMX_PORT = "COM5";
const RETRY_MIN_MS = 3_000;
const RETRY_MAX_MS = 60_000;

export class PythonDmxBridge extends EventEmitter {
  private proc:      ChildProcess | null = null;
  private ready      = false;
  private portPath   = DEFAULT_PYTHON_DMX_PORT;
  private retryTimer: NodeJS.Timeout | null = null;
  private stopped    = false;
  private retryDelayMs = RETRY_MIN_MS;
  private pending      = new Map<number, number>();
  private flushScheduled = false;

  start(port = DEFAULT_PYTHON_DMX_PORT): void {
    this.portPath = port;
    this.stopped = false;
    this.retryDelayMs = RETRY_MIN_MS;
    this.launch();
  }

  stop(): void {
    this.stopped = true;
    if (this.retryTimer) { clearTimeout(this.retryTimer); this.retryTimer = null; }
    if (this.proc) {
      this.send({ cmd: "quit" });
      setTimeout(() => { this.proc?.kill(); this.proc = null; }, 500);
    }
    this.ready = false;
  }

  /**
   * Send DMX channel value (1-indexed, 0-255).
   * Les canaux modifiés pendant le même tick sont regroupés et envoyés dans une
   * seule ligne : le pont les applique d'un bloc, donc deux lyres mises à jour
   * ensemble ne peuvent plus se retrouver dans des trames différentes.
   */
  setChannel(universe: number, channel: number, value: number): void {
    if (!this.ready) return;
    // Python bridge currently handles universe 1 only (single UTD-10)
    if (universe !== 1) return;
    this.pending.set(channel, Math.round(Math.max(0, Math.min(255, value))));
    if (!this.flushScheduled) {
      this.flushScheduled = true;
      queueMicrotask(() => this.flush());
    }
  }

  private flush(): void {
    this.flushScheduled = false;
    if (this.pending.size === 0) return;
    const batch = Array.from(this.pending, ([channel, value]) => [channel, value]);
    this.pending.clear();
    this.send({ batch });
  }

  getStatus() {
    return { ready: this.ready, port: this.portPath, pid: this.proc?.pid ?? null };
  }

  // ── Private ───────────────────────────────────────────────────

  private launch(): void {
    if (this.proc) { try { this.proc.kill(); } catch {} this.proc = null; }
    this.ready = false;

    console.log(`[Python DMX] Démarrage bridge sur ${this.portPath}…`);
    // Fallback to system Python executable paths to bypass local venv environment mismatch
    const pythonExe = process.env.VENV_PYTHON || 
      (require("fs").existsSync("C:\\Users\\AMIN\\AppData\\Local\\Programs\\Python\\Python311\\python.exe") 
        ? "C:\\Users\\AMIN\\AppData\\Local\\Programs\\Python\\Python311\\python.exe"
        : (require("fs").existsSync("C:\\Users\\AMIN\\AppData\\Local\\Programs\\Python\\Python313\\python.exe")
          ? "C:\\Users\\AMIN\\AppData\\Local\\Programs\\Python\\Python313\\python.exe"
          : "python"));
    
    // Le port COM est passé en argument au pont (sinon le pont retombe sur COM5)
    // Cadence d'envoi configurable (réglage dmx_bridge_hz, 44 Hz par défaut)
    const hz = getSetting("dmx_bridge_hz") || "44";
    const proc = spawn(pythonExe, ["-u", BRIDGE_SCRIPT, this.portPath], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, GLOW_DMX_HZ: hz },
    });

    proc.stdout?.on("data", (data: Buffer) => {
      for (const line of data.toString().split("\n").filter(Boolean)) {
        try {
          const msg = JSON.parse(line);
          if (msg.status === "ready") {
            this.ready = true;
            this.retryDelayMs = RETRY_MIN_MS;
            console.log(`✅ [Python DMX] Bridge prêt sur ${this.portPath} — DMX flows !`);
            this.emit("ready");
          }
          if (msg.error) {
            // S8 : message d'action si l'erreur de port est reconnue, sinon le texte d'origine.
            const friendly = describeSerialError(String(msg.error), this.portPath) ?? String(msg.error);
            console.error(`❌ [Python DMX] ${friendly}`);
            require("./anomalyDetector").addAnomaly("PythonDMX", friendly, "error");
            this.emit("error", friendly);
          }
        } catch { /* ignore non-JSON */ }
      }
    });

    proc.stderr?.on("data", (data: Buffer) => {
      const msg = data.toString().trim();
      if (msg) {
        const friendly = describeSerialError(msg, this.portPath) ?? msg;
        console.error(`[Python DMX stderr] ${friendly}`);
        require("./anomalyDetector").addAnomaly("PythonDMX_Stderr", friendly, "warning");
      }
    });

    proc.on("exit", (code) => {
      // Un processus déjà remplacé (launch() l'a tué) ne doit ni toucher l'état ni
      // programmer une relance : sinon deux boucles de relance se disputent le port.
      if (this.proc !== proc) return;
      this.ready = false;
      this.proc  = null;
      if (this.stopped) return;
      console.warn(`⚠️  [Python DMX] Bridge arrêté (code ${code}) — relance dans ${Math.round(this.retryDelayMs / 1000)}s`);
      if (code !== 0 && code !== null) {
        require("./anomalyDetector").addAnomaly("PythonDMX", `Le pont Python s'est arrêté avec le code ${code}`, "warning");
      }
      this.scheduleRetry();
    });

    proc.on("error", (err) => {
      console.error(`❌ [Python DMX] Spawn error: ${err.message}`);
      require("./anomalyDetector").addAnomaly("PythonDMX", `Échec du lancement du pont Python : ${err.message}`, "error");
      this.ready = false;
      if (!this.stopped) this.scheduleRetry();
    });

    this.proc = proc;
  }

  /** Exponential backoff (3s → 60s) so an absent COM port cannot flood the logs. */
  private scheduleRetry(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.launch(), this.retryDelayMs);
    this.retryDelayMs = Math.min(this.retryDelayMs * 2, RETRY_MAX_MS);
  }

  private send(obj: object): void {
    if (!this.proc?.stdin?.writable) return;
    this.proc.stdin.write(JSON.stringify(obj) + "\n");
  }
}

export const pythonDmx = new PythonDmxBridge();
