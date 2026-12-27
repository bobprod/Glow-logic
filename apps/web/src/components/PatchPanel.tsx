'use client';

import React, { useState, useEffect } from 'react';
import useStore from '../store/useStore';
import { API_BASE } from '../lib/config';
import { socket } from '../lib/socket';
import { useRouter } from 'next/navigation';
import { Wand2, Plus, Grid3X3, CheckCircle2, AlertTriangle, X, Trash2, Lightbulb, Hash } from 'lucide-react';
import FixturesPage from './FixturesPage';
import { dmxEngine } from '../lib/dmxEngine';
import { subscribeDmxStore } from '../lib/dmxLiveStore';
import { fixtureLight } from '../lib/fixtureLightEngine';
import { lightChannelsOf, type LightChannel } from '../lib/fixtureLight';
import FixtureProfileBuilder from './ui/FixtureProfileBuilder';
import PatchEditor from './smart/PatchEditor';
import MyFixturesView, { type FixtureCard } from './patch/MyFixturesView';
import { DrawerRight, DrawerRightHandle, DrawerBottom, DrawerBottomHandle } from './shell/DesignDrawers';
import { useShallow } from 'zustand/react/shallow';
import AddFixturesSheet from './patch/AddFixturesSheet';
import { normalizeFixtureRecord, overlayPatchAddresses } from '../store/slices/smartModeSlice';
import { canonicalizeFixtureNodeIds, fixtureNodeId, missingFixtureNodes, orphanFixtureNodeIds, legacyPlaceholderNodeIds } from '../lib/patchSync';
import GuidedCheck from './patch/GuidedCheck';
import { planAddresses } from '../lib/addressPlan';
import { COLORS, PatchedFixture, LibraryFixture, FixtureGroup, LicenseSnapshot, SavedVenueProfile, FixtureTemplateId, AssistantDmxCommand, AssistantShowProfileId, AssistantControlSurfaceId, AssistantVenueProfileId, ASSISTANT_VENUE_PROFILES, ASSISTANT_CONTROL_SURFACES, ASSISTANT_SHOW_PROFILES, BEGINNER_GOALS, BEGINNER_FIXTURE_TEMPLATES, DEFAULT_GROUPS, PendingPatch, DmxChannelDefinition } from './patch/patchPanelData';
import { UniverseGrid } from './patch/UniverseGrid';
const ControlsDrawer = React.lazy(() => import('./smart/ControlsDrawer'));

// ─── Main PatchPanel ──────────────────────────────────────────────
export default function PatchPanel() {
  const router = useRouter();
  const {
    nodes, updateNodeData, addNode, addToast, onNodesChange,
    selectedFixtureId, selectedFixtureIds,
    selectFixture, selectFixtures, toggleFixtureSelection,
    isBottomPanelVisible, setIsBottomPanelVisible,
    isRightPanelVisible, setIsRightPanelVisible,
    smartPads,
    addSmartPad,
    currentProjectName,
    showLock,
    appMode,
    dmxGroups,
    setGroupMembership,
    setDesignStep,
    fetchFixtures,
    fixtures: storeFixtures,
  } = useStore(useShallow((s) => ({ nodes: s.nodes, updateNodeData: s.updateNodeData, addNode: s.addNode, addToast: s.addToast, onNodesChange: s.onNodesChange, selectedFixtureId: s.selectedFixtureId, selectedFixtureIds: s.selectedFixtureIds, selectFixture: s.selectFixture, selectFixtures: s.selectFixtures, toggleFixtureSelection: s.toggleFixtureSelection, isBottomPanelVisible: s.isBottomPanelVisible, setIsBottomPanelVisible: s.setIsBottomPanelVisible, isRightPanelVisible: s.isRightPanelVisible, setIsRightPanelVisible: s.setIsRightPanelVisible, smartPads: s.smartPads, addSmartPad: s.addSmartPad, currentProjectName: s.currentProjectName, showLock: s.showLock, appMode: s.appMode, dmxGroups: s.dmxGroups, setGroupMembership: s.setGroupMembership, setDesignStep: s.setDesignStep, fetchFixtures: s.fetchFixtures, fixtures: s.fixtures })));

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
  const [patchMenuOpen, setPatchMenuOpen] = useState(false);
  const [modelsOpen, setModelsOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [checkQueue, setCheckQueue] = useState<FixtureCard[] | null>(null);
  const [libraryFixtures, setLibraryFixtures] = useState<LibraryFixture[]>([]);
  const [fixtureGroups, setFixtureGroups] = useState<FixtureGroup[]>([]);
  const [savedVenueProfiles, setSavedVenueProfiles] = useState<SavedVenueProfile[]>([]);
  const [customVenueName, setCustomVenueName] = useState('');
  const [venueSaving, setVenueSaving] = useState(false);
  const [librarySearch, setLibrarySearch] = useState('');
  const [activeUniverse, setActiveUniverse] = useState(1);
  const [showProfileBuilder, setShowProfileBuilder] = useState(false);
  const [assistantVenueProfile, setAssistantVenueProfile] = useState<AssistantVenueProfileId>('wedding_hall');
  const [assistantGoalId, setAssistantGoalId] = useState(BEGINNER_GOALS[0].id);
  const [assistantTemplate, setAssistantTemplate] = useState<FixtureTemplateId>('par_rgbw');
  const [assistantCount, setAssistantCount] = useState(4);
  const [assistantUniverse, setAssistantUniverse] = useState(1);
  const [assistantGroupName, setAssistantGroupName] = useState('Face');
  const [assistantNamePrefix, setAssistantNamePrefix] = useState('Face');
  const [assistantCreateShow, setAssistantCreateShow] = useState(true);
  const [assistantShowProfile, setAssistantShowProfile] = useState<AssistantShowProfileId>('dj');
  const [assistantControlSurface, setAssistantControlSurface] = useState<AssistantControlSurfaceId>('touch');
  const [assistantSaving, setAssistantSaving] = useState(false);
  const [socketReady, setSocketReady] = useState(socket.connected);
  const [licenseSnapshot, setLicenseSnapshot] = useState<LicenseSnapshot | null>(null);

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

  const loadLicenseSnapshot = () => {
    fetch(`${API_BASE}/api/license`)
      .then(r => r.ok ? r.json() : null)
      .then(data => setLicenseSnapshot(data))
      .catch(() => setLicenseSnapshot(null));
  };

  const loadSavedVenueProfiles = () => {
    fetch(`${API_BASE}/api/venue-profiles`)
      .then(r => r.ok ? r.json() : [])
      .then(setSavedVenueProfiles)
      .catch(() => setSavedVenueProfiles([]));
  };

  // ── Pending patch (après sauvegarde scan ou ajout bibliothèque) ─
  const [pendingPatch, setPendingPatch] = useState<PendingPatch | null>(null);
  const [patchUniverse, setPatchUniverse] = useState(1);
  const [patchAddress, setPatchAddress] = useState(1);

  // ── Ajout depuis bibliothèque ────────────────────────────────────
  const [sheetModelId, setSheetModelId] = useState<number | null>(null);

  // ── Patcher la fixture dans le canvas / store ──────────────────
  // Pose une fiche enregistrée sur le patch. Son nœud porte l'id que le store donne au projecteur : c'est lui que
  // la sélection partage avec Programmer et le plan. La fiche entre dans le store en même temps que le nœud, sinon
  // la synchronisation prend ce nœud pour celui d'une fiche supprimée, le retire et le recrée sur l'univers 1.
  const placeFixture = (fixtureId: number, type: string | undefined, position: { x: number; y: number }, data: Record<string, any>) => {
    const { fixtures: known, nodes: current } = useStore.getState();
    if (!known.some((fixture) => fixture.id === fixtureId)) {
      const { fixtureName: name, universe, startAddress, totalChannels, channels, modes } = data;
      useStore.setState({ fixtures: [...known, normalizeFixtureRecord({ id: fixtureId, name, universe, startAddress, totalChannels, channels, modes })] });
    }
    const linked = current.find((node) => node.data?.fixtureId === fixtureId);
    if (linked) {
      updateNodeData(linked.id, data);
      return linked.id;
    }
    const nodeId = fixtureNodeId(fixtureId);
    addNode({ id: nodeId, type, position, data: { ...data, fixtureId } });
    return nodeId;
  };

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
      const response = await fetch(`${API_BASE}/api/fixtures`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          manufacturer: source?.manufacturer,
          channels,
          notes: source?.notes,
          startAddress: free,
          modes: source?.modes ?? src.data.modes,
          category: source?.category,
        }),
      });
      if (!response.ok) throw new Error('fixture_create_failed');
      const saved = await response.json();
      placeFixture(Number(saved.id), src.type, { x: src.position.x + 40, y: src.position.y + 40 },
        { ...src.data, fixtureId: Number(saved.id), label: name, fixtureName: name, startAddress: free, channel: free, channels });
      loadLibraryFixtures();
      addToast({ type: 'success', message: `${fx.name} recréée`, detail: `Copie à CH ${free}` });
    } catch {
      addToast({ type: 'error', message: `${fx.name} n'a pas pu être recréée` });
    }
  };
  // Supprimer : retire du patch (le profil reste dans la bibliothèque). Ctrl+Z annule.
  const removeFromPatch = (fx: { nodeId: string; name: string }) => {
    onNodesChange([{ id: fx.nodeId, type: 'remove' }]);
    if (selectedFixtureId === fx.nodeId) handleSelect('');
    addToast({ type: 'info', message: `${fx.name} retirée du patch`, detail: 'Ctrl+Z pour annuler' });
  };

  // ── Écran « Mes projecteurs » (vue simple du Patch) ─────────
  // Allumer : met le projecteur à fond 3 secondes (dimmer, RGB, blanc), puis remet les valeurs d'avant.
  // Canaux d'un projecteur du patch : ceux du projecteur placé, sinon ceux de sa fiche enregistrée.
  // (Un projecteur ajouté depuis la bibliothèque n'a pas toujours sa liste de canaux : sans elle, seul le canal 1 était allumé.)
  const channelDefsFor = (nodeId: string): DmxChannelDefinition[] => {
    const node = nodes.find((n) => n.id === nodeId);
    const valid = (list: unknown) =>
      ((Array.isArray(list) ? list : []) as DmxChannelDefinition[]).filter((channel) => Number.isFinite(Number(channel.channel)));
    const own = valid(node?.data?.channels);
    if (own.length > 0) return own;
    const fixtureId = node?.data?.fixtureId;
    const saved = libraryFixtures.find((lf) => fixtureId !== undefined && lf.id === Number(fixtureId));
    return valid(saved?.channels);
  };

  // Canaux de lumière d'un projecteur du patch (gradateur, couleurs, blancs) : même logique que le tiroir.
  // Sans liste de canaux connue, on suppose un gradateur sur le canal 1 (ancien comportement de repli).
  const lightChannelsFor = (nodeId: string): LightChannel[] => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return [];
    const found = lightChannelsOf(channelDefsFor(nodeId), fx.universe, fx.startAddress);
    return found.length > 0 ? found : [{ universe: fx.universe, address: fx.startAddress, type: 'dimmer' }];
  };
  // Allumé = lu dans les valeurs DMX vivantes (même source que le tiroir), jamais dans un état séparé.
  const [liveTick, setLiveTick] = React.useState(0);
  React.useEffect(() => subscribeDmxStore(() => setLiveTick((n) => n + 1)), []);
  const isFixtureLit = (nodeId: string) => fixtureLight.isLit(lightChannelsFor(nodeId));
  // Un seul bouton Allumer / Éteindre, partagé avec le tiroir : allumer rend les valeurs d'avant (lib/fixtureLight).
  const toggleLight = (nodeId: string) => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return;
    const channels = lightChannelsFor(nodeId);
    if (fixtureLight.isLit(channels)) {
      fixtureLight.lightOff(channels);
      addToast({ type: 'info', message: `${fx.name} éteint` });
      return;
    }
    fixtureLight.lightOn(channels);
    addToast({
      type: socketReady ? 'info' : 'warning',
      message: `${fx.name} allumé`,
      detail: socketReady
        ? 'Il reste allumé : cliquez sur Éteindre pour le couper.'
        : "Le backend DMX n'est pas connecté : rien ne s'allumera.",
    });
  };
  // Repérage (vérification guidée) : tout à fond 3 secondes, puis les valeurs d'avant reviennent.
  // On garde la toute première valeur d'avant, même si on clique plusieurs fois.
  const pulseRestore = React.useRef(new Map<string, { previous: number; timer?: number }>());
  const pulseFixture = (nodeId: string) => {
    const fx = patchedFixtures.find((p) => p.nodeId === nodeId);
    if (!fx) return;
    lightChannelsFor(nodeId).forEach(({ universe, address }) => {
      const key = `${universe}:${address}`;
      const active = pulseRestore.current.get(key);
      const previous = active ? active.previous : dmxEngine.getChannel(universe, address);
      if (active?.timer) window.clearTimeout(active.timer);
      dmxEngine.setChannel(universe, address, 255);
      const timer = window.setTimeout(() => {
        dmxEngine.setChannel(universe, address, previous);
        pulseRestore.current.delete(key);
      }, 3000);
      pulseRestore.current.set(key, { previous, timer });
    });
    addToast({
      type: socketReady ? 'info' : 'warning',
      message: `${fx.name} allumé`,
      detail: socketReady
        ? `Regardez la scène (U${fx.universe} · CH ${fx.startAddress}).`
        : "Le backend DMX n'est pas connecté : rien ne s'allumera.",
    });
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
    loadLicenseSnapshot();
    loadSavedVenueProfiles();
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

  // Le numéro DMX réglé ici fait foi : on l'applique à la liste que lit Programmer (sans écrire en base).
  useEffect(() => {
    const current = useStore.getState().fixtures;
    const aligned = overlayPatchAddresses(current, nodes);
    if (aligned !== current) useStore.setState({ fixtures: aligned });
  }, [nodes]);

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
  // Ensemble des projecteurs allumés, recalculé à chaque changement DMX (liveTick).
  const litIds = React.useMemo(
    () => new Set(patchedFixtures.filter((fx) => isFixtureLit(fx.nodeId)).map((fx) => fx.nodeId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [patchedFixtures, liveTick, nodes, libraryFixtures],
  );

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
  const assistantTemplateDefinition = BEGINNER_FIXTURE_TEMPLATES[assistantTemplate];
  const assistantFirstAddress = findNextFreeAddress(assistantTemplateDefinition.channels.length, assistantUniverse);
  const assistantLastAddress = assistantFirstAddress + assistantTemplateDefinition.channels.length * assistantCount - 1;
  const assistantControlDefinition = ASSISTANT_CONTROL_SURFACES[assistantControlSurface];
  const assistantGroupExists = fixtureGroups.some(group => group.name.toLowerCase() === assistantGroupName.toLowerCase());
  const hasMappedMidi = assistantControlDefinition.notes.some(note => note >= 0);
  const licenseReady =
    !licenseSnapshot ||
    licenseSnapshot.mode === 'activated' ||
    (licenseSnapshot.mode === 'trial' && (licenseSnapshot.trialDaysRemaining ?? 1) > 0);
  const readinessItems = [
    {
      label: 'Backend live',
      ok: socketReady,
      detail: socketReady ? 'Connecté' : 'Serveur ou socket hors ligne',
    },
    {
      label: 'Licence',
      ok: licenseReady,
      warn: !!licenseSnapshot && !licenseSnapshot.offlineReady,
      detail: licenseSnapshot
        ? `${licenseSnapshot.mode}${licenseSnapshot.offlineReady ? ' · offline prêt' : ' · offline à préparer'}`
        : 'Non vérifiée',
    },
    {
      label: 'Patch DMX',
      ok: assistantLastAddress <= 512,
      detail: `U${assistantUniverse} CH${assistantFirstAddress}-${assistantLastAddress}`,
    },
    {
      label: 'Groupe live',
      ok: assistantGroupExists || assistantCreateShow,
      warn: !assistantGroupExists,
      detail: assistantGroupExists ? `${assistantGroupName} existe` : `${assistantGroupName} sera créé`,
    },
    {
      label: 'Pads show',
      ok: assistantCreateShow || smartPads.length > 0,
      detail: assistantCreateShow ? '4 pads générés' : `${smartPads.length} pad(s) existant(s)`,
    },
    {
      label: 'Contrôle',
      ok: assistantControlSurface === 'touch' || hasMappedMidi,
      warn: assistantControlSurface === 'touch',
      detail: assistantControlDefinition.label,
    },
    {
      label: 'Projet',
      ok: !!currentProjectName,
      warn: currentProjectName === 'Untitled Project',
      detail: currentProjectName || 'Projet sans nom',
    },
    {
      label: 'Show Lock',
      ok: true,
      warn: !showLock,
      detail: showLock ? 'Actions dangereuses verrouillées' : 'Désactivé',
    },
  ];

  const applyVenueProfile = (id: AssistantVenueProfileId) => {
    const profile = ASSISTANT_VENUE_PROFILES[id];
    setAssistantVenueProfile(id);
    setAssistantTemplate(profile.template);
    setAssistantCount(profile.count);
    setAssistantGroupName(profile.groupName);
    setAssistantNamePrefix(profile.namePrefix);
    setAssistantShowProfile(profile.showProfile);
    setAssistantControlSurface(profile.controlSurface);
    setAssistantCreateShow(true);
  };

  const applySavedVenueProfile = (profile: SavedVenueProfile) => {
    const data = profile.data || {};
    if (data.template && BEGINNER_FIXTURE_TEMPLATES[data.template]) setAssistantTemplate(data.template);
    if (data.count) setAssistantCount(Math.max(1, Math.min(32, Number(data.count) || 1)));
    if (data.universe) setAssistantUniverse(Math.max(1, Math.min(4, Number(data.universe) || 1)));
    if (data.groupName) setAssistantGroupName(data.groupName);
    if (data.namePrefix) setAssistantNamePrefix(data.namePrefix);
    if (data.showProfile && ASSISTANT_SHOW_PROFILES[data.showProfile]) setAssistantShowProfile(data.showProfile);
    if (data.controlSurface && ASSISTANT_CONTROL_SURFACES[data.controlSurface]) setAssistantControlSurface(data.controlSurface);
    if (data.createShow !== undefined) setAssistantCreateShow(Boolean(data.createShow));
    setCustomVenueName(profile.name);
  };

  const saveCurrentVenueProfile = async () => {
    const name = customVenueName.trim();
    if (!name) {
      addToast({ type: 'error', message: 'Nom du lieu requis' });
      return;
    }

    setVenueSaving(true);
    try {
      const response = await fetch(`${API_BASE}/api/venue-profiles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          data: {
            template: assistantTemplate,
            count: assistantCount,
            universe: assistantUniverse,
            groupName: assistantGroupName,
            namePrefix: assistantNamePrefix,
            showProfile: assistantShowProfile,
            controlSurface: assistantControlSurface,
            createShow: assistantCreateShow,
          },
        }),
      });
      if (!response.ok) throw new Error('venue_save_failed');
      await loadSavedVenueProfiles();
      addToast({ type: 'success', message: `Lieu "${name}" sauvegardé` });
    } catch {
      addToast({ type: 'error', message: 'Impossible de sauvegarder le lieu' });
    } finally {
      setVenueSaving(false);
    }
  };

  const deleteSavedVenueProfile = async (profile: SavedVenueProfile) => {
    if (showLock) {
      addToast({
        type: 'error',
        message: 'Show Lock actif',
        detail: 'Désactivez le verrou pour supprimer un lieu.',
      });
      return;
    }
    if (!window.confirm(`Supprimer le lieu "${profile.name}" ?`)) return;
    try {
      await fetch(`${API_BASE}/api/venue-profiles/${profile.id}`, { method: 'DELETE' });
      await loadSavedVenueProfiles();
      addToast({ type: 'success', message: `Lieu "${profile.name}" supprimé` });
    } catch {
      addToast({ type: 'error', message: 'Impossible de supprimer le lieu' });
    }
  };

  const applyBeginnerGoal = (goal: typeof BEGINNER_GOALS[number]) => {
    setAssistantGoalId(goal.id);
    setAssistantTemplate(goal.template);
    setAssistantCount(goal.count);
    setAssistantGroupName(goal.groupName);
    setAssistantNamePrefix(goal.namePrefix);
    if (goal.id === 'front_wash') setAssistantShowProfile('conference');
    if (goal.id === 'dancefloor_color') setAssistantShowProfile('dj');
    if (goal.id === 'back_beams') setAssistantShowProfile('live_band');
    if (goal.id === 'impact') setAssistantShowProfile('dj');
  };

  const buildCommandsForFixture = (
    universe: number,
    startAddress: number,
    channels: typeof BEGINNER_FIXTURE_TEMPLATES[FixtureTemplateId]['channels'],
    color: { r: number; g: number; b: number; w?: number },
    options: { intensity?: number; strobe?: number; gobo?: number; prism?: number; center?: boolean } = {},
  ): AssistantDmxCommand[] => {
    const commands: AssistantDmxCommand[] = [];
    const intensity = options.intensity ?? 220;

    channels.forEach((channel) => {
      const absoluteChannel = startAddress + channel.channel - 1;
      let value: number | null = null;

      switch (channel.type) {
        case 'dimmer':
        case 'intensity':
        case 'shutter':
          value = intensity;
          break;
        case 'red':
          value = color.r;
          break;
        case 'green':
          value = color.g;
          break;
        case 'blue':
          value = color.b;
          break;
        case 'white':
          value = color.w ?? 0;
          break;
        case 'amber':
          value = Math.round((color.r + color.g) / 3);
          break;
        case 'uv':
          value = Math.max(color.b, color.r > color.g ? 120 : 0);
          break;
        case 'strobe':
          value = options.strobe ?? 0;
          break;
        case 'pan':
        case 'tilt':
          value = options.center === false ? null : 127;
          break;
        case 'pan_fine':
        case 'tilt_fine':
          value = options.center === false ? null : 0;
          break;
        case 'speed':
          value = 90;
          break;
        case 'color_wheel':
          value = color.b > color.r && color.b > color.g ? 125 : color.r > color.g ? 15 : color.g > color.r ? 45 : 5;
          break;
        case 'gobo':
          value = options.gobo ?? 0;
          break;
        case 'prism':
          value = options.prism ?? 0;
          break;
        default:
          value = null;
      }

      if (value !== null) {
        commands.push({ universe, channel: absoluteChannel, value: Math.max(0, Math.min(255, value)) });
      }
    });

    return commands;
  };

  const createStarterPads = (
    createdFixtures: Array<{
      universe: number;
      startAddress: number;
      channels: typeof BEGINNER_FIXTURE_TEMPLATES[FixtureTemplateId]['channels'];
    }>,
  ) => {
    const nextWidget = smartPads.length > 0 ? Math.max(...smartPads.map(pad => pad.qlcWidget)) + 1 : 20;
    const nextId = smartPads.length > 0 ? Math.max(...smartPads.map(pad => pad.id)) + 1 : 1;
    const padPresets = ASSISTANT_SHOW_PROFILES[assistantShowProfile].pads;
    const controlSurface = ASSISTANT_CONTROL_SURFACES[assistantControlSurface];

    padPresets.forEach((preset, index) => {
      const dmxCommands = createdFixtures.flatMap(fixture =>
        buildCommandsForFixture(fixture.universe, fixture.startAddress, fixture.channels, preset.rgb, preset.options),
      );

      addSmartPad({
        id: nextId + index,
        name: `${assistantGroupName} ${preset.name}`,
        color: preset.color,
        textColor: preset.textColor,
        iconName: preset.iconName,
        qlcPage: 1,
        qlcWidget: nextWidget + index,
        dmxCommands,
        midiNote: controlSurface.notes[index] ?? -1,
        midiChannel: controlSurface.midiChannel,
        gridCol: index % 4,
        gridRow: Math.floor(index / 4),
        gridW: 1,
        gridH: 1,
      });
    });
  };

  const runBeginnerAssistant = async () => {
    const template = BEGINNER_FIXTURE_TEMPLATES[assistantTemplate];
    const totalChannels = template.channels.length;
    const firstAddress = findNextFreeAddress(totalChannels, assistantUniverse);
    const lastAddress = firstAddress + totalChannels * assistantCount - 1;

    if (lastAddress > 512) {
      addToast({
        type: 'error',
        message: 'Pas assez de place dans cet univers',
        detail: `${assistantCount} x ${totalChannels} canaux dépasserait le canal 512.`,
      });
      return;
    }

    setAssistantSaving(true);
    try {
      const createdFixtureIds: number[] = [];
      const createdNodeIds: string[] = [];
      const createdFixturesForShow: Array<{
        universe: number;
        startAddress: number;
        channels: typeof template.channels;
      }> = [];

      for (let index = 0; index < assistantCount; index++) {
        const startAddress = firstAddress + index * totalChannels;
        const fixtureName = `${assistantNamePrefix || template.label} ${index + 1}`;
        const response = await fetch(`${API_BASE}/api/fixtures`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fixtureName,
            manufacturer: template.manufacturer,
            channels: template.channels,
            notes: `Assistant débutant · ${template.label} · ${template.modeName}`,
            startAddress,
            modes: [{
              name: template.modeName,
              channels: template.channels.map(channel => channel.type),
            }],
          }),
        });
        if (!response.ok) throw new Error('fixture_create_failed');
        const saved = await response.json();
        const fixtureId = Number(saved.id);
        createdFixtureIds.push(fixtureId);
        createdFixturesForShow.push({
          universe: assistantUniverse,
          startAddress,
          channels: template.channels,
        });

        createdNodeIds.push(placeFixture(fixtureId, 'fixtureNode', { x: 120 + (index % 6) * 120, y: 120 + Math.floor(index / 6) * 110 }, {
          label: fixtureName,
          fixtureName,
          totalChannels,
          startAddress,
          universe: assistantUniverse,
          channels: template.channels,
          modes: [{ name: template.modeName, channels: template.channels.map(channel => channel.type) }],
        }));
      }

      const definition =
        DEFAULT_GROUPS.find(group => group.name === assistantGroupName) ??
        { name: assistantGroupName, role: 'custom', color: '#06b6d4' };
      const existingGroup = fixtureGroups.find(group => group.name.toLowerCase() === assistantGroupName.toLowerCase());
      const mergedFixtureIds = Array.from(new Set([...(existingGroup?.fixtureIds || []), ...createdFixtureIds]));

      await fetch(`${API_BASE}/api/fixture-groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: existingGroup?.id,
          name: assistantGroupName,
          role: definition.role,
          color: definition.color,
          fixtureIds: mergedFixtureIds,
        }),
      });

      await loadLibraryFixtures();
      await loadFixtureGroups();
      if (assistantCreateShow) {
        createStarterPads(createdFixturesForShow);
      }
      selectFixtures(createdNodeIds, createdNodeIds[0]);
      setActiveUniverse(assistantUniverse);
      setActiveTab('patch');
      addToast({
        type: 'success',
        message: `${assistantCount} projecteur(s) patché(s)`,
        detail: `U${assistantUniverse} CH${firstAddress}-${lastAddress} · groupe ${assistantGroupName}`,
      });
    } catch {
      addToast({ type: 'error', message: "L'assistant n'a pas pu créer le patch" });
    } finally {
      setAssistantSaving(false);
    }
  };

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
    const totalChannels = spec.channels.length;
    setAssistantSaving(true);
    try {
      const createdFixtureIds: number[] = [];
      const createdNodeIds: string[] = [];
      for (let index = 0; index < count; index++) {
        const startAddress = plan.starts[index];
        const fixtureName = plan.names[index];
        const response = await fetch(`${API_BASE}/api/fixtures`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: fixtureName,
            manufacturer: spec.manufacturer,
            channels: spec.channels,
            notes: `Ajout simple · ${spec.label} · ${spec.modeName}`,
            startAddress,
            modes: [{ name: spec.modeName, channels: spec.channels.map(c => c.type) }],
          }),
        });
        if (!response.ok) throw new Error('fixture_create_failed');
        const saved = await response.json();
        const fixtureId = Number(saved.id);
        createdFixtureIds.push(fixtureId);
        createdNodeIds.push(placeFixture(fixtureId, 'fixtureNode', { x: 120 + ((patchedFixtures.length + index) % 6) * 120, y: 120 + Math.floor((patchedFixtures.length + index) / 6) * 110 }, {
          label: fixtureName,
          fixtureName,
          totalChannels,
          startAddress,
          universe: plan.universe,
          channels: spec.channels,
          modes: [{ name: spec.modeName, channels: spec.channels.map(c => c.type) }],
        }));
      }
      // Groupe par défaut du type (Face, Fond…), fusionné avec l'existant. Pas de groupe pour un modèle de la bibliothèque.
      if (spec.groupName) {
        const groupName = spec.groupName;
        const definition = DEFAULT_GROUPS.find(g => g.name === groupName) ?? { name: groupName, role: 'custom', color: '#06b6d4' };
        const existingGroup = fixtureGroups.find(g => g.name.toLowerCase() === groupName.toLowerCase());
        await fetch(`${API_BASE}/api/fixture-groups`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: existingGroup?.id,
            name: groupName,
            role: definition.role,
            color: definition.color,
            fixtureIds: Array.from(new Set([...(existingGroup?.fixtureIds || []), ...createdFixtureIds])),
          }),
        });
      }
      await loadLibraryFixtures();
      await loadFixtureGroups();
      selectFixtures(createdNodeIds, createdNodeIds[0]);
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
      setAssistantSaving(false);
    }
  };

  const filteredLibrary = libraryFixtures.filter(f =>
    f.name.toLowerCase().includes(librarySearch.toLowerCase()) ||
    (f.manufacturer ?? '').toLowerCase().includes(librarySearch.toLowerCase()),
  );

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
            saving={assistantSaving}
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
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto grid lg:grid-cols-[1.1fr_0.9fr] gap-5">
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5 space-y-5">
              <div>
                <p className="text-emerald-400 text-xs font-black uppercase tracking-widest flex items-center gap-2">
                  <Lightbulb className="w-4 h-4" />
                  Assistant patch débutant
                </p>
                <h3 className="text-white text-lg font-black mt-2">Créer et patcher des projecteurs automatiquement</h3>
                <p className="text-slate-400 text-xs mt-1 leading-relaxed">
                  Choisissez un type, un nombre de projecteurs et un groupe live. Glow Logic crée les fixtures, trouve une adresse DMX libre et les assigne au contrôle tactile.
                </p>
              </div>

              <div className="space-y-3">
                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Lieu</p>
                <div className="grid sm:grid-cols-3 gap-3">
                  {Object.entries(ASSISTANT_VENUE_PROFILES).map(([id, profile]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyVenueProfile(id as AssistantVenueProfileId)}
                      className={`text-left rounded-xl border p-3 transition-all ${
                        assistantVenueProfile === id
                          ? 'bg-violet-500/10 border-violet-400/50'
                          : 'bg-black/25 border-white/5 hover:border-white/15'
                      }`}
                    >
                      <p className="text-white text-xs font-bold">{profile.label}</p>
                      <p className="text-slate-500 text-[10px] mt-1 leading-relaxed">{profile.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-white/5 bg-black/20 p-4">
                <div className="flex items-center gap-2">
                  <input
                    value={customVenueName}
                    onChange={e => setCustomVenueName(e.target.value)}
                    placeholder="Nom du lieu"
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-violet-400/50"
                  />
                  <button
                    type="button"
                    onClick={saveCurrentVenueProfile}
                    disabled={venueSaving}
                    className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/30 text-violet-200 text-xs font-bold disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {venueSaving ? 'Sauvegarde...' : 'Sauver lieu'}
                  </button>
                </div>

                {savedVenueProfiles.length > 0 && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    {savedVenueProfiles.map(profile => (
                      <div key={profile.id} className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] p-2">
                        <button
                          type="button"
                          onClick={() => applySavedVenueProfile(profile)}
                          className="flex-1 text-left min-w-0"
                        >
                          <p className="text-white text-xs font-bold truncate">{profile.name}</p>
                          <p className="text-slate-500 text-[10px] truncate">
                            {profile.data?.groupName || 'Groupe'} · {profile.data?.count || 1} projecteur(s)
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSavedVenueProfile(profile)}
                          className="w-7 h-7 rounded-lg border border-white/5 text-slate-500 hover:text-red-300 hover:border-red-400/30 flex items-center justify-center"
                          title="Supprimer ce lieu"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Je veux...</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {BEGINNER_GOALS.map(goal => (
                    <button
                      key={goal.id}
                      type="button"
                      onClick={() => applyBeginnerGoal(goal)}
                      className={`text-left rounded-xl border p-4 transition-all ${
                        assistantGoalId === goal.id
                          ? 'bg-cyan-500/10 border-cyan-400/50'
                          : 'bg-black/25 border-white/5 hover:border-white/15'
                      }`}
                    >
                      <p className="text-white text-sm font-bold">{goal.title}</p>
                      <p className="text-slate-500 text-[11px] mt-1 leading-relaxed">{goal.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {Object.entries(BEGINNER_FIXTURE_TEMPLATES).map(([id, template]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setAssistantTemplate(id as FixtureTemplateId);
                      setAssistantGroupName(template.groupName);
                      setAssistantNamePrefix(template.groupName);
                    }}
                    className={`text-left rounded-xl border p-4 transition-all ${
                      assistantTemplate === id
                        ? 'bg-emerald-500/10 border-emerald-400/50 shadow-[0_0_18px_rgba(16,185,129,0.08)]'
                        : 'bg-black/25 border-white/5 hover:border-white/15'
                    }`}
                  >
                    <p className="text-white text-sm font-bold">{template.label}</p>
                    <p className="text-slate-500 text-[11px] mt-1">{template.modeName} · {template.channels.length} ch</p>
                    <p className="text-emerald-400/80 text-[10px] font-bold mt-2 uppercase">Groupe conseillé: {template.groupName}</p>
                  </button>
                ))}
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <label className="space-y-1.5">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Nombre</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={assistantCount}
                    onChange={e => setAssistantCount(Math.max(1, Math.min(32, Number(e.target.value) || 1)))}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-400/50"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Univers</span>
                  <select
                    value={assistantUniverse}
                    onChange={e => setAssistantUniverse(Number(e.target.value))}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-400/50"
                  >
                    {[1, 2, 3, 4].map(universe => <option key={universe} value={universe}>U{universe}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Groupe live</span>
                  <select
                    value={assistantGroupName}
                    onChange={e => {
                      setAssistantGroupName(e.target.value);
                      setAssistantNamePrefix(e.target.value);
                    }}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-400/50"
                  >
                    {DEFAULT_GROUPS.filter(group => group.name !== 'Master').map(group => (
                      <option key={group.name} value={group.name}>{group.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-[10px] text-slate-500 font-bold uppercase">Nom</span>
                  <input
                    value={assistantNamePrefix}
                    onChange={e => setAssistantNamePrefix(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-emerald-400/50"
                  />
                </label>
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-white/5 bg-black/25 p-4 cursor-pointer hover:border-emerald-400/30 transition-all">
                <input
                  type="checkbox"
                  checked={assistantCreateShow}
                  onChange={e => setAssistantCreateShow(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-400"
                />
                <span>
                  <span className="block text-sm font-bold text-white">Créer aussi un mini show prêt à jouer</span>
                  <span className="block text-[11px] text-slate-500 mt-1 leading-relaxed">
                    Ajoute 4 pads tactiles/MIDI non assignés: blanc, bleu, couleur et impact.
                  </span>
                </span>
              </label>

              {assistantCreateShow && (
                <div className="space-y-3">
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Type de show</p>
                  <div className="grid sm:grid-cols-3 gap-3">
                    {Object.entries(ASSISTANT_SHOW_PROFILES).map(([id, profile]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAssistantShowProfile(id as AssistantShowProfileId)}
                        className={`text-left rounded-xl border p-3 transition-all ${
                          assistantShowProfile === id
                            ? 'bg-amber-500/10 border-amber-400/50'
                            : 'bg-black/25 border-white/5 hover:border-white/15'
                        }`}
                      >
                        <p className="text-white text-xs font-bold">{profile.label}</p>
                        <p className="text-slate-500 text-[10px] mt-1 leading-relaxed">{profile.description}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {assistantCreateShow && (
                <div className="space-y-3">
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Contrôle live</p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {Object.entries(ASSISTANT_CONTROL_SURFACES).map(([id, surface]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAssistantControlSurface(id as AssistantControlSurfaceId)}
                        className={`text-left rounded-xl border p-3 transition-all ${
                          assistantControlSurface === id
                            ? 'bg-cyan-500/10 border-cyan-400/50'
                            : 'bg-black/25 border-white/5 hover:border-white/15'
                        }`}
                      >
                        <p className="text-white text-xs font-bold">{surface.label}</p>
                        <p className="text-slate-500 text-[10px] mt-1 leading-relaxed">{surface.description}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={runBeginnerAssistant}
                disabled={assistantSaving}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-black text-sm font-black transition-all"
              >
                <Wand2 className="w-4 h-4" />
                {assistantSaving ? 'Création du patch...' : 'Créer le patch automatiquement'}
              </button>
            </div>

            <div className="bg-black/25 border border-white/5 rounded-2xl p-5 space-y-4">
              <p className="text-xs text-slate-500 font-black uppercase tracking-widest">Prévisualisation</p>
              {(() => {
                const template = BEGINNER_FIXTURE_TEMPLATES[assistantTemplate];
                const start = findNextFreeAddress(template.channels.length, assistantUniverse);
                const end = start + template.channels.length * assistantCount - 1;
                return (
                  <div className="space-y-3">
                    <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                      <span className="text-slate-400">Lieu</span>
                      <span className="text-white font-bold">{ASSISTANT_VENUE_PROFILES[assistantVenueProfile].label}</span>
                    </div>
                    <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                      <span className="text-slate-400">Type</span>
                      <span className="text-white font-bold">{template.label}</span>
                    </div>
                    <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                      <span className="text-slate-400">Adresses</span>
                      <span className={end > 512 ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'}>
                        U{assistantUniverse} CH{start}-{end}
                      </span>
                    </div>
                    <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                      <span className="text-slate-400">Groupe</span>
                      <span className="text-white font-bold">{assistantGroupName}</span>
                    </div>
                    <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                      <span className="text-slate-400">Show prêt</span>
                      <span className={assistantCreateShow ? 'text-emerald-400 font-bold' : 'text-slate-500 font-bold'}>
                        {assistantCreateShow ? '4 pads tactiles' : 'Non'}
                      </span>
                    </div>
                    {assistantCreateShow && (
                      <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                        <span className="text-slate-400">Profil</span>
                        <span className="text-white font-bold">{ASSISTANT_SHOW_PROFILES[assistantShowProfile].label}</span>
                      </div>
                    )}
                    {assistantCreateShow && (
                      <div className="flex justify-between bg-white/[0.03] rounded-xl px-4 py-3">
                        <span className="text-slate-400">Contrôle</span>
                        <span className="text-white font-bold">{ASSISTANT_CONTROL_SURFACES[assistantControlSurface].label}</span>
                      </div>
                    )}
                    <div className="border-t border-white/5 pt-4 space-y-2">
                      <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Pre-check show</p>
                      {readinessItems.map(item => {
                        const tone = item.ok && !item.warn
                          ? 'text-emerald-400 bg-emerald-500/10 border-emerald-400/20'
                          : item.ok || item.warn
                            ? 'text-amber-300 bg-amber-500/10 border-amber-400/20'
                            : 'text-red-400 bg-red-500/10 border-red-400/20';
                        return (
                          <div key={item.label} className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
                            <span className="flex items-center gap-2 min-w-0">
                              <span className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${tone}`}>
                                {item.ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                              </span>
                              <span className="text-white text-xs font-bold truncate">{item.label}</span>
                            </span>
                            <span className="text-slate-500 text-[10px] font-mono text-right truncate max-w-[150px]">{item.detail}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="text-xs text-slate-500 leading-relaxed border-t border-white/5 pt-4">
                      Après création, les faders SmartDashboard contrôleront ce groupe sans réglage DMX manuel. Si votre fixture réelle a un footprint différent, utilisez ensuite le scan IA de manuel.
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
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

          {/* ── Panneau de confirmation "Patcher dans l'univers" ── */}
          {pendingPatch && (() => {
            const hasConflict = patchedFixtures.some(f =>
              f.universe === patchUniverse &&
              f.startAddress < patchAddress + pendingPatch.totalChannels &&
              f.startAddress + f.totalChannels > patchAddress
            );
            const conflictingFixture = patchedFixtures.find(f =>
              f.universe === patchUniverse &&
              f.startAddress < patchAddress + pendingPatch.totalChannels &&
              f.startAddress + f.totalChannels > patchAddress
            );
            return (
              <div className="sticky bottom-0 left-0 right-0 z-50 bg-[#0a0c10]/95 backdrop-blur-xl border-t-2 border-cyan-500/40 shadow-[0_-10px_40px_rgba(0,0,0,0.8)] p-4 font-sans">
                <div className="flex items-start justify-between gap-4 max-w-3xl mx-auto">
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="w-10 h-10 rounded-full bg-green-500/20 border border-green-500/40 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-green-400" />
                    </div>
                    <div>
                      <p className="text-white font-bold text-sm">{pendingPatch.name}</p>
                      <p className="text-slate-400 text-[11px]">{pendingPatch.totalChannels} canaux · sauvegardée ✓</p>
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col gap-2">
                    <p className="text-slate-400 text-[11px] font-bold uppercase tracking-widest">Patcher dans l'univers :</p>
                    <div className="flex items-center gap-3 flex-wrap">
                      {/* Universe selector */}
                      <div className="flex gap-1">
                        {[1,2,3,4].map(u => (
                          <button
                            key={u}
                            onClick={() => setPatchUniverse(u)}
                            className={`w-8 h-8 rounded-lg text-xs font-bold transition-all border ${
                              patchUniverse === u
                                ? 'bg-cyan-500 text-black border-cyan-400'
                                : 'bg-black/40 text-slate-400 border-white/10 hover:border-cyan-500/40'
                            }`}
                          >
                            {u}
                          </button>
                        ))}
                      </div>

                      {/* Address input */}
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500 text-[11px]">Adresse DMX :</span>
                        <input
                          type="number"
                          min={1}
                          max={512 - pendingPatch.totalChannels + 1}
                          value={patchAddress}
                          onChange={e => setPatchAddress(Math.max(1, Math.min(512, parseInt(e.target.value) || 1)))}
                          className="w-16 bg-black/60 border border-white/20 rounded px-2 py-1 text-white text-sm font-mono text-center focus:outline-none focus:border-cyan-500/60"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const freeAddr = findNextFreeAddress(pendingPatch.totalChannels, patchUniverse);
                            setPatchAddress(freeAddr);
                            addToast({
                              type: 'info',
                              message: `Adresse libre : CH ${freeAddr}`,
                              detail: `Aucun conflit sur l'univers ${patchUniverse}.`,
                            });
                          }}
                          className="flex items-center gap-1 px-2 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20 rounded text-[10px] font-bold font-sans transition-all"
                          title="Trouver automatiquement la première adresse libre"
                        >
                          <Wand2 className="w-3 h-3" />
                          Auto-Address
                        </button>
                        <span className="text-slate-600 text-[11px]">
                          → CH {patchAddress}–{patchAddress + pendingPatch.totalChannels - 1}
                        </span>
                      </div>

                      {/* Conflict warning */}
                      {hasConflict && (
                        <div className="flex items-center gap-1.5 px-2 py-1 bg-orange-500/10 border border-orange-500/30 rounded text-orange-400 text-[10px]">
                          <AlertTriangle className="w-3 h-3" />
                          Conflit avec &quot;{conflictingFixture?.name}&quot;
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setPendingPatch(null)}
                      className="p-2 text-slate-500 hover:text-white transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                    <button
                      onClick={confirmPatch}
                      disabled={hasConflict}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                        hasConflict
                          ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                          : 'bg-cyan-500 hover:bg-cyan-400 text-black shadow-[0_0_20px_rgba(6,182,212,0.3)]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Confirmer le patch
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      ) : activeTab === 'assistant' ? (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto space-y-3">
            <p className="text-slate-400 text-xs">
              {patchedFixtures.length} projecteur(s) patché(s) · {fixtureGroups.length} groupe(s)
            </p>
            {patchedFixtures.length === 0 && (
              <p className="text-slate-500 text-sm">Aucun projecteur patché. Utilisez Créer ou Scanner.</p>
            )}
            {patchedFixtures.map((fx) => {
              const endAddress = fx.startAddress + fx.totalChannels - 1;
              const conflicts = patchedFixtures.filter((o) =>
                o !== fx && o.universe === fx.universe &&
                o.startAddress <= endAddress && o.startAddress + o.totalChannels - 1 >= fx.startAddress
              );
              const groups = fixtureGroups.filter((g) => fx.fixtureId !== undefined && g.fixtureIds.includes(fx.fixtureId));
              return (
                <div key={fx.nodeId} className="bg-white/[0.02] border border-white/5 rounded-xl p-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-white font-bold text-sm">{fx.name}</p>
                    <p className="text-slate-500 text-[11px] font-mono">U{fx.universe} · CH {fx.startAddress}–{endAddress} · {fx.totalChannels} canaux</p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {groups.length === 0 && (
                      <select
                        value=""
                        onChange={(e) => {
                          const target = dmxGroups.find((g) => g.id === e.target.value);
                          if (target && fx.fixtureId !== undefined) setGroupMembership([fx.fixtureId], target.id);
                        }}
                        className="bg-black/60 border border-white/15 rounded px-2 py-1 text-[10px] text-slate-300"
                      >
                        <option value="">+ Groupe…</option>
                        {dmxGroups.map((g) => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                        ))}
                      </select>
                    )}
                    {groups.map((g) => (
                      <span key={g.id} className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">{g.name}</span>
                    ))}
                    {conflicts.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-400 text-[10px] font-bold">Conflit d'adresse</span>
                    )}
                    {conflicts.length > 0 && (
                      <button onClick={() => moveToFreeAddress(fx, 'corrigée')} className="px-2 py-1 rounded bg-orange-500/10 hover:bg-orange-500/20 text-orange-300 text-[10px] font-bold">Améliorer</button>
                    )}
                    <button onClick={() => moveToFreeAddress(fx, 'refaite')} className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-bold">Refaire</button>
                    <button onClick={() => duplicateFixture(fx)} className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 text-[10px] font-bold">Recréer</button>
                    <button onClick={() => removeFromPatch(fx)} className="px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 text-[10px] font-bold">Supprimer</button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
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
      {/* ── Barre du bas : une seule bande de contrôles (même composant que Programmer) + champs du Patch en slot ── */}
      {(() => {
        const sel = patchedFixtures.find((f) => f.nodeId === selectedFixtureId);
        const card = patchCards.find((c) => c.nodeId === selectedFixtureId);
        // Tiroir fermé : la poignée ▲ CONTROLES prend la place (même comportement que Programmer).
        if (!isBottomPanelVisible) {
          return <DrawerBottomHandle onShow={() => setIsBottomPanelVisible(true)} />;
        }
        if (!sel || !card) {
          return (
            <DrawerBottom onHide={() => setIsBottomPanelVisible(false)}>
              <div className="h-full flex items-center px-3 text-slate-500 text-[12px] font-sans">
                Cliquez un projecteur dans la liste ou une case du tableau pour ouvrir ses contrôles.
              </div>
            </DrawerBottom>
          );
        }
        const chDefs = channelDefsFor(sel.nodeId);
        const status = card.conflict
          ? { label: 'Conflit', cls: 'bg-red-500/15 text-red-300' }
          : card.verified
            ? { label: 'Prêt', cls: 'bg-emerald-500/15 text-emerald-300' }
            : { label: 'À vérifier', cls: 'bg-amber-500/15 text-amber-300' };
        const groupNames = fixtureGroups.filter((g) => sel.fixtureId !== undefined && g.fixtureIds.includes(sel.fixtureId)).map((g) => g.name);
        // Le widget pilote le VRAI numéro du patch (pas celui de la fiche enregistrée).
        const buildDrawerFixture = (p: typeof sel) => {
          const rec = libraryFixtures.find((lf) => p.fixtureId !== undefined && lf.id === p.fixtureId);
          return normalizeFixtureRecord({
            ...(rec ?? {}),
            id: p.fixtureId ?? 9999,
            fixtureId: p.fixtureId,
            nodeId: p.nodeId,
            name: p.name,
            universe: p.universe,
            startAddress: p.startAddress,
            start_address: p.startAddress,
            channels: p === sel ? chDefs : channelDefsFor(p.nodeId),
          });
        };
        // Le tiroir suit toute la sélection (Ctrl/Maj+clic) ; le projecteur cliqué en dernier reste la référence.
        const drawerPatched = [
          sel,
          ...selectedFixtureIds
            .filter((id) => id !== sel.nodeId)
            .map((id) => patchedFixtures.find((f) => f.nodeId === id))
            .filter((f): f is typeof sel => Boolean(f)),
        ];
        const drawerFixtures = drawerPatched.map(buildDrawerFixture);
        // Champs propres au Patch : ils vont dans le slot de la bande commune.
        const patchFields = (
          <div className="flex items-center gap-2 flex-wrap font-sans">
            <span className="text-white font-bold text-[13px] truncate max-w-[160px]" title={sel.name}>{sel.name}</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${status.cls}`}>{status.label}</span>
            {drawerPatched.length > 1 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300" title="Les réglages du tiroir s'appliquent à toute la sélection">
                {drawerPatched.length} projecteurs sélectionnés
              </span>
            )}
            <label className="flex items-center gap-1 text-[11px] text-slate-400">
              Univers
              <select
                value={sel.universe}
                onChange={(e) => updateNodeData(sel.nodeId, { universe: parseInt(e.target.value, 10) })}
                className="bg-black/60 border border-white/10 rounded px-1 py-0.5 text-white text-[11px] font-bold focus:outline-none focus:border-cyan-500/60"
              >
                {[1, 2, 3, 4].map((u) => (<option key={u} value={u}>{u}</option>))}
              </select>
            </label>
            <label className="flex items-center gap-1 text-[11px] text-slate-400">
              Numéro
              <input
                type="number"
                min={1}
                max={512 - sel.totalChannels + 1}
                value={sel.startAddress}
                onChange={(e) => {
                  const maxAddress = Math.max(1, 512 - sel.totalChannels + 1);
                  const newAddr = Math.max(1, Math.min(maxAddress, parseInt(e.target.value, 10) || 1));
                  updateNodeData(sel.nodeId, { startAddress: newAddr });
                }}
                className="w-10 bg-black/60 border border-white/10 rounded px-1 py-0.5 text-center text-white text-[11px] font-bold focus:outline-none focus:border-cyan-500/60"
              />
              <span className="text-slate-500 tabular-nums">à {sel.startAddress + sel.totalChannels - 1}</span>
            </label>
            <button type="button" onClick={() => moveToFreeAddress(sel, 'refaite')} className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/20" title="Trouver automatiquement un numéro libre" aria-label="Trouver un numéro libre">
              <Hash className="w-3.5 h-3.5" />
            </button>
            {groupNames.map((name) => (
              <span key={name} className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">{name}</span>
            ))}
            {groupNames.length === 0 && (
              <select
                value=""
                onChange={(e) => { if (e.target.value && sel.fixtureId !== undefined) setGroupMembership([sel.fixtureId], e.target.value); }}
                className="bg-black/60 border border-white/15 rounded px-1.5 py-1 text-[11px] text-slate-300"
                aria-label="Ajouter à un groupe"
              >
                <option value="">+ Groupe…</option>
                {dmxGroups.map((g) => (<option key={g.id} value={g.id}>{g.name}</option>))}
              </select>
            )}
            {/* Actions du projecteur rangées dans le menu ⋯ (wireframe v11) */}
            <div className="relative ml-auto">
              <button
                type="button"
                onClick={() => setPatchMenuOpen((open) => !open)}
                aria-expanded={patchMenuOpen}
                title="Actions du projecteur"
                className="px-2 py-0.5 rounded-lg border border-white/15 text-slate-200 text-[13px] font-bold hover:bg-white/5"
              >
                ⋯
              </button>
              {patchMenuOpen && (
                <div className="absolute right-0 top-full mt-1 z-50 w-40 rounded-lg border border-white/10 bg-[#12141A] p-1 shadow-2xl">
                  <button type="button" onClick={() => { setPatchMenuOpen(false); toggleLight(sel.nodeId); }} className="w-full text-left rounded-md px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/5">{isFixtureLit(sel.nodeId) ? 'Éteindre' : 'Allumer'}</button>
                  <button type="button" onClick={() => { setPatchMenuOpen(false); duplicateFixture(sel); }} className="w-full text-left rounded-md px-2 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/5">Dupliquer</button>
                  <button type="button" onClick={() => { setPatchMenuOpen(false); removeFromPatch(sel); }} className="w-full text-left rounded-md px-2 py-1.5 text-[11px] font-bold text-red-400 hover:bg-red-500/10">Retirer du patch</button>
                </div>
              )}
            </div>
          </div>
        );
        return (
          <DrawerBottom onHide={() => setIsBottomPanelVisible(false)}>
            <React.Suspense fallback={<div className="h-full flex items-center justify-center text-slate-500 text-xs">Chargement…</div>}>
              <ControlsDrawer fixtures={drawerFixtures} selectedIds={drawerPatched.map((p) => p.nodeId)} headerSlot={patchFields} />
            </React.Suspense>
          </DrawerBottom>
        );
      })()}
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
          {/* ── Modèles de projecteurs (repliés par défaut) ── */}
          <div className="shrink-0 mt-1">
            <button
              type="button"
              onClick={() => setModelsOpen((o) => !o)}
              aria-expanded={modelsOpen}
              className="w-full flex items-center justify-between px-1 py-1.5 text-[10px] font-black text-slate-400 uppercase tracking-widest hover:text-white"
            >
              <span>{modelsOpen ? '▼' : '▶'} Modèles de projecteurs <span className="font-bold normal-case tracking-normal text-slate-600">· {libraryFixtures.length}</span></span>
            </button>
            {modelsOpen && (
            <div className="shrink-0 rounded-xl border border-white/10 flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between shrink-0">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  Choisir un modèle
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setShowProfileBuilder(true)}
                    className="fixture-profile-import-entry flex items-center gap-1 text-[9px] text-cyan-400 hover:text-cyan-300 transition-colors font-bold"
                  >
                    <Plus className="w-3 h-3" />
                    Nouveau
                  </button>
                  <span className="text-slate-700">|</span>
                  <button
                    onClick={() => openAssistant('scan')}
                    className="fixture-profile-scan-entry flex items-center gap-1 text-[9px] text-purple-400 hover:text-purple-300 transition-colors font-bold"
                  >
                    <Plus className="w-3 h-3" />
                    Scanner
                  </button>
                </div>
              </div>
    
              <div className="px-3 py-2 border-b border-white/5 shrink-0">
                <input
                  type="text"
                  placeholder="Rechercher un modèle…"
                  value={librarySearch}
                  onChange={e => setLibrarySearch(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded px-2 py-1.5 text-[10px] text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-500/40 font-sans"
                />
              </div>
    
              <div className="flex-1 overflow-y-auto">
                {filteredLibrary.length === 0 ? (
                  <p className="text-slate-600 text-[10px] text-center py-4 font-sans px-3">
                    {libraryFixtures.length === 0
                      ? 'Aucun modèle. Cliquez sur Scanner →'
                      : 'Aucun résultat.'}
                  </p>
                ) : (
                  filteredLibrary.map(f => (
                    <div
                      key={f.id}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-white/5 transition-colors border-b border-white/[0.03] group"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-white text-[10px] font-semibold truncate font-sans leading-tight">
                          {f.name}
                        </p>
                        <p className="text-slate-600 text-[9px]">
                          {f.manufacturer ?? 'Generic'} · {f.total_channels} canaux
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setSheetModelId(f.id); setAddSheetOpen(true); }}
                        className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg border border-cyan-500/30 text-cyan-300 text-[10px] font-bold hover:bg-cyan-500/10"
                        title="Ajouter ce modèle au patch"
                      >
                        <Plus className="w-3 h-3" /> Ajouter
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            )}
          </div>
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
