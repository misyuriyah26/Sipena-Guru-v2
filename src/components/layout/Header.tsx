import { useEffect, useState } from 'react';
import { ChevronRight, HelpCircle, LogOut, Menu, Moon, Sun, User } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useColorMode } from '../../hooks/useColorMode';
import { useToast } from '../../hooks/useToast';
import type { AppRouteKey } from '../../types/navigation';
import { isSafeUrl } from '../../utils/format';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { UserGuideModal } from '../ui/UserGuideModal';
import { ROUTE_BREADCRUMBS } from './navigationConfig';

interface HeaderProps {
  activeRoute: AppRouteKey;
  onOpenMobileMenu: () => void;
  onNavigate: (route: AppRouteKey) => void;
}

export function Header({ activeRoute, onOpenMobileMenu, onNavigate }: HeaderProps) {
  const { user, profile, signOut } = useAuth();
  const { isDark, toggleColorMode } = useColorMode();
  const { showToast } = useToast();
  const [signingOut, setSigningOut] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  const crumbs = ROUTE_BREADCRUMBS[activeRoute] ?? ['Dashboard'];
  const displayName =
    profile?.full_name ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Guru MI';
  const displayEmail = profile?.email || user?.email || '';
  const avatarUrl = profile ? (profile.avatar_url ?? '') : (user?.photoURL ?? '');

  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarUrl]);

  const showAvatarImage = Boolean(avatarUrl.trim()) && isSafeUrl(avatarUrl) && !avatarLoadError;

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p: string) => p[0]?.toUpperCase())
    .join('');

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await signOut();
      showToast({
        variant: 'info',
        title: 'Sesi berakhir',
        description: 'Anda berhasil keluar dari SIPENA-MISP.',
      });
    } catch {
      showToast({
        variant: 'error',
        title: 'Gagal keluar',
        description: 'Silakan coba lagi.',
      });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--app-border)] bg-[var(--app-header-bg)] px-4 sm:px-6 transition-colors duration-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Buka menu navigasi"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 lg:hidden cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="hidden sm:inline font-semibold text-[var(--app-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              SIPENA-MISP
            </button>
            {crumbs.map((crumb, idx) => {
              const isLast = idx === crumbs.length - 1;
              return (
                <span key={crumb} className="flex items-center gap-1.5 min-w-0">
                  <ChevronRight className="hidden sm:inline h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0" />
                  {idx > 0 && <ChevronRight className="sm:hidden h-4 w-4 text-slate-300 dark:text-slate-600 shrink-0" />}
                  <span
                    className={`truncate ${
                      isLast
                        ? 'font-semibold text-slate-900 dark:text-slate-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {crumb}
                  </span>
                </span>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />

          <button
            type="button"
            onClick={toggleColorMode}
            aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            title={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[var(--app-primary-soft)] hover:text-[var(--app-primary-soft-text)] hover:border-[var(--app-primary-soft-border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDark ? (
              <Sun className="h-3.5 w-3.5 text-amber-400" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-[var(--app-primary)]" />
            )}
            <span className="hidden md:inline">{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            title="Panduan Penggunaan SIPENA-MISP (15 Langkah)"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-[var(--app-primary-soft)] hover:text-[var(--app-primary-soft-text)] hover:border-[var(--app-primary-soft-border)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[var(--app-primary)]" />
            <span className="hidden sm:inline">Panduan</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pengaturan')}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
            title="Pengaturan profil & aplikasi"
          >
            {showAvatarImage ? (
              <img
                src={avatarUrl}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarLoadError(true)}
                className="h-9 w-9 shrink-0 rounded-full object-cover border border-[var(--app-primary-soft-border)] bg-white dark:bg-slate-900"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--app-primary-soft)] text-xs font-bold text-[var(--app-primary-soft-text)] border border-[var(--app-primary-soft-border)]">
                {initials || <User className="h-4 w-4" />}
              </div>
            )}
            <div className="hidden md:block min-w-0 max-w-[180px]">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
                {displayName}
              </p>
              {displayEmail && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{displayEmail}</p>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            disabled={signingOut}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300 hover:border-red-200 dark:hover:border-red-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{signingOut ? 'Keluar...' : 'Keluar'}</span>
          </button>
        </div>
      </header>

      <UserGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
