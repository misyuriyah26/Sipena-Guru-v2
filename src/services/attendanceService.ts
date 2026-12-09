import { apiRequest } from '../lib/apiClient';
import type {
  AttendanceSessionType,
  AttendanceStatus,
  DocumentBlock,
  FaseType,
  SemesterType,
  Student,
  StudentAttendanceEntry,
  StudentAttendanceSession,
  StudentGender,
} from '../types/database';
import { attendanceSessionToBlocks } from '../utils/documentBlocks';
import { syncToArchiveDocument } from './curriculumDataService';

export interface AttendanceQueryFilters {
  classId?: string;
  month?: string; // YYYY-MM
  from?: string;
  to?: string;
  semester?: SemesterType | '';
  subjectId?: string;
}

export type AttendanceSaveInput = Omit<
  StudentAttendanceSession,
  | 'id'
  | 'userId'
  | 'createdAt'
  | 'updatedAt'
  | 'total_hadir'
  | 'total_terlambat'
  | 'total_sakit'
  | 'total_izin'
  | 'total_alpa'
>;

export interface StudentMonthlyAttendanceRow {
  key: string;
  student_id: string | null;
  nama_siswa: string;
  nis: string;
  nisn: string;
  jenis_kelamin: StudentGender;
  byDay: Record<number, AttendanceStatus>;
  hadir: number;
  terlambat: number;
  sakit: number;
  izin: number;
  alpa: number;
  totalSesi: number;
  persentase: number;
  perluPembinaan: boolean;
}

export function statusShortCode(status: AttendanceStatus): string {
  switch (status) {
    case 'Hadir':
      return 'H';
    case 'Terlambat':
      return 'T';
    case 'Sakit':
      return 'S';
    case 'Izin':
      return 'I';
    case 'Alpa':
      return 'A';
  }
}

export function countAttendanceStatuses(records: StudentAttendanceEntry[]) {
  let total_hadir = 0;
  let total_terlambat = 0;
  let total_sakit = 0;
  let total_izin = 0;
  let total_alpa = 0;
  for (const r of records) {
    if (r.status === 'Hadir') total_hadir++;
    else if (r.status === 'Terlambat') total_terlambat++;
    else if (r.status === 'Sakit') total_sakit++;
    else if (r.status === 'Izin') total_izin++;
    else if (r.status === 'Alpa') total_alpa++;
  }
  return { total_hadir, total_terlambat, total_sakit, total_izin, total_alpa };
}

export function computeAttendanceRecap(
  sessions: StudentAttendanceSession[],
  rosterStudents: Student[]
): {
  rows: StudentMonthlyAttendanceRow[];
  recordedDays: number[];
  totals: {
    hadir: number;
    terlambat: number;
    sakit: number;
    izin: number;
    alpa: number;
    totalEntries: number;
    persentase: number;
  };
} {
  const rowMap = new Map<string, StudentMonthlyAttendanceRow>();

  const makeKey = (studentId: string | null, nama: string) =>
    studentId ? `id:${studentId}` : `name:${nama.trim().toLowerCase()}`;

  // Seed active roster students so students with 0 recorded sessions still show up cleanly
  for (const st of rosterStudents) {
    const key = makeKey(st.id, st.nama_lengkap);
    rowMap.set(key, {
      key,
      student_id: st.id,
      nama_siswa: st.nama_lengkap,
      nis: st.nis ?? '',
      nisn: st.nisn ?? '',
      jenis_kelamin: st.jenis_kelamin,
      byDay: {},
      hadir: 0,
      terlambat: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
      totalSesi: 0,
      persentase: 0,
      perluPembinaan: false,
    });
  }

  const daySet = new Set<number>();
  // Process chronologically oldest -> newest so latest update on a given day wins cleanly
  const chronological = [...sessions].sort((a, b) => a.tanggal.localeCompare(b.tanggal));

  for (const sess of chronological) {
    const dayNum = Number(sess.tanggal.slice(8, 10));
    if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31) {
      daySet.add(dayNum);
    }
    for (const rec of sess.records ?? []) {
      const key = makeKey(rec.student_id, rec.nama_siswa);
      let entry = rowMap.get(key);
      if (!entry) {
        entry = {
          key,
          student_id: rec.student_id,
          nama_siswa: rec.nama_siswa,
          nis: rec.nis ?? '',
          nisn: rec.nisn ?? '',
          jenis_kelamin: rec.jenis_kelamin,
          byDay: {},
          hadir: 0,
          terlambat: 0,
          sakit: 0,
          izin: 0,
          alpa: 0,
          totalSesi: 0,
          persentase: 0,
          perluPembinaan: false,
        };
        rowMap.set(key, entry);
      }

      if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31) {
        entry.byDay[dayNum] = rec.status;
      }

      if (rec.status === 'Hadir') entry.hadir++;
      else if (rec.status === 'Terlambat') entry.terlambat++;
      else if (rec.status === 'Sakit') entry.sakit++;
      else if (rec.status === 'Izin') entry.izin++;
      else if (rec.status === 'Alpa') entry.alpa++;
      entry.totalSesi++;
    }
  }

  let totalH = 0;
  let totalT = 0;
  let totalS = 0;
  let totalI = 0;
  let totalA = 0;

  const rows = Array.from(rowMap.values())
    .map((r) => {
      const present = r.hadir + r.terlambat;
      const pct = r.totalSesi > 0 ? Math.round((present / r.totalSesi) * 100) : 0;
      const perluPembinaan = r.totalSesi > 0 && (r.alpa >= 3 || pct < 80);
      totalH += r.hadir;
      totalT += r.terlambat;
      totalS += r.sakit;
      totalI += r.izin;
      totalA += r.alpa;
      return {
        ...r,
        persentase: pct,
        perluPembinaan,
      };
    })
    .sort((a, b) => a.nama_siswa.localeCompare(b.nama_siswa, 'id'));

  const totalEntries = totalH + totalT + totalS + totalI + totalA;
  const persentase =
    totalEntries > 0 ? Math.round(((totalH + totalT) / totalEntries) * 100) : 0;

  return {
    rows,
    recordedDays: Array.from(daySet).sort((a, b) => a - b),
    totals: {
      hadir: totalH,
      terlambat: totalT,
      sakit: totalS,
      izin: totalI,
      alpa: totalA,
      totalEntries,
      persentase,
    },
  };
}

export const attendanceService = {
  async list(filters?: AttendanceQueryFilters): Promise<StudentAttendanceSession[]> {
    const params = new URLSearchParams();
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.month) params.set('month', filters.month);
    if (filters?.from) params.set('from', filters.from);
    if (filters?.to) params.set('to', filters.to);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.subjectId) params.set('subjectId', filters.subjectId);
    const qs = params.toString();
    const res = await apiRequest<{ data: StudentAttendanceSession[] }>(
      `/api/db/attendance${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async save(
    payload: AttendanceSaveInput,
    options?: { existingId?: string; upsertBySlot?: boolean }
  ): Promise<{ session: StudentAttendanceSession; replacedExisting?: boolean }> {
    const counts = countAttendanceStatuses(payload.records);
    const body = {
      ...payload,
      ...counts,
      upsertBySlot: Boolean(options?.upsertBySlot),
    };

    if (options?.existingId) {
      const res = await apiRequest<{ data: StudentAttendanceSession }>(
        `/api/db/attendance/${encodeURIComponent(options.existingId)}`,
        { method: 'PUT', body }
      );
      return { session: res.data };
    }

    const res = await apiRequest<{
      data: StudentAttendanceSession;
      replacedExisting?: boolean;
    }>('/api/db/attendance', {
      method: 'POST',
      body,
    });
    return { session: res.data, replacedExisting: res.replacedExisting };
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/db/attendance/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async archiveSessionDocument(params: {
    userId: string;
    session: StudentAttendanceSession;
    judul: string;
    fase?: FaseType | null;
    metaNames?: {
      className?: string;
      subjectName?: string;
      academicYearName?: string;
      teacherName?: string;
    };
  }): Promise<string> {
    const { userId, session, judul, fase, metaNames } = params;
    const total = session.records.length;
    const pct =
      total > 0
        ? Math.round(((session.total_hadir + session.total_terlambat) / total) * 100)
        : 0;
    const blocks = attendanceSessionToBlocks(session, metaNames);
    return syncToArchiveDocument({
      userId,
      judul,
      jenisDokumen: 'Absensi Siswa',
      meta: {
        madrasah_id: session.madrasah_id,
        teacher_id: session.teacher_id,
        academic_year_id: session.academic_year_id,
        class_id: session.class_id,
        subject_id: session.subject_id,
        semester: session.semester,
        fase: fase ?? 'B',
        status: 'Final',
        ringkasan: `${session.tanggal} · ${total} siswa · ${pct}% hadir (H:${session.total_hadir} T:${session.total_terlambat} S:${session.total_sakit} I:${session.total_izin} A:${session.total_alpa})`,
      },
      versionNumber: 1,
      changeNote: 'Daftar hadir siswa diarsipkan dari menu Absensi Siswa.',
      contentBlocks: blocks,
      linkedSourceCollection: 'student_attendance_sessions',
      linkedSourceId: session.id,
    });
  },

  async archiveMonthlyRecapDocument(params: {
    userId: string;
    judul: string;
    monthLabel: string;
    classId: string | null;
    subjectId: string | null;
    academicYearId: string | null;
    madrasahId: string | null;
    teacherId: string | null;
    semester: SemesterType;
    fase: FaseType;
    jenisPresensi: AttendanceSessionType;
    rows: StudentMonthlyAttendanceRow[];
    totals: {
      hadir: number;
      terlambat: number;
      sakit: number;
      izin: number;
      alpa: number;
      persentase: number;
    };
    sessionCount: number;
    metaNames?: {
      className?: string;
      subjectName?: string;
      academicYearName?: string;
      teacherName?: string;
    };
  }): Promise<string> {
    const { rows, totals, sessionCount, metaNames } = params;
    const blocks: DocumentBlock[] = [
      {
        id: 'att-recap-meta',
        type: 'table',
        title: 'Identitas Rekapitulasi Absensi Bulanan',
        headers: ['Komponen', 'Keterangan'],
        rows: [
          ['Periode Rekap', params.monthLabel],
          ['Kelas / Rombel', metaNames?.className || 'Semua Kelas'],
          [
            'Jenis Presensi',
            params.jenisPresensi === 'Mata Pelajaran'
              ? `Per Mata Pelajaran (${metaNames?.subjectName || 'Mapel'})`
              : 'Presensi Harian Kelas',
          ],
          [
            'Semester / Tahun Pelajaran',
            `${params.semester}${metaNames?.academicYearName ? ` · ${metaNames.academicYearName}` : ''}`,
          ],
          ['Wali Kelas / Guru', metaNames?.teacherName || '—'],
          ['Jumlah Hari / Sesi Tercatat', `${sessionCount} sesi`],
          [
            'Akumulasi Kehadiran',
            `${totals.persentase}% hadir (H:${totals.hadir} · T:${totals.terlambat} · S:${totals.sakit} · I:${totals.izin} · A:${totals.alpa})`,
          ],
        ],
      },
      { id: 'att-recap-h', type: 'heading', title: 'Rekapitulasi Kehadiran per Peserta Didik' },
      {
        id: 'att-recap-tbl',
        type: 'table',
        headers: ['No', 'NIS / NISN', 'Nama Siswa', 'L/P', 'H', 'T', 'S', 'I', 'A', 'Kehadiran', 'Status'],
        rows: rows.map((r, idx) => [
          String(idx + 1),
          r.nis || r.nisn || '—',
          r.nama_siswa,
          r.jenis_kelamin,
          String(r.hadir),
          String(r.terlambat),
          String(r.sakit),
          String(r.izin),
          String(r.alpa),
          `${r.persentase}%`,
          r.perluPembinaan ? 'Perlu Pembinaan' : 'Baik',
        ]),
      },
    ];

    return syncToArchiveDocument({
      userId: params.userId,
      judul: params.judul,
      jenisDokumen: 'Absensi Siswa',
      meta: {
        madrasah_id: params.madrasahId,
        teacher_id: params.teacherId,
        academic_year_id: params.academicYearId,
        class_id: params.classId,
        subject_id: params.subjectId,
        semester: params.semester,
        fase: params.fase,
        status: 'Final',
        ringkasan: `${params.monthLabel} · ${sessionCount} sesi · ${rows.length} siswa · ${totals.persentase}% hadir`,
      },
      versionNumber: 1,
      changeNote: 'Rekapitulasi absensi bulanan disimpan ke Arsip Dokumen.',
      contentBlocks: blocks,
    });
  },
};
