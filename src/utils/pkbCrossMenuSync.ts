import { computeAttendanceRecap } from '../services/attendanceService';
import { hasGradeRowInput } from '../services/gradeRaportService';
import type { TeacherPerformanceInput } from '../services/teacherPerformanceService';
import type {
  AcademicYear,
  DocumentBlock,
  KinerjaStatusType,
  Madrasah,
  PkbDomainType,
  SchoolClass,
  SemesterType,
  Subject,
  Teacher,
  TeacherPerformanceItem,
} from '../types/database';
import { formatClassLabel } from './format';
import type { CrossMenuDatasets } from './teacherAdminSync';

export interface PkbFilterScope {
  teacherId: string;
  semester: '' | SemesterType;
  academicYearId: string;
  todayIso: string;
}

export interface PkbMetaLookup {
  madrasah: Madrasah | null;
  teacher: Teacher | null;
  year: AcademicYear | null;
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
}

export interface PkbMenuEvidenceRow {
  id: string;
  menuLabel: string;
  domainPkb: PkbDomainType;
  itemCount: number;
  countBadge: string;
  hasData: boolean;
  dataSnapshot: string;
  evidenceDescription: string;
}

export interface PkbCrossMenuStats {
  totalStudents: number;
  maleStudents: number;
  femaleStudents: number;
  activeClassesCount: number;
  totalSchedules: number;
  totalWeeklyJp: number;
  totalCp: number;
  totalTpDocs: number;
  totalTpItems: number;
  totalAtp: number;
  totalAtpJp: number;
  totalKaldik: number;
  totalRpe: number;
  rpeEffectiveWeeks: number;
  totalProta: number;
  totalPromes: number;
  totalKktp: number;
  totalModules: number;
  totalAssessments: number;
  totalQuestionsCount: number;
  totalWorksheets: number;
  totalMaterials: number;
  attendanceSessionsCount: number;
  attendancePct: number;
  attendanceNeedSupport: number;
  reportsCount: number;
  gradedRowsCount: number;
  kktpPassPct: number;
  avgStudentScore: number;
  raportCardsCount: number;
  bkCasesCount: number;
  bkSchedulesCount: number;
  journalsCount: number;
  refleksiJournalsCount: number;
  remedialPengayaanCount: number;
  archivedDocsCount: number;
  archivedFinalCount: number;
}

export interface PkbCrossMenuSynthesis {
  menuRows: PkbMenuEvidenceRow[];
  activeMenuCount: number;
  totalMenuCount: number;
  generatedIndicators: TeacherPerformanceInput[];
  executiveSummary: string;
  recommendations: string[];
  stats: PkbCrossMenuStats;
}

function clip(text: string | null | undefined, max: number): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1))}…`;
}

function formatTitleSample(titles: Array<string | null | undefined>, maxItems = 3): string {
  const unique = Array.from(
    new Set(titles.map((t) => (t || '').trim()).filter((t) => t.length > 0))
  );
  if (unique.length === 0) return '—';
  const shown = unique.slice(0, maxItems).map((t) => `"${clip(t, 45)}"`);
  const extra = unique.length > maxItems ? ` (+${unique.length - maxItems} lainnya)` : '';
  return `${shown.join(', ')}${extra}`;
}

function statusFromScore(score: number): KinerjaStatusType {
  if (score >= 90) return 'Sangat Baik';
  if (score >= 78) return 'Terpenuhi / Baik';
  if (score >= 60) return 'Dalam Proses';
  return 'Belum Dinilai';
}

function matchTeacher(recordTeacherId: string | null | undefined, targetTeacherId: string): boolean {
  if (!targetTeacherId) return true;
  return !recordTeacherId || recordTeacherId === targetTeacherId;
}

function matchYear(recordYearId: string | null | undefined, targetYearId: string): boolean {
  if (!targetYearId) return true;
  return !recordYearId || recordYearId === targetYearId;
}

function matchSemester(
  recordSem: string | null | undefined,
  targetSem: '' | SemesterType
): boolean {
  if (!targetSem) return true;
  if (!recordSem || recordSem === '1 Tahun') return true;
  return recordSem === targetSem;
}

export function synthesizePkbFromAllMenus(
  datasets: CrossMenuDatasets,
  scope: PkbFilterScope,
  meta: PkbMetaLookup
): PkbCrossMenuSynthesis {
  const semDefault: SemesterType = (scope.semester || meta.year?.semester || 'Ganjil') as SemesterType;
  const teacherName = meta.teacher?.nama_lengkap || 'Guru Madrasah';
  const madrasahName = meta.madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah';
  const yearLabel = meta.year?.tahun_pelajaran || 'Tahun Pelajaran Aktif';

  const getSubjName = (id: string | null | undefined) =>
    meta.subjects.find((s) => s.id === id)?.nama_mapel || '';
  const getClsLabel = (id: string | null | undefined) => {
    const cls = meta.classes.find((c) => c.id === id);
    return cls ? formatClassLabel(cls, 'space') : '';
  };

  // 1. Students & Classes
  const activeStudents = datasets.students.filter(
    (s) => s.status_siswa === 'Aktif' && matchYear(s.academic_year_id, scope.academicYearId)
  );
  const teacherClassIds = new Set(
    meta.classes
      .filter((c) => !scope.teacherId || c.wali_kelas_id === scope.teacherId)
      .map((c) => c.id)
  );
  const schedules = datasets.schedules.filter(
    (sc) =>
      matchTeacher(sc.teacher_id, scope.teacherId) &&
      matchYear(sc.academic_year_id, scope.academicYearId) &&
      matchSemester(sc.semester, scope.semester)
  );
  schedules.forEach((sc) => {
    if (sc.class_id) teacherClassIds.add(sc.class_id);
  });

  const scopedStudents =
    scope.teacherId && teacherClassIds.size > 0
      ? activeStudents.filter((s) => !s.class_id || teacherClassIds.has(s.class_id))
      : activeStudents;
  const effectiveStudents = scopedStudents.length > 0 ? scopedStudents : activeStudents;
  const maleStudents = effectiveStudents.filter((s) => s.jenis_kelamin === 'L').length;
  const femaleStudents = effectiveStudents.filter((s) => s.jenis_kelamin === 'P').length;
  const uniqueClassCount = new Set(
    effectiveStudents.map((s) => s.class_id).filter(Boolean)
  ).size || teacherClassIds.size || meta.classes.length;

  // 2. Planning: CP, TP, ATP
  const cpList = datasets.cpList.filter((c) => matchYear(c.academic_year_id, scope.academicYearId));
  const tpList = datasets.tpList.filter((t) => matchSemester(t.semester, scope.semester));
  const totalTpItems = tpList.reduce((acc, t) => acc + (t.items?.length || 0), 0);
  const atpList = datasets.atpList.filter((a) => matchSemester(a.semester, scope.semester));
  const totalAtpJp = atpList.reduce((acc, a) => acc + (Number(a.total_jp) || 0), 0);

  // 3. Program & Kaldik
  const kaldikList = datasets.kaldikList.filter(
    (k) =>
      matchYear(k.academic_year_id, scope.academicYearId) &&
      matchSemester(k.semester_cakupan, scope.semester)
  );
  const rpeList = datasets.rpeList.filter(
    (r) =>
      matchYear(r.academic_year_id, scope.academicYearId) &&
      matchSemester(r.semester, scope.semester)
  );
  const rpeEffectiveWeeks = rpeList.reduce((acc, r) => acc + (Number(r.pekan_efektif) || 0), 0);
  const protaList = datasets.protaList.filter((p) => matchYear(p.academic_year_id, scope.academicYearId));
  const promesList = datasets.promesList.filter(
    (p) =>
      matchYear(p.academic_year_id, scope.academicYearId) &&
      matchSemester(p.semester, scope.semester)
  );
  const kktpList = datasets.kktpList;

  // 4. Perangkat Ajar: Modul, Asesmen, LKPD, Bahan Ajar
  const modules = datasets.modules.filter(
    (m) =>
      matchTeacher(m.teacher_id, scope.teacherId) &&
      matchYear(m.academic_year_id, scope.academicYearId) &&
      matchSemester(m.semester, scope.semester)
  );
  const assessments = datasets.assessments.filter((a) => matchSemester(a.semester, scope.semester));
  const totalQuestionsCount = assessments.reduce((acc, a) => acc + (Number(a.jumlah_soal) || 0), 0);
  const worksheets = datasets.worksheets.filter((w) => matchSemester(w.semester, scope.semester));
  const materials = datasets.materials.filter((m) => matchSemester(m.semester, scope.semester));

  // 5. Schedules JP
  const totalWeeklyJp = schedules.reduce((acc, s) => acc + (Number(s.jp_count) || 0), 0);
  const scheduleDays = Array.from(new Set(schedules.map((s) => s.hari)));
  const linkedTpTotal = schedules.reduce((acc, s) => acc + (s.linked_tp_ids?.length || 0), 0);

  // 6. Attendance
  const attendanceSessions = datasets.attendanceSessions.filter(
    (a) =>
      matchTeacher(a.teacher_id, scope.teacherId) &&
      matchYear(a.academic_year_id, scope.academicYearId) &&
      matchSemester(a.semester, scope.semester)
  );
  const attRecap = computeAttendanceRecap(attendanceSessions, effectiveStudents);
  const attendanceNeedSupport = attRecap.rows.filter((r) => r.perluPembinaan).length;

  // 7. Grades & Raport
  const reports = datasets.studentReports.filter(
    (r) =>
      matchTeacher(r.teacher_id, scope.teacherId) &&
      matchYear(r.academic_year_id, scope.academicYearId) &&
      matchSemester(r.semester, scope.semester)
  );
  const allGradedRows = reports.flatMap((r) =>
    (r.students || []).filter((g) => hasGradeRowInput(g))
  );
  const tuntasRows = allGradedRows.filter((g) => g.status_kktp === 'Tuntas').length;
  const kktpPassPct =
    allGradedRows.length > 0 ? Math.round((tuntasRows / allGradedRows.length) * 100) : 0;
  const avgStudentScore =
    allGradedRows.length > 0
      ? Math.round(
          (allGradedRows.reduce((acc, g) => acc + (Number(g.nilai_akhir) || 0), 0) /
            allGradedRows.length) *
            10
        ) / 10
      : 0;
  const raportCards = datasets.raportCards.filter(
    (c) =>
      matchTeacher(c.teacher_id, scope.teacherId) &&
      matchYear(c.academic_year_id, scope.academicYearId) &&
      matchSemester(c.semester, scope.semester)
  );

  // 8. BK
  const bkCases = datasets.bkCases.filter(
    (b) =>
      matchTeacher(b.teacher_id, scope.teacherId) &&
      matchYear(b.academic_year_id, scope.academicYearId) &&
      matchSemester(b.semester, scope.semester)
  );
  const bkSchedules = datasets.bkSchedules.filter(
    (b) =>
      matchTeacher(b.teacher_id, scope.teacherId) &&
      matchYear(b.academic_year_id, scope.academicYearId)
  );
  const bkResolvedCount = bkCases.filter((c) => c.status_kasus === 'Selesai').length;
  const bkParentCalls = bkSchedules.filter(
    (s) => s.jenis_kegiatan === 'Panggilan Orang Tua' || s.jenis_kegiatan === 'Home Visit'
  ).length;
  const bkPrestasiCount = bkCases.filter((c) => c.jenis_entry === 'Prestasi_Apresiasi').length;

  // 9. Administrasi Guru (Journals)
  const journals = datasets.journals.filter(
    (j) =>
      matchTeacher(j.teacher_id, scope.teacherId) &&
      matchYear(j.academic_year_id, scope.academicYearId) &&
      matchSemester(j.semester, scope.semester)
  );
  const jurnalMengajarCount = journals.filter(
    (j) => j.jenis_administrasi === 'Jurnal Mengajar' || j.jenis_administrasi === 'Jurnal Kelas'
  ).length;
  const refleksiJournals = journals.filter(
    (j) => j.jenis_administrasi === 'Refleksi Pembelajaran'
  );
  const remedialPengayaanJournals = journals.filter(
    (j) =>
      j.jenis_administrasi === 'Program Remedial' ||
      j.jenis_administrasi === 'Program Pengayaan'
  );

  // 10. Arsip Dokumen
  const docs = (datasets.documents || []).filter(
    (d) =>
      matchTeacher(d.teacher_id, scope.teacherId) &&
      matchYear(d.academic_year_id, scope.academicYearId) &&
      matchSemester(d.semester, scope.semester)
  );
  const archivedFinalCount = docs.filter((d) => d.status === 'Final').length;

  const stats: PkbCrossMenuStats = {
    totalStudents: effectiveStudents.length,
    maleStudents,
    femaleStudents,
    activeClassesCount: uniqueClassCount,
    totalSchedules: schedules.length,
    totalWeeklyJp,
    totalCp: cpList.length,
    totalTpDocs: tpList.length,
    totalTpItems,
    totalAtp: atpList.length,
    totalAtpJp,
    totalKaldik: kaldikList.length,
    totalRpe: rpeList.length,
    rpeEffectiveWeeks,
    totalProta: protaList.length,
    totalPromes: promesList.length,
    totalKktp: kktpList.length,
    totalModules: modules.length,
    totalAssessments: assessments.length,
    totalQuestionsCount,
    totalWorksheets: worksheets.length,
    totalMaterials: materials.length,
    attendanceSessionsCount: attendanceSessions.length,
    attendancePct: attRecap.totals.persentase,
    attendanceNeedSupport,
    reportsCount: reports.length,
    gradedRowsCount: allGradedRows.length,
    kktpPassPct,
    avgStudentScore,
    raportCardsCount: raportCards.length,
    bkCasesCount: bkCases.length,
    bkSchedulesCount: bkSchedules.length,
    journalsCount: journals.length,
    refleksiJournalsCount: refleksiJournals.length,
    remedialPengayaanCount: remedialPengayaanJournals.length,
    archivedDocsCount: docs.length,
    archivedFinalCount,
  };

  // Build 15 granular menu evidence rows covering every single functional menu
  const menuRows: PkbMenuEvidenceRow[] = [
    {
      id: 'cp',
      menuLabel: 'Capaian Pembelajaran (CP)',
      domainPkb: 'Pedagogik',
      itemCount: cpList.length,
      countBadge: `${cpList.length} dokumen`,
      hasData: cpList.length > 0,
      dataSnapshot:
        cpList.length > 0
          ? `${cpList.length} CP (${formatTitleSample(cpList.map((c) => c.judul), 2)})`
          : 'Belum ada dokumen CP',
      evidenceDescription:
        cpList.length > 0
          ? `Guru telah memetakan ${cpList.length} dokumen Capaian Pembelajaran (${formatTitleSample(
              cpList.map((c) => `${c.judul} [Fase ${c.fase}]`),
              2
            )}) sebagai fondasi kurikulum ${madrasahName}.`
          : 'Belum tersedia pemetaan dokumen CP pada periode aktif.',
    },
    {
      id: 'tp',
      menuLabel: 'Tujuan Pembelajaran (TP)',
      domainPkb: 'Pedagogik',
      itemCount: totalTpItems,
      countBadge: `${tpList.length} dok · ${totalTpItems} TP`,
      hasData: tpList.length > 0,
      dataSnapshot:
        tpList.length > 0
          ? `${totalTpItems} butir TP dari ${tpList.length} dokumen (${formatTitleSample(
              tpList.map((t) => t.judul),
              2
            )})`
          : 'Belum ada dokumen TP',
      evidenceDescription:
        tpList.length > 0
          ? `Merumuskan ${totalTpItems} butir Tujuan Pembelajaran terukur lintas materi pada ${tpList.length} dokumen TP (${formatTitleSample(
              tpList.map((t) => t.judul),
              2
            )}).`
          : 'Belum ada perumusan butir Tujuan Pembelajaran (TP) yang tersimpan.',
    },
    {
      id: 'atp',
      menuLabel: 'Alur Tujuan Pembelajaran (ATP)',
      domainPkb: 'Pedagogik',
      itemCount: atpList.length,
      countBadge: `${atpList.length} dok · ${totalAtpJp} JP`,
      hasData: atpList.length > 0,
      dataSnapshot:
        atpList.length > 0
          ? `${atpList.length} ATP (${totalAtpJp} JP total): ${formatTitleSample(
              atpList.map((a) => a.judul),
              2
            )}`
          : 'Belum ada dokumen ATP',
      evidenceDescription:
        atpList.length > 0
          ? `Menyusun ${atpList.length} dokumen Alur Tujuan Pembelajaran berurutan dengan total beban ${totalAtpJp} JP (${formatTitleSample(
              atpList.map((a) => a.judul),
              2
            )}).`
          : 'Belum tersedia Alur Tujuan Pembelajaran (ATP) untuk periode ini.',
    },
    {
      id: 'kaldik-rpe',
      menuLabel: 'Kalender Pendidikan & RPE',
      domainPkb: 'Pedagogik',
      itemCount: kaldikList.length + rpeList.length,
      countBadge: `${kaldikList.length} Kaldik · ${rpeList.length} RPE`,
      hasData: kaldikList.length + rpeList.length > 0,
      dataSnapshot:
        kaldikList.length + rpeList.length > 0
          ? `Kaldik: ${kaldikList[0]?.judul || '—'} | RPE: ${rpeList.length} dok (${rpeEffectiveWeeks} pekan efektif)`
          : 'Belum ada Kaldik / RPE',
      evidenceDescription:
        kaldikList.length + rpeList.length > 0
          ? `Menghitung kalender dan pekan efektif secara akurat (${kaldikList.length} Kaldik dan ${rpeList.length} RPE mencakup ${rpeEffectiveWeeks} pekan efektif belajar).`
          : 'Belum terdapat dokumen Kaldik atau Rincian Pekan Efektif (RPE).',
    },
    {
      id: 'prota-promes',
      menuLabel: 'Program Tahunan (PROTA) & PROMES',
      domainPkb: 'Pedagogik',
      itemCount: protaList.length + promesList.length,
      countBadge: `${protaList.length} PROTA · ${promesList.length} PROMES`,
      hasData: protaList.length + promesList.length > 0,
      dataSnapshot:
        protaList.length + promesList.length > 0
          ? `PROTA: ${formatTitleSample(protaList.map((p) => p.judul), 2)} | PROMES: ${formatTitleSample(
              promesList.map((p) => p.judul),
              2
            )}`
          : 'Belum ada PROTA / PROMES',
      evidenceDescription:
        protaList.length + promesList.length > 0
          ? `Distribusi waktu tahunan dan semester terdokumentasi rapi melalui ${protaList.length} PROTA dan ${promesList.length} PROMES sehingga target kurikulum terpantau.`
          : 'Belum ada dokumen Program Tahunan atau Program Semester tersimpan.',
    },
    {
      id: 'kktp',
      menuLabel: 'Kriteria Ketercapaian (KKTP)',
      domainPkb: 'Profesional',
      itemCount: kktpList.length,
      countBadge: `${kktpList.length} dokumen`,
      hasData: kktpList.length > 0,
      dataSnapshot:
        kktpList.length > 0
          ? `${kktpList.length} KKTP (${formatTitleSample(
              kktpList.map((k) => `${k.judul} [${k.pendekatan}]`),
              2
            )})`
          : 'Belum ada dokumen KKTP',
      evidenceDescription:
        kktpList.length > 0
          ? `Menetapkan standar ketuntasan belajar objektif melalui ${kktpList.length} dokumen KKTP (${kktpList
              .slice(0, 2)
              .map((k) => `${k.pendekatan}${k.kkm_referensi ? ` KKM ${k.kkm_referensi}` : ''}`)
              .join(', ')}).`
          : 'Belum terdapat dokumen KKTP sebagai acuan ketercapaian kompetensi.',
    },
    {
      id: 'modul-ajar',
      menuLabel: 'Modul Ajar',
      domainPkb: 'Pedagogik',
      itemCount: modules.length,
      countBadge: `${modules.length} modul`,
      hasData: modules.length > 0,
      dataSnapshot:
        modules.length > 0
          ? `${modules.length} Modul Ajar (${formatTitleSample(modules.map((m) => m.judul), 3)})`
          : 'Belum ada Modul Ajar',
      evidenceDescription:
        modules.length > 0
          ? `Merancang dan melaksanakan ${modules.length} Modul Ajar berdiferensiasi (${formatTitleSample(
              modules.map((m) => `${m.judul} [${m.model_pembelajaran || 'Deep Learning'}]`),
              2
            )}) lengkap dengan langkah kegiatan dan refleksi.`
          : 'Belum ada Modul Ajar yang tersusun pada periode ini.',
    },
    {
      id: 'lkpd-bahan-ajar',
      menuLabel: 'LKPD & Bahan Ajar',
      domainPkb: 'Profesional',
      itemCount: worksheets.length + materials.length,
      countBadge: `${worksheets.length} LKPD · ${materials.length} Bahan Ajar`,
      hasData: worksheets.length + materials.length > 0,
      dataSnapshot:
        worksheets.length + materials.length > 0
          ? `LKPD: ${formatTitleSample(worksheets.map((w) => w.judul), 2)} | Bahan Ajar: ${formatTitleSample(
              materials.map((m) => m.judul),
              2
            )}`
          : 'Belum ada LKPD / Bahan Ajar',
      evidenceDescription:
        worksheets.length + materials.length > 0
          ? `Mengembangkan media dan sumber belajar mandiri berupa ${worksheets.length} LKPD aktif serta ${materials.length} Bahan Ajar terstruktur sesuai kebutuhan siswa MI.`
          : 'Belum tersedia LKPD maupun Bahan Ajar buatan guru pada menu terkait.',
    },
    {
      id: 'asesmen',
      menuLabel: 'Asesmen & Bank Soal',
      domainPkb: 'Profesional',
      itemCount: assessments.length,
      countBadge: `${assessments.length} paket · ${totalQuestionsCount} soal`,
      hasData: assessments.length > 0,
      dataSnapshot:
        assessments.length > 0
          ? `${assessments.length} perangkat asesmen (${totalQuestionsCount} butir soal): ${formatTitleSample(
              assessments.map((a) => `${a.judul} (${a.jenis_asesmen})`),
              2
            )}`
          : 'Belum ada Asesmen',
      evidenceDescription:
        assessments.length > 0
          ? `Menyusun ${assessments.length} instrumen asesmen (${Array.from(
              new Set(assessments.map((a) => a.jenis_asesmen))
            ).join(', ')}) dengan total ${totalQuestionsCount} butir soal beserta kisi-kisi dan pedoman penskoran.`
          : 'Belum terdapat perangkat asesmen diagnostik/formatif/sumatif tersimpan.',
    },
    {
      id: 'jadwal-mengajar',
      menuLabel: 'Jadwal Mengajar Guru',
      domainPkb: 'Kepribadian',
      itemCount: schedules.length,
      countBadge: `${schedules.length} slot · ${totalWeeklyJp} JP/pekan`,
      hasData: schedules.length > 0,
      dataSnapshot:
        schedules.length > 0
          ? `${schedules.length} slot (${totalWeeklyJp} JP/pekan) di hari ${scheduleDays.join(', ')}; ${linkedTpTotal} TP tertaut`
          : 'Belum ada jadwal mengajar',
      evidenceDescription:
        schedules.length > 0
          ? `Menjalankan kewajiban tatap muka terjadwal sebanyak ${schedules.length} slot (${totalWeeklyJp} JP/minggu pada hari ${scheduleDays.join(
              ', '
            )}) dengan ${linkedTpTotal} tautan TP tersinkron.`
          : 'Belum ada slot jadwal mengajar yang diisi pada menu Jadwal Mengajar.',
    },
    {
      id: 'absensi-siswa',
      menuLabel: 'Absensi Siswa',
      domainPkb: 'Kepribadian',
      itemCount: attendanceSessions.length,
      countBadge: `${attendanceSessions.length} sesi · ${attRecap.totals.persentase}% hadir`,
      hasData: attendanceSessions.length > 0,
      dataSnapshot:
        attendanceSessions.length > 0
          ? `${attendanceSessions.length} sesi presensi · Hadir: ${attRecap.totals.hadir}, T:${attRecap.totals.terlambat}, S:${attRecap.totals.sakit}, I:${attRecap.totals.izin}, A:${attRecap.totals.alpa} (${attRecap.totals.persentase}%)`
          : 'Belum ada sesi absensi',
      evidenceDescription:
        attendanceSessions.length > 0
          ? `Disiplin melakukan pencatatan presensi kelas dalam ${attendanceSessions.length} sesi dengan tingkat kehadiran peserta didik ${attRecap.totals.persentase}% (${attendanceNeedSupport} siswa ditandai perlu pembinaan kehadiran).`
          : 'Belum ada rekaman sesi presensi siswa yang tercatat.',
    },
    {
      id: 'nilai-rapor',
      menuLabel: 'Nilai, Leger & Rapor Siswa',
      domainPkb: 'Profesional',
      itemCount: reports.length + raportCards.length,
      countBadge: `${reports.length} rekap · ${raportCards.length} rapor`,
      hasData: reports.length + raportCards.length > 0,
      dataSnapshot:
        reports.length + raportCards.length > 0
          ? `${reports.length} rekap nilai (${allGradedRows.length} entri dinilai, rata-rata ${avgStudentScore}, ${kktpPassPct}% Tuntas KKTP) · ${raportCards.length} kartu rapor`
          : 'Belum ada nilai / rapor siswa',
      evidenceDescription:
        reports.length + raportCards.length > 0
          ? `Melaksanakan penilaian autentik dan pelaporan hasil belajar pada ${reports.length} rekap mapel (${allGradedRows.length} data nilai siswa, rata-rata kelas ${avgStudentScore}, ketuntasan KKTP ${kktpPassPct}%) serta ${raportCards.length} dokumen rapor wali kelas.`
          : 'Belum tersedia rekap nilai mata pelajaran maupun kartu rapor siswa.',
    },
    {
      id: 'data-siswa-bk',
      menuLabel: 'Data Siswa & Bimbingan Konseling (BK)',
      domainPkb: 'Sosial',
      itemCount: effectiveStudents.length + bkCases.length + bkSchedules.length,
      countBadge: `${effectiveStudents.length} siswa · ${bkCases.length} BK · ${bkSchedules.length} agenda`,
      hasData: effectiveStudents.length + bkCases.length + bkSchedules.length > 0,
      dataSnapshot: `${effectiveStudents.length} siswa aktif (L:${maleStudents}, P:${femaleStudents}) di ${uniqueClassCount} kelas · ${bkCases.length} catatan BK (${bkResolvedCount} selesai, ${bkPrestasiCount} apresiasi) · ${bkParentCalls} koordinasi ortu`,
      evidenceDescription:
        bkCases.length + bkSchedules.length > 0
          ? `Membina ${effectiveStudents.length} peserta didik dengan ${bkCases.length} dokumentasi layanan BK (${bkResolvedCount} tuntas, ${bkPrestasiCount} apresiasi prestasi) dan ${bkSchedules.length} agenda konseling/komunikasi orang tua (${bkParentCalls} panggilan ortu/home visit).`
          : effectiveStudents.length > 0
          ? `Mengelola data ${effectiveStudents.length} peserta didik aktif pada ${uniqueClassCount} rombel sebagai dasar pendampingan sosial dan pembelajaran.`
          : 'Belum terdapat data siswa aktif maupun catatan layanan BK.',
    },
    {
      id: 'administrasi-guru',
      menuLabel: 'Administrasi Guru & Refleksi',
      domainPkb: 'Pengembangan Keprofesian Berkelanjutan (PKB)',
      itemCount: journals.length,
      countBadge: `${journals.length} dokumen`,
      hasData: journals.length > 0,
      dataSnapshot:
        journals.length > 0
          ? `${journals.length} dokumen (${jurnalMengajarCount} Jurnal, ${remedialPengayaanJournals.length} Remedial/Pengayaan, ${refleksiJournals.length} Refleksi): ${formatTitleSample(
              journals.map((j) => j.judul),
              2
            )}`
          : 'Belum ada dokumen administrasi guru',
      evidenceDescription:
        journals.length > 0
          ? `Tertib menyusun ${journals.length} dokumen administrasi kelas (${jurnalMengajarCount} jurnal pembelajaran, ${remedialPengayaanJournals.length} program remedial/pengayaan, serta ${refleksiJournals.length} refleksi pembelajaran berkelanjutan).`
          : 'Belum ada dokumen Jurnal Mengajar, Remedial/Pengayaan, atau Refleksi tersimpan.',
    },
    {
      id: 'arsip-dokumen',
      menuLabel: 'Arsip Dokumen Terpadu',
      domainPkb: 'Pengembangan Keprofesian Berkelanjutan (PKB)',
      itemCount: docs.length,
      countBadge: `${docs.length} arsip (${archivedFinalCount} Final)`,
      hasData: docs.length > 0,
      dataSnapshot:
        docs.length > 0
          ? `${docs.length} dokumen terarsip (${archivedFinalCount} berstatus Final, ${docs.length - archivedFinalCount} Draft)`
          : 'Belum ada dokumen di Arsip',
      evidenceDescription:
        docs.length > 0
          ? `Menghimpun ${docs.length} dokumen perangkat dan laporan resmi pada Arsip Digital SIPENA-MISP dengan ${archivedFinalCount} dokumen telah difinalisasi siap verifikasi kepala madrasah.`
          : 'Belum terdapat dokumen tersimpan pada Arsip Dokumen.',
    },
  ];

  const activeMenuCount = menuRows.filter((r) => r.hasData).length;
  const totalMenuCount = menuRows.length;

  // Synthesize concrete, data-backed TeacherPerformanceInput items across all 5 PKB domains
  const scoreFor = (points: Array<[boolean, number]>, base = 58): number => {
    const earned = points.reduce((acc, [cond, val]) => acc + (cond ? val : 0), base);
    return Math.min(98, Math.max(55, Math.round(earned)));
  };

  const generatedIndicators: TeacherPerformanceInput[] = [
    // 1. Pedagogik - Kurikulum & Perencanaan (CP, TP, ATP, PROTA, PROMES, Kaldik, RPE)
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Pedagogik',
      indikator_kinerja: clip(
        `Perencanaan Kurikulum & Program Pembelajaran (CP, ${totalTpItems} TP, ATP, Kaldik, RPE, PROTA & PROMES)`,
        245
      ),
      bukti_fisik: clip(
        `${cpList.length} CP, ${tpList.length} dok TP (${totalTpItems} butir), ${atpList.length} ATP (${totalAtpJp} JP), ${kaldikList.length} Kaldik, ${rpeList.length} RPE (${rpeEffectiveWeeks} pekan), ${protaList.length} PROTA, ${promesList.length} PROMES`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `Berdasarkan data menu Perencanaan & Program pada ${madrasahName} (${yearLabel}), ${teacherName} telah menyiapkan ${cpList.length} CP, ${totalTpItems} butir TP dari ${tpList.length} dokumen, dan ${atpList.length} ATP (${totalAtpJp} JP). Kalender & program terkelola melalui ${kaldikList.length} Kaldik, ${rpeList.length} RPE (${rpeEffectiveWeeks} pekan efektif), ${protaList.length} PROTA, dan ${promesList.length} PROMES (${formatTitleSample(
          [...tpList.map((t) => t.judul), ...promesList.map((p) => p.judul)],
          3
        )}).`,
        1950
      ),
      skor_penilaian: scoreFor([
        [cpList.length > 0, 8],
        [totalTpItems > 0, 10],
        [atpList.length > 0, 6],
        [kaldikList.length + rpeList.length > 0, 6],
        [protaList.length + promesList.length > 0, 6],
      ]),
      status: statusFromScore(
        scoreFor([
          [cpList.length > 0, 8],
          [totalTpItems > 0, 10],
          [atpList.length > 0, 6],
          [kaldikList.length + rpeList.length > 0, 6],
          [protaList.length + promesList.length > 0, 6],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 2. Pedagogik - Modul Ajar, LKPD & Diferensiasi
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Pedagogik',
      indikator_kinerja: clip(
        `Penyusunan & Pelaksanaan Modul Ajar Berdiferensiasi dan LKPD Peserta Didik (${modules.length} Modul, ${worksheets.length} LKPD)`,
        245
      ),
      bukti_fisik: clip(
        modules.length + worksheets.length > 0
          ? `${modules.length} Modul Ajar & ${worksheets.length} LKPD (${formatTitleSample(
              [...modules.map((m) => m.judul), ...worksheets.map((w) => w.judul)],
              2
            )})`
          : 'Dokumen Modul Ajar dan LKPD pada menu Perangkat Ajar',
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        modules.length > 0
          ? `Telah tersusun ${modules.length} Modul Ajar (${formatTitleSample(
              modules.map((m) => `${m.judul} · ${m.model_pembelajaran || 'Deep Learning'}`),
              3
            )}) yang terintegrasi dengan ${worksheets.length} LKPD (${formatTitleSample(
              worksheets.map((w) => w.judul),
              2
            )}). Sintaks pembelajaran aktif, diferensiasi konten/proses/produk, serta pertanyaan pemantik telah disiapkan untuk ${effectiveStudents.length} siswa.`
          : `Baru tercatat ${worksheets.length} LKPD dan belum ada Modul Ajar tersimpan untuk konteks ini; perlu melengkapi Modul Ajar agar sinkron dengan TP.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [modules.length >= 1, 18],
        [modules.length >= 2, 6],
        [worksheets.length >= 1, 10],
        [modules.some((m) => Boolean(m.refleksi_guru?.trim())), 4],
      ]),
      status: statusFromScore(
        scoreFor([
          [modules.length >= 1, 18],
          [modules.length >= 2, 6],
          [worksheets.length >= 1, 10],
          [modules.some((m) => Boolean(m.refleksi_guru?.trim())), 4],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 3. Profesional - Bahan Ajar & Pengembangan Media Digital
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Profesional',
      indikator_kinerja: clip(
        `Penguasaan Materi & Pengembangan Bahan Ajar Terstruktur (${materials.length} Bahan Ajar · ${schedules.length} Slot Mapel)`,
        245
      ),
      bukti_fisik: clip(
        materials.length > 0
          ? `${materials.length} Bahan Ajar (${formatTitleSample(materials.map((m) => m.judul), 2)}) · Jadwal ${totalWeeklyJp} JP/pekan`
          : `Perangkat Bahan Ajar & Jadwal Mengajar (${schedules.length} slot / ${totalWeeklyJp} JP)`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `Pada domain Profesional, ${teacherName} mengembangkan ${materials.length} dokumen Bahan Ajar (${formatTitleSample(
          materials.map((m) => `${m.judul}${m.bab_materi ? ` - ${m.bab_materi}` : ''}`),
          3
        )}) guna mendukung pengajaran di ${
          Array.from(new Set(schedules.map((s) => getSubjName(s.subject_id)).filter(Boolean))).join(', ') ||
          'mata pelajaran terampu'
        } dengan total beban mengajar ${totalWeeklyJp} JP per minggu.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [materials.length >= 1, 18],
        [materials.length >= 2, 6],
        [schedules.length >= 1, 10],
        [linkedTpTotal > 0, 4],
      ]),
      status: statusFromScore(
        scoreFor([
          [materials.length >= 1, 18],
          [materials.length >= 2, 6],
          [schedules.length >= 1, 10],
          [linkedTpTotal > 0, 4],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 4. Profesional - Asesmen, KKTP, Nilai & Tindak Lanjut Remedial/Pengayaan
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Profesional',
      indikator_kinerja: clip(
        `Pelaksanaan Asesmen, Analisis Ketuntasan KKTP & Pelaporan Hasil Belajar (${assessments.length} Asesmen, ${reports.length} Rekap Nilai, ${raportCards.length} Rapor)`,
        245
      ),
      bukti_fisik: clip(
        `${assessments.length} Asesmen (${totalQuestionsCount} soal), ${kktpList.length} KKTP, ${reports.length} Rekap Nilai (Rata-rata ${avgStudentScore} · ${kktpPassPct}% Tuntas), ${raportCards.length} Rapor`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `Evaluasi hasil belajar dilaksanakan melalui ${assessments.length} perangkat asesmen (${totalQuestionsCount} butir soal) berpedoman pada ${kktpList.length} KKTP. Dari ${reports.length} rekap nilai (${allGradedRows.length} entri penilaian siswa), diperoleh rata-rata kelas ${avgStudentScore} dengan persentase ketuntasan KKTP ${kktpPassPct}%, dilengkapi ${raportCards.length} kartu rapor wali kelas serta ${remedialPengayaanJournals.length} dokumen tindak lanjut remedial/pengayaan.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [assessments.length >= 1, 10],
        [kktpList.length >= 1, 8],
        [allGradedRows.length > 0, 10],
        [raportCards.length > 0, 6],
        [kktpPassPct >= 75, 4],
      ]),
      status: statusFromScore(
        scoreFor([
          [assessments.length >= 1, 10],
          [kktpList.length >= 1, 8],
          [allGradedRows.length > 0, 10],
          [raportCards.length > 0, 6],
          [kktpPassPct >= 75, 4],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 5. Kepribadian - Kedisiplinan Mengajar, Jadwal & Presensi Kelas
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Kepribadian',
      indikator_kinerja: clip(
        `Kedisiplinan Pelaksanaan Jadwal Mengajar & Ketertiban Presensi Kelas (${schedules.length} Slot Jadwal · ${attendanceSessions.length} Sesi Absensi)`,
        245
      ),
      bukti_fisik: clip(
        `Jadwal ${totalWeeklyJp} JP/pekan (${scheduleDays.join(', ') || 'Aktif'}), ${attendanceSessions.length} sesi presensi (${attRecap.totals.persentase}% hadir), ${jurnalMengajarCount} Jurnal Mengajar/Kelas`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `${teacherName} menjaga ketertiban pelaksanaan pembelajaran sesuai ${schedules.length} slot jadwal (${totalWeeklyJp} JP/pekan di ${
          Array.from(new Set(schedules.map((s) => getClsLabel(s.class_id)).filter(Boolean))).join(', ') ||
          `${uniqueClassCount} kelas`
        }) serta mencatat kehadiran siswa secara konsisten dalam ${attendanceSessions.length} sesi absensi (tingkat kehadiran ${attRecap.totals.persentase}%, H:${attRecap.totals.hadir} T:${attRecap.totals.terlambat} S:${attRecap.totals.sakit} I:${attRecap.totals.izin} A:${attRecap.totals.alpa}) dan ${jurnalMengajarCount} jurnal kelas/mengajar.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [schedules.length > 0, 12],
        [attendanceSessions.length > 0, 12],
        [attRecap.totals.persentase >= 85, 8],
        [jurnalMengajarCount > 0, 6],
      ]),
      status: statusFromScore(
        scoreFor([
          [schedules.length > 0, 12],
          [attendanceSessions.length > 0, 12],
          [attRecap.totals.persentase >= 85, 8],
          [jurnalMengajarCount > 0, 6],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 6. Sosial - Pendampingan Siswa, Bimbingan Konseling & Komunikasi Orang Tua
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Sosial',
      indikator_kinerja: clip(
        `Komunikasi Efektif Orang Tua, Pembinaan Karakter & Layanan BK (${effectiveStudents.length} Siswa · ${bkCases.length} Layanan BK · ${bkSchedules.length} Agenda Wali)`,
        245
      ),
      bukti_fisik: clip(
        `${bkCases.length} Catatan BK (${bkResolvedCount} selesai, ${bkPrestasiCount} apresiasi), ${bkSchedules.length} Jadwal BK/Ortu (${bkParentCalls} panggilan ortu/home visit), ${attendanceNeedSupport} pemantauan kehadiran`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `Terhadap ${effectiveStudents.length} siswa aktif (L:${maleStudents}, P:${femaleStudents}), telah dilaksanakan ${bkCases.length} layanan bimbingan/pembinaan (${bkResolvedCount} kasus selesai, ${bkPrestasiCount} apresiasi akhlak/prestasi) serta ${bkSchedules.length} agenda koordinasi termasuk ${bkParentCalls} konsultasi orang tua/home visit. Siswa dengan catatan kehadiran kurang (${attendanceNeedSupport} anak) mendapat pendampingan persuasif bersama wali murid.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [effectiveStudents.length > 0, 12],
        [bkCases.length > 0, 12],
        [bkSchedules.length > 0, 8],
        [raportCards.some((r) => Boolean(r.catatan_wali_kelas?.trim())), 6],
      ]),
      status: statusFromScore(
        scoreFor([
          [effectiveStudents.length > 0, 12],
          [bkCases.length > 0, 12],
          [bkSchedules.length > 0, 8],
          [raportCards.some((r) => Boolean(r.catatan_wali_kelas?.trim())), 6],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },

    // 7. PKB - Refleksi Pembelajaran, Tata Kelola Administrasi & Arsip Digital Berkelanjutan
    {
      teacher_id: scope.teacherId || meta.teacher?.id || null,
      academic_year_id: scope.academicYearId || meta.year?.id || null,
      semester: semDefault,
      domain_pkb: 'Pengembangan Keprofesian Berkelanjutan (PKB)',
      indikator_kinerja: clip(
        `Refleksi Pembelajaran Berkelanjutan & Digitalisasi Portofolio Administrasi (${journals.length} Administrasi Guru · ${docs.length} Arsip Dokumen)`,
        245
      ),
      bukti_fisik: clip(
        `${journals.length} Dokumen Administrasi Guru (${refleksiJournals.length} Refleksi, ${remedialPengayaanJournals.length} Remedial/Pengayaan) & ${docs.length} Arsip Dokumen (${archivedFinalCount} Final)`,
        295
      ),
      tautan_dokumen: '',
      catatan_refleksi: clip(
        `Guru melakukan evaluasi diri dan peningkatan mutu berkelanjutan melalui ${refleksiJournals.length} dokumen Refleksi Pembelajaran dari total ${journals.length} dokumen Administrasi Guru (${formatTitleSample(
          journals.map((j) => j.judul),
          3
        )}). Sebanyak ${docs.length} perangkat telah terarsip rapi pada Arsip Digital SIPENA-MISP (${archivedFinalCount} berstatus Final) dari ${activeMenuCount}/${totalMenuCount} menu aplikasi yang aktif terisi.`,
        1950
      ),
      skor_penilaian: scoreFor([
        [journals.length > 0, 10],
        [refleksiJournals.length > 0, 8],
        [docs.length >= 3, 10],
        [archivedFinalCount >= 1, 6],
        [activeMenuCount >= 8, 4],
      ]),
      status: statusFromScore(
        scoreFor([
          [journals.length > 0, 10],
          [refleksiJournals.length > 0, 8],
          [docs.length >= 3, 10],
          [archivedFinalCount >= 1, 6],
          [activeMenuCount >= 8, 4],
        ])
      ),
      tanggal_unggah: scope.todayIso,
    },
  ];

  const executiveSummary =
    `Dokumen Bukti Kinerja & PKB Guru ini disusun secara faktual dari integrasi ${activeMenuCount} dari ${totalMenuCount} menu aktif pada SIPENA-MISP untuk ${teacherName} di ${madrasahName} (${yearLabel}, Semester ${semDefault}). ` +
    `Dalam aspek perencanaan dan perangkat ajar, tercatat ${cpList.length} CP, ${tpList.length} dokumen TP (${totalTpItems} butir), ${atpList.length} ATP (${totalAtpJp} JP), ${kaldikList.length} Kaldik, ${rpeList.length} RPE (${rpeEffectiveWeeks} pekan efektif), ${protaList.length} PROTA, ${promesList.length} PROMES, ${kktpList.length} KKTP, ${modules.length} Modul Ajar, ${worksheets.length} LKPD, ${materials.length} Bahan Ajar, dan ${assessments.length} Asesmen (${totalQuestionsCount} butir soal). ` +
    `Dalam pelaksanaan pembelajaran dan pembinaan terhadap ${effectiveStudents.length} siswa aktif pada ${uniqueClassCount} kelas, terlaksana ${schedules.length} slot Jadwal Mengajar (${totalWeeklyJp} JP/pekan), ${attendanceSessions.length} sesi Absensi (${attRecap.totals.persentase}% kehadiran), ${reports.length} rekap nilai (rata-rata ${avgStudentScore}, ketuntasan KKTP ${kktpPassPct}%), ${raportCards.length} kartu rapor, ${bkCases.length} layanan BK (${bkSchedules.length} agenda koordinasi), ${journals.length} Administrasi Guru, serta ${docs.length} Arsip Dokumen (${archivedFinalCount} Final).`;

  const recommendations: string[] = [];
  if (modules.length === 0 || worksheets.length === 0) {
    recommendations.push(
      `Lengkapi perangkat ajar pada menu Modul Ajar (${modules.length} tersedia) dan LKPD (${worksheets.length} tersedia) agar seluruh butir TP (${totalTpItems} butir) memiliki instrumen pembelajaran berdiferensiasi.`
    );
  }
  if (attendanceSessions.length === 0 || attendanceNeedSupport > 0) {
    recommendations.push(
      attendanceSessions.length === 0
        ? 'Aktifkan pencatatan presensi harian/mapel di menu Absensi Siswa agar rasio kehadiran kelas terdokumentasi sebagai bukti kedisiplinan guru.'
        : `Tindak lanjuti ${attendanceNeedSupport} siswa yang memerlukan pembinaan kehadiran (Alpa >= 3 atau hadir < 80%) melalui koordinasi BK dan wali murid.`
    );
  }
  if (allGradedRows.length > 0 && kktpPassPct < 85) {
    recommendations.push(
      `Tingkatkan ketuntasan belajar kelas (saat ini ${kktpPassPct}%, rata-rata ${avgStudentScore}) dengan menyusun Program Remedial terfokus di menu Administrasi Guru bagi siswa berstatus Perlu Bimbingan.`
    );
  } else if (reports.length === 0) {
    recommendations.push(
      'Dokumentasikan hasil penilaian formatif/sumatif pada menu Nilai & Rapor Siswa agar ketercapaian KKTP terukur secara kuantitatif di portofolio kinerja.'
    );
  }
  if (refleksiJournals.length === 0) {
    recommendations.push(
      'Susun minimal satu dokumen Refleksi Pembelajaran pada menu Administrasi Guru setiap akhir bab untuk memperkuat bukti fisik Pengembangan Keprofesian Berkelanjutan (PKB).'
    );
  }
  if (docs.length > 0 && archivedFinalCount < docs.length) {
    recommendations.push(
      `Tinjau dan finalisasi ${docs.length - archivedFinalCount} dokumen berstatus Draft di Arsip Dokumen agar siap divalidasi dan ditandatangani Kepala Madrasah.`
    );
  }
  if (recommendations.length < 3) {
    recommendations.push(
      'Dokumentasikan sertifikat KKG/Diklat, karya inovatif, atau Penelitian Tindakan Kelas (PTK) ke dalam domain Pengembangan Keprofesian Berkelanjutan (PKB) untuk meraih predikat Sangat Baik.'
    );
  }

  return {
    menuRows,
    activeMenuCount,
    totalMenuCount,
    generatedIndicators,
    executiveSummary,
    recommendations,
    stats,
  };
}

export function buildPkbPromptSourceText(
  synthesis: PkbCrossMenuSynthesis,
  scope: PkbFilterScope,
  meta: PkbMetaLookup
): string {
  const header = [
    `DATA NYATA LINTAS MENU SIPENA-MISP UNTUK DOKUMEN BUKTI KINERJA & PKB GURU`,
    `Madrasah: ${meta.madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'}`,
    `Guru: ${meta.teacher?.nama_lengkap || 'Guru MI'} (${meta.teacher?.jabatan || 'Guru Kelas'})`,
    `Periode: ${meta.year?.tahun_pelajaran || '-'} · Semester ${scope.semester || meta.year?.semester || 'Ganjil'}`,
    `Cakupan Menu Aktif: ${synthesis.activeMenuCount} dari ${synthesis.totalMenuCount} menu aplikasi`,
    `\nRINGKASAN FAKTA TIAP MENU:`,
  ];

  const rows = synthesis.menuRows.map(
    (r, idx) =>
      `${idx + 1}. [${r.menuLabel}] (Domain: ${r.domainPkb} | Jumlah: ${r.countBadge})\n` +
      `   Data Riil: ${r.dataSnapshot}\n` +
      `   Bukti Kinerja: ${r.evidenceDescription}`
  );

  const rec = [
    `\nTEMUAN & REKOMENDASI OTOMATIS:`,
    ...synthesis.recommendations.map((x, i) => `- (${i + 1}) ${x}`),
  ];

  return [...header, ...rows, ...rec].join('\n').slice(0, 11_200);
}

export function buildRichPkbReportBlocks(params: {
  synthesis: PkbCrossMenuSynthesis;
  savedPerformances: TeacherPerformanceItem[];
  domainAnalytics: Array<{ domain: PkbDomainType; count: number; avg: number; fulfilled: number }>;
  meta: PkbMetaLookup;
  scope: PkbFilterScope;
  customExecutiveSummary?: string;
  customRecommendations?: string;
  kpi: { total: number; fulfilled: number; avgScore: number; pkbCount: number; completionRate: number };
}): DocumentBlock[] {
  const {
    synthesis,
    savedPerformances,
    domainAnalytics,
    meta,
    scope,
    customExecutiveSummary,
    customRecommendations,
    kpi,
  } = params;

  const effectiveSummary = customExecutiveSummary?.trim() || synthesis.executiveSummary;
  const effectiveRecommendations = customRecommendations?.trim()
    ? customRecommendations
        .split('\n')
        .map((s) => s.replace(/^[-•\d.)\s]+/, '').trim())
        .filter(Boolean)
    : synthesis.recommendations;

  // Use saved items if available, otherwise showcase the synthesized cross-menu indicators so document is never empty
  const portfolioRows =
    savedPerformances.length > 0
      ? savedPerformances.map((p, idx) => [
          String(idx + 1),
          p.domain_pkb,
          `${p.indikator_kinerja}\nBukti Fisik: ${p.bukti_fisik || '—'}`,
          p.catatan_refleksi || '—',
          String(p.skor_penilaian),
          p.status,
        ])
      : synthesis.generatedIndicators.map((p, idx) => [
          String(idx + 1),
          p.domain_pkb,
          `${p.indikator_kinerja}\nBukti Fisik: ${p.bukti_fisik || '—'}`,
          p.catatan_refleksi || '—',
          String(p.skor_penilaian),
          p.status,
        ]);

  const effectiveKpiTotal =
    savedPerformances.length > 0 ? kpi.total : synthesis.generatedIndicators.length;
  const effectiveKpiFulfilled =
    savedPerformances.length > 0
      ? kpi.fulfilled
      : synthesis.generatedIndicators.filter(
          (p) => p.status === 'Terpenuhi / Baik' || p.status === 'Sangat Baik'
        ).length;
  const effectiveAvg =
    savedPerformances.length > 0
      ? kpi.avgScore
      : Math.round(
          synthesis.generatedIndicators.reduce((a, b) => a + b.skor_penilaian, 0) /
            Math.max(1, synthesis.generatedIndicators.length)
        );
  const effectiveRate =
    effectiveKpiTotal > 0 ? Math.round((effectiveKpiFulfilled / effectiveKpiTotal) * 100) : 0;

  return [
    {
      id: 'pkb-doc-identitas',
      type: 'table',
      title: 'I. Identitas Pendidik, Madrasah & Ringkasan Capaian Kinerja',
      headers: ['Komponen Portofolio', 'Keterangan'],
      rows: [
        ['Nama Guru / Pendidik', meta.teacher?.nama_lengkap || 'Semua Guru Madrasah'],
        [
          'NIP / NUPTK',
          [meta.teacher?.nip, meta.teacher?.nuptk].filter(Boolean).join(' / ') || '—',
        ],
        [
          'Jabatan / Status Kepegawaian',
          `${meta.teacher?.jabatan || 'Guru Kelas'} (${meta.teacher?.status_kepegawaian || 'Aktif'})`,
        ],
        ['Satuan Pendidikan / Madrasah', meta.madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'],
        [
          'Tahun Pelajaran / Semester',
          `${meta.year?.tahun_pelajaran || '2026/2027'} · Semester ${scope.semester || meta.year?.semester || 'Ganjil'}`,
        ],
        [
          'Cakupan Integrasi Menu Aplikasi',
          `${synthesis.activeMenuCount} dari ${synthesis.totalMenuCount} menu SIPENA-MISP memiliki data riil`,
        ],
        [
          'Akumulasi Penilaian Kinerja',
          `${effectiveKpiFulfilled} dari ${effectiveKpiTotal} indikator terpenuhi (${effectiveRate}%) · Rata-rata Skor: ${effectiveAvg}/100 (${statusFromScore(effectiveAvg)})`,
        ],
      ],
    },
    {
      id: 'pkb-doc-exec-h',
      type: 'heading',
      title: 'II. Ringkasan Eksekutif Bukti Kinerja Berbasis Data Aplikasi',
    },
    {
      id: 'pkb-doc-exec-p',
      type: 'paragraph',
      text: effectiveSummary,
    },
    {
      id: 'pkb-doc-menu-h',
      type: 'heading',
      title: 'III. Rekapitulasi Bukti Kinerja dari Seluruh Menu Aplikasi SIPENA-MISP',
    },
    {
      id: 'pkb-doc-menu-tbl',
      type: 'table',
      headers: [
        'No',
        'Menu Sumber Aplikasi',
        'Domain PKB',
        'Data Riil yang Diambil',
        'Deskripsi Bukti Kinerja',
      ],
      rows: synthesis.menuRows.map((m, idx) => [
        String(idx + 1),
        `${m.menuLabel}\n(${m.countBadge})`,
        m.domainPkb,
        m.dataSnapshot,
        m.evidenceDescription,
      ]),
    },
    {
      id: 'pkb-doc-port-h',
      type: 'heading',
      title: 'IV. Rincian Portofolio Indikator Kinerja & Bukti Fisik (5 Domain Kompetensi)',
    },
    {
      id: 'pkb-doc-port-tbl',
      type: 'table',
      headers: [
        'No',
        'Domain PKB',
        'Indikator Kinerja & Bukti Fisik',
        'Deskripsi Kinerja & Catatan Refleksi Sesuai Data',
        'Skor',
        'Status',
      ],
      rows: portfolioRows,
    },
    {
      id: 'pkb-doc-domain-h',
      type: 'heading',
      title: 'V. Rekapitulasi Skor per Domain Kompetensi Guru & PKB',
    },
    {
      id: 'pkb-doc-domain-tbl',
      type: 'table',
      headers: ['Domain Kompetensi Guru', 'Jumlah Indikator', 'Terpenuhi', 'Rata-rata Skor', 'Predikat'],
      rows: domainAnalytics.map((d) => [
        d.domain,
        String(d.count),
        String(d.fulfilled),
        `${d.avg}/100`,
        d.count > 0 ? statusFromScore(d.avg) : 'Belum Dinilai',
      ]),
    },
    {
      id: 'pkb-doc-rec-h',
      type: 'heading',
      title: 'VI. Rekomendasi Tindak Lanjut & Rencana Pengembangan Diri (PKB)',
    },
    {
      id: 'pkb-doc-rec-list',
      type: 'list',
      items: effectiveRecommendations,
    },
  ];
}
