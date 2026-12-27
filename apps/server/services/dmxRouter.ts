import { usbDmx } from "./usbDmx";
import { pythonDmx } from "./pythonDmx";
import { outputHealth } from "./outputHealth";
import { getFixtures, getSetting, setSetting, type FixtureListing } from "./database";
import { getSafetyState } from "./safetyGate";
import { addSupportLog } from "./supportLog";
import { parsePatch, serializePatch, resolvePatch, type PatchMap } from "./patchTable";
import { outputRegistry, type OutputId } from "../core/outputs/registry";
import { resolveSerialExclusion, type SerialExclusionResult } from "../core/outputs/serialPolicy";

const DMX_CHANNELS = 512;
const FLUSH_INTERVAL_MS = 25; // ~40 Hz central batching clock.

interface OutputConfig {
  artNet: boolean;
  usbDmx: boolean;
  python: boolean;
  sacn: boolean;
}

class DmxRouter {
  private config: OutputConfig = { artNet: true, usbDmx: false, python: false, sacn: false };
  private universes = new Map<number, Uint8Array>();
  private pendingUniverses = new Map<number, Uint8Array>();
  private dirtyChannels = new Map<number, Set<number>>();
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private dangerousChannelCache: { expiresAt: number; channels: Set<string> } = { expiresAt: 0, channels: new Set() };
  private lastDangerousClampLogAt = 0;
  private patchMap: PatchMap = new Map();

  constructor() {
    usbDmx.setExternalFlush?.(true);
    this.startFlushLoop();
  }

  loadConfig() {
    this.config.artNet = true;
    // Bridge Python et USB direct partagent le port série : un seul émetteur (S1).
    const resolved = resolveSerialExclusion(
      { python: false, usbDmx: false },
      { python: pythonDmx.getStatus().ready, usbDmx: usbDmx.getStatus().connected },
    );
    this.config.python = resolved.python;
    this.config.usbDmx = resolved.usbDmx;
    this.config.sacn = getSetting("sacn_enabled") === "true";
    this.logSerialExclusion(resolved);
    this.setPatchFromSetting();
    outputHealth.reportConfigChange();
  }

  // ── Patch table (re-patch logique→physique, univers 1 uniquement) ──
  // Table vide / canal non patché => 1:1 (comportement actuel inchangé).
  private setPatchFromSetting() {
    try {
      const spec = getSetting("patch_table");
      this.patchMap = spec ? parsePatch(spec) : new Map();
    } catch (err) {
      this.patchMap = new Map();
      addSupportLog("DMX", "Erreur chargement patch_table", "warning", { error: String(err) });
    }
  }

  setPatch(spec: string): void {
    this.patchMap = parsePatch(spec);
    setSetting("patch_table", spec);
  }

  getPatchSpec(): string {
    return serializePatch(this.patchMap);
  }

  setOutputs(outputs: Partial<OutputConfig>) {
    // Le corps vient du réseau : on ignore les clés inconnues (ex. `qlcOsc` d'un ancien
    // onglet resté ouvert) et les valeurs non booléennes.
    const next: Partial<OutputConfig> = {};
    for (const id of Object.keys(this.config) as OutputId[]) {
      const value = (outputs as Record<string, unknown> | null | undefined)?.[id];
      if (typeof value === "boolean") next[id] = value;
    }
    // Bridge Python et USB DMX direct partagent le port série : activer l'un coupe l'autre (S1).
    const resolved = resolveSerialExclusion(
      { python: this.config.python, usbDmx: this.config.usbDmx },
      { python: next.python, usbDmx: next.usbDmx },
    );
    this.config = { ...this.config, ...next, python: resolved.python, usbDmx: resolved.usbDmx };
    this.logSerialExclusion(resolved);
    outputHealth.reportConfigChange();
  }

  // Trace la sortie coupée par la règle « un seul émetteur série ».
  private logSerialExclusion(resolved: SerialExclusionResult) {
    if (!resolved.disabled) return;
    const removed = resolved.disabled === "python" ? "Bridge Python" : "USB DMX direct";
    const kept = resolved.disabled === "python" ? "USB DMX direct" : "Bridge Python";
    addSupportLog("DMX", `${removed} désactivé : ${kept} utilise déjà le port série (un seul émetteur à la fois).`, "warning", {
      disabled: resolved.disabled,
    });
  }

  getOutputs(): OutputConfig {
    return { ...this.config };
  }

  getLiveUniverse(universe: number): Record<number, number> {
    const buffer = this.universes.get(universe);
    const channels: Record<number, number> = {};
    if (!buffer) return channels;
    for (let index = 0; index < buffer.length; index += 1) {
      const value = buffer[index];
      if (value > 0) channels[index + 1] = value;
    }
    return channels;
  }

  private startFlushLoop() {
    if (this.flushTimer) return;
    this.flushTimer = setInterval(() => {
      this.flushDirtyUniverses();
    }, FLUSH_INTERVAL_MS);
    this.flushTimer.unref?.();
  }

  private getUniverseBuffer(universe: number) {
    let buffer = this.universes.get(universe);
    if (!buffer) {
      buffer = new Uint8Array(DMX_CHANNELS);
      this.universes.set(universe, buffer);
    }
    return buffer;
  }

  private getPendingUniverse(universe: number) {
    let pending = this.pendingUniverses.get(universe);
    if (!pending) {
      pending = new Uint8Array(this.getUniverseBuffer(universe));
      this.pendingUniverses.set(universe, pending);
    }
    return pending;
  }

  private markDirty(universe: number, channelIndex: number) {
    let channels = this.dirtyChannels.get(universe);
    if (!channels) {
      channels = new Set<number>();
      this.dirtyChannels.set(universe, channels);
    }
    channels.add(channelIndex);
  }

  private isDangerousFixture(fixture: FixtureListing) {
    const fixtureText = `${fixture.name || ""} ${fixture.manufacturer || ""}`.toLowerCase();
    if (/\b(laser|pyro|flame|firework)\b/.test(fixtureText)) return true;
    return fixture.channels.some((channel) => {
      const channelText = `${channel.type || ""} ${channel.function || ""} ${channel.notes || ""}`.toLowerCase();
      return /\b(laser|pyro|flame|firework)\b/.test(channelText);
    });
  }

  private getDangerousChannels() {
    const now = Date.now();
    if (this.dangerousChannelCache.expiresAt > now) return this.dangerousChannelCache.channels;
    const channels = new Set<string>();
    for (const fixture of getFixtures()) {
      if (!fixture.patched || !this.isDangerousFixture(fixture)) continue;
      const start = fixture.start_address || 1;
      const total = Math.max(
        Number(fixture.total_channels || 0),
        ...fixture.channels.map((channel) => Number(channel.channel || 0)),
      );
      for (let offset = 0; offset < total; offset += 1) {
        channels.add(`${fixture.universe}:${start + offset}`);
      }
    }
    this.dangerousChannelCache = { expiresAt: now + 1000, channels };
    return channels;
  }

  /** Le patch vient de changer : les canaux dangereux sont relus tout de suite, sans attendre la fin du cache. */
  refreshDangerousChannels() {
    this.dangerousChannelCache.expiresAt = 0;
  }

  private enforceDangerousChannel(universe: number, channel: number, value: number) {
    if (getSafetyState().dangerousPhysicalOutputsEnabled) return value;
    if (!this.getDangerousChannels().has(`${universe}:${channel}`)) return value;
    const now = Date.now();
    if (value > 0 && now - this.lastDangerousClampLogAt > 5000) {
      this.lastDangerousClampLogAt = now;
      addSupportLog("SAFETY", "DMX dangereux clamp a 0 par le routeur", "warning", {
        universe,
        channel,
        requestedValue: value,
      });
    }
    return 0;
  }

  // Application sur un canal PHYSIQUE : clamp + securite (canal physique) + buffer + dirty.
  private applyPhysical(universe: number, physChannel: number, value: number) {
    const safeChannel = Math.max(1, Math.min(DMX_CHANNELS, Math.round(physChannel)));
    const clampedValue = this.enforceDangerousChannel(
      universe,
      safeChannel,
      Math.max(0, Math.min(255, Math.round(value))),
    );

    const channelIndex = safeChannel - 1;
    const pending = this.getPendingUniverse(universe);
    pending[channelIndex] = clampedValue;
    this.markDirty(universe, channelIndex);
  }

  setChannel(universe: number, channel: number, value: number) {
    const safeUniverse = Math.max(1, Math.round(universe));
    const safeChannel = Math.max(1, Math.min(DMX_CHANNELS, Math.round(channel)));

    // Univers 1 + table non vide => remap logique -> physique(s) (la securite s'applique
    // sur chaque canal PHYSIQUE). Sinon (autre univers OU table vide) => 1:1 inchange.
    if (safeUniverse === 1 && this.patchMap.size > 0) {
      const physChannels = resolvePatch(this.patchMap, safeChannel);
      for (const physChannel of physChannels) {
        this.applyPhysical(1, physChannel, value);
      }
      return;
    }

    this.applyPhysical(safeUniverse, safeChannel, value);
  }

  private flushDirtyUniverses() {
    if (this.dirtyChannels.size === 0) return;
    const dirty = new Map(this.dirtyChannels);
    this.dirtyChannels.clear();

    for (const [universe, channelIndexes] of dirty) {
      const pending = this.pendingUniverses.get(universe);
      if (!pending) continue;
      const committed = this.getUniverseBuffer(universe);
      const changedChannels = [...channelIndexes].filter((channelIndex) => pending[channelIndex] !== committed[channelIndex]);
      if (changedChannels.length === 0) continue;

      for (const channelIndex of changedChannels) {
        committed[channelIndex] = pending[channelIndex];
      }

      // Écriture par le registre : chaque sortie activée et concernée par l'univers.
      // Art-Net / sACN reçoivent un seul paquet par univers dirty et par frame (anti-flood).
      // Le bridge Python et l'USB ne gèrent que leur univers et reçoivent les canaux modifiés.
      const results = outputRegistry.writeUniverse(universe, committed, {
        changed: changedChannels,
        enabled: (id) => this.config[id] === true,
      });
      for (const result of results) {
        if (result.ok) outputHealth.reportOk(result.id);
        else outputHealth.reportError(result.id, result.error);
      }
    }
  }

  flushNow() {
    this.flushDirtyUniverses();
  }

  setRGB(
    universe: number,
    rCh: number,
    gCh: number,
    bCh: number,
    r: number,
    g: number,
    b: number,
  ) {
    this.setChannel(universe, rCh, r);
    this.setChannel(universe, gCh, g);
    this.setChannel(universe, bCh, b);
  }

  setUniverse(universe: number, values: number[]) {
    for (let i = 0; i < Math.min(values.length, DMX_CHANNELS); i += 1) {
      this.setChannel(universe, i + 1, values[i]);
    }
  }
}

export const dmxRouter = new DmxRouter();