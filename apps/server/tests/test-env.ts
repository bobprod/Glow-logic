// Préchargé avant chaque test serveur (node -r ./tests/test-env.ts) :
// la base de test est un fichier temporaire, jamais glow_logic.db.
import os from "os";
import path from "path";

if (!process.env.GLOW_DB_PATH) {
  process.env.GLOW_DB_PATH = path.join(os.tmpdir(), "glow_logic_tests.db");
}
