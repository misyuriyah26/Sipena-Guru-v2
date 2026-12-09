import { useState } from 'react';
import { Award, BookOpen, CheckCircle2, GraduationCap, Lock, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { PWAInstallButton } from '../components/pwa/PWAInstallButton';
import { Button } from '../components/ui/Button';
import { useColorMode } from '../hooks/useColorMode';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import { authService } from '../services/authService';
import { extractErrorMessage } from '../utils/format';

export function LoginPage() {
  const { showToast } = useToast();
  const { isDark, toggleColorMode } = useColorMode();
  const { signInLocalTeacher } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await authService.signInWithGoogle();
      showToast({
        variant: 'success',
        title: 'Berhasil masuk',
        description: 'Selamat datang di ruang kerja pribadi SIPENA-MISP.',
      });
    } catch (err) {
      setErrorMessage(
        extractErrorMessage(
          err,
          'Gagal masuk menggunakan akun Google (403/Popup diblokir). Silakan gunakan tombol Masuk Instan di bawah.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestLogin = () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      signInLocalTeacher();
      showToast({
        variant: 'success',
        title: 'Berhasil Masuk Instan',
        description: 'Selamat datang di ruang kerja SIPENA-MISP.',
      });
    } catch (err) {
      setErrorMessage('Gagal masuk instan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--app-canvas)] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 transition-colors duration-200">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-emerald-900/10 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        {/* Left Madrasah Identity & Features Panel */}
        <div className="lg:col-span-7 bg-gradient-to-br from-[#064e3b] via-[#0f764a] to-[#047857] dark:from-[#042f24] dark:via-[#064e3b] dark:to-[#065f46] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute -right-16 -bottom-16 h-64 w-64 rounded-full bg-emerald-600/20 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -top-16 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-8">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full shadow-lg overflow-hidden">
                <img
                  src="/logo-sipena-misp.png"
                  alt="Logo SIPENA-MISP"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[#fcd34d]/20 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#fcd34d] uppercase">
                    MI Syuriyah Pebatan
                  </span>
                  <span className="text-xs text-emerald-200">Kurikulum Merdeka</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1">
                  SIPENA-<span className="text-[#fcd34d]">MISP</span>
                </h1>
                <p className="text-xs sm:text-sm text-emerald-100 font-medium">
                  Sistem Administrasi &amp; Perangkat Ajar Guru MI Syuriyah Pebatan
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold leading-snug text-white">
                Satu Ruang Kerja Pintar untuk Seluruh Perangkat Ajar &amp; Rapor MI.
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-emerald-50/90">
                Dirancang khusus untuk guru Kelas 1 sampai 6 Madrasah Ibtidaiyah. Mengelola Prota, Promes, ATP, TP, Modul Ajar, Asasmen Formatif per TP, hingga Rapor Kurikulum Merdeka secara otomatis, rapi, dan profesional.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="flex items-start gap-2.5 rounded-xl bg-white/10 p-3 backdrop-blur-xs border border-white/10">
                <GraduationCap className="h-5 w-5 text-[#fcd34d] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Fase A, B &amp; C Lengkap</p>
                  <p className="text-[11px] text-emerald-100/80">Kelas 1 hingga Kelas 6 MI</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-white/10 p-3 backdrop-blur-xs border border-white/10">
                <Award className="h-5 w-5 text-[#fcd34d] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold text-white">Format Cetak Resmi</p>
                  <p className="text-[11px] text-emerald-100/80">Kop Madrasah &amp; TTD Kepala</p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 mt-10 border-t border-white/15 pt-5 flex items-center justify-between text-xs text-emerald-100/90">
            <span className="flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-4 w-4 text-[#fcd34d]" />
              Cloud Firestore Terisolasi &amp; Aman
            </span>
            <span>Versi 3.5 Resmi MI</span>
          </div>
        </div>

        {/* Right Sign-In Panel */}
        <div className="lg:col-span-5 p-8 sm:p-12 flex flex-col justify-center bg-white dark:bg-slate-900">
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-[#0f764a] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <Sparkles className="h-3.5 w-3.5" />
                Autentikasi Guru Madrasah
              </span>
              <div className="flex items-center gap-2">
                <PWAInstallButton compact />
                <button
                  type="button"
                  onClick={toggleColorMode}
                  aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  {isDark ? (
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <Moon className="h-3.5 w-3.5 text-[#0f764a]" />
                  )}
                  <span>{isDark ? 'Terang' : 'Gelap'}</span>
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Masuk ke Akun Anda
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                Masuk menggunakan akun Google terverifikasi Anda untuk mengakses seluruh data perangkat ajar dan nilai siswa.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-950/50 p-3.5 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                {errorMessage}
              </div>
            )}

            <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/60 p-4 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                <CheckCircle2 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0" />
                <span>Penyimpanan Cloud Otomatis</span>
              </div>
              <p className="leading-relaxed">
                Data madrasah, profil guru, rencana pembelajaran, dan rekap nilai tersinkronisasi secara real-time di akun Google pribadi Anda.
              </p>
            </div>

            <Button
              type="button"
              size="lg"
              loading={submitting}
              onClick={handleGoogleLogin}
              className="w-full justify-center py-3.5 text-sm font-semibold shadow-md hover:shadow-lg transition-all"
            >
              Masuk dengan Akun Google
            </Button>

            <Button
              type="button"
              size="lg"
              loading={submitting}
              onClick={handleGuestLogin}
              className="w-full justify-center py-3.5 text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white shadow-md hover:shadow-lg transition-all"
            >
              Masuk Instan Guru MI (Lewati Google 403 &amp; Pop-up)
            </Button>

            <div className="flex items-center justify-between pt-4 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                SSL 256-bit Secure
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#0f764a] dark:text-emerald-400 font-semibold">
                <BookOpen className="h-3.5 w-3.5" />
                Khusus Guru MI
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
