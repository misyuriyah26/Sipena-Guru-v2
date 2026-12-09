import { isSafeImageDataUrl, isSafeUrl } from './format';

const MAX_INPUT_BYTES = 6 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = 230000;

function loadImage(src: string, crossOrigin?: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gambar gagal dibaca oleh browser.'));
    img.src = src;
  });
}

function renderToPngDataUrl(img: HTMLImageElement, maxDim: number): string {
  const natW = img.naturalWidth || img.width || maxDim;
  const natH = img.naturalHeight || img.height || maxDim;
  const scale = Math.min(1, maxDim / Math.max(natW, natH, 1));
  const width = Math.max(16, Math.round(natW * scale));
  const height = Math.max(16, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas browser tidak tersedia untuk memproses logo.');
  }
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/png');
}

export async function compressImageFileToPngDataUrl(
  file: File,
  maxDim = 220
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (PNG, JPG, WebP, atau SVG).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file gambar maksimal 6 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    let dataUrl = renderToPngDataUrl(img, maxDim);
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = renderToPngDataUrl(img, 160);
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = renderToPngDataUrl(img, 120);
    }
    if (!isSafeImageDataUrl(dataUrl) || dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Ukuran hasil kompresi logo masih melebihi batas. Pilih gambar yang lebih ringkas.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function resolveImageUrlToPngDataUrl(
  url: string | null | undefined,
  maxDim = 220
): Promise<string | null> {
  if (!url || !isSafeUrl(url)) return null;
  const trimmed = url.trim();
  if (/^data:image\/png;base64,/i.test(trimmed)) {
    return trimmed;
  }

  try {
    const img = await loadImage(trimmed, isSafeImageDataUrl(trimmed) ? undefined : 'anonymous');
    const pngUrl = renderToPngDataUrl(img, maxDim);
    return isSafeImageDataUrl(pngUrl) ? pngUrl : null;
  } catch {
    return null;
  }
}

export async function compressAvatarFileToDataUrl(
  file: File,
  targetSize = 256
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File yang dipilih harus berupa gambar (PNG, JPG, WebP, atau GIF).');
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error('Ukuran file foto profil maksimal 6 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(objectUrl);
    const natW = img.naturalWidth || img.width || targetSize;
    const natH = img.naturalHeight || img.height || targetSize;
    const cropSize = Math.max(16, Math.min(natW, natH));
    const sx = Math.max(0, Math.floor((natW - cropSize) / 2));
    const sy = Math.max(0, Math.floor((natH - cropSize) / 2));

    const drawSquare = (dim: number, mime: 'image/png' | 'image/jpeg', quality?: number): string => {
      const canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas browser tidak tersedia untuk memproses foto profil.');
      }
      ctx.clearRect(0, 0, dim, dim);
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, dim, dim);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, dim, dim);
      return mime === 'image/jpeg'
        ? canvas.toDataURL('image/jpeg', quality ?? 0.88)
        : canvas.toDataURL('image/png');
    };

    // Keep transparent PNG when compact; otherwise use crisp JPEG compression
    let dataUrl =
      file.type === 'image/png' || file.type === 'image/webp'
        ? drawSquare(targetSize, 'image/png')
        : drawSquare(targetSize, 'image/jpeg', 0.88);

    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = drawSquare(targetSize, 'image/jpeg', 0.84);
    }
    if (dataUrl.length > MAX_DATA_URL_LENGTH) {
      dataUrl = drawSquare(192, 'image/jpeg', 0.78);
    }
    if (!isSafeImageDataUrl(dataUrl) || dataUrl.length > MAX_DATA_URL_LENGTH) {
      throw new Error('Ukuran hasil kompresi foto profil masih melebihi batas. Pilih gambar yang lebih ringkas.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
