'use client';

// Colonne « Mes projecteurs » (à droite de la fenêtre Patch) : une carte par projecteur, en liste verticale,
// un état en mots simples, les gestes Allumer / Éteindre / C'est le bon / Corriger.
// Les étapes (Ajouter, Vérifier, Placer) sont en haut, les deux boutons d'étape en bas de colonne.
import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Plus, Power, Target, Trash2, Wand2 } from 'lucide-react';

export type FixtureCard = {
  nodeId: string;
  name: string;
  universe: number;
  startAddress: number;
  totalChannels: number;
  conflict: boolean;
  verified: boolean;
};

type Props = {
  cards: FixtureCard[];
  onLocate: (nodeId: string) => void;
  onUnlight: (nodeId: string) => void;
  onVerify: (nodeId: string) => void;
  onFix: (nodeId: string) => void;
  onRemove: (nodeId: string) => void;
  onAdd: () => void;
  onStartCheck: () => void;
  onNext: () => void;
  selectedId?: string | null;
  onSelect?: (nodeId: string) => void;
  /** Contenu sous la liste (ex. les modèles enregistrés). */
  children?: React.ReactNode;
};

function Steps({ cards }: { cards: FixtureCard[] }) {
  const hasFixtures = cards.length > 0;
  const allChecked = hasFixtures && cards.every((c) => c.verified && !c.conflict);
  const item = (done: boolean, label: string) => (
    <span className={done ? 'text-emerald-400 font-bold' : 'text-slate-400 font-bold'}>
      {done ? '✓ ' : ''}{label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
      {item(hasFixtures, '1 Ajouter')}
      <span className="text-slate-700">›</span>
      {item(allChecked, '2 Vérifier')}
      <span className="text-slate-700">›</span>
      <span className="text-slate-500">3 Placer</span>
    </div>
  );
}

function Card({ card, selected, onSelect, onLocate, onUnlight, onVerify, onFix, onRemove }: {
  card: FixtureCard;
  selected: boolean;
  onSelect?: (nodeId: string) => void;
} & Pick<Props, 'onLocate' | 'onUnlight' | 'onVerify' | 'onFix' | 'onRemove'>) {
  const status = card.conflict
    ? { label: 'Conflit', cls: 'bg-red-500/15 text-red-300', border: 'border-red-500/40', tip: "Même numéro qu'un autre projecteur" }
    : card.verified
      ? { label: 'Prêt', cls: 'bg-emerald-500/15 text-emerald-300', border: 'border-white/10', tip: 'Vérifié' }
      : { label: 'À vérifier', cls: 'bg-amber-500/15 text-amber-300', border: 'border-amber-500/30', tip: 'Pas encore vérifié' };
  const end = card.startAddress + card.totalChannels - 1;

  return (
    <div
      onClick={() => onSelect?.(card.nodeId)}
      className={`relative group shrink-0 rounded-xl border ${status.border} ${selected ? 'ring-1 ring-cyan-400/70 bg-white/[0.05]' : 'bg-white/[0.02]'} p-2.5 flex flex-col gap-2 cursor-pointer`}
    >
      <div className="flex items-center gap-1.5">
        <span className="text-white font-bold text-[13px] leading-tight truncate min-w-0 flex-1" title={card.name}>{card.name}</span>
        {!card.verified && !card.conflict && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onVerify(card.nodeId); }}
            className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/10 transition-colors"
            title="Valider : c'est bien ce projecteur qui s'est allumé"
          >
            <CheckCircle2 className="w-3 h-3" /> C'est le bon
          </button>
        )}
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onRemove(card.nodeId); }}
          aria-label={`Retirer ${card.name} du patch`}
          title="Retirer du patch (Ctrl+Z pour annuler)"
          className="shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded text-slate-500 hover:text-red-400 transition-opacity"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex items-center gap-2 text-[11px]">
        <span title={status.tip} className={`px-2 py-0.5 rounded-full font-bold ${status.cls}`}>{status.label}</span>
        <span className="text-slate-500 tabular-nums">Univers {card.universe} · {card.startAddress}–{end}</span>
      </div>
      <div className="flex gap-1.5">
        {card.conflict ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onFix(card.nodeId); }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-black text-xs font-bold hover:bg-slate-200 transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" /> Corriger
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onLocate(card.nodeId); }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/15 text-slate-200 text-xs font-bold hover:bg-white/5 transition-colors"
              title="Allumer ce projecteur (il reste allumé jusqu'à Éteindre)"
            >
              <Target className="w-3.5 h-3.5" /> Allumer
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onUnlight(card.nodeId); }}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/15 text-slate-300 text-xs font-bold hover:bg-white/5 transition-colors"
              title="Éteindre ce projecteur"
            >
              <Power className="w-3.5 h-3.5" /> Éteindre
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function MyFixturesView({
  cards, onLocate, onUnlight, onVerify, onFix, onRemove, onAdd, onStartCheck, onNext, selectedId, onSelect, children,
}: Props) {
  const conflicts = cards.filter((c) => c.conflict).length;
  const toCheck = cards.some((c) => !c.verified && !c.conflict);
  return (
    <div className="h-full min-h-0 flex flex-col font-sans">
      <div className="px-4 py-3 border-b border-white/5 shrink-0 flex flex-col gap-1.5">
        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          Mes projecteurs <span className="font-bold normal-case tracking-normal text-slate-600">· {cards.length}</span>
        </span>
        <Steps cards={cards} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 flex flex-col gap-2.5">
        {conflicts > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {conflicts === 1
                ? "Un projecteur a le même numéro qu'un autre : ils s'allumeraient ensemble. Cliquez sur Corriger."
                : `${conflicts} projecteurs ont le même numéro qu'un autre. Cliquez sur Corriger.`}
            </span>
          </div>
        )}
        {cards.map((card) => (
          <Card key={card.nodeId} card={card} selected={selectedId === card.nodeId} onSelect={onSelect} onLocate={onLocate} onUnlight={onUnlight} onVerify={onVerify} onFix={onFix} onRemove={onRemove} />
        ))}
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 min-h-[56px] rounded-xl border-2 border-dashed border-white/15 text-slate-300 text-sm font-bold flex items-center justify-center gap-2 hover:border-white/30 hover:bg-white/[0.02] transition-colors"
        >
          <Plus className="w-4 h-4" /> Ajouter des projecteurs
        </button>
        {children}
      </div>

      <div className="px-3 py-3 border-t border-white/5 shrink-0 flex flex-col gap-2">
        {toCheck && (
          <button
            type="button"
            onClick={onStartCheck}
            className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border border-emerald-500/40 text-emerald-300 text-xs font-bold hover:bg-emerald-500/10 transition-colors"
          >
            <Target className="w-3.5 h-3.5" /> Vérifier un par un
          </button>
        )}
        <button
          type="button"
          onClick={onNext}
          className="flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-slate-200 transition-colors"
        >
          Passer au placement <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
