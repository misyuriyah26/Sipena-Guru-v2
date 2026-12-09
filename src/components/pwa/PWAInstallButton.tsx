import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        title="Pasang aplikasi SIPENA-MISP ke perangkat Anda"
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[var(--app-primary)] px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Panduan pasang SIPENA-MISP di iPhone / iPad"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--app-primary-soft-border)] bg-[var(--app-primary-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--app-primary-soft-text)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span className={compact ? 'hidden sm:inline' : ''}>Pasang di iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/logo-sipena-misp.png"
                    alt="Logo SIPENA-MISP"
                    className="h-11 w-11 rounded-xl object-contain shrink-0"
                  />
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Pasang SIPENA-MISP
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Panduan Safari iPhone / iPad
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Tutup panduan instalasi"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    1
                  </span>
                  <span>
                    Ketuk tombol <strong className="inline-flex items-center gap-1"><Share className="h-3.5 w-3.5" /> Bagikan (Share)</strong> di bilah bawah Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    2
                  </span>
                  <span>
                    Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    3
                  </span>
                  <span>
                    Ketuk <strong>Tambah</strong> untuk menampilkan ikon <strong>SIPENA-MISP</strong> di layar utama.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[var(--app-primary)] py-2.5 text-sm font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Mode Offline — Menggunakan cache lokal SIPENA-MISP.</span>
    </div>
  );
}
