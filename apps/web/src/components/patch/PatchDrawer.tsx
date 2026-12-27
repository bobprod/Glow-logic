// Barre du bas du Patch : une seule bande de contrôles (même composant que Programmer) + les champs du Patch en slot.
import React, { useState } from 'react';
import { Hash } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import useStore from '../../store/useStore';
import { normalizeFixtureRecord } from '../../store/slices/smartModeSlice';
import { DrawerBottom, DrawerBottomHandle } from '../shell/DesignDrawers';
import type { FixtureCard } from './MyFixturesView';
import type { DmxChannelDefinition, FixtureGroup, LibraryFixture, PatchedFixture } from './patchPanelData';

const ControlsDrawer = React.lazy(() => import('../smart/ControlsDrawer'));

type Props = {
  patchedFixtures: PatchedFixture[];
  patchCards: FixtureCard[];
  libraryFixtures: LibraryFixture[];
  fixtureGroups: FixtureGroup[];
  channelDefsFor: (nodeId: string) => DmxChannelDefinition[];
  isFixtureLit: (nodeId: string) => boolean;
  toggleLight: (nodeId: string) => void;
  moveToFreeAddress: (fixture: PatchedFixture, label: string) => void;
  duplicateFixture: (fixture: PatchedFixture) => void;
  removeFromPatch: (fixture: PatchedFixture) => void;
};

export default function PatchDrawer({ patchedFixtures, patchCards, libraryFixtures, fixtureGroups, channelDefsFor, isFixtureLit, toggleLight, moveToFreeAddress, duplicateFixture, removeFromPatch }: Props) {
  const {
    selectedFixtureId, selectedFixtureIds, isBottomPanelVisible, setIsBottomPanelVisible, updateNodeData, dmxGroups, setGroupMembership,
  } = useStore(useShallow((s) => ({
    selectedFixtureId: s.selectedFixtureId, selectedFixtureIds: s.selectedFixtureIds, isBottomPanelVisible: s.isBottomPanelVisible,
    setIsBottomPanelVisible: s.setIsBottomPanelVisible, updateNodeData: s.updateNodeData, dmxGroups: s.dmxGroups, setGroupMembership: s.setGroupMembership,
  })));
  const [patchMenuOpen, setPatchMenuOpen] = useState(false);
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
}
