'use client';

import React, { useState } from 'react';
import type { MotivationItem } from '../types';
import { ItemType } from '../types';
import { getYouTubeEmbedUrl, isValidHttpUrl, isValidImageSource } from '../lib/urlValidation';

interface MotivationCardProps {
  item: MotivationItem;
  onLike: () => void;
  onDislike: () => void;
  onNext: () => void;
  onEdit: (item: MotivationItem) => void;
  onSelectTag?: (tag: string) => void;
  canSkip: boolean;
}

const TYPE_LABELS: Record<ItemType, string> = {
  [ItemType.Quote]: 'Quote',
  [ItemType.Image]: 'Image',
  [ItemType.Video]: 'Video',
};

const MotivationCard: React.FC<MotivationCardProps> = ({
  item,
  onLike,
  onDislike,
  onNext,
  onEdit,
  onSelectTag,
  canSkip,
}) => {
  const [failedImageSrc, setFailedImageSrc] = useState<string | null>(null);
  const hasImageFailed = item.type === ItemType.Image && failedImageSrc === item.content;

  const renderContent = () => {
    switch (item.type) {
      case ItemType.Quote:
        return (
          <figure className="w-full max-w-xl text-center px-3 sm:px-6 py-4">
            <blockquote className="text-xl sm:text-2xl md:text-[1.65rem] leading-relaxed italic font-medium text-zinc-800 dark:text-zinc-100 whitespace-pre-wrap break-words">
              &ldquo;{item.content}&rdquo;
            </blockquote>
            {item.author && (
              <figcaption className="mt-4 text-sm sm:text-base font-medium text-zinc-500 dark:text-zinc-400">
                — {item.author}
              </figcaption>
            )}
          </figure>
        );

      case ItemType.Image: {
        const isSafeSrc = isValidImageSource(item.content);
        if (!isSafeSrc || hasImageFailed) {
          return (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 px-6 py-12 text-center w-full">
              <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-400 dark:text-zinc-500">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
                <line x1="2" y1="2" x2="22" y2="22" />
              </svg>
              <div>
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
                  Couldn&apos;t load this image
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs break-all">
                  The external URL may be broken or blocked from embedding. Try editing or uploading the image directly.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEdit(item)}
                className="text-xs font-medium text-zinc-900 dark:text-zinc-100 underline hover:opacity-80 cursor-pointer"
              >
                Edit image
              </button>
            </div>
          );
        }

        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.content}
            alt={item.author ? `Motivational image — ${item.author}` : 'Motivational inspiration'}
            className="max-h-[58vh] max-w-full w-auto rounded-lg object-contain shadow-xs"
            onError={() => setFailedImageSrc(item.content)}
          />
        );
      }

      case ItemType.Video: {
        const embedUrl = getYouTubeEmbedUrl(item.content, { autoplay: true, loop: true });
        if (embedUrl) {
          return (
            <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
              <iframe
                src={embedUrl}
                title="Motivational video player"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          );
        }

        if (isValidHttpUrl(item.content)) {
          return (
            <div className="flex flex-col items-center gap-3 text-center p-6 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 w-full">
              <p className="text-sm text-zinc-600 dark:text-zinc-300">
                External video link
              </p>
              <a
                href={item.content}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline break-all"
              >
                <span>{item.content}</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                  <polyline points="15 3 21 3 21 9" />
                  <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
              </a>
            </div>
          );
        }

        return (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Invalid video URL. Click Edit to fix it.
          </p>
        );
      }
    }
  };

  return (
    <article className="w-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-lg dark:shadow-black/30 p-4 sm:p-6 flex flex-col items-center gap-5 animate-fade-in">
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
          <span className="inline-flex items-center rounded-full bg-zinc-100 dark:bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300">
            {TYPE_LABELS[item.type]}
          </span>
          {(item.tags ?? []).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSelectTag?.(tag)}
              className="inline-flex items-center rounded-full bg-zinc-100/80 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 px-2.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-300 transition-colors cursor-pointer"
              title={`Filter by #${tag}`}
            >
              #{tag}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="text-xs font-medium text-zinc-500 dark:text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1 rounded-full whitespace-nowrap"
            title="Higher scores appear more frequently"
          >
            Score {item.score}
          </span>
          <button
            type="button"
            onClick={() => onEdit(item)}
            aria-label="Edit item"
            title="Edit item"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
          </button>
        </div>
      </div>

      <div className="w-full flex items-center justify-center min-h-[210px]">
        {renderContent()}
      </div>

      <div className="flex flex-col items-center gap-3 w-full pt-1">
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={onDislike}
            className="group rounded-full p-4 bg-zinc-100 dark:bg-zinc-800 hover:bg-red-100 dark:hover:bg-red-950/70 transition-all duration-200 transform hover:scale-105 active:scale-95 cursor-pointer"
            aria-label="Show less often (Dislike)"
            title="Show less often (←)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 dark:text-zinc-400 group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!canSkip}
            className="group rounded-full px-5 py-3 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-all duration-200 transform hover:scale-105 active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center gap-2 text-sm font-medium text-zinc-700 dark:text-zinc-200"
            aria-label="Next inspiration without rating"
            title={canSkip ? 'Next without rating (Space)' : 'Add more items to shuffle'}
          >
            <span>Next</span>
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 dark:text-zinc-400 group-hover:text-zinc-900 dark:group-hover:text-zinc-100">
              <polyline points="16 3 21 3 21 8" />
              <line x1="4" y1="20" x2="21" y2="3" />
              <polyline points="21 16 21 21 16 21" />
              <line x1="15" y1="15" x2="21" y2="21" />
              <line x1="4" y1="4" x2="9" y2="9" />
            </svg>
          </button>

          <button
            type="button"
            onClick={onLike}
            className="group rounded-full p-4 bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-all duration-200 transform hover:scale-105 active:scale-95 cursor-pointer"
            aria-label="Show more often (Like)"
            title="Show more often (→)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </button>
        </div>

        <p className="hidden sm:block text-[11px] text-zinc-400 dark:text-zinc-500">
          Shortcuts: <kbd className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono">←</kbd> less ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono">Space</kbd> next ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono">→</kbd> more ·{' '}
          <kbd className="px-1 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono">N</kbd> add
        </p>
      </div>
    </article>
  );
};

export default MotivationCard;
