import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar as CalendarIcon,
  Clock,
  Edit,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  School,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { academicYearService } from '../services/academicYearService';
import { classService } from '../services/classService';
import { madrasahService } from '../services/madrasahService';
import { subjectService } from '../services/subjectService';
import { teacherScheduleService } from '../services/teacherScheduleService';
import { teacherService } from '../services/teacherService';
import type {
  AcademicYear,
  DocumentBlock,
  FaseType,
  HariMengajarType,
  LearningObjective,
  Madrasah,
  SchoolClass,
  SemesterType,
  Subject,
  Teacher,
  TeacherScheduleItem,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';

const DAYS_OF_WEEK: HariMengajarType[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

interface TeacherSchedulePageProps {
  onNavigate?: (route: AppRouteKey) => void;
}

export function TeacherSchedulePage({ onNavigate }: TeacherSchedulePageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    loadingMaster,
    subjects: contextSubjects,
    draftContext,
    setActiveSubject,
  } = useLearningContext();

  const [schedules, setSchedules] = useState<TeacherScheduleItem[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [madrasahList, setMadrasahList] = useState<Madrasah[]>([]);
  const [learningObjectives, setLearningObjectives] = useState<LearningObjective[]>([]);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'matrix' | 'list'>('matrix');

  // Filters
  const [filterTeacherId, setFilterTeacherId] = useState<string>('');
  const [filterClassId, setFilterClassId] = useState<string>('');
  const [filterSubjectId, setFilterSubjectId] = useState<string>('');
  const [filterSemester, setFilterSemester] = useState<SemesterType | ''>('');
  const [filterAcademicYearId, setFilterAcademicYearId] = useState<string>('');
  const [filterDay, setFilterDay] = useState<HariMengajarType | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const initializedAyRef = useRef(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<TeacherScheduleItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    teacher_id: '',
    class_id: '',
    subject_id: '',
    academic_year_id: '',
    semester: 'Ganjil' as SemesterType,
    hari: 'Senin' as HariMengajarType,
    waktu_mulai: '07:30',
    waktu_selesai: '09:00',
    jam_ke: '1-2',
    jp_count: 2,
    ruangan: 'Kelas Utama',
    catatan_materi: '',
    linked_tp_ids: [] as string[],
  });

  // Delete Confirm Dialog
  const [deleteTarget, setDeleteTarget] = useState<TeacherScheduleItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Print Preview Modal
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const [schedRes, teacherRes, classRes, subjRes, ayRes, madRes, tpList] = await Promise.all([
        teacherScheduleService.list({
          teacherId: filterTeacherId || undefined,
          classId: filterClassId || undefined,
          subjectId: filterSubjectId || undefined,
          semester: filterSemester || undefined,
          academicYearId: filterAcademicYearId || undefined,
          hari: filterDay || undefined,
        }),
        teacherService.list(user.uid),
        classService.list(user.uid),
        subjectService.list(user.uid),
        academicYearService.list(user.uid),
        madrasahService.list(user.uid),
        teacherScheduleService.listTp(user.uid),
      ]);

      setSchedules(schedRes);
      setTeachers(teacherRes);
      setClasses(classRes);
      setSubjects(subjRes);
      setAcademicYears(ayRes);
      setMadrasahList(madRes);
      setLearningObjectives(tpList);

      if (!initializedAyRef.current) {
        initializedAyRef.current = true;
        const activeAy = ayRes.find((a) => a.is_active);
        if (activeAy) {
          setFilterAcademicYearId(activeAy.id);
        }
      }
    } catch (error) {
      console.error('Failed to load schedule data:', error);
      showToast({ variant: 'error', title: 'Gagal memuat data jadwal mengajar.' });
    } finally {
      setLoading(false);
    }
  }, [
    user,
    filterTeacherId,
    filterClassId,
    filterSubjectId,
    filterSemester,
    filterAcademicYearId,
    filterDay,
    showToast,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!loadingMaster) {
      setSubjects(contextSubjects);
    }
  }, [loadingMaster, contextSubjects]);

  const madrasah = madrasahList[0] ?? null;

  // Build map of TP keys (`${tp.id}-${idx}`) to readable labels
  const tpLabelMap = useMemo(() => {
    const map = new Map<string, { kode_tp: string; tujuan: string; materi: string }>();
    for (const tp of learningObjectives) {
      (tp.items || []).forEach((item, idx) => {
        map.set(`${tp.id}-${idx}`, {
          kode_tp: item.kode_tp,
          tujuan: item.tujuan,
          materi: item.materi,
        });
      });
    }
    return map;
  }, [learningObjectives]);

  const handleOpenCreate = () => {
    setEditingSchedule(null);
    const activeAy = academicYears.find((a) => a.is_active);
    setFormData({
      teacher_id: filterTeacherId || teachers[0]?.id || '',
      class_id: filterClassId || classes[0]?.id || '',
      subject_id: filterSubjectId || draftContext.subject_id || subjects[0]?.id || '',
      academic_year_id: filterAcademicYearId || activeAy?.id || academicYears[0]?.id || '',
      semester: filterSemester || activeAy?.semester || 'Ganjil',
      hari: filterDay || 'Senin',
      waktu_mulai: '07:30',
      waktu_selesai: '09:00',
      jam_ke: '1-2',
      jp_count: 2,
      ruangan: 'Kelas Utama',
      catatan_materi: '',
      linked_tp_ids: [],
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: TeacherScheduleItem) => {
    setEditingSchedule(item);
    setFormData({
      teacher_id: item.teacher_id ?? '',
      class_id: item.class_id ?? '',
      subject_id: item.subject_id ?? '',
      academic_year_id: item.academic_year_id ?? '',
      semester: item.semester,
      hari: item.hari,
      waktu_mulai: item.waktu_mulai,
      waktu_selesai: item.waktu_selesai,
      jam_ke: item.jam_ke || '1-2',
      jp_count: item.jp_count || 2,
      ruangan: item.ruangan ?? '',
      catatan_materi: item.catatan_materi ?? '',
      linked_tp_ids: item.linked_tp_ids ?? [],
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingSchedule) {
        await teacherScheduleService.update(editingSchedule.id, formData);
        showToast({ variant: 'success', title: 'Jadwal mengajar berhasil diperbarui.' });
      } else {
        await teacherScheduleService.create(formData);
        showToast({ variant: 'success', title: 'Jadwal mengajar baru berhasil ditambahkan.' });
      }
      setIsModalOpen(false);
      await loadData();
    } catch (error) {
      console.error('Failed to save schedule:', error);
      showToast({ variant: 'error', title: 'Gagal menyimpan jadwal mengajar.' });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await teacherScheduleService.remove(deleteTarget.id);
      showToast({ variant: 'success', title: 'Jadwal berhasil dihapus.' });
      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error('Failed to delete schedule:', error);
      showToast({ variant: 'error', title: 'Gagal menghapus jadwal.' });
    } finally {
      setDeleting(false);
    }
  };

  const getTeacherName = useCallback(
    (id?: string | null) => teachers.find((t) => t.id === id)?.nama_lengkap ?? '-',
    [teachers]
  );
  const getClassName = useCallback(
    (id?: string | null) => {
      const cls = classes.find((c) => c.id === id);
      return cls ? `${cls.tingkat} - ${cls.nama_rombel}` : '-';
    },
    [classes]
  );
  const getSubjectName = useCallback(
    (id?: string | null) => subjects.find((s) => s.id === id)?.nama_mapel ?? '-',
    [subjects]
  );

  const filteredSchedules = useMemo(() => {
    return schedules.filter((s) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const tName = getTeacherName(s.teacher_id).toLowerCase();
        const cName = getClassName(s.class_id).toLowerCase();
        const sName = getSubjectName(s.subject_id).toLowerCase();
        const room = (s.ruangan || '').toLowerCase();
        if (!tName.includes(q) && !cName.includes(q) && !sName.includes(q) && !room.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [schedules, searchQuery, getTeacherName, getClassName, getSubjectName]);

  const activeAy =
    academicYears.find((a) => a.id === filterAcademicYearId) ??
    academicYears.find((a) => a.is_active) ??
    academicYears[0];

  const documentBlocks: DocumentBlock[] = useMemo(() => {
    const totalJp = filteredSchedules.reduce((sum, s) => sum + (s.jp_count || 0), 0);
    const totalLinkedTp = filteredSchedules.reduce(
      (sum, s) => sum + (s.linked_tp_ids?.length || 0),
      0
    );

    const scheduleRows = filteredSchedules.map((s, idx) => {
      const tpTexts = (s.linked_tp_ids || [])
        .map((key) => {
          const found = tpLabelMap.get(key);
          return found ? `[${found.kode_tp}] ${found.tujuan}` : key;
        })
        .join('; ');
      return [
        String(idx + 1),
        s.hari,
        `Jam ke-${s.jam_ke} (${s.waktu_mulai}–${s.waktu_selesai})`,
        `${s.jp_count} JP`,
        getSubjectName(s.subject_id),
        getClassName(s.class_id),
        getTeacherName(s.teacher_id),
        tpTexts || '—',
      ];
    });

    return [
      {
        id: 'sched-meta-h',
        type: 'heading',
        text: 'Identitas & Ringkasan Jadwal Mengajar',
      },
      {
        id: 'sched-meta-t',
        type: 'table',
        headers: ['Komponen', 'Keterangan'],
        rows: [
          ['Madrasah', madrasah?.nama_madrasah || '—'],
          [
            'Tahun Pelajaran / Semester',
            `${activeAy?.tahun_pelajaran || '—'} · Semester ${filterSemester || activeAy?.semester || 'Ganjil'}`,
          ],
          ['Total Sesi Terjadwal', `${filteredSchedules.length} Sesi (${totalJp} JP)`],
          ['Total Tujuan Pembelajaran (TP) Tersinkron', `${totalLinkedTp} TP`],
        ],
      },
      {
        id: 'sched-main-h',
        type: 'heading',
        text: 'Matriks Jadwal Mengajar & Sinkronisasi Tujuan Pembelajaran (TP)',
      },
      {
        id: 'sched-main-t',
        type: 'table',
        headers: [
          'No',
          'Hari',
          'Waktu / Jam Ke',
          'JP',
          'Mata Pelajaran',
          'Kelas',
          'Guru Pengampu',
          'TP Tersinkron',
        ],
        rows: scheduleRows.length > 0 ? scheduleRows : [['—', '—', '—', '—', 'Belum ada jadwal', '—', '—', '—']],
      },
    ];
  }, [
    filteredSchedules,
    tpLabelMap,
    madrasah,
    activeAy,
    filterSemester,
    getSubjectName,
    getClassName,
    getTeacherName,
  ]);

  const handleArchive = async () => {
    if (!user) return;
    try {
      const judulDoc = `Jadwal Mengajar & Sinkronisasi TP — ${activeAy?.tahun_pelajaran ?? 'Tahun Pelajaran Berjalan'}`;
      const selectedClass = classes.find((c) => c.id === filterClassId);
      const fase: FaseType = selectedClass?.fase ?? 'B';

      await teacherScheduleService.archiveScheduleDocument({
        userId: user.uid,
        judul: judulDoc,
        madrasahId: madrasah?.id ?? null,
        teacherId: filterTeacherId || null,
        academicYearId: filterAcademicYearId || activeAy?.id || null,
        semester: filterSemester || activeAy?.semester || 'Ganjil',
        fase,
        ringkasan: `Arsip jadwal mengajar formal madrasah dengan ${filteredSchedules.length} alokasi sesi pembelajaran dan sinkronisasi Tujuan Pembelajaran (TP).`,
        blocks: documentBlocks,
      });

      showToast({ variant: 'success', title: 'Jadwal mengajar berhasil diarsipkan ke Arsip Dokumen.' });
    } catch (error) {
      console.error('Failed to archive schedule:', error);
      showToast({ variant: 'error', title: 'Gagal mengarsipkan jadwal mengajar.' });
    }
  };

  // Filter TP list in modal to prioritize matching subject/class if selected
  const filteredLearningObjectives = useMemo(() => {
    if (!formData.subject_id && !formData.class_id) return learningObjectives;
    const matched = learningObjectives.filter((tp) => {
      const matchSubj = !formData.subject_id || !tp.subject_id || tp.subject_id === formData.subject_id;
      const matchCls = !formData.class_id || !tp.class_id || tp.class_id === formData.class_id;
      return matchSubj && matchCls;
    });
    return matched.length > 0 ? matched : learningObjectives;
  }, [learningObjectives, formData.subject_id, formData.class_id]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner Header */}
      <div className="rounded-2xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-emerald-100 backdrop-blur-sm mb-2">
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Administrasi & Kurikulum Madrasah</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">Jadwal Mengajar &amp; Sinkronisasi TP</h1>
            <p className="text-sm text-emerald-100 mt-1 max-w-2xl">
              Kelola jadwal tatap muka mingguan guru, integrasikan alokasi kelas dan mata pelajaran, serta sinkronkan Tujuan Pembelajaran (TP) langsung ke Administrasi Guru.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {onNavigate && (
              <Button
                variant="outline"
                onClick={() => onNavigate('administrasi-guru')}
                className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              >
                <FileSpreadsheet className="h-4 w-4 mr-2" />
                Administrasi Guru
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => setIsPrintModalOpen(true)}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <Printer className="h-4 w-4 mr-2" />
              Cetak / PDF / Word
            </Button>
            <Button
              variant="outline"
              onClick={handleArchive}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <FileText className="h-4 w-4 mr-2" />
              Arsip Dokumen
            </Button>
            <Button
              onClick={handleOpenCreate}
              className="bg-amber-400 text-slate-900 dark:text-slate-100 hover:bg-amber-300 font-semibold shadow"
            >
              <Plus className="h-4 w-4 mr-2" />
              Tambah Jadwal
            </Button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Cari Guru / Kelas / Mapel</label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Ketik kata kunci..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Tahun Pelajaran</label>
            <select
              value={filterAcademicYearId}
              onChange={(e) => setFilterAcademicYearId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Semua Tahun</option>
              {academicYears.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.tahun_pelajaran} ({ay.semester})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Filter Guru</label>
            <select
              value={filterTeacherId}
              onChange={(e) => setFilterTeacherId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Semua Guru</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama_lengkap}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Filter Kelas</label>
            <select
              value={filterClassId}
              onChange={(e) => setFilterClassId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.tingkat} - {c.nama_rombel}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">Hari &amp; Semester</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={filterDay}
                onChange={(e) => setFilterDay(e.target.value as HariMengajarType | '')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Semua Hari</option>
                {DAYS_OF_WEEK.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
              <select
                value={filterSemester}
                onChange={(e) => setFilterSemester(e.target.value as SemesterType | '')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Semester</option>
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>

          <div className="flex items-end">
            <div className="flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-1 w-full">
              <button
                type="button"
                onClick={() => setActiveTab('matrix')}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'matrix' ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Matriks
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('list')}
                className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'list' ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Daftar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main View Area */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-700" />
        </div>
      ) : activeTab === 'matrix' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {DAYS_OF_WEEK.map((day) => {
            const daySchedules = filteredSchedules
              .filter((s) => s.hari === day)
              .sort((a, b) => a.waktu_mulai.localeCompare(b.waktu_mulai));

            return (
              <div
                key={day}
                className="flex flex-col h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm border-t-4 border-t-emerald-600 overflow-hidden"
              >
                <div className="p-4 bg-emerald-50/50 dark:bg-emerald-950/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-base font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                    {day}
                  </h3>
                  <span className="rounded-full bg-white dark:bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                    {daySchedules.length} Sesi
                  </span>
                </div>
                <div className="flex-1 p-4 space-y-3">
                  {daySchedules.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6 italic">
                      Tidak ada jadwal pada hari {day}.
                    </p>
                  ) : (
                    daySchedules.map((s) => (
                      <div
                        key={s.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-xs hover:shadow-md transition space-y-2 group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/65 px-2 py-0.5 rounded">
                            <Clock className="h-3 w-3" />
                            Jam {s.jam_ke || '-'} · {s.waktu_mulai}–{s.waktu_selesai} ({s.jp_count} JP)
                          </span>
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                            {s.ruangan || 'Kelas'}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{getSubjectName(s.subject_id)}</h4>
                          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                            <School className="h-3.5 w-3.5" />
                            Kelas: {getClassName(s.class_id)}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1 mt-0.5">
                            <UserCheck className="h-3.5 w-3.5" />
                            Guru: {getTeacherName(s.teacher_id)}
                          </p>
                        </div>

                        {s.linked_tp_ids && s.linked_tp_ids.length > 0 && (
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                            <span className="text-[10px] font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/45 px-2 py-0.5 rounded inline-flex items-center gap-1">
                              <BookOpen className="h-3 w-3" />
                              {s.linked_tp_ids.length} TP Tersinkron:
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {s.linked_tp_ids.slice(0, 3).map((tpKey) => {
                                const info = tpLabelMap.get(tpKey);
                                return (
                                  <span
                                    key={tpKey}
                                    title={info?.tujuan || tpKey}
                                    className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300"
                                  >
                                    {info?.kode_tp || tpKey}
                                  </span>
                                );
                              })}
                              {s.linked_tp_ids.length > 3 && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                  +{s.linked_tp_ids.length - 3} lainnya
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(s)}
                            className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                            title="Edit Jadwal"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                            title="Hapus Jadwal"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 uppercase font-semibold border-b border-slate-200 dark:border-slate-800">
                  <th className="p-3 text-center">No</th>
                  <th className="p-3 text-center">Hari</th>
                  <th className="p-3 text-center">Jam Ke / Waktu</th>
                  <th className="p-3 text-center">JP</th>
                  <th className="p-3">Mata Pelajaran</th>
                  <th className="p-3 text-center">Kelas</th>
                  <th className="p-3">Guru Pengampu</th>
                  <th className="p-3 text-center">Semester</th>
                  <th className="p-3 text-center">Sinkron TP</th>
                  <th className="p-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-slate-800 dark:text-slate-100">
                {filteredSchedules.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-8 text-slate-400 italic">
                      Tidak ada data jadwal mengajar yang ditemukan.
                    </td>
                  </tr>
                ) : (
                  filteredSchedules.map((s, idx) => (
                    <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/80">
                      <td className="p-3 text-center font-medium">{idx + 1}</td>
                      <td className="p-3 text-center font-bold text-emerald-800 dark:text-emerald-300">{s.hari}</td>
                      <td className="p-3 text-center">
                        Jam {s.jam_ke || '-'} · {s.waktu_mulai}–{s.waktu_selesai}
                      </td>
                      <td className="p-3 text-center">{s.jp_count} JP</td>
                      <td className="p-3 font-semibold">{getSubjectName(s.subject_id)}</td>
                      <td className="p-3 text-center font-medium">{getClassName(s.class_id)}</td>
                      <td className="p-3">{getTeacherName(s.teacher_id)}</td>
                      <td className="p-3 text-center">{s.semester}</td>
                      <td className="p-3 text-center">
                        <span className="rounded-full bg-teal-50 dark:bg-teal-950/45 px-2 py-0.5 text-teal-800 dark:text-teal-300 font-medium border border-teal-200 dark:border-teal-800/70 text-[10px]">
                          {s.linked_tp_ids?.length ?? 0} TP
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(s)}
                            className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
                            title="Edit"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Add / Edit */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingSchedule ? 'Edit Jadwal Mengajar' : 'Tambah Jadwal Mengajar & Sinkronisasi TP'}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Guru Pengampu</label>
              <select
                required
                value={formData.teacher_id}
                onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Pilih Guru</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama_lengkap}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tahun Pelajaran</label>
              <select
                value={formData.academic_year_id}
                onChange={(e) => setFormData({ ...formData, academic_year_id: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Pilih Tahun Pelajaran</option>
                {academicYears.map((ay) => (
                  <option key={ay.id} value={ay.id}>
                    {ay.tahun_pelajaran} ({ay.semester})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Kelas</label>
              <select
                required
                value={formData.class_id}
                onChange={(e) => setFormData({ ...formData, class_id: e.target.value })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Pilih Kelas</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.tingkat} - {c.nama_rombel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Mata Pelajaran</label>
              <select
                required
                value={formData.subject_id}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setFormData({ ...formData, subject_id: nextId });
                  if (nextId) {
                    setActiveSubject(nextId);
                  }
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Pilih Mata Pelajaran</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama_mapel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Hari Mengajar</label>
              <select
                required
                value={formData.hari}
                onChange={(e) => setFormData({ ...formData, hari: e.target.value as HariMengajarType })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {DAYS_OF_WEEK.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Semester</label>
              <select
                value={formData.semester}
                onChange={(e) => setFormData({ ...formData, semester: e.target.value as SemesterType })}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Jam Ke</label>
                <input
                  type="text"
                  required
                  value={formData.jam_ke}
                  onChange={(e) => setFormData({ ...formData, jam_ke: e.target.value })}
                  placeholder="1-2"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Jumlah JP</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={formData.jp_count}
                  onChange={(e) => setFormData({ ...formData, jp_count: Number(e.target.value) || 1 })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Jam Mulai</label>
                <input
                  type="time"
                  required
                  value={formData.waktu_mulai}
                  onChange={(e) => setFormData({ ...formData, waktu_mulai: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Jam Selesai</label>
                <input
                  type="time"
                  required
                  value={formData.waktu_selesai}
                  onChange={(e) => setFormData({ ...formData, waktu_selesai: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Ruangan / Lokasi</label>
              <input
                type="text"
                value={formData.ruangan}
                onChange={(e) => setFormData({ ...formData, ruangan: e.target.value })}
                placeholder="Contoh: Kelas 4A / Lab Komputer"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {/* TP Synchronization Section */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
              Sinkronisasi Tujuan Pembelajaran (TP) dari Kurikulum
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              Pilih Tujuan Pembelajaran yang akan dicapai pada sesi mengajar ini untuk integrasi otomatis ke Administrasi Guru.
            </p>
            <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-2 space-y-2">
              {filteredLearningObjectives.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-3 italic">
                  Belum ada data Tujuan Pembelajaran (TP). Buat TP terlebih dahulu di menu Perencanaan.
                </p>
              ) : (
                filteredLearningObjectives.map((tp) => (
                  <div key={tp.id} className="space-y-1">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300">{tp.judul}</p>
                    {(tp.items || []).map((item, idx) => {
                      const tpKey = `${tp.id}-${idx}`;
                      const isSelected = formData.linked_tp_ids.includes(tpKey);
                      return (
                        <div
                          key={tpKey}
                          onClick={() => {
                            const updated = isSelected
                              ? formData.linked_tp_ids.filter((id) => id !== tpKey)
                              : [...formData.linked_tp_ids, tpKey];
                            setFormData({ ...formData, linked_tp_ids: updated });
                          }}
                          className={`cursor-pointer rounded-lg p-2 text-xs transition border flex items-start gap-2 ${
                            isSelected
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700/80 text-emerald-900 dark:text-emerald-200 font-medium'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="mt-0.5 rounded text-emerald-700 dark:text-emerald-400 focus:ring-emerald-500"
                          />
                          <div className="flex-1">
                            <span className="font-bold text-[11px] text-emerald-800 dark:text-emerald-300 mr-2">[{item.kode_tp}]</span>
                            <span>{item.tujuan}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Catatan / Materi Pembelajaran</label>
            <textarea
              rows={2}
              value={formData.catatan_materi}
              onChange={(e) => setFormData({ ...formData, catatan_materi: e.target.value })}
              placeholder="Catatan tambahan materi atau perangkat ajar..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving} className="bg-emerald-700 text-white hover:bg-emerald-800">
              Simpan Jadwal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Print / Export Preview Modal */}
      <PrintPreviewModal
        open={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="Jadwal Mengajar & Sinkronisasi Tujuan Pembelajaran (TP)"
        subtitle={
          filterTeacherId
            ? `Guru: ${getTeacherName(filterTeacherId)}`
            : filterClassId
            ? `Kelas: ${getClassName(filterClassId)}`
            : 'Seluruh Guru & Rombel Madrasah'
        }
        periodLabel={
          activeAy
            ? `Tahun Pelajaran ${activeAy.tahun_pelajaran} · Semester ${filterSemester || activeAy.semester}`
            : undefined
        }
        blocks={documentBlocks}
      />

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Jadwal Mengajar?"
        description={
          deleteTarget
            ? `Hapus jadwal ${getSubjectName(deleteTarget.subject_id)} (${deleteTarget.hari}, ${deleteTarget.waktu_mulai}–${deleteTarget.waktu_selesai})?`
            : ''
        }
      />
    </div>
  );
}
