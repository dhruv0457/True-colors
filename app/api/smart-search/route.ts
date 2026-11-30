import crypto from 'crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import {
  sanitizeSmartSearchResponse,
  type SmartSearchCatalogItem,
  type SmartSearchResponse,
} from '@/lib/smart-search-types';
import {
  checkRateLimit,
  getClientIdentifier,
  verifySameOrigin,
} from '@/lib/security';

const MAX_BODY_BYTES = 32_768;
const CACHE_TTL_MS = 5 * 60_000; // 5 minutes
const MAX_CACHE_ENTRIES = 120;

interface CachedSearchEntry {
  expiresAt: number;
  value: SmartSearchResponse;
}

const globalForSearchCache = globalThis as unknown as {
  __tcSmartSearchCache?: Map<string, CachedSearchEntry>;
};

function getSearchCache(): Map<string, CachedSearchEntry> {
  if (!globalForSearchCache.__tcSmartSearchCache) {
    globalForSearchCache.__tcSmartSearchCache = new Map();
  }
  return globalForSearchCache.__tcSmartSearchCache;
}

function getCachedSearch(key: string): SmartSearchResponse | null {
  const cache = getSearchCache();
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  // Refresh LRU recency
  cache.delete(key);
  cache.set(key, hit);
  return hit.value;
}

function setCachedSearch(key: string, value: SmartSearchResponse): void {
  const cache = getSearchCache();
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_STORES = new Set(['landing', 'stationery', 'printing', 'gifts']);

const SMART_SEARCH_SYSTEM_INSTRUCTION = `You are the smart voice and semantic shopping search engine for True Colors (a stationery, custom printing studio, and curated gifts shop in Gwalior, India).

Your job is to deeply understand what the shopper is really asking for — across:
1. Natural English, Hindi, Romanized Hindi (e.g. "mujhe 500 ke pages chahiye", "sasta mug dikhao", "gift box chahiye boss ke liye", "print studio kholo", "mera order track karo", "cart dikhao"), and mixed Indian English.
2. Functional / descriptive / "I forgot the name" queries: e.g. "a thing that can compile all my pages into one stack just by pinching once" -> Stapler / Paper Fastener; "Kepler" in the context of pinching/binding pages -> Stapler; "something to keep pens tidy on my table" -> Desk Organizer; "something smooth to write with liquid ink" -> Fountain Pen; "cloth bag with my logo" -> Custom Canvas Tote; "cup with a friend's name" -> Custom Ceramic Mug.
3. Budget and price intent: e.g. "₹500 ke pages", "under 500", "budget 1500", "sasta" (price-asc), "best rated" (rating).
   - Map budget <= 500 to priceBracket="under-500"
   - Map budget 500..1500 to priceBracket="500-1500"
   - Map budget 1500..3000 to priceBracket="1500-3000"
   - Map budget > 3000 to priceBracket="above-3000"
   - Otherwise "all".
4. Store navigation and actions:
   - "navigate" when user asks to open/visit Stationery, Print Studio, Gifts, or Home.
   - "open-cart", "open-tracker", "open-orders", "open-login", "clear-filters", "add-to-cart", "open-product".
   - Otherwise "search".

CRITICAL CATALOG RULES:
- ONLY return product IDs that exist verbatim in the provided CATALOG JSON. Never invent IDs.
- Rank matchedProductIds from best match to least match.
- If the user clearly wants an item type that DOES NOT exist in the catalog (for example, a standalone Stapler, scissors, or glue stick), set exactMatchAvailable=false, put the real-world item name in identifiedConcept (e.g. "Stapler (Not listed online yet)"), explain honestly and helpfully in understandingNote (1 short sentence, e.g. "You mean a Stapler! We don't list staplers online yet — here are our closest desk and paper supplies, or call our Gwalior shop."), and include 1-3 closest related catalog product IDs (like desk organizer or paper packs) so they still see helpful items.
- If exact matching catalog products exist (e.g., "mujhe ₹500 ke pages chahiye" -> matches the A4 Copier & Exam Paper ream at ₹295!), set exactMatchAvailable=true, list the matching product IDs, and explain clearly in understandingNote (1 short sentence) why it matches (e.g. "Paper sheets under ₹500 — Bright White A4 75gsm Copier Paper Ream (500 sheets) is ₹295.").
- Keep spokenReply concise (1 natural spoken sentence, under 24 words) suitable for voice-over playback.
- Keep identifiedConcept short (2-5 words, e.g. "A4 Paper · Under ₹500" or "Stapler").`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    action: {
      type: Type.STRING,
      description:
        'One of: search, navigate, open-cart, open-tracker, open-orders, open-login, clear-filters, add-to-cart, open-product',
    },
    identifiedConcept: {
      type: Type.STRING,
      description: 'Short 2-5 word label of what the shopper meant (e.g. "Stapler" or "A4 Paper · Under ₹500")',
    },
    understandingNote: {
      type: Type.STRING,
      description: 'Concise 1-sentence explanation shown inline above results.',
    },
    spokenReply: {
      type: Type.STRING,
      description: 'Concise 1-sentence natural voice-over confirmation.',
    },
    exactMatchAvailable: {
      type: Type.BOOLEAN,
      description: 'True if the catalog has a direct match for what the user described; false if only closest alternatives are shown.',
    },
    matchedProductIds: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Ordered array of matching product IDs strictly from the provided catalog.',
    },
    suggestedKeyword: {
      type: Type.STRING,
      description: 'Short keyword summarizing the search term (e.g. "A4 Paper", "Mug", "Notebook").',
    },
    targetDepartment: {
      type: Type.STRING,
      description: 'One of: all, stationery, printing, gifts',
    },
    priceBracket: {
      type: Type.STRING,
      description: 'One of: all, under-500, 500-1500, 1500-3000, above-3000',
    },
    merchFilter: {
      type: Type.STRING,
      description:
        'One of: all, best-seller, recommended, new-arrival, bulk, gifts-ready, gifts-custom',
    },
    sortBy: {
      type: Type.STRING,
      description: 'One of: featured, price-asc, price-desc, rating',
    },
    inStockOnly: {
      type: Type.BOOLEAN,
    },
    customizableOnly: {
      type: Type.BOOLEAN,
    },
    quantity: {
      type: Type.INTEGER,
      description: 'Quantity for add-to-cart commands, default 1.',
    },
  },
  required: [
    'action',
    'identifiedConcept',
    'understandingNote',
    'spokenReply',
    'exactMatchAvailable',
    'matchedProductIds',
    'suggestedKeyword',
    'targetDepartment',
    'priceBracket',
    'merchFilter',
    'sortBy',
    'inStockOnly',
    'customizableOnly',
    'quantity',
  ],
};

export async function POST(req: NextRequest) {
  // 1. Same-origin check & rate limiting
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
  }

  const contentType = req.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return NextResponse.json({ error: 'Expected application/json body.' }, { status: 415 });
  }

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Search request is too large.' }, { status: 413 });
  }

  const ip = getClientIdentifier(req);
  const limit = checkRateLimit(`smart-search:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many smart searches right now. Please try again in a few seconds.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
    );
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            'Smart search is currently unavailable. Standard keyword search still works.',
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as {
      query?: unknown;
      currentStore?: unknown;
      catalog?: unknown;
    };

    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    if (!query) {
      return NextResponse.json(
        { error: 'Please speak or type a search query.' },
        { status: 400 }
      );
    }

    const currentStore =
      typeof body.currentStore === 'string' && VALID_STORES.has(body.currentStore)
        ? body.currentStore
        : 'landing';

    const rawCatalog = Array.isArray(body.catalog) ? body.catalog.slice(0, 60) : [];
    const catalog: SmartSearchCatalogItem[] = [];
    const validIds = new Set<string>();

    for (const item of rawCatalog) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
      const id = rec.id.trim().slice(0, 80);
      if (!id || validIds.has(id)) continue;
      validIds.add(id);
      catalog.push({
        id,
        name: rec.name.slice(0, 120),
        department:
          rec.department === 'stationery' ||
          rec.department === 'printing' ||
          rec.department === 'gifts'
            ? rec.department
            : 'stationery',
        subcategory: typeof rec.subcategory === 'string' ? rec.subcategory.slice(0, 80) : '',
        price: typeof rec.price === 'number' && Number.isFinite(rec.price) ? rec.price : 0,
        shortDescription:
          typeof rec.shortDescription === 'string' ? rec.shortDescription.slice(0, 180) : '',
        inStock: Boolean(rec.inStock),
        customizable: Boolean(rec.customizable),
        giftType:
          rec.giftType === 'ready' || rec.giftType === 'custom' ? rec.giftType : undefined,
        hasBulkSlabs: Boolean(rec.hasBulkSlabs),
      });
    }

    // Fast LRU response cache for instant repeated voice/text searches
    const catalogHash = crypto
      .createHash('sha256')
      .update(catalog.map((c) => `${c.id}:${c.price}:${c.inStock ? 1 : 0}`).join('|'))
      .digest('hex')
      .slice(0, 16);
    const cacheKey = `${currentStore}|${query.toLowerCase()}|${catalogHash}`;
    const cached = getCachedSearch(cacheKey);
    if (cached) {
      return NextResponse.json(cached, {
        status: 200,
        headers: { 'X-Smart-Search-Cache': 'HIT' },
      });
    }

    const prompt = [
      `CURRENT PAGE: ${currentStore}`,
      `SHOPPER QUERY: ${JSON.stringify(query)}`,
      `CATALOG JSON: ${JSON.stringify(catalog)}`,
    ].join('\n');

    const ai = createGeminiClient(apiKey);
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: SMART_SEARCH_SYSTEM_INSTRUCTION,
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Smart search returned an empty response. Please try again.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const sanitized = sanitizeSmartSearchResponse(parsed, validIds, query);
    setCachedSearch(cacheKey, sanitized);
    return NextResponse.json(sanitized, {
      status: 200,
      headers: { 'X-Smart-Search-Cache': 'MISS' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Smart search could not process your request right now. Standard keyword search still works.' },
      { status: 500 }
    );
  }
}
