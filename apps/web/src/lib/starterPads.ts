// Pads de départ créés par l'assistant du Patch : commandes DMX d'un modèle pour une couleur donnée. Fonctions pures.
import { ASSISTANT_CONTROL_SURFACES, ASSISTANT_SHOW_PROFILES, type AssistantControlSurfaceId, type AssistantDmxCommand, type AssistantShowProfileId } from '../components/patch/patchPanelData';
import type { SmartPad, SmartPadInput } from '../store/slices/smartModeSlice';

type Channels = Array<{ channel: number; type: string }>;

export const buildCommandsForFixture = (
  universe: number,
  startAddress: number,
  channels: Channels,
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

export function starterPads(options: {
  fixtures: Array<{ universe: number; startAddress: number; channels: Channels }>;
  groupName: string;
  showProfile: AssistantShowProfileId;
  controlSurface: AssistantControlSurfaceId;
  existing: SmartPad[];
}): SmartPadInput[] {
  const { fixtures, groupName, showProfile, existing } = options;
  const nextWidget = existing.length > 0 ? Math.max(...existing.map(pad => pad.qlcWidget)) + 1 : 20;
  const nextId = existing.length > 0 ? Math.max(...existing.map(pad => pad.id)) + 1 : 1;
  const surface = ASSISTANT_CONTROL_SURFACES[options.controlSurface];
  return ASSISTANT_SHOW_PROFILES[showProfile].pads.map((preset, index) => ({
    id: nextId + index,
    name: `${groupName} ${preset.name}`,
    color: preset.color,
    textColor: preset.textColor,
    iconName: preset.iconName,
    qlcPage: 1,
    qlcWidget: nextWidget + index,
    dmxCommands: fixtures.flatMap(fixture =>
      buildCommandsForFixture(fixture.universe, fixture.startAddress, fixture.channels, preset.rgb, preset.options)),
    midiNote: surface.notes[index] ?? -1,
    midiChannel: surface.midiChannel,
    gridCol: index % 4,
    gridRow: Math.floor(index / 4),
    gridW: 1,
    gridH: 1,
  }));
}
