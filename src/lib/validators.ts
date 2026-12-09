import { z } from 'zod';

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500, 'URL maksimal 500 karakter.')
  .refine(
    (val) => val === '' || val.startsWith('https://') || val.startsWith('http://'),
    'URL harus diawali http:// atau https://'
  )
  .optional()
  .or(z.literal(''));

const optionalLogoUrl = z
  .string()
  .trim()
  .max(250000, 'Ukuran data logo terlalu besar (maksimal ~180 KB setelah kompresi).')
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Logo harus berupa URL http(s) atau unggahan gambar PNG/JPG/WebP.'
  )
  .optional()
  .or(z.literal(''));

export const optionalAvatarUrl = z
  .string()
  .trim()
  .max(250000, 'Ukuran data foto profil terlalu besar (maksimal ~180 KB setelah kompresi).')
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Foto profil harus berupa URL http(s) atau unggahan gambar PNG/JPG/WebP.'
  )
  .optional()
  .or(z.literal(''));

export const madrasahSchema = z.object({
  nama_madrasah: z
    .string()
    .trim()
    .min(3, 'Nama madrasah minimal 3 karakter.')
    .max(150, 'Nama madrasah maksimal 150 karakter.'),
  nsm: z.string().trim().max(30).optional().or(z.literal('')),
  npsn: z.string().trim().max(30).optional().or(z.literal('')),
  alamat: z.string().trim().max(300).optional().or(z.literal('')),
  desa_kelurahan: z.string().trim().max(100).optional().or(z.literal('')),
  kecamatan: z.string().trim().max(100).optional().or(z.literal('')),
  kabupaten_kota: z.string().trim().max(100).optional().or(z.literal('')),
  provinsi: z.string().trim().max(100).optional().or(z.literal('')),
  kode_pos: z.string().trim().max(15).optional().or(z.literal('')),
  telepon: z.string().trim().max(30).optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .max(150)
    .email('Format email madrasah tidak valid.')
    .optional()
    .or(z.literal('')),
  logo_url: optionalLogoUrl,
  logo_kanan_url: optionalLogoUrl,
  nama_kepala_madrasah: z.string().trim().max(150).optional().or(z.literal('')),
  nip_kepala_madrasah: z.string().trim().max(40).optional().or(z.literal('')),
});

export const teacherSchema = z.object({
  nama_lengkap: z
    .string()
    .trim()
    .min(2, 'Nama lengkap guru wajib diisi.')
    .max(150, 'Nama maksimal 150 karakter.'),
  madrasah_id: z.string().trim().max(128).optional().or(z.literal('')),
  nip: z.string().trim().max(40).optional().or(z.literal('')),
  nuptk: z.string().trim().max(40).optional().or(z.literal('')),
  jabatan: z.string().trim().min(2, 'Jabatan wajib diisi.').max(100),
  pangkat_golongan: z.string().trim().max(60).optional().or(z.literal('')),
  status_kepegawaian: z.string().trim().min(2, 'Status kepegawaian wajib dipilih.').max(60),
  telepon: z.string().trim().max(30).optional().or(z.literal('')),
  email: z
    .string()
    .trim()
    .max(150)
    .email('Format email guru tidak valid.')
    .optional()
    .or(z.literal('')),
  is_primary: z.boolean().default(false),
});

export const academicYearSchema = z.object({
  tahun_pelajaran: z
    .string()
    .trim()
    .max(20)
    .regex(/^\d{4}\/\d{4}$/, 'Format tahun pelajaran harus YYYY/YYYY (contoh: 2026/2027).'),
  semester: z.enum(['Ganjil', 'Genap']),
  is_active: z.boolean().default(false),
  tanggal_mulai: z.string().trim().max(20).optional().or(z.literal('')),
  tanggal_selesai: z.string().trim().max(20).optional().or(z.literal('')),
});

export const schoolClassSchema = z.object({
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  tingkat: z.coerce.number().int().min(1, 'Kelas minimal 1.').max(6, 'Kelas maksimal 6.'),
  fase: z.enum(['A', 'B', 'C']),
  nama_rombel: z.string().trim().min(1, 'Nama rombel wajib diisi.').max(30),
  jumlah_siswa: z.coerce
    .number()
    .int()
    .min(0, 'Jumlah peserta didik tidak boleh negatif.')
    .max(100, 'Jumlah peserta didik maksimal 100.'),
  wali_kelas_id: z.string().trim().max(128).optional().or(z.literal('')),
});

export const studentSchema = z.object({
  class_id: z.string().trim().max(128).optional().or(z.literal('')),
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  nis: z.string().trim().max(30).optional().or(z.literal('')),
  nisn: z.string().trim().max(30).optional().or(z.literal('')),
  nama_lengkap: z
    .string()
    .trim()
    .min(2, 'Nama lengkap siswa minimal 2 karakter.')
    .max(150, 'Nama lengkap siswa maksimal 150 karakter.'),
  jenis_kelamin: z.enum(['L', 'P']),
  tempat_lahir: z.string().trim().max(100).optional().or(z.literal('')),
  tanggal_lahir: z.string().trim().max(20).optional().or(z.literal('')),
  nama_orang_tua: z.string().trim().max(150).optional().or(z.literal('')),
  telepon_orang_tua: z.string().trim().max(30).optional().or(z.literal('')),
  alamat: z.string().trim().max(300).optional().or(z.literal('')),
  status_siswa: z.enum(['Aktif', 'Pindah', 'Lulus', 'Nonaktif']).default('Aktif'),
  catatan: z.string().trim().max(500).optional().or(z.literal('')),
});

export const subjectSchema = z.object({
  kode_mapel: z.string().trim().max(20).optional().or(z.literal('')),
  nama_mapel: z.string().trim().min(2, 'Nama mata pelajaran wajib diisi.').max(120),
  kelompok: z.enum(['PAI & Bahasa Arab', 'Umum', 'Muatan Lokal', 'Tambahan']),
  kkm: z.union([z.coerce.number().int().min(0).max(100), z.literal('')]).optional(),
  deskripsi: z.string().trim().max(400).optional().or(z.literal('')),
});

export const documentMetadataSchema = z.object({
  judul: z.string().trim().min(3, 'Judul dokumen minimal 3 karakter.').max(200),
  jenis_dokumen: z.string().trim().min(2, 'Jenis dokumen wajib dipilih.').max(60),
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  semester: z.enum(['Ganjil', 'Genap']).optional().or(z.literal('')),
  class_id: z.string().trim().max(128).optional().or(z.literal('')),
  subject_id: z.string().trim().max(128).optional().or(z.literal('')),
  teacher_id: z.string().trim().max(128).optional().or(z.literal('')),
  madrasah_id: z.string().trim().max(128).optional().or(z.literal('')),
  fase: z.enum(['A', 'B', 'C']).optional().or(z.literal('')),
  status: z.enum(['Draft', 'Dalam pemeriksaan', 'Disetujui guru', 'Final', 'Arsip']),
  ringkasan: z.string().trim().max(1000).optional().or(z.literal('')),
  file_url: optionalHttpUrl,
  folder_name: z.string().trim().max(100).optional().or(z.literal('')),
  template_style: z.enum(['Formal', 'Minimalis', 'Modern', 'Madrasah']).optional(),
  tags: z.string().trim().max(250).optional().or(z.literal('')),
});

export const settingsSchema = z.object({
  active_academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  active_madrasah_id: z.string().trim().max(128).optional().or(z.literal('')),
  active_teacher_id: z.string().trim().max(128).optional().or(z.literal('')),
  kurikulum_default: z.string().trim().min(3).max(200),
  ukuran_kertas: z.enum(['A4', 'F4', 'Letter']),
  kop_surat_otomatis: z.boolean(),
  ai_model_default: z.string().trim().max(120).optional().or(z.literal('')),
  ai_provider: z.string().trim().max(40).optional().or(z.literal('')),
  ai_base_url: z
    .string()
    .trim()
    .max(300, 'URL maksimal 300 karakter.')
    .refine(
      (val) => val === '' || val.startsWith('https://'),
      'Base URL endpoint AI harus diawali https://'
    )
    .optional()
    .or(z.literal('')),
  gemini_api_key: z.string().trim().max(500).optional().or(z.literal('')),
  default_export_format: z.enum(['DOCX', 'PDF']).default('DOCX'),
  default_template_style: z.enum(['Formal', 'Minimalis', 'Modern', 'Madrasah']).default('Madrasah'),
  kop_config: z
    .object({
      baris_atas_1: z.string().trim().max(160).default(''),
      baris_atas_2: z.string().trim().max(160).default(''),
      sub_judul: z.string().trim().max(200).default(''),
      tampilkan_logo_kiri: z.boolean().default(true),
      tampilkan_logo_kanan: z.boolean().default(true),
      ukuran_logo: z.enum(['kecil', 'sedang', 'besar']).default('sedang'),
      gaya_garis: z.enum(['ganda', 'tunggal', 'tebal']).default('ganda'),
      tampilkan_nsm_npsn: z.boolean().default(true),
      tampilkan_kontak: z.boolean().default(true),
    })
    .optional()
    .nullable(),
  app_theme: z
    .enum(['madrasah-emerald', 'emerald-executive', 'ocean-sapphire', 'royal-teal', 'warm-classic'])
    .default('madrasah-emerald'),
});

export const learningContextFormSchema = z.object({
  nama_konteks: z.string().trim().max(150).optional().or(z.literal('')),
  madrasah_id: z.string().trim().max(128).optional().or(z.literal('')),
  teacher_id: z.string().trim().max(128).optional().or(z.literal('')),
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  semester: z.enum(['Ganjil', 'Genap']).optional().or(z.literal('')),
  class_id: z.string().trim().max(128).optional().or(z.literal('')),
  subject_id: z.string().trim().max(128).optional().or(z.literal('')),
  fase: z.enum(['A', 'B', 'C']),
  materi_pokok: z.string().trim().max(300).optional().or(z.literal('')),
  alokasi_waktu_jp: z.coerce.number().int().min(0).max(500).optional(),
  jumlah_pertemuan: z.coerce.number().int().min(0).max(100).optional(),
  karakteristik_siswa: z.string().trim().max(1500).optional().or(z.literal('')),
  kurikulum: z.string().trim().max(200).optional().or(z.literal('')),
  referensi_cp: z.string().trim().max(3000).optional().or(z.literal('')),
  tujuan_pembelajaran: z.string().trim().max(3000).optional().or(z.literal('')),
  model_pembelajaran: z.string().trim().max(200).optional().or(z.literal('')),
  metode_pembelajaran: z.string().trim().max(300).optional().or(z.literal('')),
  catatan_kurikulum: z.string().trim().max(1500).optional().or(z.literal('')),
});

export const templateSchema = z.object({
  nama_template: z.string().trim().min(2, 'Nama template minimal 2 karakter.').max(150),
  jenis_dokumen: z.string().trim().min(2, 'Jenis dokumen wajib dipilih.').max(60),
  design_style: z.enum(['Formal', 'Minimalis', 'Modern', 'Madrasah']).default('Madrasah'),
  deskripsi: z.string().trim().max(500).optional().or(z.literal('')),
  struktur_bagian: z.array(z.string().trim().max(120)).max(25).default([]),
  catatan_format: z.string().trim().max(3000).optional().or(z.literal('')),
  is_default: z.boolean().default(false),
});

export const bkCaseSchema = z.object({
  student_id: z.string().trim().min(1, 'Peserta didik wajib dipilih.').max(128),
  class_id: z.string().trim().max(128).optional().or(z.literal('')),
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  teacher_id: z.string().trim().max(128).optional().or(z.literal('')),
  semester: z.enum(['Ganjil', 'Genap']).default('Ganjil'),
  tanggal: z.string().trim().min(4, 'Tanggal wajib diisi.').max(20),
  jenis_entry: z.enum(['Konseling', 'Pelanggaran', 'Prestasi_Apresiasi']).default('Konseling'),
  layanan_bk: z
    .enum([
      'Konseling Individu',
      'Konseling Kelompok',
      'Bimbingan Klasikal',
      'Konsultasi Orang Tua',
      'Home Visit',
      'Mediasi',
    ])
    .default('Konseling Individu'),
  bidang_masalah: z
    .enum(['Pribadi', 'Sosial', 'Belajar', 'Karier', 'Kedisiplinan', 'Keagamaan'])
    .default('Pribadi'),
  tingkat_urgensi: z.enum(['Ringan', 'Sedang', 'Tinggi / Prioritas']).default('Ringan'),
  judul_kasus: z.string().trim().min(3, 'Judul catatan BK minimal 3 karakter.').max(200),
  keluhan_deskripsi: z.string().trim().max(3000).optional().or(z.literal('')),
  faktor_penyebab: z.string().trim().max(2000).optional().or(z.literal('')),
  tindakan_penanganan: z.string().trim().max(3000).optional().or(z.literal('')),
  kesepakatan_tindak_lanjut: z.string().trim().max(2000).optional().or(z.literal('')),
  poin_perubahan: z.coerce.number().int().min(-100).max(100).default(0),
  status_kasus: z.enum(['Terbuka', 'Dalam Pantauan', 'Selesai', 'Rujukan Lanjut']).default('Terbuka'),
  perlu_panggil_ortu: z.boolean().default(false),
  rahasia: z.boolean().default(false),
  tanggal_tindak_lanjut: z.string().trim().max(20).optional().or(z.literal('')),
});

export const bkScheduleSchema = z.object({
  student_id: z.string().trim().max(128).optional().or(z.literal('')),
  class_id: z.string().trim().max(128).optional().or(z.literal('')),
  academic_year_id: z.string().trim().max(128).optional().or(z.literal('')),
  teacher_id: z.string().trim().max(128).optional().or(z.literal('')),
  jenis_kegiatan: z
    .enum(['Konseling Terjadwal', 'Panggilan Orang Tua', 'Home Visit', 'Bimbingan Klasikal'])
    .default('Konseling Terjadwal'),
  tanggal: z.string().trim().min(4, 'Tanggal jadwal wajib diisi.').max(20),
  waktu_mulai: z.string().trim().max(20).default('08:00'),
  lokasi: z.string().trim().max(200).default('Ruang BK Madrasah'),
  topik_agenda: z.string().trim().min(3, 'Topik/agenda minimal 3 karakter.').max(250),
  peserta_wali: z.string().trim().max(200).optional().or(z.literal('')),
  status_jadwal: z.enum(['Terjadwal', 'Terlaksana', 'Ditunda', 'Dibatalkan']).default('Terjadwal'),
  catatan_hasil: z.string().trim().max(3000).optional().or(z.literal('')),
  nomor_surat: z.string().trim().max(120).optional().or(z.literal('')),
});
