import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import * as XLSX from 'xlsx';
import {
  Archive,
  CalendarCheck2,
  Camera,
  CheckCheck,
  Download,
  FileSpreadsheet,
  History,
  IdCard,
  ListChecks,
  MessageSquare,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Save,
  ScanFace,
  Search,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { escapeHtml, PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import {
  AttendanceScannerModal,
  FaceEnrollmentModal,
  StudentBarcodeCardModal,
} from '../components/attendance/BiometricAttendanceModals';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import {
  attendanceService,
  computeAttendanceRecap,
  countAttendanceStatuses,
  statusShortCode,
  type AttendanceSaveInput,
  type StudentMonthlyAttendanceRow,
} from '../services/attendanceService';
import { studentService } from '../services/studentService';
import type {
  AttendanceMethod,
  AttendanceSessionType,
  AttendanceStatus,
  DocumentBlock,
  SemesterType,
  Student,
  StudentAttendanceEntry,
  StudentAttendanceSession,
  StudentGender,
} from '../types/database';
import {
  generateLinearBarcodeDataUrl,
  generateQrDataUrl,
  getStudentBarcodeValue,
  type AttendanceCardExportItem,
} from '../utils/barcodeAttendance';
import { attendanceSessionToBlocks } from '../utils/documentBlocks';
import { formatClassLabel, formatDateId } from '../utils/format';

type ActiveTab = 'input' | 'biometric' | 'recap' | 'history';
type RecapPeriodMode = 'month' | 'range' | 'all';
type RecapViewMode = 'summary' | 'matrix';

const STATUS_OPTIONS: Array<{
  value: AttendanceStatus;
  short: string;
  activeClass: string;
  textClass: string;
}> = [
  {
    value: 'Hadir',
    short: 'H',
    activeClass: 'bg-[#0f764a] text-white border-[#0f764a] dark:border-emerald-500',
    textClass: 'text-[#0f764a] dark:text-emerald-400 font-semibold',
  },
  {
    value: 'Terlambat',
    short: 'T',
    activeClass: 'bg-amber-600 text-white border-amber-600',
    textClass: 'text-amber-700 dark:text-amber-400 font-semibold',
  },
  {
    value: 'Sakit',
    short: 'S',
    activeClass: 'bg-sky-600 text-white border-sky-600',
    textClass: 'text-sky-700 dark:text-sky-400 font-semibold',
  },
  {
    value: 'Izin',
    short: 'I',
    activeClass: 'bg-indigo-600 text-white border-indigo-600',
    textClass: 'text-indigo-700 dark:text-indigo-400 font-semibold',
  },
  {
    value: 'Alpa',
    short: 'A',
    activeClass: 'bg-red-600 text-white border-red-600',
    textClass: 'text-red-700 dark:text-red-400 font-semibold',
  },
];

function statusTextColor(status: AttendanceStatus): string {
  switch (status) {
    case 'Hadir':
      return 'text-[#0f764a] dark:text-emerald-400';
    case 'Terlambat':
      return 'text-amber-700 dark:text-amber-400';
    case 'Sakit':
      return 'text-sky-700 dark:text-sky-400';
    case 'Izin':
      return 'text-indigo-700 dark:text-indigo-400';
    case 'Alpa':
      return 'text-red-700 dark:text-red-400';
  }
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonthIso(): string {
  return getTodayIso().slice(0, 7);
}

function getCurrentTimeHHmm(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatMonthLabelId(monthIso: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthIso)) return monthIso;
  const [y, m] = monthIso.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

function normalizeStatusInput(raw: unknown): AttendanceStatus {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'h' || val.includes('hadir')) return 'Hadir';
  if (val === 't' || val.includes('terlambat') || val.includes('telat')) return 'Terlambat';
  if (val === 's' || val.includes('sakit')) return 'Sakit';
  if (val === 'i' || val.includes('izin') || val.includes('ijin')) return 'Izin';
  if (val === 'a' || val.includes('alpa') || val.includes('alpha') || val.includes('tanpa')) {
    return 'Alpa';
  }
  return 'Alpa';
}

function rosterToEntries(students: Student[], defaultStatus: AttendanceStatus = 'Alpa'): StudentAttendanceEntry[] {
  return [...students]
    .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id'))
    .map((s) => ({
      student_id: s.id,
      nis: s.nis ?? '',
      nisn: s.nisn ?? '',
      nama_siswa: s.nama_lengkap,
      jenis_kelamin: s.jenis_kelamin,
      status: defaultStatus,
      waktu_masuk: defaultStatus === 'Hadir' ? '07:00' : '',
      keterangan: '',
    }));
}

export function StudentAttendancePage() {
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
  const lastAutoLoadedSlotRef = useRef<string>('');
  const lastSyncedContextSubjectRef = useRef<string>(draftContext.subject_id ?? '');

  const [activeTab, setActiveTab] = useState<ActiveTab>('input');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [sessions, setSessions] = useState<StudentAttendanceSession[]>([]);

  // --- Tab 1: Editor State ---
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [tanggal, setTanggal] = useState<string>(getTodayIso);
  const [classId, setClassId] = useState<string>('');
  const [jenisPresensi, setJenisPresensi] = useState<AttendanceSessionType>('Harian');
  const [subjectId, setSubjectId] = useState<string>('');
  const [semester, setSemester] = useState<SemesterType>('Ganjil');
  const [academicYearId, setAcademicYearId] = useState<string>('');
  const [teacherId, setTeacherId] = useState<string>('');
  const [madrasahId, setMadrasahId] = useState<string>('');
  const [pertemuanKe, setPertemuanKe] = useState<string>('1');
  const [materiPembelajaran, setMateriPembelajaran] = useState<string>('');
  const [catatanSesi, setCatatanSesi] = useState<string>('');
  const [records, setRecords] = useState<StudentAttendanceEntry[]>([]);
  const recordsRef = useRef<StudentAttendanceEntry[]>([]);
  useEffect(() => {
    recordsRef.current = records;
  }, [records]);
  const [rosterSearch, setRosterSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [importing, setImporting] = useState(false);

  // Manual student modal
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualNis, setManualNis] = useState('');
  const [manualGender, setManualGender] = useState<StudentGender>('L');
  const [manualStatus, setManualStatus] = useState<AttendanceStatus>('Alpa');
  const [manualNote, setManualNote] = useState('');

  // --- Tab 2: Recap State ---
  const [recapPeriodMode, setRecapPeriodMode] = useState<RecapPeriodMode>('month');
  const [recapMonth, setRecapMonth] = useState<string>(getCurrentMonthIso);
  const [recapFrom, setRecapFrom] = useState<string>(() => `${getCurrentMonthIso()}-01`);
  const [recapTo, setRecapTo] = useState<string>(getTodayIso);
  const [recapClassId, setRecapClassId] = useState<string>('');
  const [recapTypeFilter, setRecapTypeFilter] = useState<'Semua' | AttendanceSessionType>('Semua');
  const [recapSubjectId, setRecapSubjectId] = useState<string>('');
  const [recapSearch, setRecapSearch] = useState<string>('');
  const [onlyNeedsFollowUp, setOnlyNeedsFollowUp] = useState(false);
  const [recapViewMode, setRecapViewMode] = useState<RecapViewMode>('summary');

  // --- Biometric & Barcode State ---
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'face' | 'barcode'>('face');
  const [cutoffTime, setCutoffTime] = useState<string>('07:15');
  const [enrollStudent, setEnrollStudent] = useState<Student | null>(null);
  const [barcodeCardStudent, setBarcodeCardStudent] = useState<Student | null>(null);
  const [biometricClassFilter, setBiometricClassFilter] = useState<string>('');
  const [biometricSearch, setBiometricSearch] = useState<string>('');
  const [printingCards, setPrintingCards] = useState(false);

  // --- Tab 3: History & Student Detail State ---
  const [historySearch, setHistorySearch] = useState('');
  const [historyClassId, setHistoryClassId] = useState('');
  const [selectedStudentKey, setSelectedStudentKey] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StudentAttendanceSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  // --- Print Preview State ---
  const [printState, setPrintState] = useState<{
    open: boolean;
    title: string;
    subtitle?: string;
    periodLabel?: string;
    blocks?: DocumentBlock[];
    htmlBody?: string;
    attendanceCards?: AttendanceCardExportItem[];
    defaultIncludeKop?: boolean;
  }>({ open: false, title: '' });

  // Maps for readable labels
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const yearMap = useMemo(() => new Map(years.map((y) => [y.id, y])), [years]);

  // Seed default context selections once master data loads
  useEffect(() => {
    if (loadingMaster) return;
    if (!classId && (draftContext.class_id || classes[0]?.id)) {
      const initialClass = draftContext.class_id || classes[0]?.id || '';
      setClassId(initialClass);
      setRecapClassId(initialClass);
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
    if (!academicYearId) {
      const activeYr = years.find((y) => y.is_active) ?? years[0];
      setAcademicYearId(draftContext.academic_year_id || activeYr?.id || '');
      if (draftContext.semester) {
        setSemester(draftContext.semester);
      } else if (activeYr?.semester) {
        setSemester(activeYr.semester);
      }
    }
    if (!teacherId) {
      const primaryTeacher = teachers.find((t) => t.is_primary) ?? teachers[0];
      setTeacherId(draftContext.teacher_id || primaryTeacher?.id || '');
    }
    if (!madrasahId) {
      setMadrasahId(draftContext.madrasah_id || madrasahs[0]?.id || '');
    }
  }, [
    loadingMaster,
    classes,
    subjects,
    years,
    teachers,
    madrasahs,
    draftContext.class_id,
    draftContext.subject_id,
    draftContext.academic_year_id,
    draftContext.semester,
    draftContext.teacher_id,
    draftContext.madrasah_id,
    classId,
    subjectId,
    academicYearId,
    teacherId,
    madrasahId,
  ]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [studentsList, sessionsList] = await Promise.all([
        studentService.listRaw(user.uid),
        attendanceService.list(),
      ]);
      setAllStudents(studentsList.filter((s) => s.status_siswa === 'Aktif'));
      setSessions(sessionsList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data absensi siswa.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Active roster for currently selected class in Editor
  const activeClassStudents = useMemo(() => {
    if (!classId) return allStudents;
    return allStudents.filter((s) => s.class_id === classId);
  }, [allStudents, classId]);

  // Auto-sync Editor with matching saved session OR active class roster when slot key changes
  useEffect(() => {
    if (loading) return;
    const slotKey = `${tanggal}|${classId}|${jenisPresensi}|${
      jenisPresensi === 'Mata Pelajaran' ? subjectId : ''
    }`;
    if (lastAutoLoadedSlotRef.current === slotKey) return;
    lastAutoLoadedSlotRef.current = slotKey;

    const match = sessions.find((s) => {
      if (s.tanggal !== tanggal) return false;
      if ((s.class_id ?? '') !== (classId || '')) return false;
      if (s.jenis_presensi !== jenisPresensi) return false;
      if (jenisPresensi === 'Mata Pelajaran' && (s.subject_id ?? '') !== (subjectId || '')) {
        return false;
      }
      return true;
    });

    if (match) {
      setEditingSessionId(match.id);
      setSemester(match.semester);
      if (match.academic_year_id) setAcademicYearId(match.academic_year_id);
      if (match.teacher_id) setTeacherId(match.teacher_id);
      if (match.madrasah_id) setMadrasahId(match.madrasah_id);
      setPertemuanKe(match.pertemuan_ke != null ? String(match.pertemuan_ke) : '1');
      setMateriPembelajaran(match.materi_pembelajaran ?? '');
      setCatatanSesi(match.catatan_sesi ?? '');
      setRecords(match.records ?? []);
      return;
    }

    setEditingSessionId(null);
    setCatatanSesi('');
    setMateriPembelajaran('');
    setRecords(rosterToEntries(activeClassStudents, 'Alpa'));
  }, [loading, tanggal, classId, jenisPresensi, subjectId, sessions, activeClassStudents]);

  // Live counters for Editor
  const editorCounts = useMemo(() => countAttendanceStatuses(records), [records]);
  const editorPercentage = useMemo(() => {
    if (records.length === 0) return 0;
    return Math.round(
      ((editorCounts.total_hadir + editorCounts.total_terlambat) / records.length) * 100
    );
  }, [records.length, editorCounts]);

  const filteredEditorRows = useMemo(() => {
    const q = rosterSearch.trim().toLowerCase();
    return records
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (!q) return true;
        return (
          entry.nama_siswa.toLowerCase().includes(q) ||
          entry.nis.toLowerCase().includes(q) ||
          entry.nisn.toLowerCase().includes(q) ||
          entry.keterangan.toLowerCase().includes(q)
        );
      });
  }, [records, rosterSearch]);

  const handleLoadRoster = () => {
    if (activeClassStudents.length === 0) {
      showToast({
        variant: 'info',
        title: 'Belum ada siswa aktif pada kelas ini',
        description: 'Tambahkan siswa di menu Daftar Siswa atau gunakan Tambah Baris Manual.',
      });
      return;
    }

    const prev = recordsRef.current;
    if (prev.length === 0) {
      const next = rosterToEntries(activeClassStudents, 'Alpa');
      setRecords(next);
      showToast({
        variant: 'success',
        title: `${next.length} siswa aktif dimuat dalam posisi Alpa (belum diabsen)`,
      });
      return;
    }

    const existingIds = new Set(prev.map((r) => r.student_id).filter(Boolean));
    const existingNames = new Set(prev.map((r) => r.nama_siswa.trim().toLowerCase()));
    const additions = activeClassStudents
      .filter(
        (st) => !existingIds.has(st.id) && !existingNames.has(st.nama_lengkap.trim().toLowerCase())
      )
      .map<StudentAttendanceEntry>((st) => ({
        student_id: st.id,
        nis: st.nis ?? '',
        nisn: st.nisn ?? '',
        nama_siswa: st.nama_lengkap,
        jenis_kelamin: st.jenis_kelamin,
        status: 'Alpa',
        waktu_masuk: '',
        keterangan: '',
      }));

    if (additions.length === 0) {
      showToast({ variant: 'info', title: 'Seluruh siswa aktif kelas sudah termuat' });
      return;
    }

    const next = [...prev, ...additions].sort((a, b) =>
      a.nama_siswa.localeCompare(b.nama_siswa, 'id')
    );
    setRecords(next);
    showToast({
      variant: 'success',
      title: `${additions.length} siswa baru ditambahkan ke daftar presensi (Alpa)`,
    });
  };

  const handleMarkAllHadir = () => {
    if (records.length === 0) return;
    setRecords((prev) =>
      prev.map((r) => ({
        ...r,
        status: 'Hadir',
        waktu_masuk: r.waktu_masuk || '07:00',
        metode_absensi: 'Manual',
      }))
    );
    showToast({ variant: 'success', title: 'Seluruh siswa ditandai Hadir' });
  };

  const handleMarkAllAlpa = () => {
    if (records.length === 0) return;
    setRecords((prev) =>
      prev.map((r) => ({
        ...r,
        status: 'Alpa',
        waktu_masuk: '',
        metode_absensi: undefined,
        keterangan: /^(Wajah:|Barcode:|Absen via )/.test(r.keterangan) ? '' : r.keterangan,
      }))
    );
    showToast({
      variant: 'info',
      title: 'Seluruh siswa diatur ke posisi Alpa (belum diabsen)',
    });
  };

  const handleUpdateRecord = (
    idx: number,
    patch: Partial<StudentAttendanceEntry>
  ) => {
    setRecords((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.status) {
          if (patch.status === 'Hadir') {
            if (!next.waktu_masuk) next.waktu_masuk = '07:00';
            next.metode_absensi = 'Manual';
          } else if (patch.status === 'Terlambat') {
            if (!next.waktu_masuk) next.waktu_masuk = getCurrentTimeHHmm();
            next.metode_absensi = 'Manual';
          } else if (patch.status === 'Sakit' || patch.status === 'Izin') {
            next.waktu_masuk = '';
            next.metode_absensi = 'Manual';
          } else if (patch.status === 'Alpa') {
            next.waktu_masuk = '';
            next.metode_absensi = undefined;
            if (/^(Wajah:|Barcode:|Absen via )/.test(next.keterangan)) {
              next.keterangan = '';
            }
          }
        }
        return next;
      })
    );
  };

  const handleRemoveRecord = (idx: number) => {
    setRecords((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddManualStudent = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualName.trim();
    if (trimmed.length < 2) {
      showToast({ variant: 'error', title: 'Nama siswa minimal 2 karakter' });
      return;
    }
    const newEntry: StudentAttendanceEntry = {
      student_id: null,
      nis: manualNis.trim(),
      nisn: '',
      nama_siswa: trimmed,
      jenis_kelamin: manualGender,
      status: manualStatus,
      waktu_masuk:
        manualStatus === 'Hadir'
          ? '07:00'
          : manualStatus === 'Terlambat'
          ? getCurrentTimeHHmm()
          : '',
      keterangan: manualNote.trim(),
      metode_absensi: manualStatus === 'Alpa' ? undefined : 'Manual',
    };
    setRecords((prev) =>
      [...prev, newEntry].sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, 'id'))
    );
    setManualName('');
    setManualNis('');
    setManualStatus('Alpa');
    setManualNote('');
    setManualModalOpen(false);
    showToast({ variant: 'success', title: `${trimmed} ditambahkan ke sesi ini` });
  };

  const buildCurrentPayload = (): AttendanceSaveInput => {
    const parsedMeeting = Number(pertemuanKe);
    return {
      academic_year_id: academicYearId || null,
      madrasah_id: madrasahId || null,
      class_id: classId || null,
      subject_id: jenisPresensi === 'Mata Pelajaran' ? subjectId || null : null,
      teacher_id: teacherId || null,
      tanggal,
      semester,
      jenis_presensi: jenisPresensi,
      pertemuan_ke:
        jenisPresensi === 'Mata Pelajaran' && Number.isFinite(parsedMeeting) && parsedMeeting > 0
          ? Math.round(parsedMeeting)
          : null,
      materi_pembelajaran:
        jenisPresensi === 'Mata Pelajaran' ? materiPembelajaran.trim() || null : null,
      catatan_sesi: catatanSesi.trim() || null,
      records,
    };
  };

  const handleSaveSession = async (): Promise<StudentAttendanceSession | null> => {
    if (!tanggal) {
      showToast({ variant: 'error', title: 'Tanggal presensi wajib diisi' });
      return null;
    }
    if (jenisPresensi === 'Mata Pelajaran' && !subjectId) {
      showToast({ variant: 'error', title: 'Pilih mata pelajaran terlebih dahulu' });
      return null;
    }
    if (records.length === 0) {
      showToast({
        variant: 'error',
        title: 'Daftar siswa masih kosong',
        description: 'Muat roster kelas atau tambahkan siswa terlebih dahulu.',
      });
      return null;
    }

    setSaving(true);
    try {
      const payload = buildCurrentPayload();
      const { session, replacedExisting } = await attendanceService.save(payload, {
        existingId: editingSessionId ?? undefined,
        upsertBySlot: !editingSessionId,
      });
      setEditingSessionId(session.id);
      setSessions((prev) => {
        const filtered = prev.filter((item) => item.id !== session.id);
        return [session, ...filtered].sort((a, b) => b.tanggal.localeCompare(a.tanggal));
      });
      showToast({
        variant: 'success',
        title:
          editingSessionId || replacedExisting
            ? 'Presensi siswa berhasil diperbarui'
            : 'Presensi siswa berhasil disimpan',
        description: `${formatDateId(session.tanggal)} · H:${session.total_hadir} T:${session.total_terlambat} S:${session.total_sakit} I:${session.total_izin} A:${session.total_alpa}`,
      });
      return session;
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan presensi siswa',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan.',
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveSession = async () => {
    if (!user) return;
    setArchiving(true);
    try {
      const saved = await handleSaveSession();
      if (!saved) return;
      const cls = saved.class_id ? classMap.get(saved.class_id) : undefined;
      const subj = saved.subject_id ? subjectMap.get(saved.subject_id) : undefined;
      const yr = saved.academic_year_id ? yearMap.get(saved.academic_year_id) : undefined;
      const tchr = saved.teacher_id ? teacherMap.get(saved.teacher_id) : undefined;
      const classLabel = cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas';
      const titleParts = [
        'Daftar Hadir Siswa',
        classLabel,
        subj ? subj.nama_mapel : 'Harian',
        formatDateId(saved.tanggal),
      ];
      await attendanceService.archiveSessionDocument({
        userId: user.uid,
        session: saved,
        judul: titleParts.join(' — '),
        fase: cls?.fase ?? 'B',
        metaNames: {
          className: classLabel,
          subjectName: subj?.nama_mapel,
          academicYearName: yr ? `${yr.tahun_pelajaran} (${yr.semester})` : undefined,
          teacherName: tchr?.nama_lengkap,
        },
      });
      showToast({
        variant: 'success',
        title: 'Presensi diarsipkan ke Arsip Dokumen',
        description: 'Anda dapat melihat dan mengekspornya kapan saja dari Arsip Dokumen.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengarsipkan presensi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setArchiving(false);
    }
  };

  const handleResetToNewSession = () => {
    setEditingSessionId(null);
    setCatatanSesi('');
    setMateriPembelajaran('');
    setRecords(rosterToEntries(activeClassStudents, 'Alpa'));
    showToast({ variant: 'info', title: 'Form direset ke daftar hadir baru (posisi Alpa)' });
  };

  const buildSessionPrintPreview = (sessionLike?: StudentAttendanceSession) => {
    const src = sessionLike ?? {
      id: editingSessionId ?? 'draft',
      userId: user?.uid ?? '',
      ...buildCurrentPayload(),
      ...editorCounts,
      createdAt: '',
      updatedAt: '',
    };
    const cls = src.class_id ? classMap.get(src.class_id) : undefined;
    const subj = src.subject_id ? subjectMap.get(src.subject_id) : undefined;
    const yr = src.academic_year_id ? yearMap.get(src.academic_year_id) : undefined;
    const tchr = src.teacher_id ? teacherMap.get(src.teacher_id) : undefined;
    const classLabel = cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas';

    const blocks = attendanceSessionToBlocks(src, {
      className: classLabel,
      subjectName: subj?.nama_mapel,
      academicYearName: yr ? `${yr.tahun_pelajaran} (${yr.semester})` : undefined,
      teacherName: tchr?.nama_lengkap,
    });

    setPrintState({
      open: true,
      title:
        src.jenis_presensi === 'Mata Pelajaran' && subj
          ? `Daftar Hadir Mata Pelajaran ${subj.nama_mapel}`
          : 'Daftar Hadir Harian Peserta Didik',
      subtitle: `${classLabel} · ${formatDateId(src.tanggal)}`,
      periodLabel: yr ? `Tahun Pelajaran ${yr.tahun_pelajaran} · Semester ${src.semester}` : `Semester ${src.semester}`,
      blocks,
      attendanceCards: undefined,
      defaultIncludeKop: undefined,
    });
  };

  const handleExportSessionExcel = () => {
    const cls = classId ? classMap.get(classId) : undefined;
    const subj = jenisPresensi === 'Mata Pelajaran' && subjectId ? subjectMap.get(subjectId) : undefined;
    const rows =
      records.length > 0
        ? records.map((r, i) => ({
            No: i + 1,
            NIS: r.nis || '',
            NISN: r.nisn || '',
            'Nama Siswa': r.nama_siswa,
            'L/P': r.jenis_kelamin,
            Status: r.status,
            'Jam Masuk': r.waktu_masuk || '',
            Keterangan: r.keterangan || '',
          }))
        : [
            {
              No: 1,
              NIS: '2026001',
              NISN: '0123456789',
              'Nama Siswa': 'Contoh Nama Siswa',
              'L/P': 'L',
              Status: 'Hadir',
              'Jam Masuk': '07:00',
              Keterangan: '',
            },
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Presensi');
    const classTag = cls ? cls.nama_rombel.replace(/[^a-zA-Z0-9_-]/g, '') : 'semua-kelas';
    const subjTag = subj ? `-${subj.nama_mapel.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16)}` : '';
    XLSX.writeFile(wb, `absensi-${tanggal}-${classTag}${subjTag}.xlsx`);
    showToast({
      variant: 'success',
      title:
        records.length > 0
          ? 'Daftar hadir diekspor ke Excel (.xlsx)'
          : 'Template Excel Presensi diunduh',
    });
  };

  const handleImportSessionExcel = async (file: File | null) => {
    if (!file) return;
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('File Excel tidak memiliki sheet.');
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);

      const rosterByNis = new Map<string, Student>();
      const rosterByName = new Map<string, Student>();
      activeClassStudents.forEach((st) => {
        if (st.nis) rosterByNis.set(st.nis.trim().toLowerCase(), st);
        rosterByName.set(st.nama_lengkap.trim().toLowerCase(), st);
      });

      const imported: StudentAttendanceEntry[] = [];
      for (const raw of rawRows) {
        const lower = new Map<string, unknown>();
        Object.entries(raw).forEach(([k, v]) => lower.set(k.trim().toLowerCase(), v));

        const nama = String(
          lower.get('nama siswa') ??
            lower.get('nama lengkap') ??
            lower.get('nama') ??
            ''
        ).trim();
        if (nama.length < 2) continue;

        const nis = String(lower.get('nis') ?? '').trim();
        const nisn = String(lower.get('nisn') ?? '').trim();
        const matchedStudent =
          (nis ? rosterByNis.get(nis.toLowerCase()) : undefined) ??
          rosterByName.get(nama.toLowerCase());

        const lpRaw = String(lower.get('l/p') ?? lower.get('jenis kelamin') ?? 'L')
          .trim()
          .toUpperCase();
        const gender: StudentGender =
          matchedStudent?.jenis_kelamin ?? (lpRaw.startsWith('P') ? 'P' : 'L');

        const status = normalizeStatusInput(
          lower.get('status') ?? lower.get('kehadiran') ?? ''
        );
        const jam = String(lower.get('jam masuk') ?? lower.get('waktu') ?? '').trim();
        const ket = String(lower.get('keterangan') ?? lower.get('catatan') ?? '').trim();

        imported.push({
          student_id: matchedStudent?.id ?? null,
          nis: nis || matchedStudent?.nis || '',
          nisn: nisn || matchedStudent?.nisn || '',
          nama_siswa: matchedStudent?.nama_lengkap ?? nama,
          jenis_kelamin: gender,
          status,
          waktu_masuk: jam || (status === 'Hadir' ? '07:00' : ''),
          keterangan: ket,
        });
      }

      if (imported.length === 0) {
        showToast({
          variant: 'error',
          title: 'Tidak ada baris absensi valid ditemukan',
          description: 'Pastikan file Excel memiliki kolom Nama Siswa dan Status (Hadir/Terlambat/Sakit/Izin/Alpa).',
        });
        return;
      }

      setRecords(imported.sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, 'id')));
      showToast({
        variant: 'success',
        title: `${imported.length} data kehadiran diimpor dari Excel`,
        description: 'Periksa kembali lalu klik Simpan Presensi.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengimpor file Excel',
        description: err instanceof Error ? err.message : 'Format berkas tidak valid.',
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSendWaAbsent = (entry: StudentAttendanceEntry) => {
    const studentObj = allStudents.find(
      (s) =>
        s.id === entry.student_id ||
        s.nama_lengkap.trim().toLowerCase() === entry.nama_siswa.trim().toLowerCase()
    );
    const parentPhone = studentObj?.telepon_orang_tua?.trim() ?? '';
    const parentName = studentObj?.nama_orang_tua?.trim() || 'Bapak/Ibu Wali Murid';
    const cls = classId ? classMap.get(classId)?.nama_rombel : 'Kelas MI';
    const madrasahName = madrasahs.find((m) => m.id === madrasahId)?.nama_madrasah || 'Madrasah Ibtidaiyah';

    const message = `Assalamu'alaikum Wr. Wb.

Yth. *${parentName}* (Orang Tua / Wali dari *${entry.nama_siswa}* - ${cls}),

Melalui pesan ini dari *${madrasahName}*, kami menginformasikan kehadiran ananda pada hari *${tanggal}*:

Status Kehadiran: *${entry.status}*
${entry.keterangan ? `Keterangan: ${entry.keterangan}` : ''}

Demikian informasi kehadiran ini kami sampaikan. Atas perhatian dan kerjasamanya, kami ucapkan terima kasih.

Hormat kami,
*Guru / Wali Kelas*`;

    let cleanPhone = parentPhone.replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) {
      cleanPhone = '62' + cleanPhone.slice(1);
    }

    const waUrl = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(waUrl, '_blank');
    showToast({
      variant: 'success',
      title: 'Membuka WhatsApp',
      description: `Pesan ketidakhadiran ${entry.nama_siswa} siap dikirim ke orang tua.`,
    });
  };

  const handleBulkSendWaAbsent = () => {
    const absentEntries = records.filter(
      (r) => r.status === 'Sakit' || r.status === 'Izin' || r.status === 'Alpa'
    );
    if (absentEntries.length === 0) {
      showToast({
        variant: 'error',
        title: 'Tidak ada siswa tidak hadir',
        description: 'Semua siswa tercatat hadir atau terlambat pada sesi ini.',
      });
      return;
    }

    const cls = classId ? classMap.get(classId)?.nama_rombel : 'Kelas MI';
    const madrasahName = madrasahs.find((m) => m.id === madrasahId)?.nama_madrasah || 'Madrasah Ibtidaiyah';

    const summaryList = absentEntries
      .map((r, idx) => `${idx + 1}. *${r.nama_siswa}* (${r.status}${r.keterangan ? `: ${r.keterangan}` : ''})`)
      .join('\n');

    const message = `Assalamu'alaikum Wr. Wb.

Yth. *Bapak/Ibu Orang Tua / Wali Murid* Kelas *${cls}* di *${madrasahName}*,

Berikut adalah rekapitulasi siswa yang berhalangan hadir pada hari *${tanggal}*:

${summaryList}

Mohon konfirmasi bagi orang tua yang belum memberikan keterangan. Terima kasih atas perhatian dan kerjasamanya.

Hormat kami,
*Guru / Wali Kelas*`;

    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
    showToast({
      variant: 'success',
      title: 'Membuka WhatsApp Rekap Ketidakhadiran',
      description: `Pesan rekap ${absentEntries.length} siswa tidak hadir siap dikirim.`,
    });
  };

  // --- Tab 2: Recap Computations ---
  const recapSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (recapClassId && s.class_id !== recapClassId) return false;
      if (recapTypeFilter !== 'Semua' && s.jenis_presensi !== recapTypeFilter) return false;
      if (recapSubjectId && s.subject_id !== recapSubjectId) return false;
      if (recapPeriodMode === 'month' && recapMonth && !s.tanggal.startsWith(recapMonth)) {
        return false;
      }
      if (recapPeriodMode === 'range') {
        if (recapFrom && s.tanggal < recapFrom) return false;
        if (recapTo && s.tanggal > recapTo) return false;
      }
      return true;
    });
  }, [
    sessions,
    recapClassId,
    recapTypeFilter,
    recapSubjectId,
    recapPeriodMode,
    recapMonth,
    recapFrom,
    recapTo,
  ]);

  const recapRoster = useMemo(() => {
    if (!recapClassId) return allStudents;
    return allStudents.filter((s) => s.class_id === recapClassId);
  }, [allStudents, recapClassId]);

  const recapData = useMemo(
    () => computeAttendanceRecap(recapSessions, recapRoster),
    [recapSessions, recapRoster]
  );

  const filteredRecapRows = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    return recapData.rows.filter((r) => {
      if (onlyNeedsFollowUp && !r.perluPembinaan) return false;
      if (!q) return true;
      return (
        r.nama_siswa.toLowerCase().includes(q) ||
        r.nis.toLowerCase().includes(q) ||
        r.nisn.toLowerCase().includes(q)
      );
    });
  }, [recapData.rows, onlyNeedsFollowUp, recapSearch]);

  const needsFollowUpCount = useMemo(
    () => recapData.rows.filter((r) => r.perluPembinaan).length,
    [recapData.rows]
  );

  const recapPeriodLabel = useMemo(() => {
    if (recapPeriodMode === 'month') return `Bulan ${formatMonthLabelId(recapMonth)}`;
    if (recapPeriodMode === 'range') {
      return `${formatDateId(recapFrom)} s.d. ${formatDateId(recapTo)}`;
    }
    return 'Seluruh Periode Tercatat';
  }, [recapPeriodMode, recapMonth, recapFrom, recapTo]);

  const handleExportRecapExcel = () => {
    if (filteredRecapRows.length === 0) {
      showToast({ variant: 'error', title: 'Belum ada data rekap untuk diekspor' });
      return;
    }
    const summaryRows = filteredRecapRows.map((r, i) => ({
      No: i + 1,
      NIS: r.nis || '',
      NISN: r.nisn || '',
      'Nama Siswa': r.nama_siswa,
      'L/P': r.jenis_kelamin,
      Hadir: r.hadir,
      Terlambat: r.terlambat,
      Sakit: r.sakit,
      Izin: r.izin,
      Alpa: r.alpa,
      'Total Sesi': r.totalSesi,
      'Persentase (%)': `${r.persentase}%`,
      Status: r.perluPembinaan ? 'Perlu Pembinaan' : 'Baik',
    }));

    const days =
      recapData.recordedDays.length > 0
        ? recapData.recordedDays
        : Array.from({ length: 31 }, (_, i) => i + 1);

    const matrixRows = filteredRecapRows.map((r, i) => {
      const row: Record<string, string | number> = {
        No: i + 1,
        NIS: r.nis || '',
        'Nama Siswa': r.nama_siswa,
        'L/P': r.jenis_kelamin,
      };
      days.forEach((d) => {
        row[`Tgl ${String(d).padStart(2, '0')}`] = r.byDay[d] ? statusShortCode(r.byDay[d]) : '';
      });
      row.H = r.hadir;
      row.T = r.terlambat;
      row.S = r.sakit;
      row.I = r.izin;
      row.A = r.alpa;
      row['Kehadiran'] = `${r.persentase}%`;
      return row;
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matrixRows), 'Matriks Tanggal');
    const cls = recapClassId ? classMap.get(recapClassId) : undefined;
    const tag = cls ? cls.nama_rombel.replace(/[^a-zA-Z0-9_-]/g, '') : 'semua-kelas';
    XLSX.writeFile(wb, `rekap-absensi-${tag}-${recapPeriodMode === 'month' ? recapMonth : 'periode'}.xlsx`);
    showToast({ variant: 'success', title: 'Rekap & matriks absensi diekspor ke Excel (.xlsx)' });
  };

  const handlePrintRecap = () => {
    const cls = recapClassId ? classMap.get(recapClassId) : undefined;
    const subj = recapSubjectId ? subjectMap.get(recapSubjectId) : undefined;
    const classLabel = cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas';
    const days = recapData.recordedDays;

    const metaHtml = `
      <table class="meta-table">
        <tbody>
          <tr><td style="width:180px;"><strong>Periode Rekap</strong></td><td>${escapeHtml(recapPeriodLabel)}</td></tr>
          <tr><td><strong>Kelas / Rombel</strong></td><td>${escapeHtml(classLabel)}</td></tr>
          <tr><td><strong>Jenis Presensi</strong></td><td>${escapeHtml(
            recapTypeFilter === 'Mata Pelajaran'
              ? `Mata Pelajaran${subj ? ` (${subj.nama_mapel})` : ''}`
              : recapTypeFilter === 'Harian'
              ? 'Presensi Harian Kelas'
              : 'Harian & Mata Pelajaran'
          )}</td></tr>
          <tr><td><strong>Jumlah Hari / Sesi</strong></td><td>${recapSessions.length} sesi tercatat</td></tr>
          <tr><td><strong>Rata-rata Kehadiran</strong></td><td>${recapData.totals.persentase}% (H:${recapData.totals.hadir} · T:${recapData.totals.terlambat} · S:${recapData.totals.sakit} · I:${recapData.totals.izin} · A:${recapData.totals.alpa})</td></tr>
        </tbody>
      </table>
    `;

    const dayHeaders = days.map((d) => `<th style="text-align:center;">${d}</th>`).join('');
    const bodyRowsHtml = filteredRecapRows
      .map((r: StudentMonthlyAttendanceRow, idx) => {
        const dayCells = days
          .map(
            (d) =>
              `<td style="text-align:center;">${
                r.byDay[d] ? escapeHtml(statusShortCode(r.byDay[d])) : '-'
              }</td>`
          )
          .join('');
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${escapeHtml(r.nis || r.nisn || '-')}</td>
            <td>${escapeHtml(r.nama_siswa)}</td>
            <td style="text-align:center;">${escapeHtml(r.jenis_kelamin)}</td>
            ${dayCells}
            <td style="text-align:center;">${r.hadir}</td>
            <td style="text-align:center;">${r.terlambat}</td>
            <td style="text-align:center;">${r.sakit}</td>
            <td style="text-align:center;">${r.izin}</td>
            <td style="text-align:center;">${r.alpa}</td>
            <td style="text-align:center;"><strong>${r.persentase}%</strong></td>
            <td>${r.perluPembinaan ? 'Perlu Pembinaan' : 'Baik'}</td>
          </tr>
        `;
      })
      .join('');

    const htmlBody = `
      ${metaHtml}
      <h2>Rekapitulasi Kehadiran Peserta Didik</h2>
      <table>
        <thead>
          <tr>
            <th style="text-align:center;">No</th>
            <th>NIS / NISN</th>
            <th>Nama Siswa</th>
            <th style="text-align:center;">L/P</th>
            ${dayHeaders}
            <th style="text-align:center;">H</th>
            <th style="text-align:center;">T</th>
            <th style="text-align:center;">S</th>
            <th style="text-align:center;">I</th>
            <th style="text-align:center;">A</th>
            <th style="text-align:center;">%</th>
            <th>Ket</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
        </tbody>
      </table>
      <p style="font-size:9pt;color:#475569;">Keterangan kode: H = Hadir, T = Terlambat, S = Sakit, I = Izin, A = Alpa.</p>
    `;

    setPrintState({
      open: true,
      title: `Rekapitulasi Absensi Siswa — ${classLabel}`,
      subtitle: recapPeriodLabel,
      htmlBody,
      attendanceCards: undefined,
      defaultIncludeKop: undefined,
    });
  };

  const handleArchiveRecap = async () => {
    if (!user) return;
    if (filteredRecapRows.length === 0) {
      showToast({ variant: 'error', title: 'Belum ada data rekap untuk diarsipkan' });
      return;
    }
    setArchiving(true);
    try {
      const cls = recapClassId ? classMap.get(recapClassId) : undefined;
      const subj = recapSubjectId ? subjectMap.get(recapSubjectId) : undefined;
      const activeYr = years.find((y) => y.id === academicYearId) ?? years.find((y) => y.is_active) ?? years[0];
      const activeTeacher = teachers.find((t) => t.id === teacherId) ?? teachers.find((t) => t.is_primary) ?? teachers[0];
      const classLabel = cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas';

      await attendanceService.archiveMonthlyRecapDocument({
        userId: user.uid,
        judul: `Rekap Absensi Siswa — ${classLabel} — ${recapPeriodLabel}`,
        monthLabel: recapPeriodLabel,
        classId: recapClassId || null,
        subjectId: recapSubjectId || null,
        academicYearId: activeYr?.id ?? null,
        madrasahId: madrasahId || null,
        teacherId: activeTeacher?.id ?? null,
        semester: activeYr?.semester ?? semester,
        fase: cls?.fase ?? 'B',
        jenisPresensi: recapTypeFilter === 'Mata Pelajaran' ? 'Mata Pelajaran' : 'Harian',
        rows: filteredRecapRows,
        totals: recapData.totals,
        sessionCount: recapSessions.length,
        metaNames: {
          className: classLabel,
          subjectName: subj?.nama_mapel,
          academicYearName: activeYr ? `${activeYr.tahun_pelajaran} (${activeYr.semester})` : undefined,
          teacherName: activeTeacher?.nama_lengkap,
        },
      });
      showToast({
        variant: 'success',
        title: 'Rekap absensi berhasil disimpan ke Arsip Dokumen',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengarsipkan rekap absensi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setArchiving(false);
    }
  };

  // --- Tab 3: History & Individual Student Timeline ---
  const filteredHistorySessions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return sessions.filter((s) => {
      if (historyClassId && s.class_id !== historyClassId) return false;
      if (!q) return true;
      const cls = s.class_id ? classMap.get(s.class_id) : undefined;
      const subj = s.subject_id ? subjectMap.get(s.subject_id) : undefined;
      return (
        s.tanggal.includes(q) ||
        (cls?.nama_rombel ?? '').toLowerCase().includes(q) ||
        (subj?.nama_mapel ?? '').toLowerCase().includes(q) ||
        (s.materi_pembelajaran ?? '').toLowerCase().includes(q) ||
        (s.catatan_sesi ?? '').toLowerCase().includes(q)
      );
    });
  }, [sessions, historyClassId, historySearch, classMap, subjectMap]);

  const selectableStudents = useMemo(() => {
    const map = new Map<string, { key: string; label: string; nis: string }>();
    allStudents.forEach((st) => {
      const cls = st.class_id ? classMap.get(st.class_id) : undefined;
      const k = `id:${st.id}`;
      map.set(k, {
        key: k,
        label: `${st.nama_lengkap}${cls ? ` (${cls.nama_rombel})` : ''}`,
        nis: st.nis ?? '',
      });
    });
    sessions.forEach((s) => {
      (s.records ?? []).forEach((r) => {
        const k = r.student_id ? `id:${r.student_id}` : `name:${r.nama_siswa.trim().toLowerCase()}`;
        if (!map.has(k)) {
          map.set(k, { key: k, label: r.nama_siswa, nis: r.nis ?? '' });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label, 'id'));
  }, [allStudents, sessions, classMap]);

  const firstStudentKey = selectableStudents[0]?.key ?? '';
  useEffect(() => {
    if (!selectedStudentKey && firstStudentKey) {
      setSelectedStudentKey(firstStudentKey);
    }
  }, [firstStudentKey, selectedStudentKey]);

  const studentTimeline = useMemo(() => {
    if (!selectedStudentKey) return [];
    const items: Array<{
      sessionId: string;
      tanggal: string;
      jenis_presensi: AttendanceSessionType;
      classLabel: string;
      subjectLabel: string;
      status: AttendanceStatus;
      waktu_masuk: string;
      keterangan: string;
    }> = [];

    for (const sess of sessions) {
      const found = (sess.records ?? []).find((r) => {
        const key = r.student_id ? `id:${r.student_id}` : `name:${r.nama_siswa.trim().toLowerCase()}`;
        return key === selectedStudentKey;
      });
      if (!found) continue;
      const cls = sess.class_id ? classMap.get(sess.class_id) : undefined;
      const subj = sess.subject_id ? subjectMap.get(sess.subject_id) : undefined;
      items.push({
        sessionId: sess.id,
        tanggal: sess.tanggal,
        jenis_presensi: sess.jenis_presensi,
        classLabel: cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas',
        subjectLabel:
          sess.jenis_presensi === 'Mata Pelajaran' && subj
            ? subj.nama_mapel
            : 'Presensi Harian',
        status: found.status,
        waktu_masuk: found.waktu_masuk,
        keterangan: found.keterangan,
      });
    }
    return items.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  }, [selectedStudentKey, sessions, classMap, subjectMap]);

  const studentTimelineStats = useMemo(() => {
    let h = 0;
    let t = 0;
    let s = 0;
    let i = 0;
    let a = 0;
    for (const row of studentTimeline) {
      if (row.status === 'Hadir') h++;
      else if (row.status === 'Terlambat') t++;
      else if (row.status === 'Sakit') s++;
      else if (row.status === 'Izin') i++;
      else if (row.status === 'Alpa') a++;
    }
    const total = studentTimeline.length;
    const pct = total > 0 ? Math.round(((h + t) / total) * 100) : 0;
    return { h, t, s, i, a, total, pct };
  }, [studentTimeline]);

  const handleOpenSessionInEditor = (sess: StudentAttendanceSession) => {
    const slotKey = `${sess.tanggal}|${sess.class_id ?? ''}|${sess.jenis_presensi}|${
      sess.jenis_presensi === 'Mata Pelajaran' ? sess.subject_id ?? '' : ''
    }`;
    lastAutoLoadedSlotRef.current = slotKey;
    setTanggal(sess.tanggal);
    setClassId(sess.class_id ?? '');
    setJenisPresensi(sess.jenis_presensi);
    setSubjectId(sess.subject_id ?? '');
    setSemester(sess.semester);
    setAcademicYearId(sess.academic_year_id ?? '');
    setTeacherId(sess.teacher_id ?? '');
    setMadrasahId(sess.madrasah_id ?? '');
    setPertemuanKe(sess.pertemuan_ke != null ? String(sess.pertemuan_ke) : '1');
    setMateriPembelajaran(sess.materi_pembelajaran ?? '');
    setCatatanSesi(sess.catatan_sesi ?? '');
    setEditingSessionId(sess.id);
    setRecords(sess.records ?? []);
    setActiveTab('input');
  };

  // --- Biometric & Barcode Handlers ---
  const handleOpenScanner = (mode: 'face' | 'barcode') => {
    setScannerMode(mode);
    setScannerOpen(true);
    if (activeTab !== 'input') {
      setActiveTab('input');
    }
  };

  const handleBiometricCheckIn = useCallback(
    (
      student: Student,
      method: 'Wajah' | 'Barcode',
      detail?: string
    ): { status: 'Hadir' | 'Terlambat'; time: string; alreadyMarked: boolean } => {
      const nowTime = getCurrentTimeHHmm();
      const computedStatus: 'Hadir' | 'Terlambat' =
        cutoffTime && nowTime > cutoffTime ? 'Terlambat' : 'Hadir';
      const existingSnapshot = recordsRef.current.find(
        (r) =>
          (r.student_id && r.student_id === student.id) ||
          r.nama_siswa.trim().toLowerCase() === student.nama_lengkap.trim().toLowerCase()
      );
      const alreadyMarked = Boolean(
        existingSnapshot &&
          (existingSnapshot.status === 'Hadir' || existingSnapshot.status === 'Terlambat')
      );

      if (alreadyMarked && existingSnapshot) {
        return {
          status: existingSnapshot.status as 'Hadir' | 'Terlambat',
          time: existingSnapshot.waktu_masuk || nowTime,
          alreadyMarked: true,
        };
      }

      setRecords((prev) => {
        const idx = prev.findIndex(
          (r) =>
            (r.student_id && r.student_id === student.id) ||
            r.nama_siswa.trim().toLowerCase() === student.nama_lengkap.trim().toLowerCase()
        );
        const autoNote = detail ? `${method}: ${detail}` : `Absen via ${method}`;
        if (idx >= 0) {
          return prev.map((item, i) =>
            i === idx
              ? {
                  ...item,
                  status: computedStatus,
                  waktu_masuk: nowTime,
                  metode_absensi: method as AttendanceMethod,
                  keterangan: item.keterangan?.trim() ? item.keterangan : autoNote,
                }
              : item
          );
        }
        const newRow: StudentAttendanceEntry = {
          student_id: student.id,
          nis: student.nis ?? '',
          nisn: student.nisn ?? '',
          nama_siswa: student.nama_lengkap,
          jenis_kelamin: student.jenis_kelamin,
          status: computedStatus,
          waktu_masuk: nowTime,
          keterangan: autoNote,
          metode_absensi: method as AttendanceMethod,
        };
        return [...prev, newRow].sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, 'id'));
      });

      return { status: computedStatus, time: nowTime, alreadyMarked: false };
    },
    [cutoffTime]
  );

  const handleSaveFaceDescriptor = async (student: Student, descriptor: number[]) => {
    if (!user) return;
    const updated = await studentService.updateBiometric(user.uid, student.id, {
      face_descriptor: descriptor,
      face_enrolled_at: new Date().toISOString(),
    });
    setAllStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    showToast({
      variant: 'success',
      title: `Wajah ${student.nama_lengkap} berhasil didaftarkan`,
    });
  };

  const handleRemoveFaceDescriptor = async (student: Student) => {
    if (!user) return;
    try {
      const updated = await studentService.updateBiometric(user.uid, student.id, {
        face_descriptor: null,
        face_enrolled_at: null,
      });
      setAllStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      showToast({
        variant: 'info',
        title: `Profil wajah ${student.nama_lengkap} dihapus`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus profil wajah',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    }
  };

  const handleUpdateBarcodeCode = async (student: Student, nextCode: string | null) => {
    if (!user) return;
    const updated = await studentService.updateBiometric(user.uid, student.id, {
      barcode_code: nextCode,
    });
    setAllStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    setBarcodeCardStudent(updated);
  };

  const filteredBiometricStudents = useMemo(() => {
    const q = biometricSearch.trim().toLowerCase();
    return allStudents
      .filter((s) => {
        if (biometricClassFilter && s.class_id !== biometricClassFilter) return false;
        if (!q) return true;
        const code = getStudentBarcodeValue(s).toLowerCase();
        return (
          s.nama_lengkap.toLowerCase().includes(q) ||
          (s.nis ?? '').toLowerCase().includes(q) ||
          (s.nisn ?? '').toLowerCase().includes(q) ||
          code.includes(q)
        );
      })
      .sort((a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, 'id'));
  }, [allStudents, biometricClassFilter, biometricSearch]);

  const enrolledFaceTotal = useMemo(
    () =>
      filteredBiometricStudents.filter(
        (s) => Array.isArray(s.face_descriptor) && s.face_descriptor.length === 128
      ).length,
    [filteredBiometricStudents]
  );

  const handlePrintBulkCards = async () => {
    if (filteredBiometricStudents.length === 0) {
      showToast({ variant: 'error', title: 'Belum ada siswa pada filter ini untuk dicetak' });
      return;
    }
    setPrintingCards(true);
    try {
      const activeMadrasah =
        madrasahs.find((m) => m.id === madrasahId) ?? madrasahs[0];
      const mName = activeMadrasah?.nama_madrasah || 'MADRASAH IBTIDAIYAH';

      const cardEntries = await Promise.all(
        filteredBiometricStudents.map(async (st) => {
          const code = getStudentBarcodeValue(st);
          const qrUrl = await generateQrDataUrl(code, 200);
          const barcodeUrl = generateLinearBarcodeDataUrl(code);
          const cls = st.class_id ? classMap.get(st.class_id) : undefined;
          const clsLabel = cls ? formatClassLabel(cls, 'paren') : 'Siswa Aktif';
          const nisLabel = st.nis
            ? `NIS: ${st.nis}`
            : st.nisn
            ? `NISN: ${st.nisn}`
            : 'Peserta Didik';

          const cardItem: AttendanceCardExportItem = {
            madrasahName: mName,
            studentName: st.nama_lengkap,
            classLabel: clsLabel,
            nisLabel,
            code,
            qrDataUrl: qrUrl,
            barcodeDataUrl: barcodeUrl,
          };

          const cardHtml = `
            <div style="border:1.5px solid #0f764a;border-radius:10px;overflow:hidden;break-inside:avoid;page-break-inside:avoid;background:#ffffff;display:flex;flex-direction:column;justify-content:space-between;">
              <div style="background:#ecfdf5;border-bottom:1px solid #a7f3d0;padding:8px 10px;text-align:center;">
                <div style="font-size:8.5pt;font-weight:700;color:#0f764a;line-height:1.25;">${escapeHtml(mName.toUpperCase())}</div>
                <div style="font-size:6.8pt;font-weight:700;color:#475569;letter-spacing:0.4px;margin-top:2px;">KARTU ABSENSI PESERTA DIDIK</div>
              </div>
              <div style="padding:12px 10px 8px;display:flex;flex-direction:column;align-items:center;text-align:center;">
                <img src="${qrUrl}" alt="QR" style="width:94px;height:94px;border:1px solid #cbd5e1;padding:3px;border-radius:8px;background:#ffffff;" />
                <div style="font-size:9.5pt;font-weight:700;color:#0f172a;margin-top:8px;line-height:1.25;">${escapeHtml(st.nama_lengkap)}</div>
                <div style="font-size:7.8pt;color:#334155;margin-top:3px;">${escapeHtml(clsLabel)}</div>
                <div style="font-size:7.2pt;color:#64748b;margin-top:2px;">${escapeHtml(nisLabel)}</div>
                <div style="font-size:8pt;font-family:monospace;font-weight:700;color:#0f764a;margin-top:4px;">${escapeHtml(code)}</div>
              </div>
              ${
                barcodeUrl
                  ? `<div style="margin:0 10px 10px;padding-top:6px;border-top:1px dashed #cbd5e1;text-align:center;"><img src="${barcodeUrl}" alt="Barcode" style="max-height:42px;max-width:100%;" /></div>`
                  : `<div style="margin:0 10px 10px;padding-top:6px;border-top:1px dashed #cbd5e1;text-align:center;font-family:monospace;font-size:8pt;font-weight:700;">${escapeHtml(code)}</div>`
              }
            </div>
          `;

          return { cardItem, cardHtml };
        })
      );

      const gridHtml = `
        <p style="font-size:9.5pt;color:#475569;margin-bottom:12px;">
          Gunting kartu absensi potret berikut dan laminating untuk digunakan pada pemindai QR/Barcode di ruang kelas atau gerbang madrasah.
        </p>
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;">
          ${cardEntries.map((entry) => entry.cardHtml).join('')}
        </div>
      `;

      const cls = biometricClassFilter ? classMap.get(biometricClassFilter) : undefined;
      setPrintState({
        open: true,
        title: 'Kartu Absensi Barcode & QR Peserta Didik',
        subtitle: cls
          ? `${formatClassLabel(cls, 'paren')} · ${filteredBiometricStudents.length} kartu`
          : `Seluruh Kelas Aktif · ${filteredBiometricStudents.length} kartu`,
        htmlBody: gridHtml,
        attendanceCards: cardEntries.map((entry) => entry.cardItem),
        defaultIncludeKop: false,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyiapkan kartu barcode',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setPrintingCards(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await attendanceService.remove(deleteTarget.id);
      setSessions((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (editingSessionId === deleteTarget.id) {
        setEditingSessionId(null);
      }
      setDeleteTarget(null);
      showToast({ variant: 'success', title: 'Riwayat presensi dihapus' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus riwayat presensi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <LoadingState rows={6} />;
  }

  if (error) {
    return <ErrorState message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6 min-w-0">
      {/* Header Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0f764a] dark:text-emerald-400">
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>Kehadiran Peserta Didik MI</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Absensi Siswa
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Catat presensi harian maupun per mata pelajaran, pantau rekap matriks bulanan 1–31,
              identifikasi siswa perlu pembinaan, dan ekspor ke Excel, PDF, Word, atau Arsip Dokumen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('input')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'input'
                  ? 'border-[#0f764a] dark:border-emerald-500 bg-[#0f764a] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              <ListChecks className="h-4 w-4 shrink-0" />
              <span>Presensi Harian / Sesi</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('biometric')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'biometric'
                  ? 'border-[#0f764a] dark:border-emerald-500 bg-[#0f764a] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              <ScanFace className="h-4 w-4 shrink-0" />
              <span>Wajah &amp; Kartu Barcode</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recap')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'recap'
                  ? 'border-[#0f764a] dark:border-emerald-500 bg-[#0f764a] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              <CalendarCheck2 className="h-4 w-4 shrink-0" />
              <span>Rekap &amp; Matriks</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'history'
                  ? 'border-[#0f764a] dark:border-emerald-500 bg-[#0f764a] text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              }`}
            >
              <History className="h-4 w-4 shrink-0" />
              <span>Riwayat &amp; Detail Siswa</span>
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: INPUT PRESENSI HARIAN / SESI */}
      {activeTab === 'input' && (
        <>
          {/* Session Identity & Controls */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Identitas Sesi Presensi
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingSessionId ? (
                    <span className="font-medium text-[#0f764a] dark:text-emerald-400">
                      Menampilkan sesi tersimpan untuk tanggal dan kelas terpilih — perubahan akan
                      memperbarui sesi ini.
                    </span>
                  ) : (
                    'Sesi baru — pilih tanggal, kelas, dan jenis presensi lalu simpan kehadiran.'
                  )}
                </p>
              </div>
              {editingSessionId && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleResetToNewSession}
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Reset Baris
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Tanggal Presensi"
                type="date"
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value)}
              />

              <Select
                label="Kelas / Rombel"
                value={classId}
                onChange={(e) => setClassId(e.target.value)}
                options={[
                  { value: '', label: 'Semua Siswa Aktif' },
                  ...classes.map((c) => ({
                    value: c.id,
                    label: formatClassLabel(c, 'paren'),
                  })),
                ]}
              />

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Jenis Presensi
                </label>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-1">
                  {(['Harian', 'Mata Pelajaran'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setJenisPresensi(mode)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        jenisPresensi === mode
                          ? 'bg-[#0f764a] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {jenisPresensi === 'Mata Pelajaran' && (
                <>
                  <Select
                    label="Mata Pelajaran"
                    value={subjectId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      lastSyncedContextSubjectRef.current = nextId;
                      setSubjectId(nextId);
                      if (nextId) {
                        setActiveSubject(nextId);
                      }
                    }}
                    options={[
                      { value: '', label: 'Pilih Mata Pelajaran...' },
                      ...subjects.map((s) => ({
                        value: s.id,
                        label: s.nama_mapel,
                      })),
                    ]}
                  />
                  <Input
                    label="Pertemuan Ke-"
                    type="number"
                    min={1}
                    max={99}
                    value={pertemuanKe}
                    onChange={(e) => setPertemuanKe(e.target.value)}
                  />
                  <Input
                    label="Materi / Topik Pembelajaran"
                    placeholder="Misal: Pecahan Senilai / Akhlak Terpuji"
                    value={materiPembelajaran}
                    onChange={(e) => setMateriPembelajaran(e.target.value)}
                  />
                </>
              )}

              <Select
                label="Guru / Wali Kelas"
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
                options={[
                  { value: '', label: 'Pilih Guru...' },
                  ...teachers.map((t) => ({
                    value: t.id,
                    label: t.nama_lengkap,
                  })),
                ]}
              />

              <Select
                label="Tahun Pelajaran"
                value={academicYearId}
                onChange={(e) => setAcademicYearId(e.target.value)}
                options={[
                  { value: '', label: 'Pilih Tahun Pelajaran...' },
                  ...years.map((y) => ({
                    value: y.id,
                    label: `${y.tahun_pelajaran} (${y.semester})`,
                  })),
                ]}
              />

              <div className={jenisPresensi === 'Mata Pelajaran' ? 'sm:col-span-2 lg:col-span-3' : 'sm:col-span-2'}>
                <Input
                  label="Catatan Sesi (Opsional)"
                  placeholder="Misal: Upacara bendera pagi, kegiatan pesantren kilat, dll."
                  value={catatanSesi}
                  onChange={(e) => setCatatanSesi(e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Live Summary Strip */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Siswa</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {records.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Kehadiran {editorPercentage}%
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-[#0f764a] dark:text-emerald-400">Hadir (H)</div>
              <div className="mt-1 text-2xl font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                {editorCounts.total_hadir}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Tepat waktu</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-amber-700 dark:text-amber-400">Terlambat (T)</div>
              <div className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                {editorCounts.total_terlambat}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Masuk terlambat</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-sky-700 dark:text-sky-400">Sakit (S)</div>
              <div className="mt-1 text-2xl font-bold text-sky-700 dark:text-sky-400 tabular-nums">
                {editorCounts.total_sakit}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Keterangan sakit</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-indigo-700 dark:text-indigo-400">Izin (I)</div>
              <div className="mt-1 text-2xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
                {editorCounts.total_izin}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Izin resmi</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
              <div className="text-xs font-medium text-red-700 dark:text-red-400">Alpa (A)</div>
              <div className="mt-1 text-2xl font-bold text-red-700 dark:text-red-400 tabular-nums">
                {editorCounts.total_alpa}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Belum absen / Alpa</div>
            </div>
          </section>

          {/* Student Attendance Input Table */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div className="relative w-full xl:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="Cari nama siswa atau NIS..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-[#0f764a]/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    handleImportSessionExcel(f);
                    e.target.value = '';
                  }}
                />
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => handleOpenScanner('face')}
                  icon={<ScanFace className="h-3.5 w-3.5" />}
                >
                  Scan Wajah
                </Button>
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => handleOpenScanner('barcode')}
                  icon={<QrCode className="h-3.5 w-3.5" />}
                >
                  Scan Barcode / QR
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleLoadRoster}
                  icon={<UsersRound className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Muat Roster Kelas
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleMarkAllHadir}
                  icon={<CheckCheck className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Tandai Semua Hadir
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleMarkAllAlpa}
                  icon={<UserMinus className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />}
                >
                  Tandai Semua Alpa
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setManualModalOpen(true)}
                  icon={<UserPlus className="h-3.5 w-3.5" />}
                >
                  Tambah Siswa
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={importing}
                  onClick={() => fileInputRef.current?.click()}
                  icon={<Upload className="h-3.5 w-3.5" />}
                >
                  Impor Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportSessionExcel}
                  icon={<FileSpreadsheet className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Ekspor Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleBulkSendWaAbsent}
                  icon={<MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                >
                  Kirim WA Tidak Hadir
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => buildSessionPrintPreview()}
                  icon={<Printer className="h-3.5 w-3.5" />}
                >
                  Cetak / PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={archiving}
                  onClick={handleArchiveSession}
                  icon={<Archive className="h-3.5 w-3.5 text-[#a87b1b] dark:text-amber-400" />}
                >
                  Arsipkan
                </Button>
                <Button
                  size="sm"
                  loading={saving}
                  onClick={handleSaveSession}
                  icon={<Save className="h-3.5 w-3.5" />}
                >
                  {editingSessionId ? 'Perbarui Presensi' : 'Simpan Presensi'}
                </Button>
              </div>
            </div>

            {records.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={<UsersRound className="h-6 w-6" />}
                  title="Belum ada siswa pada daftar presensi ini"
                  description="Pastikan kelas memiliki siswa aktif di menu Daftar Siswa, atau muat roster / tambah baris secara manual."
                  action={
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleLoadRoster}
                        icon={<UsersRound className="h-4 w-4" />}
                      >
                        Muat Roster Kelas
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setManualModalOpen(true)}
                        icon={<Plus className="h-4 w-4" />}
                      >
                        Tambah Siswa Manual
                      </Button>
                    </div>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="border-b border-amber-200/70 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 px-5 py-2 text-xs text-amber-900 dark:text-amber-200">
                  Siswa yang belum diabsen otomatis berada pada posisi <strong>Alpa</strong> hingga dicatat melalui input manual, <strong>Scan Barcode / QR</strong>, atau <strong>Scan Wajah</strong>.
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">No</th>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-4 py-3 w-14 text-center">L/P</th>
                      <th className="px-4 py-3 min-w-[290px]">Status Kehadiran</th>
                      <th className="px-4 py-3 w-28">Jam Masuk</th>
                      <th className="px-4 py-3 min-w-[200px]">Keterangan / Catatan</th>
                      <th className="px-4 py-3 w-14 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredEditorRows.map(({ entry, idx }, visibleIdx) => (
                      <tr key={`${entry.student_id ?? 'm'}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                        <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {visibleIdx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{entry.nama_siswa}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {entry.nis ? `NIS ${entry.nis}` : 'Tanpa NIS'}
                            {entry.nisn ? ` · NISN ${entry.nisn}` : ''}
                            {entry.metode_absensi && entry.metode_absensi !== 'Manual'
                              ? ` · Via ${entry.metode_absensi}`
                              : entry.status === 'Alpa' && !entry.metode_absensi
                                ? ' · Belum diabsen'
                                : ''}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-medium text-slate-700 dark:text-slate-300">
                          {entry.jenis_kelamin}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1">
                            {STATUS_OPTIONS.map((opt) => {
                              const selected = entry.status === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => handleUpdateRecord(idx, { status: opt.value })}
                                  className={`rounded-md border px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    selected
                                      ? opt.activeClass
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {opt.value}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="time"
                            aria-label={`Jam masuk ${entry.nama_siswa}`}
                            value={entry.waktu_masuk}
                            disabled={
                              entry.status === 'Sakit' ||
                              entry.status === 'Izin' ||
                              entry.status === 'Alpa'
                            }
                            onChange={(e) =>
                              handleUpdateRecord(idx, { waktu_masuk: e.target.value })
                            }
                            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-100 tabular-nums disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            aria-label={`Keterangan ${entry.nama_siswa}`}
                            placeholder="Misal: surat dokter, izin keluarga..."
                            value={entry.keterangan}
                            onChange={(e) =>
                              handleUpdateRecord(idx, { keterangan: e.target.value })
                            }
                            className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                          />
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="flex items-center justify-center gap-1">
                            {(entry.status === 'Sakit' || entry.status === 'Izin' || entry.status === 'Alpa') && (
                              <button
                                type="button"
                                onClick={() => handleSendWaAbsent(entry)}
                                title={`Kirim WA ke orang tua ${entry.nama_siswa}`}
                                className="rounded-md p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                              >
                                <MessageSquare className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveRecord(idx)}
                              aria-label={`Hapus baris ${entry.nama_siswa}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 2: PENDAFTARAN WAJAH & KARTU BARCODE */}
      {activeTab === 'biometric' && (
        <>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Pendaftaran Wajah &amp; Manajemen Kartu Barcode / QR Siswa
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Daftarkan profil wajah siswa untuk absensi kamera otomatis atau cetak kartu
                  Barcode &amp; QR untuk pemindaian cepat.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => handleOpenScanner('face')}
                  icon={<ScanFace className="h-3.5 w-3.5" />}
                >
                  Buka Scan Wajah
                </Button>
                <Button
                  size="sm"
                  variant="gold"
                  onClick={() => handleOpenScanner('barcode')}
                  icon={<QrCode className="h-3.5 w-3.5" />}
                >
                  Buka Scan Barcode
                </Button>
                <Button
                  size="sm"
                  loading={printingCards}
                  onClick={handlePrintBulkCards}
                  icon={<IdCard className="h-3.5 w-3.5" />}
                >
                  Cetak Semua Kartu ({filteredBiometricStudents.length})
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Cari Peserta Didik
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={biometricSearch}
                    onChange={(e) => setBiometricSearch(e.target.value)}
                    placeholder="Nama, NIS, atau kode barcode..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>
              </div>

              <Select
                label="Filter Kelas / Rombel"
                value={biometricClassFilter}
                onChange={(e) => setBiometricClassFilter(e.target.value)}
                options={[
                  { value: '', label: 'Semua Kelas Aktif' },
                  ...classes.map((c) => ({
                    value: c.id,
                    label: formatClassLabel(c, 'paren'),
                  })),
                ]}
              />

              <Input
                label="Batas Jam Tepat Waktu (Scan)"
                type="time"
                value={cutoffTime}
                onChange={(e) => setCutoffTime(e.target.value)}
              />

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Wajah Terdaftar</div>
                  <div className="text-base font-bold text-[#0f764a] dark:text-emerald-400">
                    {enrolledFaceTotal} / {filteredBiometricStudents.length} siswa
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Kartu Barcode</div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {filteredBiometricStudents.length} siap
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredBiometricStudents.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={<UsersRound className="h-6 w-6" />}
                  title="Belum ada peserta didik aktif"
                  description="Tambahkan data siswa terlebih dahulu melalui menu Daftar Siswa."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">No</th>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-4 py-3">Kelas</th>
                      <th className="px-4 py-3">Kode Barcode / QR</th>
                      <th className="px-4 py-3">Profil Wajah</th>
                      <th className="px-4 py-3 text-right">Pengaturan Wajah &amp; Kartu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredBiometricStudents.map((st, idx) => {
                      const cls = st.class_id ? classMap.get(st.class_id) : undefined;
                      const barcodeVal = getStudentBarcodeValue(st);
                      const hasFace =
                        Array.isArray(st.face_descriptor) && st.face_descriptor.length === 128;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                          <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{st.nama_lengkap}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {st.nis ? `NIS ${st.nis}` : 'Tanpa NIS'}
                              {st.nisn ? ` · NISN ${st.nisn}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                            {cls ? formatClassLabel(cls, 'paren') : 'Belum diatur'}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                            {barcodeVal}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {hasFace ? (
                              <span className="font-semibold text-[#0f764a] dark:text-emerald-400">
                                Terdaftar
                                {st.face_enrolled_at
                                  ? ` · ${formatDateId(st.face_enrolled_at.slice(0, 10))}`
                                  : ''}
                              </span>
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400">Belum didaftarkan</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant={hasFace ? 'outline' : 'primary'}
                                onClick={() => setEnrollStudent(st)}
                                icon={<Camera className="h-3.5 w-3.5" />}
                              >
                                {hasFace ? 'Perbarui Wajah' : 'Daftarkan Wajah'}
                              </Button>
                              {hasFace && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFaceDescriptor(st)}
                                  title="Hapus profil wajah"
                                  aria-label={`Hapus profil wajah ${st.nama_lengkap}`}
                                  className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-500 dark:text-slate-400 hover:border-red-200 dark:hover:border-red-800/70 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setBarcodeCardStudent(st)}
                                icon={<QrCode className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                              >
                                Kartu &amp; Barcode
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 3: REKAP BULANAN & MATRIKS */}
      {activeTab === 'recap' && (
        <>
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Mode Periode
                </label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-1">
                  {(
                    [
                      { id: 'month', label: 'Bulan' },
                      { id: 'range', label: 'Rentang' },
                      { id: 'all', label: 'Semua' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRecapPeriodMode(m.id)}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        recapPeriodMode === m.id
                          ? 'bg-[#0f764a] text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {recapPeriodMode === 'month' && (
                <Input
                  label="Pilih Bulan"
                  type="month"
                  value={recapMonth}
                  onChange={(e) => setRecapMonth(e.target.value)}
                />
              )}

              {recapPeriodMode === 'range' && (
                <>
                  <Input
                    label="Dari Tanggal"
                    type="date"
                    value={recapFrom}
                    onChange={(e) => setRecapFrom(e.target.value)}
                  />
                  <Input
                    label="Sampai Tanggal"
                    type="date"
                    value={recapTo}
                    onChange={(e) => setRecapTo(e.target.value)}
                  />
                </>
              )}

              <Select
                label="Kelas / Rombel"
                value={recapClassId}
                onChange={(e) => setRecapClassId(e.target.value)}
                options={[
                  { value: '', label: 'Semua Kelas' },
                  ...classes.map((c) => ({
                    value: c.id,
                    label: formatClassLabel(c, 'paren'),
                  })),
                ]}
              />

              <Select
                label="Jenis Presensi"
                value={recapTypeFilter}
                onChange={(e) =>
                  setRecapTypeFilter(e.target.value as 'Semua' | AttendanceSessionType)
                }
                options={[
                  { value: 'Semua', label: 'Semua (Harian & Mapel)' },
                  { value: 'Harian', label: 'Harian Saja' },
                  { value: 'Mata Pelajaran', label: 'Mata Pelajaran Saja' },
                ]}
              />

              <Select
                label="Mata Pelajaran"
                value={recapSubjectId}
                onChange={(e) => setRecapSubjectId(e.target.value)}
                options={[
                  { value: '', label: 'Semua Mata Pelajaran' },
                  ...subjects.map((s) => ({
                    value: s.id,
                    label: s.nama_mapel,
                  })),
                ]}
              />
            </div>

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={recapSearch}
                    onChange={(e) => setRecapSearch(e.target.value)}
                    placeholder="Cari nama atau NIS..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-1.5 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyNeedsFollowUp((v) => !v)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    onlyNeedsFollowUp
                      ? 'border-red-600 bg-red-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                  }`}
                >
                  Perlu Pembinaan ({needsFollowUpCount})
                </button>

                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-0.5">
                  <button
                    type="button"
                    onClick={() => setRecapViewMode('summary')}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      recapViewMode === 'summary'
                        ? 'bg-[#0f764a] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    Ringkasan
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecapViewMode('matrix')}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      recapViewMode === 'matrix'
                        ? 'bg-[#0f764a] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    Matriks Tanggal 1–31
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportRecapExcel}
                  icon={<Download className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Ekspor Matriks Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  loading={archiving}
                  onClick={handleArchiveRecap}
                  icon={<Archive className="h-3.5 w-3.5 text-[#a87b1b] dark:text-amber-400" />}
                >
                  Arsipkan Rekap
                </Button>
                <Button
                  size="sm"
                  onClick={handlePrintRecap}
                  icon={<Printer className="h-3.5 w-3.5" />}
                >
                  Cetak Rekap / PDF
                </Button>
              </div>
            </div>
          </section>

          {/* Recap KPI Cards */}
          <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Sesi Tercatat</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {recapSessions.length}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{recapPeriodLabel}</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Peserta Didik</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {filteredRecapRows.length}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Dalam daftar rekap</div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs font-medium text-[#0f764a] dark:text-emerald-400">Rata-rata Kehadiran</div>
              <div className="mt-1 text-2xl font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                {recapData.totals.persentase}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                H:{recapData.totals.hadir} · T:{recapData.totals.terlambat} · S:
                {recapData.totals.sakit} · I:{recapData.totals.izin} · A:{recapData.totals.alpa}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="text-xs font-medium text-red-700 dark:text-red-400">Perlu Pembinaan</div>
              <div className="mt-1 text-2xl font-bold text-red-700 dark:text-red-400 tabular-nums">
                {needsFollowUpCount}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Alpa ≥ 3 atau hadir &lt; 80%</div>
            </div>
          </section>

          {/* Recap Table */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {filteredRecapRows.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  icon={<CalendarCheck2 className="h-6 w-6" />}
                  title="Belum ada data rekap untuk filter ini"
                  description="Catat presensi pada tab Presensi Harian / Sesi terlebih dahulu, atau ubah filter bulan dan kelas."
                />
              </div>
            ) : recapViewMode === 'summary' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">No</th>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-4 py-3 w-12 text-center">L/P</th>
                      <th className="px-3 py-3 text-center text-[#0f764a] dark:text-emerald-400">H</th>
                      <th className="px-3 py-3 text-center text-amber-700 dark:text-amber-400">T</th>
                      <th className="px-3 py-3 text-center text-sky-700 dark:text-sky-400">S</th>
                      <th className="px-3 py-3 text-center text-indigo-700 dark:text-indigo-400">I</th>
                      <th className="px-3 py-3 text-center text-red-700 dark:text-red-400">A</th>
                      <th className="px-4 py-3 text-center">Sesi</th>
                      <th className="px-4 py-3 min-w-[140px]">Kehadiran</th>
                      <th className="px-4 py-3">Status Pembinaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecapRows.map((row, idx) => (
                      <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                        <td className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{row.nama_siswa}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {row.nis || row.nisn || 'Tanpa NIS'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center text-xs text-slate-700 dark:text-slate-300">
                          {row.jenis_kelamin}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                          {row.hadir}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                          {row.terlambat}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                          {row.sakit}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                          {row.izin}
                        </td>
                        <td className="px-3 py-3 text-center font-semibold text-red-700 dark:text-red-400 tabular-nums">
                          {row.alpa}
                        </td>
                        <td className="px-4 py-3 text-center text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          {row.totalSesi}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  row.persentase >= 80 ? 'bg-[#0f764a]' : 'bg-red-600'
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, row.persentase))}%` }}
                              />
                            </div>
                            <span className="w-10 text-right text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
                              {row.persentase}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {row.totalSesi === 0 ? (
                            <span className="text-slate-400">Belum ada sesi</span>
                          ) : row.perluPembinaan ? (
                            <span className="font-semibold text-red-700 dark:text-red-400">Perlu Pembinaan</span>
                          ) : (
                            <span className="font-semibold text-[#0f764a] dark:text-emerald-400">Baik</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2.5 w-10 text-center">No</th>
                      <th className="px-3 py-2.5 min-w-[180px] sticky left-0 bg-slate-50 dark:bg-slate-800/70 z-10 border-r border-slate-200 dark:border-slate-800">
                        Nama Siswa
                      </th>
                      {(recapData.recordedDays.length > 0
                        ? recapData.recordedDays
                        : Array.from({ length: 31 }, (_, i) => i + 1)
                      ).map((day) => (
                        <th key={day} className="px-2 py-2.5 text-center tabular-nums min-w-[30px]">
                          {day}
                        </th>
                      ))}
                      <th className="px-2.5 py-2.5 text-center text-[#0f764a] dark:text-emerald-400">H</th>
                      <th className="px-2.5 py-2.5 text-center text-amber-700 dark:text-amber-400">T</th>
                      <th className="px-2.5 py-2.5 text-center text-sky-700 dark:text-sky-400">S</th>
                      <th className="px-2.5 py-2.5 text-center text-indigo-700 dark:text-indigo-400">I</th>
                      <th className="px-2.5 py-2.5 text-center text-red-700 dark:text-red-400">A</th>
                      <th className="px-3 py-2.5 text-center">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRecapRows.map((row, idx) => {
                      const days =
                        recapData.recordedDays.length > 0
                          ? recapData.recordedDays
                          : Array.from({ length: 31 }, (_, i) => i + 1);
                      return (
                        <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                          <td className="px-3 py-2.5 text-center text-slate-500 dark:text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-slate-100 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-100 dark:border-slate-800">
                            {row.nama_siswa}
                          </td>
                          {days.map((day) => {
                            const st = row.byDay[day];
                            return (
                              <td
                                key={day}
                                title={st ? `${row.nama_siswa} — Tgl ${day}: ${st}` : 'Belum tercatat'}
                                className={`px-2 py-2.5 text-center font-bold tabular-nums ${
                                  st ? statusTextColor(st) : 'text-slate-300 dark:text-slate-600'
                                }`}
                              >
                                {st ? statusShortCode(st) : '·'}
                              </td>
                            );
                          })}
                          <td className="px-2.5 py-2.5 text-center font-semibold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                            {row.hadir}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                            {row.terlambat}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
                            {row.sakit}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-indigo-700 dark:text-indigo-400 tabular-nums">
                            {row.izin}
                          </td>
                          <td className="px-2.5 py-2.5 text-center font-semibold text-red-700 dark:text-red-400 tabular-nums">
                            {row.alpa}
                          </td>
                          <td className="px-3 py-2.5 text-center font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {row.persentase}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* TAB 3: RIWAYAT SESI & DETAIL PER SISWA */}
      {activeTab === 'history' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Saved Sessions List */}
          <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Riwayat Sesi Presensi Tersimpan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Buka sesi untuk menyunting status kehadiran, mencetak, atau menghapus catatan.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Cari tanggal, kelas, mapel, catatan..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>
                <Select
                  value={historyClassId}
                  onChange={(e) => setHistoryClassId(e.target.value)}
                  options={[
                    { value: '', label: 'Semua Kelas' },
                    ...classes.map((c) => ({
                      value: c.id,
                      label: formatClassLabel(c, 'paren'),
                    })),
                  ]}
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredHistorySessions.length === 0 ? (
                <div className="p-8">
                  <EmptyState
                    icon={<History className="h-6 w-6" />}
                    title="Belum ada riwayat sesi presensi"
                    description="Simpan presensi harian atau per mata pelajaran pada tab pertama agar muncul di riwayat ini."
                  />
                </div>
              ) : (
                filteredHistorySessions.map((sess) => {
                  const cls = sess.class_id ? classMap.get(sess.class_id) : undefined;
                  const subj = sess.subject_id ? subjectMap.get(sess.subject_id) : undefined;
                  const total = sess.records?.length ?? 0;
                  const pct =
                    total > 0
                      ? Math.round(((sess.total_hadir + sess.total_terlambat) / total) * 100)
                      : 0;
                  return (
                    <div
                      key={sess.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/60"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                          <span className="tabular-nums">{formatDateId(sess.tanggal)}</span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span>
                            {cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                            ·
                          </span>
                          <span className="text-[#0f764a] dark:text-emerald-400">
                            {sess.jenis_presensi === 'Mata Pelajaran' && subj
                              ? subj.nama_mapel
                              : 'Presensi Harian'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <span>{total} siswa ({pct}% hadir)</span>
                          <span className="text-[#0f764a] dark:text-emerald-400">H: {sess.total_hadir}</span>
                          <span className="text-amber-700 dark:text-amber-400">T: {sess.total_terlambat}</span>
                          <span className="text-sky-700 dark:text-sky-400">S: {sess.total_sakit}</span>
                          <span className="text-indigo-700 dark:text-indigo-400">I: {sess.total_izin}</span>
                          <span className="text-red-700 dark:text-red-400">A: {sess.total_alpa}</span>
                        </div>
                        {(sess.materi_pembelajaran || sess.catatan_sesi) && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                            {sess.materi_pembelajaran || sess.catatan_sesi}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenSessionInEditor(sess)}
                        >
                          Buka
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => buildSessionPrintPreview(sess)}
                          icon={<Printer className="h-3.5 w-3.5" />}
                        >
                          Cetak
                        </Button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sess)}
                          aria-label={`Hapus sesi ${sess.tanggal}`}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 p-2 text-slate-500 dark:text-slate-400 hover:border-red-200 dark:hover:border-red-800/70 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Right: Individual Student Timeline */}
          <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-4 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Log Kehadiran per Siswa
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pantau riwayat kehadiran individu siswa beserta catatan alasan ketidakhadiran.
                </p>
              </div>
              <Select
                label="Pilih Peserta Didik"
                value={selectedStudentKey}
                onChange={(e) => setSelectedStudentKey(e.target.value)}
                options={[
                  { value: '', label: 'Pilih siswa...' },
                  ...selectableStudents.map((st) => ({
                    value: st.key,
                    label: st.nis ? `${st.label} — NIS ${st.nis}` : st.label,
                  })),
                ]}
              />

              {selectedStudentKey && (
                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 text-xs tabular-nums">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Kehadiran</div>
                    <div className="font-bold text-[#0f764a] dark:text-emerald-400 text-base">
                      {studentTimelineStats.pct}%
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Hadir / Telat</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {studentTimelineStats.h} H · {studentTimelineStats.t} T
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">S / I / A</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {studentTimelineStats.s} S · {studentTimelineStats.i} I ·{' '}
                      <span className={studentTimelineStats.a >= 3 ? 'text-red-700 dark:text-red-400 font-bold' : ''}>
                        {studentTimelineStats.a} A
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {studentTimeline.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  Belum ada catatan kehadiran untuk peserta didik yang dipilih.
                </div>
              ) : (
                studentTimeline.map((item) => (
                  <div key={`${item.sessionId}-${item.tanggal}`} className="px-5 py-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatDateId(item.tanggal)}
                      </span>
                      <span className={`text-xs font-bold ${statusTextColor(item.status)}`}>
                        {item.status}
                        {item.waktu_masuk ? ` · ${item.waktu_masuk}` : ''}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {item.subjectLabel} · {item.classLabel}
                    </div>
                    {item.keterangan && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">Catatan: {item.keterangan}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* Manual Add Student Modal */}
      <Modal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Tambah Siswa ke Sesi Presensi"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddManualStudent} className="space-y-4">
          <Input
            label="Nama Lengkap Siswa"
            required
            placeholder="Misal: Ahmad Fauzan"
            value={manualName}
            onChange={(e) => setManualName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="NIS (Opsional)"
              placeholder="2026001"
              value={manualNis}
              onChange={(e) => setManualNis(e.target.value)}
            />
            <Select
              label="Jenis Kelamin"
              value={manualGender}
              onChange={(e) => setManualGender(e.target.value as StudentGender)}
              options={[
                { value: 'L', label: 'Laki-laki (L)' },
                { value: 'P', label: 'Perempuan (P)' },
              ]}
            />
          </div>
          <Select
            label="Status Awal"
            value={manualStatus}
            onChange={(e) => setManualStatus(e.target.value as AttendanceStatus)}
            options={STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.value }))}
          />
          <Input
            label="Keterangan (Opsional)"
            placeholder="Misal: Siswa baru / mutasi masuk"
            value={manualNote}
            onChange={(e) => setManualNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setManualModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit">Tambahkan</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Session Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteSession}
        loading={deleting}
        title="Hapus Sesi Presensi?"
        description={
          deleteTarget
            ? `Catatan presensi tanggal ${formatDateId(deleteTarget.tanggal)} akan dihapus permanen dari database.`
            : ''
        }
        confirmLabel="Hapus"
      />

      {/* Print / PDF / Word Preview Modal */}
      <PrintPreviewModal
        open={printState.open}
        onClose={() => setPrintState((prev) => ({ ...prev, open: false }))}
        title={printState.title}
        subtitle={printState.subtitle}
        periodLabel={printState.periodLabel}
        blocks={printState.blocks}
        htmlBody={printState.htmlBody}
        attendanceCards={printState.attendanceCards}
        defaultIncludeKop={printState.defaultIncludeKop}
      />

      {/* Biometric & Barcode Scanner Modal */}
      <AttendanceScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        initialMode={scannerMode}
        students={allStudents}
        records={records}
        cutoffTime={cutoffTime}
        onCutoffTimeChange={setCutoffTime}
        onCheckInStudent={handleBiometricCheckIn}
      />

      {/* Face Enrollment Modal */}
      <FaceEnrollmentModal
        open={Boolean(enrollStudent)}
        onClose={() => setEnrollStudent(null)}
        student={enrollStudent}
        onSaveDescriptor={handleSaveFaceDescriptor}
      />

      {/* Student Barcode / QR Card Modal */}
      <StudentBarcodeCardModal
        open={Boolean(barcodeCardStudent)}
        onClose={() => setBarcodeCardStudent(null)}
        student={barcodeCardStudent}
        madrasahName={
          (madrasahs.find((m) => m.id === madrasahId) ?? madrasahs[0])?.nama_madrasah ||
          'MADRASAH IBTIDAIYAH'
        }
        classLabel={
          barcodeCardStudent?.class_id && classMap.get(barcodeCardStudent.class_id)
            ? formatClassLabel(classMap.get(barcodeCardStudent.class_id)!, 'paren')
            : 'Peserta Didik Aktif'
        }
        onUpdateBarcodeCode={handleUpdateBarcodeCode}
      />
    </div>
  );
}
