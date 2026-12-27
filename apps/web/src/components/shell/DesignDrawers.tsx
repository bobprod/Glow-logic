'use client';

// ─────────────────────────────────────────────────────────────────────────
// DesignDrawers.tsx — tiroirs repliables partagés par les fenêtres DESIGN.
// Tailles et repli repris de la fenêtre Programmer (témoin) :
//   • droite : 272 px (min 220, max 32 vw), ▶ pour replier, ◀ flottant quand fermé
//   • bas    : clamp(168px, 27vh, 240px), ▼ pour replier, ▲ flottant quand fermé
// Chaque fenêtre fournit seulement son contenu (children) et son titre.
// ─────────────────────────────────────────────────────────────────────────

import React from 'react';
import useStore from '../../store/useStore';

type RightProps = {
  title: React.ReactNode;
  onHide: () => void;
  children: React.ReactNode;
};

/** Tiroir droit ouvert : en-tête avec titre et bouton ▶, contenu scrollable. */
export const DrawerRight = ({ title, onHide, children }: RightProps) => (
  <div className="w-full md:w-[212px] md:min-w-[200px] md:max-w-[27vw] border-t md:border-t-0 md:border-l border-white/5 bg-[#0c0e12] flex flex-col z-40 relative h-[40dvh] md:h-full min-h-0 overflow-hidden shadow-2xl">
    <div className="flex items-center justify-between bg-[#07090e] border-b border-white/5 px-3 py-1 shrink-0">
      <h2 className="text-[10px] font-black uppercase tracking-widest text-slate-300">{title}</h2>
      <button
        onClick={onHide}
        className="flex h-9 w-9 items-center justify-center text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
        title="Masquer le panneau"
        type="button"
      >
        <span>▶</span>
      </button>
    </div>
    <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
  </div>
);

/** Poignée flottante qui rouvre le tiroir droit. Le parent doit être en `relative`. */
export const DrawerRightHandle = ({ onShow }: { onShow: () => void }) => (
  <button
    onClick={onShow}
    type="button"
    className="absolute top-20 right-4 p-2 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 rounded-xl text-xs font-bold text-cyan-400 hover:text-cyan-300 transition-all shadow-[0_0_15px_rgba(6,182,212,0.15)] cursor-pointer z-50"
    title="Afficher le panneau"
  >
    ◀
  </button>
);

type BottomProps = {
  onHide: () => void;
  children: React.ReactNode;
};

/** Tiroir bas ouvert : hauteur identique à Programmer, onglet ▼ CONTROLES. */
export const DrawerBottom = ({ onHide, children }: BottomProps) => {
  // Agrandi quand le contenu l'exige (onglet Direct d'une lyre : le pad Pan/Tilt doit tenir en entier).
  const tall = useStore((s) => s.controlsDrawerTall);
  const height = tall
    ? 'h-[clamp(240px,38dvh,290px)] md:h-[clamp(240px,38vh,290px)]'
    : 'h-[clamp(150px,28dvh,240px)] md:h-[clamp(168px,27vh,240px)]';
  return (
    <div className={`${height} border-t border-white/5 bg-[#0a0c10] flex flex-col relative shrink-0 z-30 shadow-[0_-5px_25px_rgba(0,0,0,0.5)]`}>
      <button
        onClick={onHide}
        type="button"
        className="absolute -top-6 left-6 px-3 py-1.5 rounded-t-xl bg-[#0a0c10] border-t border-x border-white/5 text-[9px] font-black tracking-widest text-slate-500 hover:text-white transition-colors flex items-center gap-1.5 cursor-pointer z-50 shadow-[0_-3px_10px_rgba(0,0,0,0.3)] font-mono"
        title="Masquer (Shift+Tab)"
      >
        <span>▼</span> CONTROLES
      </button>
      <div className="flex-1 overflow-hidden min-h-0">{children}</div>
    </div>
  );
};

/** Poignée flottante qui rouvre le tiroir bas. Le parent doit être en `relative`. */
export const DrawerBottomHandle = ({ onShow }: { onShow: () => void }) => (
  <button
    onClick={onShow}
    type="button"
    className="absolute bottom-4 left-6 px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/20 text-[10px] font-black tracking-wider text-cyan-400 hover:text-cyan-300 transition-all shadow-[0_0_15px_rgba(6,182,212,0.2)] cursor-pointer z-50 font-mono"
    title="Afficher (Shift+Tab)"
  >
    ▲ CONTROLES
  </button>
);
