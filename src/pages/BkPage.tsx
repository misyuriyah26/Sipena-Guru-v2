import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Archive,
  Award,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  HeartHandshake,
  Home,
  Lock,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  UsersRound,
} from 'lucide-react';
import { escapeHtml, nl2brHtml, PrintPreviewModal } from '../components/ai/PrintPreviewModal';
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
import { bkCaseSchema, bkScheduleSchema } from '../lib/validators';
import { attendanceService } from '../services/attendanceService';
import {
  BK_PRESET_TEMPLATES,
  bkService,
  computeStudentBkProfiles,
  type BkCaseInput,
  type BkScheduleInput,
  type StudentBkProfileSummary,
} from '../services/bkService';
import { studentService } from '../services/studentService';
import type {
  BkBidangType,
  BkCase,
  BkCaseStatus,
  BkJenisEntry,
  BkLayananType,
  BkSchedule,
  BkScheduleStatus,
  BkScheduleType,
  BkUrgency,
  DocumentBlock,
  FaseType,
  SemesterType,
  Student,
  StudentAttendanceSession,
} from '../types/database';
import { extractErrorMessage, formatClassLabel, formatDateId } from '../utils/format';

type BkTab = 'cases' | 'students' | 'schedules' | 'reports';

const JENIS_OPTIONS: Array<{ value: BkJenisEntry; label: string }> = [
  { value: 'Konseling', label: 'Layanan Konseling' },
  { value: 'Pelanggaran', label: 'Pelanggaran / Pembinaan' },
  { value: 'Prestasi_Apresiasi', label: 'Prestasi & Apresiasi' },
];

const LAYANAN_OPTIONS: BkLayananType[] = [
  'Konseling Individu',
  'Konseling Kelompok',
  'Bimbingan Klasikal',
  'Konsultasi Orang Tua',
  'Home Visit',
  'Mediasi',
];

const BIDANG_OPTIONS: BkBidangType[] = [
  'Pribadi',
  'Sosial',
  'Belajar',
  'Kedisiplinan',
  'Keagamaan',
  'Karier',
];

const URGENCY_OPTIONS: BkUrgency[] = ['Ringan', 'Sedang', 'Tinggi / Prioritas'];

const CASE_STATUS_OPTIONS: BkCaseStatus[] = [
  'Terbuka',
  'Dalam Pantauan',
  'Selesai',
  'Rujukan Lanjut',
];

const SCHEDULE_TYPE_OPTIONS: BkScheduleType[] = [
  'Konseling Terjadwal',
  'Panggilan Orang Tua',
  'Home Visit',
  'Bimbingan Klasikal',
];

const SCHEDULE_STATUS_OPTIONS: BkScheduleStatus[] = [
  'Terjadwal',
  'Terlaksana',
  'Ditunda',
  'Dibatalkan',
];

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeWaPhone(phone: string | null | undefined): string {
  if (!phone) return '';
  let digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = `62${digits.slice(1)}`;
  }
  return digits;
}

function openExternalLinkSafe(url: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function formatCaseStatusIndicator(status: BkCaseStatus) {
  switch (status) {
    case 'Selesai':
      return {
        color: 'text-emerald-700 dark:text-emerald-400',
        dot: 'bg-emerald-500',
        label: 'Selesai',
      };
    case 'Dalam Pantauan':
      return {
        color: 'text-amber-700 dark:text-amber-400',
        dot: 'bg-amber-500',
        label: 'Dalam Pantauan',
      };
    case 'Rujukan Lanjut':
      return {
        color: 'text-red-700 dark:text-red-400',
        dot: 'bg-red-500',
        label: 'Rujukan Lanjut',
      };
    case 'Terbuka':
    default:
      return {
        color: 'text-sky-700 dark:text-sky-400',
        dot: 'bg-sky-500',
        label: 'Terbuka',
      };
  }
}

function formatScheduleStatusIndicator(status: BkScheduleStatus) {
  switch (status) {
    case 'Terlaksana':
      return { color: 'text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500' };
    case 'Ditunda':
      return { color: 'text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' };
    case 'Dibatalkan':
      return { color: 'text-slate-500 dark:text-slate-400', dot: 'bg-slate-400' };
    case 'Terjadwal':
    default:
      return { color: 'text-sky-700 dark:text-sky-400', dot: 'bg-sky-500' };
  }
}

function formatJenisLabel(jenis: BkJenisEntry): string {
  if (jenis === 'Prestasi_Apresiasi') return 'Apresiasi';
  return jenis;
}

export function BkPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { loadingMaster, madrasahs, teachers, years, classes, draftContext } =
    useLearningContext();

  const [activeTab, setActiveTab] = useState<BkTab>('cases');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [cases, setCases] = useState<BkCase[]>([]);
  const [schedules, setSchedules] = useState<BkSchedule[]>([]);
  const [attendanceSessions, setAttendanceSessions] = useState<StudentAttendanceSession[]>([]);

  // Global Filters
  const [filterClassId, setFilterClassId] = useState('');
  const [filterSemester, setFilterSemester] = useState<'' | SemesterType>('');
  const [filterAcademicYearId, setFilterAcademicYearId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Tab-specific filters
  const [caseStatusFilter, setCaseStatusFilter] = useState<'Semua' | BkCaseStatus>('Semua');
  const [caseBidangFilter, setCaseBidangFilter] = useState<'Semua' | BkBidangType>('Semua');
  const [caseJenisFilter, setCaseJenisFilter] = useState<'Semua' | BkJenisEntry>('Semua');
  const [onlyNeedsAttention, setOnlyNeedsAttention] = useState(false);
  const [scheduleStatusFilter, setScheduleStatusFilter] = useState<'Semua' | BkScheduleStatus>(
    'Semua'
  );

  // Case Modal State
  const [caseModalOpen, setCaseModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<BkCase | null>(null);
  const [caseSaving, setCaseSaving] = useState(false);
  const [caseForm, setCaseForm] = useState<BkCaseInput>({
    student_id: '',
    class_id: '',
    academic_year_id: '',
    teacher_id: '',
    semester: 'Ganjil',
    tanggal: getTodayIso(),
    jenis_entry: 'Konseling',
    layanan_bk: 'Konseling Individu',
    bidang_masalah: 'Belajar',
    tingkat_urgensi: 'Sedang',
    judul_kasus: '',
    keluhan_deskripsi: '',
    faktor_penyebab: '',
    tindakan_penanganan: '',
    kesepakatan_tindak_lanjut: '',
    poin_perubahan: 0,
    status_kasus: 'Terbuka',
    perlu_panggil_ortu: false,
    rahasia: false,
    tanggal_tindak_lanjut: '',
  });

  // Schedule Modal State
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<BkSchedule | null>(null);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleForm, setScheduleForm] = useState<BkScheduleInput>({
    student_id: '',
    class_id: '',
    academic_year_id: '',
    teacher_id: '',
    jenis_kegiatan: 'Panggilan Orang Tua',
    tanggal: getTodayIso(),
    waktu_mulai: '08:30',
    lokasi: 'Ruang BK Madrasah',
    topik_agenda: '',
    peserta_wali: '',
    status_jadwal: 'Terjadwal',
    catatan_hasil: '',
    nomor_surat: '',
  });

  // Delete & Archive & Print states
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'case' | 'schedule';
    id: string;
    label: string;
  } | null>(null);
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

  // Maps for quick lookup
  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const teacherMap = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const yearMap = useMemo(() => new Map(years.map((y) => [y.id, y])), [years]);

  const activeYear = useMemo(
    () => years.find((y) => y.is_active) ?? years[0] ?? null,
    [years]
  );
  const activeMadrasah = useMemo(
    () =>
      madrasahs.find((m) => m.id === draftContext.madrasah_id) ?? madrasahs[0] ?? null,
    [madrasahs, draftContext.madrasah_id]
  );
  const defaultBkTeacher = useMemo(() => {
    const bkTeacher = teachers.find((t) =>
      t.jabatan.toLowerCase().includes('bk') || t.jabatan.toLowerCase().includes('konselor')
    );
    return (
      bkTeacher ??
      teachers.find((t) => t.id === draftContext.teacher_id) ??
      teachers.find((t) => t.is_primary) ??
      teachers[0] ??
      null
    );
  }, [teachers, draftContext.teacher_id]);

  // Set default year filter only on initial master load if helpful, keep blank for all-time or let user filter
  useEffect(() => {
    if (loadingMaster) return;
    if (!filterAcademicYearId && activeYear?.id) {
      setFilterAcademicYearId(activeYear.id);
    }
  }, [loadingMaster, activeYear?.id, filterAcademicYearId]);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [studentsList, casesList, schedulesList, attList] = await Promise.all([
        studentService.listRaw(user.uid),
        bkService.listCases(),
        bkService.listSchedules(),
        attendanceService.list(),
      ]);
      setStudents(studentsList.filter((s) => s.status_siswa === 'Aktif'));
      setCases(casesList);
      setSchedules(schedulesList);
      setAttendanceSessions(attList);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat data Bimbingan & Konseling.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Scoped datasets matching Global Filters
  const scopedStudents = useMemo(() => {
    return students.filter((s) => {
      if (filterClassId && s.class_id !== filterClassId) return false;
      return true;
    });
  }, [students, filterClassId]);

  const scopedCases = useMemo(() => {
    return cases.filter((c) => {
      const st = studentMap.get(c.student_id);
      const effectiveClassId = c.class_id || st?.class_id || '';
      if (filterClassId && effectiveClassId !== filterClassId) return false;
      if (filterSemester && c.semester !== filterSemester) return false;
      if (
        filterAcademicYearId &&
        c.academic_year_id &&
        c.academic_year_id !== filterAcademicYearId
      ) {
        return false;
      }
      return true;
    });
  }, [cases, studentMap, filterClassId, filterSemester, filterAcademicYearId]);

  const scopedAttendance = useMemo(() => {
    return attendanceSessions.filter((s) => {
      if (filterClassId && s.class_id !== filterClassId) return false;
      if (filterSemester && s.semester !== filterSemester) return false;
      if (
        filterAcademicYearId &&
        s.academic_year_id &&
        s.academic_year_id !== filterAcademicYearId
      ) {
        return false;
      }
      return true;
    });
  }, [attendanceSessions, filterClassId, filterSemester, filterAcademicYearId]);

  const scopedSchedules = useMemo(() => {
    return schedules.filter((sch) => {
      const st = sch.student_id ? studentMap.get(sch.student_id) : undefined;
      const effectiveClassId = sch.class_id || st?.class_id || '';
      if (filterClassId && effectiveClassId !== filterClassId) return false;
      if (
        filterAcademicYearId &&
        sch.academic_year_id &&
        sch.academic_year_id !== filterAcademicYearId
      ) {
        return false;
      }
      return true;
    });
  }, [schedules, studentMap, filterClassId, filterAcademicYearId]);

  // Merged Student BK Profiles + Early Warning from Attendance
  const studentProfiles = useMemo(
    () => computeStudentBkProfiles(scopedStudents, scopedCases, scopedAttendance),
    [scopedStudents, scopedCases, scopedAttendance]
  );

  // KPI Metrics
  const kpi = useMemo(() => {
    const activeCases = scopedCases.filter((c) => c.status_kasus !== 'Selesai').length;
    const highUrgency = scopedCases.filter(
      (c) => c.status_kasus !== 'Selesai' && c.tingkat_urgensi === 'Tinggi / Prioritas'
    ).length;
    const attentionStudents = studentProfiles.filter((p) => p.needsAttention).length;
    const upcomingSchedules = scopedSchedules.filter(
      (s) => s.status_jadwal === 'Terjadwal'
    ).length;
    const parentCalls = scopedSchedules.filter(
      (s) =>
        s.status_jadwal === 'Terjadwal' &&
        (s.jenis_kegiatan === 'Panggilan Orang Tua' || s.jenis_kegiatan === 'Home Visit')
    ).length;
    return {
      activeCases,
      highUrgency,
      attentionStudents,
      totalCases: scopedCases.length,
      upcomingSchedules,
      parentCalls,
    };
  }, [scopedCases, studentProfiles, scopedSchedules]);

  // Filtered Views per Tab
  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedCases.filter((c) => {
      if (caseStatusFilter !== 'Semua' && c.status_kasus !== caseStatusFilter) return false;
      if (caseBidangFilter !== 'Semua' && c.bidang_masalah !== caseBidangFilter) return false;
      if (caseJenisFilter !== 'Semua' && c.jenis_entry !== caseJenisFilter) return false;
      if (!q) return true;
      const st = studentMap.get(c.student_id);
      return (
        c.judul_kasus.toLowerCase().includes(q) ||
        c.keluhan_deskripsi.toLowerCase().includes(q) ||
        c.tindakan_penanganan.toLowerCase().includes(q) ||
        (st?.nama_lengkap ?? '').toLowerCase().includes(q) ||
        (st?.nis ?? '').toLowerCase().includes(q) ||
        (st?.nisn ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    scopedCases,
    caseStatusFilter,
    caseBidangFilter,
    caseJenisFilter,
    searchQuery,
    studentMap,
  ]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentProfiles.filter((p) => {
      if (onlyNeedsAttention && !p.needsAttention) return false;
      if (!q) return true;
      return (
        p.student.nama_lengkap.toLowerCase().includes(q) ||
        (p.student.nis ?? '').toLowerCase().includes(q) ||
        (p.student.nisn ?? '').toLowerCase().includes(q) ||
        (p.student.nama_orang_tua ?? '').toLowerCase().includes(q)
      );
    });
  }, [studentProfiles, onlyNeedsAttention, searchQuery]);

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedSchedules.filter((s) => {
      if (scheduleStatusFilter !== 'Semua' && s.status_jadwal !== scheduleStatusFilter) {
        return false;
      }
      if (!q) return true;
      const st = s.student_id ? studentMap.get(s.student_id) : undefined;
      return (
        s.topik_agenda.toLowerCase().includes(q) ||
        s.peserta_wali.toLowerCase().includes(q) ||
        s.lokasi.toLowerCase().includes(q) ||
        s.nomor_surat.toLowerCase().includes(q) ||
        (st?.nama_lengkap ?? '').toLowerCase().includes(q)
      );
    });
  }, [scopedSchedules, scheduleStatusFilter, searchQuery, studentMap]);

  // Analytics Breakdown for Reports Tab
  const analytics = useMemo(() => {
    const byBidang = BIDANG_OPTIONS.map((bidang) => ({
      bidang,
      count: scopedCases.filter((c) => c.bidang_masalah === bidang).length,
    }));
    const maxBidang = Math.max(1, ...byBidang.map((b) => b.count));

    const byLayanan = LAYANAN_OPTIONS.map((layanan) => ({
      layanan,
      count: scopedCases.filter((c) => c.layanan_bk === layanan).length,
    }));

    const byClass = classes.map((cls) => {
      const clsProfiles = studentProfiles.filter((p) => p.student.class_id === cls.id);
      const clsCases = scopedCases.filter((c) => {
        const st = studentMap.get(c.student_id);
        return (c.class_id || st?.class_id) === cls.id;
      });
      const avgSkor =
        clsProfiles.length > 0
          ? Math.round(
              clsProfiles.reduce((acc, p) => acc + p.skorKedisiplinan, 0) / clsProfiles.length
            )
          : 100;
      return {
        classId: cls.id,
        className: formatClassLabel(cls, 'paren'),
        studentCount: clsProfiles.length,
        totalCases: clsCases.length,
        openCases: clsCases.filter((c) => c.status_kasus !== 'Selesai').length,
        attentionCount: clsProfiles.filter((p) => p.needsAttention).length,
        avgSkor,
      };
    });

    const resolvedCount = scopedCases.filter((c) => c.status_kasus === 'Selesai').length;
    const resolveRate =
      scopedCases.length > 0 ? Math.round((resolvedCount / scopedCases.length) * 100) : 0;

    return { byBidang, maxBidang, byLayanan, byClass, resolvedCount, resolveRate };
  }, [scopedCases, classes, studentProfiles, studentMap]);

  // --- Handlers: Open Modals ---
  const openCreateCaseModal = (presetStudentId?: string) => {
    const chosenStudent = presetStudentId
      ? studentMap.get(presetStudentId)
      : scopedStudents[0] ?? students[0];
    setEditingCase(null);
    setCaseForm({
      student_id: chosenStudent?.id ?? '',
      class_id: chosenStudent?.class_id ?? filterClassId ?? '',
      academic_year_id: filterAcademicYearId || activeYear?.id || '',
      teacher_id: defaultBkTeacher?.id ?? '',
      semester: (filterSemester || activeYear?.semester || 'Ganjil') as SemesterType,
      tanggal: getTodayIso(),
      jenis_entry: 'Konseling',
      layanan_bk: 'Konseling Individu',
      bidang_masalah: 'Belajar',
      tingkat_urgensi: 'Sedang',
      judul_kasus: '',
      keluhan_deskripsi: '',
      faktor_penyebab: '',
      tindakan_penanganan: '',
      kesepakatan_tindak_lanjut: '',
      poin_perubahan: 0,
      status_kasus: 'Terbuka',
      perlu_panggil_ortu: false,
      rahasia: false,
      tanggal_tindak_lanjut: '',
    });
    setCaseModalOpen(true);
  };

  const openEditCaseModal = (item: BkCase) => {
    setEditingCase(item);
    setCaseForm({
      student_id: item.student_id,
      class_id: item.class_id ?? '',
      academic_year_id: item.academic_year_id ?? '',
      teacher_id: item.teacher_id ?? '',
      semester: item.semester,
      tanggal: item.tanggal,
      jenis_entry: item.jenis_entry,
      layanan_bk: item.layanan_bk,
      bidang_masalah: item.bidang_masalah,
      tingkat_urgensi: item.tingkat_urgensi,
      judul_kasus: item.judul_kasus,
      keluhan_deskripsi: item.keluhan_deskripsi,
      faktor_penyebab: item.faktor_penyebab,
      tindakan_penanganan: item.tindakan_penanganan,
      kesepakatan_tindak_lanjut: item.kesepakatan_tindak_lanjut,
      poin_perubahan: item.poin_perubahan,
      status_kasus: item.status_kasus,
      perlu_panggil_ortu: item.perlu_panggil_ortu,
      rahasia: item.rahasia,
      tanggal_tindak_lanjut: item.tanggal_tindak_lanjut ?? '',
    });
    setCaseModalOpen(true);
  };

  const openCreateScheduleModal = (
    presetStudentId?: string,
    presetType: BkScheduleType = 'Panggilan Orang Tua',
    presetAgenda?: string
  ) => {
    const chosenStudent = presetStudentId ? studentMap.get(presetStudentId) : undefined;
    const seqNum = String(schedules.length + 1).padStart(3, '0');
    const yearSuffix = new Date().getFullYear();
    setEditingSchedule(null);
    setScheduleForm({
      student_id: chosenStudent?.id ?? '',
      class_id: chosenStudent?.class_id ?? filterClassId ?? '',
      academic_year_id: filterAcademicYearId || activeYear?.id || '',
      teacher_id: defaultBkTeacher?.id ?? '',
      jenis_kegiatan: presetType,
      tanggal: getTodayIso(),
      waktu_mulai: '08:30',
      lokasi: presetType === 'Home Visit' ? 'Rumah Orang Tua / Wali Siswa' : 'Ruang BK Madrasah',
      topik_agenda:
        presetAgenda ??
        (chosenStudent
          ? `Konsultasi Pembinaan & Kehadiran ${chosenStudent.nama_lengkap}`
          : ''),
      peserta_wali: chosenStudent?.nama_orang_tua || '',
      status_jadwal: 'Terjadwal',
      catatan_hasil: '',
      nomor_surat: `${seqNum}/BK-MI/${yearSuffix}`,
    });
    setScheduleModalOpen(true);
  };

  const openEditScheduleModal = (item: BkSchedule) => {
    setEditingSchedule(item);
    setScheduleForm({
      student_id: item.student_id ?? '',
      class_id: item.class_id ?? '',
      academic_year_id: item.academic_year_id ?? '',
      teacher_id: item.teacher_id ?? '',
      jenis_kegiatan: item.jenis_kegiatan,
      tanggal: item.tanggal,
      waktu_mulai: item.waktu_mulai,
      lokasi: item.lokasi,
      topik_agenda: item.topik_agenda,
      peserta_wali: item.peserta_wali,
      status_jadwal: item.status_jadwal,
      catatan_hasil: item.catatan_hasil,
      nomor_surat: item.nomor_surat,
    });
    setScheduleModalOpen(true);
  };

  // --- Handlers: Save / Delete ---
  const handleSaveCase = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = bkCaseSchema.safeParse(caseForm);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      showToast({
        variant: 'error',
        title: 'Data catatan BK belum valid',
        description: firstIssue?.message ?? 'Periksa kembali isian formulir.',
      });
      return;
    }

    setCaseSaving(true);
    try {
      const st = studentMap.get(parsed.data.student_id);
      const payload: BkCaseInput = {
        student_id: parsed.data.student_id,
        class_id: parsed.data.class_id || st?.class_id || null,
        academic_year_id: parsed.data.academic_year_id || null,
        teacher_id: parsed.data.teacher_id || null,
        semester: parsed.data.semester,
        tanggal: parsed.data.tanggal,
        jenis_entry: parsed.data.jenis_entry,
        layanan_bk: parsed.data.layanan_bk,
        bidang_masalah: parsed.data.bidang_masalah,
        tingkat_urgensi: parsed.data.tingkat_urgensi,
        judul_kasus: parsed.data.judul_kasus,
        keluhan_deskripsi: parsed.data.keluhan_deskripsi ?? '',
        faktor_penyebab: parsed.data.faktor_penyebab ?? '',
        tindakan_penanganan: parsed.data.tindakan_penanganan ?? '',
        kesepakatan_tindak_lanjut: parsed.data.kesepakatan_tindak_lanjut ?? '',
        poin_perubahan: parsed.data.poin_perubahan,
        status_kasus: parsed.data.status_kasus,
        perlu_panggil_ortu: parsed.data.perlu_panggil_ortu,
        rahasia: parsed.data.rahasia,
        tanggal_tindak_lanjut: parsed.data.tanggal_tindak_lanjut || null,
      };

      if (editingCase) {
        const updated = await bkService.updateCase(editingCase.id, payload);
        setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        showToast({ variant: 'success', title: 'Catatan BK berhasil diperbarui' });
      } else {
        const created = await bkService.createCase(payload);
        setCases((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
        showToast({ variant: 'success', title: 'Catatan BK berhasil disimpan' });
      }
      setCaseModalOpen(false);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan catatan BK',
        description: extractErrorMessage(err),
      });
    } finally {
      setCaseSaving(false);
    }
  };

  const handleQuickResolveCase = async (item: BkCase) => {
    try {
      const updated = await bkService.updateCase(item.id, {
        ...item,
        status_kasus: 'Selesai',
      });
      setCases((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      showToast({ variant: 'success', title: 'Kasus BK ditandai Selesai' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memperbarui status kasus',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = bkScheduleSchema.safeParse(scheduleForm);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      showToast({
        variant: 'error',
        title: 'Data jadwal belum valid',
        description: firstIssue?.message ?? 'Periksa kembali isian formulir.',
      });
      return;
    }

    setScheduleSaving(true);
    try {
      const st = parsed.data.student_id ? studentMap.get(parsed.data.student_id) : undefined;
      const payload: BkScheduleInput = {
        student_id: parsed.data.student_id || null,
        class_id: parsed.data.class_id || st?.class_id || null,
        academic_year_id: parsed.data.academic_year_id || null,
        teacher_id: parsed.data.teacher_id || null,
        jenis_kegiatan: parsed.data.jenis_kegiatan,
        tanggal: parsed.data.tanggal,
        waktu_mulai: parsed.data.waktu_mulai,
        lokasi: parsed.data.lokasi,
        topik_agenda: parsed.data.topik_agenda,
        peserta_wali: parsed.data.peserta_wali ?? '',
        status_jadwal: parsed.data.status_jadwal,
        catatan_hasil: parsed.data.catatan_hasil ?? '',
        nomor_surat: parsed.data.nomor_surat ?? '',
      };

      if (editingSchedule) {
        const updated = await bkService.updateSchedule(editingSchedule.id, payload);
        setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        showToast({ variant: 'success', title: 'Jadwal layanan BK diperbarui' });
      } else {
        const created = await bkService.createSchedule(payload);
        setSchedules((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
        showToast({ variant: 'success', title: 'Jadwal layanan BK ditambahkan' });
      }
      setScheduleModalOpen(false);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan jadwal BK',
        description: extractErrorMessage(err),
      });
    } finally {
      setScheduleSaving(false);
    }
  };

  const handleQuickCompleteSchedule = async (item: BkSchedule) => {
    try {
      const updated = await bkService.updateSchedule(item.id, {
        ...item,
        status_jadwal: 'Terlaksana',
      });
      setSchedules((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      showToast({ variant: 'success', title: 'Agenda ditandai Terlaksana' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memperbarui jadwal',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'case') {
        await bkService.removeCase(deleteTarget.id);
        setCases((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        showToast({ variant: 'success', title: 'Catatan BK dihapus' });
      } else {
        await bkService.removeSchedule(deleteTarget.id);
        setSchedules((prev) => prev.filter((s) => s.id !== deleteTarget.id));
        showToast({ variant: 'success', title: 'Jadwal layanan BK dihapus' });
      }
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

  // --- WhatsApp Parent Communication ---
  const handleSendWaToParent = (
    student: Student | undefined,
    contextType: 'case' | 'schedule' | 'attention',
    detailText: string,
    scheduleRef?: BkSchedule
  ) => {
    if (!student) {
      showToast({
        variant: 'info',
        title: 'Pilih siswa terlebih dahulu',
        description: 'Agenda klasikal tanpa siswa spesifik tidak memiliki nomor wali.',
      });
      return;
    }
    const phone = normalizeWaPhone(student.telepon_orang_tua);
    const parentName = student.nama_orang_tua || 'Bapak/Ibu Orang Tua / Wali Murid';
    const cls = student.class_id ? classMap.get(student.class_id) : undefined;
    const className = cls ? formatClassLabel(cls, 'paren') : 'MI';
    const madrasahName = activeMadrasah?.nama_madrasah || 'Madrasah Ibtidaiyah';

    let message = '';
    if (contextType === 'schedule' && scheduleRef) {
      message = `Assalamu'alaikum Wr. Wb.

Yth. *${scheduleRef.peserta_wali || parentName}*
Orang Tua/Wali dari ananda *${student.nama_lengkap}* (${className})

Dengan hormat, kami dari Layanan Bimbingan & Konseling (BK) *${madrasahName}* mengundang/menginformasikan agenda *${scheduleRef.jenis_kegiatan}*:
- Hari/Tanggal: *${formatDateId(scheduleRef.tanggal)}*
- Pukul: *${scheduleRef.waktu_mulai} WIB*
- Tempat: *${scheduleRef.lokasi}*
- Agenda: *${scheduleRef.topik_agenda}*
${scheduleRef.nomor_surat ? `- Nomor Surat: ${scheduleRef.nomor_surat}` : ''}

Kehadiran serta kerja sama Bapak/Ibu sangat kami harapkan demi kebaikan perkembangan belajar dan akhlak ananda. Terima kasih.

Wassalamu'alaikum Wr. Wb.
*Guru BK / Wali Kelas ${madrasahName}*`;
    } else if (contextType === 'attention') {
      message = `Assalamu'alaikum Wr. Wb.

Yth. *${parentName}*
Orang Tua/Wali dari ananda *${student.nama_lengkap}* (${className})

Melalui layanan Bimbingan & Konseling *${madrasahName}*, kami ingin berkoordinasi terkait pemantauan perkembangan ananda:
${detailText}

Mohon kerja sama Bapak/Ibu untuk mendampingi ananda di rumah dan berkomunikasi dengan wali kelas/BK madrasah. Terima kasih.

Wassalamu'alaikum Wr. Wb.
*Guru BK / Wali Kelas ${madrasahName}*`;
    } else {
      message = `Assalamu'alaikum Wr. Wb.

Yth. *${parentName}*
Orang Tua/Wali dari ananda *${student.nama_lengkap}* (${className})

Kami dari Layanan Bimbingan & Konseling *${madrasahName}* menyampaikan informasi pembinaan ananda:
*${detailText}*

Mari kita bersinergi membimbing ananda agar tumbuh berprestasi dan berakhlakul karimah.

Wassalamu'alaikum Wr. Wb.
*Guru BK / Wali Kelas ${madrasahName}*`;
    }

    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    openExternalLinkSafe(url);
    showToast({
      variant: 'success',
      title: 'Membuka WhatsApp Orang Tua',
      description: phone
        ? `Pesan siap dikirim ke ${parentName} (${student.telepon_orang_tua}).`
        : 'Nomor HP orang tua belum diisi; silakan pilih kontak tujuan di WhatsApp.',
    });
  };

  // --- Print & Formal Letters ---
  const handlePrintCaseMinutes = (item: BkCase) => {
    const st = studentMap.get(item.student_id);
    const cls = (item.class_id || st?.class_id)
      ? classMap.get(item.class_id || st?.class_id || '')
      : undefined;
    const tchr = item.teacher_id ? teacherMap.get(item.teacher_id) : defaultBkTeacher;
    const yr = item.academic_year_id ? yearMap.get(item.academic_year_id) : activeYear;
    const cityName = activeMadrasah?.kabupaten_kota || 'Tempat';

    const htmlBody = `
      <p style="text-align:center;font-size:13pt;font-weight:bold;text-decoration:underline;margin:8px 0 4px;">
        CATATAN LAYANAN &amp; BERITA ACARA BIMBINGAN KONSELING
      </p>
      <p style="text-align:center;font-size:10pt;color:#475569;margin:0 0 14px;">
        Tahun Pelajaran ${escapeHtml(yr?.tahun_pelajaran || '—')} · Semester ${escapeHtml(item.semester)}
      </p>
      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:10.5pt;">
        <tr><td style="width:32%;padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Nama Peserta Didik</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(st?.nama_lengkap || '—')}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">NIS / NISN</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml([st?.nis, st?.nisn].filter(Boolean).join(' / ') || '—')}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Kelas / Rombel</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(cls ? formatClassLabel(cls, 'paren') : '—')}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Orang Tua / Wali</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(st?.nama_orang_tua || '—')} ${st?.telepon_orang_tua ? `(${escapeHtml(st.telepon_orang_tua)})` : ''}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Tanggal Layanan</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(formatDateId(item.tanggal))}</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Jenis Layanan &amp; Bidang</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(item.layanan_bk)} · Bidang ${escapeHtml(item.bidang_masalah)} (${escapeHtml(item.tingkat_urgensi)})</td></tr>
        <tr><td style="padding:5px 8px;border:1px solid #cbd5e1;font-weight:600;">Status &amp; Poin Pembinaan</td><td style="padding:5px 8px;border:1px solid #cbd5e1;">${escapeHtml(item.status_kasus)} (Perubahan Poin: ${item.poin_perubahan > 0 ? `+${item.poin_perubahan}` : item.poin_perubahan})</td></tr>
      </table>

      <h4 style="margin:12px 0 4px;font-size:11pt;">A. Topik / Pokok Permasalahan</h4>
      <p style="margin:0 0 8px;font-weight:600;">${escapeHtml(item.judul_kasus)}</p>
      <div style="border:1px solid #cbd5e1;padding:8px 10px;border-radius:4px;margin-bottom:10px;">${nl2brHtml(item.keluhan_deskripsi)}</div>

      <h4 style="margin:10px 0 4px;font-size:11pt;">B. Identifikasi Faktor Penyebab</h4>
      <div style="border:1px solid #cbd5e1;padding:8px 10px;border-radius:4px;margin-bottom:10px;">${nl2brHtml(item.faktor_penyebab)}</div>

      <h4 style="margin:10px 0 4px;font-size:11pt;">C. Tindakan Penanganan &amp; Pendekatan Konseling</h4>
      <div style="border:1px solid #cbd5e1;padding:8px 10px;border-radius:4px;margin-bottom:10px;">${nl2brHtml(item.tindakan_penanganan)}</div>

      <h4 style="margin:10px 0 4px;font-size:11pt;">D. Kesepakatan &amp; Rencana Tindak Lanjut</h4>
      <div style="border:1px solid #cbd5e1;padding:8px 10px;border-radius:4px;margin-bottom:16px;">${nl2brHtml(item.kesepakatan_tindak_lanjut)}${item.tanggal_tindak_lanjut ? `<p style="margin:6px 0 0;font-size:10pt;"><strong>Target Evaluasi:</strong> ${escapeHtml(formatDateId(item.tanggal_tindak_lanjut))}</p>` : ''}</div>

      <table style="width:100%;margin-top:24px;font-size:10.5pt;border:none;">
        <tr>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;">
            Mengetahui,<br/>Kepala Madrasah<br/><br/><br/><br/>
            <strong><u>${escapeHtml(activeMadrasah?.nama_kepala_madrasah || '.......................................')}</u></strong><br/>
            NIP. ${escapeHtml(activeMadrasah?.nip_kepala_madrasah || '...........................')}
          </td>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;">
            ${escapeHtml(cityName)}, ${escapeHtml(formatDateId(item.tanggal))}<br/>Guru BK / Wali Kelas<br/><br/><br/><br/>
            <strong><u>${escapeHtml(tchr?.nama_lengkap || '.......................................')}</u></strong><br/>
            NIP. ${escapeHtml(tchr?.nip || '...........................')}
          </td>
        </tr>
      </table>
    `;

    setPrintState({
      open: true,
      title: `Berita Acara Konseling — ${st?.nama_lengkap || item.judul_kasus}`,
      subtitle: `${cls ? formatClassLabel(cls, 'paren') : 'MI'} · ${formatDateId(item.tanggal)}`,
      periodLabel: yr ? `Tahun Pelajaran ${yr.tahun_pelajaran}` : undefined,
      htmlBody,
    });
  };

  const handlePrintScheduleLetter = (sch: BkSchedule) => {
    const st = sch.student_id ? studentMap.get(sch.student_id) : undefined;
    const cls = (sch.class_id || st?.class_id)
      ? classMap.get(sch.class_id || st?.class_id || '')
      : undefined;
    const tchr = sch.teacher_id ? teacherMap.get(sch.teacher_id) : defaultBkTeacher;
    const cityName = activeMadrasah?.kabupaten_kota || 'Tempat';
    const isHomeVisit = sch.jenis_kegiatan === 'Home Visit';
    const docHeading = isHomeVisit
      ? 'SURAT PEMBERITAHUAN KUNJUNGAN RUMAH (HOME VISIT)'
      : sch.jenis_kegiatan === 'Panggilan Orang Tua'
      ? 'SURAT UNDANGAN / PANGGILAN ORANG TUA WALI MURID'
      : `PEMBERITAHUAN AGENDA ${sch.jenis_kegiatan.toUpperCase()}`;

    const htmlBody = `
      <p style="text-align:center;font-size:12.5pt;font-weight:bold;text-decoration:underline;margin:8px 0 14px;">
        ${escapeHtml(docHeading)}
      </p>
      <table style="width:100%;border:none;font-size:10.5pt;margin-bottom:14px;">
        <tr><td style="width:16%;border:none;padding:2px 0;">Nomor</td><td style="width:2%;border:none;">:</td><td style="border:none;">${escapeHtml(sch.nomor_surat || '...../BK-MI/.....')}</td></tr>
        <tr><td style="border:none;padding:2px 0;">Lampiran</td><td style="border:none;">:</td><td style="border:none;">-</td></tr>
        <tr><td style="border:none;padding:2px 0;">Perihal</td><td style="border:none;">:</td><td style="border:none;"><strong>${escapeHtml(sch.jenis_kegiatan)}</strong></td></tr>
      </table>

      <p style="margin:0 0 12px;font-size:10.5pt;">
        Kepada Yth.<br/>
        <strong>Bapak/Ibu ${escapeHtml(sch.peserta_wali || st?.nama_orang_tua || 'Orang Tua / Wali Peserta Didik')}</strong><br/>
        Orang Tua/Wali dari ananda <strong>${escapeHtml(st?.nama_lengkap || 'Peserta Didik')}</strong> (${escapeHtml(cls ? formatClassLabel(cls, 'paren') : 'MI')})<br/>
        di Tempat
      </p>

      <p style="margin:0 0 10px;font-size:10.5pt;line-height:1.55;">
        <em>Assalamu&apos;alaikum Warahmatullahi Wabarakatuh.</em><br/><br/>
        Dengan memanjatkan puji syukur ke hadirat Allah SWT, semoga Bapak/Ibu senantiasa dalam keadaan sehat wal&apos;afiat. Dalam rangka meningkatkan sinergi pembinaan pendidikan, kehadiran, serta perkembangan belajar dan akhlak peserta didik di ${escapeHtml(activeMadrasah?.nama_madrasah || 'Madrasah')}, bersama ini kami ${isHomeVisit ? 'memberitahukan rencana pelaksanaan kunjungan rumah (Home Visit)' : 'mengharap kehadiran Bapak/Ibu'} pada:
      </p>

      <table style="width:92%;margin:10px auto 14px;border:none;font-size:10.5pt;">
        <tr><td style="width:28%;border:none;padding:3px 0;">Hari / Tanggal</td><td style="width:3%;border:none;">:</td><td style="border:none;"><strong>${escapeHtml(formatDateId(sch.tanggal))}</strong></td></tr>
        <tr><td style="border:none;padding:3px 0;">Waktu</td><td style="border:none;">:</td><td style="border:none;">Pukul ${escapeHtml(sch.waktu_mulai)} WIB s.d. selesai</td></tr>
        <tr><td style="border:none;padding:3px 0;">Tempat</td><td style="border:none;">:</td><td style="border:none;">${escapeHtml(sch.lokasi)}</td></tr>
        <tr><td style="border:none;padding:3px 0;">Agenda / Keperluan</td><td style="border:none;">:</td><td style="border:none;">${escapeHtml(sch.topik_agenda)}</td></tr>
      </table>

      <p style="margin:0 0 16px;font-size:10.5pt;line-height:1.55;">
        Mengingat pentingnya hal tersebut bagi kemajuan ananda, besar harapan kami agar Bapak/Ibu dapat meluangkan waktu. Atas perhatian dan kerja sama Bapak/Ibu, kami ucapkan terima kasih.<br/><br/>
        <em>Wassalamu&apos;alaikum Warahmatullahi Wabarakatuh.</em>
      </p>

      <table style="width:100%;margin-top:24px;font-size:10.5pt;border:none;">
        <tr>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;">
            Mengetahui,<br/>Kepala Madrasah<br/><br/><br/><br/>
            <strong><u>${escapeHtml(activeMadrasah?.nama_kepala_madrasah || '.......................................')}</u></strong><br/>
            NIP. ${escapeHtml(activeMadrasah?.nip_kepala_madrasah || '...........................')}
          </td>
          <td style="width:50%;text-align:center;vertical-align:top;border:none;">
            ${escapeHtml(cityName)}, ${escapeHtml(formatDateId(getTodayIso()))}<br/>Guru BK / Koordinator Pembinaan<br/><br/><br/><br/>
            <strong><u>${escapeHtml(tchr?.nama_lengkap || '.......................................')}</u></strong><br/>
            NIP. ${escapeHtml(tchr?.nip || '...........................')}
          </td>
        </tr>
      </table>
    `;

    setPrintState({
      open: true,
      title: `${sch.jenis_kegiatan} — ${st?.nama_lengkap || sch.topik_agenda}`,
      subtitle: sch.nomor_surat ? `No. ${sch.nomor_surat}` : undefined,
      htmlBody,
    });
  };

  const handlePrintStudentBkCard = (profile: StudentBkProfileSummary) => {
    const st = profile.student;
    const cls = st.class_id ? classMap.get(st.class_id) : undefined;
    const studentCases = scopedCases
      .filter((c) => c.student_id === st.id)
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

    const blocks: DocumentBlock[] = [
      {
        id: 'bk-card-identitas',
        type: 'table',
        title: `Profil Bimbingan & Konseling — ${st.nama_lengkap}`,
        headers: ['Atribut Siswa', 'Keterangan'],
        rows: [
          ['Nama Lengkap', st.nama_lengkap],
          ['NIS / NISN', [st.nis, st.nisn].filter(Boolean).join(' / ') || '—'],
          ['Kelas / Rombel', cls ? formatClassLabel(cls, 'paren') : '—'],
          [
            'Orang Tua / Wali',
            `${st.nama_orang_tua || '—'}${st.telepon_orang_tua ? ` (${st.telepon_orang_tua})` : ''}`,
          ],
          ['Skor Kedisiplinan', `${profile.skorKedisiplinan} (Poin +${profile.poinPrestasi} / -${profile.poinPelanggaran})`],
          [
            'Rekap Absensi Terhubung',
            profile.attendanceTotalSesi > 0
              ? `Kehadiran ${profile.attendancePersentase}% · Terlambat ${profile.attendanceTerlambat} · Sakit ${profile.attendanceSakit} · Izin ${profile.attendanceIzin} · Alpa ${profile.attendanceAlpa}`
              : 'Belum ada data presensi',
          ],
        ],
      },
      { id: 'bk-card-riwayat-h', type: 'heading', title: 'Riwayat Layanan & Catatan BK' },
      {
        id: 'bk-card-riwayat',
        type: 'table',
        headers: ['Tanggal', 'Layanan / Bidang', 'Pokok Masalah', 'Tindakan & Tindak Lanjut', 'Poin', 'Status'],
        rows:
          studentCases.length > 0
            ? studentCases.map((c) => [
                formatDateId(c.tanggal),
                `${c.layanan_bk} (${c.bidang_masalah})`,
                c.judul_kasus,
                c.tindakan_penanganan || c.kesepakatan_tindak_lanjut || '—',
                c.poin_perubahan > 0 ? `+${c.poin_perubahan}` : String(c.poin_perubahan),
                c.status_kasus,
              ])
            : [['—', '—', 'Belum ada catatan kasus atau layanan BK.', '—', '0', 'Kondusif']],
      },
    ];

    setPrintState({
      open: true,
      title: `Kartu Profil BK Siswa — ${st.nama_lengkap}`,
      subtitle: cls ? formatClassLabel(cls, 'paren') : undefined,
      periodLabel: activeYear
        ? `Tahun Pelajaran ${activeYear.tahun_pelajaran} (${activeYear.semester})`
        : undefined,
      blocks,
    });
  };

  const buildBkReportBlocks = (): DocumentBlock[] => {
    const classLabel = filterClassId
      ? formatClassLabel(classMap.get(filterClassId), 'paren')
      : 'Semua Kelas';
    return [
      {
        id: 'bk-rep-summary',
        type: 'table',
        title: 'Ringkasan Laporan Layanan Bimbingan & Konseling (BK)',
        headers: ['Indikator Layanan BK', 'Capaian'],
        rows: [
          ['Cakupan Kelas', classLabel],
          ['Semester / Tahun Pelajaran', `${filterSemester || 'Semua Semester'} · ${activeYear?.tahun_pelajaran || 'Semua Tahun'}`],
          ['Total Catatan Kasus & Layanan', `${kpi.totalCases} catatan (${kpi.activeCases} aktif, ${analytics.resolvedCount} selesai · ${analytics.resolveRate}%)`],
          ['Siswa Perlu Perhatian Khusus', `${kpi.attentionStudents} siswa (gabungan deteksi absensi & BK)`],
          ['Agenda Terjadwal (Panggilan Ortu / Home Visit)', `${kpi.upcomingSchedules} agenda terjadwal`],
        ],
      },
      { id: 'bk-rep-bidang-h', type: 'heading', title: 'Distribusi Bidang Permasalahan & Pembinaan' },
      {
        id: 'bk-rep-bidang',
        type: 'table',
        headers: ['Bidang BK', 'Jumlah Catatan'],
        rows: analytics.byBidang.map((b) => [b.bidang, String(b.count)]),
      },
      { id: 'bk-rep-cases-h', type: 'heading', title: 'Daftar Catatan Kasus & Layanan BK' },
      {
        id: 'bk-rep-cases',
        type: 'table',
        headers: ['No', 'Tanggal', 'Nama Siswa', 'Kelas', 'Layanan & Bidang', 'Judul Catatan', 'Poin', 'Status'],
        rows:
          filteredCases.length > 0
            ? filteredCases.map((c, idx) => {
                const st = studentMap.get(c.student_id);
                const cls = (c.class_id || st?.class_id)
                  ? classMap.get(c.class_id || st?.class_id || '')
                  : undefined;
                return [
                  String(idx + 1),
                  formatDateId(c.tanggal),
                  st?.nama_lengkap || '—',
                  cls ? formatClassLabel(cls, 'space') : '—',
                  `${c.layanan_bk} · ${c.bidang_masalah}`,
                  c.judul_kasus,
                  c.poin_perubahan > 0 ? `+${c.poin_perubahan}` : String(c.poin_perubahan),
                  c.status_kasus,
                ];
              })
            : [['1', '—', 'Belum ada catatan pada filter ini', '—', '—', '—', '0', '—']],
      },
    ];
  };

  const handlePrintBkReport = () => {
    setPrintState({
      open: true,
      title: 'Laporan Bimbingan & Konseling (BK) Madrasah',
      subtitle: filterClassId
        ? formatClassLabel(classMap.get(filterClassId), 'paren')
        : 'Seluruh Rombongan Belajar',
      periodLabel: activeYear
        ? `Tahun Pelajaran ${activeYear.tahun_pelajaran} · Semester ${filterSemester || activeYear.semester}`
        : undefined,
      blocks: buildBkReportBlocks(),
    });
  };

  const handleExportBkExcel = () => {
    const wb = XLSX.utils.book_new();
    const casesSheetData = filteredCases.map((c, idx) => {
      const st = studentMap.get(c.student_id);
      const cls = (c.class_id || st?.class_id)
        ? classMap.get(c.class_id || st?.class_id || '')
        : undefined;
      return {
        No: idx + 1,
        Tanggal: c.tanggal,
        Semester: c.semester,
        'Nama Siswa': st?.nama_lengkap || '—',
        NIS: st?.nis || '',
        Kelas: cls ? formatClassLabel(cls, 'paren') : '',
        Jenis: formatJenisLabel(c.jenis_entry),
        Layanan: c.layanan_bk,
        Bidang: c.bidang_masalah,
        Urgensi: c.tingkat_urgensi,
        'Judul Kasus': c.judul_kasus,
        Deskripsi: c.keluhan_deskripsi,
        Penanganan: c.tindakan_penanganan,
        'Tindak Lanjut': c.kesepakatan_tindak_lanjut,
        Poin: c.poin_perubahan,
        Status: c.status_kasus,
      };
    });

    const profilesSheetData = studentProfiles.map((p, idx) => {
      const cls = p.student.class_id ? classMap.get(p.student.class_id) : undefined;
      return {
        No: idx + 1,
        'Nama Siswa': p.student.nama_lengkap,
        NIS: p.student.nis || '',
        Kelas: cls ? formatClassLabel(cls, 'paren') : '',
        'Kehadiran (%)': p.attendanceTotalSesi > 0 ? p.attendancePersentase : 'Belum ada data',
        'Total Alpa': p.attendanceAlpa,
        'Skor Kedisiplinan': p.skorKedisiplinan,
        'Poin Prestasi': p.poinPrestasi,
        'Poin Pelanggaran': p.poinPelanggaran,
        'Kasus Aktif': p.openCases,
        'Total Catatan BK': p.totalCases,
        'Indikator Perhatian': p.attentionReasons.join(', ') || 'Kondusif',
      };
    });

    const ws1 = XLSX.utils.json_to_sheet(
      casesSheetData.length > 0 ? casesSheetData : [{ Keterangan: 'Belum ada data kasus BK' }]
    );
    const ws2 = XLSX.utils.json_to_sheet(
      profilesSheetData.length > 0 ? profilesSheetData : [{ Keterangan: 'Belum ada data siswa' }]
    );
    XLSX.utils.book_append_sheet(wb, ws1, 'Buku Kasus BK');
    XLSX.utils.book_append_sheet(wb, ws2, 'Profil BK Siswa');
    XLSX.writeFile(wb, `Laporan_BK_SIPENA_MI_${getTodayIso()}.xlsx`);
    showToast({ variant: 'success', title: 'Laporan BK berhasil diekspor ke Excel (.xlsx)' });
  };

  const handleArchiveReport = async () => {
    if (!user) return;
    setArchiving(true);
    try {
      const cls = filterClassId ? classMap.get(filterClassId) : undefined;
      const fase: FaseType = cls?.fase ?? 'B';
      await bkService.archiveReportDocument({
        userId: user.uid,
        judul: `Laporan Layanan BK — ${cls ? formatClassLabel(cls, 'paren') : 'Semua Kelas'} (${getTodayIso()})`,
        madrasahId: activeMadrasah?.id ?? null,
        teacherId: defaultBkTeacher?.id ?? null,
        academicYearId: filterAcademicYearId || activeYear?.id || null,
        classId: filterClassId || null,
        semester: (filterSemester || activeYear?.semester || 'Ganjil') as SemesterType,
        fase,
        ringkasan: `${kpi.totalCases} catatan BK · ${kpi.activeCases} aktif · ${kpi.attentionStudents} siswa perlu perhatian · ${kpi.upcomingSchedules} agenda`,
        blocks: buildBkReportBlocks(),
      });
      showToast({
        variant: 'success',
        title: 'Laporan BK diarsipkan ke Arsip Dokumen',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengarsipkan laporan BK',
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
    return <ErrorState message={error} onRetry={loadData} />;
  }

  return (
    <div className="space-y-6 min-w-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[var(--app-primary)] border border-emerald-200 dark:border-emerald-800/70">
              <HeartHandshake className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Bimbingan &amp; Konseling (BK)
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Catatan konseling siswa, poin pembinaan karakter, deteksi dini kehadiran, panggilan orang tua &amp; home visit.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            icon={<CalendarClock className="h-4 w-4" />}
            onClick={() => openCreateScheduleModal(undefined, 'Panggilan Orang Tua')}
          >
            Jadwalkan Panggilan / Home Visit
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => openCreateCaseModal()}
          >
            Catat Layanan / Kasus BK
          </Button>
        </div>
      </div>

      {/* 4 Key KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Kasus Aktif / Pantauan</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-50 dark:bg-sky-950/45 text-sky-700 dark:text-sky-400">
              <ClipboardList className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpi.activeCases}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpi.highUrgency} prioritas tinggi · {kpi.totalCases} total catatan
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('students');
            setOnlyNeedsAttention(true);
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left transition-colors hover:border-amber-300 dark:hover:border-amber-700 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Perlu Perhatian Khusus</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 dark:bg-amber-950/45 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpi.attentionStudents}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sinkron deteksi dini absensi &amp; poin siswa
          </p>
        </button>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Tingkat Penyelesaian</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {analytics.resolveRate}%
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {analytics.resolvedCount} dari {kpi.totalCases} catatan selesai dibina
          </p>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('schedules')}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left transition-colors hover:border-emerald-300 dark:hover:border-emerald-700 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">Agenda Terjadwal</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[var(--app-primary)]">
              <CalendarClock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {kpi.upcomingSchedules}
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {kpi.parentCalls} panggilan orang tua &amp; home visit
          </p>
        </button>
      </section>

      {/* Global Filter Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label="Filter Kelas"
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value)}
            options={[
              { value: '', label: 'Semua Kelas MI' },
              ...classes.map((c) => ({
                value: c.id,
                label: formatClassLabel(c, 'paren'),
              })),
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
                placeholder="Cari siswa, kasus, atau agenda..."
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
                id: 'cases',
                label: `Buku Kasus & Layanan (${filteredCases.length})`,
                icon: ClipboardList,
              },
              {
                id: 'students',
                label: `Deteksi Dini & Profil Siswa (${filteredProfiles.length})`,
                icon: UsersRound,
              },
              {
                id: 'schedules',
                label: `Jadwal, Panggilan Ortu & Home Visit (${filteredSchedules.length})`,
                icon: CalendarClock,
              },
              {
                id: 'reports',
                label: 'Statistik & Laporan Resmi',
                icon: BarChart3,
              },
            ] as Array<{ id: BkTab; label: string; icon: typeof ClipboardList }>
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

      {/* TAB 1: BUKU KASUS & LAYANAN */}
      {activeTab === 'cases' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter status kasus"
                value={caseStatusFilter}
                onChange={(e) => setCaseStatusFilter(e.target.value as 'Semua' | BkCaseStatus)}
                className="min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-[var(--app-primary)] focus:outline-none"
              >
                <option value="Semua">Semua Status</option>
                {CASE_STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter bidang masalah"
                value={caseBidangFilter}
                onChange={(e) => setCaseBidangFilter(e.target.value as 'Semua' | BkBidangType)}
                className="min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-[var(--app-primary)] focus:outline-none"
              >
                <option value="Semua">Semua Bidang</option>
                {BIDANG_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    Bidang {b}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter jenis entri"
                value={caseJenisFilter}
                onChange={(e) => setCaseJenisFilter(e.target.value as 'Semua' | BkJenisEntry)}
                className="min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 focus:border-[var(--app-primary)] focus:outline-none"
              >
                <option value="Semua">Semua Jenis</option>
                {JENIS_OPTIONS.map((j) => (
                  <option key={j.value} value={j.value}>
                    {j.label}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Menampilkan {filteredCases.length} dari {scopedCases.length} catatan BK
            </span>
          </div>

          {filteredCases.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-7 w-7" />}
              title="Belum ada catatan layanan BK"
              description={
                cases.length === 0
                  ? 'Mulai catat sesi konseling, pembinaan disiplin, atau apresiasi prestasi peserta didik MI.'
                  : 'Tidak ada catatan yang cocok dengan filter atau pencarian Anda.'
              }
              action={
                <Button variant="primary" onClick={() => openCreateCaseModal()}>
                  Catat Layanan BK Baru
                </Button>
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-sm">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Tanggal</th>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-4 py-3">Layanan &amp; Bidang</th>
                      <th className="px-4 py-3">Topik &amp; Penanganan</th>
                      <th className="px-4 py-3 text-right">Poin</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredCases.map((item) => {
                      const st = studentMap.get(item.student_id);
                      const cls = (item.class_id || st?.class_id)
                        ? classMap.get(item.class_id || st?.class_id || '')
                        : undefined;
                      const statusInfo = formatCaseStatusIndicator(item.status_kasus);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-4 py-3.5 align-top whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                            {formatDateId(item.tanggal)}
                            <div className="mt-0.5 text-[11px] text-slate-400">
                              Sem. {item.semester}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top">
                            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                              <span>{st?.nama_lengkap || 'Siswa tidak ditemukan'}</span>
                              {item.rahasia && (
                                <span
                                  title="Catatan Rahasia Konselor"
                                  className="inline-flex items-center text-slate-400"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {cls ? formatClassLabel(cls, 'paren') : '—'}
                              {st?.nis ? ` · NIS ${st.nis}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs">
                            <div className="font-medium text-slate-800 dark:text-slate-100">{item.layanan_bk}</div>
                            <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                              {formatJenisLabel(item.jenis_entry)} · {item.bidang_masalah}
                            </div>
                            <div
                              className={`mt-0.5 font-medium ${
                                item.tingkat_urgensi === 'Tinggi / Prioritas'
                                  ? 'text-red-700 dark:text-red-400'
                                  : item.tingkat_urgensi === 'Sedang'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {item.tingkat_urgensi}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top max-w-md">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{item.judul_kasus}</div>
                            {(item.tindakan_penanganan || item.keluhan_deskripsi) && (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                {item.tindakan_penanganan || item.keluhan_deskripsi}
                              </p>
                            )}
                            {item.perlu_panggil_ortu && (
                              <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                                Rekomendasi koordinasi / panggilan orang tua
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap tabular-nums">
                            <span
                              className={`text-sm font-semibold ${
                                item.poin_perubahan > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : item.poin_perubahan < 0
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {item.poin_perubahan > 0
                                ? `+${item.poin_perubahan}`
                                : item.poin_perubahan}
                            </span>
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
                              {item.status_kasus !== 'Selesai' && (
                                <button
                                  type="button"
                                  title="Tandai Selesai"
                                  onClick={() => handleQuickResolveCase(item)}
                                  className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Cetak Berita Acara Konseling"
                                onClick={() => handlePrintCaseMinutes(item)}
                                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Hubungi Orang Tua via WhatsApp"
                                onClick={() =>
                                  handleSendWaToParent(st, 'case', item.judul_kasus)
                                }
                                className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                              >
                                <MessageSquare className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Edit Catatan"
                                onClick={() => openEditCaseModal(item)}
                                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Hapus Catatan"
                                onClick={() =>
                                  setDeleteTarget({
                                    type: 'case',
                                    id: item.id,
                                    label: item.judul_kasus,
                                  })
                                }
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

      {/* TAB 2: DETEKSI DINI & PROFIL BK SISWA */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyNeedsAttention(false)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !onlyNeedsAttention
                    ? 'bg-[var(--app-primary)] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Semua Siswa ({studentProfiles.length})
              </button>
              <button
                type="button"
                onClick={() => setOnlyNeedsAttention(true)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  onlyNeedsAttention
                    ? 'bg-amber-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                Perlu Perhatian Khusus ({kpi.attentionStudents})
              </button>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Terintegrasi otomatis dengan rekap Absensi Siswa (Alpa ≥ 3 atau kehadiran &lt; 80%) &amp; skor pembinaan.
            </span>
          </div>

          {filteredProfiles.length === 0 ? (
            <EmptyState
              icon={<UsersRound className="h-7 w-7" />}
              title={
                onlyNeedsAttention
                  ? 'Tidak ada siswa dengan indikator perhatian khusus'
                  : 'Belum ada data siswa aktif'
              }
              description={
                onlyNeedsAttention
                  ? 'Seluruh peserta didik saat ini berada dalam kondisi kehadiran dan kedisiplinan yang baik.'
                  : 'Tambahkan peserta didik di menu Daftar Siswa terlebih dahulu.'
              }
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-sm">
                  <thead className="bg-slate-50/80 dark:bg-slate-800/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Peserta Didik</th>
                      <th className="px-4 py-3">Kehadiran (Sinkron Absensi)</th>
                      <th className="px-4 py-3 text-right">Skor Disiplin</th>
                      <th className="px-4 py-3 text-right">Catatan BK</th>
                      <th className="px-4 py-3">Status Pemantauan</th>
                      <th className="px-4 py-3 text-right">Tindakan Cepat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProfiles.map((p) => {
                      const cls = p.student.class_id ? classMap.get(p.student.class_id) : undefined;
                      return (
                        <tr key={p.student.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="px-4 py-3.5 align-top">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {p.student.nama_lengkap}
                            </div>
                            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {cls ? formatClassLabel(cls, 'paren') : '—'}
                              {p.student.nama_orang_tua
                                ? ` · Wali: ${p.student.nama_orang_tua}`
                                : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs tabular-nums">
                            {p.attendanceTotalSesi > 0 ? (
                              <div>
                                <span
                                  className={`font-semibold ${
                                    p.attendancePersentase < 80
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {p.attendancePersentase}% hadir
                                </span>
                                <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                                  Alpa: {p.attendanceAlpa} · Terlambat: {p.attendanceTerlambat} · S/I:{' '}
                                  {p.attendanceSakit}/{p.attendanceIzin}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400">Belum ada sesi presensi</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap tabular-nums">
                            <div
                              className={`text-base font-bold ${
                                p.skorKedisiplinan < 85
                                  ? 'text-red-600 dark:text-red-400'
                                  : p.skorKedisiplinan >= 105
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {p.skorKedisiplinan}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              +{p.poinPrestasi} / -{p.poinPelanggaran}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap text-xs tabular-nums">
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {p.openCases} aktif
                            </div>
                            <div className="text-slate-500 dark:text-slate-400">{p.totalCases} total riwayat</div>
                          </td>
                          <td className="px-4 py-3.5 align-top text-xs">
                            {p.needsAttention ? (
                              <div className="flex items-start gap-1.5 text-amber-800 dark:text-amber-300 font-medium">
                                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                                <span>{p.attentionReasons.join(' · ')}</span>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                                <UserCheck className="h-4 w-4" />
                                Kondusif
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openCreateCaseModal(p.student.id)}
                                icon={<Plus className="h-3.5 w-3.5" />}
                              >
                                Catat BK
                              </Button>
                              <button
                                type="button"
                                title="Jadwalkan Panggilan Orang Tua"
                                onClick={() =>
                                  openCreateScheduleModal(
                                    p.student.id,
                                    'Panggilan Orang Tua',
                                    p.attentionReasons.length > 0
                                      ? `Koordinasi Pembinaan (${p.attentionReasons.join(', ')})`
                                      : `Konsultasi Perkembangan ${p.student.nama_lengkap}`
                                  )
                                }
                                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Phone className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Kirim Pesan WA ke Orang Tua"
                                onClick={() =>
                                  handleSendWaToParent(
                                    p.student,
                                    'attention',
                                    p.attentionReasons.length > 0
                                      ? `Indikator perhatian: ${p.attentionReasons.join(', ')}`
                                      : `Perkembangan belajar dan sikap baik (Skor Disiplin: ${p.skorKedisiplinan})`
                                  )
                                }
                                className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                              >
                                <MessageSquare className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Cetak Kartu Profil BK Siswa"
                                onClick={() => handlePrintStudentBkCard(p)}
                                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Printer className="h-4 w-4" />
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

      {/* TAB 3: JADWAL, PANGGILAN ORANG TUA & HOME VISIT */}
      {activeTab === 'schedules' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['Semua', ...SCHEDULE_STATUS_OPTIONS] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setScheduleStatusFilter(status)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    scheduleStatusFilter === status
                      ? 'bg-[var(--app-primary)] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                icon={<Home className="h-3.5 w-3.5" />}
                onClick={() => openCreateScheduleModal(undefined, 'Home Visit')}
              >
                Tambah Home Visit
              </Button>
              <Button
                size="sm"
                variant="primary"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => openCreateScheduleModal(undefined, 'Panggilan Orang Tua')}
              >
                Tambah Panggilan Ortu
              </Button>
            </div>
          </div>

          {filteredSchedules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-7 w-7" />}
              title="Belum ada agenda jadwal konseling atau panggilan orang tua"
              description="Buat jadwal konseling individu, undangan panggilan wali murid resmi, atau rencana Home Visit."
              action={
                <Button
                  variant="primary"
                  onClick={() => openCreateScheduleModal(undefined, 'Panggilan Orang Tua')}
                >
                  Buat Jadwal Layanan BK
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredSchedules.map((sch) => {
                const st = sch.student_id ? studentMap.get(sch.student_id) : undefined;
                const cls = (sch.class_id || st?.class_id)
                  ? classMap.get(sch.class_id || st?.class_id || '')
                  : undefined;
                const statusStyle = formatScheduleStatusIndicator(sch.status_jadwal);

                return (
                  <div
                    key={sch.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--app-primary)]">
                            {sch.jenis_kegiatan}
                            {sch.nomor_surat ? ` · No. ${sch.nomor_surat}` : ''}
                          </div>
                          <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100 break-words">
                            {sch.topik_agenda}
                          </h3>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${statusStyle.color}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${statusStyle.dot}`} />
                          {sch.status_jadwal}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatDateId(sch.tanggal)} · {sch.waktu_mulai} WIB
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Home className="h-3.5 w-3.5 text-slate-400" />
                          {sch.lokasi}
                        </span>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {st ? st.nama_lengkap : 'Layanan Klasikal / Umum'}
                        </span>
                        {cls ? ` · ${formatClassLabel(cls, 'paren')}` : ''}
                        {sch.peserta_wali ? ` · Wali: ${sch.peserta_wali}` : ''}
                      </div>

                      {sch.catatan_hasil && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 rounded-lg px-3 py-2 border border-slate-100 dark:border-slate-800">
                          {sch.catatan_hasil}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Printer className="h-3.5 w-3.5" />}
                          onClick={() => handlePrintScheduleLetter(sch)}
                        >
                          Cetak Surat Resmi
                        </Button>
                        {st && (
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<MessageSquare className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />}
                            onClick={() =>
                              handleSendWaToParent(st, 'schedule', sch.topik_agenda, sch)
                            }
                          >
                            WA Undangan
                          </Button>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1">
                        {sch.status_jadwal === 'Terjadwal' && (
                          <button
                            type="button"
                            title="Tandai Terlaksana"
                            onClick={() => handleQuickCompleteSchedule(sch)}
                            className="rounded-lg p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Edit Jadwal"
                          onClick={() => openEditScheduleModal(sch)}
                          className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Hapus Jadwal"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'schedule',
                              id: sch.id,
                              label: sch.topik_agenda,
                            })
                          }
                          className="rounded-lg p-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STATISTIK & LAPORAN RESMI */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Ekspor &amp; Arsip Laporan Bimbingan Konseling
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Cetak dokumen resmi lengkap dengan Kop Madrasah atau simpan langsung ke Arsip Dokumen.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="outline"
                icon={<FileSpreadsheet className="h-4 w-4" />}
                onClick={handleExportBkExcel}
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
                onClick={handlePrintBkReport}
              >
                Cetak / Unduh Word &amp; PDF
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Bidang Masalah Breakdown */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Distribusi Bidang Pembinaan &amp; Masalah
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {scopedCases.length} total catatan
                </span>
              </div>
              <div className="space-y-3">
                {analytics.byBidang.map((row) => {
                  const pctWidth = Math.round((row.count / analytics.maxBidang) * 100);
                  return (
                    <div key={row.bidang} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">{row.bidang}</span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                          {row.count} kasus
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--app-primary)] transition-all"
                          style={{ width: `${row.count === 0 ? 0 : Math.max(6, pctWidth)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Jenis Layanan Breakdown */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Rekapitulasi Jenis Layanan BK
                </h3>
                <Award className="h-4 w-4 text-[var(--app-primary)]" />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {analytics.byLayanan.map((row) => (
                  <div
                    key={row.layanan}
                    className="flex items-center justify-between py-2.5 text-sm"
                  >
                    <span className="text-slate-700 dark:text-slate-300">{row.layanan}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {row.count} sesi
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Class Summary Table */}
          <section className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rekapitulasi Pembinaan per Rombongan Belajar
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-left text-sm">
                <thead className="bg-slate-50/80 dark:bg-slate-800/65 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Kelas / Rombel</th>
                    <th className="px-4 py-3 text-right">Siswa Aktif</th>
                    <th className="px-4 py-3 text-right">Total Catatan BK</th>
                    <th className="px-4 py-3 text-right">Kasus Aktif</th>
                    <th className="px-4 py-3 text-right">Perlu Perhatian</th>
                    <th className="px-4 py-3 text-right">Rata-rata Skor Disiplin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.byClass.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        Belum ada data kelas.
                      </td>
                    </tr>
                  ) : (
                    analytics.byClass.map((row) => (
                      <tr key={row.classId} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50">
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.className}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                          {row.studentCount}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-800 dark:text-slate-100">
                          {row.totalCases}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-amber-700 dark:text-amber-400 font-medium">
                          {row.openCases}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {row.attentionCount}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {row.avgSkor}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* MODAL: CREATE / EDIT BK CASE */}
      <Modal
        open={caseModalOpen}
        onClose={() => setCaseModalOpen(false)}
        title={editingCase ? 'Edit Catatan Layanan BK' : 'Catat Layanan / Kasus BK Baru'}
        subtitle="Dokumentasikan layanan konseling, pembinaan kedisiplinan, atau apresiasi prestasi siswa MI."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSaveCase} className="space-y-5">
          {!editingCase && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Sparkles className="h-3.5 w-3.5 text-[var(--app-primary)]" />
                <span>Isi Cepat Template Khas Madrasah:</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {BK_PRESET_TEMPLATES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setCaseForm((prev) => ({
                        ...prev,
                        jenis_entry: preset.jenis_entry,
                        layanan_bk: preset.layanan_bk,
                        bidang_masalah: preset.bidang_masalah,
                        tingkat_urgensi: preset.tingkat_urgensi,
                        judul_kasus: preset.judul_kasus,
                        keluhan_deskripsi: preset.keluhan_deskripsi,
                        tindakan_penanganan: preset.tindakan_penanganan,
                        poin_perubahan: preset.poin_perubahan,
                        perlu_panggil_ortu: preset.perlu_panggil_ortu,
                      }))
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-[var(--app-primary)] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-[var(--app-primary)] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Peserta Didik"
              required
              value={caseForm.student_id}
              onChange={(e) => {
                const stId = e.target.value;
                const st = studentMap.get(stId);
                setCaseForm((prev) => ({
                  ...prev,
                  student_id: stId,
                  class_id: st?.class_id ?? prev.class_id ?? '',
                }));
              }}
              options={[
                { value: '', label: '— Pilih Siswa —' },
                ...students.map((st) => {
                  const cls = st.class_id ? classMap.get(st.class_id) : undefined;
                  return {
                    value: st.id,
                    label: `${st.nama_lengkap}${cls ? ` (${formatClassLabel(cls, 'space')})` : ''}`,
                  };
                }),
              ]}
            />
            <Input
              label="Tanggal Layanan"
              type="date"
              required
              value={caseForm.tanggal}
              onChange={(e) => setCaseForm((prev) => ({ ...prev, tanggal: e.target.value }))}
            />
            <Select
              label="Jenis Entri BK"
              value={caseForm.jenis_entry}
              onChange={(e) =>
                setCaseForm((prev) => ({
                  ...prev,
                  jenis_entry: e.target.value as BkJenisEntry,
                  poin_perubahan:
                    e.target.value === 'Prestasi_Apresiasi' && prev.poin_perubahan <= 0
                      ? 10
                      : e.target.value === 'Pelanggaran' && prev.poin_perubahan >= 0
                      ? -5
                      : prev.poin_perubahan,
                }))
              }
              options={JENIS_OPTIONS}
            />
            <Select
              label="Jenis Layanan BK"
              value={caseForm.layanan_bk}
              onChange={(e) =>
                setCaseForm((prev) => ({ ...prev, layanan_bk: e.target.value as BkLayananType }))
              }
              options={LAYANAN_OPTIONS.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Bidang Pembinaan / Masalah"
              value={caseForm.bidang_masalah}
              onChange={(e) =>
                setCaseForm((prev) => ({
                  ...prev,
                  bidang_masalah: e.target.value as BkBidangType,
                }))
              }
              options={BIDANG_OPTIONS.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Tingkat Urgensi"
              value={caseForm.tingkat_urgensi}
              onChange={(e) =>
                setCaseForm((prev) => ({
                  ...prev,
                  tingkat_urgensi: e.target.value as BkUrgency,
                }))
              }
              options={URGENCY_OPTIONS.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Guru BK / Konselor / Wali Kelas"
              value={caseForm.teacher_id ?? ''}
              onChange={(e) =>
                setCaseForm((prev) => ({ ...prev, teacher_id: e.target.value }))
              }
              options={[
                { value: '', label: '— Pilih Guru —' },
                ...teachers.map((t) => ({
                  value: t.id,
                  label: `${t.nama_lengkap} (${t.jabatan})`,
                })),
              ]}
            />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Status Kasus"
                value={caseForm.status_kasus}
                onChange={(e) =>
                  setCaseForm((prev) => ({
                    ...prev,
                    status_kasus: e.target.value as BkCaseStatus,
                  }))
                }
                options={CASE_STATUS_OPTIONS.map((v) => ({ value: v, label: v }))}
              />
              <Input
                label="Poin (+/-)"
                type="number"
                value={String(caseForm.poin_perubahan)}
                onChange={(e) =>
                  setCaseForm((prev) => ({
                    ...prev,
                    poin_perubahan: Number(e.target.value) || 0,
                  }))
                }
                hint="- Pelanggaran, + Apresiasi"
              />
            </div>
          </div>

          <Input
            label="Judul Kasus / Topik Layanan"
            required
            placeholder="Contoh: Pendampingan Kedisiplinan Masuk Kelas & Shalat Dhuha"
            value={caseForm.judul_kasus}
            onChange={(e) => setCaseForm((prev) => ({ ...prev, judul_kasus: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Deskripsi Kondisi / Keluhan
              </label>
              <textarea
                rows={3}
                value={caseForm.keluhan_deskripsi}
                onChange={(e) =>
                  setCaseForm((prev) => ({ ...prev, keluhan_deskripsi: e.target.value }))
                }
                placeholder="Uraikan gejala, perilaku, atau latar situasi peserta didik..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Faktor Penyebab (Internal / Lingkungan)
              </label>
              <textarea
                rows={3}
                value={caseForm.faktor_penyebab}
                onChange={(e) =>
                  setCaseForm((prev) => ({ ...prev, faktor_penyebab: e.target.value }))
                }
                placeholder="Faktor keluarga, teman sebaya, kebiasaan belajar, kesehatan, dll."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tindakan Penanganan / Pendekatan Konseling
              </label>
              <textarea
                rows={3}
                value={caseForm.tindakan_penanganan}
                onChange={(e) =>
                  setCaseForm((prev) => ({ ...prev, tindakan_penanganan: e.target.value }))
                }
                placeholder="Langkah bimbingan, nasehat, mediasi, atau pembinaan karakter..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Kesepakatan &amp; Rencana Tindak Lanjut
              </label>
              <textarea
                rows={3}
                value={caseForm.kesepakatan_tindak_lanjut}
                onChange={(e) =>
                  setCaseForm((prev) => ({
                    ...prev,
                    kesepakatan_tindak_lanjut: e.target.value,
                  }))
                }
                placeholder="Komitmen siswa, peran wali kelas & orang tua..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 items-end">
            <Input
              label="Target Tanggal Evaluasi"
              type="date"
              value={caseForm.tanggal_tindak_lanjut ?? ''}
              onChange={(e) =>
                setCaseForm((prev) => ({ ...prev, tanggal_tindak_lanjut: e.target.value }))
              }
            />
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={caseForm.perlu_panggil_ortu}
                onChange={(e) =>
                  setCaseForm((prev) => ({ ...prev, perlu_panggil_ortu: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[var(--app-primary)]"
              />
              <span>Perlu panggil orang tua</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={caseForm.rahasia}
                onChange={(e) =>
                  setCaseForm((prev) => ({ ...prev, rahasia: e.target.checked }))
                }
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[var(--app-primary)]"
              />
              <span>Tandai rahasia konselor</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setCaseModalOpen(false)} disabled={caseSaving}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={caseSaving}>
              {editingCase ? 'Simpan Perubahan' : 'Simpan Catatan BK'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: CREATE / EDIT SCHEDULE */}
      <Modal
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title={editingSchedule ? 'Edit Jadwal Layanan BK' : 'Buat Jadwal Konseling / Panggilan Ortu'}
        subtitle="Atur jadwal pertemuan, undangan resmi orang tua/wali, atau rencana kunjungan rumah."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Jenis Agenda"
              value={scheduleForm.jenis_kegiatan}
              onChange={(e) => {
                const val = e.target.value as BkScheduleType;
                setScheduleForm((prev) => ({
                  ...prev,
                  jenis_kegiatan: val,
                  lokasi:
                    val === 'Home Visit'
                      ? 'Rumah Orang Tua / Wali Siswa'
                      : prev.lokasi === 'Rumah Orang Tua / Wali Siswa'
                      ? 'Ruang BK Madrasah'
                      : prev.lokasi,
                }));
              }}
              options={SCHEDULE_TYPE_OPTIONS.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Status Jadwal"
              value={scheduleForm.status_jadwal}
              onChange={(e) =>
                setScheduleForm((prev) => ({
                  ...prev,
                  status_jadwal: e.target.value as BkScheduleStatus,
                }))
              }
              options={SCHEDULE_STATUS_OPTIONS.map((v) => ({ value: v, label: v }))}
            />
            <Select
              label="Peserta Didik (Opsional untuk Klasikal)"
              value={scheduleForm.student_id ?? ''}
              onChange={(e) => {
                const stId = e.target.value;
                const st = stId ? studentMap.get(stId) : undefined;
                setScheduleForm((prev) => ({
                  ...prev,
                  student_id: stId,
                  class_id: st?.class_id ?? prev.class_id ?? '',
                  peserta_wali: st?.nama_orang_tua || prev.peserta_wali,
                }));
              }}
              options={[
                { value: '', label: '— Klasikal / Tidak Spesifik Siswa —' },
                ...students.map((st) => {
                  const cls = st.class_id ? classMap.get(st.class_id) : undefined;
                  return {
                    value: st.id,
                    label: `${st.nama_lengkap}${cls ? ` (${formatClassLabel(cls, 'space')})` : ''}`,
                  };
                }),
              ]}
            />
            <Input
              label="Nama Orang Tua / Wali Ditemui"
              value={scheduleForm.peserta_wali}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, peserta_wali: e.target.value }))
              }
              placeholder="Contoh: Bapak Ahmad Fauzi"
            />
            <Input
              label="Tanggal"
              type="date"
              required
              value={scheduleForm.tanggal}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, tanggal: e.target.value }))
              }
            />
            <Input
              label="Waktu Mulai (WIB)"
              type="time"
              required
              value={scheduleForm.waktu_mulai}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, waktu_mulai: e.target.value }))
              }
            />
            <Input
              label="Lokasi Pertemuan"
              required
              value={scheduleForm.lokasi}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, lokasi: e.target.value }))
              }
              placeholder="Ruang BK Madrasah / Rumah Wali Murid"
            />
            <Input
              label="Nomor Surat (untuk Cetak Resmi)"
              value={scheduleForm.nomor_surat}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, nomor_surat: e.target.value }))
              }
              placeholder="001/BK-MI/2026"
            />
          </div>

          <Input
            label="Topik / Agenda Pertemuan"
            required
            value={scheduleForm.topik_agenda}
            onChange={(e) =>
              setScheduleForm((prev) => ({ ...prev, topik_agenda: e.target.value }))
            }
            placeholder="Contoh: Konsultasi Pembinaan Kehadiran & Semangat Belajar"
          />

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Catatan Persiapan / Hasil Pertemuan
            </label>
            <textarea
              rows={3}
              value={scheduleForm.catatan_hasil}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, catatan_hasil: e.target.value }))
              }
              placeholder="Catat poin penting pertemuan atau kesepakatan dengan orang tua..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:border-[var(--app-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--app-primary-ring)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button
              variant="outline"
              onClick={() => setScheduleModalOpen(false)}
              disabled={scheduleSaving}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={scheduleSaving}>
              {editingSchedule ? 'Simpan Perubahan' : 'Simpan Jadwal BK'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* CONFIRM DELETE DIALOG */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteTarget?.type === 'case' ? 'Hapus Catatan BK?' : 'Hapus Jadwal Layanan BK?'}
        description={`Data "${deleteTarget?.label ?? ''}" akan dihapus permanen dari sistem. Tindakan ini tidak dapat dibatalkan.`}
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
