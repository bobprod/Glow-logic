'use client';

// Colonne « Mes projecteurs » (à droite de la fenêtre Patch) : une carte par projecteur, en liste verticale,
// un état en mots simples, les gestes Allumer / Éteindre / C'est le bon / Corriger.
// Les étapes (Ajouter, Vérifier, Placer) sont en haut, les deux boutons d'étape en bas de colonne.
import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Pencil, Plus, Power, PowerOff, Target, Trash2, Wand2 } from 'lucide-react';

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
  /** Un seul bouton Allumer / Éteindre par projecteur : bascule (tactile ou souris). */
  onToggleLight: (nodeId: string) => void;
  /** Renommer un projecteur (ex. « Phase 2 » → « COB 2 »). */
  onRename?: (nodeId: string, name: string) => void;
  /** Projecteurs actuellement allumés (le bouton affiche alors Éteindre). */
  litIds?: Set<string>;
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

// Nom du projecteur : texte + petite icône crayon. Clic sur le crayon → champ d'édition.
// Entrée ou perte de focus enregistre, Échap annule. Le clic ne sélectionne pas la carte.
function NameField({ name, onRename }: { name: string; onRename: (next: string) => void }) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(name);
  const start = (e: React.MouseEvent | React.KeyboardEvent) => { e.stopPropagation(); setDraft(name); setEditing(true); };
  const commit = () => {
    setEditing(false);
    const clean = draft.trim();
    if (clean && clean !== name) onRename(clean);
  };
  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        maxLength={40}
        onChange={(e) => setDraft(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setEditing(false);
        }}
        onBlur={commit}
        aria-label="Nom du projecteur"
        className="min-w-0 flex-1 rounded-md border border-cyan-400/50 bg-black/40 px-1.5 py-0.5 text-[13px] font-bold text-white focus:outline-none"
      />
    );
  }
  return (
    <>
      <span className="text-white font-bold text-[13px] leading-tight truncate min-w-0 flex-1" title={name}>{name}</span>
      <button
        type="button"
        onClick={start}
        aria-label={`Renommer ${name}`}
        title="Renommer"
        className="shrink-0 -my-2.5 -mx-1 p-2.5 text-slate-500 hover:text-cyan-300 touch-manipulation"
      >
        <Pencil className="w-3 h-3" />
      </button>
    </>
  );
}

function Card({ card, selected, lit, onSelect, onToggleLight, onRename, onVerify, onFix, onRemove }: {
  card: FixtureCard;
  selected: boolean;
  lit: boolean;
  onSelect?: (nodeId: string) => void;
  onRename?: (nodeId: string, name: string) => void;
} & Pick<Props, 'onToggleLight' | 'onVerify' | 'onFix' | 'onRemove'>) {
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
      {/* Ligne 1 : nom (avec crayon) et état */}
      <div className="flex items-center gap-2">
        <NameField name={card.name} onRename={(next) => onRename?.(card.nodeId, next)} />
        <span title={status.tip} className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-bold ${status.cls}`}>{status.label}</span>
      </div>
      {/* Ligne 2 : univers et adresses, corbeille discrète à droite */}
      <div className="flex items-center gap-2 text-[11px]">
        <span className="flex-1 text-slate-500 tabular-nums">Univers {card.universe} · {card.startAddress}–{end}</span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onRemove(card.nodeId); }}
          aria-label={`Retirer ${card.name} du patch`}
          title="Retirer du patch (Ctrl+Z pour annuler)"
          className="shrink-0 -my-2 -mr-2 p-2 rounded text-slate-600 hover:text-red-400 transition-colors touch-manipulation"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {/* Action principale : pleine largeur, 56 px. Allumer / Éteindre bascule ; Corriger en conflit. */}
      {card.conflict ? (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onFix(card.nodeId); }}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-white text-base font-extrabold text-black hover:bg-slate-200 transition-colors touch-manipulation"
        >
          <Wand2 className="w-4 h-4" /> Corriger
        </button>
      ) : (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onToggleLight(card.nodeId); }}
          aria-pressed={lit}
          title={lit ? 'Éteindre ce projecteur' : 'Allumer ce projecteur (il reste allumé jusqu\'à Éteindre)'}
          className={`flex h-14 w-full select-none touch-manipulation items-center justify-center gap-2 rounded-xl border text-base font-extrabold transition-colors ${
            lit
              ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
              : 'border-white/15 bg-white/[0.03] text-slate-200 hover:bg-white/10'
          }`}
        >
          <span key={lit ? 'on' : 'off'} className="flex items-center gap-2">
            {lit ? <PowerOff className="h-5 w-5" /> : <Power className="h-5 w-5" />}
            {lit ? 'Éteindre' : 'Allumer'}
          </span>
        </button>
      )}
      {/* Validation : sous l'action principale, seulement avant « Prêt » et hors conflit */}
      {!card.verified && !card.conflict && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onVerify(card.nodeId); }}
          title="Valider : c'est bien ce projecteur qui s'est allumé"
          className="flex h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-500/50 text-sm font-bold text-emerald-300 hover:bg-emerald-500/10 transition-colors"
        >
          <CheckCircle2 className="h-4 w-4" /> C'est le bon
        </button>
      )}
    </div>
  );
}

export default function MyFixturesView({
  cards, onToggleLight, onRename, litIds, onVerify, onFix, onRemove, onAdd, onStartCheck, onNext, selectedId, onSelect, children,
}: Props) {
  const conflicts = cards.filter((c) => c.conflict).length;
  const toCheck = cards.some((c) => !c.verified && !c.conflict);
  return (
    <div className="h-full min-h-0 flex flex-col font-sans">
      <div className="px-4 py-3 border-b border-white/5 shrink-0 flex flex-col gap-1.5">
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
          <Card key={card.nodeId} card={card} selected={selectedId === card.nodeId} lit={litIds?.has(card.nodeId) ?? false} onSelect={onSelect} onToggleLight={onToggleLight} onRename={onRename} onVerify={onVerify} onFix={onFix} onRemove={onRemove} />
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
