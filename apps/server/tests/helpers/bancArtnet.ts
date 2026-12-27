// Banc de mesure : un vrai serveur Glow Logic, une base neuve, et la sortie Art-Net captée en UDP.
// L'état DMX du serveur reste en mémoire : chaque scénario démarre donc son propre serveur.
// NODE_ENV=test : le serveur n'ouvre ni port série, ni pont Python, ni OSC. Aucun vrai projecteur n'est piloté.
import { spawn, type ChildProcess } from "node:child_process";
import dgram from "node:dgram";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { io, type Socket } from "socket.io-client";

const SERVER_DIR = path.resolve(__dirname, "../..");
const canal = (channel: number, type: string) => ({ channel, name: type, type, function: type, minValue: 0, maxValue: 255 });

/** Parc de test : les adresses servent dans les scénarios. */
export const PARC = {
  par: { name: "PAR test", startAddress: 201, channels: ["dimmer", "red", "green", "blue"].map((t, i) => canal(i + 1, t)) },
  rgb: { name: "RGB sans dimmer", startAddress: 211, channels: ["red", "green", "blue"].map((t, i) => canal(i + 1, t)) },
  lyre: { name: "Lyre test", startAddress: 221, channels: ["pan", "tilt", "dimmer", "strobe"].map((t, i) => canal(i + 1, t)) },
};

export type Fiche = {
  id: number;
  name: string;
  start_address: number;
  universe: number;
  patched: boolean;
  patchSaved: boolean;
};

export interface Banc {
  url: string;
  ids: Record<keyof typeof PARC, number>;
  api<T = any>(chemin: string, methode?: string, corps?: unknown): Promise<{ status: number; body: T }>;
  /** Client socket authentifié, comme un navigateur. */
  socket(): Promise<Socket>;
  /** Dernière valeur sortie en Art-Net (0 si l'univers n'a rien envoyé). */
  sortie(universe: number, channel: number): number;
  /** Canaux non nuls sortis en Art-Net depuis le démarrage ou le dernier `oublier`, sous la forme "univers:canal". */
  canauxAllumes(): string[];
  oublier(): void;
  arreter(): Promise<void>;
}

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Attend une condition ; erreur ordinaire (pas une panne connue) si elle n'arrive jamais. */
export async function attendre(quoi: string, condition: () => boolean | Promise<boolean>, delai = 5000) {
  const fin = Date.now() + delai;
  while (!(await condition())) {
    if (Date.now() > fin) throw new Error(`Préparation du test : ${quoi} n'est jamais arrivé`);
    await pause(20);
  }
}

function portLibre(): Promise<number> {
  return new Promise((resolve, reject) => {
    const sonde = net.createServer();
    sonde.once("error", reject);
    sonde.listen(0, "127.0.0.1", () => {
      const { port } = sonde.address() as net.AddressInfo;
      sonde.close(() => resolve(port));
    });
  });
}

function portOccupe(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const client = net.connect(port, "127.0.0.1");
    client.once("connect", () => { client.destroy(); resolve(true); });
    client.once("error", () => resolve(false));
  });
}

export async function demarrerBanc(options: { port?: number; preparerBase?: (fichier: string) => void; sansParc?: boolean } = {}): Promise<Banc> {
  // Port imposé (tests navigateur) : ne jamais piloter le serveur que l'utilisateur a peut-être ouvert.
  if (options.port && await portOccupe(options.port)) {
    throw new Error(`Le port ${options.port} est déjà pris : fermez Glow Logic avant de lancer ce test.`);
  }
  const port = options.port ?? await portLibre();
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "glow-banc-"));
  const base = path.join(dossier, "banc.db");
  options.preparerBase?.(base);

  const univers = new Map<number, Buffer>();
  const allumes = new Set<string>();
  const capteur = dgram.createSocket("udp4");
  capteur.on("message", (paquet) => {
    if (paquet.length < 18 || paquet.toString("latin1", 0, 7) !== "Art-Net" || paquet.readUInt16LE(8) !== 0x5000) return;
    const numero = paquet.readUInt16LE(14) + 1;
    const valeurs = Buffer.from(paquet.subarray(18));
    univers.set(numero, valeurs);
    valeurs.forEach((valeur, index) => { if (valeur > 0) allumes.add(`${numero}:${index + 1}`); });
  });
  await new Promise<void>((resolve) => capteur.bind(0, "127.0.0.1", resolve));

  const journal: string[] = [];
  const processus: ChildProcess = spawn(process.execPath, ["-r", "ts-node/register/transpile-only", "index.ts"], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      NODE_ENV: "test",
      GLOW_SERVER_PORT: String(port),
      GLOW_DB_PATH: base,
      GLOW_ARTNET_PORT: String(capteur.address().port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  processus.stdout?.on("data", (texte) => journal.push(String(texte)));
  processus.stderr?.on("data", (texte) => journal.push(String(texte)));

  const url = `http://127.0.0.1:${port}`;
  const sockets: Socket[] = [];
  const arreter = async () => {
    sockets.forEach((socket) => socket.disconnect());
    if (processus.exitCode === null) {
      const fini = new Promise<void>((resolve) => processus.once("exit", () => resolve()));
      processus.kill("SIGKILL");
      await fini;
    }
    capteur.close();
    fs.rmSync(dossier, { recursive: true, force: true });
  };

  try {
    await attendre("le démarrage du serveur", async () => {
      if (processus.exitCode !== null) throw new Error(`Le serveur s'est arrêté :\n${journal.join("").slice(-2000)}`);
      return fetch(`${url}/api/health`).then((r) => r.ok, () => false);
    }, 30000);
    const { token } = await fetch(`${url}/api/auth/bootstrap`, { method: "POST" }).then((r) => r.json()) as { token: string };

    const api: Banc["api"] = async (chemin, methode = "GET", corps) => {
      const reponse = await fetch(`${url}${chemin}`, {
        method: methode,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: corps === undefined ? undefined : JSON.stringify(corps),
      });
      return { status: reponse.status, body: await reponse.json() };
    };

    const ids = { par: 0, rgb: 0, lyre: 0 };
    if (!options.sansParc) {
      for (const cle of Object.keys(PARC) as (keyof typeof PARC)[]) {
        const { status, body } = await api("/api/fixtures", "POST", { ...PARC[cle], universe: 1 });
        if (status !== 200) throw new Error(`Création de ${cle} refusée : ${JSON.stringify(body)}`);
        ids[cle] = body.id;
      }
    }

    return {
      url,
      ids,
      api,
      socket: async () => {
        const socket = io(url, { auth: { token }, transports: ["websocket"], forceNew: true });
        sockets.push(socket);
        await attendre("la connexion du client", () => socket.connected);
        return socket;
      },
      sortie: (universe, channel) => univers.get(universe)?.[channel - 1] ?? 0,
      canauxAllumes: () => [...allumes],
      oublier: () => allumes.clear(),
      arreter,
    };
  } catch (error) {
    await arreter();
    throw error;
  }
}
