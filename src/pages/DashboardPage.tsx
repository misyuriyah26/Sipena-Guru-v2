import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Award,
  BookMarked,
  BookOpen,
  BookOpenCheck,
  Bot,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GraduationCap,
  HeartHandshake,
  Layers,
  NotebookPen,
  Sparkles,
  UserCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { useAuth } from '../hooks/useAuth';
import { dashboardService } from '../services/dashboardService';
import type { DashboardStats } from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import {
  dedupeClassText,
  extractErrorMessage,
  formatClassLabel,
  formatDateTimeId,
} from '../utils/format';

interface DashboardPageProps {
  onNavigate: (route: AppRouteKey, options?: { openCreateDocument?: boolean }) => void;
}

const QUICK_MODULE_ACCESS: Array<{
  route: AppRouteKey;
  label: string;
  subtitle: string;
  icon: typeof Layers;
  category: 'utama' | 'akademik' | 'pembelajaran' | 'penilaian';
}> = [
  { route: 'madrasah', label: 'Data Madrasah', subtitle: 'Identitas & kop surat', icon: Building2, category: 'utama' },
  { route: 'teachers', label: 'Data Guru', subtitle: 'Profil pendidik & NIP', icon: Users, category: 'utama' },
  { route: 'academic-years', label: 'Tahun Pelajaran', subtitle: 'Semester aktif', icon: CalendarDays, category: 'utama' },
  { route: 'classes', label: 'Data Kelas', subtitle: 'Kelas 1–6 & rombel', icon: GraduationCap, category: 'utama' },
  { route: 'students', label: 'Daftar Siswa', subtitle: 'Data peserta didik', icon: UsersRound, category: 'akademik' },
  { route: 'subjects', label: 'Mata Pelajaran', subtitle: 'Mapel MI & muatan lokal', icon: BookOpen, category: 'akademik' },
  { route: 'planning-cp', label: 'Perencanaan (CP/TP/ATP)', subtitle: 'Fondasi kurikulum', icon: Layers, category: 'pembelajaran' },
  { route: 'program-kaldik', label: 'Program (Kaldik/RPE/PROTA)', subtitle: 'Kalender & RPE / PROMES', icon: FolderKanban, category: 'pembelajaran' },
  { route: 'modul-ajar', label: 'Modul Ajar', subtitle: 'Perangkat inti pembelajaran', icon: BookMarked, category: 'pembelajaran' },
  { route: 'asesmen', label: 'Asesmen', subtitle: 'Diagnostik & sumatif', icon: ClipboardCheck, category: 'penilaian' },
  { route: 'lkpd', label: 'LKPD', subtitle: 'Lembar kerja siswa', icon: NotebookPen, category: 'pembelajaran' },
  { route: 'bahan-ajar', label: 'Bahan Ajar', subtitle: 'Materi & ringkasan', icon: FileText, category: 'pembelajaran' },
  { route: 'absensi-siswa', label: 'Absensi Siswa', subtitle: 'Presensi harian & rekap', icon: UserCheck, category: 'penilaian' },
  { route: 'bimbingan-konseling', label: 'Bimbingan & Konseling (BK)', subtitle: 'Konseling, poin & panggilan ortu', icon: HeartHandshake, category: 'penilaian' },
  { route: 'pkb-kinerja', label: 'Bukti Kinerja & PKB Guru', subtitle: 'Portofolio kinerja & PKB', icon: Award, category: 'penilaian' },
  { route: 'jadwal-mengajar', label: 'Jadwal Mengajar & Sinkron TP', subtitle: 'Jadwal guru & sinkron TP', icon: CalendarDays, category: 'pembelajaran' },
  { route: 'administrasi-guru', label: 'Administrasi Guru', subtitle: 'Jurnal & daftar hadir', icon: FileSpreadsheet, category: 'penilaian' },
  { route: 'laporan-hasil-belajar', label: 'Nilai Asesmen Formatif', subtitle: 'Formatif per TP', icon: Award, category: 'penilaian' },
  { route: 'input-nilai-rapot', label: 'Input Nilai & Rapor Siswa', subtitle: 'Nilai, leger & rapor', icon: BookOpenCheck, category: 'penilaian' },
  { route: 'arsip-dokumen', label: 'Arsip Dokumen', subtitle: 'Kelola & cari perangkat', icon: Archive, category: 'utama' },
];

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await dashboardService.fetchStats(user.uid);
      setStats(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat ringkasan dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const greetingName =
    profile?.full_name ||
    user?.displayName ||
    user?.email?.split('@')[0] ||
    'Guru MI';

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 animate-pulse" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse" />
          ))}
        </div>
        <LoadingState rows={4} />
      </div>
    );
  }

  if (error || !stats) {
    return <ErrorState message={error ?? 'Data tidak tersedia.'} onRetry={loadDashboard} />;
  }

  const statCards = [
    {
      label: 'Total Dokumen',
      value: stats.totalDocuments,
      hint: 'Seluruh perangkat tersimpan',
      icon: FileText,
      route: 'arsip-dokumen' as AppRouteKey,
    },
    {
      label: 'Total Modul Ajar',
      value: stats.totalModulAjar,
      hint: 'Dokumen berjenis Modul Ajar',
      icon: BookMarked,
      route: 'modul-ajar' as AppRouteKey,
    },
    {
      label: 'Mata Pelajaran',
      value: stats.totalSubjects,
      hint: 'PAI, Umum, & Muatan Lokal',
      icon: BookOpen,
      route: 'subjects' as AppRouteKey,
    },
    {
      label: 'Total Kelas Aktif',
      value: stats.totalClasses,
      hint: 'Rombongan belajar kelas 1–6',
      icon: GraduationCap,
      route: 'classes' as AppRouteKey,
    },
  ];

  return (
    <div className="space-y-6 min-w-0">
      {stats.partialWarnings && stats.partialWarnings.length > 0 && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
            <p className="font-semibold">Sebagian ringkasan data belum dapat dimuat:</p>
            <p className="text-amber-800 dark:text-amber-300 break-words">{stats.partialWarnings.join(' · ')}</p>
          </div>
          <Button size="sm" variant="outline" onClick={loadDashboard}>
            Muat Ulang
          </Button>
        </section>
      )}

      {/* Hero Welcome & Primary Action Strip */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#064e3b] via-[#0f764a] to-[#047857] text-white p-6 sm:p-8 shadow-md">
        <div className="absolute -right-12 -bottom-12 h-48 w-48 rounded-full bg-emerald-600/20 blur-2xl pointer-events-none" />
        <div className="absolute -left-12 -top-12 h-48 w-48 rounded-full bg-emerald-400/15 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#fcd34d] border border-white/10 backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5" />
                SIPENA-MISP · Kurikulum Merdeka Kemenag
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white break-words">
              Assalamu&apos;alaikum, {greetingName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-emerald-100">
              <span>
                Tahun Pelajaran:{' '}
                {stats.activeAcademicYear ? (
                  <strong className="font-semibold text-[#fcd34d]">
                    {stats.activeAcademicYear.tahun_pelajaran} (Semester{' '}
                    {stats.activeAcademicYear.semester})
                  </strong>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('academic-years')}
                    className="font-semibold text-[#fcd34d] underline underline-offset-2 hover:text-white cursor-pointer"
                  >
                    Belum ditetapkan (Atur sekarang)
                  </button>
                )}
              </span>
              <span aria-hidden="true" className="text-emerald-300/60">
                ·
              </span>
              <span className="tabular-nums">
                {stats.totalMadrasah} Madrasah · {stats.totalTeachers} Guru · {stats.totalStudents} Siswa
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Button
              variant="outline"
              onClick={() => onNavigate('ai-assistant')}
              icon={<Bot className="h-4 w-4 text-[#fcd34d]" />}
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              Generator AI
            </Button>
            <Button
              variant="gold"
              onClick={() => onNavigate('arsip-dokumen', { openCreateDocument: true })}
              icon={<FilePlus2 className="h-4 w-4" />}
            >
              Buat Dokumen Baru
            </Button>
          </div>
        </div>
      </section>

      {/* 4 Key KPI Statistic Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.route)}
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left transition-all hover:border-[#0f764a]/50 hover:shadow-md cursor-pointer"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-slate-600 dark:text-slate-300">{card.label}</span>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400 transition-transform group-hover:scale-105">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                {card.value}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.hint}</p>
            </button>
          );
        })}
      </section>

      {/* Readiness Notice if Master Data Incomplete */}
      {(stats.totalMadrasah === 0 ||
        stats.totalTeachers === 0 ||
        !stats.activeAcademicYear ||
        stats.totalClasses === 0 ||
        stats.totalSubjects === 0) && (
        <section className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <h2 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Lengkapi Data Induk Madrasah Ibtidaiyah
              </h2>
              <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                Untuk kelancaran penyusunan perangkat ajar, lengkapi Data Madrasah, Data Guru, Tahun Pelajaran aktif, Data Kelas, dan Mata Pelajaran Anda.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {stats.totalMadrasah === 0 && (
                <Button size="sm" variant="outline" onClick={() => onNavigate('madrasah')}>
                  Isi Madrasah
                </Button>
              )}
              {stats.totalTeachers === 0 && (
                <Button size="sm" variant="outline" onClick={() => onNavigate('teachers')}>
                  Isi Guru
                </Button>
              )}
              {!stats.activeAcademicYear && (
                <Button size="sm" variant="outline" onClick={() => onNavigate('academic-years')}>
                  Atur Tahun Pelajaran
                </Button>
              )}
              {stats.totalSubjects === 0 && (
                <Button size="sm" variant="outline" onClick={() => onNavigate('subjects')}>
                  Tambah Mapel
                </Button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Recent Documents & Recent Activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Dokumen Terbaru */}
        <div className="lg:col-span-7 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/45 px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Dokumen Terbaru</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Perangkat ajar yang terakhir Anda kelola</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('arsip-dokumen')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-5">
            {stats.recentDocuments.length === 0 ? (
              <EmptyState
                icon={<Archive className="h-6 w-6" />}
                title="Belum ada dokumen tersimpan"
                description="Mulai dengan mencatat metadata perangkat ajar atau unggah berkas dokumen pertama Anda ke arsip."
                action={
                  <Button
                    size="sm"
                    onClick={() => onNavigate('arsip-dokumen', { openCreateDocument: true })}
                    icon={<FilePlus2 className="h-4 w-4" />}
                  >
                    Buat Dokumen Pertama
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.recentDocuments.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 first:pt-0 last:pb-0 min-w-0"
                  >
                    <div className="min-w-0 flex-1 w-full">
                      <button
                        type="button"
                        onClick={() => onNavigate('arsip-dokumen')}
                        className="w-full max-w-full text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[#0f764a] dark:hover:text-emerald-400 text-left break-words [overflow-wrap:anywhere] line-clamp-2 cursor-pointer"
                      >
                        {dedupeClassText(doc.judul)}
                      </button>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{doc.jenis_dokumen}</span>
                        {doc.subject?.nama_mapel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{doc.subject.nama_mapel}</span>
                          </>
                        )}
                        {doc.school_class && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              {formatClassLabel(doc.school_class, 'paren')}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{doc.status}</span>
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      {formatDateTimeId(doc.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Aktivitas Terakhir */}
        <div className="lg:col-span-5 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/45 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Aktivitas Terakhir</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Riwayat pembaruan data induk & arsip</p>
          </div>
          <div className="p-5">
            {stats.recentActivities.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada aktivitas tercatat di database Anda.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {stats.recentActivities.map((act) => (
                  <li key={act.id} className="py-3 first:pt-0 last:pb-0 min-w-0">
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 break-words [overflow-wrap:anywhere] line-clamp-2">{act.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 break-words">
                          {act.action} · {act.category}
                        </p>
                      </div>
                      <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                        {formatDateTimeId(act.timestamp)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Akses Cepat ke Setiap Modul */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs">
        <div className="mb-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Akses Cepat Modul Utama</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Navigasi instan ke seluruh modul administrasi guru dan perangkat ajar Madrasah Ibtidaiyah
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {QUICK_MODULE_ACCESS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className="group flex min-w-0 items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-left transition-all hover:border-[#0f764a]/60 hover:bg-emerald-50/20 dark:hover:bg-emerald-950/30 hover:shadow-xs cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-[#0f764a] dark:text-emerald-400 transition-colors group-hover:bg-[#0f764a] group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{item.label}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

