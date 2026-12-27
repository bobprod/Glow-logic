// Onglet « Créer » de l'assistant du Patch : les réglages à gauche, la prévisualisation à droite.
import { AlertTriangle, CheckCircle2, Lightbulb, Plus, Trash2, Wand2 } from 'lucide-react';
import type { usePatchAssistant } from './usePatchAssistant';
import { ASSISTANT_CONTROL_SURFACES, ASSISTANT_SHOW_PROFILES, ASSISTANT_VENUE_PROFILES, BEGINNER_FIXTURE_TEMPLATES, BEGINNER_GOALS, DEFAULT_GROUPS, type AssistantControlSurfaceId, type AssistantShowProfileId, type AssistantVenueProfileId, type FixtureTemplateId } from './patchPanelData';

export default function PatchAssistant({ assistant }: { assistant: ReturnType<typeof usePatchAssistant> }) {
  const {
    assistantSaving,
    assistantVenueProfile,
    assistantGoalId,
    assistantTemplate,
    setAssistantTemplate,
    assistantCount,
    setAssistantCount,
    assistantUniverse,
    setAssistantUniverse,
    assistantGroupName,
    setAssistantGroupName,
    assistantNamePrefix,
    setAssistantNamePrefix,
    assistantCreateShow,
    setAssistantCreateShow,
    assistantShowProfile,
    setAssistantShowProfile,
    assistantControlSurface,
    setAssistantControlSurface,
    savedVenueProfiles,
    customVenueName,
    setCustomVenueName,
    venueSaving,
    applyVenueProfile,
    applySavedVenueProfile,
    saveCurrentVenueProfile,
    deleteSavedVenueProfile,
    applyBeginnerGoal,
    runBeginnerAssistant,
    readinessItems,
    findNextFreeAddress,
  } = assistant;
  return (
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
  );
}
