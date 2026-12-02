'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ItemType, type MotivationItem, type SortOption } from '../types';
import { collectAllTags, filterAndSortItems } from '../lib/motivation';
import { exportItemsToJson, parseImportedItemsJson } from '../lib/itemsRepository';
import { getYouTubeThumbnailUrl, isValidImageSource } from '../lib/urlValidation';

interface AllItemsListProps {
  isOpen: boolean;
  onClose: () => void;
  items: MotivationItem[];
  activeItemId: string | null;
  onSelectItem: (id: string) => void;
  onEditItem: (item: MotivationItem) => void;
  onDeleteItem: (item: MotivationItem) => void;
  onImportItems: (items: MotivationItem[], skipped: number) => Promise<void>;
}

const ItemTypeIcon: React.FC<{ type: ItemType }> = ({ type }) => {
  const iconClass = 'text-zinc-500 dark:text-zinc-400 shrink-0';
  switch (type) {
    case ItemType.Quote:
      return (
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
          <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 2v7c0 7 4 8 7 8z" />
          <path d="M14 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2h-4c-1.25 0-2 .75-2 2v7c0 7 4 8 7 8z" />
        </svg>
      );
    case ItemType.Image:
      return (
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      );
    case ItemType.Video:
      return (
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
          <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z" />
          <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
        </svg>
      );
    default:
      return null;
  }
};

const ItemThumbnail: React.FC<{ item: MotivationItem }> = ({ item }) => {
  const [failed, setFailed] = useState(false);

  const thumbUrl =
    item.type === ItemType.Image && isValidImageSource(item.content)
      ? item.content
      : item.type === ItemType.Video
        ? getYouTubeThumbnailUrl(item.content)
        : null;

  if (thumbUrl && !failed) {
    return (
      <div className="w-11 h-11 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumbUrl}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="w-11 h-11 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
      <ItemTypeIcon type={item.type} />
    </div>
  );
};

const AllItemsListModal: React.FC<Omit<AllItemsListProps, 'isOpen'>> = ({
  onClose,
  items,
  activeItemId,
  onSelectItem,
  onEditItem,
  onDeleteItem,
  onImportItems,
}) => {
  const titleId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<ItemType | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [importError, setImportError] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const availableTags = useMemo(() => collectAllTags(items), [items]);

  const filteredItems = useMemo(
    () =>
      filterAndSortItems(items, {
        query,
        type: typeFilter,
        tag: tagFilter || null,
        sortBy,
      }),
    [items, query, typeFilter, tagFilter, sortBy]
  );

  const handleExport = () => {
    const json = exportItemsToJson(items);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `self-fuel-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setIsImporting(true);
    try {
      const text = await file.text();
      const parsed = parseImportedItemsJson(text);
      if (parsed.error) {
        setImportError(parsed.error);
        return;
      }
      if (parsed.items.length === 0) {
        setImportError('No valid items were found in that file.');
        return;
      }
      await onImportItems(parsed.items, parsed.skipped);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import items.');
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              All Items ({items.length})
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click any item to view it now, or edit and organize your vault.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex flex-col gap-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search quotes, authors, tags, or URLs…"
              aria-label="Search items"
              className="flex-1 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort items"
              className="bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-zinc-800 dark:text-zinc-200 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="score-desc">Highest score</option>
              <option value="score-asc">Lowest score</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { value: 'all', label: 'All' },
                  { value: ItemType.Quote, label: 'Quotes' },
                  { value: ItemType.Image, label: 'Images' },
                  { value: ItemType.Video, label: 'Videos' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setTypeFilter(option.value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    typeFilter === option.value
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'bg-zinc-200/70 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {availableTags.length > 0 && (
              <select
                value={tagFilter}
                onChange={(e) => setTagFilter(e.target.value)}
                aria-label="Filter by tag"
                className="bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-zinc-700 dark:text-zinc-200 focus:outline-none"
              >
                <option value="">All tags</option>
                {availableTags.map((tag) => (
                  <option key={tag} value={tag}>
                    #{tag}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="overflow-y-auto p-4 flex-1">
          {importError && (
            <p role="alert" className="mb-3 text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              {importError}
            </p>
          )}

          {filteredItems.length > 0 ? (
            <ul className="space-y-2.5">
              {filteredItems.map((item) => {
                const isActive = item.id === activeItemId;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-zinc-100 dark:bg-zinc-800/90 border-zinc-400 dark:border-zinc-600'
                        : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200/80 dark:border-zinc-800 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectItem(item.id);
                        onClose();
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <ItemThumbnail item={item} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-zinc-800 dark:text-zinc-100">
                          {item.content}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          {item.author && (
                            <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-[160px]">
                              — {item.author}
                            </span>
                          )}
                          {(item.tags ?? []).map((tag) => (
                            <span
                              key={tag}
                              className="text-[11px] text-zinc-500 dark:text-zinc-400 bg-zinc-200/70 dark:bg-zinc-700/70 px-1.5 py-0.5 rounded-md"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-200/80 dark:bg-zinc-700 px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">
                        Score: {item.score}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditItem(item);
                        }}
                        className="shrink-0 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 p-1.5 rounded-lg hover:bg-zinc-200/70 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                        aria-label="Edit item"
                        title="Edit item"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item)}
                        className="shrink-0 text-red-500 hover:text-red-600 dark:hover:text-red-400 p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                        aria-label="Delete item"
                        title="Delete item"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          <line x1="10" y1="11" x2="10" y2="17" />
                          <line x1="14" y1="11" x2="14" y2="17" />
                        </svg>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-center text-zinc-500 dark:text-zinc-400 py-10 text-sm">
              {items.length === 0
                ? 'No items have been added yet.'
                : 'No items match your current search or filters.'}
            </p>
          )}
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Showing {filteredItems.length} of {items.length}
          </span>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => handleImportFile(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              disabled={isImporting}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isImporting ? 'Importing…' : 'Import JSON'}
            </button>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={handleExport}
              className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Export JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const AllItemsList: React.FC<AllItemsListProps> = ({ isOpen, ...props }) => {
  if (!isOpen) return null;
  return <AllItemsListModal {...props} />;
};

export default AllItemsList;
