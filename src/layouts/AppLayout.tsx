import { useState, type ReactNode } from 'react';
import type { AppRouteKey } from '../types/navigation';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';

interface AppLayoutProps {
  activeRoute: AppRouteKey;
  onNavigate: (route: AppRouteKey) => void;
  children: ReactNode;
}

export function AppLayout({ activeRoute, onNavigate, children }: AppLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden flex bg-[var(--app-canvas)] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={onNavigate}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 max-w-full flex-1 flex-col">
        <Header
          activeRoute={activeRoute}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onNavigate={onNavigate}
        />
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full min-w-0 max-w-[1280px]">{children}</div>
        </main>
        <footer className="border-t border-[var(--app-border)] bg-[var(--app-header-bg)] px-4 py-3.5 sm:px-6 lg:px-8 transition-colors duration-200">
          <div className="mx-auto flex max-w-[1280px] flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>SIPENA-MISP — Sistem Pintar Perangkat Ajar MI Syuriyah Pebatan</span>
            <span>Satu Aplikasi, Semua Perangkat Ajar.</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
