import { StateCreator } from 'zustand';
import { DEFAULT_PIXELMAP_CONFIG, PixelMapConfig } from '../../lib/pixelMapEngine';

export interface PixelMapSlice {
    pixelMap: { enabled: boolean } & PixelMapConfig;
    setPixelMapEnabled: (v: boolean) => void;
    setPixelMapConfig: (patch: Partial<PixelMapConfig>) => void;
}

export const createPixelMapSlice: StateCreator<PixelMapSlice, [], [], PixelMapSlice> = (set) => ({
    pixelMap: { enabled: false, ...DEFAULT_PIXELMAP_CONFIG },
    setPixelMapEnabled: (v) => set((state) => ({
        pixelMap: { ...state.pixelMap, enabled: v },
    })),
    setPixelMapConfig: (patch) => set((state) => ({
        pixelMap: { ...state.pixelMap, ...patch },
    })),
});
