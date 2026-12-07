// ─────────────────────────────────────────────────────────────────────────
// lookCapture.ts — « Enregistrer le look » : photographie la lumière actuelle.
// Fonction pure (la lecture des canaux est injectée) : testable sous node.
//
// On enregistre TOUS les canaux des projecteurs patchés, zéros compris : ainsi un look
// décrit l'état complet de ces projecteurs, et rejouer un look éteint ce qu'il ne montre pas.
// Format identique aux pads existants : `dmxValues` (univers 1) + `dmxCommands` (autres univers).
// ─────────────────────────────────────────────────────────────────────────

export interface CapturableFixture {
  universe?: number;
  start_address?: number;
  startAddress?: number;
  total_channels?: number;
  totalChannels?: number;
}

export interface CapturedLook {
  dmxValues: Record<number, number>;
  dmxCommands: Array<{ universe: number; channel: number; value: number }>;
  /** Nombre de canaux enregistrés. */
  channelCount: number;
  /** Nombre de canaux qui émettent de la lumière (valeur > 0). */
  activeCount: number;
}

export function captureLook(
  fixtures: CapturableFixture[],
  readChannel: (universe: number, channel: number) => number,
): CapturedLook {
  const dmxValues: Record<number, number> = {};
  const dmxCommands: CapturedLook["dmxCommands"] = [];
  const seen = new Set<string>();
  let activeCount = 0;

  for (const fixture of fixtures) {
    const universe = fixture.universe ?? 1;
    const start = fixture.start_address || fixture.startAddress || 1;
    const total = fixture.total_channels || fixture.totalChannels || 0;
    for (let i = 0; i < total; i += 1) {
      const channel = start + i;
      if (channel < 1 || channel > 512) continue;
      const key = `${universe}:${channel}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const raw = Number(readChannel(universe, channel));
      const value = Math.max(0, Math.min(255, Math.round(Number.isFinite(raw) ? raw : 0)));
      if (value > 0) activeCount += 1;
      if (universe === 1) dmxValues[channel] = value;
      else dmxCommands.push({ universe, channel, value });
    }
  }

  return { dmxValues, dmxCommands, channelCount: seen.size, activeCount };
}
