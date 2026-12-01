import { artNetOutAdapter } from "./artnetOut";
import { pythonOutAdapter } from "./pythonOut";
import { sacnOutAdapter } from "./sacnOut";
import { usbDmxOutAdapter } from "./usbDmxOut";

// ============================================================
// Registre des sorties DMX. Chaque sortie déclare les univers qu'elle sert ;
// le routeur (dmxRouter) écrit par univers via writeUniverse().
// ============================================================

export type OutputId = "python" | "artNet" | "usbDmx" | "sacn";

export interface OutputHealthReport {
  ready: boolean;
  message?: string;
}

export interface OutputAdapter {
  readonly id: OutputId;
  /** Univers servis, ou "all" pour une sortie qui accepte tous les univers. */
  universes(): number[] | "all";
  /** Écrit un univers. `changed` = indices (0-based) des canaux modifiés, si connus. */
  write(universe: number, buffer: Uint8Array, changed?: readonly number[]): void;
  health(): OutputHealthReport;
}

export interface OutputWriteResult {
  id: OutputId;
  ok: boolean;
  error?: unknown;
}

export interface WriteUniverseOptions {
  changed?: readonly number[];
  enabled?: (id: OutputId) => boolean;
}

export class OutputRegistry {
  private readonly adapters = new Map<OutputId, OutputAdapter>();

  register(adapter: OutputAdapter): void {
    if (this.adapters.has(adapter.id)) {
      throw new Error(`Sortie ${adapter.id} déjà enregistrée`);
    }
    this.adapters.set(adapter.id, adapter);
  }

  get(id: OutputId): OutputAdapter | undefined {
    return this.adapters.get(id);
  }

  ids(): OutputId[] {
    return [...this.adapters.keys()];
  }

  /** Adaptateurs qui servent cet univers, dans l'ordre d'enregistrement. */
  adaptersFor(universe: number): OutputAdapter[] {
    return [...this.adapters.values()].filter((adapter) => {
      const served = adapter.universes();
      return served === "all" || served.includes(universe);
    });
  }

  /**
   * Écrit un univers sur chaque sortie concernée et activée. Une erreur d'une sortie
   * est isolée : elle n'empêche pas les autres (résultat `ok: false` pour elle).
   */
  writeUniverse(universe: number, buffer: Uint8Array, options: WriteUniverseOptions = {}): OutputWriteResult[] {
    const results: OutputWriteResult[] = [];
    for (const adapter of this.adaptersFor(universe)) {
      if (options.enabled && !options.enabled(adapter.id)) continue;
      try {
        adapter.write(universe, buffer, options.changed);
        results.push({ id: adapter.id, ok: true });
      } catch (error) {
        results.push({ id: adapter.id, ok: false, error });
      }
    }
    return results;
  }
}

export const outputRegistry = new OutputRegistry();
outputRegistry.register(pythonOutAdapter);
outputRegistry.register(artNetOutAdapter);
outputRegistry.register(usbDmxOutAdapter);
outputRegistry.register(sacnOutAdapter);
