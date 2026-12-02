import { describe, expect, it } from 'vitest';
import { ItemType, type MotivationItem } from '../../types';
import {
  clampScore,
  collectAllTags,
  computeEffectiveWeight,
  computeInitialScore,
  computeUpdatedScore,
  DEFAULT_INITIAL_SCORE,
  filterAndSortItems,
  markItemSeen,
  MAX_SCORE,
  MIN_SCORE,
  normalizeTags,
  pickNextWeightedItem,
  RECENT_COOLDOWN_MS,
  type SeenHistoryMap,
} from '../motivation';

function makeItem(overrides: Partial<MotivationItem> = {}): MotivationItem {
  return {
    id: 'item-1',
    type: ItemType.Quote,
    content: 'Keep going.',
    score: 20,
    createdAt: 1700000000000,
    ...overrides,
  };
}

describe('score math', () => {
  it('clamps scores into [MIN_SCORE, MAX_SCORE]', () => {
    expect(clampScore(-10)).toBe(MIN_SCORE);
    expect(clampScore(0)).toBe(MIN_SCORE);
    expect(clampScore(250)).toBe(MAX_SCORE);
    expect(clampScore(42.6)).toBe(43);
    expect(clampScore(Number.NaN)).toBe(DEFAULT_INITIAL_SCORE);
  });

  it('computes median-based initial score without inflating to runaway max', () => {
    expect(computeInitialScore([])).toBe(DEFAULT_INITIAL_SCORE);

    const items = [
      makeItem({ id: '1', score: 10 }),
      makeItem({ id: '2', score: 20 }),
      makeItem({ id: '3', score: 100 }),
    ];
    expect(computeInitialScore(items)).toBe(20);

    // Clamps extreme medians to [10, 60]
    expect(computeInitialScore([makeItem({ id: '1', score: 100 })])).toBe(60);
    expect(computeInitialScore([makeItem({ id: '1', score: 1 })])).toBe(10);
  });

  it('updates scores within bounds', () => {
    expect(computeUpdatedScore(98, 5)).toBe(100);
    expect(computeUpdatedScore(3, -5)).toBe(1);
    expect(computeUpdatedScore(20, 5)).toBe(25);
  });

  it('applies a smooth sublinear weight curve and boosts unseen/stale cards', () => {
    const now = 1_700_000_000_000;
    const item = makeItem({ score: 25 });
    const unseenWeight = computeEffectiveWeight(item, undefined, now);
    const justSeenWeight = computeEffectiveWeight(item, now, now);
    expect(unseenWeight).toBeGreaterThan(justSeenWeight);

    const highWeight = computeEffectiveWeight(makeItem({ score: 100 }), undefined, now);
    const lowWeight = computeEffectiveWeight(makeItem({ score: 10 }), undefined, now);
    // High score is still favored, but ratio is softer than raw 10:1
    expect(highWeight / lowWeight).toBeGreaterThan(3);
    expect(highWeight / lowWeight).toBeLessThan(6);
  });
});

describe('pickNextWeightedItem', () => {
  const baseNow = 1_700_000_000_000;

  it('returns null for empty list and the sole item for 1-element list', () => {
    expect(pickNextWeightedItem([])).toBeNull();
    const sole = makeItem({ id: 'only' });
    expect(pickNextWeightedItem([sole], { currentId: 'only' })).toEqual(sole);
  });

  it('never repeats the immediately active item when multiple items exist even with extreme score skew', () => {
    const skewed = [
      makeItem({ id: 'heavy', score: 100 }),
      makeItem({ id: 'light', score: 1 }),
    ];

    for (const roll of [0, 0.25, 0.5, 0.75, 0.9999]) {
      const picked = pickNextWeightedItem(skewed, {
        currentId: 'heavy',
        seenHistory: { heavy: baseNow },
        now: baseNow + 1000,
        randomFn: () => roll,
      });
      expect(picked?.id).toBe('light');
    }
  });

  it('rotates through every card in a vault before repeating cards seen minutes ago', () => {
    // 6 super-high-score favorites + 14 normal cards
    const items: MotivationItem[] = [
      ...Array.from({ length: 6 }, (_, i) =>
        makeItem({ id: `fav-${i}`, score: 100 })
      ),
      ...Array.from({ length: 14 }, (_, i) =>
        makeItem({ id: `card-${i}`, score: 15 })
      ),
    ];

    let history: SeenHistoryMap = {};
    let currentId: string | null = null;
    const shownOrder: string[] = [];

    // Draw all 20 cards within 5 minutes — every single card must appear once before any repeat!
    for (let step = 0; step < items.length; step += 1) {
      const now = baseNow + step * 10_000;
      const picked = pickNextWeightedItem(items, {
        currentId,
        seenHistory: history,
        now,
        randomFn: () => 0.05, // Even with low rolls favoring top items
      });
      expect(picked).not.toBeNull();
      shownOrder.push(picked!.id);
      history = markItemSeen(history, picked!.id, now);
      currentId = picked!.id;
    }

    expect(new Set(shownOrder).size).toBe(20);
  });

  it('holds back cards seen a few minutes ago even after page reload', () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      makeItem({ id: `item-${i}`, score: i < 5 ? 100 : 10 })
    );

    // First 5 high-score cards were seen 3 minutes ago
    const threeMinAgo = baseNow - 3 * 60 * 1000;
    const seenHistory: SeenHistoryMap = {
      'item-0': threeMinAgo,
      'item-1': threeMinAgo,
      'item-2': threeMinAgo,
      'item-3': threeMinAgo,
      'item-4': threeMinAgo,
    };

    for (const roll of [0, 0.2, 0.5, 0.8, 0.99]) {
      const picked = pickNextWeightedItem(items, {
        seenHistory,
        now: baseNow,
        randomFn: () => roll,
      });
      expect(['item-5', 'item-6', 'item-7', 'item-8', 'item-9']).toContain(picked?.id);
    }
  });

  it('falls back to the least-recently-seen slice once all cards are inside the cooldown window', () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      makeItem({ id: `item-${i}`, score: 20 })
    );

    // All 10 cards seen within the last 2 minutes; item-0..item-3 are oldest, item-9 is active
    const seenHistory: SeenHistoryMap = {};
    items.forEach((item, i) => {
      seenHistory[item.id] = baseNow - (10 - i) * 10_000;
    });

    for (const roll of [0, 0.3, 0.7, 0.99]) {
      const picked = pickNextWeightedItem(items, {
        currentId: 'item-9',
        seenHistory,
        now: baseNow,
        randomFn: () => roll,
      });
      // Oldest ~40% of 9 non-current cards = 4 oldest cards: item-0..item-3
      expect(['item-0', 'item-1', 'item-2', 'item-3']).toContain(picked?.id);
    }
  });

  it('weights selection proportionally by effective weight among fresh cards', () => {
    const items = [
      makeItem({ id: 'low', score: 1 }),
      makeItem({ id: 'high', score: 100 }),
    ];

    expect(
      pickNextWeightedItem(items, { now: baseNow, cooldownMs: RECENT_COOLDOWN_MS, randomFn: () => 0.01 })?.id
    ).toBe('low');
    expect(
      pickNextWeightedItem(items, { now: baseNow, cooldownMs: RECENT_COOLDOWN_MS, randomFn: () => 0.2 })?.id
    ).toBe('high');
  });
});

describe('tags and filtering', () => {
  it('normalizes, strips #, deduplicates case-insensitively, and caps tags', () => {
    expect(normalizeTags('#Focus, workout, FOCUS,  deep   work , ,')).toEqual([
      'Focus',
      'workout',
      'deep work',
    ]);
  });

  it('collects tags ordered by frequency then alphabetically', () => {
    const items = [
      makeItem({ id: '1', tags: ['Focus', 'Gym'] }),
      makeItem({ id: '2', tags: ['gym', 'Reset'] }),
    ];
    expect(collectAllTags(items)).toEqual(['Gym', 'Focus', 'Reset']);
  });

  it('filters by query, type, tag and sorts accurately', () => {
    const items = [
      makeItem({
        id: '1',
        type: ItemType.Quote,
        content: 'Discipline equals freedom',
        author: 'Jocko',
        tags: ['Focus'],
        score: 30,
        createdAt: 100,
      }),
      makeItem({
        id: '2',
        type: ItemType.Image,
        content: 'https://example.com/mountain.jpg',
        tags: ['Gym'],
        score: 80,
        createdAt: 300,
      }),
      makeItem({
        id: '3',
        type: ItemType.Quote,
        content: 'Stay hungry',
        tags: ['Focus'],
        score: 10,
        createdAt: 200,
      }),
    ];

    expect(filterAndSortItems(items, { query: 'jocko' }).map((i) => i.id)).toEqual(['1']);
    expect(filterAndSortItems(items, { type: ItemType.Image }).map((i) => i.id)).toEqual(['2']);
    expect(filterAndSortItems(items, { tag: 'focus', sortBy: 'score-desc' }).map((i) => i.id)).toEqual([
      '1',
      '3',
    ]);
    expect(filterAndSortItems(items, { sortBy: 'score-asc' }).map((i) => i.id)).toEqual([
      '3',
      '1',
      '2',
    ]);
    expect(filterAndSortItems(items, { sortBy: 'newest' }).map((i) => i.id)).toEqual([
      '2',
      '3',
      '1',
    ]);
  });
});
