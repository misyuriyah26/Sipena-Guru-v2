import { apiRequest } from '../lib/apiClient';
import type {
  DocumentBlock,
  FaseType,
  PkbDomainType,
  SemesterType,
  TeacherPerformanceItem,
} from '../types/database';
import { syncToArchiveDocument } from './curriculumDataService';

export type TeacherPerformanceInput = Omit<
  TeacherPerformanceItem,
  'id' | 'userId' | 'createdAt' | 'updatedAt'
>;

export const PKB_DEFAULT_INDICATORS: Array<{
  domain_pkb: PkbDomainType;
  indikator_kinerja: string;
  bukti_fisik: string;
}> = [
  {
    domain_pkb: 'Pedagogik',
    indikator_kinerja: 'Penyusunan Perangkat Pembelajaran (Modul Ajar, CP, TP, ATP & LKPD Berdiferensiasi)',
    bukti_fisik: 'Dokumen Modul Ajar Kurikulum Merdeka & LKPD yang disahkan Kepala Madrasah',
  },
  {
    domain_pkb: 'Pedagogik',
    indikator_kinerja: 'Pelaksanaan Pembelajaran Interaktif, Berpusat pada Siswa & Integrasi Profil Lulusan Madrasah',
    bukti_fisik: 'Jurnal Mengajar Guru, Dokumentasi Aktivitas Kelas & Lembar Penilaian Formatif',
  },
  {
    domain_pkb: 'Profesional',
    indikator_kinerja: 'Penguasaan Materi Pembelajaran & Penggunaan Media / TIK Berbasis Madrasah Digital',
    bukti_fisik: 'Bahan Ajar digital, Slide Presentasi, Modul Interaktif & Pemanfaatan Aplikasi SIPENA-MISP',
  },
  {
    domain_pkb: 'Profesional',
    indikator_kinerja: 'Pelaksanaan Asesmen Berkala, Analisis Ketercapaian TP & Pelaporan Hasil Belajar (Rapor)',
    bukti_fisik: 'Kisi-kisi Asesmen, Bank Soal, Lembar Analisis Kktp & Leger Nilai Rapor Siswa',
  },
  {
    domain_pkb: 'Kepribadian',
    indikator_kinerja: 'Keteladanan Akhlak Mulia, Kedisiplinan Kehadiran & Pembiasaan Ibadah Harian (Shalat Dhuha/Dzuhur)',
    bukti_fisik: 'Daftar Hadir Guru, Buku Pantauan Pembiasaan Ibadah Siswa & Catatan BK / Keteladanan',
  },
  {
    domain_pkb: 'Sosial',
    indikator_kinerja: 'Komunikasi Efektif dengan Orang Tua / Wali Murid, Komite Madrasah & Rekan Sejawat',
    bukti_fisik: 'Notulensi Rapat Wali Kelas, Dokumentasi Home Visit & Grup Koordinasi Orang Tua',
  },
  {
    domain_pkb: 'Pengembangan Keprofesian Berkelanjutan (PKB)',
    indikator_kinerja: 'Keikutsertaan Diklat, Workshop KKG / KKM Madrasah & Publikasi Ilmiah / Karya Guru',
    bukti_fisik: 'Sertifikat Diklat/Workshop, Daftar Hadir KKG & Laporan Pengembangan Diri',
  },
];

export const teacherPerformanceService = {
  async list(filters?: {
    teacherId?: string;
    semester?: SemesterType | '';
    academicYearId?: string;
    domain?: PkbDomainType | '';
  }): Promise<TeacherPerformanceItem[]> {
    const params = new URLSearchParams();
    if (filters?.teacherId) params.set('teacherId', filters.teacherId);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
    if (filters?.domain) params.set('domain', filters.domain);
    const qs = params.toString();
    const res = await apiRequest<{ data: TeacherPerformanceItem[] }>(
      `/api/db/teacher-performances${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async create(payload: TeacherPerformanceInput): Promise<TeacherPerformanceItem> {
    const res = await apiRequest<{ data: TeacherPerformanceItem }>('/api/db/teacher-performances', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(id: string, payload: TeacherPerformanceInput): Promise<TeacherPerformanceItem> {
    const res = await apiRequest<{ data: TeacherPerformanceItem }>(
      `/api/db/teacher-performances/${encodeURIComponent(id)}`,
      { method: 'PUT', body: payload }
    );
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/db/teacher-performances/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async archiveReportDocument(params: {
    userId: string;
    judul: string;
    madrasahId: string | null;
    teacherId: string | null;
    academicYearId: string | null;
    semester: SemesterType;
    fase: FaseType;
    ringkasan: string;
    blocks: DocumentBlock[];
  }): Promise<string> {
    return syncToArchiveDocument({
      userId: params.userId,
      judul: params.judul,
      jenisDokumen: 'Bukti Kinerja dan PKB',
      meta: {
        madrasah_id: params.madrasahId,
        teacher_id: params.teacherId,
        academic_year_id: params.academicYearId,
        semester: params.semester,
        fase: params.fase,
        status: 'Final',
        ringkasan: params.ringkasan,
      },
      versionNumber: 1,
      changeNote: 'Portofolio Bukti Kinerja & PKB Guru diarsipkan dari menu Kinerja & PKB.',
      contentBlocks: params.blocks,
    });
  },
};
