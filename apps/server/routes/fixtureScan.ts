import multer from "multer";
import { Router } from "express";
import { scanDmxManual } from "../services/ocr";
import { enhanceFixtureWithLLM } from "../services/fixture-ai";
import { getSetting } from "../services/database";

// Multer : upload d'image en memoire (max 10 Mo)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      return cb(new Error("Seules les images sont acceptees"));
    }
    cb(null, true);
  },
});

// Scan de fixtures : photo(s) du manuel (OCR + LLM Vision) et texte collé.
// Montées dans index.ts au même endroit qu'avant.
export function createFixtureScanRouter(): Router {
  const router = Router();

// OCR + LLM Vision scan : upload d'une photo du manuel DMX
// Accepte 1 à 8 images : champ "images" (multi) OU "image" (compat single)
const scanUpload = upload.fields([
  { name: "images", maxCount: 8 },
  { name: "image", maxCount: 1 },
]);

router.post("/api/fixtures/scan", scanUpload, async (req, res) => {
  try {
    const filesMap = req.files as Record<string, Express.Multer.File[]> | undefined;
    const files: Express.Multer.File[] = [
      ...(filesMap?.images ?? []),
      ...(filesMap?.image ?? []),
    ];

    if (files.length === 0) {
      return res.status(400).json({ error: 'Aucune image fournie (champ "images" ou "image")' });
    }

    console.log(`[OCR] Scan de ${files.length} image(s)...`);

    // Phase 1 : OCR Tesseract sur chaque image, on combine le texte
    const ocrResults = await Promise.all(files.map((f) => scanDmxManual(f.buffer)));
    const combinedText = ocrResults
      .map((r, i) => `=== PAGE ${i + 1} ===\n${r.rawText}`)
      .join("\n\n");
    const avgConfidence = ocrResults.reduce((s, r) => s + r.confidence, 0) / ocrResults.length;
    // Channels OCR : on prend l'union (par numéro de canal) de toutes les pages
    const ocrChannelsMap = new Map<number, any>();
    for (const r of ocrResults) {
      for (const ch of r.channels) {
        if (!ocrChannelsMap.has(ch.channel)) ocrChannelsMap.set(ch.channel, ch);
      }
    }
    const ocrChannels = [...ocrChannelsMap.values()].sort((a, b) => a.channel - b.channel);
    const fixtureName = ocrResults.find((r) => r.fixtureName)?.fixtureName;

    console.log(`[OCR] ${ocrChannels.length} channels uniques (confiance moy ${avgConfidence.toFixed(1)}%)`);

    const ocrPayload = {
      channels: ocrChannels,
      rawText: combinedText,
      confidence: avgConfidence,
      fixtureName,
      totalChannels: ocrChannels.length,
    };

    // Phase 2 : LLM (vision si supportée) — config depuis frontend ou DB
    let ai: any = undefined;
    const reqProvider  = req.body?.llmProvider  as string | undefined;
    const reqKey       = req.body?.llmKey       as string | undefined;
    const reqModel     = req.body?.llmModel     as string | undefined;
    const reqBaseURL   = req.body?.llmBaseURL   as string | undefined;
    const reqApiFormat = req.body?.llmApiFormat as string | undefined;

    const provider = reqProvider || getSetting("default_llm_provider") || "";
    const apiKey   = reqKey      || (provider ? getSetting(`${provider}_key`) : null);

    console.log(`[Scan] provider="${provider}" hasKey=${!!apiKey} model="${reqModel || ""}" images=${files.length}`);

    if (provider && apiKey) {
      const baseURL    = reqBaseURL   || getSetting(`${provider}_baseURL`) || "";
      const apiFormat  = reqApiFormat || getSetting(`${provider}_apiFormat`) || "openai-compatible";
      const savedModel = reqModel     || getSetting(`${provider}_model`) || "";

      const images = files.map((f) => ({
        base64: f.buffer.toString("base64"),
        mimeType: f.mimetype || "image/jpeg",
      }));

      const { result: aiResult, reason: aiReason } = await enhanceFixtureWithLLM(
        combinedText, images, provider, apiKey, baseURL, apiFormat, savedModel,
      );

      if (aiResult) {
        console.log(`[Fixture-AI] OK: ${aiResult.manufacturer} ${aiResult.model} — ${aiResult.modes.length} mode(s)`);
        ai = aiResult;
      } else {
        console.warn(`[Fixture-AI] Fallback OCR — raison: ${aiReason}`);
      }

      res.json({
        ...ocrPayload,
        ...(ai ? { ai } : {}),
        scanInfo: {
          usedAI:         !!ai,
          aiProvider:     provider || null,
          imageCount:     files.length,
          fallbackReason: ai ? null : (aiReason || null),
        },
      });
      return;
    }

    // Pas de clé — OCR seul
    res.json({
      ...ocrPayload,
      scanInfo: { usedAI: false, aiProvider: null, imageCount: files.length, fallbackReason: "no_key" },
    });
  } catch (error) {
    console.error("[OCR] error:", error);
    res.status(500).json({ error: "Erreur lors du scan", detail: String(error) });
  }
});

router.post("/api/fixtures/scan-text", async (req, res) => {
  try {
    const {
      rawText,
      llmProvider,
      llmKey,
      llmModel,
      llmBaseURL,
      llmApiFormat
    } = req.body;

    if (!rawText || !rawText.trim()) {
      return res.status(400).json({ error: "Texte brut manquant." });
    }

    const provider = llmProvider || getSetting("default_llm_provider") || "";
    const apiKey   = llmKey      || (provider ? getSetting(`${provider}_key`) : null);

    if (!provider || !apiKey) {
      return res.status(400).json({ error: "Clé API non configurée. Veuillez configurer vos clés dans les réglages." });
    }

    const baseURL    = llmBaseURL   || getSetting(`${provider}_baseURL`) || "";
    const apiFormat  = llmApiFormat || getSetting(`${provider}_apiFormat`) || "openai-compatible";
    const model      = llmModel     || getSetting(`${provider}_model`) || "";

    console.log(`[Scan Text] provider="${provider}" hasKey=${!!apiKey} model="${model}" textLength=${rawText.length}`);

    const { result: aiResult, reason: aiReason } = await enhanceFixtureWithLLM(
      rawText, [], provider, apiKey, baseURL, apiFormat, model
    );

    if (aiResult) {
      res.json({
        success: true,
        ai: aiResult,
        scanInfo: {
          usedAI: true,
          aiProvider: provider,
          imageCount: 0,
          fallbackReason: null
        }
      });
    } else {
      res.status(500).json({
        error: "L'IA n'a pas pu décoder ce footprint.",
        reason: aiReason
      });
    }
  } catch (error) {
    console.error("[Scan Text] error:", error);
    res.status(500).json({ error: "Erreur lors de l'analyse du texte", detail: String(error) });
  }
});
  return router;
}
