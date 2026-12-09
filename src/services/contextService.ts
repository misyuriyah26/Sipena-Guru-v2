import { apiRequest } from '../lib/apiClient';
import type {
  AcademicYear,
  FaseType,
  LearningContext,
  Madrasah,
  SchoolClass,
  SemesterType,
  Subject,
  Teacher,
} from '../types/database';
import { DEFAULT_CURRICULUM_LABEL } from '../utils/constants';
import { formatClassLabel } from '../utils/format';

export type LearningContextInput = {
  nama_konteks?: string | null;
  madrasah_id?: string | null;
  academic_year_id?: string | null;
  semester?: SemesterType | null;
  class_id?: string | null;
  subject_id?: string | null;
  teacher_id?: string | null;
  fase: FaseType;
  materi_pokok?: string | null;
  alokasi_waktu_jp?: number | null;
  jumlah_pertemuan?: number | null;
  karakteristik_siswa?: string | null;
  kurikulum?: string | null;
  referensi_cp?: string | null;
  tujuan_pembelajaran?: string | null;
  model_pembelajaran?: string | null;
  metode_pembelajaran?: string | null;
  catatan_kurikulum?: string | null;
};

export function buildAiContextPayload(args: {
  context: LearningContextInput;
  madrasahs: Madrasah[];
  teachers: Teacher[];
  years: AcademicYear[];
  classes: SchoolClass[];
  subjects: Subject[];
  sourceContentText?: string;
  referenceTexts?: Array<{ title: string; summary?: string; excerpt: string }>;
}) {
  const m = args.madrasahs.find((x) => x.id === args.context.madrasah_id);
  const t = args.teachers.find((x) => x.id === args.context.teacher_id);
  const y = args.years.find((x) => x.id === args.context.academic_year_id);
  const c = args.classes.find((x) => x.id === args.context.class_id);
  const s = args.subjects.find((x) => x.id === args.context.subject_id);

  return {
    madrasah: m?.nama_madrasah || 'Madrasah Ibtidaiyah',
    guru: t ? `${t.nama_lengkap}${t.nip ? ` (NIP. ${t.nip})` : ''}` : 'Guru MI',
    tahunPelajaran: y?.tahun_pelajaran || '',
    semester: args.context.semester || y?.semester || 'Ganjil',
    kelas: c ? formatClassLabel(c, 'paren') : '',
    fase: args.context.fase || c?.fase || 'B',
    mapel: s?.nama_mapel || '',
    materi: args.context.materi_pokok || '',
    alokasiWaktuJp: args.context.alokasi_waktu_jp ?? 2,
    jumlahPertemuan: args.context.jumlah_pertemuan ?? 1,
    karakteristikSiswa: args.context.karakteristik_siswa || '',
    kurikulum: args.context.kurikulum || DEFAULT_CURRICULUM_LABEL,
    referensiCp: args.context.referensi_cp || '',
    tujuanPembelajaran: args.context.tujuan_pembelajaran || '',
    modelPembelajaran: args.context.model_pembelajaran || '',
    metodePembelajaran: args.context.metode_pembelajaran || '',
    catatanTambahan: args.context.catatan_kurikulum || '',
    sourceContentText: args.sourceContentText,
    referenceTexts: args.referenceTexts,
  };
}

export const contextService = {
  async list(_userId: string): Promise<LearningContext[]> {
    const res = await apiRequest<{ data: LearningContext[] }>('/api/db/learning-contexts');
    return res.data;
  },

  async create(_userId: string, payload: LearningContextInput): Promise<LearningContext> {
    const res = await apiRequest<{ data: LearningContext }>('/api/db/learning-contexts', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: LearningContextInput): Promise<LearningContext> {
    const res = await apiRequest<{ data: LearningContext }>(
      `/api/db/learning-contexts/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/db/learning-contexts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
