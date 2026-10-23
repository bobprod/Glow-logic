// ─────────────────────────────────────────────────────────────────────────
// sceneEngine.ts — exécution PURE d'une ou plusieurs scènes via la couche d'état.
//
// Entrée : des scènes brutes (valeurs DMX absolues, masque de canaux) + les
// fixtures patchées + le master. Sortie : la liste des canaux à écrire, avec leur
// type (pour le master et le fondu). Aucun accès au store, au DMX ni au réseau :
// le store appelle ces fonctions puis écrit le résultat.
//
// Avec UNE scène, le résultat est identique à l'application directe des valeurs
// brutes (garanti par rawToFixtureStates + tests d'équivalence). Avec plusieurs
// scènes, elles se mélangent (RGB additif, paramètres au dernier lancé).
// ─────────────────────────────────────────────────────────────────────────

import { applyMaster } from "./masterScale";
import {
  mixLayers,
  rawToFixtureStates,
  renderFixture,
  type KeyedFixture,
  type MixLayer,
  type RawWrite,
} from "./fixtureState";

// Même liste que la coupure historique d'une scène (smartModeSlice.deactivatePadDmx).
export const INTENSITY_TYPES_FOR_RELEASE = [
  "dimmer", "red", "green", "blue", "white", "amber", "uv", "strobe", "shutter", "intensity",
] as const;

export interface SceneInput {
  id: number | string;
  writes: RawWrite[];
  mask?: number[];      // canaux autorisés ; absent = tous ; [] = aucun (comme enabledChannels)
  weight?: number;      // 0–1, défaut 1
  launchedAt?: number;  // ordre de lancement, défaut = ordre du tableau
}

export interface FrameWrite {
  universe: number;
  channel: number;      // adresse absolue
  value: number;        // après master
  type?: string;        // type du canal (absent hors fixture)
  // Le canal vient de `dmxValues`, de `dmxCommands`, ou des deux (la commande surcharge la
  // valeur mais la coupure historique traite chaque liste séparément).
  fromValues?: boolean;
  fromCommand?: boolean;
}

export interface Frame {
  writes: FrameWrite[];
}

const keyOf = (universe: number, channel: number) => `${universe}:${channel}`;

// Type d'un canal absolu : celui de la PREMIÈRE fixture qui le couvre (règle historique).
export function buildTypeLookup(fixtures: KeyedFixture[]) {
  const map = new Map<string, string>();
  for (const f of fixtures) {
    const universe = f.universe ?? 1;
    const start = f.startAddress ?? f.start_address ?? 1;
    for (const ch of f.channels) {
      const key = keyOf(universe, start + ch.channel - 1);
      if (!map.has(key)) map.set(key, ch.type);
    }
  }
  return (universe: number, channel: number) => map.get(keyOf(universe, channel));
}

// Applique le masque et garde, par canal, la DERNIÈRE écriture (comme l'application séquentielle).
function maskedWrites(scene: SceneInput): RawWrite[] {
  const allowed = scene.mask === undefined ? null : new Set(scene.mask);
  const last = new Map<string, RawWrite>();
  for (const w of scene.writes) {
    if (allowed && !allowed.has(w.channel)) continue;
    last.set(keyOf(w.universe, w.channel), w);
  }
  return [...last.values()];
}

export function buildFrame(scenes: SceneInput[], fixtures: KeyedFixture[], masterDimmer: number): Frame {
  const typeOf = buildTypeLookup(fixtures);
  const layers: MixLayer[] = [];
  const unmapped = new Map<string, RawWrite>();
  const sources = new Map<string, { fromValues: boolean; fromCommand: boolean }>();
  const sourcesOf = (key: string) => sources.get(key) ?? { fromValues: false, fromCommand: false };

  scenes.forEach((scene, index) => {
    const allowed = scene.mask === undefined ? null : new Set(scene.mask);
    for (const w of scene.writes) {
      if (allowed && !allowed.has(w.channel)) continue; // un canal masqué n'est pas écrit
      const key = keyOf(w.universe, w.channel);
      const flags = { ...sourcesOf(key) };
      if (w.origin === "values") flags.fromValues = true;
      if (w.origin === "command") flags.fromCommand = true;
      sources.set(key, flags);
    }
    const writes = maskedWrites(scene);
    const { states, unmapped: loose } = rawToFixtureStates(writes, fixtures);
    layers.push({ id: scene.id, weight: scene.weight ?? 1, launchedAt: scene.launchedAt ?? index, states });
    for (const w of loose) unmapped.set(keyOf(w.universe, w.channel), w); // la dernière scène gagne
  });

  // Une seule scène : ses états sont rendus tels quels (pas de réinterprétation par le mélange).
  const mixed = layers.length === 1 ? layers[0].states : mixLayers(layers);

  const out = new Map<string, FrameWrite>();
  for (const f of fixtures) {
    const state = mixed[f.key];
    if (!state) continue;
    for (const w of renderFixture(f, state, { touchedOnly: true })) {
      const type = typeOf(w.universe, w.channel);
      out.set(keyOf(w.universe, w.channel), {
        universe: w.universe,
        channel: w.channel,
        value: applyMaster(w.value, type, masterDimmer),
        type,
        ...sourcesOf(keyOf(w.universe, w.channel)),
      });
    }
  }
  for (const [key, w] of unmapped) {
    out.set(key, {
      universe: w.universe,
      channel: w.channel,
      value: applyMaster(w.value, undefined, masterDimmer),
      ...sourcesOf(key),
    });
  }
  return { writes: [...out.values()] };
}

// Écritures à faire quand la scène précédente est coupée. Reproduit la coupure
// historique (smartModeSlice.deactivatePadDmx) pour les canaux que la scène pilotait :
//  - valeurs `dmxValues` : remises à 0 si UNE fixture quelconque a un canal d'intensité à cette
//    adresse (quel que soit l'univers : règle historique), plus les canaux 6 et 7 (faisceau de
//    démonstration) quelles que soient les fixtures ;
//  - commandes `dmxCommands` : remises à 0 si une fixture a un canal d'intensité à cet
//    (univers, adresse) ; si AUCUNE fixture n'a de canal d'intensité, toutes repassent à 0.
// Le type « première fixture » ne sert qu'au master et au fondu : des fixtures qui se
// chevauchent (patch réel de ce projet) ne donnent pas le même résultat pour la coupure.
// Différence voulue : on ne touche que les canaux que la scène a réellement écrits (un canal
// masqué, donc non écrit, garde sa valeur) et seulement s'ils ne sont plus pilotés par `next`.
export function buildRelease(previous: Frame, next: Frame, fixtures: KeyedFixture[]): FrameWrite[] {
  const stillDriven = new Set(next.writes.map((w) => keyOf(w.universe, w.channel)));
  const intensityAddresses = new Set<number>();
  const intensityKeys = new Set<string>();
  for (const f of fixtures) {
    const universe = f.universe ?? 1;
    const start = f.startAddress ?? f.start_address ?? 1;
    for (const ch of f.channels) {
      if ((INTENSITY_TYPES_FOR_RELEASE as readonly string[]).includes(ch.type)) {
        intensityAddresses.add(start + ch.channel - 1);
        intensityKeys.add(keyOf(universe, start + ch.channel - 1));
      }
    }
  }
  const releases: FrameWrite[] = [];
  for (const w of previous.writes) {
    const key = keyOf(w.universe, w.channel);
    if (stillDriven.has(key)) continue;
    const valueRule = w.fromValues === true && (intensityAddresses.has(w.channel) || w.channel === 6 || w.channel === 7);
    const commandRule = w.fromCommand === true && (intensityKeys.size === 0 || intensityKeys.has(key));
    if (valueRule || commandRule) {
      releases.push({ universe: w.universe, channel: w.channel, value: 0, type: w.type });
    }
  }
  return releases;
}

// Canaux continus/discrets pour le fondu : à fournir par l'appelant (crossfadeEngine).
export function toCrossfadeTargets(
  writes: FrameWrite[],
  isContinuous: (type: string | undefined) => boolean,
) {
  return writes.map((w) => ({
    universe: w.universe,
    channel: w.channel,
    value: w.value,
    continuous: isContinuous(w.type),
  }));
}

// ─── Adaptateurs store → moteur ──────────────────────────────────────────
// Forme minimale d'un pad (compatible SmartPad).
export interface PadLike {
  dmxValues?: Record<number, number>;
  dmxCommands?: Array<{ universe: number; channel: number; value: number }>;
  enabledChannels?: number[];
}

// Un pad → une scène : `dmxValues` (univers 1 implicite) puis `dmxCommands`, la dernière écriture gagne.
export function padToScene(pad: PadLike, id: number | string = "pad"): SceneInput {
  const writes: RawWrite[] = [];
  for (const [ch, value] of Object.entries(pad.dmxValues ?? {})) {
    writes.push({ universe: 1, channel: Number(ch), value: Number(value), origin: "values" });
  }
  for (const c of pad.dmxCommands ?? []) {
    writes.push({ universe: c.universe, channel: c.channel, value: c.value, origin: "command" });
  }
  return { id, writes, mask: pad.enabledChannels };
}

// Fixtures patchées du store → fixtures du moteur (clé stable = nodeId ou id).
export function toKeyedFixtures(fixtures: Array<Record<string, any>>): KeyedFixture[] {
  return fixtures.map((f) => ({
    key: String(f.nodeId || f.id),
    universe: Number(f.universe || 1),
    startAddress: Number(f.start_address || f.startAddress || 1),
    channels: (f.channels || []).map((c: { channel: number; type: string }) => ({ channel: Number(c.channel), type: String(c.type) })),
  }));
}

// ─── Flash : appliquer pendant l'appui, restaurer au relâchement ─────────
// Capture la valeur COURANTE de chaque canal que la trame va écrire (une seule fois par
// canal), puis liste les écritures à appliquer. Au relâchement on réécrit le snapshot.
export interface FlashPlan {
  apply: FrameWrite[];
  snapshot: Array<{ universe: number; channel: number; value: number }>;
}

export function planFlash(frame: Frame, current: (universe: number, channel: number) => number): FlashPlan {
  const seen = new Set<string>();
  const snapshot: FlashPlan["snapshot"] = [];
  for (const w of frame.writes) {
    const key = keyOf(w.universe, w.channel);
    if (seen.has(key)) continue;
    seen.add(key);
    snapshot.push({ universe: w.universe, channel: w.channel, value: current(w.universe, w.channel) });
  }
  return { apply: frame.writes, snapshot };
}
