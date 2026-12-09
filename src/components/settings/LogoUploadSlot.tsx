import { useRef, useState, type ChangeEvent } from 'react';
import { ImagePlus, Link2, Trash2 } from 'lucide-react';
import { compressImageFileToPngDataUrl } from '../../utils/imageUpload';
import { isSafeUrl } from '../../utils/format';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface LogoUploadSlotProps {
  label: string;
  hint?: string;
  value: string;
  onChange: (nextValue: string) => void | Promise<void>;
  error?: string;
  disabled?: boolean;
}

export function LogoUploadSlot({
  label,
  hint,
  value,
  onChange,
  error,
  disabled = false,
}: LogoUploadSlotProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);

  const hasValidLogo = isSafeUrl(value);
  const isHttpUrl = value.trim().startsWith('http://') || value.trim().startsWith('https://');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLocalError(null);
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToPngDataUrl(file, 220);
      await onChange(dataUrl);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Gagal memproses gambar logo.');
    } finally {
      setUploading(false);
    }
  };

  const handleClear = async () => {
    setLocalError(null);
    await onChange('');
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/50 p-3.5 space-y-3">
      <div className="flex items-start gap-3">
        {hasValidLogo ? (
          <img
            src={value}
            alt={label}
            referrerPolicy="no-referrer"
            className="h-16 w-16 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 object-contain"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-400 dark:text-slate-500">
            <ImagePlus className="h-5 w-5" />
            <span className="mt-0.5 text-[10px] font-medium">Kosong</span>
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{label}</p>
            {hint && <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">{hint}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              loading={uploading}
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              icon={<ImagePlus className="h-3.5 w-3.5 text-[var(--app-primary)]" />}
            >
              {hasValidLogo ? 'Ganti Logo' : 'Unggah Logo'}
            </Button>

            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || uploading}
              onClick={() => setShowUrlInput((prev) => !prev)}
              icon={<Link2 className="h-3.5 w-3.5" />}
            >
              {showUrlInput ? 'Tutup URL' : 'Pakai URL'}
            </Button>

            {value.trim() && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled || uploading}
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
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
        onChange={handleFileChange}
        className="hidden"
      />

      {(showUrlInput || isHttpUrl) && (
        <Input
          aria-label={`URL ${label}`}
          placeholder="https://contoh.sch.id/logo.png"
          value={isHttpUrl ? value : ''}
          disabled={disabled || uploading}
          onChange={(e) => {
            setLocalError(null);
            void onChange(e.target.value);
          }}
          hint="Opsional: tempel tautan gambar langsung (http/https) atau unggah file di atas."
        />
      )}

      {(localError || error) && (
        <p className="text-xs text-red-600">{localError || error}</p>
      )}
    </div>
  );
}
