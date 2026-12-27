'use client';

import React, { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import { API_BASE } from '../lib/config';
import { socket } from '../lib/socket';
import { Wand2, Grid3X3, Lightbulb } from 'lucide-react';
import FixturesPage from './FixturesPage';
import FixtureProfileBuilder from './ui/FixtureProfileBuilder';
import PatchEditor from './smart/PatchEditor';
import MyFixturesView, { type FixtureCard } from './patch/MyFixturesView';
import { DrawerRight, DrawerRightHandle } from './shell/DesignDrawers';
import { useShallow } from 'zustand/react/shallow';
import AddFixturesSheet from './patch/AddFixturesSheet';
import FixtureModels from './patch/FixtureModels';
import PatchAssistant from './patch/PatchAssistant';
import PatchDrawer from './patch/PatchDrawer';
import PatchManageList from './patch/PatchManageList';
import PendingPatchBar from './patch/PendingPatchBar';
import { usePatchAssistant } from './patch/usePatchAssistant';
import { usePatchLight } from './patch/usePatchLight';
import { overlayPatchAddresses } from '../store/slices/smartModeSlice';
import { canonicalizeFixtureNodeIds, missingFixtureNodes, orphanFixtureNodeIds, legacyPlaceholderNodeIds } from '../lib/patchSync';
import { createFixture, createFixtures, placeFixture } from '../lib/patchFixtures';
import GuidedCheck from './patch/GuidedCheck';
import { planAddresses } from '../lib/addressPlan';
import { COLORS, PatchedFixture, LibraryFixture, FixtureGroup, FixtureTemplateId, BEGINNER_FIXTURE_TEMPLATES, PendingPatch } from './patch/patchPanelData';
import { UniverseGrid } from './patch/UniverseGrid';

// ─── Main PatchPanel ──────────────────────────────────────────────
export default function PatchPanel() {
  const {
    nodes, updateNodeData, addNode, addToast, onNodesChange,
    selectedFixtureId, selectedFixtureIds,
    selectFixture, selectFixtures, toggleFixtureSelection,
    setIsBottomPanelVisible,
    isRightPanelVisible, setIsRightPanelVisible,
    removeFixtureFromPatch,
    setDesignStep,
    fetchFixtures,
    fixtures: storeFixtures,
  } = useStore(useShallow((s) => ({ nodes: s.nodes, updateNodeData: s.updateNodeData, addNode: s.addNode, addToast: s.addToast, onNodesChange: s.onNodesChange, selectedFixtureId: s.selectedFixtureId, selectedFixtureIds: s.selectedFixtureIds, selectFixture: s.selectFixture, selectFixtures: s.selectFixtures, toggleFixtureSelection: s.toggleFixtureSelection, setIsBottomPanelVisible: s.setIsBottomPanelVisible, isRightPanelVisible: s.isRightPanelVisible, setIsRightPanelVisible: s.setIsRightPanelVisible, removeFixtureFromPatch: s.removeFixtureFromPatch, setDesignStep: s.setDesignStep, fetchFixtures: s.fetchFixtures, fixtures: s.fixtures })));

  const patchedFixtures: PatchedFixture[] = nodes
    .filter(n => n.type === 'fixtureNode' || n.type === 'dmxOutput' || n.type === 'artnetOut')
    .map((n, i) => ({
      nodeId: n.id,
      fixtureId: n.data.fixtureId !== undefined ? Number(n.data.fixtureId) : undefined,
      name: String(n.data.fixtureName ?? n.data.label ?? n.type),
      universe: Number(n.data.universe ?? 1),
      startAddress: Number(n.data.startAddress ?? n.data.channel ?? 1),
      totalChannels: Number(n.data.totalChannels ?? 1),
      color: COLORS[i % COLORS.length],
      nodeType: n.type ?? '',
    }));

  // Helper to find next free contiguous address block in a universe
  const findNextFreeAddress = (totalChannels: number, universe: number, excludeNodeId?: string) => {
    const busyChannels = new Set<number>();
    patchedFixtures
      .filter(f => f.universe === universe && f.nodeId !== excludeNodeId)
      .forEach(f => {
        for (let i = 0; i < f.totalChannels; i++) {
          busyChannels.add(f.startAddress + i);
        }
      });

    for (let addr = 1; addr <= 512 - totalChannels + 1; addr++) {
      let conflict = false;
      for (let i = 0; i < totalChannels; i++) {
        if (busyChannels.has(addr + i)) {
          conflict = true;
          break;
        }
      }
      if (!conflict) return addr;
    }
    return 1;
  };

  const [activeTab, setActiveTab] = useState<'assistant' | 'patch'>('patch');
  const [assistantMode, setAssistantMode] = useState<'create' | 'scan' | 'manage'>('create');
  const openAssistant = (mode: 'create' | 'scan' | 'manage') => { setAssistantMode(mode); setActiveTab('assistant'); };
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [checkQueue, setCheckQueue] = useState<FixtureCard[] | null>(null);
  const [libraryFixtures, setLibraryFixtures] = useState<LibraryFixture[]>([]);
  const [fixtureGroups, setFixtureGroups] = useState<FixtureGroup[]>([]);
  const [activeUniverse, setActiveUniverse] = useState(1);
  const [showProfileBuilder, setShowProfileBuilder] = useState(false);
  const [adding, setAdding] = useState(false);
  const [socketReady, setSocketReady] = useState(socket.connected);

  const handleSelect = (nodeId: string | null, event?: React.MouseEvent) => {
    setIsBottomPanelVisible(true);
    if (nodeId && event && (event.shiftKey || event.ctrlKey || event.metaKey)) toggleFixtureSelection(nodeId, true);
    else selectFixture(nodeId || null);
  };

  const loadLibraryFixtures = () => {
    fetch(`${API_BASE}/api/fixtures`)
      .then(r => r.ok ? r.json() : [])
      .then(setLibraryFixtures)
      .catch(() => {});
  };

  const loadFixtureGroups = () => {
    fetch(`${API_BASE}/api/fixture-groups`)
      .then(r => r.ok ? r.json() : [])
      .then(setFixtureGroups)
      .catch(() => {});
  };

  const { channelDefsFor, isFixtureLit, toggleLight, pulseFixture, litIds } = usePatchLight({ nodes, patchedFixtures, libraryFixtures, socketReady });
  const assistant = usePatchAssistant({
    findNextFreeAddress,
    fixtureGroups,
    socketReady,
    onCreated: (nodeIds, universe) => {
      loadLibraryFixtures();
      loadFixtureGroups();
      selectFixtures(nodeIds, nodeIds[0]);
      setActiveUniverse(universe);
      setActiveTab('patch');
    },
  });

  // ── Pending patch (après sauvegarde scan ou ajout bibliothèque) ─
  const [pendingPatch, setPendingPatch] = useState<PendingPatch | null>(null);
  const [patchUniverse, setPatchUniverse] = useState(1);
  const [patchAddress, setPatchAddress] = useState(1);

  // ── Ajout depuis bibliothèque ────────────────────────────────────
  const [sheetModelId, setSheetModelId] = useState<number | null>(null);

  const confirmPatch = () => {
    if (!pendingPatch) return;
    placeFixture(Number(pendingPatch.id), 'fixtureNode', { x: 120 + patchedFixtures.length * 30, y: 120 }, {
      label: pendingPatch.name,
      fixtureName: pendingPatch.name,
      totalChannels: pendingPatch.totalChannels,
      startAddress: patchAddress,
      universe: patchUniverse,
    });
    loadLibraryFixtures(); // recharge aussi la liste du store, avec les canaux de la fiche
    addToast({
      type: 'success',
      message: `${pendingPatch.name} patchée`,
      detail: `Univers ${patchUniverse} · CH ${patchAddress}–${patchAddress + pendingPatch.totalChannels - 1}`,
    });
    setPendingPatch(null);
    setActiveUniverse(patchUniverse);
    setActiveTab('patch');
  };

  // Glisser-déposer dans la grille : refuse le déplacement s'il chevauche un autre projecteur.
  const handleMoveFixture = (nodeId: string, start: number) => {
    const fx = patchedFixtures.find(f => f.nodeId === nodeId);
    if (!fx) return;
    const maxStart = Math.max(1, 512 - fx.totalChannels + 1);
    const newStart = Math.max(1, Math.min(maxStart, start));
    if (newStart === fx.startAddress) return;
    const end = newStart + fx.totalChannels - 1;
    const conflit = patchedFixtures.find(o =>
      o.nodeId !== nodeId && o.universe === fx.universe &&
      newStart <= o.startAddress + o.totalChannels - 1 && o.startAddress <= end
    );
    if (conflit) {
      const cFin = conflit.startAddress + conflit.totalChannels - 1;
      addToast({ type: 'warning', message: `Déplacement impossible : CH ${newStart}–${end} chevauche ${conflit.name}`, detail: `${conflit.name} occupe CH ${conflit.startAddress}–${cFin}. Choisissez une zone libre.` });
      return;
    }
    updateNodeData(nodeId, { startAddress: newStart, channel: newStart });
    addToast({ type: 'success', message: `${fx.name} déplacé`, detail: `CH ${newStart}–${end} sur l'univers ${fx.universe}` });
  };

  // ── Actions du mode Gérer (Assistant) ──────────────────────
  // Refaire : remet le projecteur à la première adresse libre de son univers.
  const moveToFreeAddress = (fx: { nodeId: string; name: string; universe: number; totalChannels: number }, label: string) => {
    const free = findNextFreeAddress(fx.totalChannels, fx.universe, fx.nodeId);
    updateNodeData(fx.nodeId, { startAddress: free, channel: free });
    addToast({ type: 'success', message: `${fx.name} : ${label}`, detail: `CH ${free} sur l'univers ${fx.universe}` });
  };
  // Recréer : copie le projecteur patché (même profil) à une adresse libre, avec sa propre fiche.
  // Deux projecteurs sur la même fiche se confondraient dans Programmer et sur le plan.
  const duplicateFixture = async (fx: { nodeId: string; name: string; universe: number; totalChannels: number }) => {
    const src = nodes.find((n) => n.id === fx.nodeId);
    if (!src) return;
    const free = findNextFreeAddress(fx.totalChannels, fx.universe);
    const name = `${fx.name} (copie)`;
    const channels = channelDefsFor(fx.nodeId);
    try {
      // La fiche complète (notes, modes) n'est pas dans la liste : on la relit pour la copier.
      const source = src.data.fixtureId === undefined ? null
        : await fetch(`${API_BASE}/api/fixtures/${src.data.fixtureId}`).then((r) => (r.ok ? r.json() : null));
      await createFixture(
        { manufacturer: source?.manufacturer, channels, notes: source?.notes, modes: source?.modes ?? src.data.modes, category: source?.category },
        { name, universe: fx.universe, startAddress: free },
        { type: src.type, position: { x: src.position.x + 40, y: src.position.y + 40 }, data: src.data },
      );
      loadLibraryFixtures();
      addToast({ type: 'success', message: `${fx.name} recréée`, detail: `Copie à CH ${free}` });
    } catch {
      addToast({ type: 'error', message: `${fx.name} n'a pas pu être recréée` });
    }
  };
  // Supprimer : retire du patch (le profil reste dans la bibliothèque). Ctrl+Z annule.
  const removeFromPatch = (fx: { nodeId: string; name: string }) => {
    removeFixtureFromPatch(fx.nodeId);
    if (selectedFixtureId === fx.nodeId) handleSelect('');
    addToast({ type: 'info', message: `${fx.name} retirée du patch`, detail: 'Ctrl+Z pour annuler' });
  };

  const verifyFixture = (nodeId: string) => {
    updateNodeData(nodeId, { verified: true });
  };
  const goToPlacement = () => {
    if (patchCards.some((c) => c.conflict)) {
      addToast({ type: 'warning', message: 'Corrigez les numéros en conflit', detail: "Deux projecteurs ont le même numéro : cliquez sur Corriger." });
      return;
    }
    // Les projecteurs du patch doivent apparaître sur le plan : on retire ceux qui y étaient masqués.
    const hidden = new Set(useStore.getState().stagePlanHidden.map(String));
    patchedFixtures.forEach((fx) => {
      if (fx.fixtureId === undefined) return;
      [`fixture-${fx.fixtureId}`, String(fx.fixtureId)].forEach((key) => {
        if (hidden.has(key)) useStore.getState().addFixtureToPlan(key);
      });
    });
    setDesignStep('program');
  };

  // Load fixture library
  useEffect(() => {
    loadLibraryFixtures();
    loadFixtureGroups();
  }, []);

  useEffect(() => {
    const update = () => setSocketReady(socket.connected);
    update();
    socket.on('connect', update);
    socket.on('disconnect', update);
    return () => {
      socket.off('connect', update);
      socket.off('disconnect', update);
    };
  }, []);

  // Build patched fixtures from canvas nodes
  // Les groupes retrouvent leurs projecteurs par id : la liste du store doit être chargée dès l'écran Patch
  // (sinon le serveur refuse tout changement de groupe : « identifiants refusés »).
  useEffect(() => {
    void fetchFixtures();
  }, [fetchFixtures, libraryFixtures.length]);

  // Projet enregistré avec d'anciens ids de nœuds (ouverture, reprise après plantage, Ctrl+Z) : ils reprennent
  // l'id de leur fiche. Ici plutôt qu'à chaque chargement : seule la sélection faite dans le Patch s'en sert.
  useEffect(() => {
    const { nodes: current, edges } = useStore.getState();
    const canonical = canonicalizeFixtureNodeIds(current, edges);
    if (canonical.nodes !== current) useStore.setState(canonical);
  }, [nodes]);

  // Toute fiche de la base doit être visible dans le Patch : on crée le nœud manquant (numéro et univers de la fiche).
  useEffect(() => {
    const toSync = storeFixtures.map((f) => ({
      id: f.id,
      name: f.name,
      universe: f.universe,
      startAddress: f.startAddress,
      totalChannels: f.totalChannels ?? f.channels?.length ?? 1,
      channels: f.channels,
    }));
    missingFixtureNodes(toSync, nodes).forEach((node) => addNode(node as any));
    // Fiche supprimée en base : on retire son nœud du Patch (annulable avec Ctrl+Z)
    const orphans = [...orphanFixtureNodeIds(toSync, nodes), ...(storeFixtures.length > 0 ? legacyPlaceholderNodeIds(nodes) : [])];
    if (orphans.length > 0) onNodesChange(orphans.map((id) => ({ type: 'remove' as const, id })));
  }, [storeFixtures, nodes, addNode, onNodesChange]);

  // Le numéro DMX réglé ici fait foi : on l'applique à la liste que lit Programmer (le store l'envoie au serveur, voir lib/patchServer).
  useEffect(() => {
    const current = useStore.getState().fixtures;
    const aligned = overlayPatchAddresses(current, nodes);
    if (aligned !== current) useStore.setState({ fixtures: aligned });
  }, [nodes]);

  // Universes that have fixtures
  const usedUniverses = [...new Set(patchedFixtures.map(f => f.universe))].sort();

  const patchCards: FixtureCard[] = patchedFixtures.map((fx) => {
    const end = fx.startAddress + fx.totalChannels - 1;
    const conflict = patchedFixtures.some((o) =>
      o !== fx && o.universe === fx.universe &&
      o.startAddress <= end && o.startAddress + o.totalChannels - 1 >= fx.startAddress
    );
    const verified = Boolean(nodes.find((n) => n.id === fx.nodeId)?.data?.verified);
    return {
      nodeId: fx.nodeId, name: fx.name, universe: fx.universe,
      startAddress: fx.startAddress, totalChannels: fx.totalChannels, conflict, verified,
    };
  });
  // Signale le nombre de conflits à la garde de l'étape (AppShell) : on ne quitte pas le Patch avec un conflit.
  const patchConflictTotal = patchCards.filter((c) => c.conflict).length;
  useEffect(() => {
    useStore.getState().setPatchConflictCount(patchConflictTotal);
  }, [patchConflictTotal]);

  // Ajout simple depuis la feuille « Ajouter des projecteurs » : type + quantité, adresses automatiques.
  const addFromSheet = async (typeId: string, count: number) => {
    // Un type de départ (PAR, lyre…) ou un modèle de la bibliothèque (« model:12 »).
    const modelId = typeId.startsWith('model:') ? Number(typeId.slice(6)) : null;
    const model = modelId !== null ? libraryFixtures.find(f => f.id === modelId) : undefined;
    const tpl = BEGINNER_FIXTURE_TEMPLATES[typeId as FixtureTemplateId];
    const spec = model
      ? { label: model.name, manufacturer: model.manufacturer ?? 'Generic', modeName: model.name, groupName: null as string | null, channels: model.channels ?? [] }
      : tpl
        ? { label: tpl.label, manufacturer: tpl.manufacturer, modeName: tpl.modeName, groupName: tpl.groupName as string | null, channels: tpl.channels }
        : null;
    if (!spec) return;
    if (spec.channels.length === 0) {
      addToast({ type: 'error', message: 'Ce modèle n\'a pas de canaux définis', detail: 'Rescannez-le ou recréez-le avec « Nouveau ».' });
      return;
    }
    const prefix = spec.groupName ?? spec.label;
    const plan = planAddresses(patchedFixtures, prefix, spec.channels.length, count);
    if (!plan) {
      addToast({ type: 'error', message: 'Pas assez de place pour ces projecteurs' });
      return;
    }
    setAdding(true);
    try {
      const nodeIds = await createFixtures({
        model: {
          manufacturer: spec.manufacturer,
          channels: spec.channels,
          notes: `Ajout simple · ${spec.label} · ${spec.modeName}`,
          modes: [{ name: spec.modeName, channels: spec.channels.map(c => c.type) }],
        },
        names: plan.names,
        starts: plan.starts,
        universe: plan.universe,
        firstIndex: patchedFixtures.length,
        groupName: spec.groupName, // pas de groupe pour un modèle de la bibliothèque
        groups: fixtureGroups,
      });
      loadLibraryFixtures();
      loadFixtureGroups();
      selectFixtures(nodeIds, nodeIds[0]);
      setAddSheetOpen(false);
      setSheetModelId(null);
      addToast({
        type: 'success',
        message: `${count} projecteur${count > 1 ? 's' : ''} ajouté${count > 1 ? 's' : ''}`,
        detail: `${plan.names[0]}${count > 1 ? ` à ${plan.names[count - 1]}` : ''} · numéros ${plan.first} à ${plan.last} (univers ${plan.universe})`,
      });
    } catch {
      addToast({ type: 'error', message: "Les projecteurs n'ont pas pu être ajoutés" });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#080a0e]">

      {checkQueue && (
        <GuidedCheck
          queue={checkQueue}
          onLocate={(nodeId) => pulseFixture(nodeId)}
          onVerify={verifyFixture}
          onClose={() => setCheckQueue(null)}
        />
      )}

      {addSheetOpen && (() => {
        const model = sheetModelId !== null ? libraryFixtures.find(f => f.id === sheetModelId) : undefined;
        const startTypes = (Object.keys(BEGINNER_FIXTURE_TEMPLATES) as FixtureTemplateId[]).map((id) => ({
          id: id as string,
          label: BEGINNER_FIXTURE_TEMPLATES[id].label,
          hint: `${BEGINNER_FIXTURE_TEMPLATES[id].channels.length} canaux · groupe ${BEGINNER_FIXTURE_TEMPLATES[id].groupName}`,
          prefix: BEGINNER_FIXTURE_TEMPLATES[id].groupName,
          channels: BEGINNER_FIXTURE_TEMPLATES[id].channels.length,
        }));
        const types = model && model.channels && model.channels.length > 0
          ? [{ id: `model:${model.id}`, label: model.name, hint: `${model.channels.length} canaux · modèle enregistré`, prefix: model.name, channels: model.channels.length }, ...startTypes]
          : startTypes;
        return (
          <AddFixturesSheet
            types={types}
            initialTypeId={model && model.channels && model.channels.length > 0 ? `model:${model.id}` : undefined}
            initialCount={model ? 1 : 2}
            busy={patchedFixtures}
            saving={adding}
            onClose={() => { setAddSheetOpen(false); setSheetModelId(null); }}
            onConfirm={addFromSheet}
            onScan={() => { setAddSheetOpen(false); setSheetModelId(null); openAssistant('scan'); }}
          />
        );
      })()}

      {/* ── TOP TAB BAR ──────────────────────────────────────── */}
      <div className="flex items-center gap-1 px-4 border-b border-white/5 bg-[#0a0c10] shrink-0">
        <button
          onClick={() => setActiveTab('assistant')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all -mb-px ${
            activeTab === 'assistant'
              ? 'border-emerald-400 text-emerald-400'
              : 'border-transparent text-slate-500 hover:text-slate-300'
          }`}
        >
          <Lightbulb className="w-3.5 h-3.5" />
          ASSISTANT
        </button>
        <button
          onClick={() => setActiveTab('patch')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-bold border-b-2 transition-all -mb-px ${
            activeTab === 'patch'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-slate-500 hover:text-slate-300'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          PROJECTEURS
        </button>
      </div>

      {/* ── ASSISTANT MODE BAR ───────────────────────────────── */}
      {activeTab === 'assistant' && (
        <div className="flex items-center gap-1 px-4 py-2 border-b border-white/5 bg-[#0a0c10] shrink-0">
          {([['create', 'Créer'], ['scan', 'Scanner'], ['manage', 'Gérer']] as const).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setAssistantMode(id)}
              className={`px-3 py-1.5 text-[11px] font-bold rounded-lg border transition-all ${
                assistantMode === id
                  ? 'border-emerald-400 text-emerald-400 bg-emerald-500/10'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* ── TAB CONTENT ──────────────────────────────────────── */}
      {activeTab === 'assistant' && assistantMode === 'create' ? (
        <PatchAssistant assistant={assistant} />
      ) : activeTab === 'assistant' && assistantMode === 'scan' ? (
        <div className="flex-1 overflow-y-auto relative">
          <FixturesPage
            embedded={true}
            onSaved={(data) => {
              setPendingPatch(data);
              setPatchAddress(data.startAddress);
              setPatchUniverse(1);
            }}
          />

          {pendingPatch && (
            <PendingPatchBar
              pendingPatch={pendingPatch}
              patchedFixtures={patchedFixtures}
              universe={patchUniverse}
              address={patchAddress}
              onUniverse={setPatchUniverse}
              onAddress={setPatchAddress}
              findNextFreeAddress={findNextFreeAddress}
              onConfirm={confirmPatch}
              onCancel={() => setPendingPatch(null)}
            />
          )}
        </div>
      ) : activeTab === 'assistant' ? (
        <PatchManageList
          patchedFixtures={patchedFixtures}
          fixtureGroups={fixtureGroups}
          moveToFreeAddress={moveToFreeAddress}
          duplicateFixture={duplicateFixture}
          removeFromPatch={removeFromPatch}
        />
      ) : (
      <div className="flex-1 flex flex-col overflow-hidden relative">
      <div className="flex-1 min-h-0 flex overflow-hidden font-mono text-xs relative">

      {/* ── LEFT : tableau du patch et des univers ──────── */}
      {(
        <div className="flex-1 flex flex-col overflow-hidden relative">

        {/* Universe tabs */}
        <div className="flex items-center gap-1 px-4 pt-3 pb-2 border-b border-white/5 shrink-0">
          {[1, 2, 3, 4].map(u => (
            <button
              key={u}
              onClick={() => setActiveUniverse(u)}
              className={`px-3 py-1 rounded text-[10px] font-bold transition-all ${
                activeUniverse === u
                  ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                  : 'text-slate-500 hover:text-slate-300 border border-transparent'
              }`}
            >
              Univers {u}
              {usedUniverses.includes(u) && (
                <span className="ml-1.5 w-1.5 h-1.5 rounded-full bg-cyan-400 inline-block" />
              )}
            </button>
          ))}
          <div className="flex-1" />
          <span className="text-slate-600 text-[10px]">
            {patchedFixtures.filter(f => f.universe === activeUniverse).length} projecteur(s) · {' '}
            {patchedFixtures.filter(f => f.universe === activeUniverse)
              .reduce((acc, f) => acc + f.totalChannels, 0)} ch utilisés / 512
          </span>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          <UniverseGrid
            universeNum={activeUniverse}
            fixtures={patchedFixtures}
            selectedId={selectedFixtureId}
            onSelect={handleSelect}
            onMoveFixture={handleMoveFixture}
          />

          {/* Legend */}
          {patchedFixtures.filter(f => f.universe === activeUniverse).length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {patchedFixtures.filter(f => f.universe === activeUniverse).map(f => {
                const isSelected = selectedFixtureIds.includes(f.nodeId) || selectedFixtureId === f.nodeId;
                return (
                  <button
                    key={f.nodeId}
                    onClick={(e) => handleSelect(f.nodeId, e)}
                    className={`flex items-center gap-2 px-2.5 py-1 rounded border transition-all text-[10px] cursor-pointer ${
                      isSelected
                        ? 'border-white/30 bg-white/10'
                        : 'border-white/5 hover:border-white/15'
                    }`}
                  >
                    <div className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: f.color }} />
                    <span className="text-white font-semibold">{f.name}</span>
                    <span className="text-slate-500">
                      CH {f.startAddress}–{f.startAddress + f.totalChannels - 1}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {patchedFixtures.length === 0 && (
            <div className="mt-16 flex flex-col items-center gap-4 text-center">
              <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center">
                <Wand2 className="w-7 h-7 text-slate-600" />
              </div>
              <div>
                <p className="text-slate-400 font-sans font-semibold mb-1">Aucune fixture patchée</p>
                <p className="text-slate-600 font-sans text-[11px]">
                  Scannez un manuel ou glissez une fixture depuis le Canvas vers l'univers.
                </p>
              </div>
              <button
                onClick={() => openAssistant('scan')}
                className="flex items-center gap-2 px-4 py-2 bg-cyan-500/10 border border-cyan-500/30 rounded-lg text-cyan-400 hover:bg-cyan-500/20 transition-colors text-[11px] font-bold font-sans"
              >
                <Wand2 className="w-4 h-4" />
                SCAN FIXTURE IA
              </button>
            </div>
          )}

          {/* ── Patch spec editor (Show Buddy syntax) ──────────── */}
          <div className="mt-6 border-t border-white/5 pt-4">
            <PatchEditor />
          </div>
        </div>
      <PatchDrawer
        patchedFixtures={patchedFixtures}
        patchCards={patchCards}
        libraryFixtures={libraryFixtures}
        fixtureGroups={fixtureGroups}
        channelDefsFor={channelDefsFor}
        isFixtureLit={isFixtureLit}
        toggleLight={toggleLight}
        moveToFreeAddress={moveToFreeAddress}
        duplicateFixture={duplicateFixture}
        removeFromPatch={removeFromPatch}
      />
      </div>
      )}

      {/* ── RIGHT PANEL : Mes projecteurs ───────────────────── */}
      {isRightPanelVisible ? (
      <DrawerRight
        title={<>Mes projecteurs <span className="font-bold normal-case tracking-normal text-slate-600">· {patchCards.length}</span></>}
        onHide={() => setIsRightPanelVisible(false)}
      >
        <MyFixturesView
          cards={patchCards}
          onToggleLight={toggleLight}
          onRename={(nodeId, name) => {
            updateNodeData(nodeId, { label: name, fixtureName: name });
            addToast({ type: 'success', message: `Renommé : ${name}` });
          }}
          litIds={litIds}
          onVerify={verifyFixture}
          onFix={(nodeId) => {
            const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
            if (fx) moveToFreeAddress(fx, 'corrigé');
          }}
          onRemove={(nodeId) => {
            const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
            if (fx) removeFromPatch(fx);
          }}
          onAdd={() => { setSheetModelId(null); setAddSheetOpen(true); }}
          selectedId={selectedFixtureId}
          onSelect={(nodeId) => {
            const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
            handleSelect(nodeId);
            if (fx) setActiveUniverse(fx.universe);
            setIsBottomPanelVisible(true);
          }}
          onStartCheck={() => setCheckQueue(patchCards.filter((c) => !c.verified && !c.conflict))}
          onNext={goToPlacement}
        >
          <FixtureModels
            libraryFixtures={libraryFixtures}
            onAdd={(modelId) => { setSheetModelId(modelId); setAddSheetOpen(true); }}
            onNew={() => setShowProfileBuilder(true)}
            onScan={() => openAssistant('scan')}
          />
        </MyFixturesView>
      </DrawerRight>
      ) : (
        <DrawerRightHandle onShow={() => setIsRightPanelVisible(true)} />
      )}
      </div>

      </div>
      )}
      {showProfileBuilder && (
        <FixtureProfileBuilder
          onClose={() => setShowProfileBuilder(false)}
          onSuccess={() => {
            addToast({
              type: 'success',
              message: 'Projecteur enregistré avec succès !',
            });
            loadLibraryFixtures();
          }}
        />
      )}
    </div>
  );
}
