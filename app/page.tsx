'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ItemDraft, MotivationItem } from '../types';
import Header from '../components/Header';
import MotivationCard from '../components/MotivationCard';
import AddItemForm from '../components/AddItemForm';
import AllItemsList from '../components/AllItemsList';
import { useAuth } from '../components/AuthProvider';
import { useToast } from '../components/ToastProvider';
import {
  collectAllTags,
  computeInitialScore,
  computeUpdatedScore,
  DISLIKE_DELTA,
  LIKE_DELTA,
  markItemSeen,
  normalizeTags,
  pickNextWeightedItem,
  type SeenHistoryMap,
} from '../lib/motivation';
import {
  bulkInsertRemoteItems,
  clearLocalItems,
  deleteRemoteItem,
  fetchRemoteItems,
  generateLocalId,
  insertRemoteItem,
  readLocalItems,
  readSeenHistory,
  updateRemoteItem,
  updateRemoteItemScore,
  writeLocalItems,
  writeSeenHistory,
} from '../lib/itemsRepository';

const HomePage: React.FC = () => {
  const { userId, isAuthLoading } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<MotivationItem[]>([]);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);

  const [isListVisible, setListVisible] = useState(false);
  const [isAddFormVisible, setAddFormVisible] = useState(false);
  const [editingItem, setEditingItem] = useState<MotivationItem | null>(null);

  const [pendingLocalItems, setPendingLocalItems] = useState<MotivationItem[]>([]);
  const [isMigratingLocal, setIsMigratingLocal] = useState(false);

  const seenHistoryRef = useRef<SeenHistoryMap>({});

  const recordItemSeen = useCallback((itemId: string, minTimestamp = 0) => {
    const timestamp = Math.max(Date.now(), minTimestamp);
    const updated = markItemSeen(seenHistoryRef.current, itemId, timestamp);
    seenHistoryRef.current = updated;
    writeSeenHistory(updated);
  }, []);

  // Load items whenever auth finishes resolving or userId changes
  useEffect(() => {
    if (isAuthLoading) return;

    let active = true;

    const load = async () => {
      const persistedSeen = readSeenHistory();
      seenHistoryRef.current = persistedSeen;

      if (!userId) {
        const local = readLocalItems();
        if (!active) return;
        setItems(local);
        setLoadError(null);
        setPendingLocalItems([]);
        setActiveTag(null);
        const first = pickNextWeightedItem(local, { seenHistory: persistedSeen });
        setCurrentItemId(first?.id ?? null);
        if (first) recordItemSeen(first.id);
        setIsDataLoaded(true);
        return;
      }

      setIsDataLoaded(false);
      setLoadError(null);

      try {
        const remote = await fetchRemoteItems(userId);
        if (!active) return;

        setItems(remote);
        setActiveTag(null);
        const first = pickNextWeightedItem(remote, { seenHistory: persistedSeen });
        setCurrentItemId(first?.id ?? null);
        if (first) recordItemSeen(first.id);

        const localDrafts = readLocalItems();
        setPendingLocalItems(localDrafts);
      } catch (err) {
        if (!active) return;
        const message = err instanceof Error ? err.message : 'Failed to load your items.';
        setLoadError(message);
      } finally {
        if (active) setIsDataLoaded(true);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [userId, isAuthLoading, reloadNonce, recordItemSeen]);

  const allTags = useMemo(() => collectAllTags(items), [items]);

  // Keep activeTag valid if all items with that tag were deleted or edited
  const effectiveActiveTag = useMemo(() => {
    if (!activeTag) return null;
    return allTags.some((tag) => tag.toLowerCase() === activeTag.toLowerCase()) ? activeTag : null;
  }, [activeTag, allTags]);

  const deckItems = useMemo(() => {
    if (!effectiveActiveTag) return items;
    const target = effectiveActiveTag.toLowerCase();
    return items.filter((item) => (item.tags ?? []).some((t) => t.toLowerCase() === target));
  }, [items, effectiveActiveTag]);

  const currentItem = useMemo(() => {
    if (deckItems.length === 0) return null;
    if (currentItemId) {
      const match = deckItems.find((item) => item.id === currentItemId);
      if (match) return match;
    }
    return deckItems[0];
  }, [deckItems, currentItemId]);

  const advanceDeck = useCallback(
    (pool: MotivationItem[], excludeId?: string | null) => {
      if (pool.length === 0) {
        setCurrentItemId(null);
        return;
      }
      if (excludeId && !seenHistoryRef.current[excludeId]) {
        recordItemSeen(excludeId);
      }
      const next = pickNextWeightedItem(pool, {
        currentId: excludeId ?? null,
        seenHistory: seenHistoryRef.current,
      });
      setCurrentItemId(next?.id ?? null);
      if (next) {
        const prevTs = excludeId ? (seenHistoryRef.current[excludeId] ?? 0) : 0;
        recordItemSeen(next.id, prevTs + 1);
      }
    },
    [recordItemSeen]
  );

  const handleSelectTagFilter = useCallback(
    (tag: string | null) => {
      setActiveTag(tag);
      const nextPool = tag
        ? items.filter((item) => (item.tags ?? []).some((t) => t.toLowerCase() === tag.toLowerCase()))
        : items;
      const next = pickNextWeightedItem(nextPool, {
        currentId: currentItem?.id ?? null,
        seenHistory: seenHistoryRef.current,
      });
      setCurrentItemId(next?.id ?? null);
      if (next) recordItemSeen(next.id);
    },
    [currentItem?.id, items, recordItemSeen]
  );

  const handleNext = useCallback(() => {
    if (!currentItem || deckItems.length <= 1) return;
    advanceDeck(deckItems, currentItem.id);
  }, [advanceDeck, currentItem, deckItems]);

  const handleVote = useCallback(
    async (delta: number) => {
      if (!currentItem) return;

      const targetId = currentItem.id;
      const previousScore = currentItem.score;
      const nextScore = computeUpdatedScore(previousScore, delta);

      const nextItems = items.map((item) =>
        item.id === targetId ? { ...item, score: nextScore } : item
      );
      setItems(nextItems);

      if (!userId) {
        writeLocalItems(nextItems);
      }

      const nextDeck = effectiveActiveTag
        ? nextItems.filter((item) =>
            (item.tags ?? []).some((t) => t.toLowerCase() === effectiveActiveTag.toLowerCase())
          )
        : nextItems;

      if (nextDeck.length > 1) {
        advanceDeck(nextDeck, targetId);
      }

      if (userId) {
        try {
          await updateRemoteItemScore(userId, targetId, nextScore);
        } catch (err) {
          // Rollback score on DB failure
          setItems((prev) =>
            prev.map((item) => (item.id === targetId ? { ...item, score: previousScore } : item))
          );
          showToast({
            message: err instanceof Error ? `Could not update score: ${err.message}` : 'Could not update score.',
            variant: 'error',
          });
        }
      }
    },
    [advanceDeck, currentItem, effectiveActiveTag, items, showToast, userId]
  );

  const handleLike = useCallback(() => {
    void handleVote(LIKE_DELTA);
  }, [handleVote]);

  const handleDislike = useCallback(() => {
    void handleVote(DISLIKE_DELTA);
  }, [handleVote]);

  const handleSaveItem = useCallback(
    async (draft: ItemDraft, editingId?: string) => {
      const cleanedTags = normalizeTags(draft.tags);
      const cleanedAuthor = draft.author?.trim() || undefined;
      const normalizedDraft: ItemDraft = {
        type: draft.type,
        content: draft.content,
        ...(cleanedAuthor ? { author: cleanedAuthor } : {}),
        ...(cleanedTags.length > 0 ? { tags: cleanedTags } : {}),
      };

      if (editingId) {
        if (userId) {
          const { item: updated, droppedExtendedFields } = await updateRemoteItem(
            userId,
            editingId,
            normalizedDraft
          );
          setItems((prev) => prev.map((i) => (i.id === editingId ? updated : i)));
          setCurrentItemId(updated.id);
          showToast({
            message: droppedExtendedFields
              ? 'Item updated (run supabase/schema.sql to persist author & tags).'
              : 'Item updated.',
            variant: 'success',
          });
        } else {
          const nextItems = items.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  type: normalizedDraft.type,
                  content: normalizedDraft.content,
                  author: normalizedDraft.author,
                  tags: normalizedDraft.tags,
                }
              : item
          );
          setItems(nextItems);
          writeLocalItems(nextItems);
          setCurrentItemId(editingId);
          showToast({ message: 'Item updated.', variant: 'success' });
        }
        setEditingItem(null);
        return;
      }

      const initialScore = computeInitialScore(items);

      if (userId) {
        const { item: created, droppedExtendedFields } = await insertRemoteItem(
          userId,
          normalizedDraft,
          initialScore
        );
        setItems((prev) => [created, ...prev]);
        setActiveTag(null);
        setCurrentItemId(created.id);
        recordItemSeen(created.id);
        showToast({
          message: droppedExtendedFields
            ? 'Item saved (run supabase/schema.sql to persist author & tags).'
            : 'Added to your vault!',
          variant: 'success',
        });
      } else {
        const created: MotivationItem = {
          id: generateLocalId(),
          type: normalizedDraft.type,
          content: normalizedDraft.content,
          ...(normalizedDraft.author ? { author: normalizedDraft.author } : {}),
          ...(normalizedDraft.tags && normalizedDraft.tags.length > 0
            ? { tags: normalizedDraft.tags }
            : {}),
          score: initialScore,
          createdAt: Date.now(),
        };
        const nextItems = [created, ...items];
        setItems(nextItems);
        writeLocalItems(nextItems);
        setActiveTag(null);
        setCurrentItemId(created.id);
        recordItemSeen(created.id);
        showToast({ message: 'Added to your local vault!', variant: 'success' });
      }
    },
    [items, recordItemSeen, showToast, userId]
  );

  const handleDeleteItem = useCallback(
    async (deletedItem: MotivationItem) => {
      const nextItems = items.filter((item) => item.id !== deletedItem.id);
      setItems(nextItems);

      if (!userId) {
        writeLocalItems(nextItems);
      }

      if (currentItem?.id === deletedItem.id) {
        const nextDeck = effectiveActiveTag
          ? nextItems.filter((item) =>
              (item.tags ?? []).some((t) => t.toLowerCase() === effectiveActiveTag.toLowerCase())
            )
          : nextItems;
        advanceDeck(nextDeck);
      }

      const restoreItem = async () => {
        if (userId) {
          try {
            const { item: recreated } = await insertRemoteItem(
              userId,
              {
                type: deletedItem.type,
                content: deletedItem.content,
                author: deletedItem.author,
                tags: deletedItem.tags,
              },
              deletedItem.score
            );
            setItems((prev) => [recreated, ...prev]);
            setCurrentItemId(recreated.id);
            showToast({ message: 'Item restored.', variant: 'success' });
          } catch (err) {
            showToast({
              message: err instanceof Error ? `Could not restore item: ${err.message}` : 'Could not restore item.',
              variant: 'error',
            });
          }
        } else {
          setItems((prev) => {
            const restored = [deletedItem, ...prev];
            writeLocalItems(restored);
            return restored;
          });
          setCurrentItemId(deletedItem.id);
          showToast({ message: 'Item restored.', variant: 'success' });
        }
      };

      if (userId) {
        try {
          await deleteRemoteItem(userId, deletedItem.id);
          showToast({
            message: 'Item deleted.',
            variant: 'info',
            actionLabel: 'Undo',
            onAction: restoreItem,
          });
        } catch (err) {
          // Rollback if delete failed remotely
          setItems((prev) => [deletedItem, ...prev]);
          showToast({
            message: err instanceof Error ? `Could not delete item: ${err.message}` : 'Could not delete item.',
            variant: 'error',
          });
        }
      } else {
        showToast({
          message: 'Item deleted.',
          variant: 'info',
          actionLabel: 'Undo',
          onAction: restoreItem,
        });
      }
    },
    [advanceDeck, currentItem, effectiveActiveTag, items, showToast, userId]
  );

  const handleImportItems = useCallback(
    async (imported: MotivationItem[], skipped: number) => {
      if (userId) {
        const inserted = await bulkInsertRemoteItems(userId, imported);
        setItems((prev) => [...inserted, ...prev]);
        if (!currentItemId && inserted[0]) {
          setCurrentItemId(inserted[0].id);
        }
      } else {
        const nextItems = [...imported, ...items];
        setItems(nextItems);
        writeLocalItems(nextItems);
        if (!currentItemId && imported[0]) {
          setCurrentItemId(imported[0].id);
        }
      }

      const skippedNote = skipped > 0 ? ` (${skipped} invalid skipped)` : '';
      showToast({
        message: `Imported ${imported.length} item${imported.length === 1 ? '' : 's'}${skippedNote}.`,
        variant: 'success',
      });
    },
    [currentItemId, items, showToast, userId]
  );

  const handleMigrateLocalItems = async () => {
    if (!userId || pendingLocalItems.length === 0) return;
    setIsMigratingLocal(true);
    try {
      const inserted = await bulkInsertRemoteItems(userId, pendingLocalItems);
      clearLocalItems();
      setPendingLocalItems([]);
      setItems((prev) => [...inserted, ...prev]);
      if (!currentItemId && inserted[0]) {
        setCurrentItemId(inserted[0].id);
      }
      showToast({
        message: `Imported ${inserted.length} local item${inserted.length === 1 ? '' : 's'} into your account!`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        message: err instanceof Error ? `Migration failed: ${err.message}` : 'Could not import local items.',
        variant: 'error',
      });
    } finally {
      setIsMigratingLocal(false);
    }
  };

  // Global keyboard shortcuts when no modal is open
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isAddFormVisible || isListVisible) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;
      if (
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        setEditingItem(null);
        setAddFormVisible(true);
        return;
      }

      if (!currentItem) return;

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        handleLike();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleDislike();
      } else if (event.key === ' ' && tagName !== 'BUTTON' && tagName !== 'A') {
        event.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentItem, handleDislike, handleLike, handleNext, isAddFormVisible, isListVisible]);

  const openAddModal = () => {
    setEditingItem(null);
    setAddFormVisible(true);
  };

  const openEditModal = (item: MotivationItem) => {
    setEditingItem(item);
    setAddFormVisible(true);
  };

  const closeAddModal = () => {
    setAddFormVisible(false);
    setEditingItem(null);
  };

  return (
    <div className="min-h-screen p-4 sm:p-6 lg:p-8 flex flex-col items-center">
      <Header />

      {userId && pendingLocalItems.length > 0 && (
        <div className="w-full max-w-2xl mb-5 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
          <p className="text-sm text-zinc-700 dark:text-zinc-200">
            You have <span className="font-semibold">{pendingLocalItems.length}</span>{' '}
            item{pendingLocalItems.length === 1 ? '' : 's'} saved locally on this device.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isMigratingLocal}
              onClick={handleMigrateLocalItems}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isMigratingLocal ? 'Importing…' : 'Import to Account'}
            </button>
            <button
              type="button"
              disabled={isMigratingLocal}
              onClick={() => setPendingLocalItems([])}
              className="px-2.5 py-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {isDataLoaded && allTags.length > 0 && (
        <div
          className="w-full max-w-2xl mb-4 flex items-center justify-center gap-1.5 flex-wrap"
          role="group"
          aria-label="Filter deck by tag"
        >
          <button
            type="button"
            onClick={() => handleSelectTagFilter(null)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              effectiveActiveTag === null
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            All ({items.length})
          </button>
          {allTags.map((tag) => {
            const isSelected = effectiveActiveTag?.toLowerCase() === tag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleSelectTagFilter(isSelected ? null : tag)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}

      <main className="w-full max-w-2xl mx-auto flex-grow flex flex-col items-center justify-center">
        {!isDataLoaded ? (
          <div
            aria-label="Loading your motivation vault"
            className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-lg p-6 flex flex-col items-center gap-6 animate-pulse"
          >
            <div className="w-full flex justify-between">
              <div className="h-5 w-16 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-5 w-20 rounded-full bg-zinc-200 dark:bg-zinc-800" />
            </div>
            <div className="w-full min-h-[210px] flex flex-col items-center justify-center gap-3">
              <div className="h-6 w-3/4 rounded-md bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-6 w-1/2 rounded-md bg-zinc-200 dark:bg-zinc-800" />
            </div>
            <div className="flex items-center gap-4">
              <div className="h-14 w-14 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-11 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800" />
              <div className="h-14 w-14 rounded-full bg-zinc-200 dark:bg-zinc-800" />
            </div>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="w-full text-center p-8 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-red-200 dark:border-red-900/70"
          >
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Couldn&apos;t load your vault
            </h2>
            <p className="text-sm text-red-600 dark:text-red-400 mb-4">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="px-4 py-2 text-sm font-medium bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-lg hover:bg-zinc-700 dark:hover:bg-zinc-300 transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : currentItem ? (
          <MotivationCard
            key={currentItem.id}
            item={currentItem}
            onLike={handleLike}
            onDislike={handleDislike}
            onNext={handleNext}
            onEdit={openEditModal}
            onSelectTag={(tag) => handleSelectTagFilter(tag)}
            canSkip={deckItems.length > 1}
          />
        ) : (
          <div className="w-full text-center p-8 sm:p-10 bg-white dark:bg-zinc-900 rounded-2xl shadow-sm border border-zinc-200 dark:border-zinc-800 animate-fade-in">
            <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100 mb-2">
              Welcome to Self Fuel!
            </h2>
            <p className="text-zinc-600 dark:text-zinc-400 text-sm sm:text-base max-w-md mx-auto">
              Add a quote, image, or video to start building your personal vault of motivation.
              Items you like will surface more often.
            </p>
          </div>
        )}
      </main>

      <section className="w-full max-w-2xl mx-auto mt-8 text-center flex flex-col items-center gap-3.5">
        <button
          type="button"
          onClick={openAddModal}
          className="px-7 py-3 bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-full font-semibold text-white dark:text-zinc-900 transition-all duration-200 flex items-center justify-center gap-2 shadow-lg hover:scale-[1.03] active:scale-[0.98] cursor-pointer"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Add New Inspiration
        </button>

        <button
          type="button"
          onClick={() => setListVisible(true)}
          className="text-sm text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors underline underline-offset-4 cursor-pointer"
        >
          View All {items.length} {items.length === 1 ? 'Item' : 'Items'}
        </button>
      </section>

      <AddItemForm
        isOpen={isAddFormVisible}
        onClose={closeAddModal}
        onSaveItem={handleSaveItem}
        editingItem={editingItem}
        existingTags={allTags}
        userId={userId}
      />

      <AllItemsList
        isOpen={isListVisible}
        onClose={() => setListVisible(false)}
        items={items}
        activeItemId={currentItem?.id ?? null}
        onSelectItem={(id) => {
          setActiveTag(null);
          setCurrentItemId(id);
          recordItemSeen(id);
        }}
        onEditItem={openEditModal}
        onDeleteItem={handleDeleteItem}
        onImportItems={handleImportItems}
      />
    </div>
  );
};

export default HomePage;
