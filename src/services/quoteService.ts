// src/services/quoteService.ts

import { apiClient } from "../api/client";
import { QUOTE_CACHE_TTL_MS, DEFAULT_QUOTE } from "../constants";
import { Habit } from "../types";
import { perfLogger } from "../utils/perfLogger";

export interface MindsetResult {
  quote: string;
  /**
   * True only when the backend response explicitly proves that the quote was
   * AI-generated. A plain string, a missing field, a cached local value or the
   * default fallback all return false, so the UI never claims AI authorship
   * without proof.
   */
  aiGenerated: boolean;
}

let cachedQuote: string | null = null;
let cachedAiGenerated = false;
let aiProvenanceKnown = false;
let lastFetchedTime: number = 0;
let isFetching = false;

const AI_NAMES = ["ai", "groq", "gemini", "openrouter", "llm"];

function looksLikeAiName(value: string): boolean {
  const v = value.trim().toLowerCase();
  if (!v) return false;
  return AI_NAMES.some(
    (name) =>
      v === name ||
      v.startsWith(`${name}-`) ||
      v.startsWith(`${name}_`) ||
      v.startsWith(`${name}/`) ||
      v.startsWith(`${name}.`)
  );
}

function provesAiGeneration(data: any): boolean {
  if (!data || typeof data !== "object") return false;

  const flagFields = [
    "aiGenerated",
    "isAiGenerated",
    "generatedByAi",
    "ai_generated",
    "is_ai_generated",
    "generated_by_ai",
  ];
  for (const key of flagFields) {
    if (data[key] === true) return true;
  }

  const sourceFields = ["source", "generatedBy", "provider", "engine", "model"];
  for (const key of sourceFields) {
    const value = data[key];
    if (typeof value === "string" && looksLikeAiName(value)) return true;
  }

  const nested = data.metadata || data.meta;
  if (nested && typeof nested === "object") {
    return provesAiGeneration(nested);
  }

  return false;
}

function parseMindsetPayload(data: any): MindsetResult {
  let quote = "";
  if (typeof data === "string") {
    quote = data;
  } else if (data && typeof data === "object") {
    quote = data.quote || data.mindset || data.text || data.content || data.message || "";
  }
  const trimmed = String(quote || "").trim();
  return {
    quote: trimmed,
    aiGenerated: trimmed ? provesAiGeneration(data) : false,
  };
}

function cacheQuote(result: MindsetResult): void {
  cachedQuote = result.quote;
  cachedAiGenerated = result.aiGenerated;
  aiProvenanceKnown = true;
  lastFetchedTime = Date.now();
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("oneday_mindset_current", result.quote);
  }
}

export const quoteService = {
  async getQuote(streak: number = 0, habits: Habit[] = []): Promise<string> {
    const quoteStart = performance.now();
    const now = Date.now();

    // Check localStorage fallback as well
    if (!cachedQuote && typeof localStorage !== "undefined") {
      cachedQuote = localStorage.getItem("oneday_mindset_current") || null;
    }

    // Use cache if within 10 minutes TTL
    if (cachedQuote && (now - lastFetchedTime < QUOTE_CACHE_TTL_MS)) {
      console.log(`[PERF] quote: ${Math.round(performance.now() - quoteStart)}ms (cached)`);
      perfLogger.mark("quoteReady", Math.round(performance.now() - quoteStart));
      return cachedQuote;
    }

    // Trigger non-blocking async background fetch if already have cached quote
    if (cachedQuote) {
      if (!isFetching) {
        this.fetchFreshQuoteInBackground();
      }
      perfLogger.mark("quoteReady", Math.round(performance.now() - quoteStart));
      return cachedQuote;
    }

    try {
      isFetching = true;
      const res = await apiClient.get("/api/mindset");
      const parsed = parseMindsetPayload(res.data);
      const quoteText = parsed.quote || DEFAULT_QUOTE;

      cacheQuote({ quote: quoteText, aiGenerated: parsed.quote ? parsed.aiGenerated : false });
      console.log(`[PERF] quote: ${Math.round(performance.now() - quoteStart)}ms`);
      perfLogger.mark("quoteReady", Math.round(performance.now() - quoteStart));
      return quoteText;
    } catch (e) {
      console.warn("Quote fetch failed, using cached or default quote:", e);
      perfLogger.mark("quoteReady", Math.round(performance.now() - quoteStart));
      return cachedQuote || DEFAULT_QUOTE;
    } finally {
      isFetching = false;
    }
  },

  /**
   * Returns the daily mindset with its provenance. The AI label is only proven
   * when the backend attaches an explicit AI flag or AI source/provider. Any
   * fallback, cache without provenance or plain string stays unlabelled.
   */
  async getMindset(): Promise<MindsetResult> {
    const now = Date.now();
    if (cachedQuote && aiProvenanceKnown && now - lastFetchedTime < QUOTE_CACHE_TTL_MS) {
      return { quote: cachedQuote, aiGenerated: cachedAiGenerated };
    }

    try {
      isFetching = true;
      const res = await apiClient.get("/api/mindset");
      const parsed = parseMindsetPayload(res.data);
      if (parsed.quote) {
        cacheQuote(parsed);
        return parsed;
      }
    } catch (e) {
      console.warn("Mindset fetch failed, using cached or default mindset:", e);
    } finally {
      isFetching = false;
    }

    if (!cachedQuote && typeof localStorage !== "undefined") {
      cachedQuote = localStorage.getItem("oneday_mindset_current") || null;
    }
    const proven = Boolean(cachedQuote) && aiProvenanceKnown ? cachedAiGenerated : false;
    return {
      quote: cachedQuote || DEFAULT_QUOTE,
      aiGenerated: proven,
    };
  },

  fetchFreshQuoteInBackground() {
    isFetching = true;
    apiClient.get("/api/mindset")
      .then(res => {
        const parsed = parseMindsetPayload(res.data);
        cacheQuote({ quote: parsed.quote || DEFAULT_QUOTE, aiGenerated: parsed.quote ? parsed.aiGenerated : false });
      })
      .catch(() => {})
      .finally(() => {
        isFetching = false;
      });
  },

  clearCache() {
    cachedQuote = null;
    cachedAiGenerated = false;
    aiProvenanceKnown = false;
    lastFetchedTime = 0;
  }
};
