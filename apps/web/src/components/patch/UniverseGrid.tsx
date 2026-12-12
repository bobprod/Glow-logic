// Grille des 512 canaux d'un univers (sortie de PatchPanel.tsx).
import React, { useState } from 'react';
import { PatchedFixture } from './patchPanelData';

// ─── Universe grid (512 channels, 32 columns) ─────────────────────
// Glisser-déposer : on attrape un projecteur sur n'importe lequel de ses canaux,
// et il se pose avec ce même canal sous le curseur (le décalage est conservé).
export function UniverseGrid({
  universeNum,
  fixtures,
  selectedId,
  onSelect,
  onMoveFixture,
}: {
  universeNum: number;
  fixtures: PatchedFixture[];
  selectedId: string | null;
  onSelect: (id: string, event: React.MouseEvent) => void;
  onMoveFixture?: (nodeId: string, startAddress: number) => void;
}) {
  const COLS = 32;
  const TOTAL = 512;
  const [drag, setDrag] = useState<{ nodeId: string; offset: number } | null>(null);
  const [dropCh, setDropCh] = useState<number | null>(null);

  // Aperçu du glissement : bloc complet où le projecteur va se poser, et conflit éventuel.
  const dragFx = drag ? fixtures.find(f => f.nodeId === drag.nodeId) : undefined;
  const dragTotal = dragFx?.totalChannels ?? 0;
  const previewStart = drag && dropCh !== null && dragFx
    ? Math.max(1, Math.min(TOTAL - dragTotal + 1, dropCh - (drag.offset ?? 0)))
    : null;
  const previewEnd = previewStart !== null ? previewStart + dragTotal - 1 : null;
  const previewConflict = previewStart !== null && previewEnd !== null && dragFx
    ? fixtures.find(o =>
        o.nodeId !== dragFx.nodeId && o.universe === universeNum &&
        previewStart <= o.startAddress + o.totalChannels - 1 && o.startAddress <= previewEnd
      )
    : undefined;
  const previewValid = previewStart !== null && !previewConflict;
  const inPreview = (ch: number) =>
    previewStart !== null && previewEnd !== null && ch >= previewStart && ch <= previewEnd;

  // Build channel → fixture map
  const channelMap = new Map<number, PatchedFixture>();
  fixtures
    .filter(f => f.universe === universeNum)
    .forEach(f => {
      for (let i = 0; i < f.totalChannels; i++) {
        channelMap.set(f.startAddress + i, f);
      }
    });

  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-3 mb-2 px-1">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          Univers {universeNum}
        </span>
        <div className="flex-1 h-px bg-white/5" />
      </div>

      {/* Retour pendant le glissement : où le projecteur va se poser, libre ou en conflit */}
      {drag && previewStart !== null && previewEnd !== null && (
        <div className={`mb-2 px-2 py-1 rounded text-[10px] font-bold ${previewValid ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'}`}>
          {previewValid
            ? `Déposer ici : CH ${previewStart}–${previewEnd} (libre)`
            : `Zone occupée : CH ${previewStart}–${previewEnd} chevauche ${previewConflict?.name} (CH ${previewConflict?.startAddress}–${(previewConflict?.startAddress ?? 0) + (previewConflict?.totalChannels ?? 0) - 1})`}
        </div>
      )}

      <div
        className="grid gap-px"
        style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: TOTAL }, (_, i) => {
          const ch = i + 1;
          const fixture = channelMap.get(ch);
          const isFirst = fixture && fixture.startAddress === ch;
          const isSelected = fixture?.nodeId === selectedId;

          return (
            <div
              key={ch}
              onClick={(e) => fixture && onSelect(fixture.nodeId, e)}
              draggable={!!fixture}
              onDragStart={(e) => {
                if (!fixture) return;
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', fixture.nodeId);
                setDrag({ nodeId: fixture.nodeId, offset: ch - fixture.startAddress });
                // Image de glissement : le nom et la taille du projecteur, au lieu d'une petite case.
                const ghost = document.createElement('div');
                ghost.textContent = `${fixture.name} · ${fixture.totalChannels} canaux`;
                ghost.style.cssText = 'position:fixed;top:-1000px;left:-1000px;padding:4px 8px;background:#0d0f14;color:#22d3ee;border:1px solid #22d3ee;border-radius:6px;font:700 11px sans-serif;';
                document.body.appendChild(ghost);
                e.dataTransfer.setDragImage(ghost, 8, 8);
                setTimeout(() => ghost.remove(), 0);
              }}
              onDragEnd={() => { setDrag(null); setDropCh(null); }}
              onDragOver={(e) => {
                if (!drag) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dropCh !== ch) setDropCh(ch);
              }}
              onDrop={(e) => {
                if (!drag) return;
                e.preventDefault();
                onMoveFixture?.(drag.nodeId, ch - drag.offset);
                setDrag(null);
                setDropCh(null);
              }}
              title={fixture ? `${fixture.name} · CH ${ch} (glisser pour déplacer)` : `CH ${ch}`}
              className={`
                relative h-7 flex items-center justify-center text-[9px] font-mono
                transition-all duration-100 select-none
                ${fixture
                  ? `cursor-grab active:cursor-grabbing ${isSelected ? 'ring-1 ring-white/80 z-10' : ''}`
                  : 'bg-[#0d0f14] text-slate-700 hover:bg-white/5 hover:text-slate-500'
                }
                ${drag && drag.nodeId === fixture?.nodeId ? 'opacity-50' : ''}
              `}
              style={inPreview(ch) ? {
                backgroundColor: previewValid ? 'rgba(16,185,129,0.55)' : 'rgba(239,68,68,0.55)',
                color: '#fff',
              } : fixture ? {
                backgroundColor: isSelected
                  ? fixture.color
                  : fixture.color + '55',
                color: isSelected ? '#000' : fixture.color,
                fontWeight: isFirst ? 900 : 400,
              } : undefined}
            >
              {isFirst ? (
                <span className="truncate px-0.5 text-[8px] font-black leading-none">
                  {ch}
                </span>
              ) : (
                <span className="text-current opacity-60">{ch}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
