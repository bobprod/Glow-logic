// Routes LLM : proxy de chat et génération média.
// Extraites de index.ts sans changement de comportement : mêmes chemins,
// montées au même endroit de la chaîne (donc toujours derrière requireAuth).
import { llmAuthHeaders } from "../services/llmHeaders";
import { listProviderModels } from "../services/llmModels";
import { Router } from "express";
import { getSetting } from "../services/database";
import { addSupportLog } from "../services/supportLog";
import {
  createMediaGenerationJob,
  getMediaGenerationJobs,
  getMediaProviderStatus,
} from "../services/mediaGenerator";

export const llmRouter = Router();

// ── LLM Proxy ─────────────────────────────────────────────────
llmRouter.post("/api/llm/chat", async (req, res) => {
  try {
    let { provider, messages, model, temperature = 0.7, max_tokens = 2048 } =
      req.body as {
        provider?: string;
        messages?: Array<{ role: string; content: string }>;
        model?: string;
        temperature?: number;
        max_tokens?: number;
        prompt?: string;
        systemPrompt?: string;
        jsonMode?: boolean;
        responseSchema?: unknown;
      };
    // Sortie structurée optionnelle (cf. IA Lumière). Le mécanisme diffère par
    // provider : NVIDIA NIM => nvext.guided_json (xgrammar, le plus fiable),
    // OpenAI-compatible (OpenRouter, etc.) => response_format json_object.
    const wantJson = Boolean((req.body as { jsonMode?: boolean }).jsonMode);
    const responseSchema = (req.body as { responseSchema?: unknown }).responseSchema;

    // Support legacy format: prompt + systemPrompt → messages
    if (!messages && req.body.prompt) {
      messages = [];
      if (req.body.systemPrompt) {
        messages.push({ role: "system", content: req.body.systemPrompt });
      }
      messages.push({ role: "user", content: req.body.prompt });
    }

    // Auto-detect provider from settings if not provided
    if (!provider) {
      provider = getSetting("default_llm_provider") || "opencode";
    }

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Messages ou prompt obligatoires" });
    }

    const apiKey = getSetting(`${provider}_key`);
    const baseURL = getSetting(`${provider}_baseURL`);
    const savedModel = getSetting(`${provider}_model`);
    const apiFormat = getSetting(`${provider}_apiFormat`) || "openai-compatible";

    if (!apiKey) {
      return res.status(400).json({ error: `Clé API ${provider} non configurée` });
    }

    const targetUrl = baseURL || "https://api.openai.com/v1/chat/completions";
    const targetModel = model || savedModel || "gpt-4o";

    let response: Response;

    if (apiFormat === "anthropic") {
      // Format Anthropic (Claude)
      response = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: targetModel,
          messages,
          temperature,
          max_tokens,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        return res.status(response.status).json({ error: text });
      }

      const anthropicData = await response.json() as {
        content: Array<{ type: string; text: string }>;
        role: string;
        model: string;
        usage?: { input_tokens: number; output_tokens: number };
      };

      // Normaliser en format OpenAI-compatible
      const normalized = {
        choices: [
          {
            message: {
              role: anthropicData.role || "assistant",
              content:
                anthropicData.content.find((c) => c.type === "text")?.text ||
                "",
            },
            finish_reason: "stop",
            index: 0,
          },
        ],
        model: anthropicData.model,
        usage: anthropicData.usage
          ? {
              prompt_tokens: anthropicData.usage.input_tokens,
              completion_tokens: anthropicData.usage.output_tokens,
              total_tokens:
                anthropicData.usage.input_tokens +
                anthropicData.usage.output_tokens,
            }
          : undefined,
      };
      return res.json(normalized);
    }

    // Format OpenAI-compatible (défaut)
    const requestBody: Record<string, unknown> = {
      model: targetModel,
      messages,
      temperature,
      max_tokens,
      stream: false,
    };

    // Sortie structurée : injecte le bon paramètre selon le provider (cf. recherche
    // NVIDIA NIM vs OpenRouter). Activé uniquement si le client le demande (jsonMode)
    // — les autres usages LLM ne sont pas affectés.
    if (wantJson) {
      const isNvidia = /nvidia|\bnim\b|integrate\.api\.nvidia/i.test(`${provider} ${targetUrl}`);
      if (isNvidia && responseSchema && typeof responseSchema === "object") {
        // NVIDIA NIM : guided_json (xgrammar) — adhérence stricte au schéma.
        requestBody.nvext = { guided_json: responseSchema };
      } else {
        // OpenAI-compatible (OpenRouter, OpenAI, vLLM…) : JSON mode universel.
        requestBody.response_format = { type: "json_object" };
      }
    }

    response = await fetch(targetUrl, {
      method: "POST",
      headers: llmAuthHeaders(apiKey, targetUrl),
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Erreur proxy LLM" });
  }
});

// ── REST API — Projet Management ──────────────────────────────
llmRouter.get("/api/llm/media-providers", (_req, res) => {
  try {
    res.json({
      providers: getMediaProviderStatus(),
      jobs: getMediaGenerationJobs(10),
    });
  } catch (err: any) {
    res.status(500).json({ error: "Statut generateurs media indisponible", details: err.message });
  }
});

llmRouter.post("/api/llm/generate-media", (req, res) => {
  try {
    const job = createMediaGenerationJob(req.body || {});
    res.status(job.status === "queued" ? 202 : 200).json({
      success: true,
      job,
      providers: getMediaProviderStatus(),
    });
  } catch (err: any) {
    addSupportLog("MEDIA_AI", `Media generation failed: ${err.message}`, "warning");
    res.status(400).json({ error: "Generation media impossible", details: err.message });
  }
});

// ── Liste des modèles d'un fournisseur (chargée depuis le fournisseur, cache 1h)
llmRouter.get("/api/llm/models", async (req, res) => {
  const provider = String(req.query.provider || "opencode");
  const force = req.query.refresh === "1";
  const apiKey = getSetting(`${provider}_key`);
  const chatUrl = getSetting(`${provider}_baseURL`);
  if (!apiKey) return res.status(400).json({ error: `Clé API ${provider} non configurée` });
  if (!chatUrl) return res.status(400).json({ error: `Adresse ${provider} non configurée` });
  try {
    const result = await listProviderModels(provider, apiKey, chatUrl, force);
    return res.json({ provider, ...result });
  } catch (err) {
    addSupportLog("LLM", "Liste des modèles indisponible", "warning", { provider, error: String(err) });
    return res.status(502).json({ error: "Liste des modèles indisponible", detail: String(err) });
  }
});
