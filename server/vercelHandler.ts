import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express, Request, Response } from 'express';
import { createApiApp } from './app.ts';

let cachedApp: Express | null = null;

function getApiApp(): Express {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}

function normalizeVercelApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');

  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__path');
  }

  let pathname = parsed.pathname;

  if (
    pathname === '/api/index' ||
    pathname === '/api/index.mjs' ||
    pathname === '/api' ||
    pathname === '/'
  ) {
    if (rewrittenPath) {
      const cleaned = rewrittenPath.replace(/^\/+/, '');
      pathname = cleaned.startsWith('api/') ? `/${cleaned}` : `/api/${cleaned}`;
    } else {
      const origHeader =
        req.headers['x-vercel-original-url'] ||
        req.headers['x-invoke-path'] ||
        req.headers['x-forwarded-uri'];
      const origStr = Array.isArray(origHeader) ? origHeader[0] : origHeader;
      if (
        origStr &&
        origStr.startsWith('/api/') &&
        origStr !== '/api/index' &&
        origStr !== '/api/index.mjs'
      ) {
        pathname = new URL(origStr, 'http://localhost').pathname;
      }
    }
  } else if (!pathname.startsWith('/api/')) {
    pathname = `/api${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
  }

  const qs = parsed.searchParams.toString();
  req.url = qs ? `${pathname}?${qs}` : pathname;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    normalizeVercelApiUrl(req);

    // If Vercel's Node runtime already consumed the request stream into req.body,
    // mark _body = true so Express's express.json() middleware reuses it instead of
    // attempting to re-read an ended stream.
    const reqAny = req as IncomingMessage & {
      readableEnded?: boolean;
      body?: unknown;
      _body?: boolean;
    };
    if (reqAny.readableEnded && reqAny.body !== undefined && reqAny._body !== true) {
      reqAny._body = true;
    }

    const app = getApiApp();
    await new Promise<void>((resolve, reject) => {
      const onDone = () => {
        res.removeListener('finish', onDone);
        res.removeListener('close', onDone);
        res.removeListener('error', onError);
        resolve();
      };
      const onError = (err: Error) => {
        res.removeListener('finish', onDone);
        res.removeListener('close', onDone);
        res.removeListener('error', onError);
        reject(err);
      };
      res.once('finish', onDone);
      res.once('close', onDone);
      res.once('error', onError);

      app(req as unknown as Request, res as unknown as Response);
    });
  } catch (err) {
    console.error('[Vercel API Handler Error]', err);
    if (!res.headersSent && !res.writableEnded) {
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan internal pada fungsi API server.';
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: message }));
    }
  }
}
