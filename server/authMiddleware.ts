import type { NextFunction, Request, Response } from 'express';
import { isPostgresConfigured } from '../src/db/index.ts';
import { getOrCreateUser } from '../src/db/users.ts';
import { adminAuth } from '../src/lib/firebase-admin.ts';

export interface AuthenticatedRequest extends Request {
  uid?: string;
  userEmail?: string | null;
}

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'Sesi autentikasi tidak ditemukan. Silakan masuk kembali dengan akun Google Anda.',
      });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Token autentikasi kosong.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);

    if (decoded.email_verified !== true) {
      res.status(403).json({
        error: 'Email akun Google belum terverifikasi.',
      });
      return;
    }

    if (isPostgresConfigured()) {
      try {
        await getOrCreateUser(decoded.uid, decoded.email ?? undefined);
      } catch (dbErr) {
        console.warn(
          'User upsert skipped due to database error:',
          dbErr instanceof Error ? dbErr.message : dbErr
        );
      }
    }

    req.uid = decoded.uid;
    req.userEmail = decoded.email ?? null;
    next();
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err
        ? Number((err as { statusCode?: number }).statusCode)
        : 401;
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    if (statusCode === 503 || statusCode === 500) {
      res.status(statusCode).json({
        error:
          err instanceof Error
            ? err.message
            : 'Layanan verifikasi sesi sedang bermasalah. Silakan coba beberapa saat lagi.',
      });
      return;
    }
    res.status(401).json({
      error: 'Sesi login Anda tidak valid atau sudah kedaluwarsa. Silakan muat ulang atau login kembali.',
    });
  }
}
