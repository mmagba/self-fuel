import { describe, expect, it } from 'vitest';
import { ItemType, type MotivationItem } from '../../types';
import {
  exportItemsToJson,
  parseImportedItemsJson,
  sanitizeItemCandidate,
} from '../itemsRepository';

describe('itemsRepository sanitization and backup serialization', () => {
  it('sanitizes valid candidates and rejects malformed or unsafe entries', () => {
    const valid = sanitizeItemCandidate({
      id: 'abc',
      type: ItemType.Quote,
      content: '  Small steps every day.  ',
      author: '  Unknown  ',
      tags: ['#habits', 'Habits', 'daily'],
      score: 999,
      createdAt: 1700000000000,
    });

    expect(valid).toEqual({
      id: 'abc',
      type: ItemType.Quote,
      content: 'Small steps every day.',
      author: 'Unknown',
      tags: ['habits', 'daily'],
      score: 100,
      createdAt: 1700000000000,
    });

    expect(sanitizeItemCandidate({ type: ItemType.Video, content: 'javascript:alert(1)' })).toBeNull();
    expect(sanitizeItemCandidate({ type: 'unknown', content: 'hello' })).toBeNull();
    expect(sanitizeItemCandidate(null)).toBeNull();
  });

  it('round-trips exported JSON and skips invalid imported rows', () => {
    const source: MotivationItem[] = [
      {
        id: 'orig-1',
        type: ItemType.Quote,
        content: 'Do the work.',
        author: 'Steven Pressfield',
        tags: ['focus'],
        score: 35,
        createdAt: 1700000000000,
      },
    ];

    const json = exportItemsToJson(source);
    const parsed = parseImportedItemsJson(json);

    expect(parsed.error).toBeUndefined();
    expect(parsed.skipped).toBe(0);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].content).toBe('Do the work.');
    expect(parsed.items[0].author).toBe('Steven Pressfield');
    expect(parsed.items[0].tags).toEqual(['focus']);
    expect(parsed.items[0].score).toBe(35);

    const mixed = parseImportedItemsJson(
      JSON.stringify([
        { type: 'quote', content: 'Valid quote', score: 25 },
        { type: 'image', content: 'javascript:alert(1)', score: 20 },
      ])
    );
    expect(mixed.items).toHaveLength(1);
    expect(mixed.skipped).toBe(1);
  });

  it('returns an error message for invalid JSON', () => {
    const res = parseImportedItemsJson('{not-valid-json');
    expect(res.error).toBeTruthy();
    expect(res.items).toEqual([]);
  });
});
