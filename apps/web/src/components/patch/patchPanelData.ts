// Données et helpers du panneau Patch (sortis de PatchPanel.tsx).
// Aucun JSX ici : constantes, types, modèles d'assistant, helpers purs.

// ─── Palette of distinct fixture colors ───────────────────────────
export const COLORS = [
  '#06b6d4', '#a855f7', '#ec4899', '#22c55e',
  '#f97316', '#eab308', '#3b82f6', '#ef4444',
  '#14b8a6', '#8b5cf6', '#f43f5e', '#84cc16',
  '#0ea5e9', '#d946ef', '#fb923c', '#4ade80',
];

// ─── Types ────────────────────────────────────────────────────────
export interface PatchedFixture {
  nodeId: string;
  fixtureId?: number;
  name: string;
  universe: number;
  startAddress: number;
  totalChannels: number;
  color: string;
  nodeType: string;
}

export interface LibraryFixture {
  id: number;
  name: string;
  manufacturer: string | null;
  total_channels: number;
  start_address: number;
  channels?: Array<{ channel: number; name: string; type: string; min: number; max: number }>;
}

export interface FixtureGroup {
  id: number;
  name: string;
  role: string | null;
  color: string;
  fixtureIds: number[];
}

export interface LicenseSnapshot {
  mode: 'trial' | 'activated' | 'expired' | 'invalid';
  offlineReady: boolean;
  trialDaysRemaining?: number;
}

export interface SavedVenueProfile {
  id: number;
  name: string;
  data: {
    template?: FixtureTemplateId;
    count?: number;
    universe?: number;
    groupName?: string;
    namePrefix?: string;
    showProfile?: AssistantShowProfileId;
    controlSurface?: AssistantControlSurfaceId;
    createShow?: boolean;
  };
  updated_at: string;
}

export type FixtureTemplateId = 'par_rgbw' | 'moving_head_spot' | 'bar_rgb' | 'strobe' | 'cob_13ch';
export type AssistantDmxCommand = { universe: number; channel: number; value: number };
export type AssistantShowProfileId = 'dj' | 'wedding' | 'conference' | 'theatre' | 'live_band' | 'vj';
export type AssistantControlSurfaceId = 'touch' | 'apc_mini' | 'launchpad' | 'keyboard';
export type AssistantVenueProfileId = 'small_bar' | 'wedding_hall' | 'club' | 'conference_room' | 'live_stage' | 'mapping_room';
export type AssistantPadPreset = {
  name: string;
  color: string;
  textColor: string;
  iconName: string;
  rgb: { r: number; g: number; b: number; w?: number };
  options: { intensity?: number; strobe?: number; gobo?: number; prism?: number; center?: boolean };
};

export const ASSISTANT_VENUE_PROFILES: Record<AssistantVenueProfileId, {
  label: string;
  description: string;
  template: FixtureTemplateId;
  count: number;
  groupName: string;
  namePrefix: string;
  showProfile: AssistantShowProfileId;
  controlSurface: AssistantControlSurfaceId;
}> = {
  small_bar: {
    label: 'Petit bar',
    description: 'Peu de place, contrôle tactile simple, couleurs utiles.',
    template: 'bar_rgb',
    count: 2,
    groupName: 'Piste',
    namePrefix: 'Bar',
    showProfile: 'dj',
    controlSurface: 'touch',
  },
  wedding_hall: {
    label: 'Salle mariage',
    description: 'Face propre, moments doux et piste de danse.',
    template: 'par_rgbw',
    count: 4,
    groupName: 'Face',
    namePrefix: 'Face',
    showProfile: 'wedding',
    controlSurface: 'touch',
  },
  club: {
    label: 'Club / DJ booth',
    description: 'Beams, impacts et contrôle type APC mini.',
    template: 'moving_head_spot',
    count: 4,
    groupName: 'Fond',
    namePrefix: 'Beam',
    showProfile: 'dj',
    controlSurface: 'apc_mini',
  },
  conference_room: {
    label: 'Conférence',
    description: 'Lisibilité, photo, pas de strobe agressif.',
    template: 'par_rgbw',
    count: 4,
    groupName: 'Face',
    namePrefix: 'Orateur',
    showProfile: 'conference',
    controlSurface: 'touch',
  },
  live_stage: {
    label: 'Live band',
    description: 'Face + énergie rock, pads prêts pour solos/final.',
    template: 'par_rgbw',
    count: 6,
    groupName: 'Face',
    namePrefix: 'Scene',
    showProfile: 'live_band',
    controlSurface: 'apc_mini',
  },
  mapping_room: {
    label: 'VJ / mapping',
    description: 'Lumière basse pour garder la projection lisible.',
    template: 'bar_rgb',
    count: 2,
    groupName: 'Fond',
    namePrefix: 'Mapping',
    showProfile: 'vj',
    controlSurface: 'launchpad',
  },
};

export const ASSISTANT_CONTROL_SURFACES: Record<AssistantControlSurfaceId, {
  label: string;
  description: string;
  midiChannel: number;
  notes: number[];
}> = {
  touch: {
    label: 'Tablette / tactile',
    description: 'Pads à l’écran, sans note MIDI imposée.',
    midiChannel: 1,
    notes: [-1, -1, -1, -1],
  },
  apc_mini: {
    label: 'Akai APC mini',
    description: 'Première rangée de pads, canal MIDI 1.',
    midiChannel: 1,
    notes: [56, 57, 58, 59],
  },
  launchpad: {
    label: 'Launchpad',
    description: 'Rangée basse standard pour scènes rapides.',
    midiChannel: 1,
    notes: [11, 12, 13, 14],
  },
  keyboard: {
    label: 'Clavier MIDI',
    description: 'Touches C3 à D#3 pour déclenchement simple.',
    midiChannel: 1,
    notes: [60, 61, 62, 63],
  },
};

export const ASSISTANT_SHOW_PROFILES: Record<AssistantShowProfileId, {
  label: string;
  description: string;
  pads: AssistantPadPreset[];
}> = {
  dj: {
    label: 'DJ / Club',
    description: 'Couleurs fortes, drop, impact et mouvement rapide.',
    pads: [
      { name: 'Warm Up', color: 'bg-cyan-500', textColor: 'text-cyan-300', iconName: 'Droplets', rgb: { r: 0, g: 90, b: 255, w: 0 }, options: { intensity: 190, strobe: 0, gobo: 1 } },
      { name: 'Build', color: 'bg-fuchsia-500', textColor: 'text-fuchsia-300', iconName: 'Sparkles', rgb: { r: 255, g: 0, b: 190, w: 0 }, options: { intensity: 235, strobe: 40, gobo: 2, prism: 100 } },
      { name: 'Drop', color: 'bg-amber-500', textColor: 'text-amber-300', iconName: 'Zap', rgb: { r: 255, g: 255, b: 255, w: 255 }, options: { intensity: 255, strobe: 220, gobo: 3, prism: 180 } },
      { name: 'Break', color: 'bg-blue-500', textColor: 'text-blue-300', iconName: 'AudioLines', rgb: { r: 0, g: 25, b: 180, w: 0 }, options: { intensity: 120, strobe: 0, gobo: 0 } },
    ],
  },
  wedding: {
    label: 'Mariage',
    description: 'Ambiances propres, chaudes, photos et moment danse.',
    pads: [
      { name: 'Accueil', color: 'bg-white', textColor: 'text-slate-900', iconName: 'Droplets', rgb: { r: 255, g: 210, b: 150, w: 220 }, options: { intensity: 155, strobe: 0 } },
      { name: 'Discours', color: 'bg-amber-500', textColor: 'text-amber-300', iconName: 'Activity', rgb: { r: 255, g: 190, b: 90, w: 255 }, options: { intensity: 205, strobe: 0, center: true } },
      { name: 'Ouverture', color: 'bg-pink-500', textColor: 'text-pink-300', iconName: 'Sparkles', rgb: { r: 255, g: 90, b: 180, w: 80 }, options: { intensity: 185, strobe: 0, gobo: 1 } },
      { name: 'Dance', color: 'bg-purple-500', textColor: 'text-purple-300', iconName: 'Zap', rgb: { r: 180, g: 0, b: 255, w: 0 }, options: { intensity: 245, strobe: 80, gobo: 2, prism: 140 } },
    ],
  },
  conference: {
    label: 'Conférence',
    description: 'Face lisible, scène calme, accents sans strobe agressif.',
    pads: [
      { name: 'Orateur', color: 'bg-white', textColor: 'text-slate-900', iconName: 'Activity', rgb: { r: 255, g: 220, b: 170, w: 255 }, options: { intensity: 225, strobe: 0 } },
      { name: 'Panel', color: 'bg-cyan-500', textColor: 'text-cyan-300', iconName: 'Droplets', rgb: { r: 80, g: 180, b: 255, w: 130 }, options: { intensity: 165, strobe: 0 } },
      { name: 'Pause', color: 'bg-blue-500', textColor: 'text-blue-300', iconName: 'AudioLines', rgb: { r: 20, g: 70, b: 190, w: 40 }, options: { intensity: 95, strobe: 0 } },
      { name: 'Photo', color: 'bg-amber-500', textColor: 'text-amber-300', iconName: 'Zap', rgb: { r: 255, g: 255, b: 255, w: 255 }, options: { intensity: 255, strobe: 0 } },
    ],
  },
  theatre: {
    label: 'Théâtre',
    description: 'Chaud, froid, contre-jour et noir doux.',
    pads: [
      { name: 'Chaud', color: 'bg-amber-500', textColor: 'text-amber-300', iconName: 'Flame', rgb: { r: 255, g: 150, b: 70, w: 180 }, options: { intensity: 175, strobe: 0 } },
      { name: 'Froid', color: 'bg-blue-500', textColor: 'text-blue-300', iconName: 'Droplets', rgb: { r: 30, g: 90, b: 255, w: 80 }, options: { intensity: 145, strobe: 0 } },
      { name: 'Dramatique', color: 'bg-red-500', textColor: 'text-red-300', iconName: 'Activity', rgb: { r: 255, g: 25, b: 10, w: 0 }, options: { intensity: 160, strobe: 0, gobo: 2 } },
      { name: 'Noir doux', color: 'bg-slate-700', textColor: 'text-slate-300', iconName: 'Zap', rgb: { r: 0, g: 0, b: 30, w: 0 }, options: { intensity: 35, strobe: 0 } },
    ],
  },
  live_band: {
    label: 'Live Band',
    description: 'Face propre, énergie rock, solo et final.',
    pads: [
      { name: 'Face', color: 'bg-white', textColor: 'text-slate-900', iconName: 'Activity', rgb: { r: 255, g: 210, b: 160, w: 240 }, options: { intensity: 220, strobe: 0 } },
      { name: 'Rock', color: 'bg-red-500', textColor: 'text-red-300', iconName: 'Flame', rgb: { r: 255, g: 20, b: 10, w: 0 }, options: { intensity: 235, strobe: 35, gobo: 1 } },
      { name: 'Solo', color: 'bg-blue-500', textColor: 'text-blue-300', iconName: 'Droplets', rgb: { r: 20, g: 90, b: 255, w: 120 }, options: { intensity: 210, strobe: 0, gobo: 3 } },
      { name: 'Final', color: 'bg-amber-500', textColor: 'text-amber-300', iconName: 'Zap', rgb: { r: 255, g: 255, b: 255, w: 255 }, options: { intensity: 255, strobe: 150, prism: 160 } },
    ],
  },
  vj: {
    label: 'VJ / Mapping',
    description: 'Lumière contrôlée pour ne pas écraser la projection.',
    pads: [
      { name: 'Mapping Clean', color: 'bg-white', textColor: 'text-slate-900', iconName: 'Activity', rgb: { r: 255, g: 255, b: 255, w: 180 }, options: { intensity: 120, strobe: 0 } },
      { name: 'Silhouette', color: 'bg-blue-500', textColor: 'text-blue-300', iconName: 'Droplets', rgb: { r: 0, g: 20, b: 120, w: 0 }, options: { intensity: 80, strobe: 0, center: true } },
      { name: 'Pulse', color: 'bg-purple-500', textColor: 'text-purple-300', iconName: 'AudioLines', rgb: { r: 130, g: 0, b: 255, w: 0 }, options: { intensity: 145, strobe: 45, gobo: 1 } },
      { name: 'Flash Sync', color: 'bg-cyan-500', textColor: 'text-cyan-300', iconName: 'Zap', rgb: { r: 180, g: 255, b: 255, w: 255 }, options: { intensity: 210, strobe: 180, prism: 120 } },
    ],
  },
};

export const BEGINNER_GOALS: Array<{
  id: string;
  title: string;
  description: string;
  template: FixtureTemplateId;
  count: number;
  groupName: string;
  namePrefix: string;
}> = [
  {
    id: 'front_wash',
    title: 'Éclairer des personnes',
    description: 'Face propre pour chanteur, DJ, discours ou scène.',
    template: 'par_rgbw',
    count: 4,
    groupName: 'Face',
    namePrefix: 'Face',
  },
  {
    id: 'dancefloor_color',
    title: 'Colorer une piste',
    description: 'Couleurs simples et contrôlables pour dancefloor.',
    template: 'bar_rgb',
    count: 2,
    groupName: 'Piste',
    namePrefix: 'Piste',
  },
  {
    id: 'back_beams',
    title: 'Ajouter des beams',
    description: 'Lyres ou beams derrière la scène, centrés automatiquement.',
    template: 'moving_head_spot',
    count: 2,
    groupName: 'Fond',
    namePrefix: 'Lyre Fond',
  },
  {
    id: 'impact',
    title: 'Créer des impacts',
    description: 'Strobes, blinders ou accents puissants pour les drops.',
    template: 'strobe',
    count: 2,
    groupName: 'Dancefloor',
    namePrefix: 'Impact',
  },
];

export const BEGINNER_FIXTURE_TEMPLATES: Record<FixtureTemplateId, {
  label: string;
  manufacturer: string;
  modeName: string;
  groupName: string;
  channels: Array<{ channel: number; name: string; type: string; min: number; max: number }>;
}> = {
  par_rgbw: {
    label: 'PAR LED RGBW',
    manufacturer: 'Generic',
    modeName: 'Simple RGBW Dimmer (6ch)',
    groupName: 'Face',
    channels: [
      { channel: 1, name: 'Dimmer', type: 'dimmer', min: 0, max: 255 },
      { channel: 2, name: 'Red', type: 'red', min: 0, max: 255 },
      { channel: 3, name: 'Green', type: 'green', min: 0, max: 255 },
      { channel: 4, name: 'Blue', type: 'blue', min: 0, max: 255 },
      { channel: 5, name: 'White', type: 'white', min: 0, max: 255 },
      { channel: 6, name: 'Strobe', type: 'strobe', min: 0, max: 255 },
    ],
  },
  moving_head_spot: {
    label: 'Lyre Spot / Beam',
    manufacturer: 'Generic',
    modeName: 'Beginner Moving Head (12ch)',
    groupName: 'Fond',
    channels: [
      { channel: 1, name: 'Pan', type: 'pan', min: 0, max: 255 },
      { channel: 2, name: 'Pan Fine', type: 'pan_fine', min: 0, max: 255 },
      { channel: 3, name: 'Tilt', type: 'tilt', min: 0, max: 255 },
      { channel: 4, name: 'Tilt Fine', type: 'tilt_fine', min: 0, max: 255 },
      { channel: 5, name: 'Speed', type: 'speed', min: 0, max: 255 },
      { channel: 6, name: 'Dimmer', type: 'dimmer', min: 0, max: 255 },
      { channel: 7, name: 'Strobe', type: 'strobe', min: 0, max: 255 },
      { channel: 8, name: 'Color Wheel', type: 'color_wheel', min: 0, max: 255 },
      { channel: 9, name: 'Gobo', type: 'gobo', min: 0, max: 255 },
      { channel: 10, name: 'Prism', type: 'prism', min: 0, max: 255 },
      { channel: 11, name: 'Focus', type: 'focus', min: 0, max: 255 },
      { channel: 12, name: 'Reset', type: 'reset', min: 0, max: 255 },
    ],
  },
  bar_rgb: {
    label: 'Barre LED RGB',
    manufacturer: 'Generic',
    modeName: 'RGB Bar Simple (8ch)',
    groupName: 'Piste',
    channels: [
      { channel: 1, name: 'Dimmer', type: 'dimmer', min: 0, max: 255 },
      { channel: 2, name: 'Red 1', type: 'red', min: 0, max: 255 },
      { channel: 3, name: 'Green 1', type: 'green', min: 0, max: 255 },
      { channel: 4, name: 'Blue 1', type: 'blue', min: 0, max: 255 },
      { channel: 5, name: 'Red 2', type: 'red', min: 0, max: 255 },
      { channel: 6, name: 'Green 2', type: 'green', min: 0, max: 255 },
      { channel: 7, name: 'Blue 2', type: 'blue', min: 0, max: 255 },
      { channel: 8, name: 'Strobe', type: 'strobe', min: 0, max: 255 },
    ],
  },
  strobe: {
    label: 'Strobe / Blinder',
    manufacturer: 'Generic',
    modeName: 'Intensity Strobe (2ch)',
    groupName: 'Dancefloor',
    channels: [
      { channel: 1, name: 'Dimmer', type: 'dimmer', min: 0, max: 255 },
      { channel: 2, name: 'Strobe', type: 'strobe', min: 0, max: 255 },
    ],
  },
  // COB LED 13CH (2 COB + 48 RGB), mode 13CH de la fiche. Plages d'après le tableau « Channel description » :
  // strobe et effets commencent à 5 (0–4 = éteint), canal 10 : 245–255 = mode son.
  cob_13ch: {
    label: 'COB LED 13CH',
    manufacturer: 'White label',
    modeName: 'COB 13CH (fiche)',
    groupName: 'Face',
    channels: [
      { channel: 1, name: 'Gradateur général', type: 'dimmer', min: 0, max: 255 },
      { channel: 2, name: 'Strobe général', type: 'strobe', min: 5, max: 255 },
      { channel: 3, name: 'COB 1 blanc chaud', type: 'white', min: 0, max: 255 },
      { channel: 4, name: 'COB 1 blanc', type: 'white', min: 0, max: 255 },
      { channel: 5, name: 'COB 2 blanc chaud', type: 'white', min: 0, max: 255 },
      { channel: 6, name: 'COB 2 blanc', type: 'white', min: 0, max: 255 },
      { channel: 7, name: 'RGB rouge', type: 'red', min: 0, max: 255 },
      { channel: 8, name: 'RGB vert', type: 'green', min: 0, max: 255 },
      { channel: 9, name: 'RGB bleu', type: 'blue', min: 0, max: 255 },
      { channel: 10, name: 'Effet COB (245–255 = son)', type: 'macro', min: 5, max: 255 },
      { channel: 11, name: 'Vitesse effet COB / sensibilité son', type: 'speed', min: 0, max: 255 },
      { channel: 12, name: 'Effet RGB', type: 'macro', min: 0, max: 255 },
      { channel: 13, name: 'Vitesse effet RGB', type: 'speed', min: 0, max: 255 },
    ],
  },
};

export const DEFAULT_GROUPS = [
  { name: 'Master', role: 'master', color: '#06b6d4' },
  { name: 'Piste', role: 'dancefloor', color: '#a855f7' },
  { name: 'Bar', role: 'bar', color: '#22c55e' },
  { name: 'Dancefloor', role: 'dancefloor', color: '#ec4899' },
  { name: 'Face', role: 'front', color: '#facc15' },
  { name: 'Fond', role: 'back', color: '#f97316' },
];

export interface PendingPatch {
  id: number;
  name: string;
  totalChannels: number;
  startAddress: number;
}

export type DmxChannelDefinition = {
  channel?: number;
  type?: string;
  function?: string;
  name?: string;
  label?: string;
};

export const normalizeDmxText = (value: unknown) =>
  String(value ?? '').toLowerCase().replace(/[_-]/g, ' ');

export const channelMatches = (channel: DmxChannelDefinition, terms: string[]) => {
  const haystack = normalizeDmxText([
    channel.type,
    channel.function,
    channel.name,
    channel.label,
  ].filter(Boolean).join(' '));
  return terms.some(term => haystack.includes(term));
};

export const findRelativeChannel = (
  channels: DmxChannelDefinition[],
  terms: string[],
) => channels.find(channel => channelMatches(channel, terms))?.channel ?? null;
