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
export interface RenderOptions {
  // true : ne renvoie QUE les canaux que l'état décrit (ni défauts, ni canaux non
  // mentionnés). C'est le mode d'une scène qui « suit » la console : un canal qu'elle
  // ne cite pas garde sa valeur courante (ex. le pan d'une lyre).
  touchedOnly?: boolean;
}

export function renderFixture(fixture: RenderFixture, state: FixtureState, options: RenderOptions = {}): ChannelWrite[] {
  const universe = fixture.universe ?? 1;
  const values = new Map<number, number>(); // offset de canal (1-based) → valeur
  const touched = new Set<number>();

  for (const ch of fixture.channels) values.set(ch.channel, byte(ch.defaultVal ?? 0));
  const put = (offset: number, value: number) => {
    values.set(offset, byte(value));
    touched.add(offset);
  };
  const set = (type: string, value: number) => {
    const ch = channelOf(fixture, type);
    if (ch) put(ch.channel, value);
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
      // Tous les canaux blancs (COB chaud + froid, etc.) : sinon les blancs non écrits gardent
      // une valeur précédente et un bleu sort avec du blanc chaud en plus.
      const whiteChannels = fixture.channels.filter((c) => c.type === "white");
      if (whiteChannels.length && state.params?.white === undefined) {
        const w = Math.min(r, g, b);
        for (const ch of whiteChannels) put(ch.channel, w);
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
    if (slot) put(wheel.channel, slot.dmx);
  }

  // 5. Paramètres typés (strobe, zoom, gobo…) : valeur imposée telle quelle
  for (const [type, value] of Object.entries(state.params ?? {})) set(type, value);

  // 6. Surcharges brutes par canal : priorité maximale
  for (const [offset, value] of Object.entries(state.raw ?? {})) {
    const n = Number(offset);
    if (values.has(n)) put(n, value);
  }

  return fixture.channels
    .filter((ch) => !options.touchedOnly || touched.has(ch.channel))
    .map((ch) => ({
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
    }
    // Un look qui ne règle que l'intensité (sans couleur) compte aussi : le niveau final est le
    // plus haut des deux (HTP), il ne doit pas disparaître parce qu'un autre look apporte une couleur.
    if (levelOnly > 0) {
      result.level = Math.max(result.level ?? 0, clamp(levelOnly, 0, 100));
    }
    out[id] = result;
  }
  return out;
}

// ─── Conversion d'une scène BRUTE vers des états par fixture ─────────────
// Une scène existante stocke des valeurs DMX absolues. Cette conversion les
// rattache aux fixtures patchées pour que le moteur d'état puisse les mélanger.
//
// Garantie : renderFixture(état, { touchedOnly: true }) réécrit EXACTEMENT les
// mêmes valeurs sur les canaux que la scène citait. Pour l'assurer, un groupe
// n'est converti en sémantique (niveau, couleur, pan 16 bits…) que si la scène le
// décrit en entier ; sinon ses canaux restent en `raw`, donc inchangés.

export interface RawWrite {
  universe: number;
  channel: number; // adresse absolue
  value: number;
  // D'où vient l'écriture dans la scène d'origine : `dmxValues` (univers 1 implicite) ou
  // `dmxCommands`. Sans effet sur la conversion ; sert à la coupure historique d'une scène.
  origin?: "values" | "command";
}

export interface KeyedFixture extends RenderFixture {
  key: string;     // identifiant stable de la fixture (nodeId ou id)
}

export interface ConvertedScene {
  states: Record<string, FixtureState>;
  unmapped: RawWrite[]; // écritures qui ne tombent sur aucune fixture patchée
}

const COLOR_TYPES = ["red", "green", "blue"];
// Types rendus comme paramètres typés : le rendu n'adresse que le PREMIER canal
// d'un type donné, un second canal du même type doit rester en raw.
const PARAM_SKIP = new Set([...INTENSITY_TYPES, ...COLOR_TYPES, "white", "pan", "pan_fine", "tilt", "tilt_fine", "color_wheel"]);

function firstOfType(fixture: RenderFixture, type: string) {
  return fixture.channels.find((c) => c.type === type);
}

function countOfType(fixture: RenderFixture, types: string[]) {
  return fixture.channels.filter((c) => types.includes(c.type)).length;
}

export function rawToFixtureStates(writes: RawWrite[], fixtures: KeyedFixture[]): ConvertedScene {
  const states: Record<string, FixtureState> = {};
  const unmapped: RawWrite[] = [];

  // offset (1-based dans le mode) → valeur, par fixture
  const perFixture = new Map<string, { fixture: KeyedFixture; values: Map<number, number> }>();
  for (const w of writes) {
    let mapped = false;
    for (const fixture of fixtures) {
      if ((fixture.universe ?? 1) !== w.universe) continue;
      const start = fixture.startAddress ?? fixture.start_address ?? 1;
      const channel = fixture.channels.find((c) => start + c.channel - 1 === w.channel);
      if (!channel) continue;
      mapped = true;
      let entry = perFixture.get(fixture.key);
      if (!entry) { entry = { fixture, values: new Map() }; perFixture.set(fixture.key, entry); }
      entry.values.set(channel.channel, byte(w.value));
    }
    if (!mapped) unmapped.push(w);
  }

  for (const [key, { fixture, values }] of perFixture) {
    const state: FixtureState = {};
    const raw: Record<number, number> = {};
    const used = new Set<number>();
    const take = (type: string) => {
      const ch = firstOfType(fixture, type);
      return ch && values.has(ch.channel) ? { offset: ch.channel, value: values.get(ch.channel)! } : null;
    };
    const markUsed = (...offsets: number[]) => offsets.forEach((o) => used.add(o));

    // Intensité : un seul canal d'intensité, sinon raw (le rendu écrit tous les canaux d'intensité à l'identique)
    const hasDimmer = countOfType(fixture, INTENSITY_TYPES) > 0;
    const dimmerCh = fixture.channels.find((c) => INTENSITY_TYPES.includes(c.type));
    let levelSet = false;
    if (dimmerCh && countOfType(fixture, INTENSITY_TYPES) === 1 && values.has(dimmerCh.channel)) {
      state.level = (values.get(dimmerCh.channel)! / 255) * 100;
      markUsed(dimmerCh.channel);
      levelSet = true;
    }

    // Couleur : R,V,B (+ blanc si la fixture en a un) tous cités ; si la fixture a un dimmer,
    // il doit l'être aussi (sinon le rendu forcerait le dimmer à 100 %).
    const r = take("red"), g = take("green"), b = take("blue"), w = take("white");
    const hasWhite = Boolean(firstOfType(fixture, "white"));
    const colorComplete = Boolean(r && g && b) && (!hasWhite || Boolean(w)) && (!hasDimmer || levelSet);
    if (colorComplete && r && g && b) {
      state.color = { r: r.value, g: g.value, b: b.value };
      markUsed(r.offset, g.offset, b.offset);
      if (hasWhite && w) {
        state.params = { ...(state.params ?? {}), white: w.value };
        markUsed(w.offset);
      }
    }

    // Pan / tilt : 16 bits seulement si le fin (quand il existe) est cité aussi
    for (const axis of ["pan", "tilt"] as const) {
      const coarse = take(axis);
      const fineExists = Boolean(firstOfType(fixture, `${axis}_fine`));
      const fine = take(`${axis}_fine`);
      if (coarse && (!fineExists || fine)) {
        state[axis] = joinPosition(coarse.value, fine ? fine.value : undefined, fineExists);
        markUsed(coarse.offset);
        if (fine) markUsed(fine.offset);
      }
    }

    // Roue de couleurs : valeur explicite (le rendu ne la dérive pas si elle est donnée)
    const wheel = take("color_wheel");
    if (wheel && firstOfType(fixture, "color_wheel")) {
      state.params = { ...(state.params ?? {}), color_wheel: wheel.value };
      markUsed(wheel.offset);
    }

    // Autres paramètres typés (strobe, zoom, gobo…) : premier canal du type seulement
    for (const ch of fixture.channels) {
      if (!values.has(ch.channel) || used.has(ch.channel) || PARAM_SKIP.has(ch.type)) continue;
      if (firstOfType(fixture, ch.type)?.channel !== ch.channel) continue;
      state.params = { ...(state.params ?? {}), [ch.type]: values.get(ch.channel)! };
      markUsed(ch.channel);
    }

    // Tout le reste (groupes incomplets, types inconnus, canaux en double) : raw, valeur exacte
    for (const [offset, value] of values) {
      if (!used.has(offset)) raw[offset] = value;
    }
    if (Object.keys(raw).length > 0) state.raw = raw;
    states[key] = state;
  }
  return { states, unmapped };
}

// Recompose une position 16 bits depuis octets grossier/fin (fin absent = 8 bits étendu).
function joinPosition(coarse: number, fine: number | undefined, fineExists: boolean) {
  if (fineExists && fine !== undefined) return byte(coarse) * 256 + byte(fine);
  return byte(coarse) << 8; // pas de canal fin : le rendu n'écrira que l'octet grossier
}
