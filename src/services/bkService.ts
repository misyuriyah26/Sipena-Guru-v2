import { apiRequest } from '../lib/apiClient';
import type {
  BkCase,
  BkSchedule,
  DocumentBlock,
  FaseType,
  SemesterType,
  Student,
  StudentAttendanceSession,
} from '../types/database';
import { computeAttendanceRecap } from './attendanceService';
import { syncToArchiveDocument } from './curriculumDataService';

export type BkCaseInput = Omit<BkCase, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;
export type BkScheduleInput = Omit<BkSchedule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export interface BkQueryFilters {
  classId?: string;
  studentId?: string;
  semester?: SemesterType | '';
  academicYearId?: string;
}

export interface StudentBkProfileSummary {
  student: Student;
  totalCases: number;
  openCases: number;
  resolvedCases: number;
  poinPelanggaran: number;
  poinPrestasi: number;
  netPoin: number;
  skorKedisiplinan: number;
  attendanceAlpa: number;
  attendanceSakit: number;
  attendanceIzin: number;
  attendanceTerlambat: number;
  attendanceTotalSesi: number;
  attendancePersentase: number;
  needsAttention: boolean;
  attentionReasons: string[];
  lastCase: BkCase | null;
}

export const BK_PRESET_TEMPLATES: Array<{
  label: string;
  jenis_entry: BkCase['jenis_entry'];
  layanan_bk: BkCase['layanan_bk'];
  bidang_masalah: BkCase['bidang_masalah'];
  tingkat_urgensi: BkCase['tingkat_urgensi'];
  judul_kasus: string;
  keluhan_deskripsi: string;
  tindakan_penanganan: string;
  poin_perubahan: number;
  perlu_panggil_ortu: boolean;
}> = [
  {
    label: 'Sering Alpa / Terlambat',
    jenis_entry: 'Pelanggaran',
    layanan_bk: 'Konseling Individu',
    bidang_masalah: 'Kedisiplinan',
    tingkat_urgensi: 'Sedang',
    judul_kasus: 'Pembinaan Kehadiran & Kedisiplinan Masuk Madrasah',
    keluhan_deskripsi:
      'Peserta didik tercatat beberapa kali tidak hadir tanpa keterangan (Alpa) atau datang terlambat ke madrasah.',
    tindakan_penanganan:
      'Dilakukan dialog empatik untuk menggali kendala di rumah/perjalanan serta penyusunan komitmen jadwal pagi bersama wali kelas.',
    poin_perubahan: -5,
    perlu_panggil_ortu: true,
  },
  {
    label: 'Kesulitan Membaca / Fokus Belajar',
    jenis_entry: 'Konseling',
    layanan_bk: 'Konseling Individu',
    bidang_masalah: 'Belajar',
    tingkat_urgensi: 'Sedang',
    judul_kasus: 'Pendampingan Kesulitan Konsentrasi & Literasi Dasar',
    keluhan_deskripsi:
      'Peserta didik tampak mudah terdistraksi di kelas dan memerlukan waktu lebih lama saat menyalin atau membaca teks pelajaran.',
    tindakan_penanganan:
      'Koordinasi dengan guru kelas untuk posisi duduk depan, metode belajar bertahap, serta pendampingan membaca 15 menit bersama orang tua.',
    poin_perubahan: 0,
    perlu_panggil_ortu: false,
  },
  {
    label: 'Perselisihan Teman Sebaya',
    jenis_entry: 'Konseling',
    layanan_bk: 'Mediasi',
    bidang_masalah: 'Sosial',
    tingkat_urgensi: 'Sedang',
    judul_kasus: 'Mediasi Interaksi & Kerukunan Teman Sebaya',
    keluhan_deskripsi:
      'Terjadi kesalahpahaman / perselisihan saat jam istirahat yang membuat siswa enggan bekerja kelompok.',
    tindakan_penanganan:
      'Dilakukan mediasi restoratif dengan pendekatan adab islami, saling meminta maaf, dan kesepakatan bermain serta belajar rukun.',
    poin_perubahan: -3,
    perlu_panggil_ortu: false,
  },
  {
    label: 'Pembinaan Adab & Shalat Jamaah',
    jenis_entry: 'Konseling',
    layanan_bk: 'Bimbingan Klasikal',
    bidang_masalah: 'Keagamaan',
    tingkat_urgensi: 'Ringan',
    judul_kasus: 'Penguatan Pembiasaan Shalat Dhuha, Dzuhur & Akhlak Mulia',
    keluhan_deskripsi:
      'Peserta didik perlu pendampingan pembiasaan tertib wudhu, shalat berjamaah, dan tutur kata santun di lingkungan madrasah.',
    tindakan_penanganan:
      'Diberikan bimbingan keteladanan serta buku pantauan ibadah harian yang ditandatangani orang tua dan guru.',
    poin_perubahan: 0,
    perlu_panggil_ortu: false,
  },
  {
    label: 'Apresiasi Prestasi / Akhlak Teladan',
    jenis_entry: 'Prestasi_Apresiasi',
    layanan_bk: 'Konseling Individu',
    bidang_masalah: 'Keagamaan',
    tingkat_urgensi: 'Ringan',
    judul_kasus: 'Apresiasi Kedisiplinan, Tahfidz, dan Sikap Positif Siswa',
    keluhan_deskripsi:
      'Peserta didik menunjukkan kemajuan hafalan/akhlak, aktif membantu teman, serta konsisten hadir tepat waktu.',
    tindakan_penanganan:
      'Diberikan penguatan positif (apresiasi poin positif) dan dilaporkan kepada orang tua sebagai motivasi berkelanjutan.',
    poin_perubahan: 10,
    perlu_panggil_ortu: false,
  },
];

export function computeStudentBkProfiles(
  students: Student[],
  cases: BkCase[],
  attendanceSessions: StudentAttendanceSession[]
): StudentBkProfileSummary[] {
  const attendanceRecap = computeAttendanceRecap(attendanceSessions, students);
  const attMap = new Map(
    attendanceRecap.rows
      .filter((r) => Boolean(r.student_id))
      .map((r) => [r.student_id as string, r])
  );

  const casesByStudent = new Map<string, BkCase[]>();
  for (const c of cases) {
    const arr = casesByStudent.get(c.student_id) ?? [];
    arr.push(c);
    casesByStudent.set(c.student_id, arr);
  }

  return students
    .map<StudentBkProfileSummary>((student) => {
      const studentCases = [...(casesByStudent.get(student.id) ?? [])].sort((a, b) =>
        b.tanggal.localeCompare(a.tanggal)
      );
      let openCases = 0;
      let resolvedCases = 0;
      let poinPelanggaran = 0;
      let poinPrestasi = 0;
      let netPoin = 0;

      for (const c of studentCases) {
        if (c.status_kasus === 'Selesai') resolvedCases++;
        else openCases++;

        const pts = Number(c.poin_perubahan) || 0;
        netPoin += pts;
        if (pts < 0) poinPelanggaran += Math.abs(pts);
        else if (pts > 0) poinPrestasi += pts;
      }

      const skorKedisiplinan = Math.max(0, Math.min(150, 100 + netPoin));
      const att = attMap.get(student.id);
      const attendanceAlpa = att?.alpa ?? 0;
      const attendanceSakit = att?.sakit ?? 0;
      const attendanceIzin = att?.izin ?? 0;
      const attendanceTerlambat = att?.terlambat ?? 0;
      const attendanceTotalSesi = att?.totalSesi ?? 0;
      const attendancePersentase = att?.persentase ?? 0;

      const attentionReasons: string[] = [];
      if (openCases > 0) {
        attentionReasons.push(`${openCases} kasus aktif`);
      }
      if (attendanceTotalSesi > 0 && attendanceAlpa >= 3) {
        attentionReasons.push(`Alpa ${attendanceAlpa}x`);
      }
      if (attendanceTotalSesi > 0 && attendancePersentase < 80) {
        attentionReasons.push(`Kehadiran ${attendancePersentase}%`);
      }
      if (skorKedisiplinan < 85) {
        attentionReasons.push(`Skor disiplin ${skorKedisiplinan}`);
      }

      return {
        student,
        totalCases: studentCases.length,
        openCases,
        resolvedCases,
        poinPelanggaran,
        poinPrestasi,
        netPoin,
        skorKedisiplinan,
        attendanceAlpa,
        attendanceSakit,
        attendanceIzin,
        attendanceTerlambat,
        attendanceTotalSesi,
        attendancePersentase,
        needsAttention: attentionReasons.length > 0,
        attentionReasons,
        lastCase: studentCases[0] ?? null,
      };
    })
    .sort((a, b) => {
      if (a.needsAttention !== b.needsAttention) return a.needsAttention ? -1 : 1;
      if (a.openCases !== b.openCases) return b.openCases - a.openCases;
      if (a.skorKedisiplinan !== b.skorKedisiplinan) {
        return a.skorKedisiplinan - b.skorKedisiplinan;
      }
      return a.student.nama_lengkap.localeCompare(b.student.nama_lengkap, 'id');
    });
}

export const bkService = {
  async listCases(filters?: BkQueryFilters): Promise<BkCase[]> {
    const params = new URLSearchParams();
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.studentId) params.set('studentId', filters.studentId);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
    const qs = params.toString();
    const res = await apiRequest<{ data: BkCase[] }>(
      `/api/db/bk-cases${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async createCase(payload: BkCaseInput): Promise<BkCase> {
    const res = await apiRequest<{ data: BkCase }>('/api/db/bk-cases', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async updateCase(id: string, payload: BkCaseInput): Promise<BkCase> {
    const res = await apiRequest<{ data: BkCase }>(
      `/api/db/bk-cases/${encodeURIComponent(id)}`,
      { method: 'PUT', body: payload }
    );
    return res.data;
  },

  async removeCase(id: string): Promise<void> {
    await apiRequest(`/api/db/bk-cases/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async listSchedules(filters?: {
    classId?: string;
    studentId?: string;
    status?: string;
  }): Promise<BkSchedule[]> {
    const params = new URLSearchParams();
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.studentId) params.set('studentId', filters.studentId);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    const res = await apiRequest<{ data: BkSchedule[] }>(
      `/api/db/bk-schedules${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async createSchedule(payload: BkScheduleInput): Promise<BkSchedule> {
    const res = await apiRequest<{ data: BkSchedule }>('/api/db/bk-schedules', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async updateSchedule(id: string, payload: BkScheduleInput): Promise<BkSchedule> {
    const res = await apiRequest<{ data: BkSchedule }>(
      `/api/db/bk-schedules/${encodeURIComponent(id)}`,
      { method: 'PUT', body: payload }
    );
    return res.data;
  },

  async removeSchedule(id: string): Promise<void> {
    await apiRequest(`/api/db/bk-schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async archiveReportDocument(params: {
    userId: string;
    judul: string;
    madrasahId: string | null;
    teacherId: string | null;
    academicYearId: string | null;
    classId: string | null;
    semester: SemesterType;
    fase: FaseType;
    ringkasan: string;
    blocks: DocumentBlock[];
  }): Promise<string> {
    return syncToArchiveDocument({
      userId: params.userId,
      judul: params.judul,
      jenisDokumen: 'Bimbingan Konseling',
      meta: {
        madrasah_id: params.madrasahId,
        teacher_id: params.teacherId,
        academic_year_id: params.academicYearId,
        class_id: params.classId,
        semester: params.semester,
        fase: params.fase,
        status: 'Final',
        ringkasan: params.ringkasan,
      },
      versionNumber: 1,
      changeNote: 'Rekapitulasi Bimbingan & Konseling diarsipkan dari menu BK.',
      contentBlocks: params.blocks,
    });
  },
};
