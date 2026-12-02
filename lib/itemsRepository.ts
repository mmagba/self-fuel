import { ItemType, type ItemDraft, type MotivationItem } from '../types';
import { clampScore, normalizeTags, type SeenHistoryMap } from './motivation';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { validateItemDraft } from './urlValidation';

export const LOCAL_STORAGE_KEY = 'motivationItems';
export const SEEN_HISTORY_STORAGE_KEY = 'self-fuel-seen-history';
const MAX_STORED_SEEN_ENTRIES = 500;

const BASE_COLUMNS = 'id, type, content, score, created_at';
const EXTENDED_COLUMNS = 'id, type, content, author, tags, score, created_at';

let supportsExtendedColumns: boolean | null = null;

interface RawDbRow {
  id: string;
  type: string;
  content: string;
  author?: string | null;
  tags?: string[] | null;
  score: number;
  created_at: string;
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42703' || error.code === 'PGRST204') return true;
  const msg = (error.message ?? '').toLowerCase();
  return msg.includes('column') && (msg.includes('author') || msg.includes('tags'));
}

function isItemType(value: unknown): value is ItemType {
  return value === ItemType.Quote || value === ItemType.Image || value === ItemType.Video;
}

function mapDbRowToItem(row: RawDbRow): MotivationItem {
  const tags = normalizeTags(row.tags ?? undefined);
  const author = row.author?.trim() || undefined;
  return {
    id: String(row.id),
    type: isItemType(row.type) ? row.type : ItemType.Quote,
    content: String(row.content),
    ...(author ? { author } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    score: clampScore(Number(row.score)),
    createdAt: Number.isNaN(new Date(row.created_at).getTime())
      ? Date.now()
      : new Date(row.created_at).getTime(),
  };
}

export function sanitizeItemCandidate(raw: unknown): MotivationItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Record<string, unknown>;

  if (!isItemType(candidate.type) || typeof candidate.content !== 'string') {
    return null;
  }

  const author = typeof candidate.author === 'string' ? candidate.author.trim() : undefined;
  const tags = Array.isArray(candidate.tags)
    ? normalizeTags(candidate.tags.filter((t): t is string => typeof t === 'string'))
    : typeof candidate.tags === 'string'
      ? normalizeTags(candidate.tags)
      : [];

  const validation = validateItemDraft({
    type: candidate.type,
    content: candidate.content,
    author,
    tags,
  });
  if (!validation.valid) return null;

  const id =
    typeof candidate.id === 'string' && candidate.id.trim()
      ? candidate.id.trim()
      : generateLocalId();

  const createdAt =
    typeof candidate.createdAt === 'number' && Number.isFinite(candidate.createdAt)
      ? candidate.createdAt
      : Date.now();

  const score =
    typeof candidate.score === 'number' ? clampScore(candidate.score) : clampScore(20);

  return {
    id,
    type: candidate.type,
    content: validation.normalizedContent,
    ...(author ? { author } : {}),
    ...(tags.length > 0 ? { tags } : {}),
    score,
    createdAt,
  };
}

export function generateLocalId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function readLocalItems(): MotivationItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeItemCandidate)
      .filter((item): item is MotivationItem => item !== null);
  } catch (error) {
    console.error('Error loading items from localStorage:', error);
    return [];
  }
}

export function writeLocalItems(items: MotivationItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Error saving items to localStorage:', error);
  }
}

export function clearLocalItems(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch (error) {
    console.error('Error clearing localStorage items:', error);
  }
}

export function readSeenHistory(): SeenHistoryMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SEEN_HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

    const cleaned: SeenHistoryMap = {};
    for (const [id, ts] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        cleaned[id] = ts;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function writeSeenHistory(history: SeenHistoryMap): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(history);
    const trimmed =
      entries.length > MAX_STORED_SEEN_ENTRIES
        ? Object.fromEntries(
            entries
              .sort((a, b) => b[1] - a[1])
              .slice(0, MAX_STORED_SEEN_ENTRIES)
          )
        : history;
    window.localStorage.setItem(SEEN_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors for non-critical recency history
  }
}

export function exportItemsToJson(items: MotivationItem[]): string {
  const payload = {
    app: 'self-fuel',
    version: 1,
    exportedAt: new Date().toISOString(),
    items,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ImportParseResult {
  items: MotivationItem[];
  skipped: number;
  error?: string;
}

export function parseImportedItemsJson(rawJson: string): ImportParseResult {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;

    if (!list) {
      return {
        items: [],
        skipped: 0,
        error: 'Invalid backup file. Expected a JSON array or a Self Fuel export object.',
      };
    }

    const validItems: MotivationItem[] = [];
    let skipped = 0;
    for (const entry of list) {
      const sanitized = sanitizeItemCandidate(entry);
      if (sanitized) {
        validItems.push({ ...sanitized, id: generateLocalId() });
      } else {
        skipped += 1;
      }
    }

    return { items: validItems, skipped };
  } catch {
    return {
      items: [],
      skipped: 0,
      error: 'Could not parse JSON file. Please select a valid .json backup.',
    };
  }
}

export function getSupportsExtendedColumns(): boolean {
  return supportsExtendedColumns !== false;
}

export async function fetchRemoteItems(userId: string): Promise<MotivationItem[]> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }

  const columns = supportsExtendedColumns === false ? BASE_COLUMNS : EXTENDED_COLUMNS;
  const { data, error } = await supabase
    .from('items')
    .select(columns)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    if (columns === EXTENDED_COLUMNS && isMissingColumnError(error)) {
      supportsExtendedColumns = false;
      const fallback = await supabase
        .from('items')
        .select(BASE_COLUMNS)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (fallback.error) throw new Error(fallback.error.message);
      return ((fallback.data ?? []) as unknown as RawDbRow[]).map(mapDbRowToItem);
    }
    throw new Error(error.message);
  }

  if (columns === EXTENDED_COLUMNS) {
    supportsExtendedColumns = true;
  }
  return ((data ?? []) as unknown as RawDbRow[]).map(mapDbRowToItem);
}

export async function insertRemoteItem(
  userId: string,
  draft: ItemDraft,
  score: number
): Promise<{ item: MotivationItem; droppedExtendedFields: boolean }> {
  const normalizedTags = normalizeTags(draft.tags);
  const author = draft.author?.trim() || null;

  const basePayload = {
    user_id: userId,
    type: draft.type,
    content: draft.content,
    score: clampScore(score),
  };

  const extendedPayload = {
    ...basePayload,
    author,
    tags: normalizedTags,
  };

  if (supportsExtendedColumns !== false) {
    const { data, error } = await supabase
      .from('items')
      .insert(extendedPayload)
      .select(EXTENDED_COLUMNS)
      .single();

    if (!error && data) {
      supportsExtendedColumns = true;
      return {
        item: mapDbRowToItem(data as unknown as RawDbRow),
        droppedExtendedFields: false,
      };
    }

    if (!isMissingColumnError(error)) {
      throw new Error(error?.message ?? 'Failed to save item.');
    }
    supportsExtendedColumns = false;
  }

  const { data, error } = await supabase
    .from('items')
    .insert(basePayload)
    .select(BASE_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to save item.');
  }

  return {
    item: mapDbRowToItem(data as unknown as RawDbRow),
    droppedExtendedFields: Boolean(author || normalizedTags.length > 0),
  };
}

export async function bulkInsertRemoteItems(
  userId: string,
  items: MotivationItem[]
): Promise<MotivationItem[]> {
  if (items.length === 0) return [];

  const baseRows = items.map((item) => ({
    user_id: userId,
    type: item.type,
    content: item.content,
    score: clampScore(item.score),
  }));

  const extendedRows = items.map((item) => ({
    user_id: userId,
    type: item.type,
    content: item.content,
    author: item.author?.trim() || null,
    tags: normalizeTags(item.tags),
    score: clampScore(item.score),
  }));

  if (supportsExtendedColumns !== false) {
    const { data, error } = await supabase
      .from('items')
      .insert(extendedRows)
      .select(EXTENDED_COLUMNS);

    if (!error && data) {
      supportsExtendedColumns = true;
      return (data as unknown as RawDbRow[]).map(mapDbRowToItem);
    }

    if (!isMissingColumnError(error)) {
      throw new Error(error?.message ?? 'Failed to import items.');
    }
    supportsExtendedColumns = false;
  }

  const { data, error } = await supabase
    .from('items')
    .insert(baseRows)
    .select(BASE_COLUMNS);

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to import items.');
  }

  return (data as unknown as RawDbRow[]).map(mapDbRowToItem);
}

export async function updateRemoteItem(
  userId: string,
  itemId: string,
  draft: ItemDraft
): Promise<{ item: MotivationItem; droppedExtendedFields: boolean }> {
  const normalizedTags = normalizeTags(draft.tags);
  const author = draft.author?.trim() || null;

  const basePayload = {
    type: draft.type,
    content: draft.content,
  };

  const extendedPayload = {
    ...basePayload,
    author,
    tags: normalizedTags,
  };

  if (supportsExtendedColumns !== false) {
    const { data, error } = await supabase
      .from('items')
      .update(extendedPayload)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select(EXTENDED_COLUMNS)
      .single();

    if (!error && data) {
      supportsExtendedColumns = true;
      return {
        item: mapDbRowToItem(data as unknown as RawDbRow),
        droppedExtendedFields: false,
      };
    }

    if (!isMissingColumnError(error)) {
      throw new Error(error?.message ?? 'Failed to update item.');
    }
    supportsExtendedColumns = false;
  }

  const { data, error } = await supabase
    .from('items')
    .update(basePayload)
    .eq('id', itemId)
    .eq('user_id', userId)
    .select(BASE_COLUMNS)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update item.');
  }

  return {
    item: mapDbRowToItem(data as unknown as RawDbRow),
    droppedExtendedFields: Boolean(author || normalizedTags.length > 0),
  };
}

export async function updateRemoteItemScore(
  userId: string,
  itemId: string,
  score: number
): Promise<void> {
  const { error } = await supabase
    .from('items')
    .update({ score: clampScore(score) })
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteRemoteItem(userId: string, itemId: string): Promise<void> {
  const { error } = await supabase
    .from('items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
