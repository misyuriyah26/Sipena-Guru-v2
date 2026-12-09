export function validateSafeExternalBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw Object.assign(
      new Error('Format Base URL endpoint AI tidak valid. Contoh: https://api.openai.com/v1'),
      { statusCode: 400 }
    );
  }

  if (parsed.protocol !== 'https:') {
    throw Object.assign(
      new Error('Base URL endpoint AI harus menggunakan protokol HTTPS demi keamanan kunci API Anda.'),
      { statusCode: 400 }
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.startsWith('127.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80')
  ) {
    throw Object.assign(
      new Error('Base URL tidak boleh mengarah ke alamat jaringan lokal atau privat.'),
      { statusCode: 400 }
    );
  }

  return parsed.toString().replace(/\/+$/, '');
}
