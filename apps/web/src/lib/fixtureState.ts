// ─────────────────────────────────────────────────────────────────────────
// fixtureState.ts — couche d'ÉTAT des fixtures au-dessus du DMX brut.
//
// Aujourd'hui une scène stocke des valeurs DMX brutes (univers, canal, valeur).
// Ici une scène stocke un ÉTAT par fixture (niveau, couleur, pan/tilt,
// paramètres) et un rendu le traduit en canaux selon le profil. Deux scènes
// actives se MÉLANGENT par fixture (RGB additif, paramètres au dernier lancé)
// au lieu de s'écraser.
//
// Tout est PUR (aucune API navigateur ni dmxEngine) et testé sous node.
// Branchement à l'interface : étape suivante (non fait ici).
// ─────────────────────────────────────────────────────────────────────────

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

// Ce qu'un look enregistre pour UNE fixture. Tout est optionnel : un champ
// absent n'est pas imposé (la fixture garde ce qu'un autre look ou le défaut lui donne).
export interface FixtureState {
  level?: number;                       // 0–100 (intensité maître de la fixture)
  color?: Rgb;                          // 0–255 par canal
  wheelColor?: Rgb;                     // couleur de référence pour une roue (look dominant)
  pan?: number;                         // 0–65535 (16 bits)
  tilt?: number;                        // 0–65535 (16 bits)
  params?: Record<string, number>;      // type de canal → 0–255 (strobe, zoom, gobo…)
  raw?: Record<number, number>;         // n° de canal du MODE (1-based) → 0–255, prioritaire sur tout
}

export interface WheelSlot {
  name?: string;
  color?: string;                       // "#rrggbb"
  dmx: number;                          // valeur DMX du slot
}

export interface Calibration {
  colorWheel?: WheelSlot[];
  panMin?: number; panMax?: number;     // 16 bits
  tiltMin?: number; tiltMax?: number;
  panInvert?: boolean;
  tiltInvert?: boolean;
  panTiltSwap?: boolean;
}

// Forme minimale d'une fixture patchée (compatible PatchedFixture).
export interface RenderFixture {
  universe?: number;
  startAddress?: number;
  start_address?: number;
  channels: Array<{ channel: number; type: string; defaultVal?: number }>;
  calibration?: Calibration;
}

export interface ChannelWrite {
  universe: number;
  channel: number;   // adresse DMX ABSOLUE (1–512)
  value: number;     // 0–255
}

const INTENSITY_TYPES = ["dimmer", "intensity"];
const PAN_TILT_MAX = 65535;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function byte(value: number) {
  return Math.round(clamp(Number.isFinite(value) ? value : 0, 0, 255));
}

function hexToRgb(hex: string | undefined): Rgb | null {
  if (!hex) return null;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function hueOf({ r, g, b }: Rgb): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

function hueDistance(a: number, b: number) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Slot de roue le plus proche en teinte. Noir = null (la roue ne bouge pas).
// Un slot blanc/gris (sans teinte) n'est choisi que pour un blanc.
export function nearestWheelSlot(slots: WheelSlot[] | undefined, color: Rgb): WheelSlot | null {
  if (!slots || slots.length === 0) return null;
  const max = Math.max(color.r, color.g, color.b);
  if (max < 24) return null;
  const sat = max === 0 ? 0 : (max - Math.min(color.r, color.g, color.b)) / max;
  const isWhite = sat < 0.15;

  let best: WheelSlot | null = null;
  let bestScore = Infinity;
  for (const slot of slots) {
    const rgb = hexToRgb(slot.color);
    if (!rgb) continue;
    const slotMax = Math.max(rgb.r, rgb.g, rgb.b);
    const slotSat = slotMax === 0 ? 0 : (slotMax - Math.min(rgb.r, rgb.g, rgb.b)) / slotMax;
    const slotIsWhite = slotSat < 0.15;
    let score: number;
    if (isWhite) score = slotIsWhite ? 0 : 1000 + slotSat * 100;
    else if (slotIsWhite) score = 500;
    else score = hueDistance(hueOf(color), hueOf(rgb));
    if (score < bestScore) { bestScore = score; best = slot; }
  }
  return best;
}

function channelOf(fixture: RenderFixture, type: string) {
  return fixture.channels.find((c) => c.type === type);
}

function absoluteAddress(fixture: RenderFixture, offset: number) {
  const start = fixture.startAddress ?? fixture.start_address ?? 1;
  return start + offset - 1;
}

// Position 16 bits calibrée (limites, inversion).
function calibratedPosition(position: number, min: number | undefined, max: number | undefined, invert: boolean | undefined) {
  const lo = clamp(min ?? 0, 0, PAN_TILT_MAX);
  const hi = clamp(max ?? PAN_TILT_MAX, lo, PAN_TILT_MAX);
  const p = clamp(position, 0, PAN_TILT_MAX);
  const oriented = invert ? PAN_TILT_MAX - p : p;
  return clamp(oriented, lo, hi);
}

// Rend l'état d'UNE fixture en écritures DMX. Ordre (comme le moteur de référence) :
//   défauts → dimmer/couleur → extraction du blanc → pan/tilt → roue → paramètres → raw.
// Un canal non mentionné par l'état garde sa valeur par défaut de profil.
export function renderFixture(fixture: RenderFixture, state: FixtureState): ChannelWrite[] {
  const universe = fixture.universe ?? 1;
  const values = new Map<number, number>(); // offset de canal (1-based) → valeur

  for (const ch of fixture.channels) values.set(ch.channel, byte(ch.defaultVal ?? 0));
  const set = (type: string, value: number) => {
    const ch = channelOf(fixture, type);
    if (ch) values.set(ch.channel, byte(value));
  };

  // 1. Dimmer et couleur
  const hasDimmer = INTENSITY_TYPES.some((t) => channelOf(fixture, t));
  const level = clamp(state.level ?? (state.color ? 100 : 0), 0, 100);
  if (state.color || state.level !== undefined) {
    if (hasDimmer) {
      for (const t of INTENSITY_TYPES) if (channelOf(fixture, t)) set(t, (level / 100) * 255);
    }
    // Sans couleur imposée on ne touche pas au RVB : un niveau seul ne doit pas
    // allumer une fixture RVB en blanc.
    if (state.color) {
      let { r, g, b } = state.color;
      if (!hasDimmer) {
        const k = level / 100;
        r *= k; g *= k; b *= k;
      }
      // 2. Extraction du blanc : la part commune à R,V,B passe sur le canal blanc.
      if (channelOf(fixture, "white") && state.params?.white === undefined) {
        const w = Math.min(r, g, b);
        set("white", w);
        r -= w; g -= w; b -= w;
      }
      set("red", r); set("green", g); set("blue", b);
    }
  }

  // 3. Pan / tilt (16 bits, calibration)
  const cal = fixture.calibration;
  let pan = state.pan, tilt = state.tilt;
  if (cal?.panTiltSwap && pan !== undefined && tilt !== undefined) [pan, tilt] = [tilt, pan];
  const writeAxis = (coarse: string, fine: string, position: number | undefined, min?: number, max?: number, invert?: boolean) => {
    if (position === undefined) return;
    const p = Math.round(calibratedPosition(position, min, max, invert));
    set(coarse, p >> 8);
    set(fine, p & 0xff);
  };
  writeAxis("pan", "pan_fine", pan, cal?.panMin, cal?.panMax, cal?.panInvert);
  writeAxis("tilt", "tilt_fine", tilt, cal?.tiltMin, cal?.tiltMax, cal?.tiltInvert);

  // 4. Roue de couleurs : slot le plus proche de la couleur de référence
  const wheel = channelOf(fixture, "color_wheel");
  if (wheel && state.params?.color_wheel === undefined) {
    const ref = state.wheelColor ?? state.color;
    const slot = ref ? nearestWheelSlot(cal?.colorWheel, ref) : null;
    if (slot) values.set(wheel.channel, byte(slot.dmx));
  }

  // 5. Paramètres typés (strobe, zoom, gobo…) : valeur imposée telle quelle
  for (const [type, value] of Object.entries(state.params ?? {})) set(type, value);

  // 6. Surcharges brutes par canal : priorité maximale
  for (const [offset, value] of Object.entries(state.raw ?? {})) {
    const n = Number(offset);
    if (values.has(n)) values.set(n, byte(value));
  }

  return fixture.channels.map((ch) => ({
    universe,
    channel: absoluteAddress(fixture, ch.channel),
    value: values.get(ch.channel) ?? 0,
  }));
}

// ─── Mélange de plusieurs looks actifs ───────────────────────────────────
export interface MixLayer {
  id: string | number;
  weight: number;                       // 0–1 : fader du look
  launchedAt: number;                   // ordre de lancement (plus grand = plus récent)
  states: Record<string, FixtureState>; // par id de fixture
}

// Combine les looks actifs en UN état par fixture :
//  - couleur : additive pondérée niveau×fader ; normalisée pour que le canal max
//    vaille 255, l'intensité portant le reste (rouge + bleu = rose) ;
//  - pan/tilt/paramètres/raw : « dernier lancé gagne » (LTP) champ par champ ;
//  - roue : couleur du look dominant (le plus fort niveau effectif).
export function mixLayers(layers: MixLayer[]): Record<string, FixtureState> {
  const ordered = [...layers].sort((a, b) => a.launchedAt - b.launchedAt);
  const ids = new Set<string>();
  for (const layer of ordered) Object.keys(layer.states).forEach((id) => ids.add(id));

  const out: Record<string, FixtureState> = {};
  for (const id of ids) {
    const sum = { r: 0, g: 0, b: 0 };
    let hasColor = false;
    let levelOnly = 0;
    let dominant: { eff: number; color: Rgb } | null = null;
    const result: FixtureState = {};

    for (const layer of ordered) {
      const st = layer.states[id];
      if (!st) continue;
      const weight = clamp(layer.weight, 0, 1);
      const eff = (clamp(st.level ?? 100, 0, 100) / 100) * weight;
      if (eff <= 0) continue;

      if (st.color) {
        hasColor = true;
        sum.r += st.color.r * eff; sum.g += st.color.g * eff; sum.b += st.color.b * eff;
        if (!dominant || eff >= dominant.eff) dominant = { eff, color: st.color };
      } else {
        levelOnly = Math.max(levelOnly, eff * 100);
      }

      // LTP : on parcourt du plus ancien au plus récent, le dernier écrase
      if (st.pan !== undefined) result.pan = st.pan;
      if (st.tilt !== undefined) result.tilt = st.tilt;
      if (st.params) result.params = { ...(result.params ?? {}), ...st.params };
      if (st.raw) result.raw = { ...(result.raw ?? {}), ...st.raw };
    }

    if (hasColor) {
      const max = Math.max(sum.r, sum.g, sum.b);
      if (max > 0) {
        const k = 255 / max;
        result.color = { r: sum.r * k, g: sum.g * k, b: sum.b * k };
        result.level = clamp((max / 255) * 100, 0, 100);
        if (dominant) result.wheelColor = dominant.color;
      }
    } else if (levelOnly > 0) {
      result.level = clamp(levelOnly, 0, 100);
    }
    out[id] = result;
  }
  return out;
}
