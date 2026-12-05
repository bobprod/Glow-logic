// ─────────────────────────────────────────────────────────────────────────
// SceneRecorder — « Enregistrer la scène » (étape Programmer, bande CONTROLES).
//
// Flux : on sélectionne des projecteurs dans le plan, on applique un look, on bouge
// (manette ou réglages), puis REC. Le clic suivant arrête et crée un pad « scène » :
// la lumière de départ (look) + le mouvement enregistré pendant la capture.
// Le pad rejoue ce mouvement en boucle tant qu'il est actif (un appui lance, un
// appui arrête — voir triggerSmartPad).
// ─────────────────────────────────────────────────────────────────────────
import { useEffect, useRef, useState } from "react";
import { Circle, Square } from "lucide-react";
import useStore from "../../store/useStore";
import { dmxChannelStore } from "../../lib/dmxLiveStore";
import { captureLook, type CapturableFixture } from "../../lib/lookCapture";
import type { LightRecCapture, LightRecWrite } from "../../lib/lightRec";
import {
  finishSceneMotionCapture,
  sampleSceneMotion,
  startSceneMotionCapture,
} from "../../lib/sceneMotion";

const SAMPLE_MS = 50;
const SLOTS_PER_PAGE = 16;

/** Canaux suivis = tous les canaux des projecteurs sélectionnés (mêmes règles que captureLook). */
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

export default function SceneRecorder() {
  const fixtures = useStore((s) => s.fixtures) as CapturableFixture[];
  const selectedIds = useStore((s) => s.selectedFixtureIds) as string[];
  const smartPads = useStore((s) => s.smartPads);
  const addSmartPad = useStore((s) => s.addSmartPad);
  const addToast = useStore((s) => s.addToast);

  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const captureRef = useRef<LightRecCapture | null>(null);
  const startedAtRef = useRef(0);
  const lookRef = useRef<{ dmxValues: Record<number, number>; dmxCommands: Array<{ universe: number; channel: number; value: number }> } | null>(null);
  const channelsRef = useRef<LightRecWrite[]>([]);
  const sampleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const selected = fixtures.filter((f) => selectedIds.includes(String((f as { id?: unknown }).id)));
  const canRecord = selected.length > 0;

  const stopTimers = () => {
    if (sampleTimerRef.current) clearInterval(sampleTimerRef.current);
    if (tickTimerRef.current) clearInterval(tickTimerRef.current);
    sampleTimerRef.current = null;
    tickTimerRef.current = null;
  };

  // Nettoyage si le composant disparaît pendant une capture.
  useEffect(() => stopTimers, []);

  const start = () => {
    if (!canRecord) {
      addToast({ type: "warning", message: "Aucun projecteur sélectionné", detail: "Sélectionnez des projecteurs dans le plan de feu." });
      return;
    }
    const look = captureLook(selected, (universe, channel) => dmxChannelStore.get(`${universe}:${channel}`) ?? 0);
    lookRef.current = look;
    channelsRef.current = channelsOf(selected);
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
  };

  const stop = () => {
    stopTimers();
    setRecording(false);
    const capture = captureRef.current;
    const look = lookRef.current;
    captureRef.current = null;
    if (!capture || !look) return;

    const endMs = performance.now() - startedAtRef.current;
    const motion = finishSceneMotionCapture(capture, endMs);
    const index = smartPads.length + 1;
    const name = `Scène ${index}`;

    // Emplacement libre : première case libre sur la page 1 (même règle que LooksBoard).
    const used = new Set(smartPads.map((p) => `${p.page}:${p.slot}`));
    let page = 0;
    let slot = 0;
    outer: for (let candidate = 0; candidate < 64; candidate += 1) {
      const p = Math.floor(candidate / SLOTS_PER_PAGE);
      const s = candidate % SLOTS_PER_PAGE;
      if (!used.has(`${p}:${s}`)) {
        page = p;
        slot = s;
        break outer;
      }
    }

    addSmartPad({
      id: Date.now(),
      name,
      color: "bg-violet-500",
      textColor: "text-violet-300",
      iconName: "Circle",
      qlcPage: 1,
      qlcWidget: 80 + page * SLOTS_PER_PAGE + slot,
      dmxValues: look.dmxValues,
      ...(look.dmxCommands.length > 0 ? { dmxCommands: look.dmxCommands } : {}),
      ...(motion ? { motion } : {}),
      midiNote: -1,
      midiChannel: 1,
      gridCol: slot % 4,
      gridRow: Math.floor(slot / 4),
      gridW: 1,
      gridH: 1,
      page,
      slot,
    });

    addToast({
      type: "success",
      message: `${name} enregistrée`,
      detail: motion
        ? `Mouvement de ${(motion.durationMs / 1000).toFixed(1)} s · un appui sur le pad lance la scène`
        : "Aucun mouvement capté : la scène garde seulement le look de départ",
    });
  };

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-white/5 bg-black/30 px-3 py-1.5 md:gap-3 md:px-4 md:py-2">
      <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Scène</span>
      {!recording ? (
        <button
          type="button"
          onClick={start}
          disabled={!canRecord}
          title={canRecord ? "Garde la lumière et le mouvement des projecteurs sélectionnés" : "Sélectionnez d'abord des projecteurs dans le plan"}
          className="flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-red-100 transition-colors hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Circle className="h-3 w-3 fill-current" />
          Enregistrer la scène
        </button>
      ) : (
        <button
          type="button"
          onClick={stop}
          className="flex items-center gap-1.5 rounded-lg border border-red-400/60 bg-red-500/30 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-white"
        >
          <Square className="h-3 w-3 fill-current" />
          Arrêter · {(elapsedMs / 1000).toFixed(1)} s
        </button>
      )}
      <span className="hidden truncate text-[10px] text-slate-500 md:inline">
        {canRecord ? `${selected.length} projecteur(s) sélectionné(s)` : "Sélectionnez des projecteurs dans le plan"}
      </span>
    </div>
  );
}
