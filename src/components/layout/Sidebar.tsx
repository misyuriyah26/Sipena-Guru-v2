import { useState, type ReactNode } from 'react';
import {
  Archive,
  Award,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Bot,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  Layers,
  LayoutDashboard,
  NotebookPen,
  Settings,
  UserCheck,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import type { AppRouteKey } from '../../types/navigation';
import { SIDEBAR_GROUPS } from './navigationConfig';

interface SidebarProps {
  activeRoute: AppRouteKey;
  onNavigate: (route: AppRouteKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const ROUTE_ICONS: Record<string, ReactNode> = {
  dashboard: <LayoutDashboard className="h-4 w-4 shrink-0" />,
  madrasah: <Building2 className="h-4 w-4 shrink-0" />,
  teachers: <Users className="h-4 w-4 shrink-0" />,
  'academic-years': <CalendarDays className="h-4 w-4 shrink-0" />,
  classes: <GraduationCap className="h-4 w-4 shrink-0" />,
  students: <UsersRound className="h-4 w-4 shrink-0" />,
  subjects: <BookOpen className="h-4 w-4 shrink-0" />,
  perencanaan: <Layers className="h-4 w-4 shrink-0" />,
  program: <FolderKanban className="h-4 w-4 shrink-0" />,
  'modul-ajar': <BookMarked className="h-4 w-4 shrink-0" />,
  asesmen: <ClipboardCheck className="h-4 w-4 shrink-0" />,
  lkpd: <NotebookPen className="h-4 w-4 shrink-0" />,
  'bahan-ajar': <FileText className="h-4 w-4 shrink-0" />,
  'absensi-siswa': <UserCheck className="h-4 w-4 shrink-0" />,
  'bimbingan-konseling': <HeartHandshake className="h-4 w-4 shrink-0" />,
  'pkb-kinerja': <Award className="h-4 w-4 shrink-0" />,
  'jadwal-mengajar': <CalendarDays className="h-4 w-4 shrink-0" />,
  'administrasi-guru': <FileSpreadsheet className="h-4 w-4 shrink-0" />,
  'laporan-hasil-belajar': <Award className="h-4 w-4 shrink-0" />,
  'input-nilai-rapot': <BookOpenCheck className="h-4 w-4 shrink-0" />,
  'ai-assistant': <Bot className="h-4 w-4 shrink-0" />,
  'arsip-dokumen': <Archive className="h-4 w-4 shrink-0" />,
  'template-dokumen': <FileText className="h-4 w-4 shrink-0" />,
  pengaturan: <Settings className="h-4 w-4 shrink-0" />,
};

export function Sidebar({
  activeRoute,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    perencanaan: true,
    program: true,
  });

  const toggleGroup = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSelect = (key: AppRouteKey) => {
    onNavigate(key);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex h-full flex-col bg-[var(--app-sidebar-bg)] border-r border-[var(--app-sidebar-border)] transition-colors duration-200">
      {/* Brand Block */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--app-sidebar-border)] px-5 py-4">
        <button
          type="button"
          onClick={() => handleSelect('dashboard')}
          className="flex items-center gap-3 text-left focus:outline-none cursor-pointer"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-xs overflow-hidden">
            <img
              src="/logo-sipena-misp.png"
              alt="Logo SIPENA-MISP"
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-[var(--app-sidebar-strong)] leading-tight">
              SIPENA-<span className="text-[var(--app-accent)]">MISP</span>
            </div>
            <p className="text-[11px] font-medium text-[var(--app-sidebar-muted)] truncate">
              MI Syuriyah Pebatan
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden rounded-lg p-1.5 text-[var(--app-sidebar-muted)] hover:bg-[var(--app-sidebar-hover)] hover:text-[var(--app-sidebar-strong)] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Menu utama">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.groupLabel}>
            <div className="px-3 pb-1.5 text-[11px] font-semibold tracking-wide text-[var(--app-sidebar-muted)]">
              {group.groupLabel}
            </div>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                if (item.children && item.children.length > 0) {
                  const isOpen = expanded[item.id] ?? false;
                  const hasActiveChild = item.children.some((c) => c.key === activeRoute);

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleGroup(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                          hasActiveChild
                            ? 'text-[var(--app-sidebar-group-active-text)] bg-[var(--app-sidebar-group-active-bg)]'
                            : 'text-[var(--app-sidebar-text)] hover:bg-[var(--app-sidebar-hover)] hover:text-[var(--app-sidebar-strong)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          {ROUTE_ICONS[item.id]}
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-sidebar-muted)]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-sidebar-muted)]" />
                        )}
                      </button>

                      {isOpen && (
                        <ul className="mt-0.5 space-y-0.5 pl-7 border-l border-[var(--app-sidebar-sub-border)] ml-5">
                          {item.children.map((child) => {
                            const isActive = activeRoute === child.key;
                            return (
                              <li key={child.key}>
                                <button
                                  type="button"
                                  onClick={() => handleSelect(child.key)}
                                  className={`flex w-full items-center rounded-lg px-2.5 py-1.5 text-[13px] transition-colors text-left cursor-pointer ${
                                    isActive
                                      ? 'bg-[var(--app-primary)] font-semibold text-white'
                                      : 'font-medium text-[var(--app-sidebar-text)] hover:bg-[var(--app-sidebar-hover)] hover:text-[var(--app-sidebar-strong)]'
                                  }`}
                                >
                                  <span className="truncate">{child.label}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                }

                const key = item.key as AppRouteKey;
                const isActive = activeRoute === key;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(key)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors text-left cursor-pointer ${
                        isActive
                          ? 'bg-[var(--app-primary)] font-semibold text-white'
                          : 'font-medium text-[var(--app-sidebar-text)] hover:bg-[var(--app-sidebar-hover)] hover:text-[var(--app-sidebar-strong)]'
                      }`}
                    >
                      {ROUTE_ICONS[item.id]}
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-[272px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {navContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/45"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full">{navContent}</aside>
        </div>
      )}
    </>
  );
}
