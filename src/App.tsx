/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { OfflineIndicator } from './components/pwa/PWAInstallButton';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { ToastContainer } from './components/ui/ToastContainer';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { LearningContextProvider } from './hooks/useLearningContext';
import { ToastProvider } from './hooks/useToast';
import { AppLayout } from './layouts/AppLayout';
import { AcademicYearsPage } from './pages/AcademicYearsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { LearningGameCenterPage } from './pages/LearningGameCenterPage';
import { AsesmenPage } from './pages/AsesmenPage';
import { BahanAjarPage } from './pages/BahanAjarPage';
import { BkPage } from './pages/BkPage';
import { ClassesPage } from './pages/ClassesPage';
import { PkbKinerjaPage } from './pages/PkbKinerjaPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocumentArchivePage } from './pages/DocumentArchivePage';
import { GradeAndRaportPage } from './pages/GradeAndRaportPage';
import { LkpdPage } from './pages/LkpdPage';
import { LoginPage } from './pages/LoginPage';
import { MadrasahPage } from './pages/MadrasahPage';
import { ModulAjarPage } from './pages/ModulAjarPage';
import { PlanningWorkspacePage } from './pages/PlanningWorkspacePage';
import { ProgramWorkspacePage } from './pages/ProgramWorkspacePage';
import { SettingsPage } from './pages/SettingsPage';
import { StudentAttendancePage } from './pages/StudentAttendancePage';
import { StudentReportPage } from './pages/StudentReportPage';
import { StudentsPage } from './pages/StudentsPage';
import { StudentPlayPage } from './pages/StudentPlayPage';
import { SubjectsPage } from './pages/SubjectsPage';
import { TeacherAdminPage } from './pages/TeacherAdminPage';
import { TeacherSchedulePage } from './pages/TeacherSchedulePage';
import { TeachersPage } from './pages/TeachersPage';
import { TemplatesPage } from './pages/TemplatesPage';
import type { AppRouteKey } from './types/navigation';

const VALID_ROUTES: Set<AppRouteKey> = new Set([
  'dashboard',
  'madrasah',
  'teachers',
  'academic-years',
  'classes',
  'students',
  'subjects',
  'planning-cp',
  'planning-tp',
  'planning-atp',
  'program-kaldik',
  'program-rpe',
  'program-prota',
  'program-promes',
  'program-kktp',
  'modul-ajar',
  'asesmen',
  'lkpd',
  'bahan-ajar',
  'absensi-siswa',
  'bimbingan-konseling',
  'pkb-kinerja',
  'jadwal-mengajar',
  'administrasi-guru',
  'laporan-hasil-belajar',
  'input-nilai-rapot',
  'ai-assistant',
  'learning-game-center',
  'arsip-dokumen',
  'template-dokumen',
  'pengaturan',
]);

function readInitialRoute(): AppRouteKey {
  const hash = window.location.hash.replace(/^#\/?/, '') as AppRouteKey;
  return VALID_ROUTES.has(hash) ? hash : 'dashboard';
}

function ProtectedRouter() {
  const { loading, user } = useAuth();
  const [activeRoute, setActiveRoute] = useState<AppRouteKey>(readInitialRoute);
  const [archiveAction, setArchiveAction] = useState<{
    openCreateDocument?: boolean;
    jenisDokumen?: string;
  }>({});

  useEffect(() => {
    const onHashChange = () => {
      setActiveRoute(readInitialRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleNavigate = useCallback(
    (
      route: AppRouteKey,
      options?: { openCreateDocument?: boolean; jenisDokumen?: string }
    ) => {
      setActiveRoute(route);
      if (window.location.hash !== `#/${route}`) {
        window.history.replaceState(null, '', `#/${route}`);
      }
      if (options) {
        setArchiveAction(options);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const consumeArchiveAction = useCallback(() => {
    setArchiveAction({});
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7f6] dark:bg-[#0b1117] flex flex-col items-center justify-center gap-3 p-6 transition-colors duration-200">
        <img
          src="/logo-sipena-misp.png"
          alt="Logo SIPENA-MISP"
          className="h-14 w-14 rounded-full object-contain shadow-sm"
        />
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Memuat SIPENA-MISP...</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">Menghubungkan ke Firebase Authentication &amp; Firestore</p>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (activeRoute) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} />;
      case 'madrasah':
        return <MadrasahPage />;
      case 'teachers':
        return <TeachersPage />;
      case 'academic-years':
        return <AcademicYearsPage />;
      case 'classes':
        return <ClassesPage />;
      case 'students':
        return <StudentsPage />;
      case 'subjects':
        return <SubjectsPage />;
      case 'planning-cp':
      case 'planning-tp':
      case 'planning-atp':
        return <PlanningWorkspacePage activeTab={activeRoute} onNavigate={handleNavigate} />;
      case 'program-kaldik':
      case 'program-rpe':
      case 'program-prota':
      case 'program-promes':
      case 'program-kktp':
        return <ProgramWorkspacePage activeTab={activeRoute} onNavigate={handleNavigate} />;
      case 'modul-ajar':
        return <ModulAjarPage onNavigate={handleNavigate} />;
      case 'asesmen':
        return <AsesmenPage />;
      case 'lkpd':
        return <LkpdPage />;
      case 'bahan-ajar':
        return <BahanAjarPage />;
      case 'absensi-siswa':
        return <StudentAttendancePage />;
      case 'bimbingan-konseling':
        return <BkPage />;
      case 'pkb-kinerja':
        return <PkbKinerjaPage />;
      case 'jadwal-mengajar':
        return <TeacherSchedulePage onNavigate={handleNavigate} />;
      case 'administrasi-guru':
        return <TeacherAdminPage mode="administrasi-guru" />;
      case 'laporan-hasil-belajar':
        return <StudentReportPage onNavigate={handleNavigate} />;
      case 'input-nilai-rapot':
        return <GradeAndRaportPage onNavigate={handleNavigate} />;
      case 'ai-assistant':
        return <AiAssistantPage onNavigate={handleNavigate} />;
      case 'learning-game-center':
        return <LearningGameCenterPage onNavigate={handleNavigate} />;
      case 'template-dokumen':
        return <TemplatesPage />;
      case 'arsip-dokumen':
        return (
          <DocumentArchivePage
            initialOpenCreate={archiveAction.openCreateDocument}
            initialJenisDokumen={archiveAction.jenisDokumen}
            onConsumeInitialAction={consumeArchiveAction}
          />
        );
      case 'pengaturan':
        return <SettingsPage />;
    }
  };

  return (
    <LearningContextProvider>
      <AppLayout activeRoute={activeRoute} onNavigate={handleNavigate}>
        {renderPage()}
      </AppLayout>
    </LearningContextProvider>
  );
}

function readPlayCodeFromLocation(): string | null {
  const hash = window.location.hash;
  if (hash.startsWith('#/play/')) {
    return decodeURIComponent(hash.replace('#/play/', '').trim());
  }
  const pathMatch = window.location.pathname.match(/^\/play\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    return decodeURIComponent(pathMatch[1].trim());
  }
  const params = new URLSearchParams(window.location.search);
  const qPlay = params.get('play');
  return qPlay ? qPlay.trim() : null;
}

export default function App() {
  const [playCode, setPlayCode] = useState<string | null>(readPlayCodeFromLocation);

  useEffect(() => {
    const syncPlayCode = () => {
      setPlayCode(readPlayCodeFromLocation());
    };
    window.addEventListener('hashchange', syncPlayCode);
    window.addEventListener('popstate', syncPlayCode);
    return () => {
      window.removeEventListener('hashchange', syncPlayCode);
      window.removeEventListener('popstate', syncPlayCode);
    };
  }, []);

  if (playCode) {
    return (
      <ErrorBoundary>
        <ToastProvider>
          <StudentPlayPage
            gameCode={playCode}
            onBack={() => {
              window.history.replaceState(null, '', '/#/learning-game-center');
              setPlayCode(null);
            }}
          />
          <ToastContainer />
        </ToastProvider>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <ProtectedRouter />
          <ToastContainer />
          <OfflineIndicator />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
