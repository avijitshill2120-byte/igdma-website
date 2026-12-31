import type { MediaAsset } from './cmsStore';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
] as const;

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

export interface OptimizedImageResult {
  file: File;
  mimeType: string;
  fileName: string;
  width?: number;
  height?: number;
  originalSizeBytes: number;
  sizeBytes: number;
  compressed: boolean;
}

export interface MediaSeoScore {
  score: number;
  level: 'good' | 'fair' | 'needs-work';
  missing: string[];
  checks: {
    hasAlt: boolean;
    goodAltLength: boolean;
    seoFileName: boolean;
    optimizedOrNextGen: boolean;
    hasTitleOrCaption: boolean;
    hasDimensions: boolean;
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1)} MB`;
}

export function slugifyImageFileName(rawName: string, mimeType?: string): string {
  const withoutExt = rawName.replace(/\.[^.]+$/, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const extMatch = rawName.toLowerCase().match(/\.(png|jpe?g|webp|gif|avif)$/);
  const ext = (mimeType && MIME_TO_EXT[mimeType.toLowerCase()]) || (extMatch ? `.${extMatch[1].replace('jpeg', 'jpg')}` : '.webp');
  return `${slug || 'image'}${ext}`;
}

export function generateAltTextFromName(rawName: string): string {
  const cleaned = rawName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(img|image|photo|pic|dsc|screenshot)\s*\d+\b/gi, '')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (word.length <= 3 && /^(seo|geo|ai|b2b|ga4|cro|ppc|cta|ui|ux|faq|ac|hd|4k)$/i.test(word)) {
        return word.toUpperCase();
      }
      if (/^\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ')
    .slice(0, 125);
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode image dimensions.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Optimizes raster images for web delivery without visible quality loss:
 * - Animated GIFs are passed through untouched.
 * - Images keep their exact pixel dimensions unless larger than 2400px on the longest edge.
 * - Re-encodes to WebP at high quality (0.90) ONLY when the result is meaningfully smaller
 *   (at least 5% smaller than the original). Otherwise keeps the exact original file untouched.
 */
export async function optimizeImageForWeb(
  file: File,
  enableCompression: boolean,
  maxDimension = 2400
): Promise<OptimizedImageResult> {
  const originalMime = file.type.toLowerCase();
  const originalSizeBytes = file.size;

  const fallbackResult: OptimizedImageResult = {
    file,
    mimeType: originalMime,
    fileName: slugifyImageFileName(file.name, originalMime),
    originalSizeBytes,
    sizeBytes: file.size,
    compressed: false,
  };

  if (typeof document === 'undefined' || originalMime === 'image/gif') {
    return fallbackResult;
  }

  let loaded: { img: HTMLImageElement; revoke: () => void } | null = null;
  try {
    loaded = await loadImageElement(file);
    const naturalWidth = loaded.img.naturalWidth;
    const naturalHeight = loaded.img.naturalHeight;

    if (!naturalWidth || !naturalHeight) {
      return fallbackResult;
    }

    if (!enableCompression) {
      return {
        ...fallbackResult,
        width: naturalWidth,
        height: naturalHeight,
      };
    }

    let targetWidth = naturalWidth;
    let targetHeight = naturalHeight;
    const longestEdge = Math.max(naturalWidth, naturalHeight);
    if (longestEdge > maxDimension) {
      const scale = maxDimension / longestEdge;
      targetWidth = Math.max(1, Math.round(naturalWidth * scale));
      targetHeight = Math.max(1, Math.round(naturalHeight * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        ...fallbackResult,
        width: naturalWidth,
        height: naturalHeight,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.img, 0, 0, targetWidth, targetHeight);

    // Try high-quality WebP (0.90) first for crisp visual fidelity & smaller file size.
    const webpBlob = await canvasToBlob(canvas, 'image/webp', 0.9);
    const minSavingsRatio = 0.95;

    if (webpBlob && webpBlob.type === 'image/webp' && webpBlob.size < originalSizeBytes * minSavingsRatio) {
      const seoFileName = slugifyImageFileName(file.name, 'image/webp');
      const optimizedFile = new File([webpBlob], seoFileName, {
        type: 'image/webp',
        lastModified: Date.now(),
      });
      return {
        file: optimizedFile,
        mimeType: 'image/webp',
        fileName: seoFileName,
        width: targetWidth,
        height: targetHeight,
        originalSizeBytes,
        sizeBytes: optimizedFile.size,
        compressed: true,
      };
    }

    // If PNG/JPEG was resized (> 2400px), re-encode in original format if smaller.
    if (targetWidth < naturalWidth && (originalMime === 'image/jpeg' || originalMime === 'image/png')) {
      const sameFormatBlob = await canvasToBlob(canvas, originalMime, originalMime === 'image/jpeg' ? 0.92 : 1);
      if (sameFormatBlob && sameFormatBlob.size < originalSizeBytes * minSavingsRatio) {
        const seoFileName = slugifyImageFileName(file.name, originalMime);
        const optimizedFile = new File([sameFormatBlob], seoFileName, {
          type: originalMime,
          lastModified: Date.now(),
        });
        return {
          file: optimizedFile,
          mimeType: originalMime,
          fileName: seoFileName,
          width: targetWidth,
          height: targetHeight,
          originalSizeBytes,
          sizeBytes: optimizedFile.size,
          compressed: true,
        };
      }
    }

    // Otherwise keep original bytes untouched — no need to compress if it doesn't help.
    return {
      ...fallbackResult,
      width: naturalWidth,
      height: naturalHeight,
    };
  } catch {
    return fallbackResult;
  } finally {
    loaded?.revoke();
  }
}

export function scoreMediaSeo(asset: MediaAsset): MediaSeoScore {
  const alt = (asset.altText || '').trim();
  const title = (asset.titleText || '').trim();
  const caption = (asset.caption || '').trim();
  const fileName = (asset.fileName || asset.url.split('/').pop()?.split('?')[0] || '').trim();
  const lowerName = fileName.toLowerCase();

  const hasAlt = alt.length > 0;
  const goodAltLength = alt.length >= 10 && alt.length <= 125;
  const seoFileName =
    fileName.length >= 5 &&
    /^[a-z0-9][a-z0-9._-]*$/.test(lowerName) &&
    !/^(img|dsc|image|screenshot|photo|unnamed)[_-]?\d+\./.test(lowerName);
  const isNextGen =
    asset.mimeType === 'image/webp' ||
    asset.mimeType === 'image/avif' ||
    /\.(webp|avif)(\?|$)/i.test(asset.url);
  const isSmallEnough = typeof asset.sizeBytes === 'number' && asset.sizeBytes > 0 && asset.sizeBytes <= 300 * 1024;
  const optimizedOrNextGen = isNextGen || isSmallEnough;
  const hasTitleOrCaption = title.length > 0 || caption.length > 0;
  const hasDimensions =
    typeof asset.width === 'number' &&
    asset.width > 0 &&
    typeof asset.height === 'number' &&
    asset.height > 0;

  let score = 0;
  const missing: string[] = [];

  if (goodAltLength) {
    score += 35;
  } else if (hasAlt) {
    score += 20;
    missing.push(alt.length < 10 ? 'Alt text is short (aim for 10–125 chars)' : 'Alt text exceeds 125 chars');
  } else {
    missing.push('Missing alt text');
  }

  if (seoFileName) {
    score += 20;
  } else {
    missing.push('Use a lowercase hyphenated SEO filename');
  }

  if (optimizedOrNextGen) {
    score += 20;
  } else {
    missing.push('Convert to WebP/AVIF or keep under 300 KB');
  }

  if (hasTitleOrCaption) {
    score += 15;
  } else {
    missing.push('Add title or caption');
  }

  if (hasDimensions) {
    score += 10;
  } else {
    missing.push('Dimensions missing (re-upload to detect)');
  }

  const level: MediaSeoScore['level'] =
    score >= 80 ? 'good' : score >= 50 ? 'fair' : 'needs-work';

  return {
    score,
    level,
    missing,
    checks: {
      hasAlt,
      goodAltLength,
      seoFileName,
      optimizedOrNextGen,
      hasTitleOrCaption,
      hasDimensions,
    },
  };
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildImgHtmlSnippet(asset: MediaAsset): string {
  const attrs: string[] = [`src="${escapeHtmlAttr(asset.url)}"`];
  attrs.push(`alt="${escapeHtmlAttr((asset.altText || asset.label || '').trim())}"`);
  if (asset.titleText?.trim()) {
    attrs.push(`title="${escapeHtmlAttr(asset.titleText.trim())}"`);
  }
  if (asset.width && asset.width > 0) {
    attrs.push(`width="${Math.round(asset.width)}"`);
  }
  if (asset.height && asset.height > 0) {
    attrs.push(`height="${Math.round(asset.height)}"`);
  }
  attrs.push('loading="lazy"', 'decoding="async"');
  return `<img ${attrs.join(' ')} />`;
}
