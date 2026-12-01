import { pythonDmx } from "../../services/pythonDmx";
import type { OutputAdapter } from "./registry";

// Bridge Python : ne gère que l'univers 1, canal par canal (comme avant).
// Les erreurs par canal sont tentées toutes, puis la dernière est relancée.
export const pythonOutAdapter: OutputAdapter = {
  id: "python",
  universes: () => [1],
  write(universe, buffer, changed) {
    const indexes = changed ?? Array.from({ length: buffer.length }, (_, index) => index);
    let lastError: unknown = null;
    let failed = false;
    for (const index of indexes) {
      try {
        pythonDmx.setChannel(universe, index + 1, buffer[index]);
      } catch (error) {
        failed = true;
        lastError = error;
      }
    }
    if (failed) throw lastError;
  },
  health: () => {
    const status = pythonDmx.getStatus();
    return { ready: status.ready, message: "Bridge Python non pret" };
  },
};
