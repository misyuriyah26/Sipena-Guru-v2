import { auth } from './firebase';
import { handleFirestoreDbRequest } from './firestoreFallback';
import { getGeminiRequestHeaders } from '../utils/aiProviders';

let useFirestoreFallback = true;

export function isUsingFirestoreFallback(): boolean {
  return useFirestoreFallback;
}

export async function getAuthToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Anda belum masuk. Silakan login terlebih dahulu.');
  }
  return user.getIdToken();
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const isDbPath = path.startsWith('/api/db');

  if (isDbPath && useFirestoreFallback) {
    return handleFirestoreDbRequest<T>(path, method, options.body);
  }

  const token = await getAuthToken();
  const isAiPath = path.startsWith('/api/ai/') || path.startsWith('/api/documents/');
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(isAiPath ? getGeminiRequestHeaders(auth.currentUser?.uid) : {}),
  };
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify(options.body);
  }

  const res = await fetch(path, {
    method,
    headers,
    body: bodyStr,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const payload = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
  } & T;

  if (isDbPath) {
    const isDbNotConfigured = res.status === 503 && payload?.code === 'DB_NOT_CONFIGURED';
    const isVercelRouteMissing =
      res.status === 404 && (!isJson || !payload?.error || payload.error.includes('Cannot GET'));

    if (isDbNotConfigured || isVercelRouteMissing) {
      console.info(
        `Mengalihkan penyimpanan database ke Cloud Firestore (HTTP ${res.status}${
          payload?.code ? ` - ${payload.code}` : ''
        }).`
      );
      useFirestoreFallback = true;
      return handleFirestoreDbRequest<T>(path, method, options.body);
    }
  }

  if (!res.ok) {
    throw new Error(payload.error || `Permintaan gagal (HTTP ${res.status}).`);
  }
  return payload;
}

