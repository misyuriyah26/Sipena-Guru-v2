import crypto from 'node:crypto';
import fs from 'node:fs';

export interface DecodedFirebaseToken {
  uid: string;
  sub: string;
  email?: string;
  email_verified?: boolean;
  aud: string;
  iss: string;
  iat: number;
  exp: number;
  auth_time?: number;
  [key: string]: unknown;
}

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let cacheExpiresAt = 0;

function resolveFirebaseProjectId(): string {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;

  try {
    const configUrl = new URL('../../firebase-applet-config.json', import.meta.url);
    const parsed = JSON.parse(fs.readFileSync(configUrl, 'utf8')) as { projectId?: string };
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // Fallback when config JSON is not traced in serverless deployment
  }

  return 'gen-lang-client-0666680047';
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 3600;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && now < cacheExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    if (Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    throw new Error(`Gagal mengambil sertifikat publik Firebase (HTTP ${res.status}).`);
  }

  const json = (await res.json()) as Record<string, string>;
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedCerts = json;
  cacheExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const jsonStr = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(jsonStr) as T;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<DecodedFirebaseToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error('Format token Firebase ID tidak valid.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Header JWT Firebase tidak valid (alg/kid).');
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Kunci publik Firebase untuk token ini tidak ditemukan.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = Buffer.from(signatureB64, 'base64url');
  const isValidSignature = verifier.verify(certPem, signature);
  if (!isValidSignature) {
    throw new Error('Tanda tangan token Firebase tidak valid.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const projectId = resolveFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const skewSec = 300;

  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : Infinity;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : undefined;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';

  if (exp <= nowSec) {
    throw new Error('Token Firebase sudah kedaluwarsa.');
  }
  if (iat > nowSec + skewSec) {
    throw new Error('Waktu penerbitan token Firebase (iat) belum valid.');
  }
  if (authTime !== undefined && authTime > nowSec + skewSec) {
    throw new Error('Waktu autentikasi token Firebase (auth_time) belum valid.');
  }
  if (aud !== projectId) {
    throw new Error('Audience token Firebase tidak sesuai dengan proyek aplikasi.');
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Issuer token Firebase tidak valid.');
  }
  if (!sub || sub.length > 128) {
    throw new Error('Subject (uid) token Firebase tidak valid.');
  }

  return {
    ...(payload as DecodedFirebaseToken),
    uid: sub,
    sub,
    aud,
    iss,
    iat,
    exp,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: payload.email_verified === true,
  };
}

export const adminAuth = {
  verifyIdToken: verifyFirebaseIdToken,
};
