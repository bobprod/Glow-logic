import { sendArtNetUniverse } from "../../services/artnet";
import type { OutputAdapter } from "./registry";

// Art-Net : un paquet ArtDmx par univers, envoyé tel quel (comportement inchangé).
export const artNetOutAdapter: OutputAdapter = {
  id: "artNet",
  universes: () => "all",
  write: (universe, buffer) => sendArtNetUniverse(universe, buffer),
  health: () => ({ ready: true }),
};
