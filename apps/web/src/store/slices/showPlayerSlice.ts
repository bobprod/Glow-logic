import { StateCreator } from 'zustand';
import { API_BASE } from '../../lib/config';
import { isReplayingHistory, pushHistory } from '../history';
import {
  buildGroupCreatePayload,
  buildGroupPayload,
  insertGroupState,
  isServerGroupId,
  makeLocalGroupId,
  moveFixturesToGroup,
  remapGroupId,
  removeGroupState,
  resolveGroupAlias,
  setGroupFixtureIds,
  type CanvasNodeRef,
  type FixtureAssignment,
  type FixtureRef,
  type GroupApiPayload,
} from '../../lib/groupSelectors';

export interface ShowTrack {
  id: string;
  name: string;
  fileUrl: string;
  fileName?: string;
  fileType: 'audio' | 'video';
  volume: number;
  lightMode: 'manuel' | 'ia' | 'programme';
  aiPreset: 'rock' | 'jazz' | 'club' | 'tv';
  duration: number;
  isPause: boolean;
  pauseDuration: number;
}

export interface DmxGroup {
  id: string;
  name: string;
  color: string;
  fixtureIds: string[];
  order: number;
  backendZone?: string;
  // Lettre serveur A-H (FIXTURE_GROUP_SLOTS), null si non attribuée.
  slot?: string | null;
}

export interface GroupPreset {
  id: string;
  name: string;
  groups: DmxGroup[];
  levels: Record<string, number>;
}

export interface ShowPlayerSlice {
  playlist: ShowTrack[];
  currentTrackIndex: number;
  isPlaying: boolean;
  masterVolume: number;
  audioSource: 'player' | 'mic';
  dmxGroups: DmxGroup[];
  groupPresets: GroupPreset[];
  groupLevels: Record<string, number>;
  groupMutes: Record<string, boolean>;
  groupColors: Record<string, string>;
  isRecording: boolean;
  recordingStartTime: number | null;

  setPlaylist: (list: ShowTrack[]) => void;
  addTrack: (track: ShowTrack) => void;
  removeTrack: (id: string) => void;
  reorderTracks: (startIndex: number, endIndex: number) => void;
  setCurrentTrackIndex: (idx: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setMasterVolume: (vol: number) => void;
  setTrackVolume: (id: string, vol: number) => void;
  updateTrackSettings: (id: string, updates: Partial<ShowTrack>) => void;
  setAudioSource: (src: 'player' | 'mic') => void;
  fetchDmxGroups: () => Promise<void>;
  setDmxGroups: (groups: DmxGroup[]) => void;
  addDmxGroup: (opts?: { fixtureIds?: string[] }) => void;
  updateDmxGroup: (id: string, updates: Partial<DmxGroup>) => void;
  deleteDmxGroup: (id: string) => void;
  reorderDmxGroups: (fromOrder: number, toOrder: number) => void;
  setGroupLevel: (group: string, val: number) => void;
  setGroupMute: (group: string, val: boolean) => void;
  setGroupColor: (group: string, hex: string) => void;
  saveGroupPreset: (name: string) => void;
  applyGroupPreset: (id: string) => void;
  deleteGroupPreset: (id: string) => void;
  setIsRecording: (rec: boolean) => void;
  // Assigne ces projecteurs (id DB) au groupe : ils quittent leur groupe précédent (un seul groupe par projecteur).
  setGroupMembership: (fixtureDbIds: number[], groupId: string) => void;
}

const DEFAULT_PLAYLIST: ShowTrack[] = [
  {
    id: 'demo-1',
    name: 'Intro Glow (Rock Ambient)',
    fileUrl: '',
    fileName: 'intro_glow.mp3',
    fileType: 'audio',
    volume: 0.8,
    lightMode: 'ia',
    aiPreset: 'rock',
    duration: 124,
    isPause: false,
    pauseDuration: 0,
  },
  {
    id: 'demo-pause',
    name: 'Pause Regie (10s)',
    fileUrl: '',
    fileType: 'audio',
    volume: 0,
    lightMode: 'manuel',
    aiPreset: 'tv',
    duration: 10,
    isPause: true,
    pauseDuration: 10,
  },
  {
    id: 'demo-2',
    name: 'Neon Dream Visuals (Drop Club)',
    fileUrl: '',
    fileName: 'neon_dream.mp4',
    fileType: 'video',
    volume: 0.9,
    lightMode: 'programme',
    aiPreset: 'club',
    duration: 180,
    isPause: false,
    pauseDuration: 0,
  },
];

export const DEFAULT_DMX_GROUPS: DmxGroup[] = [
  { id: 'face', name: 'Face', color: '#ffffff', fixtureIds: [], order: 0, backendZone: 'Face' },
  { id: 'douche-1', name: 'Douche 1', color: '#3b82f6', fixtureIds: [], order: 1, backendZone: 'Piste' },
  { id: 'douche-2', name: 'Douche 2', color: '#22c55e', fixtureIds: [], order: 2, backendZone: 'Dancefloor' },
  { id: 'douche-3', name: 'Douche 3', color: '#ef4444', fixtureIds: [], order: 3, backendZone: 'Bar' },
  { id: 'lateral', name: 'Lateral', color: '#a855f7', fixtureIds: [], order: 4, backendZone: 'Fond' },
  { id: 'contre', name: 'Contre', color: '#e879f9', fixtureIds: [], order: 5, backendZone: 'Fond' },
];

const LEGACY_GROUP_ALIASES: Record<string, string> = {
  Face: 'face',
  'Douche 1': 'douche-1',
  'Douche 2': 'douche-2',
  'Douche 3': 'douche-3',
  Lateral: 'lateral',
  'Latéral': 'lateral',
  Contre: 'contre',
};

const BACKEND_ZONE_BY_NAME: Record<string, string> = {
  Face: 'Face',
  'Douche 1': 'Piste',
  'Douche 2': 'Dancefloor',
  'Douche 3': 'Bar',
  Lateral: 'Fond',
  Contre: 'Fond',
};

function clampPercent(value: unknown, fallback = 80) {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'groupe';
}

function recordByGroupId<T>(record: Record<string, T> | undefined, groups: DmxGroup[], fallback: (group: DmxGroup) => T) {
  const source = record || {};
  return groups.reduce<Record<string, T>>((acc, group) => {
    const legacyKey = Object.entries(LEGACY_GROUP_ALIASES).find(([, id]) => id === group.id)?.[0];
    acc[group.id] = source[group.id] ?? (legacyKey ? source[legacyKey] : undefined) ?? fallback(group);
    return acc;
  }, {});
}

export function normalizeDmxGroups(input: unknown, fallbackGroups: DmxGroup[] = DEFAULT_DMX_GROUPS): DmxGroup[] {
  const source = Array.isArray(input) && input.length > 0 ? input : fallbackGroups;
  return source
    .map((raw, index) => {
      const group = raw as Partial<DmxGroup> & { role?: string | null };
      const name = String(group.name || DEFAULT_DMX_GROUPS[index]?.name || `Groupe ${index + 1}`);
      const id = String(group.id || slugify(name));
      return {
        id,
        name,
        color: String(group.color || DEFAULT_DMX_GROUPS[index]?.color || '#06b6d4'),
        fixtureIds: Array.isArray(group.fixtureIds) ? group.fixtureIds.map(String) : [],
        order: Number.isFinite(group.order) ? Number(group.order) : index,
        backendZone: group.backendZone || group.role || BACKEND_ZONE_BY_NAME[name] || undefined,
        slot: typeof group.slot === 'string' ? group.slot : null,
      };
    })
    .sort((a, b) => a.order - b.order)
    .map((group, order) => ({ ...group, order }));
}

export function migrateGroupState(input: {
  dmxGroups?: unknown;
  groupLevels?: Record<string, number>;
  groupMutes?: Record<string, boolean>;
  groupColors?: Record<string, string>;
  groupPresets?: unknown;
}) {
  const groups = normalizeDmxGroups(input.dmxGroups);
  const groupLevels = recordByGroupId(input.groupLevels, groups, () => 80);
  const groupMutes = recordByGroupId(input.groupMutes, groups, () => false);
  const groupColors = recordByGroupId(input.groupColors, groups, (group) => group.color);
  const groupPresets = Array.isArray(input.groupPresets) ? input.groupPresets as GroupPreset[] : [];
  return { dmxGroups: groups, groupLevels, groupMutes, groupColors, groupPresets };
}

// Erreur de conversion : au moins un identifiant de projecteur ne correspond à aucun projecteur connu.
export class GroupPayloadError extends Error {}

// Toast d'erreur de synchro : distingue un refus de conversion d'une panne réseau.
function reportGroupSyncError(get: () => any) {
  return (err: unknown) => {
    const isPayloadError = err instanceof GroupPayloadError;
    get().addToast?.({
      type: 'warning',
      message: isPayloadError ? 'Groupe non synchronise (identifiants refuses)' : 'Groupe non synchronise (hors ligne)',
      detail: isPayloadError ? (err as Error).message : undefined,
    });
  };
}

function syncContext(state: any) {
  return { fixtures: (state.fixtures ?? []) as FixtureRef[], canvasNodes: (state.nodes ?? []) as CanvasNodeRef[] };
}

// ── Synchro serveur des groupes ───────────────────────────────────────────
type GroupApi = { get: () => any; set: (partial: any) => void };
// Id local -> id serveur, après création. Les entrées d'historique l'utilisent pour retrouver le groupe.
const groupIdAliases = new Map<string, string>();
// File unique des appels serveur : création, mise à jour et suppression s'exécutent dans l'ordre,
// ce qui évite qu'un Ctrl+Z rapide ne croise une création encore en cours.
let serverQueue: Promise<void> = Promise.resolve();

function queueServer(task: () => Promise<void>): void {
  serverQueue = serverQueue.then(task).catch(() => undefined);
}

function newLocalGroupId(prefix: string): string {
  return makeLocalGroupId(prefix, Date.now(), Math.random().toString(36).slice(2, 7));
}

async function postGroup(payload: GroupApiPayload) {
  const response = await fetch(`${API_BASE}/api/fixture-groups`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new Error('Groupe non synchronise');
  return await response.json() as { id: number; name: string; role?: string | null; color?: string; fixtureIds?: number[]; slot?: string | null };
}

// Envoie l'état COURANT du groupe (lu au moment de l'envoi) : création si son id est local, mise à jour sinon.
// Après création, remappe l'id local vers l'id serveur (niveaux, mutes, couleurs, sélection, lettre).
function syncLocalGroup(api: GroupApi, localId: string): void {
  queueServer(async () => {
    const id = resolveGroupAlias(groupIdAliases, localId);
    const state = api.get();
    const group = state.dmxGroups.find((candidate: DmxGroup) => candidate.id === id);
    if (!group) return;
    const ctx = syncContext(state);
    try {
      if (isServerGroupId(id)) {
        const built = buildGroupPayload(group, ctx.fixtures, ctx.canvasNodes);
        if (!built.ok) throw new GroupPayloadError(`Identifiants refusés : ${built.refused.join(', ')}`);
        await postGroup(built.payload);
        return;
      }
      const built = buildGroupCreatePayload(group, ctx.fixtures, ctx.canvasNodes);
      if (!built.ok) throw new GroupPayloadError(`Identifiants refusés : ${built.refused.join(', ')}`);
      const saved = await postGroup(built.payload);
      const savedId = String(saved.id);
      // L'alias est posé même si le groupe a disparu entre-temps : les entrées d'historique le suivront.
      groupIdAliases.set(id, savedId);
      api.set((s: any) => {
        if (!s.dmxGroups.some((candidate: DmxGroup) => candidate.id === id)) return {};
        const remapped = remapGroupId(s, id, savedId);
        return {
          ...remapped,
          dmxGroups: remapped.dmxGroups.map((candidate: DmxGroup) =>
            candidate.id === savedId ? { ...candidate, slot: typeof saved.slot === 'string' ? saved.slot : null } : candidate),
        };
      });
    } catch (err) {
      reportGroupSyncError(api.get)(err);
    }
  });
}

// Supprime le groupe sur le serveur si son id (suivi par alias) est un id serveur.
function deleteLocalGroupOnServer(api: GroupApi, localId: string): void {
  queueServer(async () => {
    const id = resolveGroupAlias(groupIdAliases, localId);
    if (!isServerGroupId(id)) return;
    try {
      const response = await fetch(`${API_BASE}/api/fixture-groups/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Groupe non synchronise');
    } catch (err) {
      reportGroupSyncError(api.get)(err);
    }
  });
}

export const createShowPlayerSlice: StateCreator<any, [], [], ShowPlayerSlice> = (set, get) => {
  const migrated = migrateGroupState({});
  const api: GroupApi = { get, set };

  return {
    playlist: DEFAULT_PLAYLIST,
    currentTrackIndex: 0,
    isPlaying: false,
    masterVolume: 0.8,
    audioSource: 'player',
    dmxGroups: migrated.dmxGroups,
    groupPresets: migrated.groupPresets,
    groupLevels: migrated.groupLevels,
    groupMutes: migrated.groupMutes,
    groupColors: migrated.groupColors,
    isRecording: false,
    recordingStartTime: null,

    setPlaylist: (list) => set({ playlist: list }),
    addTrack: (track) => set((s: ShowPlayerSlice) => ({ playlist: [...s.playlist, track] })),
    removeTrack: (id) => set((s: ShowPlayerSlice) => ({ playlist: s.playlist.filter((t) => t.id !== id) })),
    reorderTracks: (startIndex, endIndex) => set((s: ShowPlayerSlice) => {
      const next = [...s.playlist];
      const [removed] = next.splice(startIndex, 1);
      next.splice(endIndex, 0, removed);
      return { playlist: next };
    }),
    setCurrentTrackIndex: (idx) => set((s: ShowPlayerSlice) => {
      const bounded = Math.max(0, Math.min(s.playlist.length - 1, idx));
      return { currentTrackIndex: bounded, isPlaying: false };
    }),
    setIsPlaying: (playing) => set({ isPlaying: playing }),
    setMasterVolume: (vol) => set({ masterVolume: vol }),
    setTrackVolume: (id, vol) => set((s: ShowPlayerSlice) => ({
      playlist: s.playlist.map((t) => t.id === id ? { ...t, volume: vol } : t),
    })),
    updateTrackSettings: (id, updates) => set((s: ShowPlayerSlice) => ({
      playlist: s.playlist.map((t) => t.id === id ? { ...t, ...updates } : t),
    })),
    setAudioSource: (src) => set({ audioSource: src }),

    fetchDmxGroups: async () => {
      try {
        const response = await fetch(`${API_BASE}/api/fixture-groups`);
        if (!response.ok) throw new Error('API fixture-groups indisponible');
        const data = await response.json();
        if (!Array.isArray(data) || data.length === 0) return;
        const current = get();
        const orderById = new Map((current.dmxGroups || []).map((group: DmxGroup) => [group.id, group.order]));
        const groups = normalizeDmxGroups(data.map((group: any, index: number) => ({
          id: String(group.id),
          name: group.name,
          color: group.color || '#06b6d4',
          fixtureIds: Array.isArray(group.fixtureIds) ? group.fixtureIds.map(String) : [],
          order: orderById.get(String(group.id)) ?? index,
          backendZone: group.role || undefined,
          slot: typeof group.slot === 'string' ? group.slot : null,
        })));
        const migratedState = migrateGroupState({
          dmxGroups: groups,
          groupLevels: current.groupLevels,
          groupMutes: current.groupMutes,
          groupColors: current.groupColors,
          groupPresets: current.groupPresets,
        });
        set(migratedState);
      } catch {
        get().addToast?.({
          type: 'warning',
          message: 'Groupe non synchronise (hors ligne)',
          detail: 'Cache local utilise pour les groupes DMX.',
        });
      }
    },
    setDmxGroups: (groups) => set((s: ShowPlayerSlice) => migrateGroupState({
      dmxGroups: groups,
      groupLevels: s.groupLevels,
      groupMutes: s.groupMutes,
      groupColors: s.groupColors,
      groupPresets: s.groupPresets,
    })),
    addDmxGroup: (opts) => {
      const initial = get();
      if (initial.dmxGroups.length >= 12) return;
      const requested = Array.isArray(opts?.fixtureIds) ? opts.fixtureIds.map(String) : [];
      // Le serveur impose des noms uniques : on saute les numéros déjà pris.
      const takenNames = new Set(initial.dmxGroups.map((group: DmxGroup) => group.name));
      let number = initial.dmxGroups.length + 1;
      while (takenNames.has(`Groupe ${number}`)) number++;
      const name = `Groupe ${number}`;
      const color = '#22d3ee';
      // Données du groupe pour le recréer (annulation / rétablissement).
      let snapshot = { name, color };
      let members = [...new Set(requested)];
      let localId = '';
      // Appartenances des AUTRES groupes avant l'ajout : rétablies à l'annulation.
      let previousMembers: FixtureAssignment[] = [];

      // Crée le groupe avec ses projecteurs : ils quittent leurs anciens groupes dans la même écriture.
      const applyAdd = () => {
        const state = get();
        const id = newLocalGroupId('groupe');
        const group: DmxGroup = { id, name: snapshot.name, color: snapshot.color, fixtureIds: [], order: state.dmxGroups.length };
        const moved = moveFixturesToGroup([...state.dmxGroups, group], members, id);
        if (!moved) return;
        const changedOthers = moved.changed.filter((candidate) => candidate.id !== id);
        previousMembers = state.dmxGroups
          .filter((candidate: DmxGroup) => changedOthers.some((changed) => changed.id === candidate.id))
          .map((candidate: DmxGroup) => ({ id: candidate.id, fixtureIds: [...candidate.fixtureIds] }));
        localId = id;
        set({
          dmxGroups: moved.groups,
          groupLevels: { ...state.groupLevels, [id]: 80 },
          groupMutes: { ...state.groupMutes, [id]: false },
          groupColors: { ...state.groupColors, [id]: color },
        });
        syncLocalGroup(api, id);
        changedOthers.forEach((candidate) => syncLocalGroup(api, candidate.id));
      };

      // Annule l'ajout : retire le groupe et rend ses projecteurs à leurs anciens groupes.
      const revertAdd = () => {
        const live = resolveGroupAlias(groupIdAliases, localId);
        const current = get().dmxGroups.find((group: DmxGroup) => group.id === live);
        if (current) {
          members = [...current.fixtureIds];
          snapshot = { name: current.name, color: current.color };
        }
        const restore = previousMembers.map((assignment) => ({
          id: resolveGroupAlias(groupIdAliases, assignment.id),
          fixtureIds: assignment.fixtureIds,
        }));
        set((s: any) => {
          const removed = removeGroupState(s, live);
          return { ...removed, dmxGroups: setGroupFixtureIds(removed.dmxGroups, restore) };
        });
        deleteLocalGroupOnServer(api, live);
        restore.forEach((assignment) => syncLocalGroup(api, assignment.id));
      };

      applyAdd();
      if (!isReplayingHistory()) {
        pushHistory({
          label: `Groupe ajoute: ${name}`,
          undo: revertAdd,
          redo: applyAdd,
        });
      }
    },
    updateDmxGroup: (id, updates) => {
      const current = get().dmxGroups.find((group: DmxGroup) => group.id === id);
      if (!current) return;
      const next = { ...current, ...updates };
      // Restaure UN groupe (pas tout l'état) et le resynchronise : les autres groupes peuvent avoir changé d'id.
      const applyGroup = (target: DmxGroup, color: string | undefined) => {
        const liveId = resolveGroupAlias(groupIdAliases, target.id);
        set((s: ShowPlayerSlice) => ({
          dmxGroups: s.dmxGroups.map((group) => group.id === liveId ? { ...target, id: liveId } : group),
          groupColors: color ? { ...s.groupColors, [liveId]: color } : s.groupColors,
        }));
        syncLocalGroup(api, liveId);
      };
      if (!isReplayingHistory()) {
        const beforeColor = get().groupColors[id];
        const afterColor = updates.color ?? beforeColor;
        pushHistory({
          label: updates.name ? `Groupe renomme: ${updates.name}` : `Groupe modifie: ${current.name}`,
          coalesceKey: `dmx-group:${id}`,
          undo: () => applyGroup(current, beforeColor),
          redo: () => applyGroup(next, afterColor),
        });
      }
      set((s: ShowPlayerSlice) => ({
        dmxGroups: s.dmxGroups.map((group) => group.id === id ? next : group),
        groupColors: updates.color ? { ...s.groupColors, [id]: updates.color } : s.groupColors,
      }));
      syncLocalGroup(api, id);
    },
    deleteDmxGroup: (id) => {
      const state = get();
      if (state.showLock) return;
      const target = state.dmxGroups.find((group: DmxGroup) => group.id === id);
      if (!target) return;
      // Instantané pour l'annulation : position, niveau, mute, couleur et sélection du groupe.
      const deleted = {
        group: { ...target, fixtureIds: [...target.fixtureIds] } as DmxGroup,
        index: target.order,
        levels: {
          level: state.groupLevels[id] ?? 80,
          mute: state.groupMutes[id] ?? false,
          color: state.groupColors[id] ?? target.color,
        },
        selected: state.selectedStageGroup === id,
      };
      // Id courant : change si l'annulation recrée le groupe sur le serveur (suivi par alias).
      let localId = id;

      const removeNow = () => {
        const current = resolveGroupAlias(groupIdAliases, localId);
        localId = current;
        set((s: any) => removeGroupState(s, current));
        deleteLocalGroupOnServer(api, current);
      };

      // Annulation : recrée le groupe localement (id provisoire), puis sur le serveur qui attribue le nouvel id.
      const restoreNow = () => {
        const restoredId = newLocalGroupId('groupe');
        localId = restoredId;
        const base = insertGroupState(get(), { ...deleted.group, id: restoredId, fixtureIds: [] }, deleted.index, deleted.levels, deleted.selected);
        const moved = moveFixturesToGroup(base.dmxGroups, deleted.group.fixtureIds, restoredId);
        set({ ...base, dmxGroups: moved ? moved.groups : base.dmxGroups });
        syncLocalGroup(api, restoredId);
        (moved?.changed ?? []).filter((group) => group.id !== restoredId).forEach((group) => syncLocalGroup(api, group.id));
      };

      if (!isReplayingHistory()) {
        pushHistory({
          label: `Groupe supprime: ${target.name}`,
          undo: restoreNow,
          redo: removeNow,
        });
      }
      removeNow();
    },
    reorderDmxGroups: (fromOrder, toOrder) => {
      const before = get().dmxGroups;
      const next = [...before].sort((a, b) => a.order - b.order);
      const [removed] = next.splice(fromOrder, 1);
      if (!removed) return;
      next.splice(toOrder, 0, removed);
      const after = next.map((group, order) => ({ ...group, order }));
      if (!isReplayingHistory()) {
        pushHistory({
          label: `Groupe deplace: ${removed.name}`,
          undo: () => set({ dmxGroups: before }),
          redo: () => set({ dmxGroups: after }),
        });
      }
      set({ dmxGroups: after });
    },
    setGroupLevel: (group, val) => set((s: ShowPlayerSlice) => ({
      groupLevels: { ...s.groupLevels, [group]: clampPercent(val) },
    })),
    setGroupMute: (group, val) => set((s: ShowPlayerSlice) => ({
      groupMutes: { ...s.groupMutes, [group]: val },
    })),
    setGroupColor: (group, hex) => set((s: ShowPlayerSlice) => {
      const dmxGroups = s.dmxGroups.map((candidate) => candidate.id === group ? { ...candidate, color: hex } : candidate);
      return {
        dmxGroups,
        groupColors: { ...s.groupColors, [group]: hex },
      };
    }),
    saveGroupPreset: (name) => set((s: ShowPlayerSlice) => ({
      groupPresets: [
        {
          id: `preset-${Date.now()}`,
          name,
          groups: s.dmxGroups.map((group) => ({ ...group, fixtureIds: [...group.fixtureIds] })),
          levels: { ...s.groupLevels },
        },
        ...s.groupPresets,
      ].slice(0, 12),
    })),
    applyGroupPreset: (id) => set((s: ShowPlayerSlice) => {
      const preset = s.groupPresets.find((candidate) => candidate.id === id);
      if (!preset) return {};
      const migratedPreset = migrateGroupState({
        dmxGroups: preset.groups,
        groupLevels: preset.levels,
        groupMutes: s.groupMutes,
        groupColors: s.groupColors,
        groupPresets: s.groupPresets,
      });
      return migratedPreset;
    }),
    deleteGroupPreset: (id) => set((s: ShowPlayerSlice) => ({
      groupPresets: s.groupPresets.filter((preset) => preset.id !== id),
    })),
    setIsRecording: (rec) => set(() => ({
      isRecording: rec,
      recordingStartTime: rec ? Date.now() : null,
    })),
    setGroupMembership: (fixtureDbIds, groupId) => {
      const state = get();
      const toast = (message: string, detail?: string) => state.addToast?.({ type: 'warning', message, detail });
      if (state.showLock) return;
      const invalid = fixtureDbIds.filter((id) => !Number.isSafeInteger(id) || id <= 0);
      if (invalid.length > 0) {
        toast('Assignation refusee', `Identifiants invalides : ${invalid.join(', ')}`);
        return;
      }
      const beforeGroups: DmxGroup[] = state.dmxGroups;
      const result = moveFixturesToGroup(beforeGroups, fixtureDbIds.map(String), groupId);
      if (!result) {
        toast('Assignation refusee', 'Groupe introuvable');
        return;
      }
      if (result.changed.length === 0) return;
      // Les groupes modifiés doivent avoir un id serveur : un id local créerait un doublon côté serveur.
      const unsynced = result.changed.filter((group) => !isServerGroupId(group.id));
      if (unsynced.length > 0) {
        toast('Assignation refusee', `Groupe(s) non synchronises : ${unsynced.map((group) => group.name).join(', ')}`);
        return;
      }
      // Appartenances avant / après des seuls groupes modifiés : annulation et rétablissement les rejouent.
      const before: FixtureAssignment[] = result.changed.map((group) => ({
        id: group.id,
        fixtureIds: [...(beforeGroups.find((candidate) => candidate.id === group.id)?.fixtureIds ?? [])],
      }));
      const after: FixtureAssignment[] = result.changed.map((group) => ({ id: group.id, fixtureIds: [...group.fixtureIds] }));
      const applyAssignments = (assignments: FixtureAssignment[]) => {
        set((s: ShowPlayerSlice) => ({ dmxGroups: setGroupFixtureIds(s.dmxGroups, assignments) }));
        assignments.forEach((assignment) => syncLocalGroup(api, assignment.id));
      };
      if (!isReplayingHistory()) {
        pushHistory({
          label: `Projecteurs assignes: ${beforeGroups.find((group) => group.id === groupId)?.name ?? groupId}`,
          undo: () => applyAssignments(before),
          redo: () => applyAssignments(after),
        });
      }
      applyAssignments(after);
    },
  };
};
