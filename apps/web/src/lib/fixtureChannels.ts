// fixtureChannels.ts — petits helpers purs sur les canaux d'un projecteur patché.
import type { DmxChannel, PatchedFixture } from "../types/dmx";

// Adresse DMX absolue (1-512) d'un canal d'un projecteur.
export function absChannel(fixture: PatchedFixture, channel: DmxChannel): number {
  return Number(fixture.startAddress || fixture.start_address || 1) + Number(channel.channel || 1) - 1;
}

export function channelRange(channel: DmxChannel): { min: number; max: number } {
  return {
    min: Number(channel.minValue ?? channel.minVal ?? channel.min ?? 0),
    max: Number(channel.maxValue ?? channel.maxVal ?? channel.max ?? 255),
  };
}

// Valeur d'un canal en pourcentage de sa plage.
export function toPercent(value: number, range: { min: number; max: number }): number {
  const span = range.max - range.min;
  return span > 0 ? Math.round(((value - range.min) / span) * 100) : 0;
}

// Pourcentage 0–100 → valeur DMX dans la plage du canal.
export function fromPercent(percent: number, range: { min: number; max: number }): number {
  const clamped = Math.max(0, Math.min(100, percent));
  return Math.round(range.min + ((range.max - range.min) * clamped) / 100);
}

export function findChannelOf(fixture: PatchedFixture, types: string[]): DmxChannel | undefined {
  return fixture.channels.find((channel) => types.includes(String(channel.type)));
}

export function channelsOf(fixture: PatchedFixture, types: string[]): DmxChannel[] {
  return fixture.channels.filter((channel) => types.includes(String(channel.type)));
}
