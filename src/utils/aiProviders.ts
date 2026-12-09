export type GeminiKeyMode = 'default' | 'custom';

export type AiProviderId = 'gemini' | 'default' | 'custom' | 'auto';

export interface GeminiModelOption {
  value: string;
  label: string;
}

export const GEMINI_MODELS: GeminiModelOption[] = [
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Cepat & Standar)' },
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Stabil & Seimbang)' },
  { value: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Ringan & Responsif)' },
  { value: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Ringan & Cepat)' },
  { value: 'gemini-4-neon', label: 'Gemini 4 Neon (Analisis Mendalam · Paid Key)' },
  { value: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Penalaran Lanjut · Paid Key)' },
];

export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

export const AI_PROVIDER_SPECS = {
  gemini: {
    id: 'gemini' as const,
    label: 'Google Gemini (AI Studio / Google Cloud)',
    protocol: 'gemini' as const,
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    defaultExternalModel: DEFAULT_GEMINI_MODEL,
    keyHint: 'Diawali AIza... (dari Google AI Studio)',
    models: GEMINI_MODELS,
  },
};

export function normalizeGeminiKeyMode(raw?: string | null): GeminiKeyMode {
  return raw?.trim().toLowerCase() === 'custom' ? 'custom' : 'default';
}

export function getPresetModelsForProvider(
  _provider?: AiProviderId | string,
  currentModel?: string
): GeminiModelOption[] {
  const list: GeminiModelOption[] = [...GEMINI_MODELS];
  const trimmed = currentModel?.trim();
  if (trimmed && !list.some((m) => m.value === trimmed)) {
    list.unshift({ value: trimmed, label: `${trimmed} (Model Gemini Kustom)` });
  }
  return list;
}

const MODE_STORAGE_PREFIX = 'sipena_gemini_key_mode_';
const KEY_STORAGE_PREFIX = 'sipena_gemini_custom_key_';

export function getStoredGeminiKeyMode(uid?: string | null): GeminiKeyMode | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(`${MODE_STORAGE_PREFIX}${uid}`);
    if (val === 'custom' || val === 'default') return val;
    return null;
  } catch {
    return null;
  }
}

export function setStoredGeminiKeyMode(uid: string, mode: GeminiKeyMode): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${MODE_STORAGE_PREFIX}${uid}`, mode);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getStoredCustomGeminiKey(uid?: string | null): string {
  if (!uid || typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(`${KEY_STORAGE_PREFIX}${uid}`) ?? '').trim();
  } catch {
    return '';
  }
}

export function setStoredCustomGeminiKey(uid: string, apiKey: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const clean = apiKey.trim();
    if (clean) {
      window.localStorage.setItem(`${KEY_STORAGE_PREFIX}${uid}`, clean);
    } else {
      window.localStorage.removeItem(`${KEY_STORAGE_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getGeminiRequestHeaders(uid?: string | null): Record<string, string> {
  const mode = getStoredGeminiKeyMode(uid) ?? 'default';
  if (mode === 'custom') {
    const customKey = getStoredCustomGeminiKey(uid);
    return {
      'X-Gemini-Key-Mode': 'custom',
      ...(customKey ? { 'X-Custom-Gemini-Key': customKey } : {}),
    };
  }
  return {
    'X-Gemini-Key-Mode': 'default',
  };
}
