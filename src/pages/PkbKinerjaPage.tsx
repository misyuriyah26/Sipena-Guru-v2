import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  Award,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  DatabaseZap,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Layers,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import {
  PKB_DEFAULT_INDICATORS,
  teacherPerformanceService,
  type TeacherPerformanceInput,
} from '../services/teacherPerformanceService';
import type {
  DocumentBlock,
  FaseType,
  KinerjaStatusType,
  PkbDomainType,
  SemesterType,
  TeacherPerformanceItem,
} from '../types/database';
import { extractErrorMessage, formatDateId } from '../utils/format';
import {
  buildPkbPromptSourceText,
  buildRichPkbReportBlocks,
  synthesizePkbFromAllMenus,
  type PkbFilterScope,
} from '../utils/pkbCrossMenuSync';
import {
  EMPTY_CROSS_MENU_DATASETS,
  fetchAllCrossMenuDatasets,
  type CrossMenuDatasets,
} from '../utils/teacherAdminSync';

type KinerjaTab = 'document' | 'portfolio' | 'pkb' | 'analytics';

const PKB_DOMAINS: PkbDomainType[] = [
  'Pedagogik',
  'Profesional',
  'Kepribadian',
  'Sosial',
  'Pengembangan Keprofesian Berkelanjutan (PKB)',
];

const KINERJA_STATUSES: KinerjaStatusType[] = [
  'Belum Dinilai',
  'Dalam Proses',
  'Terpenuhi / Baik',
  'Sangat Baik',
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function openExternalLinkSafe(url: string) {
  if (!url) return;
  const trimmed = url.trim();
  const finalUrl =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;
  const anchor = document.createElement('a');
  anchor.href = finalUrl;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function formatStatusIndicator(status: KinerjaStatusType) {
  switch (status) {
    case 'Sangat Baik':
      return { color: 'text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500', label: 'Sangat Baik' };
    case 'Terpenuhi / Baik':
      return { color: 'text-sky-700 dark:text-sky-400', dot: 'bg-sky-500', label: 'Terpenuhi / Baik' };
    case 'Dalam Proses':
      return { color: 'text-amber-700 dark:text-amber-400', dot: 'bg-amber-500', label: 'Dalam Proses' };
    case 'Belum Dinilai':
    default:
      return { color: 'text-slate-500 dark:text-slate-400', dot: 'bg-slate-400', label: 'Belum Dinilai' };
  }
}

export function PkbKinerjaPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    loadingMaster,
    madrasahs,
    teachers,
    years,
    classes,
    subjects,
    draftContext,
    depth,
    modelName,
    buildPromptContext,
  } = useLearningContext();

  const [activeTab, setActiveTab] = useState<KinerjaTab>('document');
  const [loading, setLoading] = useState(true);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [datasets, setDatasets] = useState<CrossMenuDatasets>(EMPTY_CROSS_MENU_DATASETS);
  const [performances, setPerformances] = useState<TeacherPerformanceItem[]>([]);

  // Global & Tab Filters
  const [filterTeacherId, setFilterTeacherId] = useState('');
  const [filterSemester, setFilterSemester] = useState<'' | SemesterType>('');
  const [filterAcademicYearId, setFilterAcademicYearId] = useState('');
  const [filterDomain, setFilterDomain] = useState<'' | PkbDomainType>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Editable / AI-assisted Document Summary & Recommendations
  const [customSummary, setCustomSummary] = useState('');
  const [customRecommendations, setCustomRecommendations] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [syncingPortfolio, setSyncingPortfolio] = useState(false);
  const [syncPortfolioModalOpen, setSyncPortfolioModalOpen] = useState(false);

  // Modal State for Manual/Edit Item
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TeacherPerformanceItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<TeacherPerformanceInput>({
    teacher_id: '',
    academic_year_id: '',
    semester: 'Ganjil',
    domain_pkb: 'Pedagogik',
    indikator_kinerja: '',
    bukti_fisik: '',
    tautan_dokumen: '',
    catatan_refleksi: '',
    skor_penilaian: 88,
    status: 'Terpenuhi / Baik',
    tanggal_unggah: getTodayIso(),
  });

  // Delete & Archive & Print states
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [printState, setPrintState] = useState<{
    open: boolean;
    title: string;
    subtitle?: string;
    periodLabel?: string;
    htmlBody?: string;
    blocks?: DocumentBlock[];
  }>({ open: false, title: '' });

  const activeYear = useMemo(
    () =>
      (filterAcademicYearId ? years.find((y) => y.id === filterAcademicYearId) : undefined) ??
      years.find((y) => y.is_active) ??
      years[0] ??
      null,
    [years, filterAcademicYearId]
  );
  const activeMadrasah = useMemo(
    () => madrasahs.find((m) => m.id === draftContext.madrasah_id) ?? madrasahs[0] ?? null,
    [madrasahs, draftContext.madrasah_id]
  );
  const defaultTeacher = useMemo(
    () =>
      teachers.find((t) => t.id === draftContext.teacher_id) ??
      teachers.find((t) => t.is_primary) ??
      teachers[0] ??
      null,
    [teachers, draftContext.teacher_id]
  );

  useEffect(() => {
    if (loadingMaster) return;
    if (!filterAcademicYearId && activeYear?.id) {
      setFilterAcademicYearId(activeYear.id);
    }
    if (!filterTeacherId && defaultTeacher?.id) {
      setFilterTeacherId(defaultTeacher.id);
    }
  }, [loadingMaster, activeYear?.id, defaultTeacher?.id, filterAcademicYearId, filterTeacherId]);

  const loadData = useCallback(
    async (notifyRefresh = false) => {
      if (!user) return;
      if (notifyRefresh) setRefreshingAll(true);
      else setLoading(true);
      setError(null);
      try {
        const [allData, perfList] = await Promise.all([
          fetchAllCrossMenuDatasets(user.uid),
          teacherPerformanceService.list(),
        ]);
        setDatasets(allData);
        setPerformances(perfList);
        if (notifyRefresh) {
          showToast({
            variant: 'success',
            title: 'Data seluruh menu berhasil disegarkan',
            description: 'Bukti kinerja kini mencerminkan data terbaru dari seluruh menu aplikasi.',
          });
        }
      } catch (err) {
        setError(extractErrorMessage(err, 'Gagal memuat data Bukti Kinerja & PKB Guru.'));
      } finally {
        setLoading(false);
        setRefreshingAll(false);
      }
    },
    [user, showToast]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const selectedTeacher = useMemo(
    () => (filterTeacherId ? teachers.find((t) => t.id === filterTeacherId) : defaultTeacher) ?? null,
    [filterTeacherId, teachers, defaultTeacher]
  );

  const pkbScope: PkbFilterScope = useMemo(
    () => ({
      teacherId: filterTeacherId,
      semester: filterSemester,
      academicYearId: filterAcademicYearId,
      todayIso: getTodayIso(),
    }),
    [filterTeacherId, filterSemester, filterAcademicYearId]
  );

  const pkbMeta = useMemo(
    () => ({
      madrasah: activeMadrasah,
      teacher: selectedTeacher,
      year: activeYear,
      classes,
      subjects,
      teachers,
    }),
    [activeMadrasah, selectedTeacher, activeYear, classes, subjects, teachers]
  );

  // Full cross-menu synthesis
  const synthesis = useMemo(
    () => synthesizePkbFromAllMenus(datasets, pkbScope, pkbMeta),
    [datasets, pkbScope, pkbMeta]
  );

  // Scoped performances matching global filters
  const scopedPerformances = useMemo(() => {
    return performances.filter((p) => {
      if (filterTeacherId && p.teacher_id && p.teacher_id !== filterTeacherId) return false;
      if (filterSemester && p.semester !== filterSemester) return false;
      if (
        filterAcademicYearId &&
        p.academic_year_id &&
        p.academic_year_id !== filterAcademicYearId
      ) {
        return false;
      }
      if (filterDomain && p.domain_pkb !== filterDomain) return false;
      return true;
    });
  }, [performances, filterTeacherId, filterSemester, filterAcademicYearId, filterDomain]);

  const filteredPerformances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedPerformances.filter((p) => {
      if (!q) return true;
      return (
        p.indikator_kinerja.toLowerCase().includes(q) ||
        p.bukti_fisik.toLowerCase().includes(q) ||
        p.catatan_refleksi.toLowerCase().includes(q) ||
        p.domain_pkb.toLowerCase().includes(q)
      );
    });
  }, [scopedPerformances, searchQuery]);

  const filteredMenuRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return synthesis.menuRows.filter((row) => {
      if (filterDomain && row.domainPkb !== filterDomain) return false;
      if (!q) return true;
      return (
        row.menuLabel.toLowerCase().includes(q) ||
        row.dataSnapshot.toLowerCase().includes(q) ||
        row.evidenceDescription.toLowerCase().includes(q) ||
        row.domainPkb.toLowerCase().includes(q)
      );
    });
  }, [synthesis.menuRows, filterDomain, searchQuery]);

  // Effective items for KPI & domain analytics (use saved items if available, otherwise live cross-menu synthesized items)
  const kpiSourceItems =
    scopedPerformances.length > 0 ? scopedPerformances : synthesis.generatedIndicators;

  const kpi = useMemo(() => {
    const total = kpiSourceItems.length;
    const fulfilled = kpiSourceItems.filter(
      (p) => p.status === 'Terpenuhi / Baik' || p.status === 'Sangat Baik'
    ).length;
    const avgScore =
      total > 0
        ? Math.round(
            kpiSourceItems.reduce((acc, p) => acc + (Number(p.skor_penilaian) || 0), 0) / total
          )
        : 0;
    const pkbCount = kpiSourceItems.filter(
      (p) => p.domain_pkb === 'Pengembangan Keprofesian Berkelanjutan (PKB)'
    ).length;
    const completionRate = total > 0 ? Math.round((fulfilled / total) * 100) : 0;
    return {
      total,
      fulfilled,
      avgScore,
      pkbCount,
      completionRate,
      isSavedCount: scopedPerformances.length,
    };
  }, [kpiSourceItems, scopedPerformances.length]);

  const domainAnalytics = useMemo(() => {
    return PKB_DOMAINS.map((domain) => {
      const items = kpiSourceItems.filter((p) => p.domain_pkb === domain);
      const count = items.length;
      const avg =
        count > 0
          ? Math.round(items.reduce((acc, p) => acc + (Number(p.skor_penilaian) || 0), 0) / count)
          : 0;
      const fulfilled = items.filter(
        (p) => p.status === 'Terpenuhi / Baik' || p.status === 'Sangat Baik'
      ).length;
      return { domain, count, avg, fulfilled };
    });
  }, [kpiSourceItems]);

  // Handlers
  const openCreateModal = (preset?: (typeof PKB_DEFAULT_INDICATORS)[number]) => {
    setEditingItem(null);
    setForm({
      teacher_id: filterTeacherId || defaultTeacher?.id || '',
      academic_year_id: filterAcademicYearId || activeYear?.id || '',
      semester: (filterSemester || activeYear?.semester || 'Ganjil') as SemesterType,
      domain_pkb: preset?.domain_pkb ?? 'Pedagogik',
      indikator_kinerja: preset?.indikator_kinerja ?? '',
      bukti_fisik: preset?.bukti_fisik ?? '',
      tautan_dokumen: '',
      catatan_refleksi:
        'Dilaksanakan secara konsisten dan terintegrasi dalam kegiatan pembelajaran madrasah.',
      skor_penilaian: 90,
      status: 'Terpenuhi / Baik',
      tanggal_unggah: getTodayIso(),
    });
    setModalOpen(true);
  };

  const openEditModal = (item: TeacherPerformanceItem) => {
    setEditingItem(item);
    setForm({
      teacher_id: item.teacher_id ?? '',
      academic_year_id: item.academic_year_id ?? '',
      semester: item.semester,
      domain_pkb: item.domain_pkb,
      indikator_kinerja: item.indikator_kinerja,
      bukti_fisik: item.bukti_fisik,
      tautan_dokumen: item.tautan_dokumen,
      catatan_refleksi: item.catatan_refleksi,
      skor_penilaian: item.skor_penilaian,
      status: item.status,
      tanggal_unggah: item.tanggal_unggah,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.indikator_kinerja.trim() || form.indikator_kinerja.trim().length < 3) {
      showToast({
        variant: 'error',
        title: 'Indikator kinerja wajib diisi (minimal 3 karakter).',
      });
      return;
    }

    setSaving(true);
    try {
      const payload: TeacherPerformanceInput = {
        teacher_id: form.teacher_id || null,
        academic_year_id: form.academic_year_id || null,
        semester: form.semester,
        domain_pkb: form.domain_pkb,
        indikator_kinerja: form.indikator_kinerja.trim(),
        bukti_fisik: form.bukti_fisik.trim(),
        tautan_dokumen: form.tautan_dokumen.trim(),
        catatan_refleksi: form.catatan_refleksi.trim(),
        skor_penilaian: Number(form.skor_penilaian) || 85,
        status: form.status,
        tanggal_unggah: form.tanggal_unggah || getTodayIso(),
      };

      if (editingItem) {
        const updated = await teacherPerformanceService.update(editingItem.id, payload);
        setPerformances((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        showToast({ variant: 'success', title: 'Bukti kinerja berhasil diperbarui' });
      } else {
        const created = await teacherPerformanceService.create(payload);
        setPerformances((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
        showToast({ variant: 'success', title: 'Bukti kinerja berhasil ditambahkan' });
      }
      setModalOpen(false);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan bukti kinerja',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await teacherPerformanceService.remove(deleteId);
      setPerformances((prev) => prev.filter((p) => p.id !== deleteId));
      showToast({ variant: 'success', title: 'Bukti kinerja dihapus' });
      setDeleteId(null);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  // Sync generated cross-menu indicators into the teacher_performances DB table
  const handleSyncToPortfolio = async (modeSync: 'upsert' | 'append') => {
    setSyncingPortfolio(true);
    try {
      const itemsToSync = synthesis.generatedIndicators;
      let createdCount = 0;
      let updatedCount = 0;

      if (modeSync === 'upsert') {
        const existingScoped = [...scopedPerformances];
        for (const candidate of itemsToSync) {
          const prefix = candidate.indikator_kinerja.split('(')[0].trim().toLowerCase();
          const matchedExisting = existingScoped.find(
            (ex) =>
              ex.domain_pkb === candidate.domain_pkb &&
              ex.indikator_kinerja.toLowerCase().includes(prefix.slice(0, 26))
          );
          if (matchedExisting) {
            await teacherPerformanceService.update(matchedExisting.id, {
              ...candidate,
              tautan_dokumen: matchedExisting.tautan_dokumen || candidate.tautan_dokumen,
            });
            updatedCount++;
          } else {
            await teacherPerformanceService.create(candidate);
            createdCount++;
          }
        }
      } else {
        for (const candidate of itemsToSync) {
          await teacherPerformanceService.create(candidate);
          createdCount++;
        }
      }

      const freshPerf = await teacherPerformanceService.list();
      setPerformances(freshPerf);
      setSyncPortfolioModalOpen(false);
      showToast({
        variant: 'success',
        title: 'Portofolio Bukti Kinerja disinkronkan dari seluruh menu',
        description: `${updatedCount} indikator diperbarui, ${createdCount} indikator baru ditambahkan sesuai data riil aplikasi.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyinkronkan portofolio',
        description: extractErrorMessage(err),
      });
    } finally {
      setSyncingPortfolio(false);
    }
  };

  const handleClickSyncPortfolio = () => {
    if (scopedPerformances.length === 0) {
      handleSyncToPortfolio('append');
      return;
    }
    setSyncPortfolioModalOpen(true);
  };

  // Generate polished AI narrative strictly grounded in all cross-menu factual data
  const handleGenerateAiNarrative = async () => {
    if (!user) return;
    setGeneratingAi(true);
    try {
      const sourceText = buildPkbPromptSourceText(synthesis, pkbScope, pkbMeta);
      const res = await aiService.generateDocument<{
        judul: string;
        entries: Array<{
          kolom_utama: string;
          waktu_atau_kode: string;
          uraian: string;
          status_atau_nilai: string;
          catatan: string;
        }>;
        catatan_naratif: string;
        rekomendasi_tindak_lanjut: string;
      }>({
        userId: user.uid,
        jenisDokumen: 'Bukti Kinerja dan PKB Guru',
        context: buildPromptContext(sourceText),
        depth,
        modelName,
        options: { jenisAdministrasi: 'Bukti Kinerja dan PKB Guru' },
      });

      if (res.data.catatan_naratif) {
        setCustomSummary(res.data.catatan_naratif);
      }
      if (res.data.rekomendasi_tindak_lanjut) {
        setCustomRecommendations(res.data.rekomendasi_tindak_lanjut);
      }
      showToast({
        variant: 'success',
        title: 'Narasi & Deskripsi Bukti Kinerja disusun AI',
        description: 'Ringkasan eksekutif & rekomendasi disusun berdasarkan seluruh data riil menu SIPENA-MISP.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyusun narasi AI',
        description: extractErrorMessage(err),
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  // Build Rich Official Document Blocks from all menus + portfolio
  const buildReportBlocks = useCallback((): DocumentBlock[] => {
    return buildRichPkbReportBlocks({
      synthesis,
      savedPerformances: filteredPerformances,
      domainAnalytics,
      meta: pkbMeta,
      scope: pkbScope,
      customExecutiveSummary: customSummary,
      customRecommendations,
      kpi,
    });
  }, [
    synthesis,
    filteredPerformances,
    domainAnalytics,
    pkbMeta,
    pkbScope,
    customSummary,
    customRecommendations,
    kpi,
  ]);

  const handlePrintReport = () => {
    setPrintState({
      open: true,
      title: `Dokumen Bukti Kinerja & PKB Guru — ${selectedTeacher?.nama_lengkap || 'Guru Madrasah'}`,
      subtitle: activeMadrasah?.nama_madrasah || 'Madrasah Ibtidaiyah',
      periodLabel: activeYear
        ? `Tahun Pelajaran ${activeYear.tahun_pelajaran} · Semester ${filterSemester || activeYear.semester || 'Ganjil'}`
        : undefined,
      blocks: buildReportBlocks(),
    });
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const activeItems =
      filteredPerformances.length > 0 ? filteredPerformances : synthesis.generatedIndicators;

    const sheet1Rows = activeItems.map((p, idx) => {
      const tch = p.teacher_id ? teachers.find((t) => t.id === p.teacher_id) : defaultTeacher;
      return {
        No: idx + 1,
        'Nama Guru': tch?.nama_lengkap || selectedTeacher?.nama_lengkap || '',
        'Domain PKB': p.domain_pkb,
        'Indikator Kinerja': p.indikator_kinerja,
        'Bukti Fisik': p.bukti_fisik,
        'Deskripsi Kinerja & Refleksi': p.catatan_refleksi,
        'Skor Penilaian': p.skor_penilaian,
        Status: p.status,
        'Tanggal Evaluasi': p.tanggal_unggah,
      };
    });
    const ws1 = XLSX.utils.json_to_sheet(
      sheet1Rows.length > 0 ? sheet1Rows : [{ Keterangan: 'Belum ada data kinerja' }]
    );
    XLSX.utils.book_append_sheet(wb, ws1, 'Portofolio Kinerja PKB');

    const sheet2Rows = synthesis.menuRows.map((m, idx) => ({
      No: idx + 1,
      'Menu Sumber Aplikasi': m.menuLabel,
      'Domain PKB Terkait': m.domainPkb,
      'Volume Data': m.countBadge,
      'Data Riil yang Diambil': m.dataSnapshot,
      'Deskripsi Bukti Kinerja': m.evidenceDescription,
    }));
    const ws2 = XLSX.utils.json_to_sheet(sheet2Rows);
    XLSX.utils.book_append_sheet(wb, ws2, 'Rekap Data Seluruh Menu');

    XLSX.writeFile(wb, `Dokumen_Bukti_Kinerja_PKB_SIPENA_MI_${getTodayIso()}.xlsx`);
    showToast({
      variant: 'success',
      title: 'Dokumen Bukti Kinerja & Rekap Seluruh Menu diekspor ke Excel (.xlsx)',
    });
  };

  const handleArchiveReport = async () => {
    if (!user) return;
    setArchiving(true);
    try {
      const fase: FaseType = draftContext.fase || 'B';
      await teacherPerformanceService.archiveReportDocument({
        userId: user.uid,
        judul: `Dokumen Bukti Kinerja & PKB — ${selectedTeacher?.nama_lengkap || 'Guru Madrasah'} (${getTodayIso()})`,
        madrasahId: activeMadrasah?.id ?? null,
        teacherId: selectedTeacher?.id ?? null,
        academicYearId: filterAcademicYearId || activeYear?.id || null,
        semester: (filterSemester || activeYear?.semester || 'Ganjil') as SemesterType,
        fase,
        ringkasan: `${synthesis.activeMenuCount}/${synthesis.totalMenuCount} menu aktif terintegrasi · ${kpi.total} indikator kinerja (${kpi.completionRate}% terpenuhi) · Rata-rata Skor ${kpi.avgScore}/100`,
        blocks: buildReportBlocks(),
      });
      showToast({
        variant: 'success',
        title: 'Dokumen Bukti Kinerja & PKB berhasil diarsipkan ke Arsip Dokumen',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengarsipkan',
        description: extractErrorMessage(err),
      });
    } finally {
      setArchiving(false);
    }
  };

  if (loading) {
    return <LoadingState rows={5} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={() => loadData(false)} />;
  }

  const displayedSummary = customSummary.trim() || synthesis.executiveSummary;
  const displayedRecommendations =
    customRecommendations.trim() || synthesis.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n');

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[var(--app-primary)] border border-emerald-200 dark:border-emerald-800/70">
              <Award className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Bukti Kinerja &amp; PKB Guru
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Dokumen bukti kinerja terintegrasi dari seluruh menu aplikasi SIPENA-MISP beserta portofolio PKB pendidik.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            loading={refreshingAll}
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => loadData(true)}
          >
            Segarkan Semua Menu
          </Button>
          <Button
            variant="outline"
            loading={syncingPortfolio}
            icon={<DatabaseZap className="h-4 w-4 text-[var(--app-primary)]" />}
            onClick={handleClickSyncPortfolio}
          >
            Sinkronkan ke Portofolio
          </Button>
          <Button
            variant="primary"
            icon={<Printer className="h-4 w-4" />}
            onClick={handlePrintReport}
          >
            Cetak / Unduh Dokumen
          </Button>
        </div>
      </div>

      {/* 4 Key KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Menu Aplikasi Terintegrasi</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[var(--app-primary)]">
              <DatabaseZap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {synthesis.activeMenuCount} <span className="text-sm font-normal text-slate-500 dark:text-slate-400">/ {synthesis.totalMenuCount} menu</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Data riil ditarik otomatis ke dokumen kinerja
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Indikator Kinerja Terpenuhi</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 dark:bg-sky-950/45 text-sky-700 dark:text-sky-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpi.completionRate}%
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpi.fulfilled} dari {kpi.total} indikator ({kpi.isSavedCount > 0 ? 'tersimpan di DB' : 'pratinjau sinkron'})
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Rata-rata Skor Kinerja</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/45 text-amber-700 dark:text-amber-400">
              <BookOpenCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpi.avgScore} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">/ 100</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {synthesis.stats.totalModules} modul · {synthesis.stats.totalAssessments} asesmen · {synthesis.stats.attendanceSessionsCount} presensi
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Dokumen &amp; Arsip Terkait</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[var(--app-primary)]">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {synthesis.stats.archivedDocsCount}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {synthesis.stats.archivedFinalCount} Final · {synthesis.stats.journalsCount} Administrasi Guru
          </p>
        </div>
      </section>

      {/* Global Filter Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            label="Guru / Pendidik"
            value={filterTeacherId}
            onChange={(e) => setFilterTeacherId(e.target.value)}
            options={[
              { value: '', label: 'Semua Guru Madrasah' },
              ...teachers.map((t) => ({ value: t.id, label: `${t.nama_lengkap} (${t.jabatan})` })),
            ]}
          />
          <Select
            label="Tahun Pelajaran"
            value={filterAcademicYearId}
            onChange={(e) => setFilterAcademicYearId(e.target.value)}
            options={[
              { value: '', label: 'Semua Tahun Pelajaran' },
              ...years.map((y) => ({
                value: y.id,
                label: `${y.tahun_pelajaran} (${y.semester})`,
              })),
            ]}
          />
          <Select
            label="Semester"
            value={filterSemester}
            onChange={(e) => setFilterSemester(e.target.value as '' | SemesterType)}
            options={[
              { value: '', label: 'Semua Semester' },
              { value: 'Ganjil', label: 'Semester Ganjil' },
              { value: 'Genap', label: 'Semester Genap' },
            ]}
          />
          <Select
            label="Domain PKB"
            value={filterDomain}
            onChange={(e) => setFilterDomain(e.target.value as '' | PkbDomainType)}
            options={[
              { value: '', label: 'Semua Domain Kompetensi' },
              ...PKB_DOMAINS.map((d) => ({ value: d, label: d })),
            ]}
          />
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Pencarian Cepat
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu, indikator, bukti..."
                className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Workspace Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {(
            [
              {
                id: 'document',
                label: `Hasil Dokumen Bukti Kinerja (${synthesis.activeMenuCount}/${synthesis.totalMenuCount} Menu)`,
                icon: FileText,
              },
              {
                id: 'portfolio',
                label: `Kelola Portofolio Item (${filteredPerformances.length})`,
                icon: Award,
              },
              {
                id: 'pkb',
                label: 'Capaian 5 Domain Kompetensi PKB',
                icon: BookOpenCheck,
              },
              {
                id: 'analytics',
                label: 'Ekspor & Arsip Laporan Resmi',
                icon: BarChart3,
              },
            ] as Array<{ id: KinerjaTab; label: string; icon: typeof Award }>
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--app-primary)] text-[var(--app-primary)]'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: HASIL DOKUMEN BUKTI KINERJA TERPADU (SELURUH MENU) */}
      {activeTab === 'document' && (
        <div className="space-y-5">
          {/* Action Toolbar */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/40 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                <DatabaseZap className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
                <span>Dokumen Bukti Kinerja Terpadu dari Seluruh Menu SIPENA-MISP</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Setiap baris di bawah ditarik langsung dari data nyata seluruh menu aplikasi untuk membentuk dokumen bukti kinerja resmi yang akurat.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                loading={generatingAi}
                icon={<Sparkles className="h-3.5 w-3.5 text-amber-500" />}
                onClick={handleGenerateAiNarrative}
              >
                Perkaya Narasi dengan AI
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={syncingPortfolio}
                icon={<Layers className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                onClick={handleClickSyncPortfolio}
              >
                Simpan ke Portofolio ({synthesis.generatedIndicators.length} Indikator)
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={archiving}
                icon={<Archive className="h-3.5 w-3.5" />}
                onClick={handleArchiveReport}
              >
                Simpan ke Arsip
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Printer className="h-3.5 w-3.5" />}
                onClick={handlePrintReport}
              >
                Cetak / Unduh Word &amp; PDF
              </Button>
            </div>
          </div>

          {/* Section I & II: Identitas + Ringkasan Eksekutif */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                I. Identitas Pendidik &amp; Periode Dokumen
              </h2>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Nama Guru / Pendidik</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 text-right">
                    {selectedTeacher?.nama_lengkap || 'Semua Guru Madrasah'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">NIP / NUPTK</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100 text-right tabular-nums">
                    {[selectedTeacher?.nip, selectedTeacher?.nuptk].filter(Boolean).join(' / ') || '—'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Satuan Madrasah</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100 text-right">
                    {activeMadrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Periode Penilaian</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-100 text-right">
                    {activeYear?.tahun_pelajaran || '—'} · Semester {filterSemester || activeYear?.semester || 'Ganjil'}
                  </dd>
                </div>
                <div className="py-2 flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Capaian Kinerja Terukur</dt>
                  <dd className="font-semibold text-[#0f764a] dark:text-emerald-400 text-right tabular-nums">
                    {kpi.avgScore}/100 ({kpi.completionRate}% terpenuhi)
                  </dd>
                </div>
              </dl>
            </div>

            <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  II. Ringkasan Eksekutif Bukti Kinerja (Sesuai Data Terambil)
                </h2>
                {customSummary && (
                  <button
                    type="button"
                    onClick={() => setCustomSummary('')}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 underline cursor-pointer"
                  >
                    Reset ke Otomatis
                  </button>
                )}
              </div>
              <Textarea
                rows={5}
                value={displayedSummary}
                onChange={(e) => setCustomSummary(e.target.value)}
                placeholder="Ringkasan eksekutif bukti kinerja berdasarkan seluruh data menu..."
              />
            </div>
          </div>

          {/* Section III: Matriks Data Riil dari Seluruh Menu */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  III. Matriks Rekapitulasi Bukti Kinerja dari Seluruh Menu Aplikasi ({filteredMenuRows.length} Menu)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Menampilkan judul dokumen, angka kuantitatif, dan deskripsi kinerja jelas sesuai data aktual yang ditarik dari tiap menu.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                icon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                onClick={handleExportExcel}
              >
                Ekspor Excel (.xlsx)
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 font-semibold">
                  <tr>
                    <th className="px-4 py-3 w-10">No</th>
                    <th className="px-4 py-3 w-52">Menu Sumber SIPENA-MISP</th>
                    <th className="px-4 py-3 w-40">Domain PKB</th>
                    <th className="px-4 py-3">Data Riil yang Diambil</th>
                    <th className="px-4 py-3">Deskripsi Bukti Kinerja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredMenuRows.map((row, idx) => (
                    <tr
                      key={row.id}
                      className={row.hasData ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/60' : 'bg-slate-50/40 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400'}
                    >
                      <td className="px-4 py-3 align-top tabular-nums font-medium">{idx + 1}</td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{row.menuLabel}</div>
                        <div
                          className={`mt-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                            row.hasData
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.countBadge}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top font-medium text-slate-700 dark:text-slate-300">
                        {row.domainPkb}
                      </td>
                      <td className="px-4 py-3 align-top text-slate-700 dark:text-slate-300 max-w-xs">
                        {row.dataSnapshot}
                      </td>
                      <td className="px-4 py-3 align-top text-slate-800 dark:text-slate-100 leading-relaxed max-w-md">
                        {row.evidenceDescription}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section IV & VI Preview: Sintesis Indikator 5 Domain + Rekomendasi Tindak Lanjut */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    IV. Rangkuman Indikator Kinerja Terbentuk Otomatis ({synthesis.generatedIndicators.length} Indikator)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {scopedPerformances.length > 0
                      ? `Saat cetak/ekspor, dokumen memuat ${scopedPerformances.length} item Portofolio tersimpan Anda beserta seluruh matriks menu di atas.`
                      : 'Klik "Simpan ke Portofolio" di atas untuk menyimpan indikator otomatis ini ke database portofolio Anda.'}
                  </p>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {synthesis.generatedIndicators.map((ind, i) => {
                  const st = formatStatusIndicator(ind.status);
                  return (
                    <div key={i} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="inline-block rounded bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-[#0f764a] dark:text-emerald-400 mb-1">
                            {ind.domain_pkb}
                          </span>
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{ind.indikator_kinerja}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {ind.skor_penilaian}/100
                          </span>
                          <div className={`text-[11px] font-medium ${st.color}`}>{st.label}</div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        <strong>Bukti Fisik:</strong> {ind.bukti_fisik}
                      </p>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                        {ind.catatan_refleksi}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 h-fit">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  V. Rekomendasi Tindak Lanjut &amp; PKB
                </h2>
                {customRecommendations && (
                  <button
                    type="button"
                    onClick={() => setCustomRecommendations('')}
                    className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 underline cursor-pointer"
                  >
                    Reset ke Otomatis
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Disusun otomatis berdasarkan kelengkapan data pada seluruh menu aplikasi dan dapat disunting sebelum dicetak/diarsipkan.
              </p>
              <Textarea
                rows={8}
                value={displayedRecommendations}
                onChange={(e) => setCustomRecommendations(e.target.value)}
                placeholder="Rekomendasi tindak lanjut PKB..."
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KELOLA PORTOFOLIO ITEM (DATABASE) */}
      {activeTab === 'portfolio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Menampilkan {filteredPerformances.length} dari {scopedPerformances.length} item portofolio tersimpan
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                loading={syncingPortfolio}
                icon={<DatabaseZap className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                onClick={handleClickSyncPortfolio}
              >
                Tarik &amp; Perbarui dari Semua Menu
              </Button>
              <Button
                size="sm"
                variant="outline"
                icon={<Sparkles className="h-3.5 w-3.5 text-[#fcd34d]" />}
                onClick={() => openCreateModal(PKB_DEFAULT_INDICATORS[0])}
              >
                Template Standar PKB
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => openCreateModal()}
              >
                Tambah Item Manual
              </Button>
            </div>
          </div>

          {filteredPerformances.length === 0 ? (
            <EmptyState
              icon={<Award className="h-7 w-7" />}
              title="Belum ada item bukti kinerja tersimpan di portofolio"
              description="Klik 'Tarik & Perbarui dari Semua Menu' untuk mengisi portofolio secara otomatis berdasarkan seluruh data aplikasi, atau tambah secara manual."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="primary"
                    loading={syncingPortfolio}
                    icon={<DatabaseZap className="h-4 w-4" />}
                    onClick={handleClickSyncPortfolio}
                  >
                    Sinkronkan Otomatis dari Semua Menu
                  </Button>
                  <Button variant="outline" onClick={() => openCreateModal()}>
                    Tambah Item Manual
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-sm">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Domain &amp; Indikator Kinerja</th>
                      <th className="px-4 py-3">Bukti Fisik &amp; Tautan Dokumen</th>
                      <th className="px-4 py-3">Deskripsi Kinerja &amp; Refleksi</th>
                      <th className="px-4 py-3 text-right">Skor</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredPerformances.map((item) => {
                      const statusInfo = formatStatusIndicator(item.status);
                      const teacherObj = item.teacher_id
                        ? teachers.find((t) => t.id === item.teacher_id)
                        : defaultTeacher;

                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-4 py-3.5 align-top max-w-xs">
                            <span className="inline-flex items-center rounded-md bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[11px] font-semibold text-[var(--app-primary)] mb-1">
                              {item.domain_pkb}
                            </span>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.indikator_kinerja}
                            </div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {teacherObj ? teacherObj.nama_lengkap : 'Guru'} · {formatDateId(item.tanggal_unggah)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top max-w-xs text-xs text-slate-700 dark:text-slate-300">
                            <div className="font-medium text-slate-800 dark:text-slate-100">{item.bukti_fisik || '—'}</div>
                            {item.tautan_dokumen && (
                              <button
                                type="button"
                                onClick={() => openExternalLinkSafe(item.tautan_dokumen)}
                                className="mt-1.5 inline-flex items-center gap-1 text-[var(--app-primary)] hover:underline font-medium cursor-pointer"
                              >
                                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate max-w-[200px]">{item.tautan_dokumen}</span>
                              </button>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                            <p className="line-clamp-4 leading-relaxed">{item.catatan_refleksi || '—'}</p>
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap tabular-nums">
                            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                              {item.skor_penilaian}
                            </span>
                            <span className="text-xs text-slate-400">/100</span>
                          </td>
                          <td className="px-4 py-3.5 align-top whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusInfo.color}`}
                            >
                              <span className={`h-2 w-2 rounded-full ${statusInfo.dot}`} />
                              {statusInfo.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                title="Edit Bukti Kinerja"
                                onClick={() => openEditModal(item)}
                                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Hapus Bukti Kinerja"
                                onClick={() => setDeleteId(item.id)}
                                className="rounded-lg p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: CAPAIAN DOMAIN PKB */}
      {activeTab === 'pkb' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Capaian Berdasarkan 5 Domain Kompetensi Guru &amp; PKB
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Dihitung dari {scopedPerformances.length > 0 ? 'portofolio item tersimpan' : 'data sinkron seluruh menu SIPENA-MISP'}.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {domainAnalytics.map((domainObj) => {
              const pctWidth =
                domainObj.count > 0 ? Math.round((domainObj.fulfilled / domainObj.count) * 100) : 0;
              return (
                <div
                  key={domainObj.domain}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{domainObj.domain}</h3>
                      <span className="text-xs font-semibold text-[var(--app-primary)] tabular-nums bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 rounded-md">
                        {domainObj.count} Indikator
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums pt-1">
                      <span>Terpenuhi: <strong>{domainObj.fulfilled}</strong></span>
                      <span>Rata-rata Skor: <strong className="text-[var(--app-primary)]">{domainObj.avg}</strong>/100</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
                      <div
                        className="h-full rounded-full bg-[var(--app-primary)] transition-all"
                        style={{ width: `${pctWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 pt-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">{pctWidth}% kriteria tercapai</span>
                    <Button
                      size="sm"
                      variant="outline"
                      icon={<Plus className="h-3 w-3" />}
                      onClick={() => {
                        const preset = PKB_DEFAULT_INDICATORS.find(
                          (i) => i.domain_pkb === domainObj.domain
                        );
                        openCreateModal(preset);
                      }}
                    >
                      Tambah Bukti Domain Ini
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: STATISTIK & LAPORAN */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ekspor &amp; Arsip Dokumen Bukti Kinerja Terpadu
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Mencakup identitas guru, ringkasan eksekutif, matriks data seluruh 15 menu, rincian indikator, dan rekomendasi tindak lanjut.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="outline"
                icon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={handleExportExcel}
              >
                Ekspor Excel (.xlsx)
              </Button>
              <Button
                variant="outline"
                icon={<Archive className="h-4 w-4" />}
                onClick={handleArchiveReport}
                loading={archiving}
              >
                Simpan ke Arsip
              </Button>
              <Button
                variant="primary"
                icon={<Printer className="h-4 w-4" />}
                onClick={handlePrintReport}
              >
                Cetak / Unduh Word &amp; PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Ringkasan Domain &amp; Skor</h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {domainAnalytics.map((d) => (
                  <div key={d.domain} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="text-slate-700 dark:text-slate-300 font-medium">{d.domain}</span>
                    <div className="flex items-center gap-4 tabular-nums">
                      <span className="text-xs text-slate-500 dark:text-slate-400">{d.count} item</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{d.avg} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rekomendasi Tindak Lanjut Berbasis Data Menu
              </h3>
              <div className="space-y-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {synthesis.recommendations.map((rec, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/50 p-3 border border-emerald-200 dark:border-emerald-800/70 text-emerald-950 dark:text-emerald-100"
                  >
                    <strong>{idx + 1}.</strong> {rec}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT BUKTI KINERJA */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? 'Edit Bukti Kinerja & PKB' : 'Tambah Bukti Kinerja & PKB Baru'}
        subtitle="Dokumentasikan bukti fisik, tautan dokumen pendukung, dan refleksi kinerja guru."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Guru / Pendidik"
              required
              value={form.teacher_id ?? ''}
              onChange={(e) => setForm((prev) => ({ ...prev, teacher_id: e.target.value }))}
              options={[
                { value: '', label: '— Pilih Guru —' },
                ...teachers.map((t) => ({ value: t.id, label: `${t.nama_lengkap} (${t.jabatan})` })),
              ]}
            />
            <Select
              label="Domain Kompetensi PKB"
              required
              value={form.domain_pkb}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, domain_pkb: e.target.value as PkbDomainType }))
              }
              options={PKB_DOMAINS.map((d) => ({ value: d, label: d }))}
            />
            <Select
              label="Semester"
              value={form.semester}
              onChange={(e) => setForm((prev) => ({ ...prev, semester: e.target.value as SemesterType }))}
              options={[
                { value: 'Ganjil', label: 'Semester Ganjil' },
                { value: 'Genap', label: 'Semester Genap' },
              ]}
            />
            <Select
              label="Status Kinerja"
              value={form.status}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, status: e.target.value as KinerjaStatusType }))
              }
              options={KINERJA_STATUSES.map((s) => ({ value: s, label: s }))}
            />
            <Input
              label="Tanggal Unggah / Evaluasi"
              type="date"
              required
              value={form.tanggal_unggah}
              onChange={(e) => setForm((prev) => ({ ...prev, tanggal_unggah: e.target.value }))}
            />
            <Input
              label="Skor Penilaian (0–100)"
              type="number"
              required
              value={String(form.skor_penilaian)}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, skor_penilaian: Number(e.target.value) || 0 }))
              }
            />
          </div>

          <Input
            label="Indikator Kinerja"
            required
            placeholder="Contoh: Penyusunan Modul Ajar Kurikulum Merdeka & LKPD Berdiferensiasi"
            value={form.indikator_kinerja}
            onChange={(e) => setForm((prev) => ({ ...prev, indikator_kinerja: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Bukti Fisik / Dokumen Pendukung"
              placeholder="Contoh: Lembar Pengesahan Kepala Madrasah & Dokumen PDF"
              value={form.bukti_fisik}
              onChange={(e) => setForm((prev) => ({ ...prev, bukti_fisik: e.target.value }))}
            />
            <Input
              label="Tautan Dokumen / URL (Opsional)"
              placeholder="https://drive.google.com/... atau tautan arsip"
              value={form.tautan_dokumen}
              onChange={(e) => setForm((prev) => ({ ...prev, tautan_dokumen: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Deskripsi Kinerja &amp; Catatan Refleksi Guru
            </label>
            <textarea
              rows={4}
              value={form.catatan_refleksi}
              onChange={(e) => setForm((prev) => ({ ...prev, catatan_refleksi: e.target.value }))}
              placeholder="Refleksi ketercapaian, kendala yang dihadapi, dan rencana perbaikan..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editingItem ? 'Simpan Perubahan' : 'Simpan Bukti Kinerja'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* SYNC PORTFOLIO CONFIRM MODAL */}
      <Modal
        open={syncPortfolioModalOpen}
        onClose={() => setSyncPortfolioModalOpen(false)}
        title="Sinkronkan Data Seluruh Menu ke Portofolio Bukti Kinerja"
        subtitle="Pilih cara memperbarui item portofolio Anda dari data aplikasi terbaru."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Sistem telah membentuk <strong>{synthesis.generatedIndicators.length} indikator bukti kinerja</strong> yang merangkum data riil dari <strong>{synthesis.activeMenuCount} menu aktif</strong> di SIPENA-MISP.
          </p>
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/45 p-3 text-xs text-emerald-950 dark:text-emerald-100">
            <strong>Perbarui &amp; Lengkapi Otomatis:</strong> Memperbarui indikator sinkronisasi sebelumnya dengan angka &amp; deskripsi terbaru sambil tetap mempertahankan catatan manual/sertifikat PKB Anda.
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <Button
              variant="outline"
              onClick={() => setSyncPortfolioModalOpen(false)}
              disabled={syncingPortfolio}
            >
              Batal
            </Button>
            <Button
              variant="secondary"
              loading={syncingPortfolio}
              onClick={() => handleSyncToPortfolio('append')}
            >
              Tambahkan Sebagai Item Baru
            </Button>
            <Button
              variant="primary"
              loading={syncingPortfolio}
              onClick={() => handleSyncToPortfolio('upsert')}
            >
              Perbarui &amp; Lengkapi Otomatis
            </Button>
          </div>
        </div>
      </Modal>

      {/* CONFIRM DELETE DIALOG */}
      <ConfirmDialog
        open={Boolean(deleteId)}
        onClose={() => setDeleteId(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Bukti Kinerja?"
        description="Data bukti fisik dan portofolio PKB ini akan dihapus permanen."
        loading={deleting}
      />

      {/* PRINT PREVIEW MODAL */}
      <PrintPreviewModal
        open={printState.open}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
        title={printState.title}
        subtitle={printState.subtitle}
        periodLabel={printState.periodLabel}
        htmlBody={printState.htmlBody}
        blocks={printState.blocks}
      />
    </div>
  );
}
