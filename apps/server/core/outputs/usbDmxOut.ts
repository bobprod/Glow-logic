import { usbDmx } from "../../services/usbDmx";
import type { OutputAdapter } from "./registry";

// USB DMX direct : ne porte qu'un univers (celui configuré), canal par canal,
// puis un flush transport. Les erreurs par canal sont tentées toutes, la dernière relancée.
export const usbDmxOutAdapter: OutputAdapter = {
  id: "usbDmx",
  universes: () => [usbDmx.getConfig().universe],
  write(_universe, buffer, changed) {
    const indexes = changed ?? Array.from({ length: buffer.length }, (_, index) => index);
    let lastError: unknown = null;
    let failed = false;
    for (const index of indexes) {
      try {
        usbDmx.setChannel(index + 1, buffer[index]);
      } catch (error) {
        failed = true;
        lastError = error;
      }
    }
    void usbDmx.flushNow?.();
    if (failed) throw lastError;
  },
  health: () => {
    const status = usbDmx.getStatus();
    return { ready: status.connected, message: status.error || "USB DMX deconnecte" };
  },
};
