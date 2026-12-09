import { GoogleGenAI, type Schema, type ThinkingLevel } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db, isPostgresConfigured } from '../src/db/index.ts';
import { appSettings } from '../src/db/schema.ts';
import {
  DEFAULT_GEMINI_MODEL,
  normalizeGeminiKeyMode,
  type GeminiKeyMode,
} from '../src/utils/aiProviders.ts';

export interface ResolvedAiConfig {
  apiKey: string;
  provider: 'gemini';
  providerLabel: string;
  protocol: 'gemini';
  model: string;
  isCustomKey: boolean;
}

const DEPRECATED_GEMINI_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const ACTIVE_GEMINI_FALLBACK_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
];

function isDeprecatedGeminiModel(model: string): boolean {
  const lower = model.trim().toLowerCase();
  return (
    DEPRECATED_GEMINI_MODELS.has(lower) ||
    lower.startsWith('gemini-1.5-') ||
    lower.startsWith('gemini-2.0-')
  );
}

function resolveTargetGeminiModel(
  requestedModel: string | undefined,
  savedModel: string | undefined
): string {
  const candidate = (requestedModel || savedModel || '').trim();
  if (
    !candidate ||
    isDeprecatedGeminiModel(candidate) ||
    !candidate.toLowerCase().includes('gemini')
  ) {
    return DEFAULT_GEMINI_MODEL;
  }
  return candidate;
}

export async function resolveUserAiConfig(params: {
  userId?: string;
  requestedModel?: string;
  keyMode?: GeminiKeyMode;
  overrideApiKey?: string;
}): Promise<ResolvedAiConfig> {
  let savedKey = '';
  let savedMode: GeminiKeyMode | null = null;
  let savedModel = '';

  if (params.userId && isPostgresConfigured()) {
    try {
      const [setting] = await db
        .select()
        .from(appSettings)
        .where(eq(appSettings.userId, params.userId))
        .limit(1);
      if (setting) {
        savedKey = setting.gemini_api_key?.trim() || '';
        savedMode = setting.ai_provider
          ? normalizeGeminiKeyMode(setting.ai_provider)
          : savedKey
          ? 'custom'
          : 'default';
        savedModel = setting.ai_model_default?.trim() || '';
      }
    } catch {
      // Fall back to request headers / environment defaults if settings lookup fails
    }
  }

  const effectiveMode: GeminiKeyMode =
    params.keyMode ??
    (params.overrideApiKey && params.overrideApiKey.trim() ? 'custom' : savedMode ?? 'default');

  const model = resolveTargetGeminiModel(params.requestedModel, savedModel);

  if (effectiveMode === 'custom') {
    const customKey =
      params.overrideApiKey !== undefined ? params.overrideApiKey.trim() : savedKey;
    if (!customKey) {
      throw Object.assign(
        new Error(
          'API Key Kustom Gemini belum diisi. Masukkan API Key Gemini Anda di menu Pengaturan atau pilih API Key Bawaan.'
        ),
        { statusCode: 400 }
      );
    }
    return {
      apiKey: customKey,
      provider: 'gemini',
      providerLabel: 'Google Gemini (API Key Kustom)',
      protocol: 'gemini',
      model,
      isCustomKey: true,
    };
  }

  const serverKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverKey || serverKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(
      new Error(
        'API Key Bawaan Gemini belum tersedia di server. Silakan pilih API Key Kustom (Gemini) di menu Pengaturan.'
      ),
      { statusCode: 503 }
    );
  }

  return {
    apiKey: serverKey,
    provider: 'gemini',
    providerLabel: 'Google Gemini (API Key Bawaan)',
    protocol: 'gemini',
    model,
    isCustomKey: false,
  };
}

function createTimedAbortScope(
  timeoutMs: number,
  parentSignal?: AbortSignal
): { signal: AbortSignal; didTimeout: () => boolean; cleanup: () => void } {
  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => {
    controller.abort(
      parentSignal?.reason ?? new Error('Batas waktu tunggu permintaan AI terlampaui (timeout).')
    );
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('Batas waktu tunggu permintaan model AI terlampaui (timeout).'));
  }, Math.max(1000, timeoutMs));
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener('abort', onParentAbort);
      }
    },
  };
}

function getErrorLowerMessage(err: unknown): string {
  return (err instanceof Error ? err.message : String(err)).toLowerCase();
}

function isGeminiAuthError(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('api_key_invalid') ||
    lowerMsg.includes('invalid_api_key') ||
    lowerMsg.includes('authentication_error') ||
    lowerMsg.includes('permission_denied') ||
    lowerMsg.includes('unauthorized') ||
    lowerMsg.includes('403') ||
    lowerMsg.includes('401')
  );
}

function isGeminiQuotaError(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('resource_exhausted') ||
    lowerMsg.includes('insufficient_quota') ||
    lowerMsg.includes('rate_limit') ||
    lowerMsg.includes('rate limit') ||
    lowerMsg.includes('429') ||
    lowerMsg.includes('quota')
  );
}

function isGeminiModelNotFoundError(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('not_found') ||
    lowerMsg.includes('model_not_found') ||
    lowerMsg.includes('404') ||
    lowerMsg.includes('no longer available') ||
    lowerMsg.includes('is not found') ||
    lowerMsg.includes('not supported for generatecontent')
  );
}

function isGeminiTransientError(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('503') ||
    lowerMsg.includes('unavailable') ||
    lowerMsg.includes('high demand') ||
    lowerMsg.includes('overloaded') ||
    lowerMsg.includes('500')
  );
}

function isThinkingUnsupportedError(lowerMsg: string): boolean {
  return (
    (lowerMsg.includes('400') || lowerMsg.includes('invalid_argument')) &&
    lowerMsg.includes('thinking')
  );
}

function isGeminiTimeoutError(lowerMsg: string): boolean {
  return (
    lowerMsg.includes('abort') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('waktu tunggu') ||
    lowerMsg.includes('etimedout') ||
    lowerMsg.includes('deadline_exceeded') ||
    lowerMsg.includes('504')
  );
}

async function discoverGeminiTextModels(
  ai: GoogleGenAI,
  alreadyTried: Set<string>
): Promise<string[]> {
  try {
    const pager = await ai.models.list({ config: { pageSize: 50 } });
    const candidates: string[] = [];
    for await (const item of pager) {
      const rawName = (item.name || '').replace(/^models\//, '').trim();
      if (!rawName) continue;
      const lower = rawName.toLowerCase();
      if (!lower.startsWith('gemini-')) continue;
      if (isDeprecatedGeminiModel(rawName)) continue;
      if (alreadyTried.has(rawName)) continue;
      if (
        lower.startsWith('gemini-2.5-') ||
        lower.includes('image') ||
        lower.includes('tts') ||
        lower.includes('live') ||
        lower.includes('transcribe') ||
        lower.includes('embedding') ||
        lower.includes('omni') ||
        lower.includes('genie') ||
        lower.includes('lyria') ||
        lower.includes('decision') ||
        lower.includes('antigravity') ||
        lower.includes('deep-research')
      ) {
        continue;
      }
      if (
        Array.isArray(item.supportedActions) &&
        item.supportedActions.length > 0 &&
        !item.supportedActions.includes('generateContent')
      ) {
        continue;
      }
      candidates.push(rawName);
    }
    candidates.sort((a, b) => {
      const score = (name: string) => {
        const l = name.toLowerCase();
        if (l.includes('hydrogen')) return 0;
        if (l.includes('flash-lite')) return 1;
        if (l.includes('flash')) return 2;
        if (l.includes('neon') || l.includes('carbon') || l.includes('argon') || l.includes('pro')) {
          return 4;
        }
        return 3;
      };
      return score(a) - score(b);
    });
    return candidates.slice(0, 4);
  } catch {
    return [];
  }
}

async function runGeminiWithModelFallback(params: {
  apiKey: string;
  primaryModel: string;
  totalTimeoutMs?: number;
  perAttemptTimeoutMs?: number;
  abortSignal?: AbortSignal;
  invoke: (
    ai: GoogleGenAI,
    model: string,
    allowThinking: boolean,
    abortSignal: AbortSignal
  ) => Promise<string>;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const staticCandidates = Array.from(
    new Set(
      [params.primaryModel, ...ACTIVE_GEMINI_FALLBACK_MODELS].filter(
        (m) => m && !isDeprecatedGeminiModel(m)
      )
    )
  );

  const totalBudgetMs = Math.max(15_000, params.totalTimeoutMs ?? 150_000);
  const startedAt = Date.now();
  const triedModels = new Set<string>();
  let timeoutErr: unknown = null;
  let quotaErr: unknown = null;
  let transientErr: unknown = null;
  let notFoundErr: unknown = null;
  let firstErr: unknown = null;

  const attemptModel = async (
    m: string,
    allowThinking: boolean,
    perAttemptCapMs: number
  ): Promise<string | null> => {
    triedModels.add(m);
    const elapsedMs = Date.now() - startedAt;
    const remainingMs = totalBudgetMs - elapsedMs;
    if (remainingMs <= 1_500 || params.abortSignal?.aborted) {
      throw new Error('Batas waktu tunggu permintaan AI terlampaui (timeout).');
    }
    const effectiveTimeoutMs = Math.max(4_000, Math.min(perAttemptCapMs, remainingMs));
    const scope = createTimedAbortScope(effectiveTimeoutMs, params.abortSignal);
    try {
      const text = await params.invoke(ai, m, allowThinking, scope.signal);
      if (text.trim()) {
        return text;
      }
      return null;
    } catch (err) {
      if (scope.didTimeout()) {
        throw new Error(
          `Model ${m} melebihi batas waktu tunggu (${Math.round(effectiveTimeoutMs / 1000)}s timeout).`
        );
      }
      const lower = getErrorLowerMessage(err);
      if (allowThinking && isThinkingUnsupportedError(lower) && !params.abortSignal?.aborted) {
        const retryScope = createTimedAbortScope(
          Math.max(4_000, totalBudgetMs - (Date.now() - startedAt)),
          params.abortSignal
        );
        try {
          const retryText = await params.invoke(ai, m, false, retryScope.signal);
          if (retryText.trim()) {
            return retryText;
          }
          return null;
        } finally {
          retryScope.cleanup();
        }
      }
      throw err;
    } finally {
      scope.cleanup();
    }
  };

  for (let idx = 0; idx < staticCandidates.length; idx++) {
    const m = staticCandidates[idx];
    const hasRemaining = idx < staticCandidates.length - 1;
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs <= 1_500 || params.abortSignal?.aborted) {
      break;
    }
    const perAttemptCapMs = params.perAttemptTimeoutMs
      ? Math.min(params.perAttemptTimeoutMs, remainingMs)
      : hasRemaining
      ? Math.min(28_000, Math.max(10_000, Math.floor(remainingMs * 0.45)))
      : remainingMs;

    try {
      const text = await attemptModel(m, true, perAttemptCapMs);
      if (text) {
        return { text, modelUsed: m };
      }
    } catch (err) {
      if (!firstErr) firstErr = err;
      if (params.abortSignal?.aborted) {
        throw err;
      }
      const lower = getErrorLowerMessage(err);
      if (isGeminiAuthError(lower)) {
        throw err;
      }
      if (isGeminiTimeoutError(lower)) {
        if (!timeoutErr) timeoutErr = err;
        continue;
      }
      if (isGeminiQuotaError(lower)) {
        if (!quotaErr) quotaErr = err;
        continue;
      }
      if (isGeminiTransientError(lower)) {
        if (!transientErr) transientErr = err;
        continue;
      }
      if (isGeminiModelNotFoundError(lower)) {
        if (!notFoundErr) notFoundErr = err;
        continue;
      }
      throw err;
    }
  }

  const remainingForDiscovery = totalBudgetMs - (Date.now() - startedAt);
  if (
    (notFoundErr || transientErr || quotaErr || timeoutErr) &&
    remainingForDiscovery > 4_000 &&
    !params.abortSignal?.aborted
  ) {
    const discovered = await discoverGeminiTextModels(ai, triedModels);
    for (let idx = 0; idx < discovered.length; idx++) {
      const m = discovered[idx];
      const remainingMs = totalBudgetMs - (Date.now() - startedAt);
      if (remainingMs <= 2_000 || params.abortSignal?.aborted) break;
      const capMs = params.perAttemptTimeoutMs
        ? Math.min(params.perAttemptTimeoutMs, remainingMs)
        : idx < discovered.length - 1
        ? Math.min(20_000, remainingMs)
        : remainingMs;
      try {
        const text = await attemptModel(m, false, capMs);
        if (text) {
          return { text, modelUsed: m };
        }
      } catch (err) {
        if (params.abortSignal?.aborted) throw err;
        const lower = getErrorLowerMessage(err);
        if (isGeminiAuthError(lower)) {
          throw err;
        }
        if (isGeminiTimeoutError(lower)) {
          if (!timeoutErr) timeoutErr = err;
          continue;
        }
        if (isGeminiQuotaError(lower)) {
          if (!quotaErr) quotaErr = err;
          continue;
        }
        if (isGeminiTransientError(lower)) {
          if (!transientErr) transientErr = err;
          continue;
        }
        if (isGeminiModelNotFoundError(lower)) {
          continue;
        }
        throw err;
      }
    }
  }

  throw (
    quotaErr ||
    transientErr ||
    timeoutErr ||
    notFoundErr ||
    firstErr ||
    new Error('Gagal menghasilkan respons dari Google Gemini.')
  );
}

export async function executeStructuredPrompt(params: {
  config: ResolvedAiConfig;
  prompt: string;
  systemInstruction: string;
  schema: Schema;
  thinkingConfig?: { thinkingLevel: ThinkingLevel };
  timeoutMs?: number;
  abortSignal?: AbortSignal;
}): Promise<string> {
  const result = await runGeminiWithModelFallback({
    apiKey: params.config.apiKey,
    primaryModel: params.config.model,
    totalTimeoutMs: params.timeoutMs,
    abortSignal: params.abortSignal,
    invoke: async (ai, model, allowThinking, abortSignal) => {
      const supportsThinking =
        allowThinking &&
        params.thinkingConfig &&
        (model.includes('gemini-4') || model.includes('gemini-3'));
      const response = await ai.models.generateContent({
        model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.schema,
          abortSignal,
          ...(supportsThinking ? { thinkingConfig: params.thinkingConfig } : {}),
        },
      });
      return response.text ?? '';
    },
  });
  return result.text;
}

export async function executePlainConnectionTest(config: ResolvedAiConfig): Promise<{
  ok: true;
  provider: string;
  providerLabel: string;
  modelUsed: string;
  responseSnippet: string;
}> {
  const result = await runGeminiWithModelFallback({
    apiKey: config.apiKey,
    primaryModel: config.model,
    totalTimeoutMs: 32_000,
    perAttemptTimeoutMs: 7_500,
    invoke: async (ai, model, _allowThinking, abortSignal) => {
      const response = await ai.models.generateContent({
        model,
        contents: 'Test connection. Reply with "OK".',
        config: { abortSignal },
      });
      return response.text ?? '';
    },
  });

  if (!result.text.trim()) {
    throw new Error('Google Gemini mengembalikan respons kosong.');
  }

  return {
    ok: true,
    provider: 'gemini',
    providerLabel: config.providerLabel,
    modelUsed: result.modelUsed,
    responseSnippet: result.text.trim().slice(0, 100),
  };
}

export function formatUniversalAiError(err: unknown, providerLabel = 'Google Gemini'): Error {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (isGeminiAuthError(lower)) {
    return Object.assign(
      new Error(
        `Autentikasi ${providerLabel} ditolak atau API Key tidak valid. Periksa kembali API Key Gemini Anda di menu Pengaturan atau beralih ke API Key Bawaan.`
      ),
      { statusCode: 401 }
    );
  }
  if (isGeminiQuotaError(lower)) {
    return Object.assign(
      new Error(
        `Batas penggunaan atau kuota ${providerLabel} sedang tercapai. Tunggu beberapa saat, periksa kuota API Key Gemini Anda, atau coba model yang lebih ringan.`
      ),
      { statusCode: 429 }
    );
  }
  if (isGeminiModelNotFoundError(lower)) {
    return Object.assign(
      new Error(
        `Model Gemini yang dipilih tidak tersedia untuk API Key ini (${providerLabel}). Pilih model Gemini yang didukung di menu Pengaturan.`
      ),
      { statusCode: 400 }
    );
  }
  if (isGeminiTransientError(lower)) {
    return Object.assign(
      new Error(
        `Server ${providerLabel} sedang mengalami lonjakan trafik sementara (503). Sistem sudah mencoba model cadangan, silakan coba lagi beberapa saat atau pilih model lain di menu Pengaturan.`
      ),
      { statusCode: 503 }
    );
  }
  if (isGeminiTimeoutError(lower)) {
    return Object.assign(
      new Error(
        'Permintaan ke Google Gemini melebihi batas waktu tunggu. Coba gunakan tingkat kedalaman Ringkas atau ulangi beberapa saat lagi.'
      ),
      { statusCode: 504 }
    );
  }
  return new Error(`Gagal memproses permintaan ${providerLabel}: ${msg}`);
}
