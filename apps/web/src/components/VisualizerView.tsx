"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Sparkles } from "lucide-react";
import ThreeCanvas from "./three/ThreeCanvas";
import FixtureRenderer from "./three/FixtureRenderer";
import SafetySimulationLayer from "./three/SafetySimulationLayer";
import type { CameraViewRequest } from "./three/CameraRig";
import useStore from "../store/useStore";
import { hasDemoRig, installDemoRig, removeDemoRig } from "../lib/demoRigInstaller";
import { stagePlanToWorld } from "../lib/stagePlanMapping";
import { CAMERA_VIEWS, cameraViewFor, sceneBoundsFromPoints, type CameraViewId, type Vec3 } from "../lib/cameraPresets";
import type { NodeData } from "../types/nodes";
import { useShallow } from "zustand/react/shallow";

// Position 3D d'une fixture : même repli que FixtureRenderer (grille par défaut si pas de gridPosition).
function fixturePositions(nodes: { id: string; type?: string; data: unknown }[], patched: { nodeId?: unknown; id?: unknown; gridPosition?: unknown }[]): Vec3[] {
  const fixtures = nodes.filter((n) => n.type === "fixtureNode" || n.type === "dmxOutput");
  return fixtures.map((node, index) => {
    const data = node.data as NodeData & { gridPosition?: Parameters<typeof stagePlanToWorld>[0] };
    const patchedFixture = patched.find((f) => String(f.nodeId) === node.id || String(f.id) === node.id) as
      | { gridPosition?: Parameters<typeof stagePlanToWorld>[0] }
      | undefined;
    const gridPosition = patchedFixture?.gridPosition || data.gridPosition;
    const world = stagePlanToWorld(gridPosition || { x: 50 + ((index % 4) - 1.5) * 16, y: 50 + Math.floor(index / 4) * 12, z: 5 });
    return [world.x, world.y || 5, world.z];
  });
}

export default function VisualizerView() {
  const {
    laserArmed,
    nodes,
    previewMode,
    pyroArmed,
    setPreviewMode,
    addToast,
    fetchFixtures,
    fixtures: patchedFixtures,
  } = useStore(useShallow((s) => ({ laserArmed: s.laserArmed, nodes: s.nodes, previewMode: s.previewMode, pyroArmed: s.pyroArmed, setPreviewMode: s.setPreviewMode, addToast: s.addToast, fetchFixtures: s.fetchFixtures, fixtures: s.fixtures })));
  const [rigBusy, setRigBusy] = useState(false);
  const [viewRequest, setViewRequest] = useState<CameraViewRequest | null>(null);
  const [activeView, setActiveView] = useState<CameraViewId>("iso");
  // Bornes recalculées quand le patch change : les points de vue suivent la scène, sans valeur fixe.
  const sceneBounds = useMemo(
    () => sceneBoundsFromPoints(fixturePositions(nodes, patchedFixtures as { nodeId?: unknown; id?: unknown; gridPosition?: unknown }[])),
    [nodes, patchedFixtures],
  );

  const showView = (id: CameraViewId) => {
    setActiveView(id);
    setViewRequest((previous) => ({ view: cameraViewFor(id, sceneBounds), nonce: (previous?.nonce ?? 0) + 1 }));
  };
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
    <div
      className="w-full h-full bg-[#0a0c10] relative overflow-hidden"
      onDoubleClick={(event) => {
        // Double-clic sur le fond 3D : retour à la vue ISO. Les fixtures gardent leur propre clic.
        if (event.target instanceof HTMLCanvasElement) showView("iso");
      }}
    >
      {/* Points de vue prédéfinis */}
      <div className="absolute bottom-12 left-4 z-20 flex items-center overflow-hidden rounded-lg border border-white/10 bg-black/40 backdrop-blur">
        {CAMERA_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            title={view.title}
            aria-pressed={activeView === view.id}
            onClick={() => showView(view.id)}
            className={`px-3 py-2 text-[10px] font-black uppercase tracking-widest ${
              activeView === view.id ? "bg-cyan-400/15 text-cyan-200" : "text-slate-300 hover:bg-white/5"
            }`}
          >
            {view.label}
          </button>
        ))}
      </div>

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
        viewRequest={viewRequest}
      >
        <FixtureRenderer nodes={nodes} />
        <SafetySimulationLayer laserArmed={laserArmed} pyroArmed={pyroArmed} />
      </ThreeCanvas>

      {/* Bottom hint bar */}
      <div className="absolute bottom-0 left-0 right-0 z-10 bg-black/60 backdrop-blur-sm border-t border-white/5 px-4 py-2 flex items-center justify-between">
        <span className="text-[10px] text-slate-500">
          Click-drag = orbiter · Molette = zoom · Double-click = reset (ISO) · Click fixture = contrôler
        </span>
        <span className="text-[10px] text-cyan-500 font-mono">
          {nodes.filter((n) => n.type === "fixtureNode" || n.type === "dmxOutput").length} fixtures
        </span>
      </div>
    </div>
  );
}
