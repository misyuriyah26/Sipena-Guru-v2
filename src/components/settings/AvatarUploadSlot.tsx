import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Check, Link2, RotateCcw, Trash2, User } from 'lucide-react';
import { optionalAvatarUrl } from '../../lib/validators';
import { isSafeUrl } from '../../utils/format';
import { compressAvatarFileToDataUrl } from '../../utils/imageUpload';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface AvatarUploadSlotProps {
  value: string;
  displayName: string;
  googlePhotoUrl?: string | null;
  onChange: (nextValue: string) => Promise<void> | void;
  disabled?: boolean;
  saving?: boolean;
}

export function AvatarUploadSlot({
  value,
  displayName,
  googlePhotoUrl,
  onChange,
  disabled = false,
  saving = false,
}: AvatarUploadSlotProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
    const trimmed = value.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      setUrlDraft(trimmed);
    } else if (!trimmed) {
      setUrlDraft('');
    }
  }, [value]);

  const busy = disabled || saving || processing;
  const hasValidAvatar = Boolean(value.trim()) && isSafeUrl(value) && !imgError;
  const cleanGoogleUrl = (googlePhotoUrl ?? '').trim();
  const canRestoreGooglePhoto =
    Boolean(cleanGoogleUrl) &&
    isSafeUrl(cleanGoogleUrl) &&
    value.trim() !== cleanGoogleUrl;

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    setProcessing(true);
    try {
      const dataUrl = await compressAvatarFileToDataUrl(file, 256);
      setShowUrlInput(false);
      await onChange(dataUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal memproses foto profil.');
    } finally {
      setProcessing(false);
    }
  };

  const handleApplyUrl = async () => {
    const trimmed = urlDraft.trim();
    const parsed = optionalAvatarUrl.safeParse(trimmed);
    if (!parsed.success) {
      setLocalError(parsed.error.issues[0]?.message ?? 'URL foto profil tidak valid.');
      return;
    }
    if (!trimmed) {
      setLocalError('Masukkan URL gambar terlebih dahulu atau klik Hapus.');
      return;
    }
    setLocalError(null);
    setProcessing(true);
    try {
      await onChange(trimmed);
      setShowUrlInput(false);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal menyimpan URL foto profil.');
    } finally {
      setProcessing(false);
    }
  };

  const handleRestoreGoogle = async () => {
    if (!canRestoreGooglePhoto) return;
    setLocalError(null);
    setProcessing(true);
    try {
      setShowUrlInput(false);
      await onChange(cleanGoogleUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal memulihkan foto Google.');
    } finally {
      setProcessing(false);
    }
  };

  const handleClear = async () => {
    setLocalError(null);
    setProcessing(true);
    try {
      setUrlDraft('');
      setShowUrlInput(false);
      await onChange('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal menghapus foto profil.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="relative h-20 w-20 shrink-0">
          {hasValidAvatar ? (
            <img
              src={value}
              alt={`Foto profil ${displayName || 'pengguna'}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-20 w-20 rounded-full object-cover border-2 border-[var(--app-primary-soft-border)] bg-white dark:bg-slate-900 shadow-xs"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-dashed border-[var(--app-primary-soft-border)] bg-[var(--app-primary-soft)] text-xl font-bold text-[var(--app-primary-soft-text)]">
              {initials || <User className="h-8 w-8" />}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Foto Profil Akun</p>
            <p className="text-xs leading-snug text-slate-500 dark:text-slate-400">
              Unggah foto dari perangkat (JPG, PNG, WebP, maks. 6 MB) atau gunakan tautan gambar. Otomatis tampil di bilah atas aplikasi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={busy}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              icon={<Camera className="h-3.5 w-3.5 text-[var(--app-primary)]" />}
            >
              {hasValidAvatar ? 'Ganti Foto' : 'Unggah Foto'}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setLocalError(null);
                setShowUrlInput((prev) => !prev);
              }}
              icon={<Link2 className="h-3.5 w-3.5" />}
            >
              {showUrlInput ? 'Tutup URL' : 'Pakai URL'}
            </Button>

            {canRestoreGooglePhoto && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={handleRestoreGoogle}
                icon={<RotateCcw className="h-3.5 w-3.5" />}
              >
                Foto Google
              </Button>
            )}

            {value.trim() && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={handleClear}
                className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300"
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Hapus
              </Button>
            )}
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />

      {showUrlInput && (
        <div className="flex flex-col sm:flex-row sm:items-end gap-2 pt-1">
          <div className="flex-1 min-w-0">
            <Input
              aria-label="URL Foto Profil"
              placeholder="https://contoh.sch.id/foto-guru.jpg"
              value={urlDraft}
              disabled={busy}
              onChange={(e) => {
                setLocalError(null);
                setUrlDraft(e.target.value);
              }}
              hint="Tempel tautan gambar langsung (http/https) lalu klik Terapkan."
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="primary"
            disabled={busy}
            loading={busy}
            onClick={handleApplyUrl}
            icon={<Check className="h-3.5 w-3.5" />}
            className="sm:mb-[22px] shrink-0"
          >
            Terapkan
          </Button>
        </div>
      )}

      {localError && <p className="text-xs text-red-600 dark:text-red-400">{localError}</p>}
    </div>
  );
}
