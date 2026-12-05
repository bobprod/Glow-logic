// ─────────────────────────────────────────────────────────────────────────
// lightRec — « Light REC » : pistes et clips REC de la timeline lumière.
//
// Logique pure (aucune dépendance React, store ou socket) : testable sous node.
//   • une piste = une cible (projecteur ou groupe) + un mode (Manuel / IA / Rec) ;
//   • un clip REC = une plage de temps + des images (snapshots DMX horodatés) +
//     des réglages (intensité, couleur, fondus, activé) ;
//   • échantillonnage : valeurs DMX à un instant t, avec fondus et fondu entre clips.
//
// Convention de fondu entre clips d'une même piste : les clips actifs sont
// appliqués dans l'ordre de leur début ; chacun remplace la valeur précédente
// selon son enveloppe (fondu d'entrée/sortie). Sans clip précédent, la base est
// le noir : un clip qui sort en fondu tend donc vers 0.
// ─────────────────────────────────────────────────────────────────────────

export type LightRecTargetKind = 'fixture' | 'group';
/** Manuel : la piste ne joue pas et n'enregistre pas. IA : rejoue ses clips. Rec : enregistre. */
export type LightRecMode = 'manual' | 'ai' | 'rec';
export type LightRecColorRole = 'red' | 'green' | 'blue';

export interface LightRecTrack {
  id: string;
  targetKind: LightRecTargetKind;
  targetId: string;
  label: string;
  mode: LightRecMode;
}

export interface LightRecWrite {
  universe: number;
  channel: number;
  value: number;
}

/** Snapshot complet des canaux à un instant donné (offsetMs relatif au début du clip). */
export interface LightRecFrame {
  offsetMs: number;
  writes: LightRecWrite[];
}

export interface LightRecClip {
  id: string;
  trackId: string;
  name: string;
  startMs: number;
  durationMs: number;
  frames: LightRecFrame[];
  /** Intensité globale 0..1 (multiplie toutes les valeurs). */
  intensity: number;
  /** Couleur '#rrggbb' qui remplace les canaux rouge/vert/bleu ; null = couleurs enregistrées. */
  color: string | null;
  fadeInMs: number;
  fadeOutMs: number;
  enabled: boolean;
}

/** Forme minimale d'un projecteur patché (sous-ensemble de PatchedFixture). */
export interface LightRecFixtureRef {
  id: string | number;
  universe: number;
  startAddress: number;
  channelCount: number;
}

export interface LightRecGroupRef {
  id: string;
  fixtureIds: Array<string | number>;
}

export interface LightRecCapture {
  trackId: string;
  startMs: number;
  frames: LightRecFrame[];
  last: Map<string, number>;
}

export const LIGHT_REC_MODES: ReadonlyArray<{ id: LightRecMode; label: string; hint: string }> = [
  { id: 'manual', label: 'Manuel', hint: 'La piste ne joue pas et n\'enregistre pas : vous gardez la main.' },
  { id: 'ai', label: 'IA', hint: 'La piste rejoue ses clips REC pendant la lecture et quand vous déplacez le curseur.' },
  { id: 'rec', label: 'Rec', hint: 'Pendant la lecture, la piste enregistre les valeurs DMX reçues ; à l\'arrêt, un clip REC est créé.' },
];

export const LIGHT_REC_FADE_PRESETS_MS: ReadonlyArray<{ label: string; ms: number }> = [
  { label: '0 s', ms: 0 },
  { label: '0,5 s', ms: 500 },
  { label: '1 s', ms: 1000 },
  { label: '2 s', ms: 2000 },
  { label: '4 s', ms: 4000 },
];

export const LIGHT_REC_INTENSITY_PRESETS: ReadonlyArray<number> = [0.25, 0.5, 0.75, 1];

export const LIGHT_REC_COLOR_PRESETS: ReadonlyArray<{ label: string; hex: string | null }> = [
  { label: 'Couleurs enregistrées', hex: null },
  { label: 'Blanc', hex: '#ffffff' },
  { label: 'Rouge', hex: '#ff0000' },
  { label: 'Vert', hex: '#00ff00' },
  { label: 'Bleu', hex: '#0000ff' },
  { label: 'Ambre', hex: '#ffbf00' },
  { label: 'Violet', hex: '#8a2be2' },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const channelKey = (universe: number, channel: number) => `${universe}:${channel}`;

function isValidChannel(channel: number): boolean {
  return Number.isInteger(channel) && channel >= 1 && channel <= 512;
}

/** Crée une piste (mode Manuel par défaut). */
export function createLightRecTrack(input: {
  id: string;
  targetKind: LightRecTargetKind;
  targetId: string;
  label: string;
  mode?: LightRecMode;
}): LightRecTrack {
  return {
    id: input.id,
    targetKind: input.targetKind,
    targetId: input.targetId,
    label: input.label,
    mode: input.mode ?? 'manual',
  };
}

/** Canaux (univers, canal absolu) couverts par une cible : projecteur, ou groupe = union de ses projecteurs. */
export function channelsForLightRecTarget(
  kind: LightRecTargetKind,
  targetId: string,
  fixtures: ReadonlyArray<LightRecFixtureRef>,
  groups: ReadonlyArray<LightRecGroupRef>,
): Array<{ universe: number; channel: number }> {
  const fixtureIds = new Set<string>(
    kind === 'group'
      ? (groups.find((group) => group.id === targetId)?.fixtureIds ?? []).map((id) => String(id))
      : [targetId],
  );
  const out = new Map<string, { universe: number; channel: number }>();
  for (const fixture of fixtures) {
    if (!fixtureIds.has(String(fixture.id))) continue;
    for (let offset = 0; offset < fixture.channelCount; offset += 1) {
      const channel = fixture.startAddress + offset;
      if (!isValidChannel(channel)) continue;
      out.set(channelKey(fixture.universe, channel), { universe: fixture.universe, channel });
    }
  }
  return [...out.values()].sort((a, b) => a.universe - b.universe || a.channel - b.channel);
}

/** Prochain nom « REC n » : n = plus grand numéro existant + 1 (tous clips confondus). */
export function nextLightRecName(existingNames: ReadonlyArray<string>): string {
  let max = 0;
  for (const name of existingNames) {
    const match = /^REC (\d+)$/.exec(name.trim());
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `REC ${max + 1}`;
}

/** Tri stable : par piste, puis par début. */
export function sortLightRecClips(clips: ReadonlyArray<LightRecClip>): LightRecClip[] {
  return [...clips].sort((a, b) => a.trackId.localeCompare(b.trackId) || a.startMs - b.startMs || a.id.localeCompare(b.id));
}

/** Clips de la même piste qui se chevauchent dans le temps (le clip candidat lui-même est exclu). */
export function findOverlappingLightRecClips(
  clips: ReadonlyArray<LightRecClip>,
  candidate: Pick<LightRecClip, 'id' | 'trackId' | 'startMs' | 'durationMs'>,
): LightRecClip[] {
  const end = candidate.startMs + candidate.durationMs;
  return clips.filter(
    (clip) =>
      clip.trackId === candidate.trackId &&
      clip.id !== candidate.id &&
      clip.startMs < end &&
      candidate.startMs < clip.startMs + clip.durationMs,
  );
}

/**
 * Affectation des voies (sous-lignes) pour l'affichage : deux clips qui se chevauchent
 * sont posés sur deux voies différentes. Retourne id -> numéro de voie (0 = première).
 */
export function assignLightRecLanes(clips: ReadonlyArray<LightRecClip>): Map<string, number> {
  const lanes = new Map<string, number>();
  const byTrack = new Map<string, LightRecClip[]>();
  for (const clip of clips) {
    const list = byTrack.get(clip.trackId) ?? [];
    list.push(clip);
    byTrack.set(clip.trackId, list);
  }
  for (const list of byTrack.values()) {
    const laneEnds: number[] = [];
    for (const clip of [...list].sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id))) {
      let lane = laneEnds.findIndex((end) => end <= clip.startMs);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(clip.startMs + clip.durationMs);
      } else {
        laneEnds[lane] = clip.startMs + clip.durationMs;
      }
      lanes.set(clip.id, lane);
    }
  }
  return lanes;
}

/** Couleur '#rrggbb' (avec ou sans #) -> composantes, sinon null. */
export function parseLightRecColor(hex: string | null | undefined): Record<LightRecColorRole, number> | null {
  if (!hex) return null;
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return { red: (n >> 16) & 255, green: (n >> 8) & 255, blue: n & 255 };
}

/** Valeurs des canaux à `offsetMs`, interpolées linéairement entre deux snapshots voisins. */
export function levelsAtLightRecOffset(
  frames: ReadonlyArray<LightRecFrame>,
  offsetMs: number,
): Map<string, LightRecWrite> {
  const out = new Map<string, LightRecWrite>();
  if (frames.length === 0) return out;

  const fill = (writes: LightRecWrite[]) => {
    for (const w of writes) out.set(channelKey(w.universe, w.channel), { ...w });
  };
  if (offsetMs <= frames[0].offsetMs) {
    fill(frames[0].writes);
    return out;
  }
  const last = frames[frames.length - 1];
  if (offsetMs >= last.offsetMs) {
    fill(last.writes);
    return out;
  }

  // Dernier snapshot dont l'horodatage est <= offsetMs (recherche dichotomique).
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].offsetMs <= offsetMs) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  const span = b.offsetMs - a.offsetMs;
  const f = span > 0 ? (offsetMs - a.offsetMs) / span : 0;

  const aMap = new Map(a.writes.map((w) => [channelKey(w.universe, w.channel), w] as const));
  const bMap = new Map(b.writes.map((w) => [channelKey(w.universe, w.channel), w] as const));
  for (const [key, wa] of aMap) {
    const vb = bMap.get(key)?.value ?? wa.value;
    out.set(key, { universe: wa.universe, channel: wa.channel, value: wa.value + (vb - wa.value) * f });
  }
  for (const [key, wb] of bMap) {
    if (!aMap.has(key)) out.set(key, { ...wb });
  }
  return out;
}

/** Enveloppe 0..1 du clip à `relMs` (0 hors du clip ou clip désactivé). */
export function lightRecClipEnvelope(clip: LightRecClip, relMs: number): number {
  if (!clip.enabled) return 0;
  if (relMs < 0 || relMs >= clip.durationMs) return 0;
  const fadeIn = clip.fadeInMs > 0 ? Math.min(1, relMs / clip.fadeInMs) : 1;
  const remaining = clip.durationMs - relMs;
  const fadeOut = clip.fadeOutMs > 0 ? Math.min(1, remaining / clip.fadeOutMs) : 1;
  return clamp(Math.min(fadeIn, fadeOut), 0, 1);
}

/** Niveaux du clip (avant enveloppe) : intensité et couleur appliquées. */
function lightRecClipLevels(
  clip: LightRecClip,
  relMs: number,
  resolveColorRole?: (universe: number, channel: number) => LightRecColorRole | null,
): Map<string, LightRecWrite> {
  const levels = levelsAtLightRecOffset(clip.frames, relMs);
  const rgb = parseLightRecColor(clip.color);
  const gain = clamp(clip.intensity, 0, 1);
  for (const entry of levels.values()) {
    let value = entry.value;
    if (rgb && resolveColorRole) {
      const role = resolveColorRole(entry.universe, entry.channel);
      if (role) value = rgb[role];
    }
    entry.value = value * gain;
  }
  return levels;
}

const roundWrite = (w: LightRecWrite): LightRecWrite => ({
  universe: w.universe,
  channel: w.channel,
  value: Math.round(clamp(w.value, 0, 255)),
});

const sortWrites = (writes: LightRecWrite[]) =>
  writes.sort((a, b) => a.universe - b.universe || a.channel - b.channel);

/** Valeurs DMX d'un clip seul à l'instant `tMs` (enveloppe et intensité incluses). */
export function sampleLightRecClip(
  clip: LightRecClip,
  tMs: number,
  resolveColorRole?: (universe: number, channel: number) => LightRecColorRole | null,
): LightRecWrite[] {
  const rel = tMs - clip.startMs;
  const env = lightRecClipEnvelope(clip, rel);
  if (env <= 0) return [];
  const levels = lightRecClipLevels(clip, rel, resolveColorRole);
  return sortWrites([...levels.values()].map((e) => roundWrite({ ...e, value: e.value * env })));
}

/**
 * Valeurs DMX d'une piste à `tMs` : tous ses clips actifs, appliqués dans l'ordre de leur début.
 * Chaque clip remplace la valeur courante selon son enveloppe : c'est le fondu entre clips.
 * Les canaux non couverts par un clip actif ne sont pas renvoyés (la couche appelante
 * décide de les relâcher).
 */
export function sampleLightRecTrack(
  clips: ReadonlyArray<LightRecClip>,
  trackId: string,
  tMs: number,
  resolveColorRole?: (universe: number, channel: number) => LightRecColorRole | null,
): LightRecWrite[] {
  const active = sortLightRecClips(clips.filter((clip) => clip.trackId === trackId));
  const acc = new Map<string, LightRecWrite>();
  for (const clip of active) {
    const rel = tMs - clip.startMs;
    const env = lightRecClipEnvelope(clip, rel);
    if (env <= 0) continue;
    for (const [key, entry] of lightRecClipLevels(clip, rel, resolveColorRole)) {
      const prev = acc.get(key)?.value ?? 0;
      acc.set(key, {
        universe: entry.universe,
        channel: entry.channel,
        value: prev * (1 - env) + clamp(entry.value, 0, 255) * env,
      });
    }
  }
  return sortWrites([...acc.values()].map(roundWrite));
}

/**
 * Découpe un clip à `atMs` (« Couper » au curseur). Retourne [gauche, droite] ou null
 * si le point de coupe n'est pas strictement à l'intérieur du clip.
 */
export function splitLightRecClip(
  clip: LightRecClip,
  atMs: number,
  leftName: string,
  rightName: string,
  rightId: string,
): [LightRecClip, LightRecClip] | null {
  const rel = atMs - clip.startMs;
  if (!(rel > 0 && rel < clip.durationMs)) return null;
  const cut = [...levelsAtLightRecOffset(clip.frames, rel).values()].map((w) => ({ ...w }));
  const leftFrames: LightRecFrame[] = clip.frames
    .filter((frame) => frame.offsetMs < rel)
    .map((frame) => ({ offsetMs: frame.offsetMs, writes: frame.writes.map((w) => ({ ...w })) }));
  leftFrames.push({ offsetMs: rel, writes: cut });
  const rightFrames: LightRecFrame[] = [{ offsetMs: 0, writes: cut.map((w) => ({ ...w })) }];
  for (const frame of clip.frames) {
    if (frame.offsetMs > rel) {
      rightFrames.push({ offsetMs: frame.offsetMs - rel, writes: frame.writes.map((w) => ({ ...w })) });
    }
  }
  const left: LightRecClip = { ...clip, name: leftName, durationMs: rel, fadeOutMs: 0, frames: leftFrames };
  const right: LightRecClip = {
    ...clip,
    id: rightId,
    name: rightName,
    startMs: atMs,
    durationMs: clip.durationMs - rel,
    fadeInMs: 0,
    frames: rightFrames,
  };
  return [left, right];
}

/** « Copier vers » : même début et contenu, sur une autre piste. */
export function copyLightRecClip(clip: LightRecClip, targetTrackId: string, newId: string): LightRecClip {
  return {
    ...clip,
    id: newId,
    trackId: targetTrackId,
    frames: clip.frames.map((frame) => ({ offsetMs: frame.offsetMs, writes: frame.writes.map((w) => ({ ...w })) })),
  };
}

// ── Capture (mode Rec) ─────────────────────────────────────────────────────

export function startLightRecCapture(trackId: string, startMs: number): LightRecCapture {
  return { trackId, startMs, frames: [], last: new Map() };
}

/**
 * Ajoute un échantillon de capture. Ne stocke un snapshot que si une valeur a changé
 * (pas de bruit d'une image à l'autre). Retourne true si un snapshot a été ajouté.
 */
export function pushLightRecSample(capture: LightRecCapture, tMs: number, writes: LightRecWrite[]): boolean {
  const offset = Math.max(0, tMs - capture.startMs);
  let changed = capture.frames.length === 0 || writes.length !== capture.last.size;
  if (!changed) {
    for (const w of writes) {
      if (capture.last.get(channelKey(w.universe, w.channel)) !== w.value) {
        changed = true;
        break;
      }
    }
  }
  if (!changed) return false;
  const previous = capture.frames[capture.frames.length - 1];
  const safeOffset = previous ? Math.max(offset, previous.offsetMs) : offset;
  capture.frames.push({ offsetMs: safeOffset, writes: writes.map((w) => ({ ...w })) });
  capture.last = new Map(writes.map((w) => [channelKey(w.universe, w.channel), w.value] as const));
  return true;
}

/** Termine une capture en clip REC. Null si rien n'a été capturé ou durée nulle. */
export function finishLightRecCapture(
  capture: LightRecCapture,
  endMs: number,
  clipId: string,
  name: string,
): LightRecClip | null {
  const durationMs = Math.round(endMs - capture.startMs);
  if (capture.frames.length === 0 || durationMs <= 0) return null;
  return {
    id: clipId,
    trackId: capture.trackId,
    name,
    startMs: capture.startMs,
    durationMs,
    frames: capture.frames,
    intensity: 1,
    color: null,
    fadeInMs: 0,
    fadeOutMs: 0,
    enabled: true,
  };
}
