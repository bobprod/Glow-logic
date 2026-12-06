"use client";

import { useRef, useEffect } from "react";
import { socket } from "../../lib/socket";
import { applyDmxSnapshot, setDmxBlackout, setDmxChannel, type DmxSnapshot } from "../../lib/dmxLiveStore";

// Le store vit dans lib/dmxLiveStore (sans React) ; ré-exporté ici pour les imports existants.
export { dmxChannelStore, subscribeDmxStore, getDmxChannel, setDmxChannel } from "../../lib/dmxLiveStore";

export default function DmxSyncController() {
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const handleDmx = (data: { universe: number; channel: number; value: number }) => {
      setDmxChannel(data.universe, data.channel, data.value);
    };

    const handleSnapshot = (snapshot: DmxSnapshot) => applyDmxSnapshot(snapshot);
    const handleBlackout = (data: { active: boolean }) => setDmxBlackout(data?.active === true);

    socket.on("dmx_sync", handleDmx);
    socket.on("dmx_snapshot", handleSnapshot);
    socket.on("dmx_blackout", handleBlackout);
    return () => {
      socket.off("dmx_sync", handleDmx);
      socket.off("dmx_snapshot", handleSnapshot);
      socket.off("dmx_blackout", handleBlackout);
    };
  }, []);

  return null;
}
