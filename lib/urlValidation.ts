import { ItemType, type ItemDraft } from '../types';

const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function isSafeImageDataUrl(raw: string): boolean {
  return SAFE_IMAGE_DATA_URL_REGEX.test(raw.trim());
}

export function isValidImageSource(raw: string): boolean {
  return isValidHttpUrl(raw) || isSafeImageDataUrl(raw);
}

export function normalizeUrlCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  // Allow pasting bare domain URLs like "youtu.be/abc..." or "youtube.com/watch?v=..."
  if (/^(?:www\.|m\.|music\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function parseYouTubeVideoId(raw: string): string | null {
  const candidate = normalizeUrlCandidate(raw);
  if (!isValidHttpUrl(candidate)) return null;

  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) return null;

    let videoId: string | null = null;
    const segments = url.pathname.split('/').filter(Boolean);

    if (host === 'youtu.be' || host === 'www.youtu.be') {
      videoId = segments[0] ?? null;
    } else if (url.searchParams.has('v')) {
      videoId = url.searchParams.get('v');
    } else if (
      segments.length >= 2 &&
      ['embed', 'shorts', 'v', 'e', 'live'].includes(segments[0])
    ) {
      videoId = segments[1];
    }

    if (videoId && YOUTUBE_ID_REGEX.test(videoId)) {
      return videoId;
    }
    return null;
  } catch {
    return null;
  }
}

export interface YouTubeEmbedOptions {
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
}

export function getYouTubeEmbedUrl(
  raw: string,
  options: YouTubeEmbedOptions = {}
): string | null {
  const videoId = parseYouTubeVideoId(raw);
  if (!videoId) return null;

  const { autoplay = false, muted = false, loop = true } = options;
  const params = new URLSearchParams({
    rel: '0',
    playsinline: '1',
  });

  if (autoplay) params.set('autoplay', '1');
  if (muted) params.set('mute', '1');
  if (loop) {
    params.set('loop', '1');
    params.set('playlist', videoId);
  }

  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function getYouTubeThumbnailUrl(raw: string): string | null {
  const videoId = parseYouTubeVideoId(raw);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
  normalizedContent: string;
}

export function validateItemDraft(draft: ItemDraft): ValidationResult {
  const trimmed = draft.content.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter content before saving.', normalizedContent: '' };
  }

  if (draft.author && draft.author.trim().length > 120) {
    return {
      valid: false,
      error: 'Author / source must be 120 characters or fewer.',
      normalizedContent: trimmed,
    };
  }

  switch (draft.type) {
    case ItemType.Quote: {
      if (trimmed.length > 2000) {
        return {
          valid: false,
          error: 'Quotes must be 2,000 characters or fewer.',
          normalizedContent: trimmed,
        };
      }
      return { valid: true, normalizedContent: trimmed };
    }
    case ItemType.Image: {
      if (!isValidImageSource(trimmed)) {
        return {
          valid: false,
          error: 'Enter a valid http(s) image URL or upload a PNG, JPG, WebP, or GIF image.',
          normalizedContent: trimmed,
        };
      }
      return { valid: true, normalizedContent: trimmed };
    }
    case ItemType.Video: {
      const normalized = normalizeUrlCandidate(trimmed);
      if (!isValidHttpUrl(normalized)) {
        return {
          valid: false,
          error: 'Enter a valid http(s) video URL (such as a YouTube link).',
          normalizedContent: trimmed,
        };
      }
      return { valid: true, normalizedContent: normalized };
    }
    default:
      return { valid: false, error: 'Unsupported item type.', normalizedContent: trimmed };
  }
}
