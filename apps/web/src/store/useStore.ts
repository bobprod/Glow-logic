import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import { createUISlice, UISlice } from "./slices/uiSlice";
import { createMidiSlice, MidiSlice, MidiMapping } from "./slices/midiSlice";
import {
  createSmartModeSlice,
  SmartModeSlice,
  SmartPad,
  SmartWidget,
  SmartWidgetType,
  VjShaderMode,
  migratePadMidiMappings,
  onPatchProblem,
  patchSync,
  normalizeSmartPads,
  normalizeSmartWidgets,
} from "./slices/smartModeSlice";
import { createReactFlowSlice, ReactFlowSlice } from "./slices/reactFlowSlice";
import { createProjectSlice, ProjectSlice } from "./slices/projectSlice";
import { createTimelineSlice, TimelineSlice } from "./slices/timelineSlice";
import { createToastSlice, ToastSlice } from "./slices/toastSlice";
import { createShowPlayerSlice, migrateGroupState, ShowPlayerSlice } from "./slices/showPlayerSlice";
import { createOscillatorSlice, OscillatorSlice } from "./slices/oscillatorSlice";
import { createEffectLayerSlice, EffectLayerSlice } from "./slices/effectLayerSlice";
import { createPixelMapSlice, PixelMapSlice } from "./slices/pixelMapSlice";
import { socket } from "../lib/socket";

type StoreState = UISlice &
  MidiSlice &
  SmartModeSlice &
  ReactFlowSlice &
  ProjectSlice &
  TimelineSlice &
  ToastSlice &
  ShowPlayerSlice &
  OscillatorSlice &
  EffectLayerSlice &
  PixelMapSlice;

// Persistance différée : le store est sérialisé en entier à chaque modification, ce qui devient
// coûteux pendant un geste continu (fader MIDI, curseur). On n'écrit que la dernière valeur,
// 250 ms après la dernière modification, et on force l'écriture à la fermeture de la page.
const PERSIST_DELAY_MS = 250;
const pendingWrites = new Map<string, unknown>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function flushPersistedState() {
  persistTimer = null;
  pendingWrites.forEach((value, name) => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      /* quota ou stockage indisponible : l'état reste en mémoire */
    }
  });
  pendingWrites.clear();
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flushPersistedState);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushPersistedState();
  });
}

const debouncedStorage: PersistStorage<any> = {
  getItem: (name) => {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(name);
    return raw ? JSON.parse(raw) : null;
  },
  setItem: (name, value) => {
    pendingWrites.set(name, value);
    if (persistTimer === null) persistTimer = setTimeout(flushPersistedState, PERSIST_DELAY_MS);
  },
  removeItem: (name) => {
    pendingWrites.delete(name);
    if (typeof localStorage !== "undefined") localStorage.removeItem(name);
  },
};

const useStore = create<StoreState>()(
  persist(
    (set, get, api) => ({
      ...createUISlice(set, get, api),
      ...createMidiSlice(set, get, api),
      ...createSmartModeSlice(set, get, api),
      ...createReactFlowSlice(set, get, api),
      ...createProjectSlice(set, get, api),
      ...createTimelineSlice(set, get, api),
      ...createToastSlice(set, get, api),
      ...createShowPlayerSlice(set, get, api),
      ...createOscillatorSlice(set, get, api),
      ...createEffectLayerSlice(set, get, api),
      ...createPixelMapSlice(set, get, api),
    }),
    {
      name: "glow-logic-storage",
      storage: debouncedStorage,
      partialize: (state) => ({
        nodes: state.nodes,
        edges: state.edges,
        appMode: state.appMode,
        proView: state.proView,
        designStep: state.designStep,
        isDesignRailCollapsed: state.isDesignRailCollapsed,
        smartSidebarPanel: state.smartSidebarPanel,
        showLock: state.showLock,
        timelineHeight: state.timelineHeight,
        snapEnabled: state.snapEnabled,
        bpmGridVisible: state.bpmGridVisible,
        fadeSeconds: state.fadeSeconds,
        effectSpeed: state.effectSpeed,
        focusMode: state.focusMode,
        laserArmed: state.laserArmed,
        pyroArmed: state.pyroArmed,
        dmxOutputs: state.dmxOutputs,
        networkState: state.networkState,
        smartBlackout: state.smartBlackout,
        blackout: state.blackout,
        masterDimmer: state.masterDimmer,
        fixtureEngine: state.fixtureEngine,
        fixtureEngineLayered: state.fixtureEngineLayered,
        smartAutoPilot: state.smartAutoPilot,
        smartActiveScene: state.smartActiveScene,
        smartZoneValues: state.smartZoneValues,
        smartZoneMappings: state.smartZoneMappings,
        smartPads: state.smartPads,
        smartWidgets: state.smartWidgets,
        smartPadColumns: state.smartPadColumns,
        activePadPage: state.activePadPage,
        smartPadViewMode: state.smartPadViewMode,
        stagePlanHidden: state.stagePlanHidden,
        midiMappings: state.midiMappings,
        currentProjectName: state.currentProjectName,
        clips: state.clips,
        markers: state.markers,
        automationTracks: state.automationTracks,
        duration: state.duration,
        zoom: state.zoom,
        viewStart: state.viewStart,
        playlist: state.playlist,
        dmxGroups: state.dmxGroups,
        groupPresets: state.groupPresets,
        groupLevels: state.groupLevels,
        groupMutes: state.groupMutes,
        groupColors: state.groupColors,
        masterVolume: state.masterVolume,
        audioSource: state.audioSource,
        vjShaderMode: state.vjShaderMode,
        vjShaderIntensity: state.vjShaderIntensity,
        projectionActive: state.projectionActive,
        resolumeHost: state.resolumeHost,
        resolumePort: state.resolumePort,
        resolumeLayer: state.resolumeLayer,
        resolumeClip: state.resolumeClip,
        resolumeOpacity: state.resolumeOpacity,
        oscillators: state.oscillators,
        effectLayers: state.effectLayers,
        groupMaxIntensity: state.groupMaxIntensity,
        pixelMap: state.pixelMap,
      }),
      onRehydrateStorage: () => (rehydratedState) => {
        if (!rehydratedState) return;
        if (rehydratedState.appMode !== 'smart' && rehydratedState.appMode !== 'creator') {
          rehydratedState.appMode = 'smart';
        }
        const persistedSidebarPanel = rehydratedState.smartSidebarPanel as unknown;
        if (persistedSidebarPanel === 'scenes') {
          rehydratedState.smartSidebarPanel = 'widgets';
        }
        if (!['widgets', 'inspector', 'aiInspector', 'aiLight'].includes(String(persistedSidebarPanel))) {
          rehydratedState.smartSidebarPanel = 'widgets';
        }
        rehydratedState.openTool = null;
        // Étape « Placer » supprimée : elle est maintenant dans Programmer.
        if ((rehydratedState.designStep as string) === 'place') rehydratedState.designStep = 'program';
        // Étape « Avancé » (éditeur de nœuds) supprimée : une ancienne sauvegarde revient à Programmer.
        if ((rehydratedState.designStep as string) === 'advanced') rehydratedState.designStep = 'program';
        rehydratedState.livePerformanceMode = false;
        rehydratedState.smartPads = normalizeSmartPads(rehydratedState.smartPads);
        rehydratedState.midiMappings = migratePadMidiMappings(rehydratedState.midiMappings, rehydratedState.smartPads);
        rehydratedState.smartWidgets = normalizeSmartWidgets(rehydratedState.smartWidgets);
        rehydratedState.activePadPage = Math.max(0, Math.min(3, Number(rehydratedState.activePadPage ?? 0)));
        rehydratedState.smartPadViewMode = rehydratedState.smartPadViewMode === 'midi' ? 'midi' : 'visual';
        rehydratedState.stagePlanHidden = Array.isArray(rehydratedState.stagePlanHidden)
          ? rehydratedState.stagePlanHidden.map(String)
          : [];
        rehydratedState.stagePlanEditMode = false;
        rehydratedState.previewMode = false;
        Object.assign(rehydratedState, migrateGroupState({
          dmxGroups: rehydratedState.dmxGroups,
          groupLevels: rehydratedState.groupLevels,
          groupMutes: rehydratedState.groupMutes,
          groupColors: rehydratedState.groupColors,
          groupPresets: rehydratedState.groupPresets,
        }));
        const blackoutActive = Boolean(rehydratedState.blackout || rehydratedState.smartBlackout);
        rehydratedState.blackout = blackoutActive;
        rehydratedState.smartBlackout = blackoutActive;
        rehydratedState.masterDimmer = Math.max(0, Math.min(255, Number(rehydratedState.masterDimmer ?? 255)));
        rehydratedState.dmxOutputs = {
          artNet: Boolean(rehydratedState.dmxOutputs?.artNet ?? true),
          usbDmx: Boolean(rehydratedState.dmxOutputs?.usbDmx ?? false),
        };
        rehydratedState.laserArmed = Boolean(rehydratedState.laserArmed ?? false);
        rehydratedState.pyroArmed = Boolean(rehydratedState.pyroArmed ?? false);
        rehydratedState.snapEnabled = Boolean(rehydratedState.snapEnabled ?? false);
        rehydratedState.bpmGridVisible = Boolean(rehydratedState.bpmGridVisible ?? false);
      },
    },
  ),
);

if (typeof window !== "undefined") {
  useStore.subscribe((state, previous) => {
    if (state.nodes !== previous.nodes) patchSync.nodesChanged(state.nodes);
  });
  // Un autre navigateur a changé le patch, ou la connexion revient : on relit les fiches.
  socket.on("patch_changed", () => useStore.getState().refreshPatch());
  socket.on("connect", () => useStore.getState().refreshPatch());
  onPatchProblem((result) => {
    useStore.getState().addToast({
      type: "warning",
      message: "Patch non enregistré",
      detail: result === "offline"
        ? "Le serveur ne répond pas. Le réglage repartira au retour de la connexion."
        : "Le serveur a refusé ce réglage : l'ancienne valeur revient.",
    });
    if (result === "refused") useStore.getState().refreshPatch();
  });
}

export default useStore;
export type { SmartPad, SmartWidget, SmartWidgetType, VjShaderMode, MidiMapping };
export type { DmxGroup, GroupPreset } from "./slices/showPlayerSlice";
export type { TimelineClip } from "./slices/timelineSlice";
export type { Toast, ToastType } from "./slices/toastSlice";
export type {
  AutomationTrackContract,
  DmxChannel,
  DmxOutputsConfig,
  FixtureProfile,
  Keyframe,
  MediaClip,
  NetworkState,
  PatchedFixture,
  TimelineProject,
} from "../types/dmx";
