import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Award,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  FileDown,
  FileSpreadsheet,
  Plus,
  Printer,
  Save,
  Sparkles,
  Target,
  Trash2,
  Upload,
  Users,
  UsersRound,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { curriculumDataService } from '../services/curriculumDataService';
import { settingsService } from '../services/settingsService';
import { studentReportService } from '../services/studentReportService';
import { studentService } from '../services/studentService';
import type {
  DocumentStatus,
  FaseType,
  LearningObjective,
  SemesterType,
  StudentGradeRow,
  StudentReport,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { DOCUMENT_STATUS_OPTIONS } from '../utils/constants';
import { formativeReportToBlocks } from '../utils/documentBlocks';
import {
  dedupeClassText,
  extractErrorMessage,
  formatClassLabel,
  formatDateTimeId,
} from '../utils/format';

function clampScore(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(100, Math.max(0, Math.round(v * 10) / 10));
}

function computeFormativeMetrics(
  row: Pick<
    StudentGradeRow,
    'nilai_formatif' | 'nilai_sumatif' | 'nilai_keterampilan' | 'nilai_sas' | 'sumatif_bab'
  >,
  preservedWeights: { jumlahBab: number; bf: number; bs: number; bk: number; bsas: number },
  kkm: number
): Pick<StudentGradeRow, 'nilai_akhir' | 'predikat' | 'status_kktp'> {
  const f = clampScore(row.nilai_formatif);
  const s = clampScore(row.nilai_sumatif);
  const sas = clampScore(row.nilai_sas ?? 0);

  // Preserve Sumatif + SAS final score silently if Sumatif or SAS were already recorded
  const hasSumatifOrSas =
    sas > 0 ||
    s > 0 ||
    Boolean(row.sumatif_bab && Object.keys(row.sumatif_bab).length > 0);
  const totalWeight = Math.max(1, preservedWeights.bs + preservedWeights.bsas);
  const finalScore = hasSumatifOrSas
    ? Math.round(((s * preservedWeights.bs + sas * preservedWeights.bsas) / totalWeight) * 10) / 10
    : f;

  const predikat = f >= 90 ? 'A' : f >= 80 ? 'B' : f >= kkm ? 'C' : 'D';
  const status_kktp: 'Tuntas' | 'Perlu Bimbingan' = f >= kkm ? 'Tuntas' : 'Perlu Bimbingan';
  return { nilai_akhir: finalScore, predikat, status_kktp };
}

function getScoreBadgeMetrics(score: number, kkm: number) {
  const predikat = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= kkm ? 'C' : 'D';
  const status: 'Tuntas' | 'Perlu Bimbingan' = score >= kkm ? 'Tuntas' : 'Perlu Bimbingan';
  return { predikat, status };
}

export function StudentReportPage({ onNavigate }: { onNavigate?: (route: AppRouteKey) => void } = {}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    madrasahs,
    teachers,
    years,
    classes,
    subjects,
    draftContext,
    setActiveSubject,
  } = useLearningContext();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSyncedContextSubjectRef = useRef<string>(draftContext.subject_id ?? '');

  const [loading, setLoading] = useState(true);
  const [savedReports, setSavedReports] = useState<StudentReport[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>(undefined);
  const [linkedDocId, setLinkedDocId] = useState<string | null>(null);
  const [versionNumber, setVersionNumber] = useState(1);

  const [judul, setJudul] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semester, setSemester] = useState<SemesterType>('Ganjil');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [fase, setFase] = useState<FaseType>('B');
  const [kkm, setKkm] = useState(75);
  // Preserved silently for compatibility with Input Nilai & Rapor Siswa without exposing in UI
  const [preservedWeights, setPreservedWeights] = useState({
    jumlahBab: 4,
    bf: 0,
    bs: 50,
    bk: 0,
    bsas: 50,
  });
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [catatanKelas, setCatatanKelas] = useState('');
  const [students, setStudents] = useState<StudentGradeRow[]>([]);
  const [subjectTPs, setSubjectTPs] = useState<LearningObjective[]>([]);

  // TP View & Print controls
  const [selectedTpFilter, setSelectedTpFilter] = useState<string>('ALL');
  const [printTpTarget, setPrintTpTarget] = useState<string>('ALL');
  const [singlePrintTpPicker, setSinglePrintTpPicker] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StudentReport | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadReports = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const list = await studentReportService.list(user.uid);
      setSavedReports(list);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat data asesmen formatif',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    if (!user) return;
    curriculumDataService
      .listTP(user.uid)
      .then((list) => setSubjectTPs(list))
      .catch(() => {});
  }, [user]);

  // Sync initial context options once loaded if creating fresh
  useEffect(() => {
    if (activeId) return;
    if (!academicYearId && (draftContext.academic_year_id || years[0]?.id)) {
      const yr = years.find((y) => y.id === draftContext.academic_year_id) ?? years[0];
      if (yr) {
        setAcademicYearId(yr.id);
        setSemester(draftContext.semester || yr.semester);
      }
    }
    if (!classId && (draftContext.class_id || classes[0]?.id)) {
      const cls = classes.find((c) => c.id === draftContext.class_id) ?? classes[0];
      if (cls) {
        setClassId(cls.id);
        setFase(cls.fase);
      }
    }
    if (subjects.length === 0) {
      if (subjectId) setSubjectId('');
    } else {
      const contextSubjValid = Boolean(
        draftContext.subject_id && subjects.some((s) => s.id === draftContext.subject_id)
      );
      const localSubjValid = Boolean(subjectId && subjects.some((s) => s.id === subjectId));
      const contextChanged = draftContext.subject_id !== lastSyncedContextSubjectRef.current;

      if (contextSubjValid && (!localSubjValid || contextChanged)) {
        const subj = subjects.find((s) => s.id === draftContext.subject_id)!;
        lastSyncedContextSubjectRef.current = subj.id;
        setSubjectId(subj.id);
        if (subj.kkm !== null && subj.kkm !== undefined) setKkm(subj.kkm);
      } else if (!localSubjValid && subjects[0]) {
        const subj = subjects[0];
        setSubjectId(subj.id);
        if (subj.kkm !== null && subj.kkm !== undefined) setKkm(subj.kkm);
      }
    }
  }, [
    activeId,
    academicYearId,
    classId,
    subjectId,
    years,
    classes,
    subjects,
    draftContext,
  ]);

  const selectedClass = classes.find((c) => c.id === classId);
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const selectedYear = years.find((y) => y.id === academicYearId);

  // Sync TPs for selected subject (prioritizing matching fase & semester when available)
  const activeTpItems = useMemo(() => {
    const bySubject = subjectTPs.filter((tp) => !subjectId || tp.subject_id === subjectId);
    const exactSemAndFase = bySubject.filter(
      (tp) => tp.fase === fase && (!tp.semester || tp.semester === semester)
    );
    const byFase = bySubject.filter((tp) => tp.fase === fase);
    const sourceDocs =
      exactSemAndFase.length > 0
        ? exactSemAndFase
        : byFase.length > 0
        ? byFase
        : bySubject;

    const items: Array<{ kode_tp: string; tujuan: string; materi?: string }> = [];
    sourceDocs.forEach((tp) => {
      if (Array.isArray(tp.items)) {
        tp.items.forEach((it) => {
          const code = (it.kode_tp || '').trim();
          if (code && !items.some((i) => i.kode_tp === code)) {
            items.push({ kode_tp: code, tujuan: it.tujuan || '', materi: it.materi || '' });
          }
        });
      }
    });
    return items;
  }, [subjectTPs, subjectId, fase, semester]);

  // Keep TP filters synchronized when subject changes
  useEffect(() => {
    if (
      selectedTpFilter !== 'ALL' &&
      !activeTpItems.some((tp) => tp.kode_tp === selectedTpFilter)
    ) {
      setSelectedTpFilter('ALL');
    }
    if (
      activeTpItems.length > 0 &&
      !activeTpItems.some((tp) => tp.kode_tp === singlePrintTpPicker)
    ) {
      setSinglePrintTpPicker(activeTpItems[0].kode_tp);
    } else if (activeTpItems.length === 0) {
      setSinglePrintTpPicker('');
    }
  }, [activeTpItems, selectedTpFilter, singlePrintTpPicker]);

  const matchingSavedReport = useMemo(() => {
    if (activeId || !classId || !subjectId) return null;
    return (
      savedReports.find(
        (r) =>
          (r.class_id ?? '') === classId &&
          (r.subject_id ?? '') === subjectId &&
          r.semester === semester
      ) || null
    );
  }, [activeId, savedReports, classId, subjectId, semester]);

  const focusedTpItem = useMemo(() => {
    if (selectedTpFilter === 'ALL') return null;
    return activeTpItems.find((tp) => tp.kode_tp === selectedTpFilter) || null;
  }, [activeTpItems, selectedTpFilter]);

  const handleKkmChange = (nextKkm: number) => {
    setKkm(nextKkm);
    setStudents((prev) =>
      prev.map((s) => ({
        ...s,
        ...computeFormativeMetrics(s, preservedWeights, nextKkm),
      }))
    );
  };

  const addEmptyStudent = () => {
    const newRow: StudentGradeRow = {
      id: `std-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nama_siswa: '',
      nisn: '',
      tp_scores: {},
      nilai_formatif: 0,
      nilai_sumatif: 0,
      nilai_keterampilan: 0,
      nilai_sikap: 'Baik',
      ...computeFormativeMetrics(
        { nilai_formatif: 0, nilai_sumatif: 0, nilai_keterampilan: 0 },
        preservedWeights,
        kkm
      ),
      deskripsi_capaian: '',
      catatan_guru: '',
    };
    setStudents((prev) => [...prev, newRow]);
  };

  const updateStudentRow = (rowId: string, patch: Partial<StudentGradeRow>) => {
    setStudents((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const merged = { ...row, ...patch };
        if (patch.nilai_formatif !== undefined) {
          return {
            ...merged,
            ...computeFormativeMetrics(merged, preservedWeights, kkm),
          };
        }
        return merged;
      })
    );
  };

  const updateStudentTpScore = (rowId: string, kodeTp: string, rawValue: string) => {
    setStudents((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const nextScores = { ...(row.tp_scores || {}) };
        if (rawValue.trim() === '') {
          delete nextScores[kodeTp];
        } else {
          nextScores[kodeTp] = clampScore(Number(rawValue));
        }
        const scoresArr = Object.values(nextScores).filter(
          (v) => typeof v === 'number' && Number.isFinite(v)
        );
        const avgFormatif =
          scoresArr.length > 0
            ? Math.round((scoresArr.reduce((a, b) => a + b, 0) / scoresArr.length) * 10) / 10
            : 0;

        const merged = { ...row, tp_scores: nextScores, nilai_formatif: avgFormatif };
        return {
          ...merged,
          ...computeFormativeMetrics(merged, preservedWeights, kkm),
        };
      })
    );
  };

  const removeStudentRow = (rowId: string) => {
    setStudents((prev) => prev.filter((r) => r.id !== rowId));
  };

  const handleLoadFromRoster = async () => {
    if (!user) return;
    setLoadingRoster(true);
    try {
      const roster = await studentService.listActiveByClass(user.uid, classId || undefined);
      if (roster.length === 0) {
        showToast({
          variant: 'info',
          title: 'Daftar Siswa belum tersedia',
          description: classId
            ? 'Belum ada siswa aktif pada kelas/rombel yang dipilih di menu Daftar Siswa.'
            : 'Belum ada siswa aktif di menu Daftar Siswa.',
        });
        return;
      }

      const existingIds = new Set(students.map((s) => s.id));
      const existingKeys = new Set(
        students.map((s) => `${s.nama_siswa.trim().toLowerCase()}::${s.nisn.trim()}`)
      );
      const added: StudentGradeRow[] = [];
      for (const st of roster) {
        const key = `${st.nama_lengkap.trim().toLowerCase()}::${(st.nisn ?? '').trim()}`;
        if (existingIds.has(st.id) || existingKeys.has(key)) continue;
        existingIds.add(st.id);
        existingKeys.add(key);
        added.push({
          id: st.id,
          nama_siswa: st.nama_lengkap,
          nisn: st.nisn ?? '',
          tp_scores: {},
          nilai_formatif: 0,
          nilai_sumatif: 0,
          nilai_keterampilan: 0,
          nilai_sikap: 'Baik',
          ...computeFormativeMetrics(
            { nilai_formatif: 0, nilai_sumatif: 0, nilai_keterampilan: 0 },
            preservedWeights,
            kkm
          ),
          deskripsi_capaian: '',
          catatan_guru: '',
        });
      }

      if (added.length === 0) {
        showToast({
          variant: 'info',
          title: 'Semua siswa sudah ada di daftar nilai',
        });
        return;
      }

      setStudents((prev) => {
        const seen = new Set(prev.map((s) => s.id));
        const uniqueAdded = added.filter((s) => !seen.has(s.id));
        return [...prev, ...uniqueAdded].slice(0, 60);
      });
      showToast({
        variant: 'success',
        title: `${added.length} siswa dimuat dari Daftar Siswa`,
        description:
          activeTpItems.length > 0
            ? `Silakan isi nilai asesmen formatif untuk ${activeTpItems.length} TP mata pelajaran.`
            : 'Silakan masukkan nilai asesmen formatif tiap siswa.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat Daftar Siswa',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoadingRoster(false);
    }
  };

  const analytics = useMemo(() => {
    if (students.length === 0) {
      return {
        total: 0,
        avg: 0,
        max: 0,
        min: 0,
        tuntas: 0,
        perluBimbingan: 0,
        tuntasPct: 0,
        labelScope: focusedTpItem ? focusedTpItem.kode_tp : 'Formatif',
      };
    }

    if (focusedTpItem) {
      const scored = students
        .map((s) => s.tp_scores?.[focusedTpItem.kode_tp])
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      const total = students.length;
      const sum = scored.reduce((a, b) => a + b, 0);
      const tuntas = scored.filter((v) => v >= kkm).length;
      return {
        total,
        avg: scored.length > 0 ? Math.round((sum / scored.length) * 10) / 10 : 0,
        max: scored.length > 0 ? Math.max(...scored) : 0,
        min: scored.length > 0 ? Math.min(...scored) : 0,
        tuntas,
        perluBimbingan: Math.max(0, scored.length - tuntas),
        tuntasPct: total > 0 ? Math.round((tuntas / total) * 100) : 0,
        labelScope: focusedTpItem.kode_tp,
      };
    }

    const scores = students.map((s) => s.nilai_formatif);
    const total = students.length;
    const sum = scores.reduce((a, b) => a + b, 0);
    const tuntas = students.filter((s) => s.nilai_formatif >= kkm).length;
    return {
      total,
      avg: Math.round((sum / total) * 10) / 10,
      max: Math.max(...scores),
      min: Math.min(...scores),
      tuntas,
      perluBimbingan: total - tuntas,
      tuntasPct: Math.round((tuntas / total) * 100),
      labelScope: 'Formatif',
    };
  }, [students, focusedTpItem, kkm]);

  const handleExportExcel = () => {
    const tpsForExport = focusedTpItem ? [focusedTpItem] : activeTpItems;
    const rows =
      students.length > 0
        ? students.map((s, idx) => {
            const base: Record<string, string | number> = {
              No: idx + 1,
              NISN: s.nisn,
              'Nama Siswa': s.nama_siswa,
            };
            if (tpsForExport.length > 0) {
              tpsForExport.forEach((tp) => {
                const v = s.tp_scores?.[tp.kode_tp];
                base[tp.kode_tp] = typeof v === 'number' && Number.isFinite(v) ? v : '';
              });
            }
            const scoreForStatus = focusedTpItem
              ? Number(s.tp_scores?.[focusedTpItem.kode_tp] ?? 0)
              : s.nilai_formatif;
            const badge = getScoreBadgeMetrics(scoreForStatus, kkm);
            if (!focusedTpItem) {
              base['Rata-rata Formatif'] = s.nilai_formatif;
            }
            base['Predikat'] = badge.predikat;
            base['Status KKM/KKTP'] = badge.status;
            base['Deskripsi Capaian'] = s.deskripsi_capaian;
            base['Catatan Guru'] = s.catatan_guru;
            return base;
          })
        : [
            (() => {
              const tpl: Record<string, string> = {
                No: '',
                NISN: '',
                'Nama Siswa': '',
              };
              if (tpsForExport.length > 0) {
                tpsForExport.forEach((tp) => {
                  tpl[tp.kode_tp] = '';
                });
              } else {
                tpl['Nilai Formatif'] = '';
              }
              return tpl;
            })(),
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      ws,
      focusedTpItem ? `Formatif_${focusedTpItem.kode_tp}`.slice(0, 31) : 'Formatif_Per_TP'
    );
    const safeName = (
      judul ||
      `Formatif_${selectedSubject?.nama_mapel || 'Mapel'}_${selectedClass?.nama_rombel || 'Kelas'}`
    )
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .slice(0, 60);
    XLSX.writeFile(wb, `${safeName}.xlsx`);
    showToast({
      variant: 'success',
      title:
        students.length > 0
          ? 'Data asesmen formatif diekspor ke Excel (.xlsx)'
          : 'Template Excel (.xlsx) per TP diunduh',
    });
  };

  const handleImportExcel = async (file: File | null) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('File Excel tidak memiliki sheet.');
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);

      const parsedRows: StudentGradeRow[] = [];
      for (const raw of rawRows) {
        const lowerMap = new Map<string, unknown>();
        Object.entries(raw).forEach(([k, v]) => lowerMap.set(k.trim().toLowerCase(), v));

        const nama = String(
          lowerMap.get('nama siswa') ??
            lowerMap.get('nama_siswa') ??
            lowerMap.get('nama') ??
            ''
        ).trim();
        if (!nama) continue;

        const nisn = String(lowerMap.get('nisn') ?? '').trim().slice(0, 30);
        const parseNumericCell = (val: unknown): number | null => {
          if (val === undefined || val === null || String(val).trim() === '') return null;
          if (typeof val === 'number') return Number.isFinite(val) ? clampScore(val) : null;
          const normalized = String(val).trim().replace(',', '.');
          const parsed = Number(normalized);
          return Number.isFinite(parsed) ? clampScore(parsed) : null;
        };

        const importedTpScores: Record<string, number> = {};
        activeTpItems.forEach((tp) => {
          const kLower = tp.kode_tp.toLowerCase();
          const val = parseNumericCell(
            lowerMap.get(kLower) ?? lowerMap.get(`nilai ${kLower}`) ?? lowerMap.get(`tp ${kLower}`)
          );
          if (val !== null) {
            importedTpScores[tp.kode_tp] = val;
          }
        });

        const tpVals = Object.values(importedTpScores);
        const rawFormatif = parseNumericCell(
          lowerMap.get('rata-rata formatif') ??
            lowerMap.get('nilai formatif') ??
            lowerMap.get('formatif')
        );
        const f =
          tpVals.length > 0
            ? Math.round((tpVals.reduce((a, b) => a + b, 0) / tpVals.length) * 10) / 10
            : rawFormatif ?? 0;

        const sikap =
          String(lowerMap.get('sikap') ?? lowerMap.get('nilai sikap') ?? 'Baik').trim() || 'Baik';
        const deskripsi = String(lowerMap.get('deskripsi capaian') ?? '').trim();
        const catatan = String(lowerMap.get('catatan guru') ?? '').trim();

        parsedRows.push({
          id: `imp-${Date.now()}-${parsedRows.length}`,
          nama_siswa: nama.slice(0, 120),
          nisn,
          tp_scores: importedTpScores,
          nilai_formatif: f,
          nilai_sumatif: 0,
          nilai_keterampilan: 0,
          nilai_sikap: sikap.slice(0, 40),
          ...computeFormativeMetrics(
            { nilai_formatif: f, nilai_sumatif: 0, nilai_keterampilan: 0 },
            preservedWeights,
            kkm
          ),
          deskripsi_capaian: deskripsi.slice(0, 1200),
          catatan_guru: catatan.slice(0, 800),
        });
      }

      if (parsedRows.length === 0) {
        throw new Error(
          'Tidak ditemukan baris siswa dengan kolom "Nama Siswa" pada berkas yang diunggah.'
        );
      }

      setStudents(parsedRows.slice(0, 60));
      showToast({
        variant: 'success',
        title: `${Math.min(parsedRows.length, 60)} data siswa diimpor dari Excel`,
        description: 'Skor formatif per TP dan ketuntasan KKM/KKTP otomatis dihitung.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengimpor berkas Excel',
        description: extractErrorMessage(err),
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerateDescriptionsAi = async () => {
    if (!user) return;
    const validStudents = students.filter((s) => s.nama_siswa.trim().length > 0);
    if (validStudents.length === 0) {
      showToast({
        variant: 'error',
        title: 'Belum ada data siswa',
        description: 'Masukkan minimal 1 nama dan nilai siswa sebelum membuat umpan balik AI.',
      });
      return;
    }

    setGeneratingAi(true);
    try {
      const settings = await settingsService.getOrCreate(user.uid);
      const kelasLabel = selectedClass
        ? formatClassLabel(selectedClass, 'paren')
        : `Fase ${fase}`;
      const tpSummary =
        activeTpItems.length > 0
          ? activeTpItems.map((t) => `${t.kode_tp}: ${t.tujuan}`).join(' | ').slice(0, 380)
          : undefined;
      const res = await aiService.generateStudentReportDescriptions({
        userId: user.uid,
        mapel: selectedSubject?.nama_mapel || 'Mata Pelajaran MI',
        kelas: kelasLabel,
        fase,
        semester,
        kkm,
        materiPokok: draftContext.materi_pokok || tpSummary,
        students: validStudents.map((s) => ({
          id: s.id,
          nama_siswa: s.nama_siswa.trim(),
          nilai_formatif: s.nilai_formatif,
          nilai_sumatif: s.nilai_sumatif,
          nilai_keterampilan: s.nilai_keterampilan,
          nilai_sikap: s.nilai_sikap || 'Baik',
          nilai_akhir: s.nilai_formatif,
          predikat: getScoreBadgeMetrics(s.nilai_formatif, kkm).predikat,
          status_kktp: getScoreBadgeMetrics(s.nilai_formatif, kkm).status,
        })),
        modelName: settings.ai_model_default || undefined,
      });

      const descMap = new Map(res.data.students.map((item) => [item.id, item]));
      setStudents((prev) =>
        prev.map((row) => {
          const matched = descMap.get(row.id);
          if (!matched) return row;
          return {
            ...row,
            deskripsi_capaian: matched.deskripsi_capaian,
            catatan_guru: matched.catatan_guru,
          };
        })
      );
      if (res.data.catatan_kelas) {
        setCatatanKelas(res.data.catatan_kelas);
      }

      showToast({
        variant: 'success',
        title: 'Deskripsi umpan balik formatif berhasil dibuat',
        description: 'Disusun berdasarkan capaian TP siswa.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal membuat deskripsi AI',
        description: extractErrorMessage(err),
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const resolvedTitle =
    dedupeClassText(judul.trim()) ||
    `Nilai Asesmen Formatif ${selectedSubject?.nama_mapel || 'MI'} — ${
      selectedClass ? formatClassLabel(selectedClass, 'space') : `Fase ${fase}`
    } (${semester})`;

  const handleSave = async () => {
    if (!user) return;
    const validStudents = students.filter((s) => s.nama_siswa.trim().length > 0);
    if (validStudents.length === 0) {
      showToast({
        variant: 'error',
        title: 'Daftar nilai masih kosong',
        description: 'Tambahkan minimal 1 data siswa yang memiliki nama.',
      });
      return;
    }

    setSaving(true);
    try {
      const saved = await studentReportService.save(
        user.uid,
        {
          document_id: linkedDocId,
          madrasah_id: draftContext.madrasah_id || madrasahs[0]?.id || null,
          academic_year_id: academicYearId || null,
          class_id: classId || null,
          subject_id: subjectId || null,
          teacher_id: draftContext.teacher_id || teachers[0]?.id || null,
          semester,
          fase,
          judul: resolvedTitle,
          kkm,
          jumlah_bab: preservedWeights.jumlahBab,
          bobot_formatif: preservedWeights.bf,
          bobot_sumatif: preservedWeights.bs,
          bobot_keterampilan: preservedWeights.bk,
          bobot_sas: preservedWeights.bsas,
          students: validStudents,
          catatan_kelas: catatanKelas,
          status,
          version_number: versionNumber,
        },
        {
          className: selectedClass
            ? formatClassLabel(selectedClass, 'paren')
            : undefined,
          subjectName: selectedSubject?.nama_mapel,
          academicYearName: selectedYear
            ? `${selectedYear.tahun_pelajaran} (${selectedYear.semester})`
            : undefined,
          formativeTpItems: activeTpItems.map((tp) => ({
            kode_tp: tp.kode_tp,
            tujuan: tp.tujuan,
          })),
        },
        activeId,
        { upsertBySlot: !activeId }
      );
      setActiveId(saved.id);
      setLinkedDocId(saved.document_id);
      setVersionNumber(saved.version_number);
      setJudul(saved.judul);
      await loadReports();
      showToast({
        variant: 'success',
        title: 'Nilai asesmen formatif disimpan & disinkronkan',
        description: 'Terhubung otomatis ke Input Nilai & Rapor Siswa serta Arsip Dokumen.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan nilai formatif',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLoadReport = (rep: StudentReport) => {
    setActiveId(rep.id);
    setLinkedDocId(rep.document_id);
    setVersionNumber(rep.version_number);
    setJudul(dedupeClassText(rep.judul));
    setAcademicYearId(rep.academic_year_id || '');
    setSemester(rep.semester);
    setClassId(rep.class_id || '');
    setSubjectId(rep.subject_id || '');
    setFase(rep.fase);
    setKkm(rep.kkm);
    setPreservedWeights({
      jumlahBab: rep.jumlah_bab ?? 4,
      bf: rep.bobot_formatif ?? 0,
      bs: rep.bobot_sumatif ?? 50,
      bk: rep.bobot_keterampilan ?? 0,
      bsas: rep.bobot_sas ?? 50,
    });
    setStatus(rep.status);
    setCatatanKelas(rep.catatan_kelas || '');
    setStudents(rep.students);
  };

  const handleResetNew = () => {
    setActiveId(undefined);
    setLinkedDocId(null);
    setVersionNumber(1);
    setJudul('');
    setCatatanKelas('');
    setStatus('Draft');
    setStudents([]);
    setSelectedTpFilter('ALL');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await studentReportService.remove(deleteTarget.id);
      if (activeId === deleteTarget.id) handleResetNew();
      await loadReports();
      showToast({ variant: 'success', title: 'Data asesmen formatif dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus data',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const openPrintPreview = (tpCode: string) => {
    setPrintTpTarget(tpCode || 'ALL');
    setPrintOpen(true);
  };

  const printTargetTpItem = useMemo(() => {
    if (!printTpTarget || printTpTarget === 'ALL') return null;
    return activeTpItems.find((tp) => tp.kode_tp === printTpTarget) || {
      kode_tp: printTpTarget,
      tujuan: '',
    };
  }, [activeTpItems, printTpTarget]);

  const exportBlocks = useMemo(() => {
    return formativeReportToBlocks(
      {
        document_id: linkedDocId,
        madrasah_id: draftContext.madrasah_id || madrasahs[0]?.id || null,
        academic_year_id: academicYearId || null,
        class_id: classId || null,
        subject_id: subjectId || null,
        teacher_id: draftContext.teacher_id || teachers[0]?.id || null,
        semester,
        fase,
        judul: resolvedTitle,
        kkm,
        jumlah_bab: preservedWeights.jumlahBab,
        bobot_formatif: preservedWeights.bf,
        bobot_sumatif: preservedWeights.bs,
        bobot_keterampilan: preservedWeights.bk,
        bobot_sas: preservedWeights.bsas,
        students,
        catatan_kelas: catatanKelas,
        status,
        version_number: versionNumber,
      },
      {
        className: selectedClass
          ? formatClassLabel(selectedClass, 'paren')
          : undefined,
        subjectName: selectedSubject?.nama_mapel,
        academicYearName: selectedYear
          ? `${selectedYear.tahun_pelajaran} (${selectedYear.semester})`
          : undefined,
      },
      activeTpItems.map((tp) => ({ kode_tp: tp.kode_tp, tujuan: tp.tujuan })),
      printTpTarget
    );
  }, [
    linkedDocId,
    draftContext,
    madrasahs,
    teachers,
    academicYearId,
    classId,
    subjectId,
    semester,
    fase,
    resolvedTitle,
    kkm,
    preservedWeights,
    students,
    catatanKelas,
    status,
    versionNumber,
    selectedClass,
    selectedSubject,
    selectedYear,
    activeTpItems,
    printTpTarget,
  ]);

  const printModalTitle = printTargetTpItem
    ? `${resolvedTitle} — ${printTargetTpItem.kode_tp}`
    : `${resolvedTitle} — Seluruh TP`;

  const printModalSubtitle = printTargetTpItem
    ? `Asesmen Formatif Khusus ${printTargetTpItem.kode_tp} · Semester ${semester} · Fase ${fase} · KKM ${kkm}`
    : `Asesmen Formatif Seluruh TP (${activeTpItems.length} TP) · Semester ${semester} · Fase ${fase} · KKM ${kkm}`;

  const visibleTpColumns = focusedTpItem ? [focusedTpItem] : activeTpItems;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Nilai Asesmen Formatif (Per TP)
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Penilaian asesmen formatif berdasarkan Tujuan Pembelajaran (TP) dari mata pelajaran terpilih — disinkronkan ke Input Nilai &amp; Rapor Siswa serta dapat dicetak per TP maupun seluruh TP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigate && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigate('input-nilai-rapot')}
              icon={<BookOpenCheck className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Leger &amp; Rapor Siswa
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleResetNew} icon={<Plus className="h-3.5 w-3.5" />}>
            Lembar Baru
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            icon={<FileSpreadsheet className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
          >
            {students.length > 0 ? 'Ekspor Excel (.xlsx)' : 'Template Excel (.xlsx)'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openPrintPreview('ALL')}
            disabled={students.length === 0}
            icon={<FileDown className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
          >
            Cetak Seluruh TP
          </Button>
          {activeTpItems.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openPrintPreview(
                  selectedTpFilter !== 'ALL'
                    ? selectedTpFilter
                    : singlePrintTpPicker || activeTpItems[0].kode_tp
                )
              }
              disabled={students.length === 0}
              icon={<Printer className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Cetak {selectedTpFilter !== 'ALL' ? selectedTpFilter : 'Per TP'}
            </Button>
          )}
          <Button
            size="sm"
            loading={saving}
            onClick={handleSave}
            icon={<Save className="h-3.5 w-3.5" />}
          >
            Simpan Nilai
          </Button>
        </div>
      </div>

      {/* Identity & Context Card (Bobot Nilai removed) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <Input
              label="Judul Lembar Asesmen Formatif"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder={resolvedTitle}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Mata Pelajaran"
              value={subjectId}
              onChange={(e) => {
                const nextId = e.target.value;
                const subj = subjects.find((s) => s.id === nextId);
                lastSyncedContextSubjectRef.current = nextId;
                setSubjectId(nextId);
                if (nextId) {
                  setActiveSubject(nextId);
                }
                if (subj?.kkm !== null && subj?.kkm !== undefined) {
                  handleKkmChange(subj.kkm);
                }
              }}
              placeholder="Pilih mapel"
              options={subjects.map((s) => ({ value: s.id, label: s.nama_mapel }))}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              label="Kelas / Rombel"
              value={classId}
              onChange={(e) => {
                const cls = classes.find((c) => c.id === e.target.value);
                setClassId(e.target.value);
                if (cls) setFase(cls.fase);
              }}
              placeholder="Pilih kelas"
              options={classes.map((c) => ({
                value: c.id,
                label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
              }))}
            />
          </div>

          <div className="md:col-span-3">
            <Select
              label="Tahun Pelajaran"
              value={academicYearId}
              onChange={(e) => {
                const yr = years.find((y) => y.id === e.target.value);
                setAcademicYearId(e.target.value);
                if (yr) setSemester(yr.semester);
              }}
              placeholder="Pilih tahun pelajaran"
              options={years.map((y) => ({
                value: y.id,
                label: `${y.tahun_pelajaran} (${y.semester})`,
              }))}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value as SemesterType)}
              options={[
                { value: 'Ganjil', label: 'Ganjil' },
                { value: 'Genap', label: 'Genap' },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Fase"
              value={fase}
              onChange={(e) => setFase(e.target.value as FaseType)}
              options={[
                { value: 'A', label: 'Fase A' },
                { value: 'B', label: 'Fase B' },
                { value: 'C', label: 'Fase C' },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <Select
              label="Status Dokumen"
              value={status}
              onChange={(e) => setStatus(e.target.value as DocumentStatus)}
              options={DOCUMENT_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
            />
          </div>
          <div className="md:col-span-3">
            <Input
              label="KKM / KKTP Acuan"
              type="number"
              min={0}
              max={100}
              value={String(kkm)}
              onChange={(e) =>
                handleKkmChange(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
              }
            />
          </div>
        </div>

        {/* Synced TP Overview Bar */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Target className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0 mt-0.5" />
            {activeTpItems.length > 0 ? (
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {activeTpItems.length} Tujuan Pembelajaran (TP)
                </span>{' '}
                tersinkron otomatis dari mata pelajaran{' '}
                <strong className="text-slate-800 dark:text-slate-100">{selectedSubject?.nama_mapel || 'terpilih'}</strong>. Klik kode TP di bawah atau filter pada tabel untuk fokus menilai/mencetak per TP.
              </div>
            ) : (
              <div>
                Belum ada dokumen TP untuk mata pelajaran{' '}
                <strong className="text-slate-800 dark:text-slate-100">{selectedSubject?.nama_mapel || 'terpilih'}</strong>.{' '}
                {onNavigate ? (
                  <button
                    type="button"
                    onClick={() => onNavigate('planning-tp')}
                    className="font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Susun TP di menu Perencanaan (TP) →
                  </button>
                ) : (
                  'Susun TP terlebih dahulu di menu Tujuan Pembelajaran (TP).'
                )}
              </div>
            )}
          </div>

          {matchingSavedReport && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleLoadReport(matchingSavedReport)}
            >
              Muat Data Tersimpan ({matchingSavedReport.students.length} siswa)
            </Button>
          )}
        </div>

        {activeTpItems.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTpFilter('ALL')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                selectedTpFilter === 'ALL'
                  ? 'border-[#0f764a] dark:border-emerald-500 bg-[#0f764a] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Semua TP ({activeTpItems.length})
            </button>
            {activeTpItems.map((tp) => {
              const active = selectedTpFilter === tp.kode_tp;
              return (
                <button
                  key={tp.kode_tp}
                  type="button"
                  onClick={() => {
                    setSelectedTpFilter(tp.kode_tp);
                    setSinglePrintTpPicker(tp.kode_tp);
                  }}
                  title={tp.tujuan}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0f764a] dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                  }`}
                >
                  {tp.kode_tp}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Analytics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Jumlah Siswa</span>
            <Users className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{analytics.total}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rata-rata {analytics.labelScope}</span>
            <BarChart3 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">{analytics.avg}</p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tertinggi / Terendah</span>
            <Award className="h-4 w-4 text-[#a87b1b] dark:text-amber-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {analytics.max}{' '}
            <span className="text-sm font-normal text-slate-400">/ {analytics.min}</span>
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              Ketuntasan {analytics.labelScope} (KKM {kkm})
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
            {analytics.tuntasPct}%
            <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              ({analytics.tuntas} Tuntas · {analytics.perluBimbingan} Bimbingan)
            </span>
          </p>
        </div>
      </div>

      {/* Student Formative Grades Table & Per-TP Print Toolbar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {focusedTpItem
                ? `Penilaian Formatif — ${focusedTpItem.kode_tp}`
                : 'Daftar Nilai Asesmen Formatif Per TP'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {focusedTpItem
                ? focusedTpItem.tujuan || 'Fokus input dan cetak untuk 1 Tujuan Pembelajaran.'
                : 'Isi nilai untuk setiap TP; rata-rata formatif siswa terhitung otomatis tanpa bobot nilai.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => handleImportExcel(e.target.files?.[0] ?? null)}
            />
            <Button
              size="sm"
              variant="outline"
              loading={loadingRoster}
              onClick={handleLoadFromRoster}
              icon={<UsersRound className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Muat dari Daftar Siswa
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              icon={<Upload className="h-3.5 w-3.5" />}
            >
              Impor Excel
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={addEmptyStudent}
              icon={<Plus className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Tambah Siswa
            </Button>
            <Button
              size="sm"
              loading={generatingAi}
              disabled={students.length === 0}
              onClick={handleGenerateDescriptionsAi}
              icon={<Sparkles className="h-3.5 w-3.5" />}
            >
              Umpan Balik Formatif (AI)
            </Button>
          </div>
        </div>

        {/* Dedicated Print / View Scope Bar (Per TP vs Seluruh TP) */}
        {activeTpItems.length > 0 && (
          <div className="flex flex-col gap-2 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Tampilan Tabel:</span>
              <select
                aria-label="Filter TP yang ditampilkan"
                value={selectedTpFilter}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedTpFilter(val);
                  if (val !== 'ALL') setSinglePrintTpPicker(val);
                }}
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none max-w-[320px]"
              >
                <option value="ALL">Seluruh TP ({activeTpItems.length} TP)</option>
                {activeTpItems.map((tp) => (
                  <option key={tp.kode_tp} value={tp.kode_tp}>
                    {tp.kode_tp} — {tp.tujuan.slice(0, 55)}
                    {tp.tujuan.length > 55 ? '…' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Cetak / PDF / Word:</span>
              <Button
                size="sm"
                variant="outline"
                disabled={students.length === 0}
                onClick={() => openPrintPreview('ALL')}
                icon={<Printer className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
              >
                Seluruh TP
              </Button>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Pilih TP untuk dicetak"
                  value={singlePrintTpPicker || activeTpItems[0]?.kode_tp || ''}
                  onChange={(e) => setSinglePrintTpPicker(e.target.value)}
                  className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 text-xs text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none max-w-[180px]"
                >
                  {activeTpItems.map((tp) => (
                    <option key={tp.kode_tp} value={tp.kode_tp}>
                      Khusus {tp.kode_tp}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={students.length === 0}
                  onClick={() =>
                    openPrintPreview(singlePrintTpPicker || activeTpItems[0].kode_tp)
                  }
                  icon={<FileDown className="h-3.5 w-3.5" />}
                >
                  Cetak Per TP
                </Button>
              </div>
            </div>
          </div>
        )}

        {students.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<Users className="h-6 w-6" />}
              title="Belum ada data nilai formatif siswa"
              description="Muat langsung dari Daftar Siswa, klik 'Tambah Siswa', atau impor dari file Excel (.xlsx/.csv)."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    size="sm"
                    loading={loadingRoster}
                    onClick={handleLoadFromRoster}
                    icon={<UsersRound className="h-3.5 w-3.5" />}
                  >
                    Muat dari Daftar Siswa
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={addEmptyStudent}
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Siswa Manual
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    icon={<Upload className="h-3.5 w-3.5" />}
                  >
                    Impor dari Excel
                  </Button>
                </div>
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-2.5 w-8">No</th>
                  <th className="p-2.5 min-w-[170px]">Nama Siswa &amp; NISN</th>
                  {visibleTpColumns.length > 0 ? (
                    visibleTpColumns.map((tp) => (
                      <th key={tp.kode_tp} className="p-2.5 min-w-[130px]" title={tp.tujuan}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[#0f764a] dark:text-emerald-400">{tp.kode_tp}</span>
                          <button
                            type="button"
                            onClick={() => openPrintPreview(tp.kode_tp)}
                            title={`Cetak nilai formatif khusus ${tp.kode_tp}`}
                            className="rounded p-0.5 text-slate-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-[#0f764a] dark:hover:text-emerald-400 cursor-pointer"
                          >
                            <Printer className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="text-[10px] font-normal text-slate-500 dark:text-slate-400 truncate max-w-[140px]">
                          {tp.tujuan || 'Tujuan Pembelajaran'}
                        </div>
                      </th>
                    ))
                  ) : (
                    <th className="p-2.5 w-24">Nilai Formatif</th>
                  )}
                  <th className="p-2.5 w-24 text-center">Rata-rata Formatif</th>
                  <th className="p-2.5 w-28">Ketuntasan</th>
                  <th className="p-2.5 min-w-[240px]">Deskripsi &amp; Umpan Balik Guru</th>
                  <th className="p-2.5 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {students.map((row, idx) => {
                  const focusedRawScore = focusedTpItem
                    ? row.tp_scores?.[focusedTpItem.kode_tp]
                    : row.nilai_formatif;
                  const hasFocusedScore =
                    typeof focusedRawScore === 'number' && Number.isFinite(focusedRawScore);
                  const statusScore = hasFocusedScore ? focusedRawScore : row.nilai_formatif;
                  const rowBadge =
                    focusedTpItem && !hasFocusedScore
                      ? { predikat: '—', status: 'Belum Dinilai' as const }
                      : getScoreBadgeMetrics(statusScore, kkm);

                  return (
                    <tr key={row.id} className="align-top hover:bg-slate-50/50 dark:hover:bg-slate-800/50">
                      <td className="p-2.5 tabular-nums text-slate-500 dark:text-slate-400">{idx + 1}</td>
                      <td className="p-2.5 space-y-1">
                        <input
                          type="text"
                          value={row.nama_siswa}
                          onChange={(e) => updateStudentRow(row.id, { nama_siswa: e.target.value })}
                          placeholder="Nama lengkap siswa"
                          className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={row.nisn}
                          onChange={(e) => updateStudentRow(row.id, { nisn: e.target.value })}
                          placeholder="NISN (opsional)"
                          className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                        />
                      </td>
                      {visibleTpColumns.length > 0 ? (
                        visibleTpColumns.map((tp) => {
                          const rawScore = row.tp_scores?.[tp.kode_tp];
                          const displayVal =
                            typeof rawScore === 'number' && Number.isFinite(rawScore)
                              ? String(rawScore)
                              : '';
                          return (
                            <td key={tp.kode_tp} className="p-2.5">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={displayVal}
                                onChange={(e) =>
                                  updateStudentTpScore(row.id, tp.kode_tp, e.target.value)
                                }
                                placeholder="0–100"
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs tabular-nums focus:border-[#0f764a] focus:outline-none"
                              />
                            </td>
                          );
                        })
                      ) : (
                        <td className="p-2.5">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.nilai_formatif}
                            onChange={(e) =>
                              updateStudentRow(row.id, {
                                nilai_formatif: clampScore(Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs tabular-nums focus:border-[#0f764a] focus:outline-none"
                          />
                        </td>
                      )}
                      <td className="p-2.5 text-center font-bold text-sm text-[#0f764a] dark:text-emerald-400 tabular-nums pt-3">
                        {row.nilai_formatif}
                      </td>
                      <td className="p-2.5 tabular-nums">
                        <div className="font-bold text-xs text-slate-900 dark:text-slate-100">
                          Predikat:{' '}
                          <span className="text-[#0f764a] dark:text-emerald-400">{rowBadge.predikat}</span>
                        </div>
                        <div
                          className={`text-[11px] font-semibold ${
                            rowBadge.status === 'Tuntas'
                              ? 'text-[#0f764a] dark:text-emerald-400'
                              : rowBadge.status === 'Belum Dinilai'
                              ? 'text-slate-400'
                              : 'text-[#a87b1b] dark:text-amber-400'
                          }`}
                        >
                          {rowBadge.status}
                        </div>
                      </td>
                      <td className="p-2.5 space-y-1.5">
                        <textarea
                          rows={2}
                          value={row.deskripsi_capaian}
                          onChange={(e) =>
                            updateStudentRow(row.id, { deskripsi_capaian: e.target.value })
                          }
                          placeholder="Deskripsi capaian TP / umpan balik formatif..."
                          className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={row.catatan_guru}
                          onChange={(e) => updateStudentRow(row.id, { catatan_guru: e.target.value })}
                          placeholder="Catatan tindak lanjut / penguatan..."
                          className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-[11px] text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeStudentRow(row.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          title="Hapus baris siswa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="border-t border-slate-100 dark:border-slate-800 p-4">
          <Textarea
            label="Catatan Umum & Analisis Asesmen Formatif Kelas"
            rows={3}
            value={catatanKelas}
            onChange={(e) => setCatatanKelas(e.target.value)}
            placeholder="Ringkasan ketercapaian TP di kelas serta rencana tindak lanjut pembelajaran..."
          />
        </div>
      </section>

      {/* Saved Reports List */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Riwayat Data Nilai Tersimpan ({savedReports.length})
        </h2>
        {loading ? (
          <LoadingState rows={3} />
        ) : savedReports.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Belum ada data asesmen formatif tersimpan. Simpan lembar di atas agar muncul di daftar ini, tersinkron ke Rapor Siswa, dan masuk ke Arsip Dokumen.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {savedReports.map((rep) => (
              <div
                key={rep.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  activeId === rep.id
                    ? 'border-[#0f764a] dark:border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/35'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#0f764a] dark:text-emerald-400">
                      Semester {rep.semester} · Fase {rep.fase}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{rep.status}</span>
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{dedupeClassText(rep.judul)}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {rep.students.length} siswa · KKM {rep.kkm} · v{rep.version_number}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatDateTimeId(rep.updatedAt)}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
                  <Button size="sm" variant="outline" onClick={() => handleLoadReport(rep)}>
                    Buka &amp; Edit
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(rep)}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    title="Hapus data nilai"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={printModalTitle}
        subtitle={printModalSubtitle}
        blocks={exportBlocks}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Data Asesmen Formatif?"
        description={`Data "${dedupeClassText(deleteTarget?.judul || '')}" akan dihapus dari daftar nilai tersimpan.`}
      />
    </div>
  );
}
