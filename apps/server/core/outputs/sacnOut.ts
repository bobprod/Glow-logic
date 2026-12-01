import { sendSacnUniverse } from "../../services/sacn";
import type { OutputAdapter } from "./registry";

// sACN / E1.31 : un paquet par univers, envoyé tel quel (comportement inchangé).
export const sacnOutAdapter: OutputAdapter = {
  id: "sacn",
  universes: () => "all",
  write: (universe, buffer) => sendSacnUniverse(universe, buffer),
  health: () => ({ ready: true }),
};
