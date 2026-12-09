import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Bot,
  CheckCircle2,
  CircleDashed,
  FilePlus2,
  Layers,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { LoadingState } from '../components/ui/LoadingState';
import { useAuth } from '../hooks/useAuth';
import { dashboardService } from '../services/dashboardService';
import { documentService } from '../services/documentService';
import type { DashboardStats, DocumentRecord } from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import {
  dedupeClassText,
  extractErrorMessage,
  formatClassLabel,
  formatDateTimeId,
} from '../utils/format';

export interface ModuleMetadataSpec {
  title: string;
  jenisDokumen?: string;
  description: string;
  stage2Plan: string;
}

export const MODULE_SPECS: Record<string, ModuleMetadataSpec> = {
  'planning-cp': {
    title: 'Capaian Pembelajaran (CP)',
    jenisDokumen: 'CP',
    description:
      'Pemetaan Capaian Pembelajaran per Fase (A, B, C) sesuai KMA 1503/2025 (Kemenag) dan Permendikdasmen 13/2025 (Nasional) untuk mata pelajaran PAI, Bahasa Arab, Umum, dan KKA.',
    stage2Plan:
      'Pada Tahap 2, modul ini akan menyediakan analisis elemen CP serta sinkronisasi otomatis ke Tujuan Pembelajaran (TP).',
  },
  'planning-tp': {
    title: 'Tujuan Pembelajaran (TP)',
    jenisDokumen: 'TP',
    description:
      'Perumusan Tujuan Pembelajaran operasional yang terukur dari elemen CP untuk setiap kelas dan semester.',
    stage2Plan:
      'Pada Tahap 2, generator TP berbantuan AI akan menyusun kompetensi dan lingkup materi sesuai karakteristik siswa MI.',
  },
  'planning-atp': {
    title: 'Alur Tujuan Pembelajaran (ATP)',
    jenisDokumen: 'ATP',
    description:
      'Pengurutan Tujuan Pembelajaran secara logis dalam satu tahun ajaran beserta estimasi alokasi jam pelajaran (JP).',
    stage2Plan:
      'Pada Tahap 2, penyusunan ATP otomatis akan memetakan distribusi JP Semester Ganjil dan Genap.',
  },
  'program-prota': {
    title: 'Program Tahunan (PROTA)',
    jenisDokumen: 'PROTA',
    description:
      'Rencana penetapan alokasi waktu satu tahun pelajaran untuk mencapai seluruh Tujuan Pembelajaran pada setiap mata pelajaran.',
    stage2Plan:
      'Pada Tahap 2, PROTA akan terhubung langsung dengan ATP dan kalender efektif madrasah.',
  },
  'program-promes': {
    title: 'Program Semester (PROMES)',
    jenisDokumen: 'PROMES',
    description:
      'Penjabaran rincian distribusi pembelajaran per bulan dan pekan efektif dalam Semester Ganjil maupun Genap.',
    stage2Plan:
      'Pada Tahap 2, matriks PROMES akan disusun otomatis per pekan dan siap dicetak.',
  },
  'program-kktp': {
    title: 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
    jenisDokumen: 'KKTP',
    description:
      'Penetapan rubrik, deskripsi kriteria, atau interval nilai untuk mengukur ketercapaian tujuan pembelajaran peserta didik MI.',
    stage2Plan:
      'Pada Tahap 2, generator KKTP mendukung pendekatan deskripsi kriteria, rubrik, dan interval skala nilai.',
  },
  'modul-ajar': {
    title: 'Modul Ajar',
    jenisDokumen: 'Modul Ajar',
    description:
      'Penyusunan Modul Ajar lengkap (Informasi Umum, Kompetensi Inti, Kegiatan Pembelajaran, Asesmen, dan Lampiran) siap cetak.',
    stage2Plan:
      'Pada Tahap 2, modul ini akan terintegrasi dengan Google Gemini API untuk menyusun draf Modul Ajar MI secara terstruktur.',
  },
  asesmen: {
    title: 'Asesmen Pembelajaran',
    jenisDokumen: 'Asesmen',
    description:
      'Pengelolaan instrumen asesmen diagnostik, formatif, sumatif, kisi-kisi soal, serta kunci jawaban dan pedoman penskoran.',
    stage2Plan:
      'Pada Tahap 2, generator Asesmen akan menyusun soal HOTS/LOTS, kisi-kisi, dan rubrik penilaian secara otomatis.',
  },
  lkpd: {
    title: 'Lembar Kerja Peserta Didik (LKPD)',
    jenisDokumen: 'LKPD',
    description:
      'Penyusunan aktivitas belajar siswa kelas 1–6 MI yang terstruktur, menarik, dan sesuai fase perkembangan usia.',
    stage2Plan:
      'Pada Tahap 2, LKPD dapat dibuat langsung dari Modul Ajar atau Tujuan Pembelajaran yang sudah tersimpan.',
  },
  'bahan-ajar': {
    title: 'Bahan Ajar',
    jenisDokumen: 'Bahan Ajar',
    description:
      'Pengembangan ringkasan materi, bacaan siswa, dan pengayaan kontekstual yang selaras dengan nilai keislaman MI.',
    stage2Plan:
      'Pada Tahap 2, penyusunan bahan ajar berbantuan AI akan menyesuaikan kedalaman bahasa untuk Fase A, B, dan C.',
  },
  'administrasi-guru': {
    title: 'Administrasi Guru',
    jenisDokumen: 'Administrasi Guru',
    description:
      'Dokumen pendukung tugas guru seperti jurnal mengajar harian, daftar hadir, program remedial/pengayaan, dan catatan pembinaan.',
    stage2Plan:
      'Pada Tahap 2, formulir administrasi guru dan template cetak otomatis akan tersedia di modul ini.',
  },
  'laporan-hasil-belajar': {
    title: 'Laporan Hasil Belajar',
    jenisDokumen: 'Laporan Hasil Belajar',
    description:
      'Rekapitulasi capaian kompetensi, deskripsi rapor, dan catatan perkembangan peserta didik Madrasah Ibtidaiyah.',
    stage2Plan:
      'Pada Tahap 2, modul ini membantu menyusun narasi deskripsi capaian peserta didik secara konsisten.',
  },
  'ai-assistant': {
    title: 'AI Assistant SIPENA-MISP',
    description:
      'Asisten penyusunan perangkat ajar Madrasah Ibtidaiyah berbasis Google Gemini API melalui Supabase Edge Functions.',
    stage2Plan:
      'Integrasi Gemini API sengaja dijadwalkan pada Tahap 2 (Prompt 2) setelah seluruh fondasi data induk dan arsip dokumen siap.',
  },
  'template-dokumen': {
    title: 'Template Dokumen',
    description:
      'Pengelolaan struktur baku kop surat madrasah, format tabel PROTA/PROMES, dan tata letak cetak Modul Ajar.',
    stage2Plan:
      'Pada Tahap 2, Anda dapat menyesuaikan struktur JSON/HTML template untuk ekspor PDF dan cetak langsung.',
  },
};

interface ModulePlaceholderPageProps {
  routeKey: AppRouteKey;
  onNavigate: (
    route: AppRouteKey,
    options?: { openCreateDocument?: boolean; jenisDokumen?: string }
  ) => void;
}

export function ModulePlaceholderPage({ routeKey, onNavigate }: ModulePlaceholderPageProps) {
  const { user } = useAuth();
  const spec = MODULE_SPECS[routeKey] ?? {
    title: 'Modul Perangkat Ajar',
    description: 'Modul perangkat ajar SIPENA-MISP.',
    stage2Plan: 'Akan diaktifkan pada tahap pengembangan berikutnya.',
  };

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [relatedDocs, setRelatedDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadModuleContext = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [dashboardData, docs] = await Promise.all([
        dashboardService.fetchStats(user.uid),
        spec.jenisDokumen
          ? documentService.list(user.uid, { jenisDokumen: spec.jenisDokumen })
          : documentService.list(user.uid, { sortBy: 'newest' }),
      ]);
      setStats(dashboardData);
      setRelatedDocs(docs.slice(0, 6));
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat status modul.'));
    } finally {
      setLoading(false);
    }
  }, [user, spec.jenisDokumen]);

  useEffect(() => {
    loadModuleContext();
  }, [loadModuleContext]);

  if (loading) return <LoadingState rows={4} />;
  if (error || !stats) {
    return <ErrorState message={error ?? 'Gagal memuat data.'} onRetry={loadModuleContext} />;
  }

  const readinessItems = [
    {
      label: 'Data Madrasah',
      ready: stats.totalMadrasah > 0,
      route: 'madrasah' as AppRouteKey,
      detail: `${stats.totalMadrasah} data tersimpan`,
    },
    {
      label: 'Data Guru',
      ready: stats.totalTeachers > 0,
      route: 'teachers' as AppRouteKey,
      detail: `${stats.totalTeachers} guru tersimpan`,
    },
    {
      label: 'Tahun Pelajaran Aktif',
      ready: Boolean(stats.activeAcademicYear),
      route: 'academic-years' as AppRouteKey,
      detail: stats.activeAcademicYear
        ? `${stats.activeAcademicYear.tahun_pelajaran} (${stats.activeAcademicYear.semester})`
        : 'Belum dipilih',
    },
    {
      label: 'Data Kelas',
      ready: stats.totalClasses > 0,
      route: 'classes' as AppRouteKey,
      detail: `${stats.totalClasses} rombel`,
    },
    {
      label: 'Mata Pelajaran',
      ready: stats.totalSubjects > 0,
      route: 'subjects' as AppRouteKey,
      detail: `${stats.totalSubjects} mata pelajaran`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#a87b1b] dark:text-amber-400">
              Tahap 1: Fondasi &amp; Arsip Aktif · Generator AI Dijadwalkan Tahap 2
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{spec.title}</h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">{spec.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="outline"
              onClick={() =>
                onNavigate('arsip-dokumen', {
                  jenisDokumen: spec.jenisDokumen,
                })
              }
              icon={<Archive className="h-4 w-4" />}
            >
              Buka Arsip
            </Button>
            {spec.jenisDokumen && (
              <Button
                onClick={() =>
                  onNavigate('arsip-dokumen', {
                    openCreateDocument: true,
                    jenisDokumen: spec.jenisDokumen,
                  })
                }
                icon={<FilePlus2 className="h-4 w-4" />}
              >
                Catat {spec.jenisDokumen} di Arsip
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Stage 2 Info + Readiness Check */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Bot className="h-5 w-5 text-[#a87b1b] dark:text-amber-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Kesiapan Data Induk untuk Modul Ini
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{spec.stage2Plan}</p>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
            {readinessItems.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.ready ? (
                    <CheckCircle2 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0" />
                  ) : (
                    <CircleDashed className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{item.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{item.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className="text-xs font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {item.ready ? 'Kelola' : 'Lengkapi'}
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* Real Existing Archived Documents for this Module */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {spec.jenisDokumen
                  ? `Arsip ${spec.jenisDokumen} Tersimpan`
                  : 'Dokumen Terbaru di Arsip'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate('arsip-dokumen', {
                  jenisDokumen: spec.jenisDokumen,
                })
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-5">
            {relatedDocs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Belum ada dokumen {spec.jenisDokumen ?? ''} tersimpan
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Anda sudah dapat mencatat metadata atau mengunggah berkas PDF ke Arsip Dokumen
                  sekarang.
                </p>
                {spec.jenisDokumen && (
                  <div className="mt-4">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        onNavigate('arsip-dokumen', {
                          openCreateDocument: true,
                          jenisDokumen: spec.jenisDokumen,
                        })
                      }
                      icon={<FilePlus2 className="h-4 w-4" />}
                    >
                      Tambah {spec.jenisDokumen}
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {relatedDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">{dedupeClassText(doc.judul)}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {doc.jenis_dokumen}
                        {doc.subject?.nama_mapel ? ` · ${doc.subject.nama_mapel}` : ''}
                        {doc.school_class
                          ? ` · ${formatClassLabel(doc.school_class, 'paren')}`
                          : ''}
                        {` · ${doc.status}`}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      {formatDateTimeId(doc.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
