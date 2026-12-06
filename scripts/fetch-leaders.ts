/**
 * Builds the bundled leader list from the public OPTCG API.
 *
 * Usage: bun run leaders
 *
 * The API returns alternate arts and reprints as separate rows that share a
 * card_set_id. We keep one row per card id, preferring the clean base art.
 * Promo leaders live in a separate feed and some are missing from it entirely,
 * so those are merged in from the supplement below.
 */

type ApiCard = {
  card_set_id: string;
  card_name: string;
  card_color: string;
  card_type: string;
  set_name: string;
  set_id: string;
  card_image: string | null;
  revealed?: boolean;
};

type Leader = {
  id: string;
  name: string;
  colors: string[];
  setId: string;
  setName: string;
  setCode: string;
  imageUrl: string;
  revealed?: boolean;
};

const SET_SOURCES = [
  'https://optcgapi.com/api/allSetCards/',
  'https://optcgapi.com/api/allSTCards/',
];

const PROMO_SOURCE = 'https://optcgapi.com/api/allPromos/';

/**
 * Leaders not yet indexed by optcgapi.com: promo exclusives, recently released
 * set leaders missing from the upstream feed, and officially revealed upcoming
 * leaders. Empty `card_image` gives these a lower quality score so upstream
 * rows automatically take over once optcgapi.com catches up.
 */
const SUPPLEMENTAL_LEADERS: ApiCard[] = [
  {
    card_set_id: 'P-122',
    card_name: 'Ace & Sabo & Luffy',
    card_color: 'Red',
    card_type: 'Leader',
    set_name: 'One Piece Promotion Cards',
    set_id: 'P',
    card_image: '',
  },
  // OP-18: The Dominance of God (released Nov 2026; missing from optcgapi feed)
  {
    card_set_id: 'OP18-021',
    card_name: 'Franky',
    card_color: 'Green Purple',
    card_type: 'Leader',
    set_name: 'The Dominance of God',
    set_id: 'OP-18',
    card_image: '',
  },
  {
    card_set_id: 'OP18-060',
    card_name: 'Saint Gunko',
    card_color: 'Purple Black',
    card_type: 'Leader',
    set_name: 'The Dominance of God',
    set_id: 'OP-18',
    card_image: '',
  },
  {
    card_set_id: 'OP18-079',
    card_name: 'Spandam',
    card_color: 'Black Yellow',
    card_type: 'Leader',
    set_name: 'The Dominance of God',
    set_id: 'OP-18',
    card_image: '',
  },
  // Officially revealed upcoming leaders
  {
    card_set_id: 'ST37-001',
    card_name: 'Monkey.D.Luffy',
    card_color: 'Red Blue',
    card_type: 'Leader',
    set_name: 'Starter Deck 37: The Desert Princess and the Pirates',
    set_id: 'ST-37',
    card_image: '',
    revealed: true,
  },
  {
    card_set_id: 'ST38-001',
    card_name: 'Mr. 0 (Crocodile)',
    card_color: 'Blue Black',
    card_type: 'Leader',
    set_name: 'Starter Deck 38: Baroque Works',
    set_id: 'ST-38',
    card_image: '',
    revealed: true,
  },
  {
    card_set_id: 'EB06-001',
    card_name: 'Monkey.D.Luffy',
    card_color: 'Red Black',
    card_type: 'Leader',
    set_name: 'Extra Booster: East Blue',
    set_id: 'EB-06',
    card_image: '',
    revealed: true,
  },
];

/**
 * Event-only promo printings that are not real, playable leaders. Excluded even
 * when the promo feed lists them.
 */
const EXCLUDED_LEADER_IDS = new Set(['P-700', 'P-800', 'P-900', 'P-999']);

/**
 * Leaders whose art is not on the Limitless CDN yet (or blocks hotlinking) are
 * bundled locally under public/leaders/.
 */
const ART_OVERRIDES: Record<string, string> = {
  'P-122': 'leaders/P-122.webp',
  'ST37-001': 'leaders/ST37-001.webp',
  'ST38-001': 'leaders/ST38-001.webp',
  'EB06-001': 'leaders/EB06-001.webp',
};

// Canonical One Piece TCG color wheel order (matches printed dual-color cards).
const COLORS = ['Red', 'Green', 'Blue', 'Purple', 'Black', 'Yellow'];

async function fetchCards(url: string): Promise<ApiCard[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status}`);
  }
  return (await response.json()) as ApiCard[];
}

function stripDecorations(raw: string): string {
  let name = raw.trim();

  // Remove trailing parenthetical markers such as "(001)", "(Alternate Art)",
  // "(OP10 Release Event)" or "(Heroine Leader)", while preserving genuine
  // character aliases like "Mr. 0 (Crocodile)".
  for (let i = 0; i < 4; i += 1) {
    if (/\(Crocodile\)\s*$/i.test(name)) break;
    const next = name.replace(/\s*\([^()]*\)\s*$/, '');
    if (next === name) break;
    name = next;
  }

  // Remove trailing card-code suffixes like "Trafalgar Law - OP14-001",
  // "Roronoa Zoro - OP01-001" or "Nami - P-117".
  name = name.replace(/\s+-\s+[A-Z]{1,4}\d{0,2}(?:-\d{3})?\s*$/i, '');

  // Normalise dots used as name separators: "Monkey.D.Luffy" -> "Monkey D. Luffy",
  // while keeping honorifics like "Ms. All Sunday" and "Mr. 0".
  name = name.replace(/\./g, (_dot, offset: number, whole: string) => {
    const before = whole.slice(0, offset);
    if (/(?:^|\s)(?:Mr|Ms|Mrs|Dr|St)$/i.test(before)) {
      return '. ';
    }
    const previous = whole[offset - 1] ?? '';
    const beforePrevious = whole[offset - 2] ?? '';
    const isInitial = /[A-Z]/.test(previous) && !/[A-Za-z]/.test(beforePrevious);
    return isInitial ? '. ' : ' ';
  });

  // Give quoted nicknames breathing room: Eustass"Captain"Kid -> Eustass "Captain" Kid.
  name = name.replace(/"([^"]+)"/g, ' "$1" ');

  return name.replace(/\s+/g, ' ').trim();
}

function qualityScore(card: ApiCard): number {
  const name = card.card_name.toLowerCase();
  const image = (card.card_image ?? '').toLowerCase();
  let score = 0;

  if (/_p\d+/.test(image)) score += 20;
  if (/\(parallel\)/.test(name) || /alternate art/.test(name)) score += 20;
  if (/\([^)]*\d[^)]*\)\s*$/.test(card.card_name)) score += 5;
  if (!card.card_image) score += 100;

  return score;
}

function toLeader(card: ApiCard): Leader {
  const rawColors = card.card_color
    .split(/[\s/]+/)
    .map((color) => color.trim())
    .filter((color) => COLORS.includes(color));
  const colors = [...new Set(rawColors)].sort(
    (a, b) => COLORS.indexOf(a) - COLORS.indexOf(b),
  );

  const prefix = card.card_set_id.split('-')[0] ?? card.set_id;
  const isPromo = prefix === 'P';

  // Promo ids share a single "P" set, so expose the full card id in the picker
  // to keep e.g. promo leaders distinguishable.
  const setCode = isPromo ? card.card_set_id : prefix;
  const imageUrl =
    ART_OVERRIDES[card.card_set_id] ??
    `https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/one-piece/${prefix}/${card.card_set_id}_EN.webp`;

  return {
    id: card.card_set_id,
    name: stripDecorations(card.card_name),
    colors: colors.length > 0 ? colors : ['Black'],
    setId: card.set_id,
    setName: card.set_name,
    setCode,
    imageUrl,
    ...(card.revealed ? { revealed: true } : {}),
  };
}

const setCards = (await Promise.all(SET_SOURCES.map(fetchCards))).flat();
const setCardIds = new Set(setCards.map((card) => card.card_set_id));

// The promo feed also reprints set leaders under the "One Piece Promotion Cards"
// set name. Keep the original set row for those, and only add promo-exclusive ids.
const promoLeaders = (await fetchCards(PROMO_SOURCE)).filter(
  (card) => card.card_type === 'Leader' && !setCardIds.has(card.card_set_id),
);

const cards = [...setCards, ...promoLeaders, ...SUPPLEMENTAL_LEADERS].filter(
  (card) =>
    card.card_type === 'Leader' && !EXCLUDED_LEADER_IDS.has(card.card_set_id),
);

const bestById = new Map<string, ApiCard>();
for (const card of cards) {
  const current = bestById.get(card.card_set_id);
  if (!current || qualityScore(card) < qualityScore(current)) {
    bestById.set(card.card_set_id, card);
  }
}

const leaders = [...bestById.values()]
  .map(toLeader)
  .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

const payload = {
  generatedAt: new Date().toISOString(),
  source:
    'optcgapi.com + Bandai official reveals (card data) + limitlesstcg CDN & bundled local art',
  count: leaders.length,
  leaders,
};

await Bun.write('src/data/leaders.json', `${JSON.stringify(payload, null, 2)}\n`);

console.log(`Wrote ${leaders.length} leaders to src/data/leaders.json`);
