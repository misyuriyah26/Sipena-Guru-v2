import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import type { Student } from '../types/database';

export interface AttendanceCardExportItem {
  madrasahName: string;
  studentName: string;
  classLabel: string;
  nisLabel: string;
  code: string;
  qrDataUrl: string;
  barcodeDataUrl: string;
}

export function getStudentBarcodeValue(student: Student): string {
  const custom = student.barcode_code?.trim();
  if (custom) return custom;
  const nis = student.nis?.trim();
  if (nis) return `MI-${nis}`;
  const nisn = student.nisn?.trim();
  if (nisn) return `MI-${nisn}`;
  return `MI-${student.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`;
}

export function findStudentByBarcode(rawScan: string, roster: Student[]): Student | null {
  const trimmed = rawScan.trim();
  if (!trimmed) return null;

  const candidates = new Set<string>([trimmed.toLowerCase()]);

  // Support optional JSON QR payloads like {"code":"MI-2026001","nis":"2026001"}
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      ['code', 'barcode', 'barcode_code', 'nis', 'nisn', 'id'].forEach((k) => {
        if (typeof parsed[k] === 'string' && parsed[k].trim()) {
          candidates.add(parsed[k].trim().toLowerCase());
        }
      });
    } catch {
      // treat as plain string
    }
  }

  // Support prefix formats like SIPENA:MI-2026001
  if (trimmed.includes(':')) {
    const afterColon = trimmed.split(':').pop()?.trim().toLowerCase();
    if (afterColon) candidates.add(afterColon);
  }

  for (const st of roster) {
    const keys = [
      st.barcode_code?.trim().toLowerCase(),
      getStudentBarcodeValue(st).trim().toLowerCase(),
      st.nis?.trim().toLowerCase(),
      st.nisn?.trim().toLowerCase(),
      st.id.trim().toLowerCase(),
    ].filter((v): v is string => Boolean(v));

    if (keys.some((k) => candidates.has(k))) {
      return st;
    }
  }

  return null;
}

export async function generateQrDataUrl(text: string, width = 180): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export function generateLinearBarcodeDataUrl(text: string): string {
  try {
    const canvas = document.createElement('canvas');
    JsBarcode(canvas, text, {
      format: 'CODE128',
      displayValue: true,
      fontSize: 13,
      height: 48,
      width: 2,
      margin: 8,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const parts = dataUrl.split(',');
  const base64 = parts.length > 1 ? parts[1] : parts[0];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function getPngDimensions(bytes: Uint8Array): { width: number; height: number } {
  // PNG IHDR width/height at offsets 16..23 (big-endian)
  if (
    bytes.length >= 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    const width =
      ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
    const height =
      ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
    if (width > 0 && height > 0) {
      return { width, height };
    }
  }
  return { width: 240, height: 72 };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar kartu.'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['—'];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word);
        current = '';
      }
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

export async function generateAttendanceCardPngBlob(
  card: AttendanceCardExportItem
): Promise<Blob> {
  const width = 560;
  const height = 880;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas tidak tersedia di browser ini.');
  }

  // White card outer canvas
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Card rounded border (portrait)
  drawRoundedRectPath(ctx, 14, 14, width - 28, height - 28, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f764a';
  ctx.stroke();

  // Top emerald header band
  ctx.save();
  drawRoundedRectPath(ctx, 16, 16, width - 32, 118, 20);
  ctx.clip();
  ctx.fillStyle = '#ecfdf5';
  ctx.fillRect(16, 16, width - 32, 118);
  ctx.restore();

  // Header text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f764a';
  ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
  const madrasahLines = wrapCanvasLines(
    ctx,
    (card.madrasahName || 'MADRASAH IBTIDAIYAH').toUpperCase(),
    width - 68,
    2
  );
  let headerY = madrasahLines.length > 1 ? 54 : 66;
  for (const line of madrasahLines) {
    ctx.fillText(line, width / 2, headerY);
    headerY += 26;
  }

  ctx.fillStyle = '#475569';
  ctx.font = '700 15px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('KARTU ABSENSI PESERTA DIDIK', width / 2, 112);

  // Header divider
  ctx.beginPath();
  ctx.moveTo(36, 134);
  ctx.lineTo(width - 36, 134);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#a7f3d0';
  ctx.stroke();

  // Centered QR Box & Image
  const qrSize = 248;
  const qrX = (width - qrSize) / 2;
  const qrY = 166;
  drawRoundedRectPath(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();

  if (card.qrDataUrl) {
    const qrImg = await loadImageElement(card.qrDataUrl);
    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
  }

  // Centered Student Details below QR
  const infoMaxW = width - 72;
  ctx.textAlign = 'center';

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 28px "Plus Jakarta Sans", Arial, sans-serif';
  const nameLines = wrapCanvasLines(ctx, card.studentName, infoMaxW, 2);
  let textY = 472;
  for (const line of nameLines) {
    ctx.fillText(line, width / 2, textY);
    textY += 35;
  }

  ctx.fillStyle = '#334155';
  ctx.font = '600 20px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(card.classLabel || 'Siswa Aktif', width / 2, textY + 10);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(card.nisLabel || 'Peserta Didik', width / 2, textY + 40);

  // Code text badge
  ctx.fillStyle = '#0f764a';
  ctx.font = '700 22px monospace';
  ctx.fillText(card.code, width / 2, textY + 78);

  // Dashed divider above barcode
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(36, 672);
  ctx.lineTo(width - 36, 672);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#cbd5e1';
  ctx.stroke();
  ctx.restore();

  // Linear Barcode Image centered at bottom
  if (card.barcodeDataUrl) {
    const barImg = await loadImageElement(card.barcodeDataUrl);
    const maxBarW = width - 88;
    const maxBarH = 148;
    const scale = Math.min(maxBarW / barImg.width, maxBarH / barImg.height);
    const drawW = barImg.width * scale;
    const drawH = barImg.height * scale;
    ctx.drawImage(barImg, (width - drawW) / 2, 692 + (maxBarH - drawH) / 2, drawW, drawH);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 24px monospace';
    ctx.fillText(card.code, width / 2, 766);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Gagal menghasilkan berkas PNG kartu absensi.'));
    }, 'image/png');
  });
}

export function createBarcodeScannerReader(): BrowserMultiFormatReader {
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.QR_CODE,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.DATA_MATRIX,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 180,
    delayBetweenScanSuccess: 900,
  });
}
