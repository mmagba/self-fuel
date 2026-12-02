import { isSupabaseConfigured, supabase } from './supabaseClient';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB input limit
const MAX_INLINE_DATA_URL_LENGTH = 450_000; // ~330 KB decoded cap for localStorage/DB safety
const MAX_IMAGE_DIMENSION = 1280;
const STORAGE_BUCKET = 'motivation-images';

export interface ImageUploadResult {
  url: string;
  storageMode: 'supabase-storage' | 'inline';
  notice?: string;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The selected file is not a valid image.'));
    img.src = src;
  });
}

async function compressImageFile(file: File): Promise<{ blob: Blob; dataUrl: string; ext: string }> {
  // Keep animated GIFs intact if small enough
  if (file.type === 'image/gif' && file.size <= 300_000) {
    const dataUrl = await readFileAsDataUrl(file);
    return { blob: file, dataUrl, ext: 'gif' };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const img = await loadHtmlImage(rawDataUrl);

  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
  const targetWidth = Math.max(1, Math.round(img.width * scale));
  const targetHeight = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { blob: file, dataUrl: rawDataUrl, ext: 'jpg' };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const outputMime = 'image/jpeg';
  let quality = 0.84;
  let dataUrl = canvas.toDataURL(outputMime, quality);

  // Progressively compress if needed for inline fallback size budget
  while (dataUrl.length > MAX_INLINE_DATA_URL_LENGTH && quality > 0.45) {
    quality -= 0.12;
    dataUrl = canvas.toDataURL(outputMime, quality);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('Failed to encode compressed image.'));
      },
      outputMime,
      quality
    );
  });

  return { blob, dataUrl, ext: 'jpg' };
}

export async function uploadMotivationImage(
  file: File,
  userId: string | null
): Promise<ImageUploadResult> {
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, WebP, or GIF image.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('Image must be 10 MB or smaller.');
  }

  const { blob, dataUrl, ext } = await compressImageFile(file);

  if (userId && isSupabaseConfigured) {
    const fileId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const storagePath = `${userId}/${fileId}.${ext}`;

    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, blob, {
        contentType: blob.type || 'image/jpeg',
        cacheControl: '31536000',
        upsert: false,
      });

    if (!error) {
      const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(storagePath);
      if (data?.publicUrl) {
        return { url: data.publicUrl, storageMode: 'supabase-storage' };
      }
    }

    // Fallback to inline compressed image if Storage bucket isn't set up yet
    if (dataUrl.length > MAX_INLINE_DATA_URL_LENGTH) {
      throw new Error(
        'Image upload bucket is not configured yet and this image is too large to embed inline. Run supabase/schema.sql or choose a smaller image.'
      );
    }

    return {
      url: dataUrl,
      storageMode: 'inline',
      notice:
        'Saved as a compressed inline image (run supabase/schema.sql to enable Supabase Storage uploads).',
    };
  }

  if (dataUrl.length > MAX_INLINE_DATA_URL_LENGTH) {
    throw new Error('Image is too large for local storage. Please choose a smaller image or paste an image URL.');
  }

  return {
    url: dataUrl,
    storageMode: 'inline',
  };
}
