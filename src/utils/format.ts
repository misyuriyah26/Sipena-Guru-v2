export function formatDateId(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeId(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeImageDataUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return SAFE_DATA_IMAGE_RE.test(url.trim());
}

export function isSafeUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (isSafeImageDataUrl(trimmed)) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function mapErrorMessageToIndonesian(rawMsg: string): string {
  const lower = rawMsg.toLowerCase();

  if (lower.includes('auth/popup-blocked')) {
    return 'Pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba masuk lagi.';
  }
  if (lower.includes('auth/popup-closed-by-user')) {
    return 'Jendela masuk Google ditutup sebelum proses selesai. Silakan coba masuk kembali.';
  }
  if (lower.includes('auth/cancelled-popup-request')) {
    return 'Permintaan masuk sebelumnya masih diproses. Tutup jendela pop-up lama lalu klik tombol masuk sekali saja.';
  }
  if (lower.includes('auth/unauthorized-domain')) {
    return `Domain "${typeof window !== 'undefined' ? window.location.hostname : ''}" belum terdaftar di Authorized Domains Firebase Authentication.`;
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return 'Metode masuk Google belum diaktifkan pada proyek Firebase Authentication.';
  }
  if (lower.includes('auth/web-storage-unsupported')) {
    return 'Penyimpanan browser (cookie/storage) dinonaktifkan. Aktifkan cookie pihak ketiga atau buka di jendela browser utama.';
  }
  if (lower.includes('auth/internal-error')) {
    return 'Terjadi kendala saat membuka jendela autentikasi Google. Pastikan cookie dan pop-up diizinkan, lalu coba lagi.';
  }
  if (
    lower.includes('network-request-failed') ||
    lower.includes('failed to fetch') ||
    lower.includes('load failed') ||
    lower.includes('networkerror')
  ) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
  }
  return rawMsg;
}

export function extractErrorMessage(err: unknown, fallback = 'Terjadi kesalahan pada server.'): string {
  if (!err) return fallback;

  let raw = '';
  if (typeof err === 'string') {
    raw = err;
  } else if (err instanceof Error) {
    raw = err.message || fallback;
  } else if (
    typeof err === 'object' &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
  ) {
    raw = (err as { message: string }).message;
  } else {
    return fallback;
  }

  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return mapErrorMessageToIndonesian(parsed.error);
      }
    } catch {
      // Not JSON; fall through
    }
  }

  return mapErrorMessageToIndonesian(trimmed || fallback);
}

export function formatClassLabel(
  cls: { tingkat?: number | string | null; nama_rombel?: string | null } | null | undefined,
  style: 'space' | 'paren' | 'dot' = 'space'
): string {
  if (!cls) return '';
  const t = cls.tingkat !== undefined && cls.tingkat !== null ? String(cls.tingkat).trim() : '';
  const r = (cls.nama_rombel || '').trim();
  if (!t && !r) return '';
  if (!r) return `Kelas ${t}`;
  if (!t) return r.toLowerCase().startsWith('kelas') ? r : `Kelas ${r}`;

  const rLower = r.toLowerCase();
  const tLower = t.toLowerCase();
  if (rLower === tLower || rLower === `kelas ${tLower}`) {
    return `Kelas ${t}`;
  }
  if (rLower.startsWith(`kelas ${tLower}`)) {
    return r;
  }
  if (rLower.startsWith(tLower) && r.length <= 4 && !/^\d/.test(r.slice(tLower.length))) {
    if (style === 'space') return `Kelas ${r}`;
    if (style === 'dot') return `Kelas ${t} · ${r}`;
    return `Kelas ${t} (${r})`;
  }

  if (style === 'paren') return `Kelas ${t} (${r})`;
  if (style === 'dot') return `Kelas ${t} · ${r}`;
  return `Kelas ${t} ${r}`;
}

export function dedupeClassText(text: string): string {
  if (!text) return text;
  const unitGuard =
    '(?!\\s*(?:siswa|anak|orang|peserta|jp|jam|pekan|minggu|hari|bulan|mapel|tp|butir|soal|pertemuan|baris|lembar|dokumen|kartu)\\b)';
  return text
    .replace(/\b(Kelas)\s+([1-6])\s*\(\s*(?:Kelas\s+)?\2\s*\)/gi, '$1 $2')
    .replace(new RegExp(`\\b(Kelas)\\s+([1-6])\\s+(?:Kelas\\s+)?\\2\\b${unitGuard}`, 'gi'), '$1 $2')
    .replace(new RegExp(`\\b(Kelas)\\s+([1-6])\\s*·\\s*(?:Kelas\\s+)?\\2\\b${unitGuard}`, 'gi'), '$1 $2');
}
