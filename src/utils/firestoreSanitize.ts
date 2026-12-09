import type {
  DepthLevel,
  DocumentStatus,
  FaseType,
  SemesterType,
  TemplateDesignStyle,
} from '../types/database';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function safeStr(val: unknown, maxLen: number): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.slice(0, maxLen);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val).slice(0, maxLen);
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' || typeof item === 'number' ? String(item) : ''))
      .filter(Boolean)
      .join('\n')
      .slice(0, maxLen);
  }
  return '';
}

export function safeNullableStr(val: unknown, maxLen: number): string | null {
  const s = safeStr(val, maxLen).trim();
  return s.length > 0 ? s.slice(0, maxLen) : null;
}

export function safeReqStr(
  val: unknown,
  fallback: string,
  minLen: number,
  maxLen: number
): string {
  const cleaned = safeStr(val, maxLen).trim().slice(0, maxLen);
  return cleaned.length >= minLen ? cleaned : fallback.slice(0, maxLen);
}

export function safeOptId(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return VALID_ID_RE.test(trimmed) ? trimmed : null;
}

export function safeSemester(val: unknown): SemesterType | null {
  if (val === 'Ganjil' || val === 'Genap') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'ganjil' || lower === '1' || lower === 'i') return 'Ganjil';
    if (lower === 'genap' || lower === '2' || lower === 'ii') return 'Genap';
  }
  return null;
}

export function safeReqSemester(val: unknown, fallback: SemesterType = 'Ganjil'): SemesterType {
  return safeSemester(val) ?? fallback;
}

export function safeFase(val: unknown): FaseType | null {
  if (val === 'A' || val === 'B' || val === 'C') return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().toUpperCase().replace(/^FASE\s+/, '');
    if (cleaned === 'A' || cleaned === 'B' || cleaned === 'C') return cleaned;
  }
  return null;
}

export function safeReqFase(val: unknown, fallback: FaseType = 'B'): FaseType {
  return safeFase(val) ?? fallback;
}

export function safeDocStatus(
  val: unknown,
  fallback: DocumentStatus = 'Draft'
): DocumentStatus {
  if (
    val === 'Draft' ||
    val === 'Dalam pemeriksaan' ||
    val === 'Disetujui guru' ||
    val === 'Final' ||
    val === 'Arsip'
  ) {
    return val;
  }
  return fallback;
}

export function safeTemplateStyle(val: unknown): TemplateDesignStyle | null {
  if (val === 'Formal' || val === 'Minimalis' || val === 'Modern' || val === 'Madrasah') {
    return val;
  }
  return null;
}

export function safeReqTemplateStyle(
  val: unknown,
  fallback: TemplateDesignStyle = 'Madrasah'
): TemplateDesignStyle {
  return safeTemplateStyle(val) ?? fallback;
}

export function safeDepthLevel(val: unknown, fallback: DepthLevel = 'Standar'): DepthLevel {
  if (val === 'Ringkas' || val === 'Standar' || val === 'Lengkap') return val;
  return fallback;
}

export function safeInt(
  val: unknown,
  fallback: number,
  minVal: number,
  maxVal: number
): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(minVal, Math.round(n)), maxVal);
}

export function safeOptInt(
  val: unknown,
  minVal: number,
  maxVal: number
): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(Math.max(minVal, Math.round(n)), maxVal);
}

export function safeStrList(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => safeStr(item, maxItemLen).trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

export function safeTagsList(val: unknown): string[] {
  return safeStrList(val, 10, 50);
}
