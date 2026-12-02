'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ItemType, type ItemDraft, type MotivationItem } from '../types';
import { normalizeTags } from '../lib/motivation';
import {
  getYouTubeEmbedUrl,
  isValidImageSource,
  validateItemDraft,
} from '../lib/urlValidation';
import { uploadMotivationImage } from '../lib/imageUpload';

interface AddItemFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveItem: (draft: ItemDraft, editingId?: string) => Promise<void>;
  editingItem?: MotivationItem | null;
  existingTags?: string[];
  userId: string | null;
}

const PLACEHOLDER_TEXT: Record<ItemType, string> = {
  [ItemType.Quote]: 'Enter a motivational quote…',
  [ItemType.Image]: 'Paste an image URL (https://…) or upload an image below',
  [ItemType.Video]: 'Paste a YouTube link (watch, shorts, youtu.be) or video URL…',
};

const CONTENT_LABELS: Record<ItemType, string> = {
  [ItemType.Quote]: 'Quote',
  [ItemType.Image]: 'Image URL',
  [ItemType.Video]: 'Video URL',
};

interface ModalFormBodyProps {
  onClose: () => void;
  onSaveItem: (draft: ItemDraft, editingId?: string) => Promise<void>;
  editingItem?: MotivationItem | null;
  existingTags: string[];
  userId: string | null;
}

const ModalFormBody: React.FC<ModalFormBodyProps> = ({
  onClose,
  onSaveItem,
  editingItem,
  existingTags,
  userId,
}) => {
  const titleId = useId();
  const contentId = useId();
  const authorId = useId();
  const tagsId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLTextAreaElement>(null);

  const [type, setType] = useState<ItemType>(editingItem?.type ?? ItemType.Quote);
  const [content, setContent] = useState(editingItem?.content ?? '');
  const [author, setAuthor] = useState(editingItem?.author ?? '');
  const [tagsText, setTagsText] = useState((editingItem?.tags ?? []).join(', '));
  const [error, setError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewImgFailedSrc, setPreviewImgFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    contentRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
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
  }, [onClose, isSubmitting]);

  const parsedTags = normalizeTags(tagsText);

  const toggleSuggestedTag = (tag: string) => {
    const exists = parsedTags.some((t) => t.toLowerCase() === tag.toLowerCase());
    const next = exists
      ? parsedTags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...parsedTags, tag];
    setTagsText(next.join(', '));
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setUploadNotice(null);
    setIsUploading(true);
    try {
      const result = await uploadMotivationImage(file, userId);
      setContent(result.url);
      setPreviewImgFailedSrc(null);
      if (result.notice) {
        setUploadNotice(result.notice);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploading) return;

    const draft: ItemDraft = {
      type,
      content,
      author: type === ItemType.Quote ? author.trim() || undefined : undefined,
      tags: parsedTags,
    };

    const validation = validateItemDraft(draft);
    if (!validation.valid) {
      setError(validation.error ?? 'Please check your input.');
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await onSaveItem(
        {
          ...draft,
          content: validation.normalizedContent,
        },
        editingItem?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const trimmedContent = content.trim();
  const previewYouTubeUrl =
    type === ItemType.Video ? getYouTubeEmbedUrl(trimmedContent, { autoplay: false, loop: false }) : null;
  const canPreviewImage =
    type === ItemType.Image &&
    isValidImageSource(trimmedContent) &&
    previewImgFailedSrc !== trimmedContent;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex justify-between items-center">
          <h2 id={titleId} className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {editingItem ? 'Edit Inspiration' : 'Add New Inspiration'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4 overflow-y-auto">
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">
              Type
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Inspiration type">
              {[
                { value: ItemType.Quote, label: 'Quote' },
                { value: ItemType.Image, label: 'Image' },
                { value: ItemType.Video, label: 'Video' },
              ].map((option) => {
                const active = type === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      setType(option.value);
                      setError(null);
                      setUploadNotice(null);
                    }}
                    className={`rounded-lg px-3 py-2 text-sm font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 dark:border-zinc-100'
                        : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100 dark:bg-zinc-800/60 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor={contentId}
              className="block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-1.5"
            >
              {CONTENT_LABELS[type]}
            </label>
            <textarea
              ref={contentRef}
              id={contentId}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                if (error) setError(null);
              }}
              placeholder={PLACEHOLDER_TEXT[type]}
              rows={type === ItemType.Quote ? 4 : 2}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none"
            />
          </div>

          {type === ItemType.Image && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 hover:bg-zinc-100 dark:hover:bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span>{isUploading ? 'Processing image…' : 'Upload image from device'}</span>
                </button>
                <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                  PNG, JPG, WebP, GIF
                </span>
              </div>
              {uploadNotice && (
                <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                  {uploadNotice}
                </p>
              )}
            </div>
          )}

          {type === ItemType.Quote && (
            <div>
              <label
                htmlFor={authorId}
                className="block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Author / Source <span className="font-normal normal-case">(optional)</span>
              </label>
              <input
                id={authorId}
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="e.g. Marcus Aurelius"
                maxLength={120}
                className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor={tagsId}
              className="block text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-1.5"
            >
              Tags / Moods <span className="font-normal normal-case">(optional, comma-separated)</span>
            </label>
            <input
              id={tagsId}
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g. focus, workout, tough-day"
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-lg px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-300 focus:outline-none"
            />
            {existingTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {existingTags.slice(0, 8).map((tag) => {
                  const selected = parsedTags.some((t) => t.toLowerCase() === tag.toLowerCase());
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleSuggestedTag(tag)}
                      className={`rounded-full px-2.5 py-0.5 text-xs transition-colors cursor-pointer ${
                        selected
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {trimmedContent && (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950/70 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400 dark:text-zinc-500 mb-2">
                Preview
              </p>
              {type === ItemType.Quote && (
                <div className="text-center px-2 py-1">
                  <p className="text-sm italic text-zinc-700 dark:text-zinc-200 line-clamp-3">
                    &ldquo;{trimmedContent}&rdquo;
                  </p>
                  {author.trim() && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      — {author.trim()}
                    </p>
                  )}
                </div>
              )}
              {type === ItemType.Image && (
                <div className="flex justify-center">
                  {canPreviewImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={trimmedContent}
                      alt="Preview"
                      className="max-h-40 rounded-lg object-contain"
                      onError={() => setPreviewImgFailedSrc(trimmedContent)}
                    />
                  ) : (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 py-3">
                      {previewImgFailedSrc === trimmedContent
                        ? 'Preview failed to load. Check the URL or try uploading the image directly.'
                        : 'Enter a valid http(s) image URL or upload an image to preview.'}
                    </p>
                  )}
                </div>
              )}
              {type === ItemType.Video && (
                previewYouTubeUrl ? (
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
                    <iframe
                      src={previewYouTubeUrl}
                      title="YouTube preview"
                      className="w-full h-full border-0"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 py-2">
                    Non-YouTube video URLs will render as a safe external link on the card.
                  </p>
                )
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploading || !trimmedContent}
              className="px-5 py-2 bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-700 dark:hover:bg-zinc-300 rounded-lg text-sm font-semibold text-white dark:text-zinc-900 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Saving…' : editingItem ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const AddItemForm: React.FC<AddItemFormProps> = ({
  isOpen,
  onClose,
  onSaveItem,
  editingItem = null,
  existingTags = [],
  userId,
}) => {
  if (!isOpen) return null;

  return (
    <ModalFormBody
      key={editingItem?.id ?? 'new'}
      onClose={onClose}
      onSaveItem={onSaveItem}
      editingItem={editingItem}
      existingTags={existingTags}
      userId={userId}
    />
  );
};

export default AddItemForm;
