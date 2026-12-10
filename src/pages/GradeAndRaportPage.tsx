import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  Award,
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileDown,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { attendanceService } from '../services/attendanceService';
import { curriculumDataService } from '../services/curriculumDataService';
import {
  buildClassLeger,
  clampScore,
  computeSumatifSasMetrics,
  findMatchingStudentReport,
  getSumatifBabKey,
  getSumatifBabScore,
  gradeRaportService,
  hasGradeRowInput,
  mergeRosterWithGradeReport,
} from '../services/gradeRaportService';
import { settingsService } from '../services/settingsService';
import { studentReportService } from '../services/studentReportService';
import { studentService } from '../services/studentService';
import type {
  Assessment,
  DocumentBlock,
  DocumentStatus,
  FaseType,
  LearningCriterion,
  LearningObjective,
  RaportAchievementRow,
  RaportExtracurricularRow,
  SemesterType,
  Student,
  StudentAttendanceSession,
  StudentGradeRow,
  StudentRaportCard,
  StudentReport,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { DOCUMENT_STATUS_OPTIONS } from '../utils/constants';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';
import {
  batchClassRaportsToBlocks,
  classLegerToBlocks,
  studentRaportToBlocks,
} from '../utils/raportBlocks';

type WorkspaceTab = 'input-nilai' | 'leger' | 'rapor';

interface GradeAndRaportPageProps {
  onNavigate?: (route: AppRouteKey) => void;
}

const SIKAP_PRESETS = ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Bimbingan'];

function normalizeSikapValue(raw: string | null | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Baik';
  const presetMatch = SIKAP_PRESETS.find((p) => p.toLowerCase() === trimmed.toLowerCase());
  return presetMatch || trimmed;
}

export function GradeAndRaportPage({ onNavigate }: GradeAndRaportPageProps) {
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
    setActiveSubject,
  } = useLearningContext();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSyncedContextSubjectRef = useRef<string>(draftContext.subject_id ?? '');

  // Active workspace navigation
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('input-nilai');

  // Shared context selectors
  const [classId, setClassId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [semester, setSemester] = useState<SemesterType>('Ganjil');
  const [subjectId, setSubjectId] = useState('');

  // Synchronized datastore state
  const [loadingSync, setLoadingSync] = useState(true);
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [allReports, setAllReports] = useState<StudentReport[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<StudentAttendanceSession[]>([]);
  const [raportCards, setRaportCards] = useState<StudentRaportCard[]>([]);
  const [allTP, setAllTP] = useState<LearningObjective[]>([]);
  const [allKKTP, setAllKKTP] = useState<LearningCriterion[]>([]);
  const [allAssessments, setAllAssessments] = useState<Assessment[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');

  // Tab 1: Input Nilai Mapel state
  const [activeReportId, setActiveReportId] = useState<string | undefined>(undefined);
  const [activeReportDocId, setActiveReportDocId] = useState<string | null>(null);
  const [activeVersionNumber, setActiveVersionNumber] = useState(1);
  const [kkm, setKkm] = useState(75);
  const [jumlahBab, setJumlahBab] = useState(4);
  const [bobotSumatif, setBobotSumatif] = useState(50);
  const [bobotSas, setBobotSas] = useState(50);
  const [reportStatus, setReportStatus] = useState<DocumentStatus>('Draft');
  const [catatanKelas, setCatatanKelas] = useState('');
  const [gradeRows, setGradeRows] = useState<StudentGradeRow[]>([]);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [bulkSikap, setBulkSikap] = useState('Baik');
  const [savingGrades, setSavingGrades] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);

  // Tab 3: Rapor Siswa editor state
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [sikapSpiritual, setSikapSpiritual] = useState('Baik');
  const [sikapSosial, setSikapSosial] = useState('Baik');
  const [deskripsiKokurikuler, setDeskripsiKokurikuler] = useState('');
  const [ekstrakurikuler, setEkstrakurikuler] = useState<RaportExtracurricularRow[]>([]);
  const [prestasi, setPrestasi] = useState<RaportAchievementRow[]>([]);
  const [ketidakhadiranMode, setKetidakhadiranMode] = useState<'sync' | 'manual'>('sync');
  const [sakitManual, setSakitManual] = useState(0);
  const [izinManual, setIzinManual] = useState(0);
  const [alpaManual, setAlpaManual] = useState(0);
  const [catatanWaliKelas, setCatatanWaliKelas] = useState('');
  const [keputusanKenaikan, setKeputusanKenaikan] = useState('');
  const [tempatRapor, setTempatRapor] = useState('');
  const [tanggalRapor, setTanggalRapor] = useState('');
  const [raportStatus, setRaportStatus] = useState<DocumentStatus>('Draft');
  const [savingRaport, setSavingRaport] = useState(false);
  const [archivingRaport, setArchivingRaport] = useState(false);

  // PrintPreview modal state (shared for Leger, Single Rapor, and Batch Rapors)
  const [printState, setPrintState] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    periodLabel: string;
    blocks: DocumentBlock[];
  }>({
    open: false,
    title: '',
    subtitle: '',
    periodLabel: '',
    blocks: [],
  });

  // Initialize default context selectors from LearningContext / master data
  useEffect(() => {
    if (!classId && classes.length > 0) {
      setClassId(draftContext.class_id || classes[0].id);
    }
    if (!academicYearId && years.length > 0) {
      const activeYear = years.find((y) => y.is_active) || years[0];
      setAcademicYearId(draftContext.academic_year_id || activeYear?.id || '');
    }
    if (draftContext.semester && !classId) {
      setSemester(draftContext.semester);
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
        lastSyncedContextSubjectRef.current = draftContext.subject_id ?? '';
        setSubjectId(draftContext.subject_id ?? '');
      } else if (!localSubjValid) {
        setSubjectId(subjects[0].id);
      }
    }
  }, [classes, years, subjects, draftContext, classId, academicYearId, subjectId]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) || null,
    [classes, classId]
  );
  const selectedYear = useMemo(
    () => years.find((y) => y.id === academicYearId) || null,
    [years, academicYearId]
  );
  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || null,
    [subjects, subjectId]
  );
  const activeMadrasah = useMemo(
    () => madrasahs.find((m) => m.id === draftContext.madrasah_id) || madrasahs[0] || null,
    [madrasahs, draftContext.madrasah_id]
  );
  const waliKelas = useMemo(() => {
    if (selectedClass?.wali_kelas_id) {
      const wali = teachers.find((t) => t.id === selectedClass.wali_kelas_id);
      if (wali) return wali;
    }
    return teachers.find((t) => t.id === draftContext.teacher_id) || teachers[0] || null;
  }, [selectedClass, teachers, draftContext.teacher_id]);

  const resolvedFase: FaseType = selectedClass?.fase || draftContext.fase || 'B';
  const classDisplayName = selectedClass
    ? formatClassLabel(selectedClass, 'space')
    : `Fase ${resolvedFase}`;

  // Fetch all linked modules in parallel
  const fetchSynchronizedData = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setLoadingSync(true);
      try {
        const [
          rawStudents,
          reports,
          sessions,
          cards,
          tps,
          kktps,
          assessments,
        ] = await Promise.all([
          studentService.listRaw(user.uid),
          studentReportService.list(user.uid),
          attendanceService.list(classId ? { classId, semester } : { semester }),
          gradeRaportService.listRaportCards(
            classId ? { classId, semester, academicYearId } : { semester }
          ),
          curriculumDataService.listTP(user.uid),
          curriculumDataService.listKKTP(user.uid),
          curriculumDataService.listAssessments(user.uid),
        ]);

        setAllStudents(rawStudents);
        setAllReports(reports);
        setAttendanceSessions(sessions);
        setRaportCards(cards);
        setAllTP(tps);
        setAllKKTP(kktps);
        setAllAssessments(assessments);
        setLastSyncedAt(new Date().toISOString());
      } catch (err) {
        showToast({
          variant: 'error',
          title: 'Gagal menyinkronkan data nilai & rapor',
          description: extractErrorMessage(err),
        });
      } finally {
        setLoadingSync(false);
      }
    },
    [user, classId, semester, academicYearId, showToast]
  );

  useEffect(() => {
    void fetchSynchronizedData();
  }, [fetchSynchronizedData]);

  // Active students in the selected class
  const classRoster = useMemo(() => {
    return allStudents
      .filter((st) => st.status_siswa === 'Aktif' && (!classId || st.class_id === classId))
      .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id'));
  }, [allStudents, classId]);

  // Linked TP / KKTP / Assessments for currently selected subject + fase + semester
  const relatedCurriculum = useMemo(() => {
    const tps = allTP.filter(
      (tp) =>
        (!subjectId || tp.subject_id === subjectId) &&
        tp.fase === resolvedFase &&
        (!tp.semester || tp.semester === semester)
    );
    const kktps = allKKTP.filter(
      (k) =>
        (!subjectId || k.subject_id === subjectId) &&
        k.fase === resolvedFase
    );
    const assessments = allAssessments.filter(
      (a) =>
        (!subjectId || a.subject_id === subjectId) &&
        a.fase === resolvedFase &&
        (!a.semester || a.semester === semester)
    );
    const kkmFromKktp = kktps.find(
      (k) => typeof k.kkm_referensi === 'number' && k.kkm_referensi > 0
    )?.kkm_referensi;
    return { tps, kktps, assessments, kkmFromKktp };
  }, [allTP, allKKTP, allAssessments, subjectId, resolvedFase, semester]);

  // Build synchronized Leger Nilai Kelas (Grade sheets + Attendance + Raport cards)
  const leger = useMemo(() => {
    return buildClassLeger({
      roster: classRoster,
      subjects,
      reports: allReports,
      attendanceSessions,
      raportCards,
      classId,
      semester,
      academicYearId,
    });
  }, [classRoster, subjects, allReports, attendanceSessions, raportCards, classId, semester, academicYearId]);

  // Map completion status per subject in this class & semester
  const subjectReportMap = useMemo(() => {
    const map = new Map<string, StudentReport>();
    for (const subj of subjects) {
      const matched = findMatchingStudentReport(allReports, {
        classId,
        subjectId: subj.id,
        semester,
        academicYearId,
      });
      if (matched) map.set(subj.id, matched);
    }
    return map;
  }, [subjects, allReports, classId, semester, academicYearId]);

  // Sync Tab 1 grade grid whenever class/subject/semester/year/allReports/roster changes
  useEffect(() => {
    if (!classId || !subjectId) return;
    const matched = findMatchingStudentReport(allReports, {
      classId,
      subjectId,
      semester,
      academicYearId,
    });

    const defaultKkm =
      matched?.kkm ??
      relatedCurriculum.kkmFromKktp ??
      selectedSubject?.kkm ??
      75;

    let maxSavedBab = matched?.jumlah_bab ?? 4;
    if (matched?.students) {
      for (const st of matched.students) {
        if (st.sumatif_bab && typeof st.sumatif_bab === 'object') {
          for (const key of Object.keys(st.sumatif_bab)) {
            const matchNum = key.match(/(\d+)/);
            if (matchNum) {
              const n = Number(matchNum[1]);
              if (Number.isFinite(n) && n > maxSavedBab) maxSavedBab = n;
            }
          }
        }
      }
    }
    const defaultJumlahBab = Math.min(Math.max(1, Math.round(maxSavedBab)), 15);

    const hasBabOrSasData = Boolean(
      matched?.students?.some(
        (s) =>
          (s.nilai_sas ?? 0) > 0 ||
          (s.sumatif_bab && Object.keys(s.sumatif_bab).length > 0)
      )
    );
    const rawSumatif = matched?.bobot_sumatif ?? 50;
    const rawSas = matched?.bobot_sas ?? 50;
    const isLegacyWeights =
      Boolean(matched) &&
      !hasBabOrSasData &&
      (matched?.bobot_formatif ?? 0) > 0 &&
      rawSumatif + rawSas !== 100;

    const defaultBobotSumatif = isLegacyWeights ? 50 : rawSumatif;
    const defaultBobotSas = isLegacyWeights ? 50 : rawSas;

    setActiveReportId(matched?.id);
    setActiveReportDocId(matched?.document_id ?? null);
    setActiveVersionNumber(matched?.version_number ?? 1);
    setKkm(defaultKkm);
    setJumlahBab(defaultJumlahBab);
    setBobotSumatif(defaultBobotSumatif);
    setBobotSas(defaultBobotSas);
    setReportStatus(matched?.status ?? 'Draft');
    setCatatanKelas(matched?.catatan_kelas ?? '');

    const merged = mergeRosterWithGradeReport(classRoster, matched, {
      jumlahBab: defaultJumlahBab,
      bobotSumatif: defaultBobotSumatif,
      bobotSas: defaultBobotSas,
      kkm: defaultKkm,
    });
    setGradeRows(merged);
  }, [
    classId,
    subjectId,
    semester,
    academicYearId,
    allReports,
    classRoster,
    selectedSubject?.kkm,
    relatedCurriculum.kkmFromKktp,
  ]);

  // Keep selected student valid for Tab 3 Rapor Siswa
  useEffect(() => {
    if (leger.rows.length === 0) {
      setSelectedStudentId('');
      return;
    }
    if (!selectedStudentId || !leger.rows.some((r) => r.student.id === selectedStudentId)) {
      setSelectedStudentId(leger.rows[0].student.id);
    }
  }, [leger.rows, selectedStudentId]);

  const activeLegerStudent = useMemo(
    () => leger.rows.find((r) => r.student.id === selectedStudentId) || leger.rows[0] || null,
    [leger.rows, selectedStudentId]
  );

  // Sync Tab 3 Rapor form fields when switching student / semester / card
  useEffect(() => {
    if (!activeLegerStudent) return;
    const card = activeLegerStudent.raportCard;
    const todayFormatted = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    setSikapSpiritual(card?.sikap_spiritual || 'Baik');
    setSikapSosial(card?.sikap_sosial || 'Baik');
    setDeskripsiKokurikuler(card?.deskripsi_kokurikuler || '');
    setEkstrakurikuler(card?.ekstrakurikuler ? [...card.ekstrakurikuler] : []);
    setPrestasi(card?.prestasi ? [...card.prestasi] : []);
    setKetidakhadiranMode(card?.ketidakhadiran_mode === 'manual' ? 'manual' : 'sync');
    setSakitManual(
      card?.ketidakhadiran_mode === 'manual'
        ? card.sakit_manual
        : activeLegerStudent.attendanceSynced.sakit
    );
    setIzinManual(
      card?.ketidakhadiran_mode === 'manual'
        ? card.izin_manual
        : activeLegerStudent.attendanceSynced.izin
    );
    setAlpaManual(
      card?.ketidakhadiran_mode === 'manual'
        ? card.alpa_manual
        : activeLegerStudent.attendanceSynced.alpa
    );
    setCatatanWaliKelas(card?.catatan_wali_kelas || '');
    setKeputusanKenaikan(
      card?.keputusan_kenaikan ||
        (semester === 'Genap'
          ? 'Naik ke kelas berikutnya.'
          : 'Lanjut mengikuti pembelajaran pada Semester Genap.')
    );
    setTempatRapor(card?.tempat_rapor || activeMadrasah?.kabupaten_kota || '');
    setTanggalRapor(card?.tanggal_rapor || todayFormatted);
    setRaportStatus(card?.status || 'Draft');
  }, [activeLegerStudent, semester, activeMadrasah?.kabupaten_kota]);

  // -------------------------------------------------------------------------
  // Tab 1 Handlers: Input Nilai Mapel (Sumatif per BAB & SAS)
  // -------------------------------------------------------------------------
  const babIndices = useMemo(
    () => Array.from({ length: jumlahBab }, (_, idx) => idx + 1),
    [jumlahBab]
  );

  const recalcAllGradeRows = (
    rows: StudentGradeRow[],
    nextBobotSumatif: number,
    nextBobotSas: number,
    nextKkm: number,
    nextJumlahBab: number
  ) =>
    rows.map((row) => ({
      ...row,
      ...computeSumatifSasMetrics(row, nextBobotSumatif, nextBobotSas, nextKkm, nextJumlahBab),
    }));

  const handleParamChange = (
    field: 'kkm' | 'jumlahBab' | 'bobotSumatif' | 'bobotSas',
    rawVal: number
  ) => {
    const val =
      field === 'jumlahBab'
        ? Math.min(15, Math.max(1, Math.round(rawVal) || 1))
        : Math.min(100, Math.max(0, Math.round(rawVal) || 0));
    const nextKkm = field === 'kkm' ? val : kkm;
    const nextJumlahBab = field === 'jumlahBab' ? val : jumlahBab;
    const nextBobotSumatif = field === 'bobotSumatif' ? val : bobotSumatif;
    const nextBobotSas = field === 'bobotSas' ? val : bobotSas;
    if (field === 'kkm') setKkm(val);
    if (field === 'jumlahBab') setJumlahBab(val);
    if (field === 'bobotSumatif') setBobotSumatif(val);
    if (field === 'bobotSas') setBobotSas(val);
    setGradeRows((prev) =>
      recalcAllGradeRows(prev, nextBobotSumatif, nextBobotSas, nextKkm, nextJumlahBab)
    );
  };

  const handleBalanceWeights = () => {
    const nextSumatif = Math.min(100, Math.max(0, bobotSumatif));
    const nextSas = 100 - nextSumatif;
    setBobotSumatif(nextSumatif);
    setBobotSas(nextSas);
    setGradeRows((prev) => recalcAllGradeRows(prev, nextSumatif, nextSas, kkm, jumlahBab));
  };

  const handleUpdateBabScore = (id: string, babNumber: number, rawValue: string) => {
    const babKey = getSumatifBabKey(babNumber);
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const nextBabMap: Record<string, number> = { ...(row.sumatif_bab || {}) };
        delete nextBabMap[String(babNumber)];
        if (rawValue.trim() === '') {
          delete nextBabMap[babKey];
        } else {
          nextBabMap[babKey] = clampScore(Number(rawValue));
        }
        const merged: StudentGradeRow = { ...row, sumatif_bab: nextBabMap };
        return {
          ...merged,
          ...computeSumatifSasMetrics(merged, bobotSumatif, bobotSas, kkm, jumlahBab),
        };
      })
    );
  };

  const handleUpdateSasScore = (id: string, rawValue: string) => {
    setGradeRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const nextSas = rawValue.trim() === '' ? undefined : clampScore(Number(rawValue));
        const merged: StudentGradeRow = { ...row, nilai_sas: nextSas };
        return {
          ...merged,
          ...computeSumatifSasMetrics(merged, bobotSumatif, bobotSas, kkm, jumlahBab),
        };
      })
    );
  };

  const handleUpdateScoreCell = (
    id: string,
    patch: Partial<
      Pick<
        StudentGradeRow,
        'nilai_sikap' | 'deskripsi_capaian' | 'catatan_guru'
      >
    >
  ) => {
    setGradeRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleApplyBulkSikap = () => {
    setGradeRows((prev) => prev.map((r) => ({ ...r, nilai_sikap: bulkSikap })));
    showToast({
      variant: 'info',
      title: `Sikap "${bulkSikap}" diterapkan ke ${gradeRows.length} siswa`,
    });
  };

  const handleMergeRosterFresh = () => {
    const fakeReport: StudentReport | null =
      gradeRows.length > 0
        ? {
            id: activeReportId || 'temp',
            userId: user?.uid || '',
            document_id: activeReportDocId,
            madrasah_id: activeMadrasah?.id || null,
            academic_year_id: academicYearId || null,
            class_id: classId || null,
            subject_id: subjectId || null,
            teacher_id: waliKelas?.id || null,
            semester,
            fase: resolvedFase,
            judul: '',
            kkm,
            jumlah_bab: jumlahBab,
            bobot_formatif: 0,
            bobot_sumatif: bobotSumatif,
            bobot_keterampilan: 0,
            bobot_sas: bobotSas,
            students: gradeRows,
            catatan_kelas: catatanKelas,
            status: reportStatus,
            version_number: activeVersionNumber,
            createdAt: '',
            updatedAt: '',
          }
        : null;
    const merged = mergeRosterWithGradeReport(classRoster, fakeReport, {
      jumlahBab,
      bobotSumatif,
      bobotSas,
      kkm,
    });
    setGradeRows(merged);
    showToast({
      variant: 'success',
      title: `Roster kelas disinkronkan (${merged.length} siswa)`,
      description: 'Nilai yang sudah diinput tetap dipertahankan.',
    });
  };

  const handleExportSubjectExcel = () => {
    const rows =
      gradeRows.length > 0
        ? gradeRows.map((s, idx) => {
            const base: Record<string, string | number> = {
              No: idx + 1,
              NISN: s.nisn,
              'Nama Siswa': s.nama_siswa,
            };
            babIndices.forEach((babNum) => {
              const v = getSumatifBabScore(s.sumatif_bab, babNum);
              base[`Sumatif BAB ${babNum}`] = v !== undefined ? v : '';
            });
            base['Rata-rata Sumatif'] = s.nilai_sumatif;
            base['Nilai SAS'] = s.nilai_sas !== undefined ? s.nilai_sas : '';
            base['Sikap'] = s.nilai_sikap;
            base['Nilai Akhir'] = s.nilai_akhir;
            base['Predikat'] = s.predikat;
            base['Status KKTP'] = s.status_kktp;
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
              babIndices.forEach((babNum) => {
                tpl[`Sumatif BAB ${babNum}`] = '';
              });
              tpl['Nilai SAS'] = '';
              tpl['Sikap'] = 'Baik';
              return tpl;
            })(),
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Nilai Mapel');
    const safeName = `Nilai_${selectedSubject?.nama_mapel || 'Mapel'}_${classDisplayName}_${semester}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .slice(0, 60);
    XLSX.writeFile(wb, `${safeName}.xlsx`);
    showToast({
      variant: 'success',
      title: 'Berkas nilai mapel diekspor ke Excel (.xlsx)',
    });
  };

  const handleImportSubjectExcel = async (file: File | null) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('File Excel tidak memiliki sheet.');
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);

      let maxImportedBab = jumlahBab;
      const existingById = new Map(gradeRows.map((r) => [r.id, r]));

      const parseNumOrNull = (val: unknown): number | null => {
        if (val === undefined || val === null || String(val).trim() === '') return null;
        if (typeof val === 'number') return Number.isFinite(val) ? clampScore(val) : null;
        const normalized = String(val).trim().replace(',', '.');
        const parsed = Number(normalized);
        return Number.isFinite(parsed) ? clampScore(parsed) : null;
      };

      const usedImportedIds = new Set<string>();
      const prelimRows: Array<{
        row: Omit<StudentGradeRow, 'nilai_sumatif' | 'nilai_akhir' | 'predikat' | 'status_kktp'> & {
          fallbackSumatif: number;
        };
      }> = [];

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
        const importedBabMap: Record<string, number> = {};
        lowerMap.forEach((v, k) => {
          const babMatch = k.match(/^(?:nilai\s*)?(?:sumatif\s*)?bab\s*(\d+)$/i);
          if (babMatch) {
            const babNum = Number(babMatch[1]);
            if (babNum >= 1 && babNum <= 15) {
              if (babNum > maxImportedBab) maxImportedBab = babNum;
              const numVal = parseNumOrNull(v);
              if (numVal !== null) {
                importedBabMap[getSumatifBabKey(babNum)] = numVal;
              }
            }
          }
        });

        const fallbackSumatif =
          parseNumOrNull(
            lowerMap.get('rata-rata sumatif') ??
              lowerMap.get('nilai sumatif') ??
              lowerMap.get('sumatif')
          ) ?? 0;

        if (Object.keys(importedBabMap).length === 0 && fallbackSumatif > 0) {
          importedBabMap[getSumatifBabKey(1)] = fallbackSumatif;
        }

        const sasVal = parseNumOrNull(lowerMap.get('nilai sas') ?? lowerMap.get('sas'));
        const sikap =
          String(lowerMap.get('sikap') ?? lowerMap.get('nilai sikap') ?? 'Baik').trim() || 'Baik';
        const deskripsi = String(lowerMap.get('deskripsi capaian') ?? '').trim();
        const catatan = String(lowerMap.get('catatan guru') ?? '').trim();

        const matchedRoster = classRoster.find(
          (st) =>
            (nisn && (st.nisn === nisn || st.nis === nisn)) ||
            st.nama_lengkap.toLowerCase().trim() === nama.toLowerCase()
        );
        const prevRow = matchedRoster ? existingById.get(matchedRoster.id) : undefined;
        const candidateId =
          matchedRoster?.id && !usedImportedIds.has(matchedRoster.id)
            ? matchedRoster.id
            : `imp-${Date.now()}-${prelimRows.length}`;
        usedImportedIds.add(candidateId);

        prelimRows.push({
          row: {
            id: candidateId,
            nama_siswa: matchedRoster?.nama_lengkap || nama.slice(0, 120),
            nisn: matchedRoster?.nisn || matchedRoster?.nis || nisn,
            ...(prevRow?.tp_scores ? { tp_scores: prevRow.tp_scores } : {}),
            sumatif_bab: importedBabMap,
            nilai_formatif: prevRow?.nilai_formatif ?? 0,
            nilai_keterampilan: prevRow?.nilai_keterampilan ?? 0,
            ...(sasVal !== null ? { nilai_sas: sasVal } : {}),
            nilai_sikap: sikap.slice(0, 40),
            deskripsi_capaian: deskripsi.slice(0, 1200),
            catatan_guru: catatan.slice(0, 800),
            fallbackSumatif,
          },
        });
      }

      if (prelimRows.length === 0) {
        throw new Error('Tidak ditemukan baris siswa dengan kolom "Nama Siswa".');
      }

      const effectiveBabCount = Math.min(15, Math.max(1, maxImportedBab));
      if (effectiveBabCount !== jumlahBab) {
        setJumlahBab(effectiveBabCount);
      }

      const parsedRows: StudentGradeRow[] = prelimRows.slice(0, 60).map(({ row }) => {
        const { fallbackSumatif, ...rest } = row;
        return {
          ...rest,
          ...computeSumatifSasMetrics(
            { sumatif_bab: rest.sumatif_bab, nilai_sumatif: fallbackSumatif, nilai_sas: rest.nilai_sas },
            bobotSumatif,
            bobotSas,
            kkm,
            effectiveBabCount
          ),
        };
      });

      setGradeRows(parsedRows);
      showToast({
        variant: 'success',
        title: `${parsedRows.length} nilai siswa diimpor & disinkronkan`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengimpor Excel nilai',
        description: extractErrorMessage(err),
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerateDescriptionsAi = async () => {
    if (!user) return;
    const valid = gradeRows.filter((s) => s.nama_siswa.trim().length > 0);
    if (valid.length === 0) {
      showToast({
        variant: 'error',
        title: 'Belum ada data siswa',
        description: 'Tambahkan siswa pada kelas terlebih dahulu.',
      });
      return;
    }

    setGeneratingAi(true);
    try {
      const settings = await settingsService.getOrCreate(user.uid);
      const materiContext = [
        relatedCurriculum.tps[0]?.materi_pokok,
        relatedCurriculum.assessments[0]?.materi_pokok,
        draftContext.materi_pokok,
      ]
        .filter(Boolean)
        .join(' · ');

      const res = await aiService.generateStudentReportDescriptions({
        userId: user.uid,
        mapel: selectedSubject?.nama_mapel || 'Mata Pelajaran MI',
        kelas: classDisplayName,
        fase: resolvedFase,
        semester,
        kkm,
        materiPokok: materiContext || undefined,
        students: valid.map((s) => {
          const babSummary = babIndices
            .map((n) => {
              const v = getSumatifBabScore(s.sumatif_bab, n);
              return v !== undefined ? `BAB ${n}:${v}` : null;
            })
            .filter(Boolean)
            .join(', ');
          return {
            id: s.id,
            nama_siswa: s.nama_siswa,
            nilai_formatif: s.nilai_formatif,
            nilai_sumatif: s.nilai_sumatif,
            nilai_keterampilan: s.nilai_keterampilan,
            nilai_sas: clampScore(s.nilai_sas ?? 0),
            ...(babSummary ? { sumatif_bab_summary: babSummary } : {}),
            nilai_sikap: s.nilai_sikap || 'Baik',
            nilai_akhir: s.nilai_akhir,
            predikat: s.predikat,
            status_kktp: s.status_kktp,
          };
        }),
        modelName: settings.ai_model_default || undefined,
      });

      const descMap = new Map(res.data.students.map((item) => [item.id, item]));
      setGradeRows((prev) =>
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
      if (res.data.catatan_kelas) setCatatanKelas(res.data.catatan_kelas);

      showToast({
        variant: 'success',
        title: 'Deskripsi capaian rapor dibuat otomatis',
        description: 'Silakan tinjau lalu klik Simpan & Sinkron Nilai.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal membuat deskripsi capaian AI',
        description: extractErrorMessage(err),
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveSubjectGrades = async () => {
    if (!user || !classId || !subjectId) return;
    const valid = gradeRows.filter((s) => s.nama_siswa.trim().length > 0);
    if (valid.length === 0) {
      showToast({
        variant: 'error',
        title: 'Belum ada siswa untuk disimpan',
        description: 'Muat daftar siswa dari kelas terlebih dahulu.',
      });
      return;
    }

    setSavingGrades(true);
    try {
      const judul = `Laporan Hasil Belajar ${selectedSubject?.nama_mapel || 'Mapel'} — ${classDisplayName} (${semester})`;
      const saved = await studentReportService.save(
        user.uid,
        {
          document_id: activeReportDocId,
          madrasah_id: activeMadrasah?.id || null,
          academic_year_id: academicYearId || null,
          class_id: classId,
          subject_id: subjectId,
          teacher_id: waliKelas?.id || null,
          semester,
          fase: resolvedFase,
          judul,
          kkm,
          jumlah_bab: jumlahBab,
          bobot_formatif: 0,
          bobot_sumatif: bobotSumatif,
          bobot_keterampilan: 0,
          bobot_sas: bobotSas,
          students: valid,
          catatan_kelas: catatanKelas,
          status: reportStatus,
          version_number: activeVersionNumber,
        },
        {
          className: classDisplayName,
          subjectName: selectedSubject?.nama_mapel,
          academicYearName: selectedYear
            ? `${selectedYear.tahun_pelajaran} (${selectedYear.semester})`
            : undefined,
        },
        activeReportId,
        { upsertBySlot: true }
      );

      setActiveReportId(saved.id);
      setActiveReportDocId(saved.document_id);
      setActiveVersionNumber(saved.version_number);
      setAllReports((prev) => {
        const exists = prev.some((r) => r.id === saved.id);
        return exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
      });

      showToast({
        variant: 'success',
        title: 'Nilai mata pelajaran disimpan & disinkronkan',
        description: 'Terhubung ke Leger Kelas, Rapor Siswa, dan Arsip Dokumen.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan nilai mata pelajaran',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingGrades(false);
    }
  };

  const subjectAnalytics = useMemo(() => {
    if (gradeRows.length === 0) {
      return { total: 0, avg: 0, max: 0, min: 0, tuntas: 0, tuntasPct: 0 };
    }
    const scores = gradeRows.map((s) => s.nilai_akhir);
    const total = gradeRows.length;
    const avg = Math.round((scores.reduce((a, b) => a + b, 0) / total) * 10) / 10;
    const tuntas = gradeRows.filter((s) => s.status_kktp === 'Tuntas').length;
    return {
      total,
      avg,
      max: Math.max(...scores),
      min: Math.min(...scores),
      tuntas,
      tuntasPct: Math.round((tuntas / total) * 100),
    };
  }, [gradeRows]);

  // -------------------------------------------------------------------------
  // Tab 2 Handlers: Leger Nilai Kelas
  // -------------------------------------------------------------------------
  const handleExportLegerExcel = () => {
    if (leger.rows.length === 0) return;
    const excelRows = leger.rows.map((row, idx) => {
      const base: Record<string, string | number> = {
        No: idx + 1,
        'NIS / NISN': [row.student.nis, row.student.nisn].filter(Boolean).join(' / ') || '-',
        'Nama Siswa': row.student.nama_lengkap,
        'L/P': row.student.jenis_kelamin,
      };
      for (const subj of subjects) {
        const gr = row.subjectGrades[subj.id];
        base[subj.nama_mapel] = hasGradeRowInput(gr) && gr ? gr.nilai_akhir : '-';
      }
      base['Jumlah Nilai'] = row.filledSubjectsCount > 0 ? row.totalNilai : '-';
      base['Rata-Rata'] = row.filledSubjectsCount > 0 ? row.rataRata : '-';
      base['Peringkat'] = row.peringkat ?? '-';
      base['Tuntas Mapel'] = `${row.tuntasCount}/${subjects.length}`;
      base['Sakit'] = row.attendanceEffective.sakit;
      base['Izin'] = row.attendanceEffective.izin;
      base['Alpa'] = row.attendanceEffective.alpa;
      return base;
    });

    const ws = XLSX.utils.json_to_sheet(excelRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leger Nilai');
    const safeName = `Leger_${classDisplayName}_${semester}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .slice(0, 60);
    XLSX.writeFile(wb, `${safeName}.xlsx`);
    showToast({ variant: 'success', title: 'Leger Nilai Kelas diekspor ke Excel (.xlsx)' });
  };

  const handleOpenLegerPrint = () => {
    const blocks = classLegerToBlocks({
      leger,
      subjects,
      className: classDisplayName,
      fase: resolvedFase,
      semester,
      academicYear: selectedYear,
      waliKelas,
    });
    setPrintState({
      open: true,
      title: `LEGER NILAI KELAS — ${classDisplayName.toUpperCase()}`,
      subtitle: `Fase ${resolvedFase} · Semester ${semester}`,
      periodLabel: selectedYear
        ? `Tahun Pelajaran ${selectedYear.tahun_pelajaran} (${semester})`
        : `Semester ${semester}`,
      blocks,
    });
  };

  // -------------------------------------------------------------------------
  // Tab 3 Handlers: Rapor Siswa
  // -------------------------------------------------------------------------
  const filteredRaportRoster = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return leger.rows;
    return leger.rows.filter(
      (r) =>
        r.student.nama_lengkap.toLowerCase().includes(q) ||
        (r.student.nisn || '').toLowerCase().includes(q) ||
        (r.student.nis || '').toLowerCase().includes(q)
    );
  }, [leger.rows, studentSearch]);

  const currentStudentIndex = useMemo(
    () => leger.rows.findIndex((r) => r.student.id === activeLegerStudent?.student.id),
    [leger.rows, activeLegerStudent]
  );

  const buildCurrentRaportDraftPayload = () => ({
    document_id: activeLegerStudent?.raportCard?.document_id ?? null,
    madrasah_id: activeMadrasah?.id || null,
    academic_year_id: academicYearId || null,
    class_id: classId || null,
    student_id: activeLegerStudent?.student.id || '',
    teacher_id: waliKelas?.id || null,
    semester,
    fase: resolvedFase,
    sikap_spiritual: sikapSpiritual.trim() || 'Baik',
    sikap_sosial: sikapSosial.trim() || 'Baik',
    deskripsi_kokurikuler: deskripsiKokurikuler.trim(),
    ekstrakurikuler: ekstrakurikuler
      .filter((e) => e.kegiatan.trim().length > 0)
      .map((e) => ({
        kegiatan: e.kegiatan.trim(),
        predikat: e.predikat.trim() || 'Baik',
        keterangan: e.keterangan.trim(),
      })),
    prestasi: prestasi
      .filter((p) => p.jenis.trim().length > 0)
      .map((p) => ({
        jenis: p.jenis.trim(),
        keterangan: p.keterangan.trim(),
      })),
    ketidakhadiran_mode: ketidakhadiranMode,
    sakit_manual: Math.max(0, Math.round(Number(sakitManual) || 0)),
    izin_manual: Math.max(0, Math.round(Number(izinManual) || 0)),
    alpa_manual: Math.max(0, Math.round(Number(alpaManual) || 0)),
    catatan_wali_kelas: catatanWaliKelas.trim(),
    keputusan_kenaikan: keputusanKenaikan.trim(),
    tempat_rapor: tempatRapor.trim(),
    tanggal_rapor: tanggalRapor.trim(),
    status: raportStatus,
  });

  const handleSaveRaportCard = async () => {
    if (!user || !activeLegerStudent) return;
    setSavingRaport(true);
    try {
      const payload = buildCurrentRaportDraftPayload();
      const saved = await gradeRaportService.saveRaportCard(payload, {
        existingId: activeLegerStudent.raportCard?.id,
        upsertBySlot: true,
      });

      setRaportCards((prev) => {
        const exists = prev.some((c) => c.id === saved.id);
        return exists ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev];
      });

      showToast({
        variant: 'success',
        title: `Rapor ${activeLegerStudent.student.nama_lengkap} disimpan`,
        description: 'Catatan wali kelas, sikap, ekstrakurikuler, dan status ketidakhadiran tersimpan.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan rapor siswa',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingRaport(false);
    }
  };

  const handleArchiveSingleRaport = async () => {
    if (!user || !activeLegerStudent) return;
    setArchivingRaport(true);
    try {
      const draftCard = buildCurrentRaportDraftPayload();
      const previewRow = {
        ...activeLegerStudent,
        attendanceEffective:
          ketidakhadiranMode === 'manual'
            ? {
                ...activeLegerStudent.attendanceSynced,
                sakit: draftCard.sakit_manual,
                izin: draftCard.izin_manual,
                alpa: draftCard.alpa_manual,
                sourceLabel: 'Input manual wali kelas pada Rapor',
              }
            : activeLegerStudent.attendanceSynced,
      };
      const blocks = studentRaportToBlocks({
        row: previewRow,
        card: draftCard,
        subjects,
        reports: allReports,
        classId,
        className: classDisplayName,
        fase: resolvedFase,
        semester,
        academicYear: selectedYear,
        madrasah: activeMadrasah,
        waliKelas,
      });

      // Save raport card first if not created yet
      const savedCard = await gradeRaportService.saveRaportCard(draftCard, {
        existingId: activeLegerStudent.raportCard?.id,
        upsertBySlot: true,
      });

      const docId = await gradeRaportService.archiveStudentRaport({
        userId: user.uid,
        existingDocumentId: savedCard.document_id,
        studentName: activeLegerStudent.student.nama_lengkap,
        className: classDisplayName,
        semester,
        academicYearName: selectedYear?.tahun_pelajaran,
        fase: resolvedFase,
        status: raportStatus,
        madrasahId: activeMadrasah?.id,
        teacherId: waliKelas?.id,
        academicYearId,
        classId,
        blocks,
        ringkasan: `${activeLegerStudent.filledSubjectsCount} mapel · Rata-rata ${activeLegerStudent.rataRata} · S:${previewRow.attendanceEffective.sakit} I:${previewRow.attendanceEffective.izin} A:${previewRow.attendanceEffective.alpa}`,
        linkedSourceId: savedCard.id,
      });

      const updatedCard = await gradeRaportService.saveRaportCard(
        {
          ...draftCard,
          document_id: docId,
        },
        { existingId: savedCard.id }
      );

      setRaportCards((prev) => {
        const exists = prev.some((c) => c.id === updatedCard.id);
        return exists
          ? prev.map((c) => (c.id === updatedCard.id ? updatedCard : c))
          : [updatedCard, ...prev];
      });

      showToast({
        variant: 'success',
        title: `Rapor ${activeLegerStudent.student.nama_lengkap} diarsipkan`,
        description: 'Tersedia di menu Arsip Dokumen dengan jenis "Rapor Siswa".',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengarsipkan rapor siswa',
        description: extractErrorMessage(err),
      });
    } finally {
      setArchivingRaport(false);
    }
  };

  const handlePrintSingleRaport = () => {
    if (!activeLegerStudent) return;
    const draftCard = buildCurrentRaportDraftPayload();
    const previewRow = {
      ...activeLegerStudent,
      attendanceEffective:
        ketidakhadiranMode === 'manual'
          ? {
              ...activeLegerStudent.attendanceSynced,
              sakit: draftCard.sakit_manual,
              izin: draftCard.izin_manual,
              alpa: draftCard.alpa_manual,
              sourceLabel: 'Input manual wali kelas pada Rapor',
            }
          : activeLegerStudent.attendanceSynced,
    };
    const blocks = studentRaportToBlocks({
      row: previewRow,
      card: draftCard,
      subjects,
      reports: allReports,
      classId,
      className: classDisplayName,
      fase: resolvedFase,
      semester,
      academicYear: selectedYear,
      madrasah: activeMadrasah,
      waliKelas,
    });
    setPrintState({
      open: true,
      title: `LAPORAN HASIL BELAJAR (RAPOR) — ${activeLegerStudent.student.nama_lengkap.toUpperCase()}`,
      subtitle: `${classDisplayName} · Fase ${resolvedFase} · NISN ${
        activeLegerStudent.student.nisn || activeLegerStudent.student.nis || '-'
      }`,
      periodLabel: selectedYear
        ? `Tahun Pelajaran ${selectedYear.tahun_pelajaran} · Semester ${semester}`
        : `Semester ${semester}`,
      blocks,
    });
  };

  const handlePrintBatchRaports = () => {
    if (leger.rows.length === 0) return;
    const blocks = batchClassRaportsToBlocks({
      leger,
      subjects,
      reports: allReports,
      classId,
      className: classDisplayName,
      fase: resolvedFase,
      semester,
      academicYear: selectedYear,
      madrasah: activeMadrasah,
      waliKelas,
      defaultPlace: tempatRapor || activeMadrasah?.kabupaten_kota || '',
      defaultDate: tanggalRapor,
    });
    setPrintState({
      open: true,
      title: `KUMPULAN RAPOR PESERTA DIDIK — ${classDisplayName.toUpperCase()}`,
      subtitle: `${leger.rows.length} Siswa · Fase ${resolvedFase} · Semester ${semester}`,
      periodLabel: selectedYear
        ? `Tahun Pelajaran ${selectedYear.tahun_pelajaran} · Semester ${semester}`
        : `Semester ${semester}`,
      blocks,
    });
  };

  // -------------------------------------------------------------------------
  // Render Guards
  // -------------------------------------------------------------------------
  if (loadingMaster || loadingSync) {
    return <LoadingState label="Menyinkronkan data siswa, nilai mapel, absensi, dan rapor..." />;
  }

  if (classes.length === 0 || subjects.length === 0) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Input Nilai & Rapor Siswa</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Pengolahan nilai terpadu yang tersinkronisasi dengan Daftar Siswa, Mata Pelajaran,
            Laporan Hasil Belajar, Absensi Siswa, dan Arsip Dokumen.
          </p>
        </div>
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="Lengkapi Data Kelas & Mata Pelajaran Terlebih Dahulu"
          description="Untuk memulai input nilai dan pencetakan rapor, pastikan Data Kelas dan Data Mata Pelajaran pada menu Data Induk sudah terisi."
          action={
            onNavigate && (
              <div className="flex flex-wrap justify-center gap-2">
                {classes.length === 0 && (
                  <Button variant="primary" onClick={() => onNavigate('classes')}>
                    Buka Data Kelas
                  </Button>
                )}
                {subjects.length === 0 && (
                  <Button variant="outline" onClick={() => onNavigate('subjects')}>
                    Buka Data Mata Pelajaran
                  </Button>
                )}
              </div>
            )
          }
        />
      </div>
    );
  }

  const savedRaportCount = leger.rows.filter((r) => Boolean(r.raportCard)).length;
  const completedSubjectCount = leger.subjectsWithGrades.length;

  return (
    <div className="space-y-6">
      {/* Header & Integrated Sync Context Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#0f764a] dark:text-emerald-400">
              <GraduationCap className="h-4 w-4" />
              <span>Penilaian Terintegrasi MI</span>
            </div>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-2xl">
              Input Nilai & Rapor Siswa
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Satu alur kerja untuk mengolah nilai per mata pelajaran, memantau leger nilai kelas,
              dan menerbitkan rapor resmi dengan data absensi dan identitas siswa tersinkronisasi
              otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void fetchSynchronizedData()}
            >
              Segarkan Sinkronisasi
            </Button>
            {onNavigate && (
              <Button
                variant="outline"
                size="sm"
                icon={<Layers className="h-4 w-4" />}
                onClick={() => onNavigate('laporan-hasil-belajar')}
              >
                Arsip Laporan Nilai
              </Button>
            )}
          </div>
        </div>

        {/* Shared Context Selectors */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <Select
            label="Kelas / Rombel"
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            options={classes.map((c) => ({
              value: c.id,
              label: `${formatClassLabel(c, 'space')} (Fase ${c.fase})`,
            }))}
          />
          <Select
            label="Tahun Pelajaran"
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            options={
              years.length > 0
                ? years.map((y) => ({
                    value: y.id,
                    label: `${y.tahun_pelajaran}${y.is_active ? ' (Aktif)' : ''}`,
                  }))
                : [{ value: '', label: 'Semua Tahun Pelajaran' }]
            }
          />
          <Select
            label="Semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value as SemesterType)}
            options={[
              { value: 'Ganjil', label: 'Semester Ganjil' },
              { value: 'Genap', label: 'Semester Genap' },
            ]}
          />
        </div>

        {/* Inline Sync Telemetry Strip (Zero Pills, Flat Tabular Text) */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          <span>
            Siswa Aktif: <strong className="text-slate-900 dark:text-slate-100">{classRoster.length} siswa</strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Mapel Terisi:{' '}
            <strong className="text-[#0f764a] dark:text-emerald-400">
              {completedSubjectCount}/{subjects.length} mapel
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Absensi Tersinkron:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {leger.attendanceSourceType === 'Belum Ada'
                ? '0 sesi'
                : `${leger.attendanceSessionsUsedCount} sesi ${leger.attendanceSourceType}`}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Wali Kelas:{' '}
            <strong className="text-slate-900 dark:text-slate-100">{waliKelas?.nama_lengkap || 'Belum diatur'}</strong>
          </span>
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span>
            Rapor Tersimpan:{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {savedRaportCount}/{classRoster.length} siswa
            </strong>
          </span>
          {lastSyncedAt && (
            <>
              <span className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-400">
                Pembaruan {formatDateTimeId(lastSyncedAt)}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Warning if selected class has 0 active students */}
      {classRoster.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={`Belum Ada Siswa Aktif di ${classDisplayName}`}
          description="Tambahkan atau impor peserta didik ke kelas ini melalui menu Daftar Siswa agar input nilai, leger kelas, dan rapor terisi otomatis."
          action={
            onNavigate && (
              <Button variant="primary" onClick={() => onNavigate('students')}>
                Kelola Daftar Siswa
              </Button>
            )
          }
        />
      ) : (
        <>
          {/* 3-Tab Workspace Switcher */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab('input-nilai')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'input-nilai'
                  ? 'bg-[#0f764a] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>1. Input Nilai Mapel</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leger')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'leger'
                  ? 'bg-[#0f764a] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>2. Leger Nilai Kelas</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rapor')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'rapor'
                  ? 'bg-[#0f764a] text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <BookOpenCheck className="h-4 w-4" />
              <span>3. Rapor Siswa & Cetak</span>
            </button>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: INPUT NILAI PER MATA PELAJARAN                             */}
          {/* ================================================================= */}
          {activeTab === 'input-nilai' && (
            <div className="space-y-5">
              {/* Subject Selector Strip */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Pilih Mata Pelajaran ({subjects.length} mapel)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Mapel bertanda centang hijau sudah memiliki rekap nilai tersimpan di{' '}
                      {classDisplayName} ({semester}).
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Terisi: <strong className="text-slate-900 dark:text-slate-100">{completedSubjectCount}</strong> /{' '}
                    {subjects.length} mapel
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {subjects.map((subj) => {
                    const saved = subjectReportMap.get(subj.id);
                    const isSelected = subj.id === subjectId;
                    const hasData = Boolean(saved && saved.students.length > 0);
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => {
                          lastSyncedContextSubjectRef.current = subj.id;
                          setSubjectId(subj.id);
                          setActiveSubject(subj.id);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#0f764a] dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400 font-semibold'
                            : hasData
                            ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:border-emerald-300 dark:hover:border-emerald-700'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        {hasData && <Check className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                        <span>{subj.nama_mapel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Assessment Weights, KKM, & Synced Curriculum Context */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {selectedSubject?.nama_mapel || 'Mata Pelajaran'} — {classDisplayName}
                    </h2>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>Fase {resolvedFase}</span>
                      <span>·</span>
                      <span>Semester {semester}</span>
                      <span>·</span>
                      <span>
                        {activeReportId
                          ? `Tersimpan v${activeVersionNumber} (${reportStatus})`
                          : 'Lembar nilai baru'}
                      </span>
                      {relatedCurriculum.tps.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#0f764a] dark:text-emerald-400">
                            {relatedCurriculum.tps.length} TP tersinkron
                          </span>
                        </>
                      )}
                      {relatedCurriculum.kktps.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#0f764a] dark:text-emerald-400">
                            {relatedCurriculum.kktps.length} KKTP (Ref KKM:{' '}
                            {relatedCurriculum.kkmFromKktp ?? kkm})
                          </span>
                        </>
                      )}
                      {relatedCurriculum.assessments.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-[#0f764a] dark:text-emerald-400">
                            {relatedCurriculum.assessments.length} Perangkat Asesmen
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {relatedCurriculum.kkmFromKktp && relatedCurriculum.kkmFromKktp !== kkm && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleParamChange('kkm', relatedCurriculum.kkmFromKktp || 75)}
                    >
                      Gunakan KKM KKTP ({relatedCurriculum.kkmFromKktp})
                    </Button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  <Input
                    label="KKM / KKTP"
                    type="number"
                    min={0}
                    max={100}
                    value={kkm}
                    onChange={(e) => handleParamChange('kkm', Number(e.target.value))}
                  />
                  <Select
                    label="Jumlah BAB (Sumatif)"
                    value={String(jumlahBab)}
                    onChange={(e) => handleParamChange('jumlahBab', Number(e.target.value))}
                    options={Array.from({ length: 15 }, (_, idx) => {
                      const n = idx + 1;
                      return { value: String(n), label: `${n} BAB` };
                    })}
                  />
                  <Input
                    label="Bobot Sumatif (%)"
                    type="number"
                    min={0}
                    max={100}
                    value={bobotSumatif}
                    onChange={(e) => handleParamChange('bobotSumatif', Number(e.target.value))}
                  />
                  <Input
                    label="Bobot SAS (%)"
                    type="number"
                    min={0}
                    max={100}
                    value={bobotSas}
                    onChange={(e) => handleParamChange('bobotSas', Number(e.target.value))}
                  />
                  <Select
                    label="Status Dokumen"
                    value={reportStatus}
                    onChange={(e) => setReportStatus(e.target.value as DocumentStatus)}
                    options={DOCUMENT_STATUS_OPTIONS.map((opt) => ({
                      value: opt,
                      label: opt,
                    }))}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2.5 tabular-nums">
                  <span>
                    Rumus Nilai Akhir:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      Rata-rata Sumatif ({jumlahBab} BAB) × {bobotSumatif}% + Nilai SAS × {bobotSas}%
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        bobotSumatif + bobotSas === 100
                          ? 'font-semibold text-[#0f764a] dark:text-emerald-400'
                          : 'font-semibold text-amber-700 dark:text-amber-400'
                      }
                    >
                      Total Bobot: {bobotSumatif + bobotSas}%
                    </span>
                    {bobotSumatif + bobotSas !== 100 && (
                      <button
                        type="button"
                        onClick={handleBalanceWeights}
                        className="font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Seimbangkan 100%
                      </button>
                    )}
                  </div>
                </div>

                {/* Action Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Users className="h-4 w-4" />}
                      onClick={handleMergeRosterFresh}
                    >
                      Sinkron Roster ({classRoster.length})
                    </Button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden"
                      onChange={(e) => void handleImportSubjectExcel(e.target.files?.[0] || null)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Upload className="h-4 w-4" />}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Impor Excel
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<FileDown className="h-4 w-4" />}
                      onClick={handleExportSubjectExcel}
                    >
                      Ekspor Excel
                    </Button>
                    <div className="flex items-center gap-1.5 pl-1">
                      <select
                        aria-label="Sikap massal"
                        value={bulkSikap}
                        onChange={(e) => setBulkSikap(e.target.value)}
                        className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                      >
                        {SIKAP_PRESETS.map((p) => (
                          <option key={p} value={p}>
                            Sikap: {p}
                          </option>
                        ))}
                      </select>
                      <Button variant="secondary" size="sm" onClick={handleApplyBulkSikap}>
                        Terapkan
                      </Button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="gold"
                      size="sm"
                      loading={generatingAi}
                      icon={<Sparkles className="h-4 w-4" />}
                      onClick={handleGenerateDescriptionsAi}
                    >
                      Deskripsi Capaian AI
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={savingGrades}
                      icon={<Save className="h-4 w-4" />}
                      onClick={handleSaveSubjectGrades}
                    >
                      Simpan & Sinkron Nilai
                    </Button>
                  </div>
                </div>
              </div>

              {/* Spreadsheet Grade Table */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-max min-w-full text-left text-sm tabular-nums">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-3 min-w-[44px] text-center">No</th>
                        <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800/70 px-3 py-3 min-w-[160px] sm:min-w-[190px] border-r border-slate-200 dark:border-slate-800">
                          Nama Siswa / NISN
                        </th>
                        {babIndices.map((babNum) => (
                          <th
                            key={babNum}
                            className="px-2 py-3 min-w-[86px] text-center whitespace-nowrap"
                          >
                            Sumatif BAB {babNum}
                          </th>
                        ))}
                        <th className="px-2.5 py-3 min-w-[92px] text-center bg-slate-100/80 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100 whitespace-nowrap">
                          Rata2 Sumatif
                        </th>
                        <th className="px-2 py-3 min-w-[92px] text-center whitespace-nowrap bg-emerald-50/50 dark:bg-emerald-950/40 text-[#0f764a] dark:text-emerald-400">
                          Nilai SAS
                        </th>
                        <th className="px-2 py-3 min-w-[144px] whitespace-nowrap">Sikap</th>
                        <th className="px-3 py-3 min-w-[74px] text-center whitespace-nowrap">Akhir</th>
                        <th className="px-2 py-3 min-w-[64px] text-center whitespace-nowrap">Pred</th>
                        <th className="px-3 py-3 min-w-[124px] whitespace-nowrap">Ketuntasan</th>
                        <th className="px-3 py-3 min-w-[240px]">Deskripsi Capaian Rapor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {gradeRows.map((row, idx) => {
                        const isExpanded = expandedRowId === row.id;
                        const currentSikap = normalizeSikapValue(row.nilai_sikap);
                        const sikapOptions = SIKAP_PRESETS.includes(currentSikap)
                          ? SIKAP_PRESETS
                          : [currentSikap, ...SIKAP_PRESETS];
                        return (
                          <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60 align-top">
                            <td className="px-3 py-2.5 text-center text-xs text-slate-500 dark:text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2.5 border-r border-slate-100 dark:border-slate-800">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{row.nama_siswa}</div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {row.nisn ? `NIS/NISN: ${row.nisn}` : 'Belum ada NISN'}
                              </div>
                              <button
                                type="button"
                                onClick={() => setExpandedRowId(isExpanded ? null : row.id)}
                                className="mt-1 text-[11px] font-medium text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {isExpanded ? 'Tutup catatan guru' : '+ Catatan guru mapel'}
                              </button>
                            </td>
                            {babIndices.map((babNum) => {
                              const babScore = getSumatifBabScore(row.sumatif_bab, babNum);
                              return (
                                <td key={babNum} className="px-1.5 py-2">
                                  <input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={babScore !== undefined ? String(babScore) : ''}
                                    placeholder="0–100"
                                    onChange={(e) =>
                                      handleUpdateBabScore(row.id, babNum, e.target.value)
                                    }
                                    className="w-full min-w-[74px] rounded-md border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-center text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                                  />
                                </td>
                              );
                            })}
                            <td className="px-2.5 py-2.5 text-center font-semibold text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/55">
                              {row.nilai_sumatif}
                            </td>
                            <td className="px-1.5 py-2 bg-emerald-50/20 dark:bg-emerald-950/25">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={row.nilai_sas !== undefined ? String(row.nilai_sas) : ''}
                                placeholder="0–100"
                                onChange={(e) => handleUpdateSasScore(row.id, e.target.value)}
                                className="w-full min-w-[78px] rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 px-2 py-1.5 text-center text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <select
                                aria-label={`Sikap ${row.nama_siswa}`}
                                value={currentSikap}
                                onChange={(e) =>
                                  handleUpdateScoreCell(row.id, { nilai_sikap: e.target.value })
                                }
                                className="w-full min-w-[132px] rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                              >
                                {sikapOptions.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5 text-center font-bold text-slate-900 dark:text-slate-100">
                              {row.nilai_akhir}
                            </td>
                            <td className="px-2 py-2.5 text-center font-semibold text-slate-700 dark:text-slate-300">
                              {row.predikat}
                            </td>
                            <td className="px-3 py-2.5 text-xs font-semibold whitespace-nowrap">
                              <span
                                className={
                                  row.status_kktp === 'Tuntas'
                                    ? 'text-[#0f764a] dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {row.status_kktp}
                              </span>
                            </td>
                            <td className="px-3 py-2 space-y-1.5">
                              <textarea
                                rows={2}
                                value={row.deskripsi_capaian}
                                onChange={(e) =>
                                  handleUpdateScoreCell(row.id, {
                                    deskripsi_capaian: e.target.value,
                                  })
                                }
                                placeholder="Deskripsi capaian kompetensi pada rapor..."
                                className="w-full rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                              />
                              {isExpanded && (
                                <input
                                  type="text"
                                  value={row.catatan_guru}
                                  onChange={(e) =>
                                    handleUpdateScoreCell(row.id, {
                                      catatan_guru: e.target.value,
                                    })
                                  }
                                  placeholder="Catatan guru mata pelajaran (opsional)..."
                                  className="w-full rounded-md border border-slate-200 dark:border-slate-800 px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Summary & Class Notes */}
                <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span>
                        Rata-Rata Kelas:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">{subjectAnalytics.avg}</strong>
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span>
                        Tertinggi:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">{subjectAnalytics.max}</strong>
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span>
                        Terendah:{' '}
                        <strong className="text-slate-900 dark:text-slate-100">{subjectAnalytics.min}</strong>
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span>
                        Ketuntasan KKTP ({kkm}):{' '}
                        <strong className="text-[#0f764a] dark:text-emerald-400">
                          {subjectAnalytics.tuntas}/{subjectAnalytics.total} siswa (
                          {subjectAnalytics.tuntasPct}%)
                        </strong>
                      </span>
                    </div>
                  </div>
                  <Textarea
                    label="Catatan Umum Guru Mata Pelajaran"
                    rows={2}
                    value={catatanKelas}
                    onChange={(e) => setCatatanKelas(e.target.value)}
                    placeholder="Catatan evaluasi pembelajaran atau tindak lanjut remedial/pengayaan..."
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 2: LEGER NILAI KELAS                                          */}
          {/* ================================================================= */}
          {activeTab === 'leger' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Leger Nilai Kelas — {classDisplayName} (Semester {semester})
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    Menampilkan seluruh mata pelajaran terhubung · Rata-rata kelas:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {leger.classAverage > 0 ? leger.classAverage : '—'}
                    </strong>{' '}
                    · Klik nama mata pelajaran untuk langsung mengedit nilainya.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<FileDown className="h-4 w-4" />}
                    onClick={handleExportLegerExcel}
                  >
                    Unduh Leger Excel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<Printer className="h-4 w-4" />}
                    onClick={handleOpenLegerPrint}
                  >
                    Cetak / PDF / Word Leger
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 font-semibold text-slate-700 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-3 w-10 text-center">No</th>
                        <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-800/70 px-3 py-3 min-w-[190px] border-r border-slate-200 dark:border-slate-800">
                          Nama Peserta Didik
                        </th>
                        {subjects.map((subj) => {
                          const hasMapel = leger.subjectsWithGrades.some((s) => s.id === subj.id);
                          return (
                            <th
                              key={subj.id}
                              className="px-2.5 py-2.5 text-center min-w-[78px] max-w-[110px]"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSubjectId(subj.id);
                                  setActiveTab('input-nilai');
                                }}
                                title={`Klik untuk input/edit nilai ${subj.nama_mapel}`}
                                className={`block w-full text-center font-semibold hover:underline cursor-pointer ${
                                  hasMapel ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'
                                }`}
                              >
                                <span className="line-clamp-2 leading-tight">
                                  {subj.kode_mapel || subj.nama_mapel}
                                </span>
                              </button>
                            </th>
                          );
                        })}
                        <th className="px-2.5 py-3 text-center bg-emerald-50/50 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100">
                          Jml
                        </th>
                        <th className="px-2.5 py-3 text-center bg-emerald-50/50 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100">
                          Rata2
                        </th>
                        <th className="px-2.5 py-3 text-center bg-emerald-50/50 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100">
                          Rank
                        </th>
                        <th className="px-2 py-3 text-center">Tuntas</th>
                        <th className="px-2 py-3 text-center" title="Sakit">
                          S
                        </th>
                        <th className="px-2 py-3 text-center" title="Izin">
                          I
                        </th>
                        <th className="px-2 py-3 text-center" title="Alpa">
                          A
                        </th>
                        <th className="px-3 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {leger.rows.map((row, idx) => (
                        <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                          <td className="px-3 py-2.5 text-center text-slate-500 dark:text-slate-400">{idx + 1}</td>
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 px-3 py-2.5 border-r border-slate-100 dark:border-slate-800">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.student.nama_lengkap}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {row.student.nisn || row.student.nis || '—'}
                            </div>
                          </td>
                          {subjects.map((subj) => {
                            const gr = row.subjectGrades[subj.id];
                            const hasVal = hasGradeRowInput(gr);
                            return (
                              <td
                                key={subj.id}
                                className={`px-2 py-2.5 text-center ${
                                  hasVal && gr?.status_kktp === 'Perlu Bimbingan'
                                    ? 'font-semibold text-amber-700 dark:text-amber-400'
                                    : hasVal
                                    ? 'font-medium text-slate-900 dark:text-slate-100'
                                    : 'text-slate-300 dark:text-slate-600'
                                }`}
                              >
                                {hasVal && gr ? gr.nilai_akhir : '—'}
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center font-semibold text-slate-900 dark:text-slate-100 bg-emerald-50/20 dark:bg-emerald-950/25">
                            {row.filledSubjectsCount > 0 ? row.totalNilai : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-bold text-[#0f764a] dark:text-emerald-400 bg-emerald-50/20 dark:bg-emerald-950/25">
                            {row.filledSubjectsCount > 0 ? row.rataRata : '—'}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-bold text-slate-900 dark:text-slate-100 bg-emerald-50/20 dark:bg-emerald-950/25">
                            {row.peringkat ? `#${row.peringkat}` : '—'}
                          </td>
                          <td className="px-2 py-2.5 text-center text-slate-600 dark:text-slate-300">
                            {row.tuntasCount}/{subjects.length}
                          </td>
                          <td className="px-2 py-2.5 text-center text-slate-700 dark:text-slate-300">
                            {row.attendanceEffective.sakit}
                          </td>
                          <td className="px-2 py-2.5 text-center text-slate-700 dark:text-slate-300">
                            {row.attendanceEffective.izin}
                          </td>
                          <td className="px-2 py-2.5 text-center text-slate-700 dark:text-slate-300">
                            {row.attendanceEffective.alpa}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setSelectedStudentId(row.student.id);
                                setActiveTab('rapor');
                              }}
                            >
                              Buka Rapor
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* TAB 3: RAPOR SISWA (INDIVIDU, ARSIP & CETAK)                      */}
          {/* ================================================================= */}
          {activeTab === 'rapor' && activeLegerStudent && (
            <div className="grid gap-5 lg:grid-cols-[290px_minmax(0,1fr)]">
              {/* Left Roster Navigator */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 h-fit">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Daftar Siswa ({leger.rows.length})
                  </h2>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Printer className="h-3.5 w-3.5" />}
                    onClick={handlePrintBatchRaports}
                  >
                    Cetak Semua
                  </Button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama / NISN siswa..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>

                <div className="max-h-[540px] space-y-1.5 overflow-y-auto pr-0.5 tabular-nums">
                  {filteredRaportRoster.map((row) => {
                    const isActive = row.student.id === activeLegerStudent.student.id;
                    return (
                      <button
                        key={row.student.id}
                        type="button"
                        onClick={() => setSelectedStudentId(row.student.id)}
                        className={`w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'border-[#0f764a] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                            {row.student.nama_lengkap}
                          </span>
                          {row.raportCard && (
                            <span className="text-[11px] font-semibold text-[#0f764a] dark:text-emerald-400 shrink-0">
                              {row.raportCard.status}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                          <span>
                            {row.filledSubjectsCount}/{subjects.length} mapel · Avg {row.rataRata}
                          </span>
                          <span>
                            S:{row.attendanceEffective.sakit} I:{row.attendanceEffective.izin} A:
                            {row.attendanceEffective.alpa}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right Rapor Sheet & Sync Editor */}
              <div className="space-y-5 min-w-0 overflow-hidden">
                {/* Student Header & Quick Actions */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 overflow-hidden">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={currentStudentIndex <= 0}
                          onClick={() =>
                            currentStudentIndex > 0 &&
                            setSelectedStudentId(leger.rows[currentStudentIndex - 1].student.id)
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-800 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-40 cursor-pointer"
                          aria-label="Siswa sebelumnya"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          Siswa {currentStudentIndex + 1} dari {leger.rows.length}
                        </span>
                        <button
                          type="button"
                          disabled={
                            currentStudentIndex < 0 || currentStudentIndex >= leger.rows.length - 1
                          }
                          onClick={() =>
                            currentStudentIndex < leger.rows.length - 1 &&
                            setSelectedStudentId(leger.rows[currentStudentIndex + 1].student.id)
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-800 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 disabled:opacity-40 cursor-pointer"
                          aria-label="Siswa berikutnya"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                        {activeLegerStudent.student.nama_lengkap}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>
                          NIS / NISN:{' '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {[activeLegerStudent.student.nis, activeLegerStudent.student.nisn]
                              .filter(Boolean)
                              .join(' / ') || '—'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Orang Tua/Wali:{' '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {activeLegerStudent.student.nama_orang_tua || '—'}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Rata-rata:{' '}
                          <strong className="text-[#0f764a] dark:text-emerald-400">
                            {activeLegerStudent.rataRata}
                          </strong>
                        </span>
                        <span>·</span>
                        <span>
                          Peringkat:{' '}
                          <strong className="text-slate-900 dark:text-slate-100">
                            {activeLegerStudent.peringkat
                              ? `#${activeLegerStudent.peringkat} dari ${leger.rows.length}`
                              : '—'}
                          </strong>
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none justify-center"
                        loading={archivingRaport}
                        icon={<Archive className="h-4 w-4" />}
                        onClick={handleArchiveSingleRaport}
                      >
                        Arsipkan Rapor
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1 sm:flex-none justify-center"
                        icon={<Printer className="h-4 w-4" />}
                        onClick={handlePrintSingleRaport}
                      >
                        Cetak / PDF / Word
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        className="flex-1 sm:flex-none justify-center"
                        loading={savingRaport}
                        icon={<Save className="h-4 w-4" />}
                        onClick={handleSaveRaportCard}
                      >
                        Simpan Rapor
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Section A: Sikap Spiritual & Sosial */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    A. Sikap Spiritual & Sosial
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Input
                        label="Sikap Spiritual (Beriman, Bertakwa, Berakhlak Mulia)"
                        value={sikapSpiritual}
                        onChange={(e) => setSikapSpiritual(e.target.value)}
                        placeholder="Baik / Sangat Baik"
                      />
                    </div>
                    <div>
                      <Input
                        label="Sikap Sosial (Disiplin, Jujur, Peduli, Tanggung Jawab)"
                        value={sikapSosial}
                        onChange={(e) => setSikapSosial(e.target.value)}
                        placeholder="Baik / Sangat Baik"
                      />
                    </div>
                  </div>
                </div>

                {/* Section B: Nilai & Deskripsi Kompetensi (Synced Automatically) */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="flex flex-col gap-1 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        B. Nilai & Capaian Kompetensi (Otomatis dari Input Nilai Mapel)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Perubahan pada tab Input Nilai Mapel atau menu Laporan Hasil Belajar langsung
                        memperbarui tabel rapor ini.
                      </p>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 font-semibold text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-3 py-2.5 w-10 text-center">No</th>
                          <th className="px-3 py-2.5 min-w-[170px]">Mata Pelajaran</th>
                          <th className="px-2 py-2.5 w-16 text-center">KKM</th>
                          <th className="px-2 py-2.5 w-20 text-center">Nilai</th>
                          <th className="px-2 py-2.5 w-16 text-center">Pred</th>
                          <th className="px-3 py-2.5 min-w-[240px]">Capaian Kompetensi</th>
                          <th className="px-3 py-2.5 text-right w-24">Edit</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {subjects.map((subj, idx) => {
                          const gr = activeLegerStudent.subjectGrades[subj.id];
                          const matchedRep = subjectReportMap.get(subj.id);
                          const kkmVal = matchedRep?.kkm ?? subj.kkm ?? 75;
                          const hasScore = hasGradeRowInput(gr);
                          return (
                            <tr key={subj.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 align-top">
                              <td className="px-3 py-2.5 text-center text-slate-500 dark:text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                                {subj.nama_mapel}
                              </td>
                              <td className="px-2 py-2.5 text-center text-slate-500 dark:text-slate-400">{kkmVal}</td>
                              <td className="px-2 py-2.5 text-center font-bold text-slate-900 dark:text-slate-100">
                                {hasScore && gr ? gr.nilai_akhir : '—'}
                              </td>
                              <td className="px-2 py-2.5 text-center font-semibold text-slate-700 dark:text-slate-300">
                                {hasScore && gr ? gr.predikat : '—'}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300 leading-relaxed">
                                {hasScore && gr
                                  ? gr.deskripsi_capaian.trim() ||
                                    `Ananda menunjukkan penguasaan ${
                                      gr.status_kktp === 'Tuntas' ? 'yang baik' : 'yang perlu pendampingan'
                                    } pada mata pelajaran ${subj.nama_mapel}.`
                                  : 'Nilai belum diinput'}
                              </td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSubjectId(subj.id);
                                    setActiveTab('input-nilai');
                                  }}
                                  className="text-xs font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {hasScore ? 'Ubah' : 'Isi Nilai'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Section C, D, E: Kokurikuler, Ekstrakurikuler, Prestasi */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        C. Kokurikuler / P5RA & KBC
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setDeskripsiKokurikuler(
                            `${activeLegerStudent.student.nama_lengkap} berpartisipasi aktif dalam kegiatan kokurikuler madrasah, pembiasaan ibadah harian, serta penguatan profil pelajar Pancasila dan rahmatan lil alamin.`
                          )
                        }
                        className="text-xs font-medium text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Isi Template Kokurikuler
                      </button>
                    </div>
                    <Textarea
                      rows={2}
                      value={deskripsiKokurikuler}
                      onChange={(e) => setDeskripsiKokurikuler(e.target.value)}
                      placeholder="Deskripsi capaian kegiatan kokurikuler / Projek Penguatan Profil Pelajar Pancasila & Rahmatan lil Alamin..."
                    />
                  </div>

                  {/* Ekstrakurikuler */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        D. Kegiatan Ekstrakurikuler
                      </h3>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setEkstrakurikuler((prev) => [
                            ...prev,
                            { kegiatan: 'Pramuka', predikat: 'Baik', keterangan: '' },
                          ])
                        }
                      >
                        Tambah Ekskul
                      </Button>
                    </div>
                    {ekstrakurikuler.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Belum ada kegiatan ekstrakurikuler ditambahkan untuk siswa ini.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {ekstrakurikuler.map((item, idx) => (
                          <div
                            key={idx}
                            className="grid gap-2 sm:grid-cols-[1fr_130px_1.4fr_auto] items-center"
                          >
                            <Input
                              value={item.kegiatan}
                              onChange={(e) =>
                                setEkstrakurikuler((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, kegiatan: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Nama Ekstrakurikuler (mis. Pramuka, Tahfidz)"
                            />
                            <Input
                              value={item.predikat}
                              onChange={(e) =>
                                setEkstrakurikuler((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, predikat: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Predikat (Baik/SB)"
                            />
                            <Input
                              value={item.keterangan}
                              onChange={(e) =>
                                setEkstrakurikuler((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, keterangan: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Keterangan capaian..."
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setEkstrakurikuler((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              aria-label="Hapus ekstrakurikuler"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Prestasi */}
                  <div className="space-y-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Award className="h-4 w-4 text-[#a87b1b] dark:text-amber-400" />
                        <span>E. Prestasi Peserta Didik (Opsional)</span>
                      </h3>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setPrestasi((prev) => [...prev, { jenis: '', keterangan: '' }])
                        }
                      >
                        Tambah Prestasi
                      </Button>
                    </div>
                    {prestasi.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Belum ada catatan prestasi khusus pada semester ini.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {prestasi.map((item, idx) => (
                          <div
                            key={idx}
                            className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto] items-center"
                          >
                            <Input
                              value={item.jenis}
                              onChange={(e) =>
                                setPrestasi((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, jenis: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Jenis Prestasi (mis. Juara 1 KSM / MTQ)"
                            />
                            <Input
                              value={item.keterangan}
                              onChange={(e) =>
                                setPrestasi((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, keterangan: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="Tingkat / Penyelenggara / Tahun"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setPrestasi((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              aria-label="Hapus prestasi"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Section F & G: Ketidakhadiran (Synced Absensi Siswa), Catatan Wali Kelas & Keputusan */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
                  <div className="space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          F. Ketidakhadiran (Terhubung ke Absensi Siswa)
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {activeLegerStudent.attendanceSynced.sourceLabel} · Hadir:{' '}
                          {activeLegerStudent.attendanceSynced.hadir} · Terlambat:{' '}
                          {activeLegerStudent.attendanceSynced.terlambat}
                        </p>
                      </div>
                      <Select
                        value={ketidakhadiranMode}
                        onChange={(e) => {
                          const nextMode = e.target.value as 'sync' | 'manual';
                          setKetidakhadiranMode(nextMode);
                          if (nextMode === 'sync') {
                            setSakitManual(activeLegerStudent.attendanceSynced.sakit);
                            setIzinManual(activeLegerStudent.attendanceSynced.izin);
                            setAlpaManual(activeLegerStudent.attendanceSynced.alpa);
                          }
                        }}
                        options={[
                          { value: 'sync', label: 'Sinkron Otomatis Absensi Siswa' },
                          { value: 'manual', label: 'Sesuaikan Manual di Rapor' },
                        ]}
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
                      <Input
                        label="Sakit (hari)"
                        type="number"
                        min={0}
                        disabled={ketidakhadiranMode === 'sync'}
                        value={
                          ketidakhadiranMode === 'sync'
                            ? activeLegerStudent.attendanceSynced.sakit
                            : sakitManual
                        }
                        onChange={(e) => setSakitManual(Math.max(0, Number(e.target.value) || 0))}
                      />
                      <Input
                        label="Izin (hari)"
                        type="number"
                        min={0}
                        disabled={ketidakhadiranMode === 'sync'}
                        value={
                          ketidakhadiranMode === 'sync'
                            ? activeLegerStudent.attendanceSynced.izin
                            : izinManual
                        }
                        onChange={(e) => setIzinManual(Math.max(0, Number(e.target.value) || 0))}
                      />
                      <Input
                        label="Tanpa Keterangan / Alpa (hari)"
                        type="number"
                        min={0}
                        disabled={ketidakhadiranMode === 'sync'}
                        value={
                          ketidakhadiranMode === 'sync'
                            ? activeLegerStudent.attendanceSynced.alpa
                            : alpaManual
                        }
                        onChange={(e) => setAlpaManual(Math.max(0, Number(e.target.value) || 0))}
                      />
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <Textarea
                      label="G. Catatan Wali Kelas"
                      rows={3}
                      value={catatanWaliKelas}
                      onChange={(e) => setCatatanWaliKelas(e.target.value)}
                      placeholder="Tuliskan motivasi dan catatan perkembangan peserta didik selama 1 semester..."
                    />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="sm:col-span-2">
                        <Input
                          label={
                            semester === 'Genap'
                              ? 'Keputusan Kenaikan Kelas / Kelulusan'
                              : 'Keterangan Semester'
                          }
                          value={keputusanKenaikan}
                          onChange={(e) => setKeputusanKenaikan(e.target.value)}
                          placeholder={
                            semester === 'Genap'
                              ? 'Mis. Naik ke Kelas V / Lulus'
                              : 'Lanjut mengikuti pembelajaran Semester Genap'
                          }
                        />
                      </div>
                      <Input
                        label="Tempat Penetapan Rapor"
                        value={tempatRapor}
                        onChange={(e) => setTempatRapor(e.target.value)}
                        placeholder={activeMadrasah?.kabupaten_kota || 'Kota / Kabupaten'}
                      />
                      <Input
                        label="Tanggal Penetapan Rapor"
                        value={tanggalRapor}
                        onChange={(e) => setTanggalRapor(e.target.value)}
                        placeholder="20 Desember 2026"
                      />
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-slate-100 dark:border-slate-800 pt-4">
                      <div className="w-full sm:w-48">
                        <Select
                          label="Status Rapor"
                          value={raportStatus}
                          onChange={(e) => setRaportStatus(e.target.value as DocumentStatus)}
                          options={DOCUMENT_STATUS_OPTIONS.map((o) => ({
                            value: o,
                            label: o,
                          }))}
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          loading={archivingRaport}
                          icon={<Archive className="h-4 w-4" />}
                          onClick={handleArchiveSingleRaport}
                        >
                          Arsipkan ke Arsip Dokumen
                        </Button>
                        <Button
                          variant="outline"
                          icon={<Printer className="h-4 w-4" />}
                          onClick={handlePrintSingleRaport}
                        >
                          Pratinjau & Cetak Rapor
                        </Button>
                        <Button
                          variant="primary"
                          loading={savingRaport}
                          icon={<Save className="h-4 w-4" />}
                          onClick={handleSaveRaportCard}
                        >
                          Simpan Rapor Siswa
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Unified Print / DOCX / PDF Preview Modal */}
      <PrintPreviewModal
        open={printState.open}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
        title={printState.title}
        subtitle={printState.subtitle}
        periodLabel={printState.periodLabel}
        blocks={printState.blocks}
        defaultIncludeKop={true}
        defaultDesignStyle="Madrasah"
      />
    </div>
  );
}
