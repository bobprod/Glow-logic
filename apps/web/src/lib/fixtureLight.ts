// ─────────────────────────────────────────────────────────────────────────
// fixtureLight.ts — UN SEUL « Allumer / Éteindre » pour tout le logiciel.
// Carte « Mes projecteurs », tiroir de contrôle et inspecteur l'utilisent tous : ils partagent
// donc la même définition de « allumé » et la même mémoire des valeurs d'avant extinction.
//
// Règles :
//   • Allumé  = un gradateur > 0 ; sans gradateur, une couleur > 0.
//   • Éteindre met à 0 TOUS les canaux de lumière (gradateur, rouge, vert, bleu, blancs, ambre, UV)
//     et retient ce qui était allumé.
//   • Allumer rend les valeurs d'avant. Sans mémoire : gradateur à fond ; si aucune couleur n'est
//     allumée, les couleurs principales aussi (sinon le projecteur resterait noir).
//
// Pur : pas de React, pas de moteur DMX. Le moteur est injecté (LightIo), ce qui rend la logique testable.
// ─────────────────────────────────────────────────────────────────────────

export type LightType = "dimmer" | "red" | "green" | "blue" | "white" | "amber" | "uv";

/** Un canal de lumière d'un projecteur, avec son adresse DMX absolue. */
export interface LightChannel {
  universe: number;
  address: number;
  type: LightType;
  /** Valeur maximale du canal (255 par défaut). */
  max?: number;
}

export interface LightIo {
  get(universe: number, address: number): number;
  set(universe: number, address: number, value: number): void;
}

/** Définition de canal telle qu'elle vient d'un projecteur patché ou d'une fiche de la bibliothèque. */
export interface ChannelDef {
  channel?: number | string;
  type?: string;
  function?: string;
  name?: string;
  label?: string;
  maxValue?: number;
  maxVal?: number;
  max?: number;
}

const MAIN_COLORS: LightType[] = ["red", "green", "blue", "white"];
const NOT_LIGHT_TYPE = /^(pan|tilt|strobe|shutter|gobo|prism|focus|zoom|speed|macro|sound|program|control|reset|effect|frost|iris|wheel|colorwheel|color wheel)/;

function normalize(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/[_-]/g, " ").trim();
}

/** Rôle lumineux d'un canal, ou null s'il ne porte pas de lumière (pan, strobe, gobo…). */
export function classifyLightType(def: ChannelDef): LightType | null {
  const type = normalize(def.type);
  const text = normalize([def.function, def.name, def.label].filter(Boolean).join(" "));
  // Canaux fins (16 bits) : on ne les pilote pas, le canal principal suffit.
  if (/\bfine\b|\blsb\b|16 ?bit/.test(`${type} ${text}`)) return null;
  if (type === "dimmer" || type === "intensity") return "dimmer";
  if (type === "red" || type === "green" || type === "blue" || type === "white" || type === "amber" || type === "uv") return type;
  if (NOT_LIGHT_TYPE.test(type)) return null;
  // Type absent ou vague : on lit le nom du canal.
  if (/\b(dimmer|intensity|master)\b/.test(text)) return "dimmer";
  if (/\bred\b/.test(text)) return "red";
  if (/\bgreen\b/.test(text)) return "green";
  if (/\bblue\b/.test(text)) return "blue";
  if (/\bwhite\b/.test(text)) return "white";
  if (/\bamber\b/.test(text)) return "amber";
  if (/\b(uv|ultraviolet)\b/.test(text)) return "uv";
  return null;
}

/** Canaux de lumière d'un projecteur dont on connaît l'univers, l'adresse de départ et la liste des canaux. */
export function lightChannelsOf(defs: ChannelDef[], universe: number, startAddress: number): LightChannel[] {
  const seen = new Set<number>();
  const channels: LightChannel[] = [];
  for (const def of defs) {
    const type = classifyLightType(def);
    const relative = Number(def.channel);
    if (!type || !Number.isFinite(relative) || relative < 1) continue;
    const address = startAddress + relative - 1;
    if (seen.has(address)) continue;
    seen.add(address);
    const max = Number(def.maxValue ?? def.maxVal ?? def.max ?? 255);
    channels.push({ universe, address, type, max: Number.isFinite(max) && max > 0 ? max : 255 });
  }
  return channels;
}

/** Même chose pour un projecteur patché (univers + adresse de départ + canaux). */
export function lightChannelsOfFixture(fixture: {
  universe?: unknown;
  startAddress?: unknown;
  start_address?: unknown;
  channels?: ChannelDef[];
}): LightChannel[] {
  return lightChannelsOf(
    fixture.channels ?? [],
    Number(fixture.universe || 1),
    Number(fixture.startAddress || fixture.start_address || 1),
  );
}

export function createFixtureLight(io: LightIo) {
  // Valeurs d'avant extinction, par canal : partagées par tous ceux qui utilisent cette instance.
  const memory = new Map<string, number>();
  const keyOf = (channel: LightChannel) => `${channel.universe}:${channel.address}`;
  const read = (channel: LightChannel) => io.get(channel.universe, channel.address);
  const fullOf = (channel: LightChannel) => channel.max ?? 255;

  const isLit = (channels: LightChannel[]): boolean => {
    if (channels.length === 0) return false;
    const dimmers = channels.filter((channel) => channel.type === "dimmer");
    return (dimmers.length > 0 ? dimmers : channels).some((channel) => read(channel) > 0);
  };

  // Après un retour des valeurs ou un allumage « neuf » : le projecteur doit réellement éclairer.
  const ensureVisible = (channels: LightChannel[]) => {
    const dimmers = channels.filter((channel) => channel.type === "dimmer");
    if (dimmers.length > 0 && !dimmers.some((channel) => read(channel) > 0)) {
      dimmers.forEach((channel) => io.set(channel.universe, channel.address, fullOf(channel)));
    }
    const colors = channels.filter((channel) => channel.type !== "dimmer");
    if (colors.length > 0 && !colors.some((channel) => read(channel) > 0)) {
      const main = colors.filter((channel) => MAIN_COLORS.includes(channel.type));
      (main.length > 0 ? main : colors).forEach((channel) => io.set(channel.universe, channel.address, fullOf(channel)));
    }
  };

  const lightOff = (channels: LightChannel[]) => {
    const lit = channels.filter((channel) => read(channel) > 0);
    // Déjà éteint : on garde la mémoire d'avant (un second « Éteindre » ne doit pas l'effacer).
    if (lit.length > 0) {
      // On repart d'une mémoire propre : sinon une ancienne couleur oubliée reviendrait au prochain Allumer.
      channels.forEach((channel) => memory.delete(keyOf(channel)));
      lit.forEach((channel) => memory.set(keyOf(channel), read(channel)));
    }
    channels.forEach((channel) => io.set(channel.universe, channel.address, 0));
  };

  const lightOn = (channels: LightChannel[]) => {
    const remembered = channels.filter((channel) => memory.has(keyOf(channel)));
    remembered.forEach((channel) => io.set(channel.universe, channel.address, memory.get(keyOf(channel)) ?? 0));
    channels.forEach((channel) => memory.delete(keyOf(channel)));
    ensureVisible(channels);
  };

  const forget = (channels: LightChannel[]) => channels.forEach((channel) => memory.delete(keyOf(channel)));

  return { isLit, lightOn, lightOff, forget };
}

export type FixtureLight = ReturnType<typeof createFixtureLight>;
