// ─────────────────────────────────────────────────────────────────────────
// lookColor.ts — couleur réelle d'un look, pour l'afficher sur sa carte.
// Fonction pure : on lit les canaux rouge/vert/bleu (et gradateur) enregistrés dans le look.
// ─────────────────────────────────────────────────────────────────────────

export interface LookColorFixture {
  universe?: number;
  start_address?: number;
  startAddress?: number;
  channels?: Array<{ channel: number; type: string }>;
}

export interface LookColorPad {
  dmxValues?: Record<number, number>;
  dmxCommands?: Array<{ universe: number; channel: number; value: number }>;
}

/** Valeur enregistrée dans le look pour un canal absolu (univers 1 : dmxValues, sinon dmxCommands). */
function padValue(pad: LookColorPad, universe: number, channel: number): number {
  if (universe === 1 && pad.dmxValues && channel in pad.dmxValues) return Number(pad.dmxValues[channel]) || 0;
  const command = pad.dmxCommands?.find((c) => c.universe === universe && c.channel === channel);
  return command ? Number(command.value) || 0 : 0;
}

/**
 * Moyenne des couleurs RVB des projecteurs allumés dans le look, en « rgb(r, g, b) ».
 * Renvoie null si aucun projecteur RVB n'émet de couleur (le look reste alors sur sa couleur par défaut).
 */
export function lookColor(pad: LookColorPad, fixtures: LookColorFixture[]): string | null {
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (const fixture of fixtures) {
    const channels = fixture.channels ?? [];
    const universe = fixture.universe ?? 1;
    const start = fixture.start_address || fixture.startAddress || 1;
    const read = (types: string[]): number | null => {
      const found = channels.find((c) => types.includes(c.type));
      return found ? padValue(pad, universe, start + found.channel - 1) : null;
    };

    const red = read(["red"]);
    const green = read(["green"]);
    const blue = read(["blue"]);
    if (red === null && green === null && blue === null) continue;

    const dimmer = read(["dimmer", "intensity"]);
    const level = dimmer === null ? 1 : dimmer / 255;
    const cr = (red ?? 0) * level;
    const cg = (green ?? 0) * level;
    const cb = (blue ?? 0) * level;
    if (cr + cg + cb <= 0) continue;

    r += cr;
    g += cg;
    b += cb;
    count += 1;
  }

  if (count === 0) return null;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v / count)));
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}
