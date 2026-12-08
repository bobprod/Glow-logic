import { SerialPort } from "serialport";

// ================================================================
// Détection du port du boîtier DMX (pont Python)
// ----------------------------------------------------------------
// Règle :
// 1. si le port enregistré (réglage python_dmx_port) est encore présent, on le garde ;
// 2. sinon on prend un adaptateur FTDI / DOREMiDi / ENTTEC branché ;
// 3. sinon on ne sait pas : l'appelant retombe sur son port par défaut.
// Le choix est toujours expliqué (« reason ») pour le journal et le diagnostic.
// ================================================================

export interface SerialPortInfo {
  path: string;
  vendorId?: string;
  manufacturer?: string;
}

export interface DmxPortChoice {
  port: string | null;
  source: "configured" | "detected" | "none";
  reason: string;
}

// VID 0403 = FTDI (puces utilisées par DOREMiDi UTD-10, ENTTEC Open DMX).
const FTDI_VENDOR_ID = "0403";
const FTDI_NAMES = ["ftdi", "doremidi", "enttec"];

export function isDmxAdapter(port: SerialPortInfo): boolean {
  const vendor = (port.vendorId || "").toLowerCase();
  const maker = (port.manufacturer || "").toLowerCase();
  return vendor === FTDI_VENDOR_ID.toLowerCase() || FTDI_NAMES.some((nom) => maker.includes(nom));
}

export function pickDmxPort(ports: SerialPortInfo[], configured = ""): DmxPortChoice {
  const presents = ports.map((p) => p.path);

  if (configured && presents.includes(configured)) {
    return { port: configured, source: "configured", reason: `port enregistré ${configured} présent` };
  }

  const candidats = ports.filter(isDmxAdapter).map((p) => p.path);
  if (candidats.length === 1) {
    const motif = configured
      ? `port enregistré ${configured} absent, adaptateur trouvé`
      : "aucun port enregistré, adaptateur trouvé";
    return { port: candidats[0], source: "detected", reason: `${motif} : ${candidats[0]}` };
  }
  if (candidats.length > 1) {
    return {
      port: candidats[0],
      source: "detected",
      reason: `${candidats.length} adaptateurs trouvés (${candidats.join(", ")}), ${candidats[0]} retenu`,
    };
  }

  return {
    port: null,
    source: "none",
    reason: configured
      ? `port enregistré ${configured} absent et aucun adaptateur DMX branché`
      : "aucun adaptateur DMX branché",
  };
}

// Ports proposés dans l'interface : les adaptateurs DMX s'ils existent, sinon tous les ports
// (l'utilisateur peut quand même choisir à la main un port qui n'est pas reconnu).
export function listDmxPortCandidates(ports: SerialPortInfo[]): SerialPortInfo[] {
  const adaptateurs = ports.filter(isDmxAdapter);
  return adaptateurs.length > 0 ? adaptateurs : ports;
}

export async function detectDmxPort(configured = ""): Promise<DmxPortChoice> {
  const ports = await SerialPort.list();
  return pickDmxPort(
    ports.map((p) => ({ path: p.path, vendorId: p.vendorId, manufacturer: p.manufacturer })),
    configured,
  );
}
