export type SemesterType = 'Ganjil' | 'Genap';
export type FaseType = 'A' | 'B' | 'C';
export type SubjectGroup = 'PAI & Bahasa Arab' | 'Umum' | 'Muatan Lokal' | 'Tambahan';
export type DocumentStatus =
  | 'Draft'
  | 'Dalam pemeriksaan'
  | 'Disetujui guru'
  | 'Final'
  | 'Arsip';
export type PaperSize = 'A4' | 'F4' | 'Letter';
export type DepthLevel = 'Ringkas' | 'Standar' | 'Lengkap';
export type TemplateDesignStyle = 'Formal' | 'Minimalis' | 'Modern' | 'Madrasah';
export type ExportFormat = 'DOCX' | 'PDF';
export type KopLogoSize = 'kecil' | 'sedang' | 'besar';
export type KopLineStyle = 'ganda' | 'tunggal' | 'tebal';
export type AppThemeId =
  | 'madrasah-emerald'
  | 'emerald-executive'
  | 'ocean-sapphire'
  | 'royal-teal'
  | 'warm-classic';

export interface KopDokumenConfig {
  baris_atas_1: string;
  baris_atas_2: string;
  sub_judul: string;
  tampilkan_logo_kiri: boolean;
  tampilkan_logo_kanan: boolean;
  ukuran_logo: KopLogoSize;
  gaya_garis: KopLineStyle;
  tampilkan_nsm_npsn: boolean;
  tampilkan_kontak: boolean;
}

export interface DocumentBlockFormatting {
  align?: 'left' | 'center' | 'right' | 'justify';
  bold?: boolean;
  italic?: boolean;
}

export interface DocumentBlock {
  id: string;
  type: 'heading' | 'paragraph' | 'list' | 'table';
  title?: string;
  text?: string;
  items?: string[];
  headers?: string[];
  rows?: string[][];
  formatting?: DocumentBlockFormatting;
}

export type DocumentKind =
  | 'CP'
  | 'TP'
  | 'ATP'
  | 'Kalender Pendidikan'
  | 'RPE'
  | 'PROTA'
  | 'PROMES'
  | 'KKTP'
  | 'Modul Ajar'
  | 'Asesmen'
  | 'LKPD'
  | 'Bahan Ajar'
  | 'Administrasi Guru'
  | 'Absensi Siswa'
  | 'Laporan Hasil Belajar'
  | 'Rapor Siswa'
  | 'Bimbingan Konseling'
  | 'Bukti Kinerja dan PKB'
  | 'Jadwal Mengajar';

export interface Profile {
  id: string;
  userId: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  role: string;
  createdAt: string;
  updatedAt: string;
}

export interface Madrasah {
  id: string;
  userId: string;
  nama_madrasah: string;
  nsm: string | null;
  npsn: string | null;
  alamat: string | null;
  desa_kelurahan: string | null;
  kecamatan: string | null;
  kabupaten_kota: string | null;
  provinsi: string | null;
  kode_pos: string | null;
  telepon: string | null;
  email: string | null;
  logo_url: string | null;
  logo_kanan_url: string | null;
  nama_kepala_madrasah: string | null;
  nip_kepala_madrasah: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Teacher {
  id: string;
  userId: string;
  madrasah_id: string | null;
  nama_lengkap: string;
  nip: string | null;
  nuptk: string | null;
  jabatan: string;
  pangkat_golongan: string | null;
  status_kepegawaian: string;
  telepon: string | null;
  email: string | null;
  is_primary: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicYear {
  id: string;
  userId: string;
  tahun_pelajaran: string;
  semester: SemesterType;
  is_active: boolean;
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SchoolClass {
  id: string;
  userId: string;
  academic_year_id: string | null;
  tingkat: number;
  fase: FaseType;
  nama_rombel: string;
  jumlah_siswa: number;
  wali_kelas_id: string | null;
  createdAt: string;
  updatedAt: string;
  wali_kelas?: { id: string; nama_lengkap: string } | null;
  academic_year?: { id: string; tahun_pelajaran: string; semester: SemesterType } | null;
}

export type StudentGender = 'L' | 'P';
export type StudentStatus = 'Aktif' | 'Pindah' | 'Lulus' | 'Nonaktif';

export interface Student {
  id: string;
  userId: string;
  class_id: string | null;
  academic_year_id: string | null;
  nis: string | null;
  nisn: string | null;
  nama_lengkap: string;
  jenis_kelamin: StudentGender;
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  nama_orang_tua: string | null;
  telepon_orang_tua: string | null;
  alamat: string | null;
  status_siswa: StudentStatus;
  catatan: string | null;
  barcode_code?: string | null;
  face_descriptor?: number[] | null;
  face_enrolled_at?: string | null;
  createdAt: string;
  updatedAt: string;
  school_class?: { id: string; tingkat: number; nama_rombel: string; fase: FaseType } | null;
  academic_year?: { id: string; tahun_pelajaran: string; semester: SemesterType } | null;
}

export interface Subject {
  id: string;
  userId: string;
  kode_mapel: string | null;
  nama_mapel: string;
  kelompok: SubjectGroup;
  is_default: boolean;
  kkm: number | null;
  deskripsi: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningContext {
  id: string;
  userId: string;
  nama_konteks: string | null;
  madrasah_id: string | null;
  academic_year_id: string | null;
  semester: SemesterType | null;
  class_id: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  fase: FaseType;
  materi_pokok: string | null;
  alokasi_waktu_jp: number | null;
  jumlah_pertemuan: number | null;
  karakteristik_siswa: string | null;
  kurikulum: string | null;
  referensi_cp: string | null;
  tujuan_pembelajaran: string | null;
  model_pembelajaran: string | null;
  metode_pembelajaran: string | null;
  catatan_kurikulum: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRecord {
  id: string;
  userId: string;
  madrasah_id: string | null;
  teacher_id: string | null;
  academic_year_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  learning_context_id: string | null;
  judul: string;
  jenis_dokumen: DocumentKind | string;
  semester: SemesterType | null;
  fase: FaseType | null;
  status: DocumentStatus;
  ringkasan: string | null;
  file_url: string | null;
  folder_name: string | null;
  template_style: TemplateDesignStyle | null;
  content_blocks: DocumentBlock[];
  linked_source_collection: string | null;
  linked_source_id: string | null;
  tags: string[];
  version_number: number;
  is_archived: boolean;
  createdAt: string;
  updatedAt: string;
  academic_year?: { id: string; tahun_pelajaran: string; semester: SemesterType } | null;
  school_class?: { id: string; tingkat: number; nama_rombel: string; fase: FaseType } | null;
  subject?: { id: string; nama_mapel: string; kelompok: SubjectGroup } | null;
  teacher?: { id: string; nama_lengkap: string } | null;
}

export interface DocumentVersion {
  id: string;
  userId: string;
  document_id: string;
  version_number: number;
  judul: string;
  catatan_perubahan: string | null;
  snapshot_blocks?: DocumentBlock[];
  createdAt: string;
  updatedAt: string;
}

export interface TemplateRecord {
  id: string;
  userId: string;
  nama_template: string;
  jenis_dokumen: string;
  design_style: TemplateDesignStyle;
  deskripsi: string | null;
  struktur_bagian: string[];
  catatan_format: string | null;
  is_default: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AiGeneration {
  id: string;
  userId: string;
  document_id: string | null;
  jenis_dokumen: string;
  model_name: string;
  prompt_summary: string | null;
  tingkat_kedalaman: DepthLevel | null;
  status: 'pending' | 'success' | 'error';
  error_message: string | null;
  duration_ms: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppSetting {
  id: string;
  userId: string;
  active_academic_year_id: string | null;
  active_madrasah_id: string | null;
  active_teacher_id: string | null;
  kurikulum_default: string;
  ukuran_kertas: PaperSize;
  kop_surat_otomatis: boolean;
  bahasa_dokumen: string;
  ai_model_default: string | null;
  ai_provider: string | null;
  ai_base_url: string | null;
  gemini_api_key: string | null;
  default_export_format: ExportFormat;
  default_template_style: TemplateDesignStyle;
  kop_config?: KopDokumenConfig | null;
  app_theme?: AppThemeId;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardStats {
  totalDocuments: number;
  totalModulAjar: number;
  totalSubjects: number;
  totalClasses: number;
  totalStudents: number;
  totalTeachers: number;
  totalMadrasah: number;
  activeAcademicYear: AcademicYear | null;
  recentDocuments: DocumentRecord[];
  recentActivities: Array<{
    id: string;
    title: string;
    category: string;
    timestamp: string;
    action: string;
  }>;
  partialWarnings?: string[];
}

// ---------------------------------------------------------------------------
// Stage 2 Curriculum & Generator Entities
// ---------------------------------------------------------------------------
export interface CpElementItem {
  elemen: string;
  capaian: string;
}

export interface LearningOutcome {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  academic_year_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  judul: string;
  kurikulum: string | null;
  referensi_cp: string | null;
  elemen_cp: CpElementItem[];
  ringkasan_cp: string | null;
  status: DocumentStatus;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface TpItem {
  kode_tp: string;
  materi: string;
  tujuan: string;
  kata_kerja_operasional: string;
  indikator: string;
  estimasi_jp: number;
}

export interface LearningObjective {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  cp_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  semester: SemesterType | null;
  judul: string;
  materi_pokok: string | null;
  items: TpItem[];
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface AtpItem {
  urutan: number;
  kode_tp: string;
  tujuan: string;
  materi: string;
  semester: SemesterType;
  alokasi_jp: number;
  prasyarat: string;
  profil_lulusan: string;
}

export interface LearningSequence {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  cp_id: string | null;
  tp_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  semester: SemesterType | null;
  judul: string;
  total_jp: number;
  items: AtpItem[];
  catatan_alur: string | null;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProtaRow {
  semester: SemesterType;
  no: number;
  materi_pokok: string;
  tujuan_pembelajaran: string;
  alokasi_jp: number;
  keterangan: string;
}

export interface AnnualProgram {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  atp_id: string | null;
  academic_year_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  judul: string;
  total_jp_tahunan: number;
  rows: ProtaRow[];
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface PromesRow {
  no: number;
  materi_pokok: string;
  tujuan_pembelajaran: string;
  alokasi_jp: number;
  bulan: string;
  minggu_efektif: string;
}

export interface SemesterProgram {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  prota_id: string | null;
  atp_id: string | null;
  academic_year_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  semester: SemesterType;
  fase: FaseType;
  judul: string;
  hari_efektif: number;
  total_jp: number;
  rows: PromesRow[];
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface KktpRow {
  kode_tp: string;
  tujuan_pembelajaran: string;
  indikator_ketercapaian: string;
  bukti_asesmen: string;
  deskripsi_kriteria: string;
  kategori_belum_muncul: string;
  kategori_mulai_muncul: string;
  kategori_cakap: string;
  kategori_mahir: string;
}

export interface LearningCriterion {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  tp_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  judul: string;
  pendekatan: 'Deskripsi Kriteria' | 'Rubrik' | 'Interval Nilai';
  kkm_referensi: number | null;
  rows: KktpRow[];
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleMeetingStep {
  pertemuan_ke: number;
  topik: string;
  pendahuluan: string;
  inti: string;
  penutup: string;
}

export interface GlossaryEntry {
  istilah: string;
  arti: string;
}

export interface TeachingModule {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  atp_id: string | null;
  cp_id: string | null;
  tp_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  academic_year_id: string | null;
  teacher_id: string | null;
  madrasah_id: string | null;
  judul: string;
  mode_penyusunan: string | null;
  tingkat_kedalaman: DepthLevel;
  fase: FaseType;
  semester: SemesterType | null;
  kurikulum: string | null;
  jumlah_pertemuan: number | null;
  alokasi_waktu_jp: number | null;
  identitas_modul: string;
  kompetensi_awal: string;
  karakteristik_peserta_didik: string;
  profil_lulusan: string[];
  sarana_prasarana: string;
  target_peserta_didik: string;
  model_pembelajaran: string;
  metode_pembelajaran: string;
  tujuan_pembelajaran: string;
  pemahaman_bermakna: string;
  pertanyaan_pemantik: string[];
  persiapan_pembelajaran: string;
  kegiatan_pembelajaran: ModuleMeetingStep[];
  diferensiasi: string;
  asesmen_awal: string;
  asesmen_formatif: string;
  asesmen_sumatif: string;
  pengayaan_remedial: string;
  refleksi_guru: string;
  refleksi_peserta_didik: string;
  lkpd_ringkas: string;
  bahan_bacaan: string;
  glosarium: GlossaryEntry[];
  daftar_pustaka: string[];
  lampiran: string;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentGridRow {
  nomor_soal: number;
  tujuan_pembelajaran: string;
  indikator_soal: string;
  bentuk_soal: string;
  level_kognitif: string;
  materi: string;
}

export interface Assessment {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  module_id: string | null;
  tp_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType | null;
  semester: SemesterType | null;
  judul: string;
  jenis_asesmen: 'Diagnostik' | 'Formatif' | 'Sumatif';
  materi_pokok: string | null;
  jumlah_soal: number;
  tingkat_kesulitan: string | null;
  kisi_kisi: AssessmentGridRow[];
  rubrik_penilaian: string;
  pedoman_penskoran: string;
  analisis_hasil: string;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssessmentQuestion {
  id: string;
  userId: string;
  assessment_id: string;
  nomor_soal: number;
  bentuk_soal: string;
  level_kognitif: string | null;
  indikator_soal: string | null;
  tujuan_pembelajaran: string | null;
  pertanyaan: string;
  opsi_jawaban: string[];
  pasangan_menjodohkan: Array<{ kiri: string; kanan: string }>;
  kunci_jawaban: string;
  pembahasan: string | null;
  skor_maksimal: number;
  createdAt: string;
  updatedAt: string;
}

export interface Worksheet {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  module_id: string | null;
  assessment_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  semester: SemesterType | null;
  judul: string;
  identitas_siswa: string;
  tujuan_pembelajaran: string;
  petunjuk_pengerjaan: string;
  alat_bahan: string[];
  materi_singkat: string;
  langkah_kegiatan: string[];
  aktivitas_individu: string;
  aktivitas_kelompok: string;
  pertanyaan_panduan: string[];
  kesimpulan: string;
  refleksi_siswa: string;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface TeachingMaterial {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  module_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  semester: SemesterType | null;
  judul: string;
  bab_materi: string | null;
  ringkasan_materi: string;
  penjelasan_konsep: string;
  contoh_penerapan: string;
  aktivitas_belajar: string;
  latihan_soal: Array<{ soal: string; petunjuk_jawaban: string }>;
  glosarium: GlossaryEntry[];
  rangkuman: string;
  refleksi: string;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface JournalEntryRow {
  kolom_utama: string;
  waktu_atau_kode: string;
  uraian: string;
  status_atau_nilai: string;
  catatan: string;
}

export interface TeacherJournal {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  academic_year_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  jenis_administrasi: string;
  judul: string;
  tanggal: string | null;
  semester: SemesterType | null;
  entries: JournalEntryRow[];
  catatan_naratif: string;
  rekomendasi_tindak_lanjut: string;
  status: DocumentStatus;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface AiConversation {
  id: string;
  userId: string;
  title: string;
  learning_context_id: string | null;
  reference_document_ids: string[];
  model_name: string;
  last_message_preview: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiMessage {
  id: string;
  userId: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  model_name: string | null;
  suggested_doc_type: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReferenceDocument {
  id: string;
  userId: string;
  title: string;
  file_name: string;
  file_type: 'pdf' | 'docx' | 'txt';
  file_size_bytes: number;
  extracted_text: string;
  summary: string | null;
  key_points: string[];
  detected_subject: string | null;
  detected_fase: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentRelationship {
  id: string;
  userId: string;
  source_collection: string;
  source_id: string;
  source_title: string | null;
  source_type: string;
  source_updated_at: string | null;
  target_collection: string;
  target_id: string;
  target_title: string | null;
  target_type: string;
  synced_at: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentGradeRow {
  id: string;
  nama_siswa: string;
  nisn: string;
  tp_scores?: Record<string, number>;
  sumatif_bab?: Record<string, number>;
  nilai_formatif: number;
  nilai_sumatif: number;
  nilai_keterampilan: number;
  nilai_sas?: number;
  nilai_sikap: string;
  nilai_akhir: number;
  predikat: string;
  status_kktp: 'Tuntas' | 'Perlu Bimbingan';
  deskripsi_capaian: string;
  catatan_guru: string;
}

export interface StudentReport {
  id: string;
  userId: string;
  document_id: string | null;
  madrasah_id: string | null;
  academic_year_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  semester: SemesterType;
  fase: FaseType;
  judul: string;
  kkm: number;
  jumlah_bab?: number;
  bobot_formatif: number;
  bobot_sumatif: number;
  bobot_keterampilan: number;
  bobot_sas?: number;
  students: StudentGradeRow[];
  catatan_kelas: string;
  status: DocumentStatus;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarMonthRow {
  bulan: string;
  tahun: string;
  semester: SemesterType;
  jumlah_hari_kalender: number;
  hari_minggu_libur: number;
  hari_libur_khusus: number;
  hari_efektif: number;
  jumlah_pekan: number;
  pekan_tidak_efektif: number;
  pekan_efektif: number;
  kegiatan_madrasah: string;
}

export type CalendarAgendaCategory =
  | 'Libur'
  | 'Asesmen'
  | 'Keagamaan'
  | 'Kegiatan Madrasah';

export interface CalendarAgendaItem {
  tanggal: string;
  kegiatan: string;
  semester: SemesterType;
  kategori: CalendarAgendaCategory | string;
}

export interface AcademicCalendar {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  academic_year_id: string | null;
  madrasah_id: string | null;
  semester_cakupan: '1 Tahun' | SemesterType;
  judul: string;
  kurikulum: string | null;
  total_hari_efektif_ganjil: number;
  total_hari_efektif_genap: number;
  total_pekan_efektif_ganjil: number;
  total_pekan_efektif_genap: number;
  rekap_bulanan: CalendarMonthRow[];
  agenda_penting: CalendarAgendaItem[];
  catatan: string;
  status: DocumentStatus;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export interface RpeMonthRow {
  bulan: string;
  semester: SemesterType;
  jumlah_pekan: number;
  pekan_tidak_efektif: number;
  pekan_efektif: number;
  keterangan: string;
}

export interface RpeNonEffectiveRow {
  bulan: string;
  semester: SemesterType;
  kegiatan: string;
  jumlah_pekan: number;
}

export interface RpeTopicDistributionRow {
  no: number;
  materi_pokok: string;
  semester: SemesterType;
  jumlah_pekan: number;
  alokasi_jp: number;
  bulan_pelaksanaan: string;
}

export interface EffectiveWeekPlan {
  id: string;
  userId: string;
  document_id: string | null;
  learning_context_id: string | null;
  kaldik_id: string | null;
  academic_year_id: string | null;
  subject_id: string | null;
  class_id: string | null;
  fase: FaseType;
  semester: '1 Tahun' | SemesterType;
  judul: string;
  jp_per_minggu: number;
  total_pekan: number;
  pekan_tidak_efektif: number;
  pekan_efektif: number;
  total_jam_efektif: number;
  jam_cadangan: number;
  jam_pembelajaran_efektif: number;
  hari_efektif: number;
  rincian_bulanan: RpeMonthRow[];
  rincian_tidak_efektif: RpeNonEffectiveRow[];
  distribusi_materi: RpeTopicDistributionRow[];
  catatan: string;
  status: DocumentStatus;
  source_doc_id: string | null;
  source_updated_at: string | null;
  version_number: number;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'Hadir' | 'Terlambat' | 'Sakit' | 'Izin' | 'Alpa';

export type AttendanceSessionType = 'Harian' | 'Mata Pelajaran';

export type AttendanceMethod = 'Manual' | 'Wajah' | 'Barcode' | 'Impor';

export interface StudentAttendanceEntry {
  student_id: string | null;
  nis: string;
  nisn: string;
  nama_siswa: string;
  jenis_kelamin: StudentGender;
  status: AttendanceStatus;
  waktu_masuk: string;
  keterangan: string;
  metode_absensi?: AttendanceMethod;
}

export interface StudentAttendanceSession {
  id: string;
  userId: string;
  academic_year_id: string | null;
  madrasah_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  teacher_id: string | null;
  tanggal: string;
  semester: SemesterType;
  jenis_presensi: AttendanceSessionType;
  pertemuan_ke: number | null;
  materi_pembelajaran: string | null;
  catatan_sesi: string | null;
  total_hadir: number;
  total_terlambat: number;
  total_sakit: number;
  total_izin: number;
  total_alpa: number;
  records: StudentAttendanceEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface RaportExtracurricularRow {
  kegiatan: string;
  predikat: string;
  keterangan: string;
}

export interface RaportAchievementRow {
  jenis: string;
  keterangan: string;
}

export interface StudentRaportCard {
  id: string;
  userId: string;
  document_id: string | null;
  madrasah_id: string | null;
  academic_year_id: string | null;
  class_id: string | null;
  student_id: string;
  teacher_id: string | null;
  semester: SemesterType;
  fase: FaseType;
  sikap_spiritual: string;
  sikap_sosial: string;
  deskripsi_kokurikuler: string;
  ekstrakurikuler: RaportExtracurricularRow[];
  prestasi: RaportAchievementRow[];
  ketidakhadiran_mode: 'sync' | 'manual';
  sakit_manual: number;
  izin_manual: number;
  alpa_manual: number;
  catatan_wali_kelas: string;
  keputusan_kenaikan: string;
  tempat_rapor: string;
  tanggal_rapor: string;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
}

export type BkJenisEntry = 'Konseling' | 'Pelanggaran' | 'Prestasi_Apresiasi';
export type BkLayananType =
  | 'Konseling Individu'
  | 'Konseling Kelompok'
  | 'Bimbingan Klasikal'
  | 'Konsultasi Orang Tua'
  | 'Home Visit'
  | 'Mediasi';
export type BkBidangType =
  | 'Pribadi'
  | 'Sosial'
  | 'Belajar'
  | 'Karier'
  | 'Kedisiplinan'
  | 'Keagamaan';
export type BkUrgency = 'Ringan' | 'Sedang' | 'Tinggi / Prioritas';
export type BkCaseStatus = 'Terbuka' | 'Dalam Pantauan' | 'Selesai' | 'Rujukan Lanjut';
export type BkScheduleType =
  | 'Konseling Terjadwal'
  | 'Panggilan Orang Tua'
  | 'Home Visit'
  | 'Bimbingan Klasikal';
export type BkScheduleStatus = 'Terjadwal' | 'Terlaksana' | 'Ditunda' | 'Dibatalkan';

export interface BkCase {
  id: string;
  userId: string;
  student_id: string;
  class_id: string | null;
  academic_year_id: string | null;
  teacher_id: string | null;
  semester: SemesterType;
  tanggal: string;
  jenis_entry: BkJenisEntry;
  layanan_bk: BkLayananType;
  bidang_masalah: BkBidangType;
  tingkat_urgensi: BkUrgency;
  judul_kasus: string;
  keluhan_deskripsi: string;
  faktor_penyebab: string;
  tindakan_penanganan: string;
  kesepakatan_tindak_lanjut: string;
  poin_perubahan: number;
  status_kasus: BkCaseStatus;
  perlu_panggil_ortu: boolean;
  rahasia: boolean;
  tanggal_tindak_lanjut: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BkSchedule {
  id: string;
  userId: string;
  student_id: string | null;
  class_id: string | null;
  academic_year_id: string | null;
  teacher_id: string | null;
  jenis_kegiatan: BkScheduleType;
  tanggal: string;
  waktu_mulai: string;
  lokasi: string;
  topik_agenda: string;
  peserta_wali: string;
  status_jadwal: BkScheduleStatus;
  catatan_hasil: string;
  nomor_surat: string;
  createdAt: string;
  updatedAt: string;
}

export type PkbDomainType =
  | 'Pedagogik'
  | 'Profesional'
  | 'Kepribadian'
  | 'Sosial'
  | 'Pengembangan Keprofesian Berkelanjutan (PKB)';
export type KinerjaStatusType = 'Belum Dinilai' | 'Dalam Proses' | 'Terpenuhi / Baik' | 'Sangat Baik';

export interface TeacherPerformanceItem {
  id: string;
  userId: string;
  teacher_id: string | null;
  academic_year_id: string | null;
  semester: SemesterType;
  domain_pkb: PkbDomainType;
  indikator_kinerja: string;
  bukti_fisik: string;
  tautan_dokumen: string;
  catatan_refleksi: string;
  skor_penilaian: number;
  status: KinerjaStatusType;
  tanggal_unggah: string;
  createdAt: string;
  updatedAt: string;
}

export type HariMengajarType = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';

export interface TeacherScheduleItem {
  id: string;
  userId: string;
  teacher_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  academic_year_id: string | null;
  semester: SemesterType;
  hari: HariMengajarType;
  jam_ke: string;
  waktu_mulai: string;
  waktu_selesai: string;
  jp_count: number;
  ruangan: string;
  catatan_materi: string;
  linked_tp_ids: string[];
  createdAt: string;
  updatedAt: string;
}

export type LearningGameType =
  | 'kuis_pilihan_ganda'
  | 'benar_salah'
  | 'cocokkan_pasangan'
  | 'teka_teki_kata'
  | 'roda_keberuntungan'
  | 'memory_card'
  | 'petualangan_edukasi';

export type LearningGameDifficulty = 'Mudah' | 'Sedang' | 'Menantang';
export type LearningGamePublishStatus = 'Draft' | 'Publik' | 'Diarsipkan';
export type LearningGameSourceCollection =
  | 'learning_objectives'
  | 'learning_sequences'
  | 'teaching_modules'
  | 'teaching_materials';

export interface LearningGameQuestion {
  pertanyaan: string;
  opsi?: string[];
  jawaban_benar: string | number;
  pembahasan?: string;
}

export interface LearningGameSettings {
  waktu_detik: number;
  acak_soal: boolean;
  tampilkan_pembahasan: boolean;
}

export interface LearningGame {
  id: string;
  userId: string;
  judul: string;
  class_id: string | null;
  subject_id: string | null;
  fase: FaseType;
  tp_id: string | null;
  atp_id: string | null;
  tp_kode: string | null;
  module_id: string | null;
  material_id: string | null;
  source_collection: LearningGameSourceCollection | null;
  source_id: string | null;
  kelas: string;
  mata_pelajaran: string;
  materi: string;
  tujuan_pembelajaran: string;
  jenis_game: LearningGameType;
  tingkat_kesulitan: LearningGameDifficulty;
  daftar_pertanyaan: LearningGameQuestion[];
  pengaturan_permainan: LearningGameSettings;
  status_publikasi: LearningGamePublishStatus;
  game_code: string;
  total_dimainkan: number;
  nilai_rata_rata: number;
  createdAt: string;
  updatedAt: string;
}

