import { attendanceService, computeAttendanceRecap } from '../services/attendanceService';
import { bkService, computeStudentBkProfiles } from '../services/bkService';
import type { LearningContextInput } from '../services/contextService';
import { curriculumDataService } from '../services/curriculumDataService';
import { documentService } from '../services/documentService';
import {
  buildClassLeger,
  findMatchingGradeRow,
  findMatchingStudentReport,
  gradeRaportService,
  hasGradeRowInput,
} from '../services/gradeRaportService';
import { studentReportService } from '../services/studentReportService';
import { studentService } from '../services/studentService';
import { teacherPerformanceService } from '../services/teacherPerformanceService';
import { teacherScheduleService } from '../services/teacherScheduleService';
import type {
  AcademicCalendar,
  AcademicYear,
  AnnualProgram,
  Assessment,
  BkCase,
  BkSchedule,
  DocumentRecord,
  EffectiveWeekPlan,
  JournalEntryRow,
  LearningCriterion,
  LearningObjective,
  LearningOutcome,
  LearningSequence,
  Madrasah,
  SchoolClass,
  SemesterProgram,
  SemesterType,
  Student,
  StudentAttendanceSession,
  StudentRaportCard,
  StudentReport,
  Subject,
  Teacher,
  TeacherJournal,
  TeacherPerformanceItem,
  TeacherScheduleItem,
  TeachingMaterial,
  TeachingModule,
  Worksheet,
} from '../types/database';
import { dedupeClassText, formatClassLabel } from './format';

export interface CrossMenuDatasets {
  students: Student[];
  schedules: TeacherScheduleItem[];
  cpList: LearningOutcome[];
  tpList: LearningObjective[];
  atpList: LearningSequence[];
  kaldikList: AcademicCalendar[];
  rpeList: EffectiveWeekPlan[];
  protaList: AnnualProgram[];
  promesList: SemesterProgram[];
  kktpList: LearningCriterion[];
  modules: TeachingModule[];
  assessments: Assessment[];
  worksheets: Worksheet[];
  materials: TeachingMaterial[];
  attendanceSessions: StudentAttendanceSession[];
  studentReports: StudentReport[];
  raportCards: StudentRaportCard[];
  bkCases: BkCase[];
  bkSchedules: BkSchedule[];
  performances: TeacherPerformanceItem[];
  journals: TeacherJournal[];
  documents?: DocumentRecord[];
}

export const EMPTY_CROSS_MENU_DATASETS: CrossMenuDatasets = {
  students: [],
  schedules: [],
  cpList: [],
  tpList: [],
  atpList: [],
  kaldikList: [],
  rpeList: [],
  protaList: [],
  promesList: [],
  kktpList: [],
  modules: [],
  assessments: [],
  worksheets: [],
  materials: [],
  attendanceSessions: [],
  studentReports: [],
  raportCards: [],
  bkCases: [],
  bkSchedules: [],
  performances: [],
  journals: [],
  documents: [],
};

export async function fetchAllCrossMenuDatasets(userId: string): Promise<CrossMenuDatasets> {
  const results = await Promise.allSettled([
    curriculumDataService.listJournals(userId),
    studentService.listRaw(userId),
    teacherScheduleService.list(),
    curriculumDataService.listCP(userId),
    curriculumDataService.listTP(userId),
    curriculumDataService.listATP(userId),
    curriculumDataService.listKaldik(userId),
    curriculumDataService.listRPE(userId),
    curriculumDataService.listPROTA(userId),
    curriculumDataService.listPROMES(userId),
    curriculumDataService.listKKTP(userId),
    curriculumDataService.listModules(userId),
    curriculumDataService.listAssessments(userId),
    curriculumDataService.listWorksheets(userId),
    curriculumDataService.listMaterials(userId),
    attendanceService.list(),
    studentReportService.list(userId),
    gradeRaportService.listRaportCards(),
    bkService.listCases(),
    bkService.listSchedules(),
    teacherPerformanceService.list(),
    documentService.listRaw(userId),
  ]);

  const pick = <T,>(idx: number, fallback: T): T => {
    const r = results[idx];
    return r && r.status === 'fulfilled' ? (r.value as T) : fallback;
  };

  return {
    journals: pick(0, []),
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
    documents: pick(21, []),
  };
}

export interface SyncMetaNames {
  madrasah?: Madrasah;
  teacher?: Teacher;
  year?: AcademicYear;
  schoolClass?: SchoolClass;
  subject?: Subject;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
}

export type MenuSourceKey =
  | 'students'
  | 'schedules'
  | 'planning'
  | 'program'
  | 'materials'
  | 'attendance'
  | 'grades'
  | 'bk'
  | 'pkb';

export interface SourceCoverageItem {
  key: MenuSourceKey;
  label: string;
  countText: string;
  totalCount: number;
  isPrimaryForDoc: boolean;
}

export interface SyncedAdminDraftResult {
  judul: string;
  entries: JournalEntryRow[];
  catatan_naratif: string;
  rekomendasi_tindak_lanjut: string;
  matchedSources: string[];
  summaryLine: string;
}

const HARI_ORDER: Record<string, number> = {
  Senin: 1,
  Selasa: 2,
  Rabu: 3,
  Kamis: 4,
  Jumat: 5,
  Sabtu: 6,
};

function clip(text: string | null | undefined, max: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1))}…`;
}

function sanitizeRow(row: JournalEntryRow): JournalEntryRow {
  return {
    kolom_utama: clip(row.kolom_utama || '—', 295),
    waktu_atau_kode: clip(row.waktu_atau_kode || '—', 115),
    uraian: (row.uraian || '—').trim().slice(0, 1990) || '—',
    status_atau_nilai: clip(row.status_atau_nilai || '—', 115),
    catatan: (row.catatan || '').trim().slice(0, 990),
  };
}

function sortByUpdatedDesc<T extends { updatedAt?: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );
}

function pickScopedCurriculum<
  T extends {
    subject_id?: string | null;
    class_id?: string | null;
    fase?: string | null;
    semester?: string | null;
    updatedAt?: string;
  },
>(items: T[], ctx: LearningContextInput): T[] {
  const sorted = sortByUpdatedDesc(items);
  const scored = sorted.map((item) => {
    let score = 0;
    if (ctx.subject_id && item.subject_id === ctx.subject_id) score += 8;
    else if (ctx.subject_id && item.subject_id && item.subject_id !== ctx.subject_id) score -= 5;

    if (ctx.class_id && item.class_id === ctx.class_id) score += 4;
    else if (ctx.class_id && item.class_id && item.class_id !== ctx.class_id) score -= 2;

    if (ctx.fase && item.fase === ctx.fase) score += 2;
    if (ctx.semester && item.semester && item.semester === ctx.semester) score += 2;
    else if (ctx.semester && item.semester && item.semester !== ctx.semester && item.semester !== '1 Tahun') {
      score -= 1;
    }
    return { item, score };
  });

  const preferred = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  if (preferred.length > 0) return preferred.map((s) => s.item);

  // Fallback: at least same subject or any if subject isn't set
  const subjectMatched = ctx.subject_id
    ? sorted.filter((i) => i.subject_id === ctx.subject_id)
    : [];
  if (subjectMatched.length > 0) return subjectMatched;

  return sorted;
}

function resolveScopedContext(datasets: CrossMenuDatasets, ctx: LearningContextInput) {
  const sem: SemesterType = ctx.semester === 'Genap' ? 'Genap' : 'Ganjil';

  // Active students roster (prioritize active class)
  const activeStudents = datasets.students.filter((s) => s.status_siswa === 'Aktif');
  const classRoster = ctx.class_id
    ? activeStudents.filter((s) => s.class_id === ctx.class_id)
    : activeStudents;
  const roster = [...(classRoster.length > 0 ? classRoster : activeStudents)].sort((a, b) =>
    a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
  );
  const rosterIds = new Set(roster.map((s) => s.id));

  // Schedules
  const matchingSchedules = datasets.schedules
    .filter((s) => {
      if (ctx.semester && s.semester && s.semester !== ctx.semester) return false;
      if (ctx.teacher_id && s.teacher_id && s.teacher_id !== ctx.teacher_id) return false;
      return true;
    })
    .sort((a, b) => {
      const da = HARI_ORDER[a.hari] ?? 9;
      const db = HARI_ORDER[b.hari] ?? 9;
      if (da !== db) return da - db;
      return (a.waktu_mulai || '').localeCompare(b.waktu_mulai || '');
    });
  const classSchedules = ctx.class_id
    ? matchingSchedules.filter((s) => s.class_id === ctx.class_id)
    : matchingSchedules;
  const subjectSchedules = ctx.subject_id
    ? (classSchedules.length > 0 ? classSchedules : matchingSchedules).filter(
        (s) => s.subject_id === ctx.subject_id
      )
    : classSchedules;

  // Attendance
  const scopedAttendance = datasets.attendanceSessions
    .filter((s) => {
      if (ctx.class_id && s.class_id && s.class_id !== ctx.class_id) return false;
      if (s.semester && s.semester !== sem) return false;
      if (ctx.academic_year_id && s.academic_year_id && s.academic_year_id !== ctx.academic_year_id) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
  const subjectAttendance = ctx.subject_id
    ? scopedAttendance.filter((s) => s.subject_id === ctx.subject_id)
    : [];
  const attendanceForDoc =
    subjectAttendance.length > 0 ? subjectAttendance : scopedAttendance;
  const attendanceRecap = computeAttendanceRecap(attendanceForDoc, roster);
  const classAttendanceRecap = computeAttendanceRecap(scopedAttendance, roster);

  // Student Reports & Raport Cards
  const matchingSubjectReport =
    findMatchingStudentReport(datasets.studentReports, {
      classId: ctx.class_id || undefined,
      subjectId: ctx.subject_id || undefined,
      semester: sem,
      academicYearId: ctx.academic_year_id || undefined,
    }) ||
    sortByUpdatedDesc(datasets.studentReports).find(
      (r) =>
        (!ctx.class_id || r.class_id === ctx.class_id) &&
        (!ctx.subject_id || r.subject_id === ctx.subject_id)
    ) ||
    sortByUpdatedDesc(datasets.studentReports)[0] ||
    null;

  const scopedRaportCards = datasets.raportCards.filter((c) => {
    if (ctx.class_id && c.class_id && c.class_id !== ctx.class_id) return false;
    if (c.semester && c.semester !== sem) return false;
    if (ctx.academic_year_id && c.academic_year_id && c.academic_year_id !== ctx.academic_year_id) {
      return false;
    }
    return true;
  });

  // BK Cases & Schedules
  const scopedBkCases = datasets.bkCases
    .filter((c) => {
      if (ctx.class_id && c.class_id && c.class_id !== ctx.class_id && !rosterIds.has(c.student_id)) {
        return false;
      }
      if (c.semester && c.semester !== sem) return false;
      return true;
    })
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const scopedBkSchedules = datasets.bkSchedules
    .filter((s) => {
      if (
        ctx.class_id &&
        s.class_id &&
        s.class_id !== ctx.class_id &&
        (!s.student_id || !rosterIds.has(s.student_id))
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal));

  const bkProfiles = computeStudentBkProfiles(roster, scopedBkCases, scopedAttendance);

  // Planning & Program & Teaching Materials
  const cpList = pickScopedCurriculum(datasets.cpList, ctx);
  const tpList = pickScopedCurriculum(datasets.tpList, ctx);
  const atpList = pickScopedCurriculum(datasets.atpList, ctx);
  const protaList = pickScopedCurriculum(datasets.protaList, ctx);
  const promesList = pickScopedCurriculum(datasets.promesList, ctx);
  const kktpList = pickScopedCurriculum(datasets.kktpList, ctx);
  const modules = pickScopedCurriculum(datasets.modules, ctx);
  const assessments = pickScopedCurriculum(datasets.assessments, ctx);
  const worksheets = pickScopedCurriculum(datasets.worksheets, ctx);
  const materials = pickScopedCurriculum(datasets.materials, ctx);

  const kaldikList = sortByUpdatedDesc(
    datasets.kaldikList.filter(
      (k) => !ctx.academic_year_id || !k.academic_year_id || k.academic_year_id === ctx.academic_year_id
    )
  );
  const rpeList = pickScopedCurriculum(datasets.rpeList, ctx);

  // PKB
  const performances = sortByUpdatedDesc(
    datasets.performances.filter((p) => {
      if (ctx.teacher_id && p.teacher_id && p.teacher_id !== ctx.teacher_id) return false;
      if (p.semester && p.semester !== sem) return false;
      return true;
    })
  );

  // Build TP key lookup from all TPs
  const tpLookup = new Map<
    string,
    { kode_tp: string; tujuan: string; materi: string; indikator: string; estimasi_jp: number }
  >();
  for (const tp of datasets.tpList) {
    (tp.items || []).forEach((it, idx) => {
      tpLookup.set(`${tp.id}-${idx}`, {
        kode_tp: it.kode_tp,
        tujuan: it.tujuan,
        materi: it.materi,
        indikator: it.indikator,
        estimasi_jp: it.estimasi_jp,
      });
    });
  }

  return {
    sem,
    roster,
    matchingSchedules,
    classSchedules,
    subjectSchedules,
    scopedAttendance,
    attendanceForDoc,
    attendanceRecap,
    classAttendanceRecap,
    matchingSubjectReport,
    scopedRaportCards,
    scopedBkCases,
    scopedBkSchedules,
    bkProfiles,
    cpList,
    tpList,
    atpList,
    protaList,
    promesList,
    kktpList,
    kaldikList,
    rpeList,
    modules,
    assessments,
    worksheets,
    materials,
    performances,
    tpLookup,
  };
}

export function getRelevantMenuSources(jenisAdministrasi: string): MenuSourceKey[] {
  switch (jenisAdministrasi) {
    case 'Jurnal Mengajar':
      return ['schedules', 'planning', 'program', 'materials', 'attendance'];
    case 'Jurnal Kelas':
      return ['schedules', 'attendance', 'bk', 'program', 'students'];
    case 'Agenda Guru':
      return ['schedules', 'program', 'materials', 'bk', 'pkb'];
    case 'Daftar Hadir':
      return ['students', 'attendance', 'bk', 'schedules'];
    case 'Daftar Nilai':
      return ['students', 'grades', 'program', 'materials', 'planning'];
    case 'Catatan Perkembangan Siswa':
      return ['students', 'bk', 'grades', 'attendance'];
    case 'Program Remedial':
      return ['grades', 'planning', 'program', 'materials', 'students'];
    case 'Program Pengayaan':
      return ['grades', 'planning', 'program', 'materials', 'bk', 'students'];
    case 'Refleksi Pembelajaran':
      return ['materials', 'grades', 'attendance', 'bk', 'pkb', 'planning'];
    case 'Laporan Hasil Belajar':
      return ['students', 'grades', 'attendance', 'bk', 'planning'];
    default:
      return ['schedules', 'planning', 'program', 'materials', 'students', 'attendance', 'grades'];
  }
}

export function computeSourceCoverage(
  datasets: CrossMenuDatasets,
  ctx: LearningContextInput,
  jenisAdministrasi: string
): SourceCoverageItem[] {
  const scoped = resolveScopedContext(datasets, ctx);
  const relevant = new Set<MenuSourceKey>(getRelevantMenuSources(jenisAdministrasi));

  const tpItemsCount = scoped.tpList.reduce((acc, tp) => acc + (tp.items?.length || 0), 0);
  const planningCount = scoped.cpList.length + tpItemsCount + scoped.atpList.length;
  const programCount =
    scoped.kaldikList.length +
    scoped.rpeList.length +
    scoped.protaList.length +
    scoped.promesList.length +
    scoped.kktpList.length;
  const materialsCount =
    scoped.modules.length +
    scoped.assessments.length +
    scoped.worksheets.length +
    scoped.materials.length;

  return [
    {
      key: 'students',
      label: 'Data Siswa',
      totalCount: scoped.roster.length,
      countText: `${scoped.roster.length} siswa aktif`,
      isPrimaryForDoc: relevant.has('students'),
    },
    {
      key: 'attendance',
      label: 'Absensi Siswa',
      totalCount: scoped.scopedAttendance.length,
      countText: `${scoped.scopedAttendance.length} sesi (${scoped.classAttendanceRecap.totals.persentase}%)`,
      isPrimaryForDoc: relevant.has('attendance'),
    },
    {
      key: 'grades',
      label: 'Nilai & Rapor',
      totalCount: datasets.studentReports.length + scoped.scopedRaportCards.length,
      countText: `${datasets.studentReports.length} nilai · ${scoped.scopedRaportCards.length} rapor`,
      isPrimaryForDoc: relevant.has('grades'),
    },
    {
      key: 'bk',
      label: 'Bimbingan Konseling',
      totalCount: scoped.scopedBkCases.length + scoped.scopedBkSchedules.length,
      countText: `${scoped.scopedBkCases.length} kasus · ${scoped.scopedBkSchedules.length} jadwal`,
      isPrimaryForDoc: relevant.has('bk'),
    },
    {
      key: 'schedules',
      label: 'Jadwal Mengajar',
      totalCount: scoped.matchingSchedules.length,
      countText: `${scoped.matchingSchedules.length} slot`,
      isPrimaryForDoc: relevant.has('schedules'),
    },
    {
      key: 'planning',
      label: 'CP · TP · ATP',
      totalCount: planningCount,
      countText: `${scoped.cpList.length} CP · ${tpItemsCount} TP · ${scoped.atpList.length} ATP`,
      isPrimaryForDoc: relevant.has('planning'),
    },
    {
      key: 'program',
      label: 'Kaldik · RPE · Prota · Promes · KKTP',
      totalCount: programCount,
      countText: `${programCount} dokumen`,
      isPrimaryForDoc: relevant.has('program'),
    },
    {
      key: 'materials',
      label: 'Modul · Asesmen · LKPD · Bahan Ajar',
      totalCount: materialsCount,
      countText: `${scoped.modules.length} modul · ${scoped.assessments.length} asesmen`,
      isPrimaryForDoc: relevant.has('materials'),
    },
    {
      key: 'pkb',
      label: 'Bukti Kinerja & PKB',
      totalCount: scoped.performances.length,
      countText: `${scoped.performances.length} bukti`,
      isPrimaryForDoc: relevant.has('pkb'),
    },
  ];
}

export function buildSyncedAdminDraft(
  jenisAdministrasi: string,
  datasets: CrossMenuDatasets,
  ctx: LearningContextInput,
  meta: SyncMetaNames
): SyncedAdminDraftResult {
  const s = resolveScopedContext(datasets, ctx);
  const subjName = meta.subject?.nama_mapel || 'Mata Pelajaran MI';
  const clsLabel = meta.schoolClass
    ? formatClassLabel(meta.schoolClass, 'space')
    : `Fase ${ctx.fase}`;
  const yearLabel = meta.year?.tahun_pelajaran ? ` (${meta.year.tahun_pelajaran})` : '';
  const teacherName = meta.teacher?.nama_lengkap || 'Guru MI';
  const matchedSources: string[] = [];

  const rows: JournalEntryRow[] = [];
  let judul = dedupeClassText(`${jenisAdministrasi} — ${subjName} ${clsLabel}${yearLabel}`);
  let catatan_naratif = '';
  let rekomendasi_tindak_lanjut = '';

  const getSubjName = (id: string | null | undefined) =>
    meta.subjects.find((x) => x.id === id)?.nama_mapel || subjName;
  const getClsName = (id: string | null | undefined) => {
    const found = meta.classes.find((x) => x.id === id);
    return found ? formatClassLabel(found, 'space') : clsLabel;
  };
  const getStudentName = (id: string | null | undefined) =>
    datasets.students.find((x) => x.id === id)?.nama_lengkap || 'Peserta Didik';

  // -------------------------------------------------------------------------
  // 1. JURNAL MENGAJAR
  // -------------------------------------------------------------------------
  if (jenisAdministrasi === 'Jurnal Mengajar') {
    const primaryModule = s.modules[0];
    const primaryPromes = s.promesList[0];
    const latestAtt = s.attendanceForDoc[0];
    const primaryAssess = s.assessments[0];
    const primaryLkpd = s.worksheets[0];
    const primaryMaterial = s.materials[0];

    if (s.subjectSchedules.length > 0) matchedSources.push('Jadwal Mengajar');
    if (primaryModule) matchedSources.push('Modul Ajar');
    if (s.tpList.length > 0) matchedSources.push('Tujuan Pembelajaran (TP)');
    if (primaryPromes) matchedSources.push('PROMES');
    if (latestAtt) matchedSources.push('Absensi Siswa');
    if (primaryAssess || primaryLkpd || primaryMaterial) matchedSources.push('Perangkat Ajar');

    const attStatusText = latestAtt
      ? `H:${latestAtt.total_hadir} T:${latestAtt.total_terlambat} S:${latestAtt.total_sakit} I:${latestAtt.total_izin} A:${latestAtt.total_alpa}`
      : 'Terjadwal';

    if (primaryModule && primaryModule.kegiatan_pembelajaran?.length > 0) {
      primaryModule.kegiatan_pembelajaran.forEach((step, idx) => {
        const sched = s.subjectSchedules[idx % Math.max(1, s.subjectSchedules.length)];
        const linkedTpText = sched?.linked_tp_ids?.length
          ? sched.linked_tp_ids
              .map((k) => {
                const tp = s.tpLookup.get(k);
                return tp ? `[${tp.kode_tp}] ${tp.tujuan}` : k;
              })
              .join('; ')
          : '';
        const waktuParts = [
          `Pertemuan ke-${step.pertemuan_ke}`,
          sched ? `${sched.hari} ${sched.waktu_mulai}-${sched.waktu_selesai}` : '',
        ].filter(Boolean);
        const perangkatParts = [
          primaryLkpd ? `LKPD: ${primaryLkpd.judul}` : '',
          primaryMaterial ? `Bahan Ajar: ${primaryMaterial.judul}` : '',
          primaryAssess ? `Asesmen ${primaryAssess.jenis_asesmen} (${primaryAssess.jumlah_soal} soal)` : '',
        ].filter(Boolean);

        rows.push(
          sanitizeRow({
            kolom_utama: `${subjName} · ${step.topik || primaryModule.judul}`,
            waktu_atau_kode: waktuParts.join(' · '),
            uraian: [
              linkedTpText ? `TP: ${linkedTpText}` : '',
              step.inti ? `Kegiatan Inti: ${clip(step.inti, 320)}` : '',
            ]
              .filter(Boolean)
              .join('\n') || primaryModule.tujuan_pembelajaran,
            status_atau_nilai:
              idx === 0 && latestAtt
                ? `Terlaksana (${attStatusText})`
                : `Rencana ${primaryModule.alokasi_waktu_jp || sched?.jp_count || 2} JP`,
            catatan: perangkatParts.join(' · ') || `Model: ${primaryModule.model_pembelajaran || '-'}`,
          })
        );
      });
    } else if (s.subjectSchedules.length > 0) {
      s.subjectSchedules.forEach((sched) => {
        const tpDesc = (sched.linked_tp_ids || [])
          .map((k) => {
            const tp = s.tpLookup.get(k);
            return tp ? `[${tp.kode_tp}] ${tp.tujuan}` : k;
          })
          .filter(Boolean);
        rows.push(
          sanitizeRow({
            kolom_utama: `${getSubjName(sched.subject_id)} · ${getClsName(sched.class_id)}`,
            waktu_atau_kode: `${sched.hari}, ${sched.waktu_mulai}-${sched.waktu_selesai} (Jam ${sched.jam_ke || '-'})`,
            uraian:
              tpDesc.length > 0
                ? `TP: ${tpDesc.join('; ')}${sched.catatan_materi ? `\nMateri: ${sched.catatan_materi}` : ''}`
                : sched.catatan_materi || `Pembelajaran ${getSubjName(sched.subject_id)} (${sched.jp_count} JP)`,
            status_atau_nilai: latestAtt ? `${attStatusText}` : `${sched.jp_count} JP · Terjadwal`,
            catatan: `Ruang ${sched.ruangan || 'Kelas'}${primaryAssess ? ` · Acuan: ${primaryAssess.judul}` : ''}`,
          })
        );
      });
    } else if (primaryPromes?.rows?.length) {
      primaryPromes.rows.slice(0, 12).forEach((r) => {
        rows.push(
          sanitizeRow({
            kolom_utama: r.materi_pokok,
            waktu_atau_kode: `${r.bulan} (${r.minggu_efektif})`,
            uraian: r.tujuan_pembelajaran,
            status_atau_nilai: `${r.alokasi_jp} JP`,
            catatan: primaryModule ? `Modul: ${primaryModule.judul}` : 'Mengacu PROMES',
          })
        );
      });
    } else if (s.tpList[0]?.items?.length) {
      s.tpList[0].items.slice(0, 12).forEach((it) => {
        rows.push(
          sanitizeRow({
            kolom_utama: it.materi || s.tpList[0].judul,
            waktu_atau_kode: it.kode_tp,
            uraian: `${it.tujuan}${it.indikator ? `\nIndikator: ${it.indikator}` : ''}`,
            status_atau_nilai: `${it.estimasi_jp} JP`,
            catatan: 'Dari Tujuan Pembelajaran (TP)',
          })
        );
      });
    }

    catatan_naratif =
      `Jurnal mengajar disusun oleh ${teacherName} untuk ${subjName} (${clsLabel}) Semester ${s.sem}. ` +
      `Tersinkron ${s.subjectSchedules.length} slot jadwal mengajar, ` +
      `${s.modules.length} modul ajar, ${s.tpList.reduce((a, b) => a + (b.items?.length || 0), 0)} butir TP` +
      (latestAtt
        ? `, serta presensi kelas dengan rata-rata kehadiran ${s.attendanceRecap.totals.persentase}% (${s.attendanceForDoc.length} sesi).`
        : '.');
    rekomendasi_tindak_lanjut =
      s.attendanceRecap.rows.some((r) => r.perluPembinaan)
        ? `Perlu tindak lanjut pendampingan kehadiran untuk ${s.attendanceRecap.rows
            .filter((r) => r.perluPembinaan)
            .slice(0, 5)
            .map((r) => r.nama_siswa)
            .join(', ')} serta penuntasan asesmen ${primaryAssess?.judul || subjName}.`
        : `Lanjutkan pelaksanaan pembelajaran sesuai alur PROMES/Modul Ajar dan siapkan evaluasi formatif berkala.`;
  }

  // -------------------------------------------------------------------------
  // 2. JURNAL KELAS
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Jurnal Kelas') {
    judul = dedupeClassText(`Jurnal Kelas — ${clsLabel} (Semester ${s.sem})${yearLabel}`);
    if (s.classSchedules.length > 0) matchedSources.push('Jadwal Mengajar');
    if (s.scopedAttendance.length > 0) matchedSources.push('Absensi Siswa');
    if (s.scopedBkCases.length > 0) matchedSources.push('Bimbingan Konseling');
    if (s.kaldikList.length > 0) matchedSources.push('Kalender Pendidikan');

    // Merge latest attendance sessions of the class
    s.scopedAttendance.slice(0, 10).forEach((sess) => {
      const absentNames = (sess.records || [])
        .filter((r) => r.status !== 'Hadir')
        .map((r) => `${r.nama_siswa} (${r.status.charAt(0)})`)
        .slice(0, 6);
      rows.push(
        sanitizeRow({
          kolom_utama:
            sess.jenis_presensi === 'Mata Pelajaran' && sess.subject_id
              ? `${getSubjName(sess.subject_id)} · Presensi Mapel`
              : `Presensi Harian ${clsLabel}`,
          waktu_atau_kode: `${sess.tanggal}${sess.pertemuan_ke ? ` · Pert-${sess.pertemuan_ke}` : ''}`,
          uraian:
            sess.materi_pembelajaran ||
            sess.catatan_sesi ||
            `Kegiatan KBM ${clsLabel} (Total ${sess.records?.length || s.roster.length} siswa)`,
          status_atau_nilai: `H:${sess.total_hadir} T:${sess.total_terlambat} S:${sess.total_sakit} I:${sess.total_izin} A:${sess.total_alpa}`,
          catatan:
            absentNames.length > 0
              ? `Tidak hadir/telat: ${absentNames.join(', ')}`
              : 'Seluruh siswa hadir tepat waktu',
        })
      );
    });

    // Add active class schedules if attendance list is small
    if (rows.length < 15 && s.classSchedules.length > 0) {
      s.classSchedules.slice(0, 12).forEach((sched) => {
        const tch = meta.teachers.find((t) => t.id === sched.teacher_id)?.nama_lengkap || '';
        rows.push(
          sanitizeRow({
            kolom_utama: `${getSubjName(sched.subject_id)}${tch ? ` (${tch})` : ''}`,
            waktu_atau_kode: `${sched.hari} · ${sched.waktu_mulai}-${sched.waktu_selesai}`,
            uraian: sched.catatan_materi || `KBM terjadwal di ${clsLabel} (${sched.jp_count} JP)`,
            status_atau_nilai: `${sched.jp_count} JP`,
            catatan: `Ruang ${sched.ruangan || clsLabel}`,
          })
        );
      });
    }

    // Add non-confidential BK summaries / positive class notes
    s.scopedBkCases.slice(0, 6).forEach((bk) => {
      rows.push(
        sanitizeRow({
          kolom_utama: `Catatan Kelas · ${getStudentName(bk.student_id)}`,
          waktu_atau_kode: `${bk.tanggal} · ${bk.bidang_masalah}`,
          uraian: bk.rahasia
            ? `Layanan ${bk.layanan_bk} bidang ${bk.bidang_masalah} (detail dirahasiakan)`
            : `${bk.judul_kasus}: ${clip(bk.tindakan_penanganan || bk.keluhan_deskripsi, 220)}`,
          status_atau_nilai: bk.status_kasus,
          catatan: bk.perlu_panggil_ortu ? 'Koordinasi Orang Tua' : bk.jenis_entry.replace('_', ' '),
        })
      );
    });

    const totalAbsentAlert = s.classAttendanceRecap.rows.filter((r) => r.perluPembinaan).length;
    catatan_naratif =
      `Rekapitulasi Jurnal Kelas ${clsLabel} Semester ${s.sem}: tercatat ${s.roster.length} siswa aktif, ` +
      `${s.scopedAttendance.length} sesi presensi dengan tingkat kehadiran ${s.classAttendanceRecap.totals.persentase}%, ` +
      `${s.classSchedules.length} slot jadwal pelajaran kelas, dan ${s.scopedBkCases.length} catatan pembinaan/prestasi.`;
    rekomendasi_tindak_lanjut =
      totalAbsentAlert > 0
        ? `Wali kelas perlu berkoordinasi dengan guru BK/orang tua terkait ${totalAbsentAlert} siswa dengan catatan ketidakhadiran/pembinaan.`
        : `Pertahankan ketertiban administrasi piket kelas dan kedisiplinan harian siswa ${clsLabel}.`;
  }

  // -------------------------------------------------------------------------
  // 3. AGENDA GURU
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Agenda Guru') {
    judul = dedupeClassText(`Agenda Guru — ${teacherName} (Semester ${s.sem})${yearLabel}`);
    if (s.matchingSchedules.length > 0) matchedSources.push('Jadwal Mengajar');
    if (s.kaldikList.length > 0) matchedSources.push('Kalender Pendidikan');
    if (s.rpeList.length > 0) matchedSources.push('RPE');
    if (s.promesList.length > 0) matchedSources.push('PROMES');
    if (s.scopedBkSchedules.length > 0) matchedSources.push('Jadwal BK');
    if (s.performances.length > 0) matchedSources.push('Bukti Kinerja & PKB');

    s.matchingSchedules.slice(0, 12).forEach((sched) => {
      rows.push(
        sanitizeRow({
          kolom_utama: `Mengajar ${getSubjName(sched.subject_id)} (${getClsName(sched.class_id)})`,
          waktu_atau_kode: `${sched.hari}, ${sched.waktu_mulai}-${sched.waktu_selesai}`,
          uraian: sched.catatan_materi || `Melaksanakan KBM (${sched.jp_count} JP) dengan ${sched.linked_tp_ids?.length || 0} TP terkait`,
          status_atau_nilai: `${sched.jp_count} JP · Rutin`,
          catatan: `Ruang ${sched.ruangan || 'Kelas'}`,
        })
      );
    });

    s.kaldikList[0]?.agenda_penting?.slice(0, 10).forEach((ag) => {
      rows.push(
        sanitizeRow({
          kolom_utama: ag.kegiatan,
          waktu_atau_kode: ag.tanggal,
          uraian: `Agenda Madrasah (${ag.kategori}) Semester ${ag.semester}`,
          status_atau_nilai: ag.kategori,
          catatan: s.kaldikList[0].judul,
        })
      );
    });

    s.rpeList[0]?.distribusi_materi?.slice(0, 8).forEach((d) => {
      rows.push(
        sanitizeRow({
          kolom_utama: `Target RPE: ${d.materi_pokok}`,
          waktu_atau_kode: d.bulan_pelaksanaan || `Semester ${d.semester}`,
          uraian: `Distribusi materi ${d.jumlah_pekan} pekan efektif (${d.alokasi_jp} JP)`,
          status_atau_nilai: `${d.alokasi_jp} JP`,
          catatan: s.rpeList[0].judul,
        })
      );
    });

    s.scopedBkSchedules.slice(0, 6).forEach((sch) => {
      rows.push(
        sanitizeRow({
          kolom_utama: `${sch.jenis_kegiatan}: ${sch.topik_agenda}`,
          waktu_atau_kode: `${sch.tanggal}${sch.waktu_mulai ? ` ${sch.waktu_mulai}` : ''}`,
          uraian: `Peserta: ${sch.student_id ? getStudentName(sch.student_id) : clsLabel}${sch.peserta_wali ? ` · Wali: ${sch.peserta_wali}` : ''}`,
          status_atau_nilai: sch.status_jadwal,
          catatan: sch.lokasi || 'Ruang BK/Madrasah',
        })
      );
    });

    s.performances.slice(0, 6).forEach((pkb) => {
      rows.push(
        sanitizeRow({
          kolom_utama: `PKB (${pkb.domain_pkb}): ${clip(pkb.indikator_kinerja, 120)}`,
          waktu_atau_kode: pkb.tanggal_unggah || `Semester ${pkb.semester}`,
          uraian: `Bukti Fisik: ${pkb.bukti_fisik}`,
          status_atau_nilai: pkb.status,
          catatan: pkb.catatan_refleksi || 'Portofolio PKB Guru',
        })
      );
    });

    const totalJpMingguan = s.matchingSchedules.reduce((acc, sc) => acc + (sc.jp_count || 0), 0);
    catatan_naratif =
      `Agenda kerja ${teacherName} Semester ${s.sem} mengintegrasikan ${s.matchingSchedules.length} slot mengajar (${totalJpMingguan} JP/pekan), ` +
      `${s.kaldikList[0]?.agenda_penting?.length || 0} agenda Kalender Pendidikan, ` +
      `${s.rpeList[0]?.pekan_efektif || 0} pekan efektif RPE, ` +
      `${s.scopedBkSchedules.length} agenda konseling/wali murid, dan ${s.performances.length} target PKB Guru.`;
    rekomendasi_tindak_lanjut =
      `Pastikan seluruh perangkat ajar (Modul Ajar, LKPD, Asesmen) telah siap minimal H-2 sebelum jadwal efektif di Kalender Pendidikan & RPE.`;
  }

  // -------------------------------------------------------------------------
  // 4. DAFTAR HADIR
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Daftar Hadir') {
    judul = dedupeClassText(
      `Daftar Hadir Siswa — ${clsLabel}${ctx.subject_id ? ` (${subjName})` : ''} · Semester ${s.sem}${yearLabel}`
    );
    if (s.roster.length > 0) matchedSources.push('Data Siswa');
    if (s.attendanceForDoc.length > 0) matchedSources.push('Absensi Siswa');
    if (s.scopedBkCases.length > 0) matchedSources.push('Bimbingan Konseling');

    const bkMap = new Map(s.bkProfiles.map((p) => [p.student.id, p]));

    s.attendanceRecap.rows.slice(0, 50).forEach((r) => {
      const bkProf = r.student_id ? bkMap.get(r.student_id) : undefined;
      rows.push(
        sanitizeRow({
          kolom_utama: r.nama_siswa,
          waktu_atau_kode: `${r.nis || r.nisn || '—'} · ${r.jenis_kelamin}`,
          uraian:
            r.totalSesi > 0
              ? `Hadir: ${r.hadir} · Terlambat: ${r.terlambat} · Sakit: ${r.sakit} · Izin: ${r.izin} · Alpa: ${r.alpa} (dari ${r.totalSesi} sesi)`
              : 'Terdaftar dalam rombel (belum ada sesi presensi tercatat)',
          status_atau_nilai:
            r.totalSesi > 0
              ? `${r.persentase}% · ${r.perluPembinaan ? 'Perlu Pembinaan' : 'Baik'}`
              : 'Belum Ada Sesi',
          catatan:
            bkProf && bkProf.attentionReasons.length > 0
              ? `BK: ${bkProf.attentionReasons.join(', ')}`
              : r.perluPembinaan
              ? 'Alpa >= 3 atau kehadiran < 80%'
              : 'Kehadiran baik',
        })
      );
    });

    const pembinaanList = s.attendanceRecap.rows.filter((r) => r.perluPembinaan);
    catatan_naratif =
      `Rekap Daftar Hadir ${clsLabel} Semester ${s.sem} memuat ${s.attendanceRecap.rows.length} siswa dari ${s.attendanceForDoc.length} sesi presensi. ` +
      `Akumulasi kelas: ${s.attendanceRecap.totals.persentase}% hadir ` +
      `(H:${s.attendanceRecap.totals.hadir}, T:${s.attendanceRecap.totals.terlambat}, S:${s.attendanceRecap.totals.sakit}, I:${s.attendanceRecap.totals.izin}, A:${s.attendanceRecap.totals.alpa}).`;
    rekomendasi_tindak_lanjut =
      pembinaanList.length > 0
        ? `Segera lakukan pembinaan & konfirmasi orang tua untuk siswa berisiko kehadiran: ${pembinaanList
            .slice(0, 8)
            .map((p) => `${p.nama_siswa} (${p.persentase}%, Alpa ${p.alpa}x)`)
            .join('; ')}.`
        : `Tingkat kehadiran siswa sangat baik. Pertahankan presensi konsisten di setiap pertemuan.`;
  }

  // -------------------------------------------------------------------------
  // 5. DAFTAR NILAI
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Daftar Nilai') {
    const report = s.matchingSubjectReport;
    const primaryKktp = s.kktpList[0];
    const kkm = report?.kkm ?? primaryKktp?.kkm_referensi ?? 75;
    const primaryAssess = s.assessments[0];

    judul = dedupeClassText(
      `Daftar Nilai — ${subjName} ${clsLabel} · Semester ${s.sem}${yearLabel}`
    );
    if (s.roster.length > 0) matchedSources.push('Data Siswa');
    if (report) matchedSources.push('Nilai & Rapor Siswa');
    if (primaryKktp) matchedSources.push('KKTP');
    if (primaryAssess) matchedSources.push('Asesmen');

    if (report && report.students?.length > 0) {
      const targetStudents =
        s.roster.length > 0
          ? s.roster.map((st) => ({
              student: st,
              grade: findMatchingGradeRow(report.students, st),
            }))
          : report.students.map((gr) => ({ student: null as Student | null, grade: gr }));

      targetStudents.slice(0, 50).forEach(({ student, grade }) => {
        const nama = student?.nama_lengkap || grade?.nama_siswa || 'Siswa';
        const nisn = student?.nisn || student?.nis || grade?.nisn || '—';
        if (grade && hasGradeRowInput(grade)) {
          const babEntries = Object.entries(grade.sumatif_bab || {})
            .slice(0, 6)
            .map(([k, v]) => `${k}:${v}`)
            .join(', ');
          rows.push(
            sanitizeRow({
              kolom_utama: nama,
              waktu_atau_kode: nisn,
              uraian: [
                `Formatif: ${grade.nilai_formatif} | Sumatif: ${grade.nilai_sumatif} | Keterampilan: ${grade.nilai_keterampilan}${
                  grade.nilai_sas !== undefined ? ` | SAS: ${grade.nilai_sas}` : ''
                }`,
                babEntries ? `Sumatif BAB: ${babEntries}` : '',
              ]
                .filter(Boolean)
                .join('\n'),
              status_atau_nilai: `${grade.nilai_akhir} (${grade.predikat}) · ${grade.status_kktp}`,
              catatan: `Sikap: ${grade.nilai_sikap || 'Baik'}${
                grade.deskripsi_capaian ? ` · ${clip(grade.deskripsi_capaian, 180)}` : ''
              }`,
            })
          );
        } else {
          rows.push(
            sanitizeRow({
              kolom_utama: nama,
              waktu_atau_kode: nisn,
              uraian: `Belum ada nilai terinput pada rekap ${getSubjName(report.subject_id)}`,
              status_atau_nilai: `KKM ${kkm}`,
              catatan: 'Menunggu input nilai',
            })
          );
        }
      });

      const graded = report.students.filter((g) => hasGradeRowInput(g));
      const tuntas = graded.filter((g) => g.status_kktp === 'Tuntas').length;
      const avg =
        graded.length > 0
          ? Math.round((graded.reduce((a, b) => a + b.nilai_akhir, 0) / graded.length) * 10) / 10
          : 0;
      const belumTuntas = graded.filter((g) => g.status_kktp === 'Perlu Bimbingan');

      catatan_naratif =
        `Daftar Nilai ${getSubjName(report.subject_id)} (${clsLabel}, KKM ${kkm}): ${graded.length} siswa telah dinilai dengan rata-rata ${avg}. ` +
        `Sebanyak ${tuntas} siswa dinyatakan Tuntas KKTP dan ${belumTuntas.length} siswa berstatus Perlu Bimbingan.` +
        (primaryKktp ? ` Kriteria mengacu dokumen KKTP "${primaryKktp.judul}".` : '');
      rekomendasi_tindak_lanjut =
        belumTuntas.length > 0
          ? `Jadwalkan Program Remedial untuk ${belumTuntas
              .slice(0, 6)
              .map((g) => `${g.nama_siswa} (${g.nilai_akhir})`)
              .join(', ')} dan Program Pengayaan bagi siswa bernilai >= ${Math.min(100, kkm + 10)}.`
          : `Seluruh siswa telah mencapai ketuntasan KKTP (${kkm}). Lanjutkan dengan program pengayaan berbasis HOTS.`;
    } else if (s.roster.length > 0) {
      // Fallback via class leger if subject report is missing
      const leger = buildClassLeger({
        roster: s.roster,
        subjects: meta.subjects,
        reports: datasets.studentReports,
        attendanceSessions: datasets.attendanceSessions,
        raportCards: datasets.raportCards,
        classId: ctx.class_id || s.roster[0]?.class_id || '',
        semester: s.sem,
        academicYearId: ctx.academic_year_id || undefined,
      });
      leger.rows.slice(0, 50).forEach((lr) => {
        rows.push(
          sanitizeRow({
            kolom_utama: lr.student.nama_lengkap,
            waktu_atau_kode: lr.student.nisn || lr.student.nis || '—',
            uraian:
              lr.filledSubjectsCount > 0
                ? `Rata-rata ${lr.filledSubjectsCount} mapel: ${lr.rataRata} (${lr.tuntasCount} Tuntas, ${lr.belumTuntasCount} Belum Tuntas)`
                : `Siap diisi nilai (KKM referensi ${kkm}${primaryAssess ? ` · Acuan ${primaryAssess.judul}` : ''})`,
            status_atau_nilai:
              lr.filledSubjectsCount > 0
                ? `${lr.rataRata}${lr.peringkat ? ` (Rank #${lr.peringkat})` : ''}`
                : `KKM ${kkm}`,
            catatan: `Hadir: ${lr.attendanceEffective.hadir}, S:${lr.attendanceEffective.sakit}, I:${lr.attendanceEffective.izin}, A:${lr.attendanceEffective.alpa}`,
          })
        );
      });
      catatan_naratif = `Daftar nilai dirangkum dari data ${s.roster.length} siswa aktif ${clsLabel} dengan rata-rata leger kelas ${leger.classAverage}.`;
      rekomendasi_tindak_lanjut = `Lengkapi nilai pada menu Input Nilai & Rapor Siswa agar sinkronisasi otomatis semakin akurat per mata pelajaran.`;
    }
  }

  // -------------------------------------------------------------------------
  // 6. CATATAN PERKEMBANGAN SISWA
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Catatan Perkembangan Siswa') {
    judul = dedupeClassText(
      `Catatan Perkembangan Siswa — ${clsLabel} · Semester ${s.sem}${yearLabel}`
    );
    if (s.roster.length > 0) matchedSources.push('Data Siswa');
    if (s.scopedBkCases.length > 0 || s.scopedBkSchedules.length > 0) {
      matchedSources.push('Bimbingan Konseling');
    }
    if (datasets.studentReports.length > 0 || s.scopedRaportCards.length > 0) {
      matchedSources.push('Nilai & Rapor Siswa');
    }
    if (s.scopedAttendance.length > 0) matchedSources.push('Absensi Siswa');

    const leger =
      s.roster.length > 0
        ? buildClassLeger({
            roster: s.roster,
            subjects: meta.subjects,
            reports: datasets.studentReports,
            attendanceSessions: datasets.attendanceSessions,
            raportCards: datasets.raportCards,
            classId: ctx.class_id || s.roster[0]?.class_id || '',
            semester: s.sem,
            academicYearId: ctx.academic_year_id || undefined,
          })
        : null;
    const legerMap = new Map((leger?.rows || []).map((r) => [r.student.id, r]));

    s.bkProfiles.slice(0, 50).forEach((prof) => {
      const lRow = legerMap.get(prof.student.id);
      const raport = lRow?.raportCard;
      const lastCaseText = prof.lastCase
        ? prof.lastCase.rahasia
          ? `Layanan BK ${prof.lastCase.layanan_bk} (rahasia)`
          : `${prof.lastCase.jenis_entry.replace('_', ' ')}: ${prof.lastCase.judul_kasus}`
        : '';
      const ekskulText =
        raport?.ekstrakurikuler?.length
          ? raport.ekstrakurikuler.map((e) => `${e.kegiatan} (${e.predikat})`).join(', ')
          : '';
      const uraianParts = [
        lRow && lRow.filledSubjectsCount > 0
          ? `Akademik: Rata-rata ${lRow.rataRata} (${lRow.tuntasCount}/${lRow.filledSubjectsCount} mapel tuntas)`
          : '',
        raport
          ? `Sikap Spiritual: ${clip(raport.sikap_spiritual, 90)} | Sosial: ${clip(raport.sikap_sosial, 90)}`
          : '',
        ekskulText ? `Ekskul: ${ekskulText}` : '',
        lastCaseText ? `BK: ${lastCaseText}` : '',
      ].filter(Boolean);

      rows.push(
        sanitizeRow({
          kolom_utama: prof.student.nama_lengkap,
          waktu_atau_kode: `Disiplin: ${prof.skorKedisiplinan} · Hadir: ${prof.attendancePersentase}%`,
          uraian:
            uraianParts.join('\n') ||
            `Perkembangan umum stabil (${prof.totalCases} catatan BK, ${prof.attendanceTotalSesi} sesi presensi).`,
          status_atau_nilai: prof.needsAttention
            ? 'Perlu Pendampingan'
            : prof.poinPrestasi > 0
            ? 'Berprestasi / Baik'
            : 'Kondusif',
          catatan:
            prof.attentionReasons.length > 0
              ? `Fokus: ${prof.attentionReasons.join(', ')}`
              : raport?.catatan_wali_kelas
              ? clip(raport.catatan_wali_kelas, 180)
              : 'Pertahankan perkembangan positif',
        })
      );
    });

    const attentionCount = s.bkProfiles.filter((p) => p.needsAttention).length;
    catatan_naratif =
      `Catatan Perkembangan Siswa ${clsLabel} Semester ${s.sem} mencakup ${s.bkProfiles.length} peserta didik dengan integrasi data Nilai/Rapor, Presensi, dan Layanan BK. ` +
      `Terdapat ${attentionCount} siswa yang membutuhkan pendampingan prioritas dan ${s.bkProfiles.filter((p) => p.poinPrestasi > 0).length} siswa dengan poin apresiasi prestasi.`;
    rekomendasi_tindak_lanjut =
      attentionCount > 0
        ? `Prioritaskan konseling terstruktur & komunikasi wali murid bagi: ${s.bkProfiles
            .filter((p) => p.needsAttention)
            .slice(0, 6)
            .map((p) => `${p.student.nama_lengkap} (${p.attentionReasons.join(', ')})`)
            .join('; ')}.`
        : `Berikan apresiasi konsisten serta dokumentasikan kemajuan minat/bakat siswa di rapor akhir semester.`;
  }

  // -------------------------------------------------------------------------
  // 7. PROGRAM REMEDIAL
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Program Remedial') {
    const report = s.matchingSubjectReport;
    const primaryKktp = s.kktpList[0];
    const primaryModule = s.modules[0];
    const primaryRpe = s.rpeList[0];
    const primaryAssess = s.assessments[0];
    const kkm = report?.kkm ?? primaryKktp?.kkm_referensi ?? 75;

    judul = dedupeClassText(
      `Program Remedial — ${subjName} ${clsLabel} (KKM ${kkm}) · Semester ${s.sem}${yearLabel}`
    );
    if (report) matchedSources.push('Nilai & Rapor Siswa');
    if (s.tpList.length > 0) matchedSources.push('Tujuan Pembelajaran (TP)');
    if (primaryKktp) matchedSources.push('KKTP');
    if (primaryModule) matchedSources.push('Modul Ajar');
    if (primaryAssess) matchedSources.push('Asesmen');
    if (primaryRpe) matchedSources.push('RPE');

    const remedialCandidates = (report?.students || []).filter(
      (st) => hasGradeRowInput(st) && (st.status_kktp === 'Perlu Bimbingan' || st.nilai_akhir < kkm)
    );

    const tpCodesFallback =
      s.tpList[0]?.items?.slice(0, 3).map((it) => `${it.kode_tp} (${it.materi})`).join(', ') ||
      ctx.materi_pokok ||
      subjName;

    const remedialGuide =
      primaryModule?.pengayaan_remedial ||
      primaryKktp?.rows?.[0]?.kategori_belum_muncul ||
      'Pembelajaran ulang konsep inti dengan contoh konkret, bimbingan kelompok kecil, dan latihan soal bertahap.';

    const jamCadanganNote = primaryRpe
      ? `Mengacu jam cadangan RPE (${primaryRpe.jam_cadangan} JP)`
      : 'Jadwal jam tambahan / luar jam inti';

    if (remedialCandidates.length > 0) {
      remedialCandidates.slice(0, 50).forEach((st) => {
        const weakTps = Object.entries(st.tp_scores || {})
          .filter(([, score]) => score < kkm)
          .map(([k, score]) => `${k} (${score})`)
          .join(', ');
        const weakBabs = Object.entries(st.sumatif_bab || {})
          .filter(([, score]) => score < kkm)
          .map(([k, score]) => `${k} (${score})`)
          .join(', ');
        const focusMateri = weakTps || weakBabs || tpCodesFallback;

        rows.push(
          sanitizeRow({
            kolom_utama: `${st.nama_siswa} (Nilai Awal: ${st.nilai_akhir})`,
            waktu_atau_kode: focusMateri,
            uraian: `Bentuk Remedial: ${clip(remedialGuide, 260)}${
              primaryAssess ? `\nInstrumen Uji Ulang: ${primaryAssess.judul}` : ''
            }`,
            status_atau_nilai: `Target >= ${kkm} (Sebelum: ${st.nilai_akhir})`,
            catatan: `${jamCadanganNote}${st.catatan_guru ? ` · ${st.catatan_guru}` : ''}`,
          })
        );
      });
    } else if (s.tpList[0]?.items?.length || primaryKktp?.rows?.length) {
      // Preventive/template remedial matrix based on TP/KKTP when everyone already passed or grades aren't entered yet
      const tps = s.tpList[0]?.items || [];
      (tps.length > 0 ? tps : [{ kode_tp: 'TP-1', materi: ctx.materi_pokok || subjName, tujuan: subjName, indikator: '' }])
        .slice(0, 10)
        .forEach((tp) => {
          const matchKktp = primaryKktp?.rows?.find((kr) => kr.kode_tp === tp.kode_tp);
          rows.push(
            sanitizeRow({
              kolom_utama: `${tp.materi || subjName} (Kelompok Bimbingan KKTP)`,
              waktu_atau_kode: tp.kode_tp,
              uraian:
                matchKktp?.kategori_belum_muncul ||
                matchKktp?.kategori_mulai_muncul ||
                `Pendampingan ulang indikator: ${tp.tujuan}`,
              status_atau_nilai:
                report && report.students.some((g) => hasGradeRowInput(g))
                  ? `100% Tuntas (Siaga Remedial)`
                  : `Target KKM >= ${kkm}`,
              catatan: jamCadanganNote,
            })
          );
        });
    }

    catatan_naratif =
      remedialCandidates.length > 0
        ? `Program Remedial ${subjName} ${clsLabel} (KKM ${kkm}) menindaklanjuti ${remedialCandidates.length} peserta didik yang belum mencapai ketuntasan berdasarkan data Nilai Siswa, KKTP, dan Modul Ajar.`
        : `Berdasarkan data nilai ${subjName} ${clsLabel} (KKM ${kkm}), belum ditemukan siswa di bawah KKM. Matriks remedial disiapkan berbasis TP/KKTP sebagai langkah antisipatif.`;
    rekomendasi_tindak_lanjut =
      remedialCandidates.length > 0
        ? `Laksanakan tes ulang/penugasan terstruktur maksimal 1 pekan setelah bimbingan dan komunikasikan perkembangan belajar kepada orang tua.`
        : `Pertahankan monitoring asesmen formatif per TP agar ketuntasan belajar tetap terjaga di seluruh bab.`;
  }

  // -------------------------------------------------------------------------
  // 8. PROGRAM PENGAYAAN
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Program Pengayaan') {
    const report = s.matchingSubjectReport;
    const primaryKktp = s.kktpList[0];
    const primaryModule = s.modules[0];
    const primaryLkpd = s.worksheets[0];
    const primaryMaterial = s.materials[0];
    const kkm = report?.kkm ?? primaryKktp?.kkm_referensi ?? 75;
    const highThreshold = Math.min(95, kkm + 10);

    judul = dedupeClassText(
      `Program Pengayaan — ${subjName} ${clsLabel} · Semester ${s.sem}${yearLabel}`
    );
    if (report) matchedSources.push('Nilai & Rapor Siswa');
    if (primaryKktp) matchedSources.push('KKTP');
    if (primaryModule) matchedSources.push('Modul Ajar');
    if (s.atpList.length > 0 || s.tpList.length > 0) matchedSources.push('TP & ATP');
    if (primaryLkpd || primaryMaterial) matchedSources.push('LKPD & Bahan Ajar');
    if (s.scopedBkCases.some((c) => c.jenis_entry === 'Prestasi_Apresiasi')) {
      matchedSources.push('Bimbingan Konseling (Prestasi)');
    }

    const gradedStudents = (report?.students || []).filter((st) => hasGradeRowInput(st));
    const enrichmentCandidates = gradedStudents
      .filter((st) => st.status_kktp === 'Tuntas' && st.nilai_akhir >= highThreshold)
      .sort((a, b) => b.nilai_akhir - a.nilai_akhir);
    const fallbackTuntas =
      enrichmentCandidates.length > 0
        ? enrichmentCandidates
        : gradedStudents
            .filter((st) => st.status_kktp === 'Tuntas')
            .sort((a, b) => b.nilai_akhir - a.nilai_akhir);

    const enrichmentActivity =
      primaryModule?.pengayaan_remedial ||
      primaryKktp?.rows?.[0]?.kategori_mahir ||
      'Eksplorasi proyek mini berbasis HOTS, pemecahan masalah kontekstual, serta berperan sebagai tutor sebaya.';
    const tpAdvanced =
      s.atpList[0]?.items?.slice(0, 3).map((i) => `${i.kode_tp} (${i.materi})`).join(', ') ||
      s.tpList[0]?.items?.slice(0, 3).map((i) => `${i.kode_tp}`).join(', ') ||
      ctx.materi_pokok ||
      subjName;

    if (fallbackTuntas.length > 0) {
      fallbackTuntas.slice(0, 50).forEach((st, idx) => {
        rows.push(
          sanitizeRow({
            kolom_utama: `${st.nama_siswa} (Nilai: ${st.nilai_akhir} · Predikat ${st.predikat})`,
            waktu_atau_kode: `Peringkat #${idx + 1} · ${tpAdvanced}`,
            uraian: `Aktivitas Pengayaan: ${clip(enrichmentActivity, 250)}${
              primaryLkpd ? `\nReferensi LKPD: ${primaryLkpd.judul}` : ''
            }`,
            status_atau_nilai: `Mahir / Tuntas (${st.nilai_akhir})`,
            catatan: primaryMaterial
              ? `Pendalaman Bahan Ajar: ${primaryMaterial.judul}`
              : 'Apresiasi portofolio & tutor sebaya',
          })
        );
      });
    } else if (s.tpList[0]?.items?.length || primaryKktp?.rows?.length) {
      (s.tpList[0]?.items || []).slice(0, 10).forEach((tp) => {
        const matchKktp = primaryKktp?.rows?.find((kr) => kr.kode_tp === tp.kode_tp);
        rows.push(
          sanitizeRow({
            kolom_utama: `Pengayaan ${tp.materi || subjName}`,
            waktu_atau_kode: tp.kode_tp,
            uraian:
              matchKktp?.kategori_mahir ||
              `Tantangan HOTS & aplikasi kontekstual untuk ${tp.tujuan}`,
            status_atau_nilai: `Kriteria Mahir (>= ${highThreshold})`,
            catatan: primaryLkpd ? `LKPD: ${primaryLkpd.judul}` : 'Pengembangan kompetensi unggul',
          })
        );
      });
    }

    catatan_naratif =
      fallbackTuntas.length > 0
        ? `Program Pengayaan ${subjName} ${clsLabel} diikuti oleh ${fallbackTuntas.length} siswa yang telah melampaui ketuntasan KKTP (${kkm}) dengan skor rata-rata unggulan.`
        : `Rancangan Program Pengayaan ${subjName} ${clsLabel} disiapkan berbasis TP/ATP dan kriteria Mahir pada KKTP untuk memfasilitasi siswa berkecepatan belajar tinggi.`;
    rekomendasi_tindak_lanjut =
      `Dokumentasikan hasil karya/proyek pengayaan siswa ke dalam portofolio prestasi BK dan rapor semester.`;
  }

  // -------------------------------------------------------------------------
  // 9. REFLEKSI PEMBELAJARAN
  // -------------------------------------------------------------------------
  else if (jenisAdministrasi === 'Refleksi Pembelajaran') {
    const primaryModule = s.modules[0];
    const report = s.matchingSubjectReport;
    const primaryPkb = s.performances;
    const primaryAssess = s.assessments[0];

    judul = dedupeClassText(
      `Refleksi Pembelajaran — ${subjName} ${clsLabel} · Semester ${s.sem}${yearLabel}`
    );
    if (primaryModule) matchedSources.push('Modul Ajar');
    if (report) matchedSources.push('Nilai & Rapor Siswa');
    if (s.attendanceForDoc.length > 0) matchedSources.push('Absensi Siswa');
    if (s.scopedBkCases.length > 0) matchedSources.push('Bimbingan Konseling');
    if (primaryPkb.length > 0) matchedSources.push('Bukti Kinerja & PKB');
    if (s.tpList.length > 0) matchedSources.push('Tujuan Pembelajaran (TP)');

    const graded = (report?.students || []).filter((g) => hasGradeRowInput(g));
    const tuntasCount = graded.filter((g) => g.status_kktp === 'Tuntas').length;
    const tuntasPct = graded.length > 0 ? Math.round((tuntasCount / graded.length) * 100) : 0;

    rows.push(
      sanitizeRow({
        kolom_utama: '1. Keterlaksanaan Model & Sintaks Pembelajaran',
        waktu_atau_kode: primaryModule?.model_pembelajaran || ctx.model_pembelajaran || 'Deep Learning',
        uraian:
          primaryModule?.refleksi_guru ||
          `Pelaksanaan ${primaryModule?.jumlah_pertemuan || s.subjectSchedules.length || 1} pertemuan pada ${subjName} menggunakan metode ${
            primaryModule?.metode_pembelajaran || ctx.metode_pembelajaran || 'aktif'
          }.`,
        status_atau_nilai: primaryModule ? `Modul: ${primaryModule.status}` : 'Terevaluasi',
        catatan: `Total ${s.subjectSchedules.length} slot jadwal tersinkron`,
      })
    );

    rows.push(
      sanitizeRow({
        kolom_utama: '2. Ketercapaian Tujuan Pembelajaran (TP) & KKTP',
        waktu_atau_kode: `TP (${s.tpList.reduce((a, t) => a + (t.items?.length || 0), 0)} butir)`,
        uraian:
          graded.length > 0
            ? `Dari ${graded.length} siswa dinilai, ${tuntasCount} siswa (${tuntasPct}%) Tuntas KKTP ${report?.kkm || 75} dan ${
                graded.length - tuntasCount
              } siswa memerlukan bimbingan lanjutan.`
            : `Mengacu ${s.tpList[0]?.judul || subjName} dan instrumen ${primaryAssess?.judul || 'asesmen kelas'}.`,
        status_atau_nilai: graded.length > 0 ? `${tuntasPct}% Tuntas` : 'Observasi Proses',
        catatan: graded.length - tuntasCount > 0 ? 'Ditindaklanjuti ke Program Remedial' : 'Ketuntasan baik',
      })
    );

    rows.push(
      sanitizeRow({
        kolom_utama: '3. Partisipasi, Keterlibatan & Kehadiran Siswa',
        waktu_atau_kode: `${s.attendanceForDoc.length} Sesi Presensi`,
        uraian:
          primaryModule?.refleksi_peserta_didik ||
          `Tingkat kehadiran peserta didik mencapai ${s.attendanceRecap.totals.persentase}% (Hadir ${s.attendanceRecap.totals.hadir}, Telat ${s.attendanceRecap.totals.terlambat}, Sakit ${s.attendanceRecap.totals.sakit}, Izin ${s.attendanceRecap.totals.izin}, Alpa ${s.attendanceRecap.totals.alpa}).`,
        status_atau_nilai: `${s.attendanceRecap.totals.persentase}% Hadir`,
        catatan: `${s.attendanceRecap.rows.filter((r) => r.perluPembinaan).length} siswa perlu pembinaan kehadiran`,
      })
    );

    rows.push(
      sanitizeRow({
        kolom_utama: '4. Dinamika Karakter, Sosial & Kesiapan Belajar (BK)',
        waktu_atau_kode: `${s.scopedBkCases.length} Catatan BK`,
        uraian: `Terpantau ${s.bkProfiles.filter((p) => p.openCases > 0).length} pendampingan aktif dan ${
          s.bkProfiles.filter((p) => p.poinPrestasi > 0).length
        } apresiasi akhlak/prestasi siswa pada ${clsLabel}.`,
        status_atau_nilai: s.bkProfiles.some((p) => p.needsAttention) ? 'Perlu Pendampingan' : 'Kondusif',
        catatan: 'Terintegrasi dengan layanan Bimbingan Konseling MI',
      })
    );

    rows.push(
      sanitizeRow({
        kolom_utama: '5. Efektivitas Perangkat Ajar & Pengembangan PKB Guru',
        waktu_atau_kode: `${s.worksheets.length} LKPD · ${s.materials.length} Bahan Ajar`,
        uraian:
          primaryPkb[0]?.catatan_refleksi ||
          `Pemanfaatan ${s.modules.length} Modul Ajar, ${s.worksheets.length} LKPD, ${s.materials.length} Bahan Ajar, serta ${primaryPkb.length} indikator Bukti Kinerja & PKB Guru.`,
        status_atau_nilai: primaryPkb[0]?.status || 'Berkelanjutan',
        catatan: primaryPkb[0]?.indikator_kinerja ? clip(primaryPkb[0].indikator_kinerja, 160) : 'Evaluasi diri guru',
      })
    );

    catatan_naratif =
      `Refleksi Pembelajaran ${subjName} (${clsLabel}) menyintesiskan ketercapaian akademik (${tuntasPct}% tuntas dari ${graded.length} siswa ternilai), ` +
      `kehadiran (${s.attendanceRecap.totals.persentase}%), efektivitas perangkat ajar (Modul/LKPD/Asesmen), dinamika karakter BK, dan catatan PKB guru.`;
    rekomendasi_tindak_lanjut =
      `1) Adaptasi metode diferensiasi pada pertemuan berikutnya bagi siswa yang belum tuntas; 2) Perkuat umpan balik aktif pada LKPD; 3) Arsipkan temuan refleksi ini sebagai bukti fisik PKB Guru.`;
  }

  // -------------------------------------------------------------------------
  // 10. LAPORAN HASIL BELAJAR (when mode === 'laporan-hasil-belajar')
  // -------------------------------------------------------------------------
  else {
    const report = s.matchingSubjectReport;
    judul = dedupeClassText(`Laporan Hasil Belajar — ${subjName} ${clsLabel} · Semester ${s.sem}${yearLabel}`);
    if (report) matchedSources.push('Nilai & Rapor Siswa');
    if (s.roster.length > 0) matchedSources.push('Data Siswa');
    if (s.scopedAttendance.length > 0) matchedSources.push('Absensi Siswa');
    if (s.tpList.length > 0) matchedSources.push('TP');

    if (report?.students?.length) {
      report.students.slice(0, 50).forEach((st) => {
        rows.push(
          sanitizeRow({
            kolom_utama: st.nama_siswa,
            waktu_atau_kode: st.nisn || '—',
            uraian: st.deskripsi_capaian || `Formatif ${st.nilai_formatif} · Sumatif ${st.nilai_sumatif}`,
            status_atau_nilai: `${st.nilai_akhir} (${st.predikat})`,
            catatan: `${st.status_kktp} · ${st.catatan_guru || st.nilai_sikap}`,
          })
        );
      });
    }
    catatan_naratif =
      report?.catatan_kelas ||
      `Rekap hasil belajar ${subjName} ${clsLabel} Semester ${s.sem} memuat ${rows.length} peserta didik.`;
    rekomendasi_tindak_lanjut =
      `Sampaikan capaian belajar beserta saran pendampingan belajar di rumah kepada wali murid.`;
  }

  const uniqueSources = Array.from(new Set(matchedSources));
  return {
    judul,
    entries: rows.slice(0, 50),
    catatan_naratif,
    rekomendasi_tindak_lanjut,
    matchedSources: uniqueSources,
    summaryLine:
      rows.length > 0
        ? `${rows.length} baris ditarik otomatis dari ${uniqueSources.join(', ') || 'data aplikasi'}.`
        : 'Belum ada entri terisi pada menu terkait untuk konteks kelas/mapel ini.',
  };
}

export function buildCrossMenuSourceContext(
  jenisAdministrasi: string,
  datasets: CrossMenuDatasets,
  ctx: LearningContextInput,
  meta: SyncMetaNames
): string {
  const s = resolveScopedContext(datasets, ctx);
  const getSubjName = (id: string | null | undefined) =>
    meta.subjects.find((x) => x.id === id)?.nama_mapel || 'Mapel';
  const getClsName = (id: string | null | undefined) => {
    const found = meta.classes.find((x) => x.id === id);
    return found ? formatClassLabel(found, 'space') : `Fase ${ctx.fase}`;
  };
  const getStudentName = (id: string | null | undefined) =>
    datasets.students.find((x) => x.id === id)?.nama_lengkap || 'Siswa';

  const sections: Array<{ key: MenuSourceKey; title: string; body: string }> = [];

  // 1. Data Siswa
  if (s.roster.length > 0) {
    const namesPreview = s.roster
      .slice(0, 40)
      .map((st, idx) => `${idx + 1}. ${st.nama_lengkap} (${st.jenis_kelamin}, NIS/NISN: ${st.nis || st.nisn || '-'})`)
      .join('\n');
    sections.push({
      key: 'students',
      title: `DATA PESERTA DIDIK AKTIF (${s.roster.length} siswa)`,
      body: namesPreview,
    });
  }

  // 2. Jadwal Mengajar
  if (s.matchingSchedules.length > 0) {
    const schedLines = s.matchingSchedules
      .slice(0, 15)
      .map((sc) => {
        const tpCodes = (sc.linked_tp_ids || [])
          .map((k) => s.tpLookup.get(k)?.kode_tp || k)
          .join(', ');
        return `- ${sc.hari} ${sc.waktu_mulai}-${sc.waktu_selesai} (Jam ${sc.jam_ke || '-'}): ${getSubjName(sc.subject_id)} · ${getClsName(sc.class_id)} (${sc.jp_count} JP, Ruang ${sc.ruangan || '-'})${tpCodes ? ` | TP: ${tpCodes}` : ''}${sc.catatan_materi ? ` | Materi: ${sc.catatan_materi}` : ''}`;
      })
      .join('\n');
    sections.push({
      key: 'schedules',
      title: `JADWAL MENGAJAR GURU (${s.matchingSchedules.length} slot)`,
      body: schedLines,
    });
  }

  // 3. Perencanaan (CP / TP / ATP)
  const planningParts: string[] = [];
  if (s.cpList[0]) {
    planningParts.push(`CP (${s.cpList[0].judul}): ${clip(s.cpList[0].ringkasan_cp || s.cpList[0].elemen_cp.map((e) => `${e.elemen}: ${e.capaian}`).join('; '), 600)}`);
  }
  if (s.tpList[0]?.items?.length) {
    planningParts.push(
      `TP (${s.tpList[0].judul}):\n` +
        s.tpList[0].items
          .slice(0, 12)
          .map((it) => `  • [${it.kode_tp}] (${it.estimasi_jp} JP) ${it.materi}: ${it.tujuan}`)
          .join('\n')
    );
  }
  if (s.atpList[0]?.items?.length) {
    planningParts.push(
      `ATP (${s.atpList[0].judul}, ${s.atpList[0].total_jp} JP):\n` +
        s.atpList[0].items
          .slice(0, 8)
          .map((it) => `  • Urutan ${it.urutan} [${it.kode_tp}] ${it.semester} (${it.alokasi_jp} JP): ${it.materi}`)
          .join('\n')
    );
  }
  if (planningParts.length > 0) {
    sections.push({
      key: 'planning',
      title: 'PERENCANAAN PEMBELAJARAN (CP · TP · ATP)',
      body: planningParts.join('\n'),
    });
  }

  // 4. Program & Kalender (Kaldik · RPE · PROTA · PROMES · KKTP)
  const progParts: string[] = [];
  if (s.kaldikList[0]) {
    const k = s.kaldikList[0];
    const ag = k.agenda_penting?.slice(0, 8).map((a) => `${a.tanggal}: ${a.kegiatan} (${a.kategori})`).join('; ');
    progParts.push(`Kaldik (${k.judul}): Ganjil ${k.total_hari_efektif_ganjil} hari / ${k.total_pekan_efektif_ganjil} pekan efektif; Genap ${k.total_hari_efektif_genap} hari / ${k.total_pekan_efektif_genap} pekan.${ag ? ` Agenda: ${ag}` : ''}`);
  }
  if (s.rpeList[0]) {
    const r = s.rpeList[0];
    progParts.push(`RPE (${r.judul}): ${r.pekan_efektif} pekan efektif, ${r.total_jam_efektif} JP efektif, Jam Cadangan ${r.jam_cadangan} JP.`);
  }
  if (s.promesList[0]?.rows?.length) {
    progParts.push(
      `PROMES (${s.promesList[0].judul}):\n` +
        s.promesList[0].rows
          .slice(0, 8)
          .map((rw) => `  • ${rw.bulan} (${rw.minggu_efektif}): ${rw.materi_pokok} (${rw.alokasi_jp} JP)`)
          .join('\n')
    );
  }
  if (s.kktpList[0]) {
    const kk = s.kktpList[0];
    progParts.push(
      `KKTP (${kk.judul}, Pendekatan ${kk.pendekatan}, KKM ${kk.kkm_referensi ?? 75}):\n` +
        (kk.rows || [])
          .slice(0, 6)
          .map((kr) => `  • [${kr.kode_tp}] Indikator: ${clip(kr.indikator_ketercapaian, 140)} | Belum muncul: ${clip(kr.kategori_belum_muncul, 100)} | Mahir: ${clip(kr.kategori_mahir, 100)}`)
          .join('\n')
    );
  }
  if (progParts.length > 0) {
    sections.push({
      key: 'program',
      title: 'KALENDER & PROGRAM (KALDIK · RPE · PROMES · KKTP)',
      body: progParts.join('\n'),
    });
  }

  // 5. Perangkat Ajar (Modul · Asesmen · LKPD · Bahan Ajar)
  const matParts: string[] = [];
  if (s.modules[0]) {
    const m = s.modules[0];
    matParts.push(
      `Modul Ajar "${m.judul}" (${m.model_pembelajaran}, ${m.jumlah_pertemuan ?? 1} pertemuan, ${m.alokasi_waktu_jp ?? 2} JP):\n` +
        `  • TP: ${clip(m.tujuan_pembelajaran, 300)}\n` +
        (m.kegiatan_pembelajaran?.length
          ? m.kegiatan_pembelajaran
              .slice(0, 6)
              .map((kp) => `  • Pertemuan ${kp.pertemuan_ke}: ${kp.topik} | Inti: ${clip(kp.inti, 180)}`)
              .join('\n')
          : '') +
        (m.pengayaan_remedial ? `\n  • Remedial/Pengayaan Modul: ${clip(m.pengayaan_remedial, 260)}` : '') +
        (m.refleksi_guru ? `\n  • Refleksi Guru Modul: ${clip(m.refleksi_guru, 220)}` : '')
    );
  }
  if (s.assessments[0]) {
    const a = s.assessments[0];
    matParts.push(`Asesmen "${a.judul}" (${a.jenis_asesmen}, ${a.jumlah_soal} soal, materi: ${a.materi_pokok || '-'})`);
  }
  if (s.worksheets[0]) {
    matParts.push(`LKPD "${s.worksheets[0].judul}": ${clip(s.worksheets[0].tujuan_pembelajaran, 180)}`);
  }
  if (s.materials[0]) {
    matParts.push(`Bahan Ajar "${s.materials[0].judul}": ${clip(s.materials[0].ringkasan_materi, 180)}`);
  }
  if (matParts.length > 0) {
    sections.push({
      key: 'materials',
      title: 'PERANGKAT AJAR (MODUL · ASESMEN · LKPD · BAHAN AJAR)',
      body: matParts.join('\n'),
    });
  }

  // 6. Absensi Siswa
  if (s.attendanceForDoc.length > 0) {
    const attSummary =
      `Total ${s.attendanceForDoc.length} sesi · Rata-rata kehadiran: ${s.attendanceRecap.totals.persentase}% ` +
      `(H:${s.attendanceRecap.totals.hadir} T:${s.attendanceRecap.totals.terlambat} S:${s.attendanceRecap.totals.sakit} I:${s.attendanceRecap.totals.izin} A:${s.attendanceRecap.totals.alpa})\n` +
      s.attendanceRecap.rows
        .slice(0, 35)
        .map(
          (r) =>
            `- ${r.nama_siswa}: H=${r.hadir}, T=${r.terlambat}, S=${r.sakit}, I=${r.izin}, A=${r.alpa} (${r.persentase}%${r.perluPembinaan ? ' · PERLU PEMBINAAN' : ''})`
        )
        .join('\n');
    sections.push({
      key: 'attendance',
      title: 'REKAP ABSENSI SISWA',
      body: attSummary,
    });
  }

  // 7. Nilai & Rapor
  if (s.matchingSubjectReport?.students?.length) {
    const rep = s.matchingSubjectReport;
    const gradeLines = rep.students
      .slice(0, 40)
      .map(
        (g) =>
          `- ${g.nama_siswa}: Formatif=${g.nilai_formatif}, Sumatif=${g.nilai_sumatif}, Keterampilan=${g.nilai_keterampilan}, SAS=${g.nilai_sas ?? '-'}, Nilai Akhir=${g.nilai_akhir} (${g.predikat}, ${g.status_kktp})`
      )
      .join('\n');
    sections.push({
      key: 'grades',
      title: `REKAP NILAI SISWA (${rep.judul}, KKM ${rep.kkm})`,
      body: gradeLines,
    });
  }

  // 8. BK & Perkembangan Siswa
  if (s.scopedBkCases.length > 0 || s.scopedBkSchedules.length > 0) {
    const bkLines: string[] = [];
    s.scopedBkCases.slice(0, 15).forEach((c) => {
      bkLines.push(
        c.rahasia
          ? `- [${c.tanggal}] ${getStudentName(c.student_id)}: Layanan ${c.layanan_bk} (${c.bidang_masalah}, status ${c.status_kasus}) [Rahasia]`
          : `- [${c.tanggal}] ${getStudentName(c.student_id)}: ${c.jenis_entry} · ${c.judul_kasus} (${c.status_kasus}, poin ${c.poin_perubahan})`
      );
    });
    s.scopedBkSchedules.slice(0, 8).forEach((sc) => {
      bkLines.push(`- Jadwal BK [${sc.tanggal}]: ${sc.jenis_kegiatan} · ${sc.topik_agenda} (${sc.status_jadwal})`);
    });
    sections.push({
      key: 'bk',
      title: 'BIMBINGAN KONSELING (BK)',
      body: bkLines.join('\n'),
    });
  }

  // 9. Bukti Kinerja & PKB
  if (s.performances.length > 0) {
    const pkbLines = s.performances
      .slice(0, 10)
      .map((p) => `- [${p.domain_pkb}] ${clip(p.indikator_kinerja, 120)} | Status: ${p.status} | Refleksi: ${clip(p.catatan_refleksi, 120)}`)
      .join('\n');
    sections.push({
      key: 'pkb',
      title: 'BUKTI KINERJA & PKB GURU',
      body: pkbLines,
    });
  }

  // Prioritize sections relevant to the selected document type so nothing critical gets truncated
  const relevantOrder = getRelevantMenuSources(jenisAdministrasi);
  const rankMap = new Map(relevantOrder.map((k, idx) => [k, idx]));
  const sortedSections = [...sections].sort((a, b) => {
    const ra = rankMap.get(a.key) ?? 99;
    const rb = rankMap.get(b.key) ?? 99;
    return ra - rb;
  });

  const MAX_TOTAL_CHARS = 11_200;
  const header = `DATA TERINTEGRASI LINTAS MENU SIPENA-MISP UNTUK "${jenisAdministrasi.toUpperCase()}":\nGunakan nama siswa, jadwal, TP, nilai, presensi, catatan BK, dan agenda nyata di bawah ini sebagai fakta utama dokumen (jangan mengarang data fiktif jika data nyata sudah tersedia).`;

  const blocks: string[] = [header];
  let currentLength = header.length;

  for (const sec of sortedSections) {
    const isPrimary = rankMap.has(sec.key);
    const maxSecLen = isPrimary ? 3400 : 1200;
    const bodyText = sec.body.length > maxSecLen ? `${sec.body.slice(0, maxSecLen)}\n...(dipadatkan)` : sec.body;
    const chunk = `\n[${sec.title}]\n${bodyText}`;
    if (currentLength + chunk.length > MAX_TOTAL_CHARS) {
      const remaining = MAX_TOTAL_CHARS - currentLength;
      if (remaining > 300) {
        blocks.push(chunk.slice(0, remaining - 20) + '\n...(dipadatkan)');
      }
      break;
    }
    blocks.push(chunk);
    currentLength += chunk.length;
  }

  return blocks.join('\n');
}
