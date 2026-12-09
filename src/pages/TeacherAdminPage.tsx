import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  DatabaseZap,
  FilePlus2,
  FileSpreadsheet,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AiRevisionBar } from '../components/ai/AiRevisionBar';
import { LearningContextPanel } from '../components/ai/LearningContextPanel';
import { escapeHtml, nl2brHtml, PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { attendanceService } from '../services/attendanceService';
import { bkService } from '../services/bkService';
import { curriculumDataService } from '../services/curriculumDataService';
import { gradeRaportService } from '../services/gradeRaportService';
import { studentReportService } from '../services/studentReportService';
import { studentService } from '../services/studentService';
import { teacherPerformanceService } from '../services/teacherPerformanceService';
import { teacherScheduleService } from '../services/teacherScheduleService';
import type { DocumentStatus, JournalEntryRow, TeacherJournal } from '../types/database';
import {
  buildCrossMenuSourceContext,
  buildSyncedAdminDraft,
  computeSourceCoverage,
  EMPTY_CROSS_MENU_DATASETS,
  type CrossMenuDatasets,
} from '../utils/teacherAdminSync';
import {
  dedupeClassText,
  extractErrorMessage,
  formatClassLabel,
  formatDateTimeId,
} from '../utils/format';

interface TeacherAdminPageProps {
  mode: 'administrasi-guru' | 'laporan-hasil-belajar';
}

const ADMIN_TYPES = [
  'Jurnal Mengajar',
  'Jurnal Kelas',
  'Agenda Guru',
  'Daftar Hadir',
  'Daftar Nilai',
  'Catatan Perkembangan Siswa',
  'Program Remedial',
  'Program Pengayaan',
  'Refleksi Pembelajaran',
];

export function TeacherAdminPage({ mode }: TeacherAdminPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    draftContext,
    selectedContextId,
    depth,
    modelName,
    madrasahs,
    teachers,
    years,
    subjects,
    classes,
    buildPromptContext,
  } = useLearningContext();

  const isReportMode = mode === 'laporan-hasil-belajar';

  const [loadingList, setLoadingList] = useState(true);
  const [journals, setJournals] = useState<TeacherJournal[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docId, setDocId] = useState<string | null>(null);
  const [versionNum, setVersionNum] = useState(1);
  const [status, setStatus] = useState<DocumentStatus>('Draft');

  const [jenisAdministrasi, setJenisAdministrasi] = useState(
    isReportMode ? 'Laporan Hasil Belajar' : 'Jurnal Mengajar'
  );
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [judul, setJudul] = useState('');
  const [entries, setEntries] = useState<JournalEntryRow[]>([]);
  const [catatanNaratif, setCatatanNaratif] = useState('');
  const [rekomendasi, setRekomendasi] = useState('');

  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeacherJournal | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Cross-menu synchronized datasets (Siswa, Jadwal, Perencanaan, Program, Perangkat, Absensi, Nilai/Rapor, BK, PKB)
  const [datasets, setDatasets] = useState<CrossMenuDatasets>(EMPTY_CROSS_MENU_DATASETS);
  const [syncingData, setSyncingData] = useState(false);
  const [includeSyncInAi, setIncludeSyncInAi] = useState(true);
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);
  const [replaceSyncConfirmOpen, setReplaceSyncConfirmOpen] = useState(false);

  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [tpSyncModalOpen, setTpSyncModalOpen] = useState(false);
  const [selectedTpKeys, setSelectedTpKeys] = useState<string[]>([]);
  const [showGranularSync, setShowGranularSync] = useState(false);

  const schedules = datasets.schedules;
  const learningObjectives = datasets.tpList;

  const activeMadrasah = madrasahs.find((m) => m.id === draftContext.madrasah_id) || madrasahs[0];
  const activeTeacher = teachers.find((t) => t.id === draftContext.teacher_id) || teachers[0];
  const activeYear = years.find((y) => y.id === draftContext.academic_year_id) || years[0];
  const activeSubject = subjects.find((s) => s.id === draftContext.subject_id);
  const clsInfo = classes.find((c) => c.id === draftContext.class_id);

  const syncMetaNames = useMemo(
    () => ({
      madrasah: activeMadrasah,
      teacher: activeTeacher,
      year: activeYear,
      schoolClass: clsInfo,
      subject: activeSubject,
      classes,
      subjects,
      teachers,
    }),
    [activeMadrasah, activeTeacher, activeYear, clsInfo, activeSubject, classes, subjects, teachers]
  );

  const activeDocKind = isReportMode ? 'Laporan Hasil Belajar' : jenisAdministrasi;

  const sourceCoverage = useMemo(
    () => computeSourceCoverage(datasets, draftContext, activeDocKind),
    [datasets, draftContext, activeDocKind]
  );

  useEffect(() => {
    setJenisAdministrasi(isReportMode ? 'Laporan Hasil Belajar' : 'Jurnal Mengajar');
    setEditingId(undefined);
    setDocId(null);
    setJudul('');
    setEntries([]);
    setCatatanNaratif('');
    setRekomendasi('');
    setLastSyncNote(null);
  }, [isReportMode]);

  const loadAll = useCallback(
    async (notifySuccess = false) => {
      if (!user) return;
      if (notifySuccess) setSyncingData(true);
      else setLoadingList(true);
      try {
        const results = await Promise.allSettled([
          curriculumDataService.listJournals(user.uid),
          studentService.listRaw(user.uid),
          teacherScheduleService.list(),
          curriculumDataService.listCP(user.uid),
          curriculumDataService.listTP(user.uid),
          curriculumDataService.listATP(user.uid),
          curriculumDataService.listKaldik(user.uid),
          curriculumDataService.listRPE(user.uid),
          curriculumDataService.listPROTA(user.uid),
          curriculumDataService.listPROMES(user.uid),
          curriculumDataService.listKKTP(user.uid),
          curriculumDataService.listModules(user.uid),
          curriculumDataService.listAssessments(user.uid),
          curriculumDataService.listWorksheets(user.uid),
          curriculumDataService.listMaterials(user.uid),
          attendanceService.list(),
          studentReportService.list(user.uid),
          gradeRaportService.listRaportCards(),
          bkService.listCases(),
          bkService.listSchedules(),
          teacherPerformanceService.list(),
        ]);

        const pick = <T,>(idx: number, fallback: T): T => {
          const r = results[idx];
          return r && r.status === 'fulfilled' ? (r.value as T) : fallback;
        };

        const journalsRes = pick(0, [] as TeacherJournal[]);
        setJournals(journalsRes);
        setDatasets({
          journals: journalsRes,
          students: pick(1, []),
          schedules: pick(2, []),
          cpList: pick(3, []),
          tpList: pick(4, []),
          atpList: pick(5, []),
          kaldikList: pick(6, []),
          rpeList: pick(7, []),
          protaList: pick(8, []),
          promesList: pick(9, []),
          kktpList: pick(10, []),
          modules: pick(11, []),
          assessments: pick(12, []),
          worksheets: pick(13, []),
          materials: pick(14, []),
          attendanceSessions: pick(15, []),
          studentReports: pick(16, []),
          raportCards: pick(17, []),
          bkCases: pick(18, []),
          bkSchedules: pick(19, []),
          performances: pick(20, []),
        });

        if (notifySuccess) {
          showToast({
            variant: 'success',
            title: 'Data seluruh menu berhasil disinkronkan',
            description: 'Data terbaru dari semua menu SIPENA-MISP siap digunakan.',
          });
        }
      } catch (err) {
        showToast({
          variant: 'error',
          title: 'Gagal memuat data administrasi',
          description: extractErrorMessage(err),
        });
      } finally {
        setLoadingList(false);
        setSyncingData(false);
      }
    },
    [user, showToast]
  );

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const loadIntoEditor = (j: TeacherJournal) => {
    setEditingId(j.id);
    setDocId(j.document_id);
    setVersionNum(j.version_number);
    setStatus(j.status);
    setJenisAdministrasi(j.jenis_administrasi);
    setTanggal(j.tanggal || new Date().toISOString().slice(0, 10));
    setJudul(j.judul || '');
    setEntries(Array.isArray(j.entries) ? j.entries : []);
    setCatatanNaratif(j.catatan_naratif || '');
    setRekomendasi(j.rekomendasi_tindak_lanjut || '');
    setLastSyncNote(null);
  };

  const resetEditor = () => {
    setEditingId(undefined);
    setDocId(null);
    setVersionNum(1);
    setStatus('Draft');
    setJudul('');
    setEntries([]);
    setCatatanNaratif('');
    setRekomendasi('');
    setLastSyncNote(null);
  };

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const targetDocKind = isReportMode ? 'Laporan Hasil Belajar' : jenisAdministrasi;
      const syncedContextText = includeSyncInAi
        ? buildCrossMenuSourceContext(targetDocKind, datasets, draftContext, syncMetaNames)
        : undefined;
      const res = await aiService.generateDocument<{
        judul: string;
        entries: JournalEntryRow[];
        catatan_naratif: string;
        rekomendasi_tindak_lanjut: string;
      }>({
        userId: user.uid,
        jenisDokumen: targetDocKind,
        context: buildPromptContext(syncedContextText),
        depth,
        modelName,
        options: { jenisAdministrasi: targetDocKind },
      });
      const entriesRes = Array.isArray(res.data.entries) ? res.data.entries : [];
      setJudul(res.data.judul ?? '');
      setEntries(entriesRes);
      setCatatanNaratif(res.data.catatan_naratif ?? '');
      setRekomendasi(res.data.rekomendasi_tindak_lanjut ?? '');
      setLastSyncNote(
        includeSyncInAi
          ? `Disusun AI dengan acuan data terintegrasi lintas menu (${targetDocKind}).`
          : null
      );
      showToast({
        variant: 'success',
        title: `${targetDocKind} berhasil disusun AI`,
        description: `${entriesRes.length} baris catatan disusun berbasis data menu terhubung.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyusun dokumen',
        description: extractErrorMessage(err),
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleRevise = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      const targetDocKind = isReportMode ? 'Laporan Hasil Belajar' : jenisAdministrasi;
      const syncedContextText = includeSyncInAi
        ? buildCrossMenuSourceContext(targetDocKind, datasets, draftContext, syncMetaNames)
        : undefined;
      const res = await aiService.reviseDocument<{
        judul: string;
        entries: JournalEntryRow[];
        catatan_naratif: string;
        rekomendasi_tindak_lanjut: string;
      }>({
        userId: user.uid,
        jenisDokumen: targetDocKind,
        currentData: {
          judul,
          entries,
          catatan_naratif: catatanNaratif,
          rekomendasi_tindak_lanjut: rekomendasi,
        },
        instruction,
        context: buildPromptContext(syncedContextText),
        modelName,
      });
      setJudul(res.data.judul ?? '');
      setEntries(Array.isArray(res.data.entries) ? res.data.entries : []);
      setCatatanNaratif(res.data.catatan_naratif ?? '');
      setRekomendasi(res.data.rekomendasi_tindak_lanjut ?? '');
      showToast({ variant: 'success', title: 'Dokumen berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal merevisi dokumen', description: extractErrorMessage(err) });
    } finally {
      setRevising(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    if (judul.trim().length < 3 || entries.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan minimal 1 baris entri tabel wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await curriculumDataService.saveJournal(
        user.uid,
        {
          document_id: docId,
          learning_context_id: selectedContextId || null,
          academic_year_id: draftContext.academic_year_id || null,
          class_id: draftContext.class_id || null,
          subject_id: draftContext.subject_id || null,
          teacher_id: draftContext.teacher_id || null,
          jenis_administrasi: isReportMode ? 'Laporan Hasil Belajar' : jenisAdministrasi,
          judul,
          tanggal: tanggal || null,
          semester: draftContext.semester ?? null,
          entries,
          catatan_naratif: catatanNaratif,
          rekomendasi_tindak_lanjut: rekomendasi,
          status,
          version_number: versionNum,
        },
        {
          madrasah_id: draftContext.madrasah_id || null,
          teacher_id: draftContext.teacher_id || null,
          academic_year_id: draftContext.academic_year_id || null,
          class_id: draftContext.class_id || null,
          subject_id: draftContext.subject_id || null,
          learning_context_id: selectedContextId || null,
          semester: draftContext.semester ?? null,
          fase: draftContext.fase,
        },
        editingId
      );
      loadIntoEditor(saved);
      await loadAll();
      showToast({ variant: 'success', title: 'Dokumen tersimpan ke database & arsip' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan dokumen', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeJournal(deleteTarget.id);
      if (editingId === deleteTarget.id) resetEditor();
      await loadAll();
      showToast({ variant: 'success', title: 'Dokumen dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus', description: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const tpItemMap = useMemo(() => {
    const map = new Map<
      string,
      { tpTitle: string; kode_tp: string; tujuan: string; materi: string; indikator: string; estimasi_jp: number }
    >();
    for (const tp of learningObjectives) {
      (tp.items || []).forEach((item, idx) => {
        map.set(`${tp.id}-${idx}`, {
          tpTitle: tp.judul,
          kode_tp: item.kode_tp,
          tujuan: item.tujuan,
          materi: item.materi,
          indikator: item.indikator,
          estimasi_jp: item.estimasi_jp,
        });
      });
    }
    return map;
  }, [learningObjectives]);

  const handleSyncScheduleSlot = () => {
    const sched = schedules.find((s) => s.id === selectedScheduleId);
    if (!sched) {
      showToast({ variant: 'error', title: 'Pilih jadwal mengajar terlebih dahulu' });
      return;
    }
    const subj = subjects.find((s) => s.id === sched.subject_id)?.nama_mapel || 'Mata Pelajaran';
    const cls = classes.find((c) => c.id === sched.class_id);
    const clsText = cls ? formatClassLabel(cls, 'space') : 'Kelas MI';
    const linkedTpDescriptions = (sched.linked_tp_ids || [])
      .map((key) => {
        const tp = tpItemMap.get(key);
        return tp ? `[${tp.kode_tp}] ${tp.tujuan}` : key;
      })
      .filter(Boolean);

    const newRow: JournalEntryRow = {
      kolom_utama: `${subj} · ${clsText}`,
      waktu_atau_kode: `${sched.hari}, ${sched.waktu_mulai}-${sched.waktu_selesai} (Jam ${sched.jam_ke || '-'})`,
      uraian:
        linkedTpDescriptions.length > 0
          ? `TP: ${linkedTpDescriptions.join('; ')}${sched.catatan_materi ? `\nMateri: ${sched.catatan_materi}` : ''}`
          : sched.catatan_materi || `Pelaksanaan pembelajaran ${subj} (${sched.jp_count} JP)`,
      status_atau_nilai: 'Terjadwal',
      catatan: `Ruang: ${sched.ruangan || 'Kelas'} · ${sched.jp_count} JP`,
    };

    setEntries((prev) => [...prev, newRow]);
    if (!judul.trim()) {
      setJudul(`${jenisAdministrasi} — ${subj} (${clsText})`);
    }
    showToast({
      variant: 'success',
      title: 'Jadwal & TP berhasil disinkronkan',
      description:
        linkedTpDescriptions.length > 0
          ? `${linkedTpDescriptions.length} TP tersinkron dari jadwal ${sched.hari}.`
          : `Slot jadwal ${sched.hari} ditambahkan ke tabel administrasi.`,
    });
  };

  const handleApplyTpSync = () => {
    if (selectedTpKeys.length === 0) {
      showToast({ variant: 'error', title: 'Pilih minimal 1 Tujuan Pembelajaran (TP)' });
      return;
    }
    const rowsToAdd: JournalEntryRow[] = [];
    for (const key of selectedTpKeys) {
      const info = tpItemMap.get(key);
      if (!info) continue;
      rowsToAdd.push({
        kolom_utama: info.materi || info.tpTitle,
        waktu_atau_kode: info.kode_tp,
        uraian: info.tujuan,
        status_atau_nilai: `${info.estimasi_jp} JP`,
        catatan: info.indikator || '',
      });
    }
    setEntries((prev) => [...prev, ...rowsToAdd]);
    setTpSyncModalOpen(false);
    setSelectedTpKeys([]);
    showToast({
      variant: 'success',
      title: `${rowsToAdd.length} Tujuan Pembelajaran disinkronkan`,
      description: 'Data TP telah ditambahkan ke tabel administrasi guru.',
    });
  };

  const applyCrossMenuAutoFill = (modeFill: 'replace' | 'append') => {
    const synced = buildSyncedAdminDraft(activeDocKind, datasets, draftContext, syncMetaNames);
    if (synced.entries.length === 0) {
      if (synced.catatan_naratif) {
        setCatatanNaratif(synced.catatan_naratif);
        setRekomendasi(synced.rekomendasi_tindak_lanjut);
      }
      showToast({
        variant: 'info',
        title: 'Belum ada data siap tarik untuk konteks ini',
        description:
          'Isi data di menu terkait (Siswa, Absensi, Nilai, BK, Jadwal, TP, Modul) atau gunakan tombol "Susun Format & Draf AI".',
      });
      return;
    }

    if (modeFill === 'replace') {
      setJudul(synced.judul);
      setEntries(synced.entries);
      setCatatanNaratif(synced.catatan_naratif);
      setRekomendasi(synced.rekomendasi_tindak_lanjut);
    } else {
      if (!judul.trim()) setJudul(synced.judul);
      setEntries((prev) => [...prev, ...synced.entries].slice(0, 50));
      if (!catatanNaratif.trim()) setCatatanNaratif(synced.catatan_naratif);
      if (!rekomendasi.trim()) setRekomendasi(synced.rekomendasi_tindak_lanjut);
    }

    setLastSyncNote(synced.summaryLine);
    setReplaceSyncConfirmOpen(false);
    showToast({
      variant: 'success',
      title: `${synced.entries.length} baris berhasil disinkronkan`,
      description: `Sumber: ${synced.matchedSources.join(', ') || 'SIPENA-MISP'}.`,
    });
  };

  const handleClickAutoFill = () => {
    if (entries.length > 0) {
      setReplaceSyncConfirmOpen(true);
      return;
    }
    applyCrossMenuAutoFill('replace');
  };

  const filteredList = useMemo(() => {
    return journals
      .filter((j) =>
        isReportMode
          ? j.jenis_administrasi === 'Laporan Hasil Belajar'
          : j.jenis_administrasi !== 'Laporan Hasil Belajar'
      )
      .filter(
        (j) =>
          j.judul.toLowerCase().includes(searchTerm.toLowerCase()) ||
          j.jenis_administrasi.toLowerCase().includes(searchTerm.toLowerCase())
      );
  }, [journals, isReportMode, searchTerm]);

  const subjName = activeSubject?.nama_mapel || '';
  const semesterLabel = draftContext.semester || activeYear?.semester || 'Ganjil';
  const periodLabel = activeYear
    ? `Semester ${semesterLabel} · Tahun Pelajaran ${activeYear.tahun_pelajaran}`
    : `Semester ${semesterLabel}`;

  const printHtml = useMemo(() => {
    const kelasLabel = clsInfo ? formatClassLabel(clsInfo, 'paren') : `Fase ${draftContext.fase}`;
    return `
      <table class="meta-table">
        <tr><td style="width:26%"><strong>Madrasah</strong></td><td>${escapeHtml(activeMadrasah?.nama_madrasah || '—')}</td></tr>
        <tr><td><strong>Jenis Dokumen</strong></td><td>${escapeHtml(jenisAdministrasi)}</td></tr>
        <tr><td><strong>Tanggal</strong></td><td>${escapeHtml(tanggal)}</td></tr>
        <tr><td><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subjName || '—')}</td></tr>
        <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasLabel)} · Fase ${escapeHtml(draftContext.fase)}</td></tr>
        <tr><td><strong>Semester / Tahun Pelajaran</strong></td><td>${escapeHtml(periodLabel)}</td></tr>
        <tr><td><strong>Guru / Penyusun</strong></td><td>${escapeHtml(activeTeacher?.nama_lengkap || '—')}</td></tr>
      </table>
      <h2>Rincian Tabel</h2>
      <table>
        <thead>
          <tr>
            <th style="width:18%">${isReportMode ? 'Aspek / Mata Pelajaran' : 'Identitas / Topik'}</th>
            <th style="width:14%">${isReportMode ? 'Kode / TP' : 'Waktu / Pertemuan'}</th>
            <th style="width:32%">Uraian / Deskripsi Capaian</th>
            <th style="width:14%">${isReportMode ? 'Nilai / Predikat' : 'Status / Hasil'}</th>
            <th style="width:22%">Catatan</th>
          </tr>
        </thead>
        <tbody>
          ${entries
            .map(
              (r) =>
                `<tr><td>${escapeHtml(r.kolom_utama)}</td><td>${escapeHtml(r.waktu_atau_kode)}</td><td>${nl2brHtml(r.uraian)}</td><td>${escapeHtml(r.status_atau_nilai)}</td><td>${nl2brHtml(r.catatan)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <h2>Catatan Naratif</h2>${nl2brHtml(catatanNaratif)}
      <h2>Rekomendasi Tindak Lanjut</h2>${nl2brHtml(rekomendasi)}
    `;
  }, [
    jenisAdministrasi,
    tanggal,
    entries,
    catatanNaratif,
    rekomendasi,
    isReportMode,
    activeMadrasah,
    activeTeacher,
    subjName,
    clsInfo,
    draftContext.fase,
    periodLabel,
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isReportMode ? 'Laporan Hasil Belajar Siswa MI' : 'Administrasi Guru Madrasah'}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isReportMode
            ? 'Susun rekap nilai, deskripsi capaian kompetensi naratif, dan rekomendasi tindak lanjut untuk wali murid.'
            : 'Kelola 9 jenis administrasi guru MI: Jurnal Mengajar, Agenda Guru, Daftar Hadir, Daftar Nilai, Remedial, Pengayaan, dan Refleksi.'}
        </p>
      </div>

      <LearningContextPanel
        compactByDefault
        mode="administrasi-guru"
        linkedSourceLabel={
          isReportMode
            ? 'Mode: Laporan Hasil Belajar Siswa'
            : `Jenis Dokumen: ${jenisAdministrasi}`
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 min-w-0 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {isReportMode ? (
                  <Award className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                ) : (
                  <FileSpreadsheet className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                )}
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isReportMode ? 'Penyusun Laporan Hasil Belajar' : 'Editor Administrasi Guru'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <Button size="sm" variant="ghost" onClick={resetEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                    Buat Baru
                  </Button>
                )}
                <Button loading={generating} onClick={handleGenerate} icon={<Sparkles className="h-4 w-4" />}>
                  {isReportMode ? 'Susun Laporan dengan AI' : 'Susun Format & Draf AI'}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {!isReportMode ? (
                <Select
                  label="Jenis Administrasi"
                  value={jenisAdministrasi}
                  onChange={(e) => {
                    setJenisAdministrasi(e.target.value);
                    setLastSyncNote(null);
                  }}
                  options={ADMIN_TYPES.map((t) => ({ value: t, label: t }))}
                />
              ) : (
                <Input label="Jenis Dokumen" value="Laporan Hasil Belajar" disabled />
              )}
              <Input
                label="Tanggal"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
              />
              <Input
                label="Judul Dokumen"
                placeholder={isReportMode ? 'Laporan Hasil Belajar Kelas 4' : `${jenisAdministrasi} — Kelas 4`}
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
              />
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/40 p-3.5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                    <DatabaseZap className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
                    <span>Sinkronisasi Data Seluruh Menu untuk {activeDocKind}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Menu tersorot hijau otomatis ditarik sebagai sumber data utama dan konteks AI.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={syncingData}
                    onClick={() => loadAll(true)}
                    icon={<RefreshCw className="h-3.5 w-3.5" />}
                  >
                    Segarkan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleClickAutoFill}
                    icon={<Layers className="h-3.5 w-3.5" />}
                  >
                    Tarik &amp; Isi Otomatis
                  </Button>
                  {entries.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => applyCrossMenuAutoFill('append')}
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Tambahkan Baris
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {sourceCoverage.map((item) => (
                  <div
                    key={item.key}
                    className={`rounded-lg border px-2.5 py-2 text-[11px] transition ${
                      item.isPrimaryForDoc
                        ? item.totalCount > 0
                          ? 'border-emerald-300 dark:border-emerald-700/80 bg-white dark:bg-slate-900 text-emerald-950 dark:text-emerald-100'
                          : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                        : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 font-semibold">
                      <span className="truncate">{item.label}</span>
                      {item.isPrimaryForDoc && (
                        <span className="shrink-0 text-[10px] font-bold text-[#0f764a] dark:text-emerald-400">
                          {item.totalCount > 0 ? 'Terhubung' : 'Kosong'}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] opacity-85 truncate">{item.countText}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-800/70 pt-2.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeSyncInAi}
                    onChange={(e) => setIncludeSyncInAi(e.target.checked)}
                    className="rounded text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
                  />
                  <span>Sertakan data seluruh menu terhubung saat menyusun / merevisi dengan AI</span>
                </label>

                {!isReportMode && (
                  <button
                    type="button"
                    onClick={() => setShowGranularSync((v) => !v)}
                    className="text-xs font-medium text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {showGranularSync ? 'Tutup Pilihan Slot Jadwal & TP' : 'Pilih Slot Jadwal / Butir TP Manual'}
                  </button>
                )}
              </div>

              {lastSyncNote && (
                <div className="flex items-center gap-1.5 rounded-md bg-white/90 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/70 px-2.5 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400 shrink-0" />
                  <span>{lastSyncNote}</span>
                </div>
              )}

              {!isReportMode && showGranularSync && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <CalendarDays className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
                      <span>Tarik Parsial: Jadwal Mengajar &amp; Tujuan Pembelajaran (TP)</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setTpSyncModalOpen(true)}
                      icon={<BookOpen className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    >
                      Pilih Butir TP ({learningObjectives.reduce((sum, tp) => sum + (tp.items?.length || 0), 0)})
                    </Button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedScheduleId}
                      onChange={(e) => setSelectedScheduleId(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                    >
                      <option value="">
                        {schedules.length === 0
                          ? 'Belum ada slot pada Jadwal Mengajar'
                          : 'Pilih slot Jadwal Mengajar untuk disinkronkan...'}
                      </option>
                      {schedules.map((s) => {
                        const subjLabel = subjects.find((x) => x.id === s.subject_id)?.nama_mapel || 'Mapel';
                        const cls = classes.find((x) => x.id === s.class_id);
                        const clsName = cls ? formatClassLabel(cls, 'space') : 'Kelas';
                        return (
                          <option key={s.id} value={s.id}>
                            {s.hari} ({s.waktu_mulai}-{s.waktu_selesai}) · {subjLabel} · {clsName} ({s.linked_tp_ids?.length || 0} TP)
                          </option>
                        );
                      })}
                    </select>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleSyncScheduleSlot}
                      disabled={schedules.length === 0}
                      icon={<RefreshCw className="h-3.5 w-3.5" />}
                    >
                      Tarik Slot ke Tabel
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Tabel Data ({entries.length} baris)
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setEntries((prev) => [
                      ...prev,
                      {
                        kolom_utama: '',
                        waktu_atau_kode: '',
                        uraian: '',
                        status_atau_nilai: '',
                        catatan: '',
                      },
                    ])
                  }
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Tambah Baris
                </Button>
              </div>

              {entries.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Klik tombol AI di atas untuk menyiapkan format tabel beserta contoh pengisian yang siap disesuaikan.
                </p>
              ) : (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="p-2 text-left">{isReportMode ? 'Aspek / Mapel' : 'Topik / Nama'}</th>
                        <th className="p-2 text-left w-28">{isReportMode ? 'Kode TP' : 'Waktu'}</th>
                        <th className="p-2 text-left">Uraian / Deskripsi</th>
                        <th className="p-2 text-left w-28">{isReportMode ? 'Nilai' : 'Status'}</th>
                        <th className="p-2 text-left">Catatan</th>
                        <th className="p-2 w-8"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {entries.map((row, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.kolom_utama}
                              onChange={(e) =>
                                setEntries((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, kolom_utama: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.waktu_atau_kode}
                              onChange={(e) =>
                                setEntries((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, waktu_atau_kode: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <textarea
                              rows={2}
                              value={row.uraian}
                              onChange={(e) =>
                                setEntries((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, uraian: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.status_atau_nilai}
                              onChange={(e) =>
                                setEntries((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, status_atau_nilai: e.target.value } : r
                                  )
                                )
                              }
                              className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={row.catatan}
                              onChange={(e) =>
                                setEntries((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, catatan: e.target.value } : r))
                                )
                              }
                              className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                            />
                          </td>
                          <td className="p-2">
                            <button
                              type="button"
                              onClick={() => setEntries((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="Catatan Naratif"
                rows={4}
                value={catatanNaratif}
                onChange={(e) => setCatatanNaratif(e.target.value)}
              />
              <Textarea
                label="Rekomendasi Tindak Lanjut"
                rows={4}
                value={rekomendasi}
                onChange={(e) => setRekomendasi(e.target.value)}
              />
            </div>
          </div>

          {entries.length > 0 && (
            <AiRevisionBar
              status={status}
              onStatusChange={setStatus}
              onSave={handleSave}
              saving={saving}
              onRevise={handleRevise}
              revising={revising}
              onPrint={() => setPrintOpen(true)}
              canDelete={Boolean(editingId)}
              onDelete={() => {
                const found = journals.find((j) => j.id === editingId);
                if (found) setDeleteTarget(found);
              }}
              saveLabel={editingId ? 'Perbarui Dokumen' : 'Simpan Dokumen'}
            />
          )}
        </div>

        <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {isReportMode ? 'Laporan Tersimpan' : 'Administrasi Tersimpan'} ({filteredList.length})
          </h2>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari dokumen..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
            />
          </div>

          {loadingList ? (
            <LoadingState rows={4} />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={<FileSpreadsheet className="h-5 w-5" />}
              title="Belum ada dokumen tersimpan"
              description="Susun catatan administrasi atau laporan lalu simpan ke arsip."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredList.map((j) => (
                <li key={j.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(j)}
                    className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                  >
                    <p
                      className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                        editingId === j.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {dedupeClassText(j.judul)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {j.jenis_administrasi} · {j.status}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeId(j.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(j)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={judul || jenisAdministrasi}
        subtitle={`${subjName}${clsInfo ? ` · ${formatClassLabel(clsInfo, 'paren')}` : ` · Fase ${draftContext.fase}`}`}
        periodLabel={periodLabel}
        htmlBody={printHtml}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Dokumen?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />

      <ConfirmDialog
        open={replaceSyncConfirmOpen}
        onClose={() => setReplaceSyncConfirmOpen(false)}
        onConfirm={() => applyCrossMenuAutoFill('replace')}
        title={`Ganti Isi Tabel dengan Data ${activeDocKind} Terbaru?`}
        description={`Tabel saat ini sudah memiliki ${entries.length} baris. Mengganti akan menimpa baris yang ada dengan hasil sinkronisasi otomatis dari menu terkait (atau pilih Batal lalu klik "Tambahkan Baris").`}
        confirmLabel="Ya, Ganti & Sinkronkan"
        destructive={false}
      />

      <Modal
        open={tpSyncModalOpen}
        onClose={() => setTpSyncModalOpen(false)}
        title="Sinkronisasi Tujuan Pembelajaran (TP) ke Administrasi Guru"
        subtitle="Pilih butir Tujuan Pembelajaran yang ingin dimasukkan ke tabel administrasi guru."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 space-y-3">
            {learningObjectives.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 italic">
                Belum ada data Tujuan Pembelajaran (TP). Buat dokumen TP terlebih dahulu di menu Perencanaan.
              </p>
            ) : (
              learningObjectives.map((tp) => (
                <div key={tp.id} className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{tp.judul}</p>
                  {(tp.items || []).map((item, idx) => {
                    const key = `${tp.id}-${idx}`;
                    const checked = selectedTpKeys.includes(key);
                    return (
                      <div
                        key={key}
                        onClick={() =>
                          setSelectedTpKeys((prev) =>
                            checked ? prev.filter((k) => k !== key) : [...prev, key]
                          )
                        }
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs cursor-pointer transition ${
                          checked
                            ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-100'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="mt-0.5 rounded text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#0f764a] dark:text-emerald-400">
                            [{item.kode_tp}] {item.materi ? `· ${item.materi}` : ''} ({item.estimasi_jp} JP)
                          </div>
                          <p className="mt-0.5 text-slate-700 dark:text-slate-300">{item.tujuan}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
            <Button type="button" variant="outline" onClick={() => setTpSyncModalOpen(false)}>
              Batal
            </Button>
            <Button type="button" onClick={handleApplyTpSync}>
              Sinkronkan {selectedTpKeys.length} TP Terpilih
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
