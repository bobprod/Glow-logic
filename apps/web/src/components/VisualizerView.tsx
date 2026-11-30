"use client";

import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import ThreeCanvas from "./three/ThreeCanvas";
import FixtureRenderer from "./three/FixtureRenderer";
import SafetySimulationLayer from "./three/SafetySimulationLayer";
import useStore from "../store/useStore";
import { hasDemoRig, installDemoRig, removeDemoRig } from "../lib/demoRigInstaller";

export default function VisualizerView() {
  const {
    laserArmed,
    nodes,
    previewMode,
    pyroArmed,
    setPreviewMode,
    addToast,
    fetchFixtures,
  } = useStore();
  const [rigBusy, setRigBusy] = useState(false);
  // Liste du patch à jour dès l'ouverture : le bouton « Rig de démo » en dépend.
  useEffect(() => {
    void fetchFixtures();
  }, [fetchFixtures]);
  // Le hook useStore() ci-dessus re-rend ce composant à chaque changement du patch ou du plan.
  const rigInstalled = hasDemoRig();

  const toggleDemoRig = async () => {
    if (rigBusy) return;
    setRigBusy(true);
    try {
      if (rigInstalled) {
        const result = await removeDemoRig();
        addToast({ type: "info", message: "Rig de démo retiré", detail: `${result.fixtures} fixtures, ${result.pads} scènes`, duration: 2500 });
      } else {
        const result = await installDemoRig();
        addToast({
          type: "success",
          message: "Rig de démo chargé",
          detail: `${result.fixtures} fixtures (canaux 301-482) et ${result.pads} scènes « [Démo] » dans les pads`,
          duration: 4000,
        });
      }
    } catch (error) {
      const collision = error instanceof Error && error.message === "demo_rig_address_collision";
      addToast({
        type: "error",
        message: collision ? "Adresses 301-482 déjà utilisées" : "Impossible de charger le rig de démo",
        detail: collision ? "Libérez ces canaux dans le patch (univers 1) puis réessayez." : "Vérifiez que le serveur répond.",
      });
    } finally {
      setRigBusy(false);
    }
  };

  return (
    <div className="w-full h-full bg-[#0a0c10] relative overflow-hidden">
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
        {previewMode && (
          <span className="rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-amber-200">
            Preview DMX
          </span>
        )}
        <button
          type="button"
          onClick={toggleDemoRig}
          disabled={rigBusy}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300 backdrop-blur hover:bg-white/5 disabled:opacity-50"
          title="Ajoute 12 lyres, 6 PAR, 2 machines à étincelles et 6 scènes pour essayer le simulateur sans matériel"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {rigBusy ? "..." : rigInstalled ? "Retirer le rig de démo" : "Rig de démo"}
        </button>
        <button
          type="button"
          onClick={() => setPreviewMode(!previewMode)}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[10px] font-black uppercase tracking-widest backdrop-blur ${
            previewMode
              ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
              : "border-white/10 bg-black/40 text-slate-300 hover:bg-white/5"
          }`}
        >
          {previewMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {previewMode ? "Preview" : "Live"}
        </button>
      </div>

      {/* 3D Canvas */}
      <ThreeCanvas
        cameraPosition={[10, 8, 10]}
        orbitControls={true}
        className="w-full h-full"
      >
        <FixtureRenderer nodes={nodes} />
        <SafetySimulationLayer laserArmed={laserArmed} pyroArmed={pyroArmed} />
      </ThreeCanvas>

      {/* Bottom hint bar */}
      <div className="absolute bottom-0 left-0 right-0 z-10 bg-black/60 backdrop-blur-sm border-t border-white/5 px-4 py-2 flex items-center justify-between">
        <span className="text-[10px] text-slate-500">
          Click-drag = orbiter · Molette = zoom · Double-click = reset · Click fixture = contrôler
        </span>
        <span className="text-[10px] text-cyan-500 font-mono">
          {nodes.filter((n) => n.type === "fixtureNode" || n.type === "dmxOutput").length} fixtures
        </span>
      </div>
    </div>
  );
}
