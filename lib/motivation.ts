import { ItemType, type MotivationItem, type SortOption } from '../types';

export const MIN_SCORE = 1;
export const MAX_SCORE = 100;
export const DEFAULT_INITIAL_SCORE = 20;
export const LIKE_DELTA = 5;
export const DISLIKE_DELTA = -5;

/** Cards seen within this window are held back until all other cards have been shown. */
export const RECENT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
/** Cards not seen for 24h+ (or never seen) get the maximum freshness boost. */
export const STALE_BOOST_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Cap on how many recently-seen cards stay held back even after cooldown expires. */
export const MAX_ROTATION_HOLDBACK = 15;

export type SeenHistoryMap = Record<string, number>;

export interface PickNextOptions {
  currentId?: string | null;
  seenHistory?: SeenHistoryMap;
  now?: number;
  cooldownMs?: number;
  randomFn?: () => number;
}

export function clampScore(score: number): number {
  if (!Number.isFinite(score)) return DEFAULT_INITIAL_SCORE;
  return Math.max(MIN_SCORE, Math.min(MAX_SCORE, Math.round(score)));
}

/**
 * Computes a balanced initial score for a newly added item.
 * Uses the median of existing items (clamped to 10-60) so new items get a fair
 * start without inheriting runaway maximum scores.
 */
export function computeInitialScore(items: MotivationItem[]): number {
  if (items.length === 0) return DEFAULT_INITIAL_SCORE;

  const sortedScores = items.map((item) => clampScore(item.score)).sort((a, b) => a - b);
  const mid = Math.floor(sortedScores.length / 2);
  const median =
    sortedScores.length % 2 === 0
      ? Math.round((sortedScores[mid - 1] + sortedScores[mid]) / 2)
      : sortedScores[mid];

  return Math.max(10, Math.min(60, median));
}

export function computeUpdatedScore(currentScore: number, delta: number): number {
  return clampScore(clampScore(currentScore) + delta);
}

/**
 * Computes an item's effective sampling weight using a smooth sublinear score
 * curve (so top favorites surface more often without drowning out the vault)
 * combined with a freshness multiplier for unseen or stale cards.
 */
export function computeEffectiveWeight(
  item: MotivationItem,
  lastSeenAt: number | undefined,
  now: number
): number {
  const baseWeight = Math.pow(clampScore(item.score), 0.7);
  if (lastSeenAt === undefined) {
    return baseWeight * 1.4;
  }
  const elapsed = Math.max(0, now - lastSeenAt);
  const staleness = Math.min(1, elapsed / STALE_BOOST_WINDOW_MS);
  return baseWeight * (1 + 0.4 * staleness);
}

export function markItemSeen(
  seenHistory: SeenHistoryMap,
  itemId: string,
  now: number = Date.now()
): SeenHistoryMap {
  return {
    ...seenHistory,
    [itemId]: now,
  };
}

/**
 * Selects the next item using single-pass weighted random sampling while
 * strongly prioritizing cards the user hasn't seen recently:
 *
 * 1. Exclude cards seen within `cooldownMs` (default 15 min) AND the most
 *    recently seen portion of the deck so favorites can't loop in a 5-6 card cycle.
 * 2. If that pool is empty, relax to cards outside `cooldownMs`.
 * 3. If every card in the deck was seen within `cooldownMs`, sample only from
 *    the least-recently-seen ~40% of the deck (never the active card).
 */
export function pickNextWeightedItem(
  items: MotivationItem[],
  options: PickNextOptions = {}
): MotivationItem | null {
  if (items.length === 0) return null;
  if (items.length === 1) return items[0];

  const {
    currentId = null,
    seenHistory = {},
    now = Date.now(),
    cooldownMs = RECENT_COOLDOWN_MS,
    randomFn = Math.random,
  } = options;

  const nonCurrent = currentId ? items.filter((item) => item.id !== currentId) : items;
  const pool = nonCurrent.length > 0 ? nonCurrent : items;

  const isWithinCooldown = (item: MotivationItem): boolean => {
    const lastSeen = seenHistory[item.id];
    return lastSeen !== undefined && now - lastSeen < cooldownMs;
  };

  // Identify the most recently seen items in this deck to avoid short loops even after cooldown
  const rotationHoldbackCount = Math.min(
    MAX_ROTATION_HOLDBACK,
    Math.floor(items.length * 0.5)
  );
  const recentIdsByTime = new Set(
    items
      .filter((item) => seenHistory[item.id] !== undefined)
      .sort((a, b) => (seenHistory[b.id] ?? 0) - (seenHistory[a.id] ?? 0))
      .slice(0, rotationHoldbackCount)
      .map((item) => item.id)
  );

  // Tier 1: Outside cooldown AND not among the most recently seen slice
  let candidates = pool.filter(
    (item) => !isWithinCooldown(item) && !recentIdsByTime.has(item.id)
  );

  // Tier 2: Any card outside the cooldown window
  if (candidates.length === 0) {
    candidates = pool.filter((item) => !isWithinCooldown(item));
  }

  // Tier 3: Every card was seen recently — pick from the least-recently-seen ~40%
  if (candidates.length === 0) {
    const sortedOldestFirst = [...pool].sort(
      (a, b) => (seenHistory[a.id] ?? 0) - (seenHistory[b.id] ?? 0)
    );
    const oldestSliceSize = Math.max(1, Math.ceil(sortedOldestFirst.length * 0.4));
    candidates = sortedOldestFirst.slice(0, oldestSliceSize);
  }

  const weights = candidates.map((item) =>
    computeEffectiveWeight(item, seenHistory[item.id], now)
  );
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const roll = Math.min(Math.max(randomFn(), 0), 0.999999999) * totalWeight;

  let cumulative = 0;
  for (let i = 0; i < candidates.length; i += 1) {
    cumulative += weights[i];
    if (roll < cumulative) {
      return candidates[i];
    }
  }

  return candidates[candidates.length - 1];
}

export function normalizeTags(input: string | string[] | undefined): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(/[,\n]/);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of rawList) {
    const cleaned = entry
      .trim()
      .replace(/^#+/, '')
      .replace(/\s+/g, ' ')
      .slice(0, 24);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 8) break;
  }

  return result;
}

export function collectAllTags(items: MotivationItem[]): string[] {
  const counts = new Map<string, { label: string; count: number }>();

  for (const item of items) {
    for (const tag of item.tags ?? []) {
      const key = tag.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label: tag, count: 1 });
      }
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map((entry) => entry.label);
}

export interface FilterItemsOptions {
  query?: string;
  type?: ItemType | 'all';
  tag?: string | null;
  sortBy?: SortOption;
}

export function filterAndSortItems(
  items: MotivationItem[],
  options: FilterItemsOptions = {}
): MotivationItem[] {
  const { query = '', type = 'all', tag = null, sortBy = 'newest' } = options;
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTag = tag?.trim().toLowerCase() ?? null;

  const filtered = items.filter((item) => {
    if (type !== 'all' && item.type !== type) return false;

    if (normalizedTag) {
      const hasTag = (item.tags ?? []).some((t) => t.toLowerCase() === normalizedTag);
      if (!hasTag) return false;
    }

    if (normalizedQuery) {
      const haystack = [
        item.content,
        item.author ?? '',
        ...(item.tags ?? []),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (sortBy) {
      case 'score-desc':
        return b.score - a.score || b.createdAt - a.createdAt;
      case 'score-asc':
        return a.score - b.score || b.createdAt - a.createdAt;
      case 'newest':
      default:
        return b.createdAt - a.createdAt;
    }
  });
}
