import { describe, expect, it } from 'vitest';
import { ItemType } from '../../types';
import {
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  isSafeImageDataUrl,
  isValidHttpUrl,
  isValidImageSource,
  parseYouTubeVideoId,
  validateItemDraft,
} from '../urlValidation';

describe('URL validation', () => {
  it('accepts valid http/https URLs and rejects unsafe schemes', () => {
    expect(isValidHttpUrl('https://example.com/photo.jpg')).toBe(true);
    expect(isValidHttpUrl('http://example.com/video')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isValidHttpUrl('not a url')).toBe(false);
  });

  it('allows safe raster image data URLs and blocks SVG data URLs', () => {
    expect(isSafeImageDataUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeImageDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==')).toBe(true);
    expect(isSafeImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidImageSource('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isValidImageSource('https://images.unsplash.com/photo-1')).toBe(true);
  });
});

describe('YouTube parsing', () => {
  const videoId = 'dQw4w9WgXcQ';

  it.each([
    `https://www.youtube.com/watch?v=${videoId}`,
    `https://youtube.com/watch?v=${videoId}&t=42s`,
    `https://m.youtube.com/watch?v=${videoId}`,
    `https://music.youtube.com/watch?v=${videoId}`,
    `https://youtu.be/${videoId}?si=abc`,
    `https://www.youtube.com/shorts/${videoId}`,
    `https://www.youtube.com/embed/${videoId}`,
    `https://www.youtube.com/live/${videoId}`,
    `https://www.youtube-nocookie.com/embed/${videoId}`,
    `youtu.be/${videoId}`,
  ])('parses video ID from %s', (url) => {
    expect(parseYouTubeVideoId(url)).toBe(videoId);
  });

  it('returns null for non-YouTube or invalid video IDs', () => {
    expect(parseYouTubeVideoId('https://vimeo.com/123456')).toBeNull();
    expect(parseYouTubeVideoId('https://youtube.com/watch?v=short')).toBeNull();
    expect(parseYouTubeVideoId('javascript:alert(1)')).toBeNull();
  });

  it('builds privacy-enhanced embed and thumbnail URLs', () => {
    const embed = getYouTubeEmbedUrl(`https://youtu.be/${videoId}`, { autoplay: false, loop: true });
    expect(embed).toContain(`https://www.youtube-nocookie.com/embed/${videoId}?`);
    expect(embed).toContain('rel=0');
    expect(embed).toContain('playsinline=1');
    expect(embed).toContain(`loop=1&playlist=${videoId}`);
    expect(embed).not.toContain('autoplay=1');

    expect(getYouTubeThumbnailUrl(`https://youtu.be/${videoId}`)).toBe(
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    );
  });
});

describe('validateItemDraft', () => {
  it('validates quotes, images, and videos cleanly', () => {
    expect(validateItemDraft({ type: ItemType.Quote, content: '  Stay steady  ' })).toEqual({
      valid: true,
      normalizedContent: 'Stay steady',
    });

    expect(validateItemDraft({ type: ItemType.Quote, content: '   ' }).valid).toBe(false);
    expect(
      validateItemDraft({ type: ItemType.Image, content: 'javascript:alert(1)' }).valid
    ).toBe(false);

    const bareYouTube = validateItemDraft({
      type: ItemType.Video,
      content: 'youtu.be/dQw4w9WgXcQ',
    });
    expect(bareYouTube.valid).toBe(true);
    expect(bareYouTube.normalizedContent).toBe('https://youtu.be/dQw4w9WgXcQ');
  });
});
