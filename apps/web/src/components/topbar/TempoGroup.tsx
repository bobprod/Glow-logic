"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, Link2, RadioTower } from "lucide-react";
import useStore from "../../store/useStore";
import { socket } from "../../lib/socket";
import { API_BASE } from "../../lib/config";
import { calcBPM, MAX_TAPS } from "../../utils/bpm";
import type { SyncStatus } from "./topBarUtils";
import { useShallow } from "zustand/react/shallow";

// Zone centre, premier bloc : tempo BPM (TAP) et sync externe (SYNC).
export default function TempoGroup() {
  const { bpm, setBpm, addToast } = useStore(useShallow((s) => ({ bpm: s.bpm, setBpm: s.setBpm, addToast: s.addToast })));
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [syncSource, setSyncSource] = useState("manual");
  const [syncBusy, setSyncBusy] = useState(false);
  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [syncPos, setSyncPos] = useState<{ top: number; left: number } | null>(null);
  const syncBtnRef = useRef<HTMLButtonElement>(null);
  const syncPanelRef = useRef<HTMLDivElement>(null);
  const tapTimesRef = useRef<number[]>([]);

  // Fermeture du panneau Sync : clic en dehors ou touche Échap.
  useEffect(() => {
    if (!showSyncPanel) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (syncBtnRef.current?.contains(target) || syncPanelRef.current?.contains(target)) return;
      setShowSyncPanel(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowSyncPanel(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showSyncPanel]);

  const toggleSyncPanel = () => {
    if (!showSyncPanel && syncBtnRef.current) {
      const rect = syncBtnRef.current.getBoundingClientRect();
      setSyncPos({ top: rect.bottom + 8, left: Math.max(8, rect.left) });
    }
    setShowSyncPanel((open) => !open);
  };

  useEffect(() => {
    const applySyncStatus = (state: SyncStatus) => {
      setSyncStatus(state);
      setSyncSource(state.source || "manual");
      if (state.enabled && state.trustExternalBpm && Number.isFinite(state.bpm)) {
        setBpm(state.bpm);
        socket.emit("smart:bpm", { bpm: state.bpm });
      }
    };

    const refresh = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/sync/status`);
        if (!response.ok) return;
        applySyncStatus(await response.json());
      } catch {
        setSyncStatus(null);
      }
    };

    refresh();
    const timer = setInterval(refresh, 3000);
    socket.on("sync:bpm", applySyncStatus);
    socket.on("sync:status", applySyncStatus);
    return () => {
      clearInterval(timer);
      socket.off("sync:bpm", applySyncStatus);
      socket.off("sync:status", applySyncStatus);
    };
  }, [setBpm]);

  const saveSyncConfig = async (updates: Partial<SyncStatus>) => {
    setSyncBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/sync/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: updates.enabled ?? syncStatus?.enabled ?? false,
          trustExternalBpm: updates.trustExternalBpm ?? syncStatus?.trustExternalBpm ?? true,
          source: updates.source ?? syncSource,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sync impossible");
      setSyncStatus(data);
      setSyncSource(data.source || "manual");
      addToast({
        type: "success",
        message: data.enabled ? "Sync externe active" : "Sync externe desactivee",
        detail: `${data.source} · ${Number(data.bpm || bpm).toFixed(1)} BPM`,
      });
    } catch (error: any) {
      addToast({ type: "error", message: "Sync externe indisponible", detail: error.message });
    } finally {
      setSyncBusy(false);
    }
  };

  const pushManualSyncBpm = async () => {
    setSyncBusy(true);
    try {
      const response = await fetch(`${API_BASE}/api/sync/bpm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bpm, source: syncSource, confidence: 1 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "BPM sync refuse");
      setSyncStatus(data);
      addToast({ type: "success", message: "BPM envoye au moteur sync", detail: `${data.bpm.toFixed(1)} BPM` });
    } catch (error: any) {
      addToast({ type: "error", message: "BPM sync echoue", detail: error.message });
    } finally {
      setSyncBusy(false);
    }
  };

  // BPM TAP Handler
  const handleTap = () => {
    const now = Date.now();
    let newTaps = [...tapTimesRef.current, now];

    // Reset if gap > 2 seconds
    if (newTaps.length > 1 && now - newTaps[newTaps.length - 2] > 2000) {
      newTaps = [now];
    }
    if (newTaps.length > MAX_TAPS) {
      newTaps.shift();
    }

    tapTimesRef.current = newTaps;

    const calculatedBpm = calcBPM(newTaps);
    if (calculatedBpm > 0) {
      setBpm(calculatedBpm);
      socket.emit("smart:bpm", { bpm: calculatedBpm });
    }

    // Small tap animation on the button
    const btn = document.getElementById("tap-btn");
    if (btn) {
      btn.classList.add("scale-95", "bg-cyan-500/20");
      setTimeout(() => btn.classList.remove("scale-95", "bg-cyan-500/20"), 100);
    }
  };

  return (
    <div className="flex items-center gap-2 shrink-0">
      {/* BPM */}
      <div className="flex items-center gap-0 bg-black/40 rounded-xl border border-white/5 overflow-hidden">
        <button
          id="tap-btn"
          onClick={handleTap}
          className="flex h-9 w-9 items-center justify-center hover:bg-white/5 text-slate-400 hover:text-white transition-all border-r border-white/5"
          title="TAP BPM"
          aria-label="Taper le tempo (TAP BPM)"
        >
          <Activity className="w-3.5 h-3.5" />
        </button>
        <div className="px-3 py-1.5 text-center flex flex-col items-center justify-center min-w-[80px]">
          <span className="text-[10px] text-slate-500 font-bold tracking-widest leading-none mb-0.5">BPM</span>
          <span className="text-cyan-400 font-mono text-xs leading-none font-bold">{bpm.toFixed(1)}</span>
        </div>
      </div>

      <div className="relative">
        <button
          ref={syncBtnRef}
          onClick={toggleSyncPanel}
          aria-expanded={showSyncPanel}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all border ${
            syncStatus?.enabled
              ? syncStatus.online
                ? "bg-green-500/10 border-green-500/30 text-green-400"
                : "bg-cyan-500/10 border-cyan-500/25 text-cyan-300"
              : "bg-black/40 border-white/5 text-slate-400 hover:text-white"
          }`}
          title="Sync DJ / Ableton / OS2L"
        >
          {syncStatus?.online ? <RadioTower className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
          <span className="hidden xl:inline">SYNC</span>
        </button>

        {showSyncPanel && syncPos && typeof document !== "undefined" && createPortal(
          <div
            ref={syncPanelRef}
            role="dialog"
            aria-label="Sync externe"
            style={{ top: syncPos.top, left: syncPos.left }}
            className="fixed z-[70] w-80 rounded-2xl border border-white/10 bg-[#0a0c10]/75 p-4 shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-white text-xs font-black uppercase tracking-widest">Sync externe</h3>
                <p className="text-[10px] text-slate-500 font-semibold mt-1">Ableton Link, OS2L, VirtualDJ, rekordbox, Serato.</p>
              </div>
              <button
                onClick={() => setShowSyncPanel(false)}
                className="text-slate-500 hover:text-white text-xs font-black"
              >
                X
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px] mb-3">
              <div className="bg-black/30 border border-white/5 rounded-xl px-3 py-2">
                <span className="block text-slate-500 font-black uppercase tracking-widest">BPM</span>
                <span className="text-cyan-400 font-mono font-black">{(syncStatus?.bpm || bpm).toFixed(1)}</span>
              </div>
              <div className="bg-black/30 border border-white/5 rounded-xl px-3 py-2">
                <span className="block text-slate-500 font-black uppercase tracking-widest">Etat</span>
                <span className={syncStatus?.online ? "text-green-400 font-black" : "text-slate-400 font-black"}>
                  {syncStatus?.online ? "Signal" : syncStatus?.enabled ? "En attente" : "Off"}
                </span>
              </div>
            </div>

            <label className="block text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Source</label>
            <select
              value={syncSource}
              onChange={(event) => {
                setSyncSource(event.target.value);
                saveSyncConfig({ source: event.target.value });
              }}
              className="w-full bg-[#0a0c10] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-bold focus:outline-none mb-3"
            >
              <option value="manual">Manual / Tap</option>
              <option value="midi_clock">MIDI Clock</option>
              <option value="ableton_link">Ableton Link bridge</option>
              <option value="os2l">OS2L / VirtualDJ</option>
              <option value="virtualdj">VirtualDJ</option>
              <option value="rekordbox">rekordbox</option>
              <option value="serato">Serato</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => saveSyncConfig({ enabled: !syncStatus?.enabled })}
                disabled={syncBusy}
                className={`min-h-[38px] rounded-xl border text-xs font-black transition-all disabled:opacity-50 ${
                  syncStatus?.enabled
                    ? "bg-green-500/10 border-green-500/30 text-green-300"
                    : "bg-black/40 border-white/10 text-white hover:bg-white/5"
                }`}
              >
                {syncStatus?.enabled ? "Actif" : "Activer"}
              </button>
              <button
                onClick={() => saveSyncConfig({ trustExternalBpm: !syncStatus?.trustExternalBpm })}
                disabled={syncBusy}
                className={`min-h-[38px] rounded-xl border text-xs font-black transition-all disabled:opacity-50 ${
                  syncStatus?.trustExternalBpm
                    ? "bg-cyan-500/10 border-cyan-500/30 text-cyan-300"
                    : "bg-black/40 border-white/10 text-white hover:bg-white/5"
                }`}
              >
                Auto BPM
              </button>
              <button
                onClick={pushManualSyncBpm}
                disabled={syncBusy}
                className="col-span-2 min-h-[38px] rounded-xl bg-black/40 border border-white/10 text-white text-xs font-black hover:bg-white/5 disabled:opacity-50"
              >
                Envoyer BPM actuel
              </button>
            </div>
          </div>,
          document.body,
        )}
      </div>
    </div>
  );
}
