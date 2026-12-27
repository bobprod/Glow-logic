// Assistant débutant du Patch : ses réglages, la vérification avant création, et la création elle-même.
import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import useStore from '../../store/useStore';
import { API_BASE } from '../../lib/config';
import { createFixtures } from '../../lib/patchFixtures';
import { starterPads } from '../../lib/starterPads';
import { ASSISTANT_CONTROL_SURFACES, ASSISTANT_SHOW_PROFILES, ASSISTANT_VENUE_PROFILES, BEGINNER_FIXTURE_TEMPLATES, BEGINNER_GOALS, type AssistantControlSurfaceId, type AssistantShowProfileId, type AssistantVenueProfileId, type FixtureGroup, type FixtureTemplateId, type LicenseSnapshot, type SavedVenueProfile } from './patchPanelData';

type Options = {
  findNextFreeAddress: (totalChannels: number, universe: number) => number;
  fixtureGroups: FixtureGroup[];
  socketReady: boolean;
  onCreated: (nodeIds: string[], universe: number) => void;
};

export function usePatchAssistant({ findNextFreeAddress, fixtureGroups, socketReady, onCreated }: Options) {
  const { smartPads, addSmartPad, currentProjectName, showLock, addToast } = useStore(useShallow((s) => ({
    smartPads: s.smartPads, addSmartPad: s.addSmartPad, currentProjectName: s.currentProjectName, showLock: s.showLock, addToast: s.addToast,
  })));
  const [savedVenueProfiles, setSavedVenueProfiles] = useState<SavedVenueProfile[]>([]);
  const [customVenueName, setCustomVenueName] = useState('');
  const [venueSaving, setVenueSaving] = useState(false);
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
  const [licenseSnapshot, setLicenseSnapshot] = useState<LicenseSnapshot | null>(null);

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

  useEffect(() => {
    loadLicenseSnapshot();
    loadSavedVenueProfiles();
  }, []);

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
      const starts = Array.from({ length: assistantCount }, (_, index) => firstAddress + index * totalChannels);
      const nodeIds = await createFixtures({
        model: {
          manufacturer: template.manufacturer,
          channels: template.channels,
          notes: `Assistant débutant · ${template.label} · ${template.modeName}`,
          modes: [{ name: template.modeName, channels: template.channels.map(channel => channel.type) }],
        },
        names: starts.map((_, index) => `${assistantNamePrefix || template.label} ${index + 1}`),
        starts,
        universe: assistantUniverse,
        firstIndex: 0,
        groupName: assistantGroupName,
        groups: fixtureGroups,
      });

      if (assistantCreateShow) {
        starterPads({
          fixtures: starts.map((startAddress) => ({ universe: assistantUniverse, startAddress, channels: template.channels })),
          groupName: assistantGroupName,
          showProfile: assistantShowProfile,
          controlSurface: assistantControlSurface,
          existing: smartPads,
        }).forEach(addSmartPad);
      }
      onCreated(nodeIds, assistantUniverse);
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

  return {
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
  };
}
