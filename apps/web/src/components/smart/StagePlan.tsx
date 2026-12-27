"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, MapPinned, MousePointer2, Pencil, Plus, Settings2, Trash2 } from "lucide-react";
import useStore, { type DmxGroup, type PatchedFixture } from "../../store/useStore";
import { normalizeStageGridPosition, type StageGridPosition } from "../../lib/stagePlanMapping";
import {
  IDENTITY_VIEW,
  SNAP_PERCENT,
  alignItems,
  clampView,
  distributeItems,
  isLassoDrag,
  itemsInRect,
  mergeSelection,
  normalizeRect,
  nudgeItems,
  nudgeStep,
  panBy,
  screenToPercent,
  wheelFactor,
  zoomAt,
  type AlignMode,
  type PlanItem,
  type PositionPatch,
  type View,
} from "../../lib/stagePlanTools";
import { redoHistory, runGrouped, undoHistory } from "../../store/history";
import { fixtureDbId, getGroupForFixture, resolveFixtureClick } from "../../lib/groupSelectors";
import PadSurfacePanel from "./PadSurfacePanel";
import LiveFixtureLight from "./LiveFixtureLight";
import { useShallow } from "zustand/react/shallow";

function fixtureKey(fixture: PatchedFixture) {
  return String(fixture.nodeId || fixture.id);
}

function isMovingFixture(fixture: PatchedFixture) {
  return fixture.channels.some((channel) => channel.type === "pan" || channel.type === "tilt");
}

function snap(value: number) {
  return Math.round(value / SNAP_PERCENT) * SNAP_PERCENT;
}

function defaultPositionForFixture(fixture: PatchedFixture, index: number, total: number): StageGridPosition {
  const moving = isMovingFixture(fixture);
  const row = moving ? 16 : 82 - ((index % 3) * 16);
  const spread = Math.max(1, total - 1);
  return normalizeStageGridPosition({
    x: total === 1 ? 50 : 12 + ((index % total) / spread) * 76,
    y: row,
    z: moving ? 4.8 : 2.8,
  });
}

// Groupe du projecteur, par id DB uniquement (jamais nodeId : clés hétérogènes = pastille instable).
function resolveGroupForFixture(fixture: PatchedFixture, groups: DmxGroup[]) {
  const dbId = fixtureDbId(fixture);
  return dbId === null ? undefined : getGroupForFixture(groups, dbId);
}

export interface StagePlanProps {
  capabilities?: "perform" | "build";
  /**
   * Impose le rôle du plan en Design : true = édition (étape Placer), false = sélection (étape Programmer).
   * Absent : l'interrupteur « Edit » reste disponible (ancien comportement).
   */
  forcedEditMode?: boolean;
  /** Affiche le bandeau de métriques (fixtures visibles, hors plan, groupes) : étape Placer. */
  showBuildMetrics?: boolean;
}

export default function StagePlan({ capabilities = "perform", forcedEditMode, showBuildMetrics }: StagePlanProps) {
  const {
    setSmartSidebarPanel,
    fixtures,
    fetchFixtures,
    dmxGroups,
    fetchDmxGroups,
    groupLevels,
    groupMutes,
    groupColors,
    selectedFixtureId,
    selectedFixtureIds,
    selectedStageGroup,
    selectFixture: selectFixtureInStore,
    toggleFixtureSelection,
    setSelectedFixtureIds,
    setSelectedFixtureId,
    setSelectedStageGroup,
    stagePlanHidden,
    stagePlanEditMode: storeEditMode,
    setStagePlanEditMode,
    previewMode,
    setPreviewMode,
    setFixtureGridPosition,
    addFixtureToPlan,
    removeFixtureFromPlan,
  } = useStore(useShallow((s) => ({ setSmartSidebarPanel: s.setSmartSidebarPanel, fixtures: s.fixtures, fetchFixtures: s.fetchFixtures, dmxGroups: s.dmxGroups, fetchDmxGroups: s.fetchDmxGroups, groupLevels: s.groupLevels, groupMutes: s.groupMutes, groupColors: s.groupColors, selectedFixtureId: s.selectedFixtureId, selectedFixtureIds: s.selectedFixtureIds, selectedStageGroup: s.selectedStageGroup, selectFixture: s.selectFixture, toggleFixtureSelection: s.toggleFixtureSelection, setSelectedFixtureIds: s.setSelectedFixtureIds, setSelectedFixtureId: s.setSelectedFixtureId, setSelectedStageGroup: s.setSelectedStageGroup, stagePlanHidden: s.stagePlanHidden, stagePlanEditMode: s.stagePlanEditMode, setStagePlanEditMode: s.setStagePlanEditMode, previewMode: s.previewMode, setPreviewMode: s.setPreviewMode, setFixtureGridPosition: s.setFixtureGridPosition, addFixtureToPlan: s.addFixtureToPlan, removeFixtureFromPlan: s.removeFixtureFromPlan })));
  const buildMode = capabilities === "build";
  // L'édition (déplacer, ajouter, retirer) n'existe qu'en Design : en Perform le plan sert à sélectionner.
  const isRoleForced = buildMode && forcedEditMode !== undefined;
  const stagePlanEditMode = buildMode && (isRoleForced ? Boolean(forcedEditMode) : storeEditMode);
  const metricsVisible = buildMode && (showBuildMetrics ?? !isRoleForced);
  // Colonne latérale : métriques (Placer) ou surface de pads APC/LIVE (Programmer en sélection).
  const sidePanelVisible = metricsVisible || (buildMode && !stagePlanEditMode);

  const planRef = useRef<HTMLDivElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftPositions, setDraftPositions] = useState<Record<string, StageGridPosition>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [view, setView] = useState<View>(IDENTITY_VIEW);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const marqueeStartRef = useRef<{ px: { x: number; y: number }; additive: boolean } | null>(null);
  const panDragRef = useRef<{ x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    void fetchFixtures();
    void fetchDmxGroups();
  }, [fetchDmxGroups, fetchFixtures]);

  useEffect(() => {
    fixtures.forEach((fixture, index) => {
      const position = fixture.gridPosition;
      const unset = !position || (position.x === 0 && position.y === 0 && position.z === 0);
      if (unset) {
        setFixtureGridPosition(fixtureKey(fixture), defaultPositionForFixture(fixture, index, fixtures.length));
      }
    });
  }, [fixtures, setFixtureGridPosition]);

  const hiddenFixtureIds = useMemo(() => new Set(stagePlanHidden.map(String)), [stagePlanHidden]);
  const visibleFixtures = useMemo(
    () => fixtures.filter((fixture) => !hiddenFixtureIds.has(fixtureKey(fixture)) && !hiddenFixtureIds.has(String(fixture.id))),
    [fixtures, hiddenFixtureIds],
  );
  const hiddenFixtures = useMemo(
    () => fixtures.filter((fixture) => hiddenFixtureIds.has(fixtureKey(fixture)) || hiddenFixtureIds.has(String(fixture.id))),
    [fixtures, hiddenFixtureIds],
  );
  const sortedGroups = useMemo(() => [...dmxGroups].sort((a, b) => a.order - b.order), [dmxGroups]);

  const selectFixture = (fixture: PatchedFixture, event?: React.MouseEvent) => {
    const id = fixtureKey(fixture);
    // Shift/Ctrl/Cmd → ajoute/retire de la sélection partagée sans rouvrir l'inspecteur.
    if (event && (event.shiftKey || event.ctrlKey || event.metaKey)) {
      toggleFixtureSelection(id, true);
      return;
    }
    selectFixtureInStore(id, { openInspector: true });
  };

  const selectGroup = (group: DmxGroup) => {
    selectFixtureInStore(null);
    setSelectedStageGroup(group.id);
    setSmartSidebarPanel("inspector");
  };

  const planSize = () => {
    const rect = planRef.current?.getBoundingClientRect();
    return { w: rect?.width || 1, h: rect?.height || 1 };
  };

  // Pointeur → position en % du CONTENU (tient compte du zoom et du déplacement), avec snap.
  const pointerPosition = (event: { clientX: number; clientY: number }, z = 0): StageGridPosition => {
    const rect = planRef.current?.getBoundingClientRect();
    const pct = screenToPercent(
      { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) },
      view,
      planSize(),
    );
    return normalizeStageGridPosition({ x: snap(pct.x), y: snap(pct.y), z });
  };

  const positionOf = (fixture: PatchedFixture, index: number): StageGridPosition =>
    draftPositions[fixtureKey(fixture)]
    || normalizeStageGridPosition(fixture.gridPosition || defaultPositionForFixture(fixture, index, visibleFixtures.length));

  // Éléments du plan (id + % ) pour une liste d'ids ; ignore les fixtures masquées.
  const planItems = (ids: string[]): PlanItem[] => {
    const wanted = new Set(ids);
    const items: PlanItem[] = [];
    visibleFixtures.forEach((fixture, index) => {
      const id = fixtureKey(fixture);
      if (!wanted.has(id)) return;
      const position = positionOf(fixture, index);
      items.push({ id, x: position.x, y: position.y });
    });
    return items;
  };

  const zOf = (id: string) => {
    const fixture = fixtures.find((candidate) => fixtureKey(candidate) === id);
    return fixture?.gridPosition?.z ?? 0;
  };

  // Applique des déplacements en UNE entrée d'historique (Ctrl+Z annule tout le lot).
  // L'annulation/rétablissement sont ceux de l'application (AppShell → store/history).
  const applyPatches = (patches: PositionPatch[], label: string) => {
    if (patches.length === 0) return;
    runGrouped(label, () => {
      patches.forEach((patch) => setFixtureGridPosition(patch.id, normalizeStageGridPosition({ ...patch.after, z: zOf(patch.id) })));
    });
  };

  const selectedIds = Array.from(new Set([...selectedFixtureIds.map(String), ...(selectedFixtureId ? [String(selectedFixtureId)] : [])]));

  const commitDrag = (fixtureId: string, event: React.PointerEvent<HTMLDivElement>) => {
    if (!planRef.current) return;
    const position = draftPositions[fixtureId] || pointerPosition(event);
    setFixtureGridPosition(fixtureId, position); // enregistre déjà l'annulation dans l'historique global
    setDraftPositions((current) => {
      const next = { ...current };
      delete next[fixtureId];
      return next;
    });
  };

  const handlePlanPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!planRef.current) return;
    const rect = planRef.current.getBoundingClientRect();

    // Déplacement de la vue (Alt+glisser ou clic molette)
    if (panDragRef.current) {
      const dx = event.clientX - panDragRef.current.x;
      const dy = event.clientY - panDragRef.current.y;
      panDragRef.current = { x: event.clientX, y: event.clientY };
      setView((current) => panBy(current, dx, dy, planSize()));
      return;
    }

    // Lasso
    if (marqueeStartRef.current) {
      const start = marqueeStartRef.current.px;
      setMarquee({ x1: start.x, y1: start.y, x2: event.clientX - rect.left, y2: event.clientY - rect.top });
      return;
    }

    if (!draggingId || !stagePlanEditMode) return;
    setDraftPositions((current) => ({ ...current, [draggingId]: pointerPosition(event) }));
  };

  const finishLasso = (event: React.PointerEvent<HTMLDivElement>) => {
    const started = marqueeStartRef.current;
    marqueeStartRef.current = null;
    setMarquee(null);
    if (!started || !planRef.current) return;
    const rect = planRef.current.getBoundingClientRect();
    const end = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    if (!isLassoDrag(started.px, end)) return; // simple clic : géré par onClick
    suppressClickRef.current = true; // le clic qui suit le relâchement ne doit pas désélectionner
    // Si aucun clic ne suit (relâché hors du plan), on ne garde pas le drapeau pour le prochain vrai clic.
    window.setTimeout(() => { suppressClickRef.current = false; }, 0);
    const size = planSize();
    const a = screenToPercent(started.px, view, size);
    const b = screenToPercent(end, view, size);
    const all = visibleFixtures.map((fixture, index) => {
      const position = positionOf(fixture, index);
      return { id: fixtureKey(fixture), x: position.x, y: position.y };
    });
    const picked = itemsInRect(normalizeRect(a, b), all);
    const next = mergeSelection(selectedIds, picked, started.additive);
    setSelectedStageGroup(null);
    setSelectedFixtureIds(next);
    setSelectedFixtureId(next.length === 1 ? next[0] : null);
  };

  const handlePlanPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    planRef.current?.focus();
    const onBackground = (event.target as HTMLElement).dataset?.planBg === "1";
    if (!onBackground || !planRef.current) return;
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      event.preventDefault();
      panDragRef.current = { x: event.clientX, y: event.clientY };
      planRef.current.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button !== 0) return;
    const rect = planRef.current.getBoundingClientRect();
    marqueeStartRef.current = {
      px: { x: event.clientX - rect.left, y: event.clientY - rect.top },
      additive: event.shiftKey || event.ctrlKey || event.metaKey,
    };
    planRef.current.setPointerCapture(event.pointerId);
  };

  const handlePlanKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const mod = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    // Ctrl+Z / Ctrl+Y : gérés globalement par AppShell (historique du store).
    if (key === "0" && !mod) {
      setView(IDENTITY_VIEW);
    } else if (key === "escape") {
      setSelectedStageGroup(null);
      selectFixtureInStore(null);
    } else if (stagePlanEditMode && key.startsWith("arrow") && selectedIds.length > 0) {
      event.preventDefault();
      const step = nudgeStep(event.shiftKey);
      const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
      const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
      applyPatches(nudgeItems(planItems(selectedIds), dx, dy), "Projecteurs deplaces");
    }
  };

  // Ctrl + molette (ou pincement du pavé tactile) : zoom autour du curseur.
  // Écouteur natif non passif pour pouvoir bloquer le zoom de la page.
  useEffect(() => {
    const element = planRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      setView((current) => zoomAt(current, wheelFactor(event.deltaY), anchor, { w: rect.width || 1, h: rect.height || 1 }));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  // Si le plan change de taille, la vue doit rester valide.
  useEffect(() => {
    const element = planRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setView((current) => clampView(current, planSize())));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const alignSelected = (mode: AlignMode) => applyPatches(alignItems(planItems(selectedIds), mode), "Projecteurs alignes");
  const distributeSelected = (axis: "x" | "y") => applyPatches(distributeItems(planItems(selectedIds), axis), "Projecteurs repartis");

  const hiddenCount = hiddenFixtures.length;

  return (
    <div className={buildMode ? `grid h-full min-h-0 grid-cols-1 ${sidePanelVisible ? "md:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_384px]" : ""} grid-rows-[minmax(0,1fr)] gap-3 p-2 md:p-3 overflow-y-auto md:overflow-visible` : "space-y-3"}>
      <div className={buildMode ? "relative flex min-h-0 flex-col gap-3" : "space-y-3"}>
      {/* Consigne en Programmer : une ligne dans le flux (ne recouvre plus les réglages),
          affichée seulement tant qu'aucun projecteur n'est sélectionné. */}
      {isRoleForced && !stagePlanEditMode && selectedIds.length === 0 && (
        <p role="status" className="shrink-0 rounded-lg border border-cyan-400/20 bg-cyan-500/5 px-3 py-1.5 text-xs font-semibold text-cyan-200">
          Cliquez un projecteur pour le régler
        </p>
      )}
      {/* Programmer : barre superposée dans le cadre du plan (gain de hauteur). PREVIEW = cadre ambre, sorties coupées. */}
      <div className={`${isRoleForced && !stagePlanEditMode ? "hidden" : "flex"} ${
        buildMode && !isRoleForced
          ? `absolute left-2 right-2 z-30 flex-row flex-wrap items-start justify-between gap-2 rounded-xl border p-2 backdrop-blur-sm ${
              previewMode ? "top-16 border-amber-400/60 bg-amber-950/80" : "top-2 border-white/10 bg-black/70"
            }`
          : "flex-col gap-3 rounded-xl border border-white/5 bg-black/25 p-3 sm:flex-row sm:items-center sm:justify-between"
      }`}>
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-cyan-400">
            {!buildMode ? "Plan de scène" : isRoleForced ? (stagePlanEditMode ? "Plan de feu · placer" : "Plan de feu · choisir") : "Plan de feu Build"}
          </p>
          <p className="text-[11px] font-semibold text-slate-500">
            {isRoleForced && !stagePlanEditMode
              ? "Cliquez un projecteur pour le régler"
              : `${visibleFixtures.length} fixtures visibles${buildMode ? `, ${hiddenCount} hors plan` : ""}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode(!previewMode)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[10px] font-black uppercase tracking-widest ${
              previewMode
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
            }`}
          >
            {previewMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {previewMode ? "Preview" : "Live"}
          </button>
          {buildMode && !isRoleForced && (
          <button
              type="button"
              onClick={() => setStagePlanEditMode(!stagePlanEditMode)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[10px] font-black uppercase tracking-widest ${
                stagePlanEditMode
                  ? "border-cyan-400/40 bg-cyan-400/10 text-cyan-200"
                  : "border-white/10 bg-black/30 text-slate-300 hover:bg-white/5"
              }`}
            >
              {stagePlanEditMode ? <MousePointer2 className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
              Edit
            </button>
          )}
          {stagePlanEditMode && (
            <>
              <button
                type="button"
                onClick={() => undoHistory()}
                className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-white/5 "
                title="Annuler (Ctrl+Z)"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => redoHistory()}
                className="rounded-lg border border-white/10 bg-black/30 px-2.5 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-white/5 "
                title="Rétablir (Ctrl+Y)"
              >
                Rétablir
              </button>
            </>
          )}
          {view.zoom > 1.001 && (
            <button
              type="button"
              onClick={() => setView(IDENTITY_VIEW)}
              className="rounded-lg border border-cyan-400/30 bg-cyan-400/10 px-2.5 py-2 text-[10px] font-black uppercase tracking-widest text-cyan-200"
              title="Réinitialiser la vue (0)"
            >
              Zoom ×{view.zoom.toFixed(1)} · Reset
            </button>
          )}
          {stagePlanEditMode && (
            <div className="relative">
              <button
                type="button"
                disabled={hiddenFixtures.length === 0}
                onClick={() => setPickerOpen((open) => !open)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Fixture
              </button>
              {pickerOpen && hiddenFixtures.length > 0 && (
                <div className="absolute right-0 top-10 z-40 max-h-64 w-64 overflow-y-auto rounded-xl border border-white/10 bg-[#12141A] p-1.5 shadow-2xl">
                  {hiddenFixtures.map((fixture) => (
                    <button
                      key={fixtureKey(fixture)}
                      type="button"
                      onClick={() => {
                        const id = fixtureKey(fixture);
                        addFixtureToPlan(id);
                        setFixtureGridPosition(id, { x: 50, y: 50, z: fixture.gridPosition?.z ?? 0 });
                        setPickerOpen(false);
                      }}
                      className="w-full rounded-lg px-2 py-2 text-left text-[11px] font-bold text-slate-300 hover:bg-white/5"
                    >
                      {fixture.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {stagePlanEditMode && selectedIds.length >= 2 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/5 bg-black/25 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
          <span className="mr-1">{selectedIds.length} sélectionnées</span>
          {([
            ["left", "Gauche"], ["centerX", "Centre ↔"], ["right", "Droite"],
            ["top", "Haut"], ["centerY", "Centre ↕"], ["bottom", "Bas"],
          ] as Array<[AlignMode, string]>).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => alignSelected(mode)}
              className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-slate-300 hover:bg-white/5"
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={selectedIds.length < 3}
            onClick={() => distributeSelected("x")}
            className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-slate-300 hover:bg-white/5 disabled:opacity-40"
          >
            Répartir ↔
          </button>
          <button
            type="button"
            disabled={selectedIds.length < 3}
            onClick={() => distributeSelected("y")}
            className="rounded-md border border-white/10 bg-black/30 px-2 py-1 text-slate-300 hover:bg-white/5 disabled:opacity-40"
          >
            Répartir ↕
          </button>
        </div>
      )}

      <div
        ref={planRef}
        tabIndex={0}
        data-plan-bg="1"
        onPointerDown={handlePlanPointerDown}
        onPointerMove={handlePlanPointerMove}
        onKeyDown={handlePlanKeyDown}
        onPointerUp={(event) => {
          panDragRef.current = null;
          finishLasso(event);
          if (draggingId) commitDrag(draggingId, event);
          setDraggingId(null);
        }}
        onClick={(event) => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          if ((event.target as HTMLElement).dataset?.planBg === "1") {
            setSelectedStageGroup(null);
            selectFixtureInStore(null);
          }
        }}
        className={`relative overflow-hidden rounded-xl border border-white/5 bg-[#050608] shadow-inner outline-none focus:border-cyan-400/20 ${buildMode ? "min-h-0 flex-1" : "min-h-[420px]"}`}
      >
        {previewMode && (
          <div className="absolute left-3 right-3 top-3 z-20 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-center text-[10px] font-black uppercase tracking-widest text-amber-200">
            Preview actif - sorties DMX coupees, visualisation locale uniquement
          </div>
        )}

        <div
          data-plan-bg="1"
          className="absolute inset-0"
          style={{ transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`, transformOrigin: "0 0" }}
        >
        <div className="pointer-events-none absolute inset-x-8 top-14 h-px bg-cyan-400/15" />
        <div className="pointer-events-none absolute inset-x-8 bottom-12 h-px bg-white/10" />
        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-[9px] font-black uppercase tracking-widest text-slate-600">Public</div>
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 -rotate-90 text-[9px] font-black uppercase tracking-widest text-slate-700">Stage left</div>
        <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[9px] font-black uppercase tracking-widest text-slate-700">Stage right</div>

        {visibleFixtures.map((fixture, index) => {
          const id = fixtureKey(fixture);
          const group = resolveGroupForFixture(fixture, sortedGroups);
          const position = draftPositions[id] || normalizeStageGridPosition(fixture.gridPosition || defaultPositionForFixture(fixture, index, visibleFixtures.length));
          const groupColor = group ? groupColors[group.id] || group.color : fixture.color || "#06b6d4";
          const level = group ? groupLevels[group.id] ?? 80 : 70;
          const muted = group ? groupMutes[group.id] === true : false;
          const selectedFixture = selectedFixtureIds.includes(id) || selectedFixtureId === id;
          const selectedGroup = Boolean(group && selectedStageGroup === group.id);
          const activeOpacity = muted ? 0.35 : Math.max(0.35, level / 100);
          const label = fixture.name.slice(0, 10);

          return (
            <div
              key={id}
              className="absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1"
              style={{
                left: `clamp(48px, ${position.x}%, calc(100% - 48px))`,
                top: `clamp(34px, ${position.y}%, calc(100% - 34px))`,
              }}
            >
              <button
                type="button"
                onPointerDown={(event) => {
                  if (!stagePlanEditMode) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDraggingId(id);
                  setDraftPositions((current) => ({ ...current, [id]: pointerPosition(event) }));
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  if (!stagePlanEditMode) selectFixture(fixture, event);
                }}
                onContextMenu={(event) => {
                  if (!stagePlanEditMode) return;
                  event.preventDefault();
                  removeFixtureFromPlan(id);
                }}
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 bg-black text-[9px] font-black transition-transform ${
                  stagePlanEditMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer hover:scale-105"
                } ${selectedFixture || selectedGroup ? "ring-2 ring-white ring-offset-2 ring-offset-black" : ""}`}
                style={{
                  borderColor: muted ? "#475569" : groupColor,
                  color: muted ? "#64748b" : groupColor,
                  boxShadow: muted ? "none" : `0 0 ${8 + level / 5}px ${groupColor}88`,
                  opacity: activeOpacity,
                }}
                title={stagePlanEditMode ? "Glisser pour deplacer, clic droit pour retirer du plan" : fixture.name}
              >
                {isMovingFixture(fixture) ? "LY" : "FX"}
                <LiveFixtureLight fixture={fixture} muted={muted} />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  const click = resolveFixtureClick(fixture, sortedGroups);
                  if (click.target === "group" && click.group) selectGroup(click.group);
                  else selectFixture(fixture, event);
                }}
                className={`max-w-[86px] truncate rounded-md border px-1.5 py-0.5 text-[9px] font-bold ${
                  selectedGroup ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10 bg-black/50 text-slate-300 hover:text-white"
                }`}
              >
                {group?.name || label}
              </button>
              {stagePlanEditMode && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    removeFixtureFromPlan(id);
                  }}
                  className="rounded-md border border-red-400/20 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20"
                  title="Retirer du plan"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        </div>

        {marquee && (
          <div
            className="pointer-events-none absolute z-30 border border-cyan-300/70 bg-cyan-300/10"
            style={{
              left: Math.min(marquee.x1, marquee.x2),
              top: Math.min(marquee.y1, marquee.y2),
              width: Math.abs(marquee.x2 - marquee.x1),
              height: Math.abs(marquee.y2 - marquee.y1),
            }}
          />
        )}

        {visibleFixtures.length === 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center px-10 text-center"><span className="rounded-md bg-black/60 px-2.5 py-1 text-xs font-semibold text-slate-400">
            {isRoleForced
              ? stagePlanEditMode
                ? "Aucun projecteur sur le plan. Cliquez « + Fixture » pour en placer un."
                : "Aucun projecteur sur le plan. Activez Edit ici pour les poser."
              : "Activez le mode Edit puis ajoutez des fixtures au plan."}
            </span></div>
        )}

        {visibleFixtures.length > 0 && (
          <div className="pointer-events-none absolute left-2 right-2 top-1.5 z-20 text-[9px] font-bold uppercase leading-tight tracking-widest text-slate-600 md:right-auto">
            Glisser : lasso · Ctrl+molette : zoom · Alt+glisser : déplacer la vue
          </div>
        )}
      </div>

      {/* Le réglage d'un projecteur se fait dans le tiroir CONTROLES (une seule façon de régler, pas de bandeau sur le plan). */}
      </div>
      {/* Surface APC MINI / LIVE : visible en sélection (Programmer), masquée pendant l'édition du plan. */}
      {buildMode && !stagePlanEditMode && <PadSurfacePanel />}
      {metricsVisible && (
        <BuildPlanPanel
          fixturesCount={fixtures.length}
          visibleCount={visibleFixtures.length}
          hiddenCount={hiddenCount}
          groupsCount={dmxGroups.length}
          editMode={stagePlanEditMode}
          onEnableEdit={() => setStagePlanEditMode(true)}
        />
      )}
    </div>
  );
}

function BuildPlanPanel({
  fixturesCount,
  visibleCount,
  hiddenCount,
  groupsCount,
  editMode,
  onEnableEdit,
}: {
  fixturesCount: number;
  visibleCount: number;
  hiddenCount: number;
  groupsCount: number;
  editMode: boolean;
  onEnableEdit: () => void;
}) {
  return (
    <aside className="min-h-0 overflow-y-auto rounded-xl border border-white/5 bg-[#12141A] p-3 custom-scrollbar">
      <div className="mb-3 flex items-center gap-2">
        <MapPinned className="h-4 w-4 text-cyan-300" />
        <p className="text-[10px] font-black uppercase tracking-widest text-white">Patch Build</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Metric label="Fixtures" value={fixturesCount} />
        <Metric label="Visibles" value={visibleCount} />
        <Metric label="Hors plan" value={hiddenCount} />
        <Metric label="Groupes" value={groupsCount} />
      </div>

      <div className="mt-3 space-y-2 rounded-xl border border-white/5 bg-black/25 p-3">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onEnableEdit}
            disabled={editMode}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-300 hover:bg-white/5 disabled:opacity-45"
          >
            <Settings2 className="h-3.5 w-3.5" />
            {editMode ? "Edition active" : "Activer edition"}
          </button>
        </div>
      </div>

    </aside>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-white/5 bg-black/25 p-2">
      <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-lg font-black text-cyan-200">{value}</p>
    </div>
  );
}
