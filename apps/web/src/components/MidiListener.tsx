 
"use client";

import { useEffect } from "react";
import useStore from "../store/useStore";
import { socket } from "../lib/socket";
import { dmxEngine } from "../lib/dmxEngine";
import { isPadActive } from "../lib/padActivity";
import { ccToMaster, ccToPercent, faderTarget, padsInRow, rowLaunchTargets, sceneButtonIndex } from "../lib/apcPanel";
import {
  LedDiffCache,
  apcNoteToPageSlot,
  apcPageSlotToNote,
  allLedsOffMessages,
  faderIndex,
  getControllerProfile,
  inputProfileFor,
  ledNoteMessage,
  matchControllerByPortName,
  muteButtonIndex,
  muteLedMessage,
} from "../lib/controllerProfiles";

export default function MidiListener() {
  useEffect(() => {
    let midiAccess: any = null;
    // Keep track of outputs for feedback
    let midiOutputs: any[] = [];
    // Dernier message LED envoyé par (sortie, note) : on n'envoie que les changements.
    const ledCache = new LedDiffCache();
    const sendLed = (output: any, key: string, msg: number[]) => {
      if (!ledCache.shouldSend(`${output.id}:${key}`, msg)) return;
      try {
        output.send(msg);
      } catch {
        /* ignore send failures */
      }
    };

    // Lecture défensive de la config MIDI persistée (clé "glowlogic_midi").
    const readMidiConfig = (): any => {
      try {
        return JSON.parse(localStorage.getItem("glowlogic_midi") ?? "{}") || {};
      } catch {
        return {};
      }
    };

    const findPadByControlId = (state: any, controlId: string) => {
      const parts = controlId.split("_");
      if (parts.length === 3) {
        const page = Number(parts[1]);
        const slot = Number(parts[2]);
        return state.smartPads.find((pad: any) => pad.page === page && pad.slot === slot);
      }
      if (parts.length === 2) {
        const legacyId = Number(parts[1]);
        return state.smartPads.find((pad: any) => pad.id === legacyId);
      }
      return null;
    };

    const resolveFixtureControl = (state: any, controlId: string) => {
      const parts = controlId.split("_");
      const target = parts.at(-1);
      const nodeId = parts.slice(1, -1).join("_");
      if (!nodeId || !["pan", "tilt", "dimmer"].includes(String(target))) return null;
      const fixture = state.fixtures.find((candidate: any) => candidate.nodeId === nodeId);
      if (!fixture) return null;
      const channelType = target === "dimmer" ? ["dimmer", "intensity"] : [target];
      const channelDef = fixture.channels?.find((candidate: any) => channelType.includes(candidate.type));
      if (!channelDef) return null;
      const startAddress = fixture.startAddress || fixture.start_address || 1;
      return {
        fixture,
        channelType: String(target),
        universe: Number(fixture.universe || 1),
        channel: Number(startAddress + channelDef.channel - 1),
      };
    };

    const sortedDmxGroups = (state: any) => [...(state.dmxGroups || [])].sort((a: any, b: any) => a.order - b.order);

    const emitDmxGroupLevel = (group: any, percent: number, state: any) => {
      if (!group?.backendZone) return;
      const zoneIds: Record<string, number> = { Face: 1, Piste: 2, Bar: 3, Dancefloor: 4 };
      socket.emit("smart:zone_intensity", {
        zoneId: zoneIds[group.backendZone],
        groupName: group.backendZone,
        value: Math.round(((percent / 100) * 255) * ((state.masterDimmer ?? 255) / 255)),
      });
    };
    
    // Faders : un fader physique envoie des dizaines de CC par seconde. On garde la dernière valeur
    // par groupe et on l'applique au plus une fois par ~16 ms (store + zone serveur) pour ne pas
    // saturer la page (persistance, abonnés du store, socket).
    const pendingFaders = new Map<string, { group: any; percent: number }>();
    let faderTimer: ReturnType<typeof setTimeout> | null = null;
    const flushFaders = () => {
      faderTimer = null;
      const current = useStore.getState();
      pendingFaders.forEach(({ group, percent }) => {
        current.setGroupLevel(group.id, percent);
        emitDmxGroupLevel(group, percent, current);
      });
      pendingFaders.clear();
    };
    const queueGroupLevel = (group: any, percent: number) => {
      pendingFaders.set(group.id, { group, percent });
      if (faderTimer === null) faderTimer = setTimeout(flushFaders, 16);
    };

    // MIDI Clock state
    let clockTicks = 0;
    let lastClockTime = 0;
    const clockIntervals: number[] = [];

    const updateLEDFeedback = (state: any) => {
      if (!midiOutputs || midiOutputs.length === 0) return;

      const cfg = readMidiConfig();

      // 4. Garde : ne rien envoyer si le feedback LED est désactivé.
      // Défaut true si le flag est absent (ne pas casser l'existant).
      if (cfg.enableLedFeedback === false) return;

      // 2. Output(s) cible(s) : un seul si outputId défini, sinon tous.
      let targets: any[] = midiOutputs;
      if (cfg.outputId) {
        const found = midiOutputs.find((o: any) => o.id === cfg.outputId);
        targets = found ? [found] : [];
      }
      if (targets.length === 0) return;

      // 1. Profil contrôleur : le NOM DU PORT matériel fait foi (l'id du menu
      //    Settings n'utilise pas les mêmes clés que notre lib). Fallback sur
      //    controllerId puis "generic".
      const portName = targets[0]?.name ?? midiOutputs[0]?.name ?? "";
      const profile = matchControllerByPortName(portName) ?? getControllerProfile(cfg.controllerId);

      const activeScene = state.smartActiveScene;
      const activeLayers = (state as unknown as { smartActiveLayers?: number[] }).smartActiveLayers;
      const mappings = state.midiMappings;

      // 3. Pads : vraie couleur du Look + clignotement du pad actif.
      for (const [controlId, mapping] of Object.entries(mappings)) {
        if (controlId.startsWith("pad_") && (mapping as any).type === 144) {
          const pad = findPadByControlId(state, controlId);
          const isActive = pad ? isPadActive(activeScene, activeLayers, pad.qlcWidget) : false;
          const note = (mapping as any).data1;
          // Message complet : status (canal = comportement fixe/pulsé pour RGB)
          // + note + couleur. Pad introuvable → éteint.
          const msg = pad
            ? ledNoteMessage(profile.id, note, pad.color, isActive)
            : [0x90, note, 0];

          targets.forEach((output: any) => sendLed(output, `pad${note}`, msg));
        }
      }

      // 3b. Grille par défaut (APC) : les pads sans MIDI Learn s'allument à leur place naturelle.
      if (profile.input) {
        const learnedNotes = new Set<number>();
        for (const [controlId, mapping] of Object.entries(mappings)) {
          if (controlId.startsWith("pad_") && (mapping as any).type === 144) learnedNotes.add((mapping as any).data1);
        }
        const learnedPads = new Set<string>(Object.keys(mappings).filter((id) => id.startsWith("pad_")));
        for (const pad of state.smartPads || []) {
          if (learnedPads.has(`pad_${pad.page}_${pad.slot}`) || learnedPads.has(`pad_${pad.id}`)) continue;
          const note = apcPageSlotToNote(pad.page, pad.slot);
          if (note === null || learnedNotes.has(note)) continue;
          const isActive = isPadActive(activeScene, activeLayers, pad.qlcWidget);
          const msg = ledNoteMessage(profile.id, note, pad.color, isActive);
          targets.forEach((output: any) => sendLed(output, `pad${note}`, msg));
        }
      }

      // 5. Feedback des boutons de piste (mutes) : notes propres au modèle
      //    (mk1 64–71, mk2 100–107). Profil sans carte d'entrée = rien.
      const groupMutes = state.groupMutes || {};
      const groups = sortedDmxGroups(state).slice(0, 8);

      // Même profil d'entrée que pour la lecture des boutons : entrée et LED restent cohérentes.
      const muteProfile = inputProfileFor(portName);
      groups.forEach((group, idx) => {
        if (!muteProfile) return;
        const msg = muteLedMessage(muteProfile, idx, groupMutes[group.id] === true);
        if (!msg) return;
        targets.forEach((output: any) => sendLed(output, `mute${idx}`, msg));
      });

      // 6. Boutons de scène : allumés quand un pad de leur rangée est actif.
      if (muteProfile?.input) {
        for (let row = 0; row < 8; row++) {
          const rowActive = padsInRow(state.smartPads || [], row).some((pad: any) =>
            isPadActive(activeScene, activeLayers, pad.qlcWidget),
          );
          const msg = [0x90, muteProfile.input.sceneNoteBase + row, rowActive ? 1 : 0];
          targets.forEach((output: any) => sendLed(output, `scene${row}`, msg));
        }
      }
    };

    // Éteint tous les voyants du contrôleur et oublie l'état envoyé.
    const clearAllLeds = (outputs: any[]) => {
      for (const output of outputs) {
        const profile = matchControllerByPortName(output?.name ?? "");
        if (!profile) continue;
        for (const msg of allLedsOffMessages(profile)) {
          try {
            output.send(msg);
          } catch {
            /* port déjà fermé */
          }
        }
      }
      ledCache.clear();
    };

    let unsubscribeStore: (() => void) | null = null;

    const bindPorts = () => {
      if (!midiAccess) return;
      for (const input of midiAccess.inputs.values()) {
        input.onmidimessage = (msg: any) => getMIDIMessage(msg, input.name);
      }
      midiOutputs = Array.from(midiAccess.outputs.values()).filter((o: any) => o.state !== "disconnected");
    };

    const onMIDISuccess = (access: any) => {
      midiAccess = access;
      bindPorts();

      // Hot-plug : (re)branchement / débranchement d'un contrôleur sans recharger la page.
      // Un périphérique qui (re)apparaît a perdu son état LED : on repart de zéro.
      access.onstatechange = (event: any) => {
        const port = event?.port;
        if (!port) return;
        bindPorts();
        if (port.type === "output") ledCache.clear();
        if (port.type === "output" && port.state === "connected") {
          setTimeout(() => updateLEDFeedback(useStore.getState()), 300);
        }
      };

      // Initial feedback
      setTimeout(() => updateLEDFeedback(useStore.getState()), 500);

      // Subscribe to store changes to update LEDs
      unsubscribeStore = useStore.subscribe((state) => {
        updateLEDFeedback(state);
      });
    };

    const onMIDIFailure = () => {
      console.warn("L'accès au MIDI a échoué.");
    };

    const getMIDIMessage = (midiMessage: any, deviceName: string = "") => {
      const data = midiMessage.data;
      if (!data || data.length === 0) return;

      const command = data[0];

      // --- MIDI CLOCK (Timing Clock = 0xF8) ---
      if (command === 0xF8) {
        const now = performance.now();
        if (lastClockTime > 0) {
          const diff = now - lastClockTime;
          if (diff > 5 && diff < 300) {
            clockIntervals.push(diff);
            if (clockIntervals.length > 48) clockIntervals.shift();
            
            clockTicks++;
            if (clockTicks % 24 === 0) {
              const avgInterval = clockIntervals.reduce((a, b) => a + b, 0) / clockIntervals.length;
              const calculatedBpm = Math.round(60000 / (avgInterval * 24));
              if (calculatedBpm >= 40 && calculatedBpm <= 240) {
                useStore.getState().setBpm(calculatedBpm);
              }
            }
          }
        }
        lastClockTime = now;
        return;
      }

      let type = command & 0xf0;
      const channel = command & 0x0f;

      if (type !== 128 && type !== 144 && type !== 176) return;

      const data1 = data[1];
      let data2 = data[2];
      // Note Off (0x8n) = Note On de vélocité 0 : un seul chemin de relâchement.
      if (type === 128) {
        type = 144;
        data2 = 0;
      }
      const state = useStore.getState();

      // Carte d'entrée selon le MODÈLE (mk1 ≠ mk2). Repli sur l'APC mini d'origine
      // pour un port "APC/Akai" non reconnu précisément (comportement historique).
      const inputProfile = inputProfileFor(deviceName);
      const isApcMini = Boolean(inputProfile?.input);
      const midiRoutes = [
        {
          match: (controlId: string) => controlId === "apc_group_faders",
          handle: () => {
            if (!isApcMini || !inputProfile || type !== 176) return false;
            const faderIdx = faderIndex(inputProfile, data1);
            if (faderIdx < 0) return false;
            const target = faderTarget(faderIdx, state.dmxGroups || []);
            if (target.kind === "master") {
              // 9e fader = master dimmer (0–255).
              state.setMasterDimmer(ccToMaster(data2));
              return true;
            }
            if (target.kind === "group") {
              const group = (state.dmxGroups || []).find((g: any) => g.id === target.groupId);
              if (group) queueGroupLevel(group, ccToPercent(data2));
              return Boolean(group);
            }
            return false;
          },
        },
        {
          match: (controlId: string) => controlId === "apc_scene_buttons",
          handle: () => {
            if (!isApcMini || !inputProfile?.input || type !== 144 || data2 <= 0) return false;
            const row = sceneButtonIndex(inputProfile.input.sceneNoteBase, data1);
            if (row < 0) return false;
            const targets = rowLaunchTargets(state.smartPads, row, (pad) =>
              isPadActive(state.smartActiveScene, (state as any).smartActiveLayers, pad.qlcWidget),
            );
            targets.forEach((target) => {
              const pad = state.smartPads.find((p: any) => p.id === target.id);
              if (pad) state.triggerSmartPad(pad);
            });
            return targets.length > 0;
          },
        },
        {
          match: (controlId: string) => controlId === "apc_group_mutes",
          handle: () => {
            if (!isApcMini || !inputProfile || type !== 144 || data2 <= 0) return false;
            const muteIdx = muteButtonIndex(inputProfile, data1);
            if (muteIdx < 0) return false;
            const group = sortedDmxGroups(state)[muteIdx];
            if (group) state.setGroupMute(group.id, state.groupMutes[group.id] !== true);
            return Boolean(group);
          },
        },
        {
          match: (controlId: string) => controlId.startsWith("group_"),
          handle: (controlId: string) => {
            const suffix = controlId.endsWith("_level") ? "_level" : controlId.endsWith("_mute") ? "_mute" : "";
            if (!suffix) return false;
            const groupId = controlId.slice("group_".length, -suffix.length);
            const group = (state.dmxGroups || []).find((candidate: any) => candidate.id === groupId);
            if (!group) return false;
            if (suffix === "_level") {
              if (type !== 176) return false;
              const percent = Math.round((data2 / 127) * 100);
              queueGroupLevel(group, percent);
              return true;
            }
            if (type !== 144 || data2 <= 0) return false;
            state.setGroupMute(group.id, state.groupMutes[group.id] !== true);
            return true;
          },
        },
        {
          match: (controlId: string) => controlId.startsWith("pad_"),
          handle: (controlId: string) => {
            if (type !== 144) return false;
            const pad = findPadByControlId(state, controlId);
            if (!pad) return false;
            const flashActions = state as unknown as {
              flashPadOn?: (sceneId: number) => void;
              flashPadOff?: (sceneId: number) => void;
            };
            if (pad.flash === true) {
              // Mode flash : actif tant que le pad est tenu, restauré au relâchement.
              if (data2 > 0) flashActions.flashPadOn?.(pad.id);
              else flashActions.flashPadOff?.(pad.id);
              return true;
            }
            if (data2 <= 0) return false;
            state.triggerSmartPad(pad);
            return true;
          },
        },
        {
          match: (controlId: string) => controlId.startsWith("fixture_"),
          handle: (controlId: string) => {
            if (type !== 176) return false;
            const resolved = resolveFixtureControl(state, controlId);
            if (!resolved) return false;
            dmxEngine.setChannel(resolved.universe, resolved.channel, Math.round((data2 * 255) / 127), { source: "manual" });
            return true;
          },
        },
        {
          match: (controlId: string) => controlId.startsWith("fader_"),
          handle: (controlId: string) => {
            if (type !== 176) return false;
            const zoneName = controlId.replace("fader_", "");
            const percent = Math.round((data2 / 127) * 100);
            state.setSmartZoneValue(zoneName, percent);
            let zoneId = 0;
            if (zoneName === "Master") zoneId = 1;
            if (zoneName === "Stage") zoneId = 2;
            if (zoneName === "Dancefloor") zoneId = 4;
            if (zoneId) socket.emit("smart:zone_intensity", { zoneId, value: Math.round((percent / 100) * 255) });
            return true;
          },
        },
        {
          match: (controlId: string) => controlId === "crossfader_main",
          handle: () => {
            // Crossfader non branché : aucun consommateur serveur ni client n'existe encore.
            // Le message MIDI est consommé pour ne pas être réinterprété ailleurs.
            if (type !== 176) return false;
            return true;
          },
        },
        {
          match: (controlId: string) => controlId === "topbar_blackout",
          handle: () => {
            if (type !== 144 || data2 <= 0) return false;
            const isActive = !state.smartBlackout;
            state.setSmartBlackout(isActive);
            socket.emit("smart:blackout", { active: isActive });
            return true;
          },
        },
        {
          match: (controlId: string) => controlId === "topbar_autopilot",
          handle: () => {
            if (type !== 144 || data2 <= 0) return false;
            state.setSmartAutoPilot(!state.smartAutoPilot);
            return true;
          },
        },
      ];

      for (const routeId of ["apc_group_faders", "apc_group_mutes", "apc_scene_buttons"]) {
        const route = midiRoutes.find((candidate) => candidate.match(routeId));
        if (route?.handle(routeId)) return;
      }
      // --- MIDI LEARN MODE ---
      if (state.midiLearnMode && state.midiLearnActiveControl) {
        if (type === 144 && data2 === 0) return;
        if (state.midiLearnActiveControl.startsWith("fixture_") && type !== 176) return;
        if (state.midiLearnActiveControl.startsWith("group_") && state.midiLearnActiveControl.endsWith("_level") && type !== 176) return;
        if (state.midiLearnActiveControl.startsWith("group_") && state.midiLearnActiveControl.endsWith("_mute") && type !== 144) return;

        state.setMidiMapping(state.midiLearnActiveControl, {
          type,
          channel,
          data1,
        });
        if (state.midiLearnActiveControl.startsWith("pad_")) {
          const pad = findPadByControlId(state, state.midiLearnActiveControl);
          if (pad) {
            state.updateSmartPad(pad.id, {
              midiNote: data1,
              midiChannel: channel + 1,
            });
          }
        }
        state.setMidiLearnActiveControl(null);
        return;
      }

      // --- PLAY MODE ---
      const currentMappings = state.midiMappings;
      let targetControlId: string | null = null;

      for (const [controlId, mapping] of Object.entries(currentMappings)) {
        if (
          (mapping as any).type === type &&
          (mapping as any).channel === channel &&
          (mapping as any).data1 === data1
        ) {
          targetControlId = controlId;
          break;
        }
      }

      // Pas de MIDI Learn pour cette note : grille matérielle par défaut (APC), pads seulement.
      if (!targetControlId && type === 144 && isApcMini) {
        const spot = apcNoteToPageSlot(data1);
        if (spot && state.smartPads.some((pad: any) => pad.page === spot.page && pad.slot === spot.slot)) {
          targetControlId = `pad_${spot.page}_${spot.slot}`;
        }
      }

      if (!targetControlId) return;
      const route = midiRoutes.find((candidate) => candidate.match(targetControlId));
      route?.handle(targetControlId);    };

    const nav = navigator as any;
    if (nav.requestMIDIAccess) {
      nav.requestMIDIAccess().then(onMIDISuccess, onMIDIFailure);
    } else {
      console.warn("Web MIDI API non supporté par ce navigateur.");
    }

    return () => {
      if (unsubscribeStore) unsubscribeStore();
      if (midiAccess) {
        midiAccess.onstatechange = null;
        for (const input of midiAccess.inputs.values()) {
          input.onmidimessage = null;
        }
        // Ne pas laisser les pads allumés après fermeture de l'application.
        clearAllLeds(midiOutputs);
      }
    };
  }, []);

  return null;
}
