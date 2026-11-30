// ─────────────────────────────────────────────────────────────────────────
// demoRig.ts — rig virtuel de démonstration pour le simulateur 3D (pur, sans réseau ni store).
//
// 12 lyres sur le truss, 6 PAR LED au sol, 2 machines à étincelles et 6 scènes prêtes à jouer.
// Tout est posé à partir du canal 301 de l'univers 1 : aucune collision avec un patch existant
// qui commence aux premières adresses. Les fixtures portent le préfixe « [Démo] » pour pouvoir
// être retirées d'un clic sans toucher au reste du projet.
// ─────────────────────────────────────────────────────────────────────────

export const DEMO_PREFIX = "[Démo]";
export const DEMO_FIRST_ADDRESS = 301;
export const DEMO_UNIVERSE = 1;

export interface DemoChannel {
  channel: number;
  name: string;
  type: string;
  min: number;
  max: number;
}

export type DemoKind = "mover" | "par" | "spark";

export interface DemoFixtureSpec {
  kind: DemoKind;
  name: string;
  modeName: string;
  universe: number;
  startAddress: number;
  channels: DemoChannel[];
  gridPosition: { x: number; y: number; z: number };
  category?: string;
}

export interface DemoPadSpec {
  name: string;
  color: string;
  textColor: string;
  iconName: string;
  dmxValues: Record<number, number>;
}

const ch = (channel: number, name: string, type: string): DemoChannel => ({ channel, name, type, min: 0, max: 255 });

export const MOVER_CHANNELS: DemoChannel[] = [
  ch(1, "Pan", "pan"), ch(2, "Pan Fine", "pan_fine"), ch(3, "Tilt", "tilt"), ch(4, "Tilt Fine", "tilt_fine"),
  ch(5, "Speed", "speed"), ch(6, "Dimmer", "dimmer"), ch(7, "Strobe", "strobe"), ch(8, "Color Wheel", "color_wheel"),
  ch(9, "Gobo", "gobo"), ch(10, "Prism", "prism"), ch(11, "Focus", "focus"), ch(12, "Reset", "reset"),
];

export const PAR_CHANNELS: DemoChannel[] = [
  ch(1, "Dimmer", "dimmer"), ch(2, "Red", "red"), ch(3, "Green", "green"),
  ch(4, "Blue", "blue"), ch(5, "White", "white"), ch(6, "Strobe", "strobe"),
];

export const SPARK_CHANNELS: DemoChannel[] = [ch(1, "Étincelles", "intensity")];

export const MOVER_COUNT = 12;
export const PAR_COUNT = 6;
export const SPARK_COUNT = 2;

// Plan de feu : x/y en % de la scène (50,50 = centre), z = hauteur en mètres.
// Le truss est à 2 m derrière le centre (y ≈ 36 %) et à 5 m de haut.
const TRUSS_Y = 36;
const TRUSS_HEIGHT = 5;
const FLOOR_Y = 71;

export function buildDemoRig(): DemoFixtureSpec[] {
  const rig: DemoFixtureSpec[] = [];
  let address = DEMO_FIRST_ADDRESS;

  for (let i = 0; i < MOVER_COUNT; i++) {
    rig.push({
      kind: "mover",
      name: `${DEMO_PREFIX} Lyre ${i + 1}`,
      modeName: "Beginner Moving Head (12ch)",
      universe: DEMO_UNIVERSE,
      startAddress: address,
      channels: MOVER_CHANNELS,
      gridPosition: { x: 50 + (i - (MOVER_COUNT - 1) / 2) * 5, y: TRUSS_Y, z: TRUSS_HEIGHT },
    });
    address += MOVER_CHANNELS.length;
  }

  for (let i = 0; i < PAR_COUNT; i++) {
    rig.push({
      kind: "par",
      name: `${DEMO_PREFIX} PAR ${i + 1}`,
      modeName: "Simple RGBW Dimmer (6ch)",
      universe: DEMO_UNIVERSE,
      startAddress: address,
      channels: PAR_CHANNELS,
      gridPosition: { x: 50 + (i - (PAR_COUNT - 1) / 2) * 12, y: FLOOR_Y, z: 0.4 },
    });
    address += PAR_CHANNELS.length;
  }

  for (let i = 0; i < SPARK_COUNT; i++) {
    rig.push({
      kind: "spark",
      name: `${DEMO_PREFIX} Étincelles ${i + 1}`,
      modeName: "Machine à étincelles (1ch)",
      universe: DEMO_UNIVERSE,
      startAddress: address,
      channels: SPARK_CHANNELS,
      gridPosition: { x: i === 0 ? 22 : 78, y: 44, z: 0 },
      category: "pyro",
    });
    address += SPARK_CHANNELS.length;
  }

  return rig;
}

export function isDemoFixtureName(name: unknown): boolean {
  return typeof name === "string" && name.startsWith(DEMO_PREFIX);
}

/** Dernier canal utilisé par le rig (pour vérifier qu'il tient dans l'univers). */
export function demoRigLastAddress(rig: DemoFixtureSpec[] = buildDemoRig()): number {
  return rig.reduce((max, f) => Math.max(max, f.startAddress + f.channels.length - 1), 0);
}

// Valeurs de la roue de couleurs reconnues par le simulateur 3D.
const WHEEL = { white: 0, red: 15, orange: 25, cyan: 35, green: 45, yellow: 75, rose: 85, amber: 95, magenta: 105, blue: 125 } as const;

interface Look {
  wheel: number;
  /** Éventail : écart de pan entre deux lyres voisines (en valeurs DMX). */
  fan: number;
  tilt: number;
  par: { r: number; g: number; b: number; w: number };
  sparks?: boolean;
}

function lookValues(look: Look, rig: DemoFixtureSpec[]): Record<number, number> {
  const values: Record<number, number> = {};
  let moverIndex = 0;
  for (const f of rig) {
    const a = f.startAddress;
    if (f.kind === "mover") {
      const centered = moverIndex - (MOVER_COUNT - 1) / 2;
      values[a] = clamp(127 + Math.round(centered * look.fan));
      values[a + 2] = look.tilt;
      values[a + 5] = 255;
      values[a + 6] = 0;
      values[a + 7] = look.wheel;
      moverIndex++;
    } else if (f.kind === "par") {
      values[a] = 255;
      values[a + 1] = look.par.r;
      values[a + 2] = look.par.g;
      values[a + 3] = look.par.b;
      values[a + 4] = look.par.w;
    } else if (f.kind === "spark") {
      values[a] = look.sparks ? 255 : 0;
    }
  }
  return values;
}

function blackout(rig: DemoFixtureSpec[]): Record<number, number> {
  const values: Record<number, number> = {};
  for (const f of rig) {
    if (f.kind === "mover") values[f.startAddress + 5] = 0;
    else if (f.kind === "par") values[f.startAddress] = 0;
    else values[f.startAddress] = 0;
  }
  return values;
}

const clamp = (v: number) => Math.max(0, Math.min(255, v));

export function buildDemoPads(rig: DemoFixtureSpec[] = buildDemoRig()): DemoPadSpec[] {
  const pad = (name: string, color: string, textColor: string, iconName: string, dmxValues: Record<number, number>): DemoPadSpec => ({
    name: `${DEMO_PREFIX} ${name}`, color, textColor, iconName, dmxValues,
  });
  return [
    pad("Ambre", "bg-amber-500", "text-amber-400", "Flame", lookValues({ wheel: WHEEL.amber, fan: 5, tilt: 140, par: { r: 255, g: 140, b: 0, w: 0 } }, rig)),
    pad("Cyan", "bg-cyan-500", "text-cyan-400", "Droplets", lookValues({ wheel: WHEEL.cyan, fan: 8, tilt: 150, par: { r: 0, g: 200, b: 255, w: 0 } }, rig)),
    pad("Magenta", "bg-fuchsia-500", "text-fuchsia-400", "Zap", lookValues({ wheel: WHEEL.magenta, fan: 11, tilt: 135, par: { r: 255, g: 0, b: 200, w: 0 } }, rig)),
    pad("Éventail blanc", "bg-white", "text-slate-800", "Activity", lookValues({ wheel: WHEEL.white, fan: 20, tilt: 165, par: { r: 255, g: 255, b: 255, w: 255 } }, rig)),
    pad("Étincelles", "bg-orange-500", "text-orange-400", "Sparkles", lookValues({ wheel: WHEEL.orange, fan: 4, tilt: 128, par: { r: 255, g: 90, b: 0, w: 0 }, sparks: true }, rig)),
    pad("Noir", "bg-slate-700", "text-slate-400", "Moon", blackout(rig)),
  ];
}
