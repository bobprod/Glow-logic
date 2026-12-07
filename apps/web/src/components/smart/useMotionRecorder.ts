// ─────────────────────────────────────────────────────────────────────────
// useMotionRecorder — capture du mouvement pendant « Enregistrer un look avec mouvement ».
//
// Flux : start(projecteurs) photographie la lumière de départ et lance l'échantillonnage des
// canaux (toutes les 50 ms) ; stop() renvoie le look de départ et le mouvement capté.
// (Ancienne logique de SceneRecorder, sortie du composant pour être utilisée par LooksBoard.)
// ─────────────────────────────────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState } from "react";
import { dmxChannelStore } from "../../lib/dmxLiveStore";
import { captureLook, type CapturableFixture, type CapturedLook } from "../../lib/lookCapture";
import type { LightRecCapture, LightRecWrite } from "../../lib/lightRec";
import {
  finishSceneMotionCapture,
  sampleSceneMotion,
  startSceneMotionCapture,
} from "../../lib/sceneMotion";

const SAMPLE_MS = 50;

type Motion = ReturnType<typeof finishSceneMotionCapture>;

export interface MotionRecording {
  look: CapturedLook;
  motion: Motion;
}

/** Canaux suivis = tous les canaux des projecteurs enregistrés (mêmes règles que captureLook). */
function channelsOf(fixtures: CapturableFixture[]): LightRecWrite[] {
  const out: LightRecWrite[] = [];
  const seen = new Set<string>();
  for (const fixture of fixtures) {
    const universe = fixture.universe ?? 1;
    const start = fixture.start_address || fixture.startAddress || 1;
    const total = fixture.total_channels || fixture.totalChannels || 0;
    for (let i = 0; i < total; i += 1) {
      const channel = start + i;
      if (channel < 1 || channel > 512) continue;
      const key = `${universe}:${channel}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ universe, channel, value: 0 });
    }
  }
  return out;
}

export function useMotionRecorder() {
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const captureRef = useRef<LightRecCapture | null>(null);
  const startedAtRef = useRef(0);
  const lookRef = useRef<CapturedLook | null>(null);
  const channelsRef = useRef<LightRecWrite[]>([]);
  const sampleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimers = useCallback(() => {
    if (sampleTimerRef.current) clearInterval(sampleTimerRef.current);
    if (tickTimerRef.current) clearInterval(tickTimerRef.current);
    sampleTimerRef.current = null;
    tickTimerRef.current = null;
  }, []);

  // Nettoyage si le composant disparaît pendant une capture.
  useEffect(() => stopTimers, [stopTimers]);

  const start = useCallback(
    (fixtures: CapturableFixture[]) => {
      lookRef.current = captureLook(fixtures, (universe, channel) => dmxChannelStore.get(`${universe}:${channel}`) ?? 0);
      channelsRef.current = channelsOf(fixtures);
      captureRef.current = startSceneMotionCapture();
      startedAtRef.current = performance.now();
      setElapsedMs(0);
      setRecording(true);

      sampleTimerRef.current = setInterval(() => {
        const capture = captureRef.current;
        if (!capture) return;
        const t = performance.now() - startedAtRef.current;
        const writes = channelsRef.current.map((w) => ({
          universe: w.universe,
          channel: w.channel,
          value: Math.max(0, Math.min(255, Math.round(dmxChannelStore.get(`${w.universe}:${w.channel}`) ?? 0))),
        }));
        sampleSceneMotion(capture, t, writes);
      }, SAMPLE_MS);
      tickTimerRef.current = setInterval(() => setElapsedMs(performance.now() - startedAtRef.current), 200);
    },
    [],
  );

  /** Arrête la capture. Renvoie null si rien n'était en cours ; `motion` peut être null (aucun mouvement capté). */
  const stop = useCallback((): MotionRecording | null => {
    stopTimers();
    setRecording(false);
    const capture = captureRef.current;
    const look = lookRef.current;
    captureRef.current = null;
    lookRef.current = null;
    if (!capture || !look) return null;
    const motion = finishSceneMotionCapture(capture, performance.now() - startedAtRef.current);
    return { look, motion };
  }, [stopTimers]);

  return { recording, elapsedMs, start, stop };
}
