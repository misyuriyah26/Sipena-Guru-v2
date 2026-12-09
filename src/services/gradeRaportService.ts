import { apiRequest } from '../lib/apiClient';
import type {
  DocumentBlock,
  DocumentStatus,
  FaseType,
  SemesterType,
  Student,
  StudentAttendanceSession,
  StudentGradeRow,
  StudentRaportCard,
  StudentReport,
  Subject,
} from '../types/database';
import { computeAttendanceRecap } from './attendanceService';
import { syncToArchiveDocument } from './curriculumDataService';

export type RaportCardSaveInput = Omit<
  StudentRaportCard,
  'id' | 'userId' | 'createdAt' | 'updatedAt'
>;

export interface AttendanceRaportSummary {
  sakit: number;
  izin: number;
  alpa: number;
  hadir: number;
  terlambat: number;
  totalSesi: number;
  sourceLabel: string;
}

export interface StudentLegerRow {
  key: string;
  student: Student;
  subjectGrades: Record<string, StudentGradeRow | undefined>;
  filledSubjectsCount: number;
  totalNilai: number;
  rataRata: number;
  tuntasCount: number;
  belumTuntasCount: number;
  peringkat: number | null;
  attendanceSynced: AttendanceRaportSummary;
  attendanceEffective: AttendanceRaportSummary;
  attendanceMode: 'sync' | 'manual';
  raportCard: StudentRaportCard | null;
}

export interface ClassLegerResult {
  rows: StudentLegerRow[];
  subjectsWithGrades: Subject[];
  missingSubjectIds: string[];
  classAverage: number;
  attendanceSessionsUsedCount: number;
  attendanceSourceType: 'Harian' | 'Mata Pelajaran' | 'Belum Ada';
}

export function clampScore(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(100, Math.max(0, Math.round(v * 10) / 10));
}

export function getSumatifBabKey(babNumber: number): string {
  return `BAB ${babNumber}`;
}

export function getSumatifBabScore(
  sumatifBab: Record<string, number> | undefined,
  babNumber: number
): number | undefined {
  if (!sumatifBab || typeof sumatifBab !== 'object') return undefined;
  const v = sumatifBab[`BAB ${babNumber}`] ?? sumatifBab[String(babNumber)];
  return typeof v === 'number' && Number.isFinite(v) ? clampScore(v) : undefined;
}

export function computeSumatifBabAverage(
  sumatifBab: Record<string, number> | undefined,
  jumlahBab: number,
  fallbackSumatif?: number
): number {
  const safeBabCount = Math.min(Math.max(1, Math.round(jumlahBab || 4)), 15);
  if (sumatifBab && typeof sumatifBab === 'object') {
    const filled: number[] = [];
    for (let i = 1; i <= safeBabCount; i++) {
      const score = getSumatifBabScore(sumatifBab, i);
      if (score !== undefined) filled.push(score);
    }
    if (filled.length > 0) {
      const sum = filled.reduce((acc, v) => acc + v, 0);
      return Math.round((sum / filled.length) * 10) / 10;
    }
    if (Object.keys(sumatifBab).length === 0 && (fallbackSumatif ?? 0) > 0) {
      return clampScore(fallbackSumatif ?? 0);
    }
    return 0;
  }
  return clampScore(fallbackSumatif ?? 0);
}

export function hasGradeRowInput(gr: StudentGradeRow | undefined): boolean {
  if (!gr) return false;
  const hasBabScore = Boolean(
    gr.sumatif_bab &&
      Object.values(gr.sumatif_bab).some((v) => typeof v === 'number' && Number.isFinite(v))
  );
  return (
    gr.nilai_akhir > 0 ||
    gr.nilai_formatif > 0 ||
    gr.nilai_sumatif > 0 ||
    (gr.nilai_sas ?? 0) > 0 ||
    gr.nilai_keterampilan > 0 ||
    hasBabScore ||
    Boolean(gr.deskripsi_capaian.trim())
  );
}

export function computeGradeRowMetrics(
  row: Pick<StudentGradeRow, 'nilai_formatif' | 'nilai_sumatif' | 'nilai_keterampilan'>,
  bobotFormatif: number,
  bobotSumatif: number,
  bobotKeterampilan: number,
  kkm: number
): Pick<StudentGradeRow, 'nilai_akhir' | 'predikat' | 'status_kktp'> {
  const f = clampScore(row.nilai_formatif);
  const s = clampScore(row.nilai_sumatif);
  const k = clampScore(row.nilai_keterampilan);
  const totalWeight = Math.max(1, bobotFormatif + bobotSumatif + bobotKeterampilan);
  const finalScore =
    Math.round(
      ((f * bobotFormatif + s * bobotSumatif + k * bobotKeterampilan) / totalWeight) * 10
    ) / 10;
  const predikat =
    finalScore >= 90 ? 'A' : finalScore >= 80 ? 'B' : finalScore >= kkm ? 'C' : 'D';
  const status_kktp: 'Tuntas' | 'Perlu Bimbingan' =
    finalScore >= kkm ? 'Tuntas' : 'Perlu Bimbingan';
  return { nilai_akhir: finalScore, predikat, status_kktp };
}

export function computeSumatifSasMetrics(
  row: Pick<StudentGradeRow, 'sumatif_bab' | 'nilai_sumatif' | 'nilai_sas'>,
  bobotSumatif: number,
  bobotSas: number,
  kkm: number,
  jumlahBab: number
): Pick<StudentGradeRow, 'nilai_sumatif' | 'nilai_akhir' | 'predikat' | 'status_kktp'> {
  const avgSumatif = computeSumatifBabAverage(row.sumatif_bab, jumlahBab, row.nilai_sumatif);
  const sas = clampScore(row.nilai_sas ?? 0);
  const totalWeight = Math.max(1, bobotSumatif + bobotSas);
  const finalScore =
    Math.round(((avgSumatif * bobotSumatif + sas * bobotSas) / totalWeight) * 10) / 10;
  const predikat =
    finalScore >= 90 ? 'A' : finalScore >= 80 ? 'B' : finalScore >= kkm ? 'C' : 'D';
  const status_kktp: 'Tuntas' | 'Perlu Bimbingan' =
    finalScore >= kkm ? 'Tuntas' : 'Perlu Bimbingan';
  return {
    nilai_sumatif: avgSumatif,
    nilai_akhir: finalScore,
    predikat,
    status_kktp,
  };
}

export function normalizePersonName(name: string | null | undefined): string {
  return (name || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function findMatchingStudentReport(
  reports: StudentReport[],
  criteria: {
    classId?: string;
    subjectId?: string;
    semester: SemesterType;
    academicYearId?: string;
  }
): StudentReport | null {
  if (!criteria.classId || !criteria.subjectId) return null;
  const candidates = reports
    .filter(
      (r) =>
        (r.class_id ?? '') === criteria.classId &&
        (r.subject_id ?? '') === criteria.subjectId &&
        r.semester === criteria.semester
    )
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  if (candidates.length === 0) return null;
  if (criteria.academicYearId) {
    const exactYear = candidates.find((r) => r.academic_year_id === criteria.academicYearId);
    if (exactYear) return exactYear;
    const genericYear = candidates.find((r) => !r.academic_year_id);
    if (genericYear) return genericYear;
  }
  return candidates[0];
}

export function findMatchingGradeRow(
  gradeRows: StudentGradeRow[],
  student: Pick<Student, 'id' | 'nisn' | 'nama_lengkap'>
): StudentGradeRow | undefined {
  if (!Array.isArray(gradeRows) || gradeRows.length === 0) return undefined;
  const byId = gradeRows.find((r) => r.id === student.id);
  if (byId) return byId;

  const cleanNisn = (student.nisn || '').trim();
  if (cleanNisn) {
    const byNisn = gradeRows.find((r) => (r.nisn || '').trim() === cleanNisn);
    if (byNisn) return byNisn;
  }

  const normName = normalizePersonName(student.nama_lengkap);
  if (normName) {
    const byName = gradeRows.find((r) => normalizePersonName(r.nama_siswa) === normName);
    if (byName) return byName;
  }
  return undefined;
}

export function mergeRosterWithGradeReport(
  rosterStudents: Student[],
  existingReport: StudentReport | null,
  params: {
    jumlahBab: number;
    bobotSumatif: number;
    bobotSas: number;
    kkm: number;
  }
): StudentGradeRow[] {
  const existingRows = existingReport?.students ?? [];
  const usedIndices = new Set<number>();

  const sortedRoster = [...rosterStudents].sort((a, b) =>
    a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
  );

  const mergedFromRoster: StudentGradeRow[] = sortedRoster.map((st) => {
    const matched = findMatchingGradeRow(existingRows, st);
    if (matched) {
      const idx = existingRows.indexOf(matched);
      if (idx >= 0) usedIndices.add(idx);
      const metrics = computeSumatifSasMetrics(
        matched,
        params.bobotSumatif,
        params.bobotSas,
        params.kkm,
        params.jumlahBab
      );
      return {
        ...matched,
        id: st.id,
        nama_siswa: st.nama_lengkap,
        nisn: st.nisn || st.nis || matched.nisn || '',
        ...metrics,
      };
    }

    return {
      id: st.id,
      nama_siswa: st.nama_lengkap,
      nisn: st.nisn || st.nis || '',
      sumatif_bab: {},
      nilai_formatif: 0,
      nilai_sumatif: 0,
      nilai_keterampilan: 0,
      nilai_sikap: 'Baik',
      nilai_akhir: 0,
      predikat: 'D',
      status_kktp: 'Perlu Bimbingan',
      deskripsi_capaian: '',
      catatan_guru: '',
    };
  });

  // Preserve extra manual rows in existing report that aren't in roster so data isn't silently discarded
  const usedIds = new Set(mergedFromRoster.map((r) => r.id));
  const extras: StudentGradeRow[] = [];
  existingRows.forEach((row, idx) => {
    if (usedIndices.has(idx)) return;
    if (!row.nama_siswa.trim()) return;
    const uniqueId =
      row.id && !usedIds.has(row.id) ? row.id : `extra-${idx}-${row.id || Date.now()}`;
    usedIds.add(uniqueId);
    extras.push({
      ...row,
      id: uniqueId,
      ...computeSumatifSasMetrics(
        row,
        params.bobotSumatif,
        params.bobotSas,
        params.kkm,
        params.jumlahBab
      ),
    });
  });

  return [...mergedFromRoster, ...extras].slice(0, 60);
}

export function computeSemesterAttendanceMap(
  sessions: StudentAttendanceSession[],
  roster: Student[],
  classId: string,
  semester: SemesterType,
  academicYearId?: string
): {
  map: Map<string, AttendanceRaportSummary>;
  sessionsUsedCount: number;
  sourceType: 'Harian' | 'Mata Pelajaran' | 'Belum Ada';
} {
  const scoped = sessions.filter((s) => {
    if (classId && (s.class_id ?? '') !== classId) return false;
    if (s.semester !== semester) return false;
    if (academicYearId && s.academic_year_id && s.academic_year_id !== academicYearId) return false;
    return true;
  });

  const dailySessions = scoped.filter((s) => s.jenis_presensi === 'Harian');
  const chosenSessions = dailySessions.length > 0 ? dailySessions : scoped;
  const sourceType: 'Harian' | 'Mata Pelajaran' | 'Belum Ada' =
    dailySessions.length > 0
      ? 'Harian'
      : scoped.length > 0
      ? 'Mata Pelajaran'
      : 'Belum Ada';

  const recap = computeAttendanceRecap(chosenSessions, roster);
  const map = new Map<string, AttendanceRaportSummary>();

  const sourceLabel =
    sourceType === 'Harian'
      ? `Sinkron ${chosenSessions.length} sesi Presensi Harian`
      : sourceType === 'Mata Pelajaran'
      ? `Sinkron ${chosenSessions.length} sesi Presensi Mapel`
      : 'Belum ada sesi absensi semester ini';

  for (const r of recap.rows) {
    const summary: AttendanceRaportSummary = {
      sakit: r.sakit,
      izin: r.izin,
      alpa: r.alpa,
      hadir: r.hadir,
      terlambat: r.terlambat,
      totalSesi: r.totalSesi,
      sourceLabel,
    };
    if (r.student_id) {
      map.set(`id:${r.student_id}`, summary);
    }
    const norm = normalizePersonName(r.nama_siswa);
    if (norm) {
      map.set(`name:${norm}`, summary);
    }
  }

  return {
    map,
    sessionsUsedCount: chosenSessions.length,
    sourceType,
  };
}

export function buildClassLeger(params: {
  roster: Student[];
  subjects: Subject[];
  reports: StudentReport[];
  attendanceSessions: StudentAttendanceSession[];
  raportCards: StudentRaportCard[];
  classId: string;
  semester: SemesterType;
  academicYearId?: string;
}): ClassLegerResult {
  const sortedRoster = [...params.roster].sort((a, b) =>
    a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
  );

  // Resolve latest matching report per subject for this class + semester (+ optional year)
  const reportBySubject = new Map<string, StudentReport>();
  for (const subj of params.subjects) {
    const matched = findMatchingStudentReport(params.reports, {
      classId: params.classId,
      subjectId: subj.id,
      semester: params.semester,
      academicYearId: params.academicYearId,
    });
    if (matched) {
      reportBySubject.set(subj.id, matched);
    }
  }

  const subjectsWithGrades = params.subjects.filter((s) => {
    const rep = reportBySubject.get(s.id);
    return Boolean(rep && rep.students.length > 0);
  });
  const missingSubjectIds = params.subjects
    .filter((s) => !subjectsWithGrades.some((sw) => sw.id === s.id))
    .map((s) => s.id);

  // Attendance recap
  const attendanceStats = computeSemesterAttendanceMap(
    params.attendanceSessions,
    sortedRoster,
    params.classId,
    params.semester,
    params.academicYearId
  );

  // Raport cards map by student_id
  const raportCardByStudent = new Map<string, StudentRaportCard>();
  for (const card of params.raportCards) {
    if (card.semester !== params.semester) continue;
    if (params.classId && card.class_id && card.class_id !== params.classId) continue;
    if (
      params.academicYearId &&
      card.academic_year_id &&
      card.academic_year_id !== params.academicYearId
    ) {
      continue;
    }
    const prev = raportCardByStudent.get(card.student_id);
    if (!prev || new Date(card.updatedAt).getTime() > new Date(prev.updatedAt).getTime()) {
      raportCardByStudent.set(card.student_id, card);
    }
  }

  const rawRows: StudentLegerRow[] = sortedRoster.map((st) => {
    const subjectGrades: Record<string, StudentGradeRow | undefined> = {};
    let totalNilai = 0;
    let filledSubjectsCount = 0;
    let tuntasCount = 0;
    let belumTuntasCount = 0;

    for (const subj of params.subjects) {
      const rep = reportBySubject.get(subj.id);
      if (!rep) {
        subjectGrades[subj.id] = undefined;
        continue;
      }
      const gradeRow = findMatchingGradeRow(rep.students, st);
      if (gradeRow) {
        subjectGrades[subj.id] = gradeRow;
        const hasAnyInput = hasGradeRowInput(gradeRow);
        if (hasAnyInput) {
          filledSubjectsCount++;
          totalNilai += Number(gradeRow.nilai_akhir) || 0;
          if (gradeRow.status_kktp === 'Tuntas') {
            tuntasCount++;
          } else {
            belumTuntasCount++;
          }
        }
      } else {
        subjectGrades[subj.id] = undefined;
      }
    }

    const rataRata =
      filledSubjectsCount > 0 ? Math.round((totalNilai / filledSubjectsCount) * 10) / 10 : 0;

    const syncedAtt =
      attendanceStats.map.get(`id:${st.id}`) ||
      attendanceStats.map.get(`name:${normalizePersonName(st.nama_lengkap)}`) || {
        sakit: 0,
        izin: 0,
        alpa: 0,
        hadir: 0,
        terlambat: 0,
        totalSesi: 0,
        sourceLabel: 'Belum ada sesi absensi semester ini',
      };

    const raportCard = raportCardByStudent.get(st.id) ?? null;
    const attendanceMode: 'sync' | 'manual' =
      raportCard?.ketidakhadiran_mode === 'manual' ? 'manual' : 'sync';
    const attendanceEffective: AttendanceRaportSummary =
      attendanceMode === 'manual' && raportCard
        ? {
            ...syncedAtt,
            sakit: Math.max(0, Number(raportCard.sakit_manual) || 0),
            izin: Math.max(0, Number(raportCard.izin_manual) || 0),
            alpa: Math.max(0, Number(raportCard.alpa_manual) || 0),
            sourceLabel: 'Input manual wali kelas pada Rapor',
          }
        : syncedAtt;

    return {
      key: st.id,
      student: st,
      subjectGrades,
      filledSubjectsCount,
      totalNilai: Math.round(totalNilai * 10) / 10,
      rataRata,
      tuntasCount,
      belumTuntasCount,
      peringkat: null,
      attendanceSynced: syncedAtt,
      attendanceEffective,
      attendanceMode,
      raportCard,
    };
  });

  // Compute class ranking for students with at least 1 filled subject
  const rankedCandidates = [...rawRows]
    .filter((r) => r.filledSubjectsCount > 0)
    .sort((a, b) => {
      if (b.rataRata !== a.rataRata) return b.rataRata - a.rataRata;
      return b.totalNilai - a.totalNilai;
    });

  const rankMap = new Map<string, number>();
  let currentRank = 0;
  let prevAvg = -1;
  let prevTotal = -1;
  rankedCandidates.forEach((item, idx) => {
    if (item.rataRata !== prevAvg || item.totalNilai !== prevTotal) {
      currentRank = idx + 1;
      prevAvg = item.rataRata;
      prevTotal = item.totalNilai;
    }
    rankMap.set(item.key, currentRank);
  });

  const rowsWithRank = rawRows.map((row) => ({
    ...row,
    peringkat: rankMap.get(row.key) ?? null,
  }));

  const gradedStudents = rowsWithRank.filter((r) => r.filledSubjectsCount > 0);
  const classAverage =
    gradedStudents.length > 0
      ? Math.round(
          (gradedStudents.reduce((acc, r) => acc + r.rataRata, 0) / gradedStudents.length) * 10
        ) / 10
      : 0;

  return {
    rows: rowsWithRank,
    subjectsWithGrades,
    missingSubjectIds,
    classAverage,
    attendanceSessionsUsedCount: attendanceStats.sessionsUsedCount,
    attendanceSourceType: attendanceStats.sourceType,
  };
}

export const gradeRaportService = {
  async listRaportCards(filters?: {
    classId?: string;
    semester?: SemesterType | '';
    academicYearId?: string;
  }): Promise<StudentRaportCard[]> {
    const params = new URLSearchParams();
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
    const qs = params.toString();
    const res = await apiRequest<{ data: StudentRaportCard[] }>(
      `/api/db/raport-cards${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async saveRaportCard(
    payload: RaportCardSaveInput,
    options?: { existingId?: string; upsertBySlot?: boolean }
  ): Promise<StudentRaportCard> {
    if (options?.existingId) {
      const res = await apiRequest<{ data: StudentRaportCard }>(
        `/api/db/raport-cards/${encodeURIComponent(options.existingId)}`,
        {
          method: 'PUT',
          body: payload,
        }
      );
      return res.data;
    }

    const res = await apiRequest<{ data: StudentRaportCard }>('/api/db/raport-cards', {
      method: 'POST',
      body: {
        ...payload,
        upsertBySlot: options?.upsertBySlot !== false,
      },
    });
    return res.data;
  },

  async removeRaportCard(id: string): Promise<void> {
    await apiRequest(`/api/db/raport-cards/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async archiveStudentRaport(params: {
    userId: string;
    existingDocumentId?: string | null;
    studentName: string;
    className?: string;
    semester: SemesterType;
    academicYearName?: string;
    fase: FaseType;
    status: DocumentStatus;
    madrasahId?: string | null;
    teacherId?: string | null;
    academicYearId?: string | null;
    classId?: string | null;
    blocks: DocumentBlock[];
    ringkasan: string;
    linkedSourceId?: string | null;
  }): Promise<string> {
    const judul = `Rapor Siswa — ${params.studentName} (${
      params.className || `Fase ${params.fase}`
    } · ${params.semester}${params.academicYearName ? ` · ${params.academicYearName}` : ''})`;

    return syncToArchiveDocument({
      userId: params.userId,
      existingDocumentId: params.existingDocumentId,
      judul,
      jenisDokumen: 'Rapor Siswa',
      meta: {
        madrasah_id: params.madrasahId ?? null,
        teacher_id: params.teacherId ?? null,
        academic_year_id: params.academicYearId ?? null,
        class_id: params.classId ?? null,
        semester: params.semester,
        fase: params.fase,
        status: params.status,
        ringkasan: params.ringkasan,
      },
      versionNumber: 1,
      changeNote: 'Rapor siswa disinkronkan dari menu Input Nilai & Rapor Siswa.',
      contentBlocks: params.blocks,
      linkedSourceCollection: 'student_raport_cards',
      linkedSourceId: params.linkedSourceId ?? null,
    });
  },
};
