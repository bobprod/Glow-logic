import { StateCreator } from 'zustand';
import {
  DEFAULT_EFFECT_LAYER,
  EffectLayer,
  normalizeMaxIntensity,
  setPadLayersEnabled,
} from '../../lib/effectLayers';

export interface EffectLayerSlice {
    /** Couches d'effets empilables, évaluées dans l'ordre du tableau. */
    effectLayers: EffectLayer[];
    /** Plafond d'intensité par groupe (id de DmxGroup), en %, 0..100. Absent = 100. */
    groupMaxIntensity: Record<string, number>;
    addEffectLayer: (patch?: Partial<EffectLayer>) => string;
    updateEffectLayer: (id: string, patch: Partial<EffectLayer>) => void;
    setEffectLayerEnabled: (id: string, enabled: boolean) => void;
    removeEffectLayer: (id: string) => void;
    setPadEnabled: (slot: number, enabled: boolean) => void;
    setGroupMaxIntensity: (groupId: string, percent: number) => void;
}

let effectLayerCounter = 0;

const createEffectLayerId = (): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `layer-${crypto.randomUUID()}`;
    }
    effectLayerCounter += 1;
    return `layer-${effectLayerCounter}`;
};

export const createEffectLayerSlice: StateCreator<EffectLayerSlice, [], [], EffectLayerSlice> = (set) => ({
    effectLayers: [],
    groupMaxIntensity: {},
    addEffectLayer: (patch) => {
        const id = createEffectLayerId();
        set((state) => ({
            effectLayers: [
                ...state.effectLayers,
                { ...DEFAULT_EFFECT_LAYER, ...patch, id, targets: [...(patch?.targets ?? [])] },
            ],
        }));
        return id;
    },
    updateEffectLayer: (id, patch) => set((state) => ({
        effectLayers: state.effectLayers.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    })),
    setEffectLayerEnabled: (id, enabled) => set((state) => ({
        effectLayers: state.effectLayers.map((layer) => (layer.id === id ? { ...layer, enabled } : layer)),
    })),
    removeEffectLayer: (id) => set((state) => ({
        effectLayers: state.effectLayers.filter((layer) => layer.id !== id),
    })),
    setPadEnabled: (slot, enabled) => set((state) => ({
        effectLayers: setPadLayersEnabled(state.effectLayers, slot, enabled),
    })),
    setGroupMaxIntensity: (groupId, percent) => set((state) => ({
        groupMaxIntensity: { ...state.groupMaxIntensity, [groupId]: normalizeMaxIntensity(percent) },
    })),
});
