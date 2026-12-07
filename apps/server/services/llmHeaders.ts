// En-têtes d'authentification pour les appels LLM compatibles OpenAI.
// OpenCode (Go / Zen) exige un en-tête `x-opencode-session` sur chaque requête,
// sinon il répond 400 "MissingSessionID". Les autres fournisseurs ne l'utilisent pas.
import { randomBytes } from "crypto";

// Identifiant de session stable pour tout le processus (format ses_...), comme
// la doc OpenCode le demande : meme valeur d une requete a l autre (cache de prompt).
const OPENCODE_SESSION_ID = "ses_glowlogic_" + randomBytes(8).toString("hex");

export function llmAuthHeaders(apiKey: string, url: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (/opencode\.ai/i.test(url)) {
    headers["x-opencode-session"] = OPENCODE_SESSION_ID;
  }
  return headers;
}
