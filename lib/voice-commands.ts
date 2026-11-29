import type { Department, Product } from './catalog';

export type VoicePriceBracket =
  | 'all'
  | 'under-500'
  | '500-1500'
  | '1500-3000'
  | 'above-3000';

export type VoiceMerchFilter =
  | 'all'
  | 'best-seller'
  | 'recommended'
  | 'new-arrival'
  | 'bulk'
  | 'gifts-ready'
  | 'gifts-custom';

export type VoiceSortMode = 'featured' | 'price-asc' | 'price-desc' | 'rating';

export type VoiceStoreContext = 'landing' | Department;

export type VoiceCommandAction =
  | {
      type: 'navigate';
      route: '/' | '/stationery' | '/print' | '/gifts';
      storeLabel: string;
      query?: string;
      filter?: VoiceMerchFilter;
      spokenReply: string;
    }
  | {
      type: 'open-cart';
      checkout?: boolean;
      spokenReply: string;
    }
  | {
      type: 'open-tracker';
      spokenReply: string;
    }
  | {
      type: 'open-orders';
      spokenReply: string;
    }
  | {
      type: 'open-login';
      spokenReply: string;
    }
  | {
      type: 'clear-filters';
      spokenReply: string;
    }
  | {
      type: 'add-to-cart';
      query: string;
      quantity: number;
      spokenReply: string;
    }
  | {
      type: 'open-product';
      query: string;
      spokenReply: string;
    }
  | {
      type: 'search-and-filter';
      query: string;
      department?: 'all' | Department;
      priceBracket?: VoicePriceBracket;
      merchFilter?: VoiceMerchFilter;
      sortBy?: VoiceSortMode;
      inStockOnly?: boolean;
      customizableOnly?: boolean;
      spokenReply: string;
    };

const STORE_ROUTES: Record<
  Department,
  { route: '/stationery' | '/print' | '/gifts'; label: string }
> = {
  stationery: { route: '/stationery', label: 'Stationery Store' },
  printing: { route: '/print', label: 'Print Studio' },
  gifts: { route: '/gifts', label: 'Gifts Store' },
};

const WORD_NUMBER_MAP: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

function normalizeWhitespace(input: string): string {
  return input
    .replace(/[₹,]/g, ' ')
    .replace(/[.!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWakeAndPolitePhrases(text: string): string {
  return text
    .replace(
      /^(?:hey|hi|hello|okay|ok)\s+(?:true\s*colors?|assistant|store)?\s*,?\s*/i,
      ''
    )
    .replace(/^(?:please|can you|could you|would you|i want to|i would like to|i'd like to|let me)\s+/i, '')
    .trim();
}

function detectTargetDepartment(text: string): Department | undefined {
  if (/\b(stationery|stationary|stationery store)\b/i.test(text)) {
    return 'stationery';
  }
  if (/\b(print studio|printing studio|print store|printing store|printing)\b/i.test(text)) {
    return 'printing';
  }
  if (/\b(gift store|gifts store|gift shop|gifts shop|hamper store|gifts)\b/i.test(text)) {
    return 'gifts';
  }
  return undefined;
}

function extractPriceBracket(raw: string): {
  priceBracket?: VoicePriceBracket;
  cleaned: string;
} {
  let cleaned = raw;

  // Between X and Y
  const betweenMatch = cleaned.match(
    /\b(?:between|from)\s*(?:rs\.?|rupees?|inr)?\s*(\d{3,5})\s*(?:and|to|-)\s*(?:rs\.?|rupees?|inr)?\s*(\d{3,5})\s*(?:rs\.?|rupees?|inr)?\b/i
  );
  if (betweenMatch) {
    const low = Number(betweenMatch[1]);
    const high = Number(betweenMatch[2]);
    cleaned = cleaned.replace(betweenMatch[0], ' ').replace(/\s+/g, ' ').trim();
    if (high <= 500) return { priceBracket: 'under-500', cleaned };
    if (low >= 1500 && high <= 3200) return { priceBracket: '1500-3000', cleaned };
    if (low >= 3000) return { priceBracket: 'above-3000', cleaned };
    return { priceBracket: '500-1500', cleaned };
  }

  // Under / below / less than / cheaper than X
  const underMatch = cleaned.match(
    /\b(?:under|below|less than|cheaper than|within|max|maximum|up to|upto)\s*(?:rs\.?|rupees?|inr)?\s*(\d{2,5})\s*(?:rs\.?|rupees?|inr)?\b/i
  );
  if (underMatch) {
    const amount = Number(underMatch[1]);
    cleaned = cleaned.replace(underMatch[0], ' ').replace(/\s+/g, ' ').trim();
    if (amount <= 550) return { priceBracket: 'under-500', cleaned };
    if (amount <= 1600) return { priceBracket: '500-1500', cleaned };
    return { priceBracket: '1500-3000', cleaned };
  }

  // Above / over / more than X
  const aboveMatch = cleaned.match(
    /\b(?:above|over|more than|greater than|starting|min|minimum)\s*(?:rs\.?|rupees?|inr)?\s*(\d{2,5})\s*(?:rs\.?|rupees?|inr)?\b/i
  );
  if (aboveMatch) {
    const amount = Number(aboveMatch[1]);
    cleaned = cleaned.replace(aboveMatch[0], ' ').replace(/\s+/g, ' ').trim();
    if (amount >= 2800) return { priceBracket: 'above-3000', cleaned };
    if (amount >= 1400) return { priceBracket: '1500-3000', cleaned };
    return { priceBracket: '500-1500', cleaned };
  }

  return { cleaned };
}

function extractSortMode(raw: string): {
  sortBy?: VoiceSortMode;
  cleaned: string;
} {
  let cleaned = raw;

  const patterns: { regex: RegExp; mode: VoiceSortMode }[] = [
    {
      regex:
        /\b(?:sort(?:ed)?\s*(?:by)?\s*)?(?:price\s*)?(?:low\s*to\s*high|lowest\s*(?:price\s*)?first|cheapest(?:\s*first)?|budget\s*first)\b/i,
      mode: 'price-asc',
    },
    {
      regex:
        /\b(?:sort(?:ed)?\s*(?:by)?\s*)?(?:price\s*)?(?:high\s*to\s*low|highest\s*price(?:\s*first)?|most\s*expensive(?:\s*first)?|premium\s*first)\b/i,
      mode: 'price-desc',
    },
    {
      regex:
        /\b(?:sort(?:ed)?\s*(?:by)?\s*)?(?:top\s*rated|highest\s*rated|best\s*rated|rating|ratings|customer\s*rating)\b/i,
      mode: 'rating',
    },
  ];

  for (const { regex, mode } of patterns) {
    if (regex.test(cleaned)) {
      cleaned = cleaned.replace(regex, ' ').replace(/\s+/g, ' ').trim();
      return { sortBy: mode, cleaned };
    }
  }

  return { cleaned };
}

function extractMerchAndToggles(raw: string): {
  merchFilter?: VoiceMerchFilter;
  inStockOnly?: boolean;
  customizableOnly?: boolean;
  cleaned: string;
} {
  let cleaned = raw;
  let merchFilter: VoiceMerchFilter | undefined;
  let inStockOnly: boolean | undefined;
  let customizableOnly: boolean | undefined;

  if (/\b(?:in\s*stock(?:\s*only)?|available\s*(?:now|only))\b/i.test(cleaned)) {
    inStockOnly = true;
    cleaned = cleaned
      .replace(/\b(?:in\s*stock(?:\s*only)?|available\s*(?:now|only))\b/gi, ' ')
      .trim();
  }

  if (/\b(?:best\s*sellers?|bestsellers?|popular\s*items?|most\s*popular)\b/i.test(cleaned)) {
    merchFilter = 'best-seller';
    cleaned = cleaned
      .replace(/\b(?:best\s*sellers?|bestsellers?|popular\s*items?|most\s*popular)\b/gi, ' ')
      .trim();
  } else if (/\b(?:new\s*arrivals?|latest\s*(?:items?|products?|drops?)|newly\s*added)\b/i.test(cleaned)) {
    merchFilter = 'new-arrival';
    cleaned = cleaned
      .replace(/\b(?:new\s*arrivals?|latest\s*(?:items?|products?|drops?)|newly\s*added)\b/gi, ' ')
      .trim();
  } else if (/\b(?:recommended(?:\s*for\s*me)?|curated\s*picks?|staff\s*picks?)\b/i.test(cleaned)) {
    merchFilter = 'recommended';
    cleaned = cleaned
      .replace(/\b(?:recommended(?:\s*for\s*me)?|curated\s*picks?|staff\s*picks?)\b/gi, ' ')
      .trim();
  } else if (/\b(?:ready\s*to\s*gift|ready\s*made\s*gifts?|ready\s*gifts?)\b/i.test(cleaned)) {
    merchFilter = 'gifts-ready';
    cleaned = cleaned
      .replace(/\b(?:ready\s*to\s*gift|ready\s*made\s*gifts?|ready\s*gifts?)\b/gi, ' ')
      .trim();
  } else if (/\b(?:custom\s*engraved(?:\s*gifts?)?|personalized\s*gifts?|custom\s*gifts?)\b/i.test(cleaned)) {
    merchFilter = 'gifts-custom';
    cleaned = cleaned
      .replace(/\b(?:custom\s*engraved(?:\s*gifts?)?|personalized\s*gifts?|custom\s*gifts?)\b/gi, ' ')
      .trim();
  } else if (/\b(?:bulk\s*packs?|bulk\s*paper(?:\s*packs?)?|wholesale\s*paper)\b/i.test(cleaned)) {
    merchFilter = 'bulk';
    // Keep "paper" only if they specifically asked for bulk paper? No, bulk filter already filters bulk packs cleanly.
    cleaned = cleaned
      .replace(/\b(?:bulk\s*packs?|bulk\s*paper(?:\s*packs?)?|wholesale\s*paper)\b/gi, ' ')
      .trim();
  }

  if (/\b(?:customizable(?:\s*only)?|customisable(?:\s*only)?|can\s*be\s*customized)\b/i.test(cleaned)) {
    customizableOnly = true;
    cleaned = cleaned
      .replace(/\b(?:customizable(?:\s*only)?|customisable(?:\s*only)?|can\s*be\s*customized)\b/gi, ' ')
      .trim();
  }

  return {
    merchFilter,
    inStockOnly,
    customizableOnly,
    cleaned: cleaned.replace(/\s+/g, ' ').trim(),
  };
}

function normalizeProductQuery(raw: string): string {
  let q = raw
    .replace(
      /^(?:search\s*(?:for)?|find\s*(?:me)?|show\s*(?:me)?|look\s*(?:up|for)|looking\s*for|browse|buy|get\s*(?:me)?|i\s*need|i\s*want|filter\s*(?:by)?|display)\s+/i,
      ''
    )
    .replace(/\b(?:please|products?|items?|options?|results?|stuff|things?|here|right now|for me)\b/gi, ' ')
    .replace(/\b(?:in|from|at|on)\s+(?:the\s+)?(?:stationery|stationary|print(?:\s*studio|\s*store)?|printing|gifts?(?:\s*store|\s*shop)?)\s*(?:store|shop|section|department)?\b/gi, ' ')
    .replace(/^(?:the|some|any|all|a|an|with|and|or)\s+/i, '')
    .replace(/\s+(?:and|or|with|only|in|from|for)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Common voice synonyms -> catalog-friendly search tokens
  const synonymMap: [RegExp, string][] = [
    [/\b(?:t[\s-]*shirts?|tshirts?|tees?)\b/gi, 'T-Shirt'],
    [/\b(?:visiting\s*cards?|business\s*cards?)\b/gi, 'Business Cards'],
    [/\b(?:coffee\s*mugs?|ceramic\s*mugs?|mugs?)\b/gi, 'Mug'],
    [/\b(?:notebooks?|journals?|diaries|diary)\b/gi, 'Notebook'],
    [/\b(?:fountain\s*pens?)\b/gi, 'Fountain Pen'],
    [/\b(?:pens?)\b/gi, 'Pen'],
    [/\b(?:tote\s*bags?|canvas\s*bags?|totes?)\b/gi, 'Tote'],
    [/\b(?:desk\s*organizers?|desk\s*organisers?|organizers?)\b/gi, 'Organizer'],
    [/\b(?:gift\s*boxes?|hampers?|gift\s*hampers?)\b/gi, 'Gift'],
    [/\b(?:a4\s*paper|copier\s*paper|reams?|paper\s*reams?)\b/gi, 'Paper'],
  ];

  for (const [pattern, replacement] of synonymMap) {
    if (pattern.test(q)) {
      q = q.replace(pattern, replacement);
    }
  }

  return q.replace(/\s+/g, ' ').trim();
}

function describeFilters(opts: {
  priceBracket?: VoicePriceBracket;
  merchFilter?: VoiceMerchFilter;
  sortBy?: VoiceSortMode;
  inStockOnly?: boolean;
  customizableOnly?: boolean;
}): string {
  const parts: string[] = [];
  if (opts.merchFilter === 'best-seller') parts.push('best sellers');
  if (opts.merchFilter === 'recommended') parts.push('recommended picks');
  if (opts.merchFilter === 'new-arrival') parts.push('new arrivals');
  if (opts.merchFilter === 'bulk') parts.push('bulk paper and packs');
  if (opts.merchFilter === 'gifts-ready') parts.push('ready-to-gift hampers');
  if (opts.merchFilter === 'gifts-custom') parts.push('custom engraved gifts');

  if (opts.priceBracket === 'under-500') parts.push('under 500 rupees');
  if (opts.priceBracket === '500-1500') parts.push('between 500 and 1500 rupees');
  if (opts.priceBracket === '1500-3000') parts.push('between 1500 and 3000 rupees');
  if (opts.priceBracket === 'above-3000') parts.push('above 3000 rupees');

  if (opts.inStockOnly) parts.push('in stock only');
  if (opts.customizableOnly) parts.push('customizable items');

  if (opts.sortBy === 'price-asc') parts.push('sorted lowest price first');
  if (opts.sortBy === 'price-desc') parts.push('sorted highest price first');
  if (opts.sortBy === 'rating') parts.push('sorted by top rating');

  return parts.join(', ');
}

export function parseVoiceCommand(
  rawTranscript: string,
  context: { currentStore: VoiceStoreContext }
): VoiceCommandAction {
  const normalized = stripWakeAndPolitePhrases(normalizeWhitespace(rawTranscript));
  const lower = normalized.toLowerCase();

  if (!normalized) {
    return {
      type: 'search-and-filter',
      query: '',
      spokenReply: 'I did not catch that. Please try speaking a product or command.',
    };
  }

  // 1. Clear / reset filters & search
  if (
    /^(?:clear|reset|remove)\s+(?:all\s+)?(?:search|filters?|everything)$/.test(lower) ||
    /^(?:show|view)\s+all(?:\s+products|\s+items)?$/.test(lower)
  ) {
    return {
      type: 'clear-filters',
      spokenReply: 'Cleared your search and filters. Showing all items.',
    };
  }

  // 2. Cart & Checkout
  if (/\b(?:checkout|check\s*out|proceed\s*to\s*pay|pay\s*now)\b/i.test(lower)) {
    return {
      type: 'open-cart',
      checkout: true,
      spokenReply: 'Opening your cart checkout.',
    };
  }
  if (/\b(?:open|view|show|go\s*to)\s+(?:my\s+)?(?:shopping\s*)?(?:cart|bag)\b/i.test(lower) || lower === 'cart' || lower === 'my cart') {
    return {
      type: 'open-cart',
      checkout: false,
      spokenReply: 'Opening your shopping cart.',
    };
  }

  // 3. Order Tracking & My Orders & Sign In
  if (/\b(?:track(?:\s*my)?\s*orders?|order\s*tracker|order\s*status|where\s*is\s*my\s*order)\b/i.test(lower)) {
    return {
      type: 'open-tracker',
      spokenReply: 'Opening the live order tracker.',
    };
  }
  if (/\b(?:my\s*orders?|order\s*history|past\s*orders?|view\s*orders?)\b/i.test(lower)) {
    return {
      type: 'open-orders',
      spokenReply: 'Opening your orders.',
    };
  }
  if (/\b(?:sign\s*in|log\s*in|login|my\s*account|my\s*profile|open\s*account)\b/i.test(lower)) {
    return {
      type: 'open-login',
      spokenReply: 'Opening your True Colors account.',
    };
  }

  // 4. Add specific product to cart (e.g. "add 2 ceramic mugs to cart")
  const addCartMatch = normalized.match(
    /^add\s+(?:(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?(.+?)\s+to\s+(?:my\s+)?(?:cart|bag)$/i
  );
  if (addCartMatch) {
    const qtyRaw = addCartMatch[1]?.toLowerCase();
    const quantity = qtyRaw
      ? /^\d+$/.test(qtyRaw)
        ? Math.max(1, Math.min(20, Number(qtyRaw)))
        : (WORD_NUMBER_MAP[qtyRaw] ?? 1)
      : 1;
    const itemQuery = normalizeProductQuery(addCartMatch[2]);
    return {
      type: 'add-to-cart',
      query: itemQuery,
      quantity,
      spokenReply: `Adding ${quantity > 1 ? `${quantity} ` : ''}${itemQuery} to your cart.`,
    };
  }

  // 5. Explicit home navigation
  if (
    /^(?:go\s*(?:back\s*)?(?:to\s*)?home|back\s*to\s*home|open\s*home(?:\s*page)?|home\s*page|main\s*page)$/.test(
      lower
    )
  ) {
    return {
      type: 'navigate',
      route: '/',
      storeLabel: 'True Colors Home',
      spokenReply: 'Taking you back to True Colors home.',
    };
  }

  // 6. Explicit store navigation (e.g. "open print studio", "go to stationery store", "take me to gifts")
  const navPrefix = /^(?:open|go\s*to|visit|take\s*me\s*to|switch\s*to|enter|browse)\s+/i;
  const mentionedDept = detectTargetDepartment(normalized);
  if (navPrefix.test(normalized) && mentionedDept) {
    // Check if there's also a product query alongside the store name
    const withoutNav = normalized
      .replace(navPrefix, '')
      .replace(
        /\b(?:the\s+)?(?:stationery|stationary|print(?:ing)?\s*studio|print(?:ing)?\s*store|printing|gifts?\s*(?:store|shop)|hamper\s*store|gifts)\b(?:\s*(?:store|shop|section|department))?/gi,
        ' '
      )
      .replace(/\b(?:for|and|search|find|show|me|to)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const { merchFilter, cleaned: afterMerch } = extractMerchAndToggles(withoutNav);
    const strippedProduct = normalizeProductQuery(afterMerch);
    const storeInfo = STORE_ROUTES[mentionedDept];

    if (!strippedProduct || /^(?:store|shop|section|department)$/i.test(strippedProduct)) {
      return {
        type: 'navigate',
        route: storeInfo.route,
        storeLabel: storeInfo.label,
        filter: merchFilter,
        spokenReply: merchFilter
          ? `Opening ${storeInfo.label} with ${describeFilters({ merchFilter })}.`
          : `Opening ${storeInfo.label}.`,
      };
    }

    return {
      type: 'navigate',
      route: storeInfo.route,
      storeLabel: storeInfo.label,
      query: strippedProduct,
      filter: merchFilter,
      spokenReply: `Opening ${storeInfo.label} and searching for ${strippedProduct}.`,
    };
  }

  // 7. Open a specific product modal (e.g., "open fountain pen", "details for executive gift box")
  const openProdMatch = normalized.match(
    /^(?:open|details?\s*(?:for|of)|view\s*product|inspect)\s+(.+)$/i
  );
  if (openProdMatch && !mentionedDept) {
    const productQuery = normalizeProductQuery(openProdMatch[1]);
    if (productQuery) {
      return {
        type: 'open-product',
        query: productQuery,
        spokenReply: `Opening ${productQuery}.`,
      };
    }
  }

  // 8. Combined search + smart filters + sort (the bread-and-butter voice search flow!)
  const { priceBracket, cleaned: afterPrice } = extractPriceBracket(normalized);
  const { sortBy, cleaned: afterSort } = extractSortMode(afterPrice);
  const {
    merchFilter,
    inStockOnly,
    customizableOnly,
    cleaned: afterMerch,
  } = extractMerchAndToggles(afterSort);

  const query = normalizeProductQuery(afterMerch);

  // If user is currently inside one isolated store (e.g. /stationery) and asks for items in a DIFFERENT store (e.g. "mugs in print studio"), route there seamlessly!
  if (
    mentionedDept &&
    context.currentStore !== 'landing' &&
    context.currentStore !== mentionedDept
  ) {
    const storeInfo = STORE_ROUTES[mentionedDept];
    return {
      type: 'navigate',
      route: storeInfo.route,
      storeLabel: storeInfo.label,
      query: query || undefined,
      filter: merchFilter,
      spokenReply: query
        ? `Switching to ${storeInfo.label} for ${query}.`
        : `Switching to ${storeInfo.label}.`,
    };
  }

  const filterSummary = describeFilters({
    priceBracket,
    merchFilter,
    sortBy,
    inStockOnly,
    customizableOnly,
  });

  let spokenReply = '';
  if (query && filterSummary) {
    spokenReply = `Searching for ${query}, filtered by ${filterSummary}.`;
  } else if (query) {
    spokenReply = `Searching for ${query}.`;
  } else if (filterSummary) {
    spokenReply = `Showing ${filterSummary}.`;
  } else {
    spokenReply = `Searching for ${normalized}.`;
  }

  return {
    type: 'search-and-filter',
    query,
    department: mentionedDept ?? (context.currentStore === 'landing' ? 'all' : context.currentStore),
    priceBracket,
    merchFilter,
    sortBy,
    inStockOnly,
    customizableOnly,
    spokenReply,
  };
}

export function matchBestProductForVoice(
  query: string,
  products: Product[]
): Product | null {
  const clean = query.trim().toLowerCase();
  if (!clean || products.length === 0) return null;

  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  let bestProduct: Product | null = null;
  let bestScore = 0;

  for (const prod of products) {
    const nameLower = prod.name.toLowerCase();
    const subLower = prod.subcategory.toLowerCase();
    const haystack = `${nameLower} ${subLower} ${prod.shortDescription.toLowerCase()} ${prod.sku.toLowerCase()}`;

    let score = 0;
    if (nameLower === clean) score += 100;
    else if (nameLower.includes(clean)) score += 60;
    else if (haystack.includes(clean)) score += 35;

    for (const token of tokens) {
      if (nameLower.includes(token)) score += 20;
      else if (subLower.includes(token)) score += 12;
      else if (haystack.includes(token)) score += 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestProduct = prod;
    }
  }

  return bestScore >= 12 ? bestProduct : null;
}

export function buildSearchResultAnnouncement(
  query: string,
  matchCount: number,
  filtersSummary?: string
): string {
  const subject = query || filtersSummary || 'your selection';
  if (matchCount === 0) {
    return `No products found matching ${subject}. Try another voice search or clear filters.`;
  }
  const noun = matchCount === 1 ? 'product' : 'products';
  if (query && filtersSummary) {
    return `Found ${matchCount} ${noun} for ${query} with ${filtersSummary}.`;
  }
  return `Found ${matchCount} ${noun} for ${subject}.`;
}
