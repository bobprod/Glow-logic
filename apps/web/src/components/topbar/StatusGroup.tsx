"use client";

import React, { useEffect, useRef, useState } from "react";
import useStore from "../../store/useStore";
import { socket } from "../../lib/socket";
import { API_BASE } from "../../lib/config";
import DmxStatusBadge from "../smart/DmxStatusBadge";
import HazardArmButton from "../HazardArmButton";
import { useShallow } from "zustand/react/shallow";

// Zone droite : armement LASER / PYRO, pastille Sorties (DMX), état du backend et scène active.
export default function StatusGroup({ onOpenSettings }: { onOpenSettings: () => void }) {
  const {
    appMode,
    previewMode,
    smartPads,
    smartActiveScene,
    setLaserArmed,
    setPyroArmed,
    addToast,
  } = useStore(useShallow((s) => ({ appMode: s.appMode, previewMode: s.previewMode, smartPads: s.smartPads, smartActiveScene: s.smartActiveScene, setLaserArmed: s.setLaserArmed, setPyroArmed: s.setPyroArmed, addToast: s.addToast })));
  const [backendConnected, setBackendConnected] = useState(false);
  const previousSafetyRef = useRef<{ laserArmed: boolean; pyroArmed: boolean } | null>(null);
  const activeSceneName = smartPads.find((pad) => pad.qlcWidget === smartActiveScene)?.name || "-";

  useEffect(() => {
    setBackendConnected(socket.connected);
    const onConnect = () => setBackendConnected(true);
    const onDisconnect = () => setBackendConnected(false);
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  useEffect(() => {
    const applySafetyStatus = (status: { laserArmed?: boolean; pyroArmed?: boolean }) => {
      const next = {
        laserArmed: Boolean(status.laserArmed),
        pyroArmed: Boolean(status.pyroArmed),
      };
      const previous = previousSafetyRef.current;
      if (previous?.laserArmed && !next.laserArmed) {
        addToast({ type: "info", message: "Laser desarme", detail: "Armement desactive ou expire.", duration: 3500 });
      }
      if (previous?.pyroArmed && !next.pyroArmed) {
        addToast({ type: "info", message: "Pyro desarme", detail: "Armement desactive ou expire.", duration: 3500 });
      }
      previousSafetyRef.current = next;
      setLaserArmed(next.laserArmed);
      setPyroArmed(next.pyroArmed);
    };

    const refreshSafetyStatus = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/safety/status`);
        if (!response.ok) return;
        applySafetyStatus(await response.json() as { laserArmed?: boolean; pyroArmed?: boolean });
      } catch {
        // The local store remains the source of truth if the backend is offline.
      }
    };

    refreshSafetyStatus();
    const timer = setInterval(refreshSafetyStatus, 3000);
    socket.on("safety_status", applySafetyStatus);
    return () => {
      clearInterval(timer);
      socket.off("safety_status", applySafetyStatus);
    };
  }, [addToast, setLaserArmed, setPyroArmed]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
      <HazardArmButton hazard="laser" />
      <HazardArmButton hazard="pyro" />

      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Sorties</span>
        <DmxStatusBadge backendConnected={backendConnected} previewMode={previewMode} onConfigure={onOpenSettings} />
      </div>

      {appMode === "smart" && (
        <div className="flex items-center gap-2 shrink-0">
          <div
            title={backendConnected ? "Backend connecté" : "Backend déconnecté"}
            className="flex items-center gap-1.5 rounded-xl border border-white/5 bg-black/40 px-2.5 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400"
          >
            <span className={`h-2 w-2 rounded-full ${backendConnected ? "bg-green-400 shadow-[0_0_7px_#4ade80]" : "bg-red-400 shadow-[0_0_7px_#f87171]"}`} />
            Backend
          </div>
          <div
            title={`Scène qui tourne : ${activeSceneName}`}
            className="max-w-[120px] truncate rounded-xl border border-white/5 bg-black/40 px-2.5 py-1.5 text-[10px] font-mono font-black text-cyan-300"
          >
            Scène : {activeSceneName}
          </div>
        </div>
      )}
    </div>
  );
}
