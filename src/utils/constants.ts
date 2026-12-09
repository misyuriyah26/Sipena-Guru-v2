import type { DocumentKind, FaseType, SubjectGroup } from '../types/database';

export interface DefaultSubjectPreset {
  kode_mapel: string;
  nama_mapel: string;
  kelompok: SubjectGroup;
  kkm: number;
  deskripsi: string;
}

export const DEFAULT_MI_SUBJECTS: DefaultSubjectPreset[] = [
  {
    kode_mapel: 'QURDIS',
    nama_mapel: "Al-Qur'an Hadis",
    kelompok: 'PAI & Bahasa Arab',
    kkm: 75,
    deskripsi: 'Pendalaman bacaan, hafalan, dan pemahaman Al-Qur’an serta Hadis pilihan MI.',
  },
  {
    kode_mapel: 'AKIDAH',
    nama_mapel: 'Akidah Akhlak',
    kelompok: 'PAI & Bahasa Arab',
    kkm: 75,
    deskripsi: 'Pembinaan keimanan, rukun iman, akhlak terpuji, dan adab islami.',
  },
  {
    kode_mapel: 'FIKIH',
    nama_mapel: 'Fikih',
    kelompok: 'PAI & Bahasa Arab',
    kkm: 75,
    deskripsi: 'Tata cara ibadah harian, thaharah, shalat, zakat, puasa, dan muamalah dasar.',
  },
  {
    kode_mapel: 'SKI',
    nama_mapel: 'SKI',
    kelompok: 'PAI & Bahasa Arab',
    kkm: 75,
    deskripsi: 'Sejarah Kebudayaan Islam mulai dari masa pra-Islam hingga perkembangan awal Islam.',
  },
  {
    kode_mapel: 'B_ARAB',
    nama_mapel: 'Bahasa Arab',
    kelompok: 'PAI & Bahasa Arab',
    kkm: 72,
    deskripsi: 'Keterampilan istima’, kalam, qira’ah, dan kitabah dasar bahasa Arab.',
  },
  {
    kode_mapel: 'PPKN',
    nama_mapel: 'Pendidikan Pancasila',
    kelompok: 'Umum',
    kkm: 75,
    deskripsi: 'Pengamalan nilai Pancasila, kewarganegaraan, dan Bhinneka Tunggal Ika.',
  },
  {
    kode_mapel: 'BINDO',
    nama_mapel: 'Bahasa Indonesia',
    kelompok: 'Umum',
    kkm: 75,
    deskripsi: 'Literasi menyimak, membaca, berbicara, mempresentasikan, dan menulis.',
  },
  {
    kode_mapel: 'MTK',
    nama_mapel: 'Matematika',
    kelompok: 'Umum',
    kkm: 72,
    deskripsi: 'Numerasi, bilangan, aljabar dasar, pengukuran, geometri, dan analisis data.',
  },
  {
    kode_mapel: 'IPAS',
    nama_mapel: 'IPAS',
    kelompok: 'Umum',
    kkm: 75,
    deskripsi: 'Ilmu Pengetahuan Alam dan Sosial terpadu untuk jenjang MI (Fase B & C).',
  },
  {
    kode_mapel: 'PJOK',
    nama_mapel: 'PJOK',
    kelompok: 'Umum',
    kkm: 75,
    deskripsi: 'Pendidikan Jasmani, Olahraga, dan Kesehatan peserta didik MI.',
  },
  {
    kode_mapel: 'SENI',
    nama_mapel: 'Seni dan Budaya',
    kelompok: 'Umum',
    kkm: 75,
    deskripsi: 'Seni rupa, seni musik, seni tari, dan ekspresi budaya Nusantara.',
  },
  {
    kode_mapel: 'B_ING',
    nama_mapel: 'Bahasa Inggris',
    kelompok: 'Umum',
    kkm: 72,
    deskripsi: 'Komunikasi dasar bahasa Inggris untuk jenjang sekolah dasar/madrasah.',
  },
  {
    kode_mapel: 'KKA',
    nama_mapel: 'Koding & Kecerdasan Artifisial',
    kelompok: 'Tambahan',
    kkm: 75,
    deskripsi: 'Berpikir komputasional, logika algoritma dasar, literasi digital, dan etika AI (Fase C Kelas 5–6).',
  },
  {
    kode_mapel: 'MULOK',
    nama_mapel: 'Muatan Lokal',
    kelompok: 'Muatan Lokal',
    kkm: 75,
    deskripsi: 'Mata pelajaran kekhasan daerah atau madrasah (bahasa daerah, tahfidz, dll).',
  },
];

export const CUSTOM_OPTION_VALUE = '__custom__';

export interface CurriculumSpec {
  value: string;
  label: string;
  lembaga: 'Kemenag RI' | 'Dinas / Kemendikdasmen' | 'Transisi';
  regulasi: string;
  fokus: string;
  profil: string;
}

export const DEFAULT_CURRICULUM_LABEL =
  'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)';

export const CURRICULUM_CATALOG: CurriculumSpec[] = [
  {
    value: 'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
    label: 'Kemenag Terbaru 2026/2027 — KMA 1503/2025 (Deep Learning & KBC)',
    lembaga: 'Kemenag RI',
    regulasi: 'KMA No. 1503/2025 (Penyempurnaan KMA 450/2024) & Kepdirjen Pendis 6077/2025',
    fokus:
      'Pembelajaran Mendalam (Berkesadaran, Bermakna, Menggembirakan), Kurikulum Berbasis Cinta (Panca Cinta), P5RA, serta integrasi literasi digital/KKA.',
    profil: 'P5RA & 8 Dimensi Profil Lulusan',
  },
  {
    value: 'Kurikulum Berbasis Cinta (KBC) Madrasah — Kepdirjen Pendis 6077/2025',
    label: 'Kemenag — Kurikulum Berbasis Cinta (KBC · Panca Cinta 2025–2027)',
    lembaga: 'Kemenag RI',
    regulasi: 'Kepdirjen Pendis No. 6077/2025 & KMA No. 1503/2025',
    fokus:
      'Pendekatan afektif Panca Cinta (Cinta Allah & Rasul, Ilmu, Sesama, Lingkungan, Tanah Air), anti-perundungan, empati, dan karakter humanis.',
    profil: 'Panca Cinta & P5RA',
  },
  {
    value: 'Kurikulum Merdeka Madrasah (KMA 450/2024)',
    label: 'Kemenag — Kurikulum Merdeka Madrasah (KMA 450/2024)',
    lembaga: 'Kemenag RI',
    regulasi: 'KMA No. 450 Tahun 2024 tentang Pedoman Implementasi Kurikulum RA/MI/MTs/MA',
    fokus:
      'Struktur CP/TP/ATP/KKTP, Modul Ajar fleksibel, penguatan PAI terinci & Bahasa Arab, serta P5RA.',
    profil: 'Profil Pelajar Pancasila & Rahmatan lil Alamin (P5RA)',
  },
  {
    value: 'Kurikulum Nasional Pembelajaran Mendalam (Permendikdasmen 13/2025 & SKL 10/2025)',
    label: 'Dinas Terbaru 2026/2027 — Kemendikdasmen (Permendikdasmen 13/2025 & Deep Learning)',
    lembaga: 'Dinas / Kemendikdasmen',
    regulasi: 'Permendikdasmen No. 10/2025 (SKL) & No. 13/2025 (Kurikulum 2025–2027)',
    fokus:
      'Kerangka Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi; Berkesadaran, Bermakna, Menggembirakan) dengan 8 Dimensi Profil Lulusan & penguatan Koding/AI.',
    profil: '8 Dimensi Profil Lulusan Kemendikdasmen',
  },
  {
    value: 'Kurikulum Merdeka Nasional (Permendikbudristek 12/2024)',
    label: 'Dinas — Kurikulum Merdeka Nasional (Permendikbudristek 12/2024)',
    lembaga: 'Dinas / Kemendikdasmen',
    regulasi: 'Permendikbudristek No. 12 Tahun 2024',
    fokus:
      'Intrakurikuler berbasis CP–TP–ATP–KKTP, pembelajaran berdiferensiasi, dan kokurikuler P5.',
    profil: 'Profil Pelajar Pancasila (P5)',
  },
  {
    value: 'Kurikulum Nasional + Koding & Kecerdasan Artifisial (KKA Fase C 2026/2027)',
    label: 'Dinas & Madrasah — Kurikulum Nasional + Mapel Pilihan Koding & AI (KKA)',
    lembaga: 'Dinas / Kemendikdasmen',
    regulasi: 'Permendikdasmen No. 13/2025 & KMA No. 1503/2025 (Implementasi KKA)',
    fokus:
      'Berpikir komputasional, algoritma terstruktur, pemecahan masalah berbasis teknologi, literasi data, dan etika AI untuk SD/MI Kelas 5–6.',
    profil: '8 Dimensi Profil Lulusan & Literasi Digital',
  },
  {
    value: 'Kurikulum 2013 (K-13 Revisi Transisi)',
    label: 'Transisi — Kurikulum 2013 (KI / KD & Tematik)',
    lembaga: 'Transisi',
    regulasi: 'Permendikbud 37/2018 & KMA 183/184 Tahun 2019 (Referensi Transisi)',
    fokus: 'Pemetaan Kompetensi Inti (KI 1–4), Kompetensi Dasar (KD), dan pendekatan saintifik 5M.',
    profil: 'KI-1 Spiritual, KI-2 Sosial, KI-3 Pengetahuan, KI-4 Keterampilan',
  },
];

export const CURRICULUM_SELECT_GROUPS = [
  {
    label: 'Kementerian Agama RI (Madrasah 2025–2027)',
    options: CURRICULUM_CATALOG.filter((c) => c.lembaga === 'Kemenag RI').map((c) => ({
      value: c.value,
      label: c.label,
    })),
  },
  {
    label: 'Dinas Pendidikan / Kemendikdasmen (Nasional 2025–2027)',
    options: CURRICULUM_CATALOG.filter((c) => c.lembaga === 'Dinas / Kemendikdasmen').map((c) => ({
      value: c.value,
      label: c.label,
    })),
  },
  {
    label: 'Lainnya / Transisi',
    options: [
      ...CURRICULUM_CATALOG.filter((c) => c.lembaga === 'Transisi').map((c) => ({
        value: c.value,
        label: c.label,
      })),
      { value: CUSTOM_OPTION_VALUE, label: 'Kustom (Isi Nama Kurikulum Sendiri)...' },
    ],
  },
];

export function getCurriculumSpec(value?: string | null): CurriculumSpec | undefined {
  if (!value) return undefined;
  return CURRICULUM_CATALOG.find((c) => c.value === value);
}

export interface LearningModelSpec {
  value: string;
  label: string;
  kategori:
    | 'Pembelajaran Mendalam (2025–2027)'
    | 'Masalah, Proyek & Inkuiri'
    | 'Kooperatif & Kolaboratif'
    | 'Kontekstual, Digital & Khas Madrasah';
  sintaks: string;
  metodeRekomendasi: string;
}

export const LEARNING_MODEL_CATALOG: LearningModelSpec[] = [
  // 1. Pembelajaran Mendalam (Deep Learning 2025-2027)
  {
    value: 'Pembelajaran Mendalam (Deep Learning: Memahami – Mengaplikasi – Merefleksi)',
    label: 'Pembelajaran Mendalam (Deep Learning · Kemendikdasmen & KMA 1503)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Memahami (eksplorasi bermakna), 2) Mengaplikasi (kontekstual & pemecahan masalah), 3) Merefleksi (kesadaran & metakognisi)',
    metodeRekomendasi: 'Eksplorasi kontekstual, diskusi reflektif, studi kasus nyata, jurnal refleksi',
  },
  {
    value: 'Kurikulum Berbasis Cinta (KBC Experiential & Reflektif — Panca Cinta)',
    label: 'Model KBC Experiential & Reflektif (Panca Cinta Kemenag)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Penumbuhan kesadaran kasih & adab, 2) Pengalaman langsung & empati, 3) Aksi kebaikan nyata, 4) Refleksi hati & syukur',
    metodeRekomendasi: 'Bercerita inspiratif, dialog empatik, aksi peduli sesama, refleksi adab islami',
  },
  {
    value: 'Pembelajaran Berdiferensiasi (Konten, Proses, Produk)',
    label: 'Pembelajaran Berdiferensiasi (Konten, Proses, Produk)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Asesmen diagnostik kesiapan & minat, 2) Aktivitas berjenjang sesuai profil belajar, 3) Pilihan produk karya, 4) Umpan balik personal',
    metodeRekomendasi: 'Stasiun belajar, kelompok fleksibel, tugas berjenjang, pilihan media karya',
  },
  {
    value: 'Understanding by Design (UbD / Backward Design)',
    label: 'Understanding by Design (UbD · Pemahaman Bermakna)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Identifikasi hasil esensial & pertanyaan pemantik, 2) Bukti asesmen autentik, 3) Rencana belajar WHERETO',
    metodeRekomendasi: 'Pertanyaan esensial, unjuk kerja autentik, analisis transfer konsep',
  },
  {
    value: 'STEAM / STEM Terintegrasi',
    label: 'STEAM / STEM Terintegrasi (Sains, Teknologi, Rekayasa, Seni, Matematika)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Ask (identifikasi masalah), 2) Imagine (ide solusi), 3) Plan (desain), 4) Create (purwarupa), 5) Improve (uji & perbaiki)',
    metodeRekomendasi: 'Eksperimen, perancangan karya sederhana, pengukuran, presentasi purwarupa',
  },
  {
    value: 'SOLE (Self-Organized Learning Environment)',
    label: 'SOLE (Self-Organized Learning Environment · Inkuiri Mandiri)',
    kategori: 'Pembelajaran Mendalam (2025–2027)',
    sintaks: '1) Big Question (pertanyaan pemantik terbuka), 2) Investigasi kelompok mandiri, 3) Review & berbagi temuan',
    metodeRekomendasi: 'Riset mini terbimbing, diskusi kelompok mandiri, presentasi temuan',
  },

  // 2. Masalah, Proyek & Inkuiri
  {
    value: 'Problem Based Learning (PBL)',
    label: 'Problem Based Learning (PBL · Berbasis Masalah)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Orientasi masalah, 2) Organisasi belajar, 3) Penyelidikan terbimbing, 4) Penyajian karya, 5) Analisis & evaluasi pemecahan masalah',
    metodeRekomendasi: 'Studi kasus, diskusi kelompok, penyelidikan, presentasi solusi',
  },
  {
    value: 'Project Based Learning (PjBL)',
    label: 'Project Based Learning (PjBL · Berbasis Proyek)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Pertanyaan mendasar, 2) Desain rencana proyek, 3) Penyusunan jadwal, 4) Monitoring kemajuan, 5) Uji hasil, 6) Evaluasi pengalaman',
    metodeRekomendasi: 'Perencanaan proyek, kolaborasi pembuatan produk, pameran karya, refleksi',
  },
  {
    value: 'Discovery Learning',
    label: 'Discovery Learning (Penemuan Terbimbing)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Stimulation, 2) Problem Statement, 3) Data Collection, 4) Data Processing, 5) Verification, 6) Generalization',
    metodeRekomendasi: 'Observasi, eksplorasi terbimbing, tanya jawab, penarikan kesimpulan',
  },
  {
    value: 'Inquiry Learning (Inkuiri Terbimbing)',
    label: 'Inquiry Learning (Inkuiri Terbimbing)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Orientasi topik, 2) Merumuskan masalah, 3) Mengajukan hipotesis, 4) Mengumpulkan data, 5) Menguji hipotesis, 6) Menyimpulkan',
    metodeRekomendasi: 'Pengamatan, percobaan sederhana, wawancara/eksplorasi, diskusi verifikasi',
  },
  {
    value: 'Design Thinking',
    label: 'Design Thinking (Empati hingga Purwarupa)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Empathize, 2) Define, 3) Ideate, 4) Prototype, 5) Test',
    metodeRekomendasi: 'Wawancara empati, curah gagasan, sketsa/model solusi, uji coba & umpan balik',
  },
  {
    value: 'Case Based Learning (Pembelajaran Berbasis Kasus)',
    label: 'Case Based Learning (Analisis Kasus Nyata)',
    kategori: 'Masalah, Proyek & Inkuiri',
    sintaks: '1) Paparan kasus autentik, 2) Identifikasi fakta & isu, 3) Analisis alternatif solusi, 4) Pengambilan keputusan & justifikasi',
    metodeRekomendasi: 'Bedah kasus kontekstual, debat terstruktur, diskusi kelompok kecil',
  },

  // 3. Kooperatif & Kolaboratif
  {
    value: 'Cooperative Learning — Think Pair Share (TPS)',
    label: 'Kooperatif — Think Pair Share (TPS)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Think (berpikir mandiri), 2) Pair (berdiskusi berpasangan), 3) Share (berbagi ke seluruh kelas)',
    metodeRekomendasi: 'Berpikir individual, diskusi berpasangan, berbagi lisan terstruktur',
  },
  {
    value: 'Cooperative Learning — Jigsaw',
    label: 'Kooperatif — Jigsaw (Kelompok Ahli)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Pembagian kelompok asal, 2) Diskusi kelompok ahli sub-materi, 3) Pengajaran teman sebaya di kelompok asal, 4) Evaluasi',
    metodeRekomendasi: 'Tutor sebaya, diskusi kelompok ahli, presentasi ringkas',
  },
  {
    value: 'Cooperative Learning — Numbered Heads Together (NHT)',
    label: 'Kooperatif — Numbered Heads Together (NHT)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Penomoran siswa, 2) Pengajuan pertanyaan, 3) Berpikir bersama (heads together), 4) Pemanggilan nomor & jawaban',
    metodeRekomendasi: 'Diskusi kelompok bernomor, kuis acak terbimbing, umpan balik kelas',
  },
  {
    value: 'Cooperative Learning — STAD (Student Teams Achievement Divisions)',
    label: 'Kooperatif — STAD (Tim Prestasi Siswa)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Penyajian kelas, 2) Belajar dalam tim heterogen, 3) Kuis individual, 4) Skor perkembangan & penghargaan tim',
    metodeRekomendasi: 'Latihan tim kolaboratif, kuis individu, penguatan positif tim',
  },
  {
    value: 'Cooperative Learning — Make a Match',
    label: 'Kooperatif — Make a Match (Mencari Pasangan Kartu)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Pembagian kartu soal/jawaban, 2) Pencarian pasangan secara aktif, 3) Presentasi & verifikasi pasangan, 4) Refleksi',
    metodeRekomendasi: 'Kartu berpasangan, permainan edukatif aktif, konfirmasi konsep',
  },
  {
    value: 'Cooperative Learning — Gallery Walk',
    label: 'Kooperatif — Gallery Walk (Kunjungan Galeri Karya)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Pembuatan poster/karya kelompok, 2) Penataan galeri, 3) Kunjungan & komentar antar-kelompok, 4) Klarifikasi bersama',
    metodeRekomendasi: 'Pajang karya, kunjungan kelompok, catatan umpan balik sejawat',
  },
  {
    value: 'Cooperative Learning — Snowball Throwing',
    label: 'Kooperatif — Snowball Throwing (Bola Pertanyaan)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Penjelasan materi inti, 2) Penulisan pertanyaan di kertas bola, 3) Lempar-jawab bergiliran, 4) Penguatan guru',
    metodeRekomendasi: 'Tanya jawab interaktif, permainan kelas aktif, umpan balik cepat',
  },
  {
    value: 'Role Playing / Sosiodrama (Bermain Peran)',
    label: 'Role Playing / Sosiodrama (Bermain Peran)',
    kategori: 'Kooperatif & Kolaboratif',
    sintaks: '1) Pemanasan & pengenalan situasi, 2) Pemilihan pemeran, 3) Penataan panggung, 4) Pemeranan adegan, 5) Diskusi & refleksi nilai',
    metodeRekomendasi: 'Simulasi peran, praktik adab/komunikasi nyata, refleksi kelas',
  },

  // 4. Kontekstual, Digital & Khas Madrasah
  {
    value: 'Contextual Teaching and Learning (CTL)',
    label: 'Contextual Teaching and Learning (CTL)',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Konstruktivisme, 2) Inkuiri, 3) Bertanya, 4) Masyarakat belajar, 5) Pemodelan, 6) Refleksi, 7) Penilaian autentik',
    metodeRekomendasi: 'Pengaitan kehidupan nyata, demonstrasi, kerja kelompok, penilaian autentik',
  },
  {
    value: 'TPACK (Technological Pedagogical Content Knowledge)',
    label: 'TPACK (Integrasi Teknologi, Pedagogi & Konten)',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Aktivasi konsep dengan media digital, 2) Eksplorasi konten berbantuan teknologi, 3) Kolaborasi & produksi digital, 4) Refleksi',
    metodeRekomendasi: 'Media interaktif, simulasi digital/AI bijak, kuis interaktif, diskusi',
  },
  {
    value: 'Flipped Classroom (Kelas Terbalik)',
    label: 'Flipped Classroom (Kelas Terbalik)',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Pra-kelas: eksplorasi bahan bacaan/video singkat di rumah, 2) Di kelas: pendalaman, praktik & diskusi terbimbing, 3) Evaluasi',
    metodeRekomendasi: 'Bacaan pra-pertemuan, latihan terbimbing di kelas, tanya jawab mendalam',
  },
  {
    value: 'Blended Learning (Bauran Tatap Muka & Digital)',
    label: 'Blended Learning (Pembelajaran Bauran)',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Sinkron tatap muka (penguatan konsep), 2) Eksplorasi bahan digital mandiri, 3) Praktik kolaboratif & umpan balik',
    metodeRekomendasi: 'Tatap muka interaktif, lembar aktivitas digital/cetak, umpan balik berjenjang',
  },
  {
    value: 'Gamification / Game Based Learning',
    label: 'Game Based Learning / Gamifikasi',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Pengenalan tantangan & aturan, 2) Misi permainan edukatif bertahap, 3) Poin/apresiasi & evaluasi, 4) Debriefing konsep',
    metodeRekomendasi: 'Permainan papan/kartu edukatif, tantangan berjenjang, kuis kelompok',
  },
  {
    value: 'Direct Instruction / Explicit Teaching (Demonstrasi & Latihan Terbimbing)',
    label: 'Direct Instruction / Demonstrasi & Praktik Terbimbing',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Orientasi tujuan, 2) Demonstrasi bertahap, 3) Latihan terstruktur, 4) Latihan terbimbing, 5) Latihan mandiri & umpan balik',
    metodeRekomendasi: 'Pemodelan langsung, demonstrasi langkah demi langkah, praktik terbimbing',
  },
  {
    value: "Talaqqi, Musyafahah & Drill Terbimbing (Khas Al-Qur'an Hadis & Bahasa Arab)",
    label: "Talaqqi, Musyafahah & Drill Terbimbing (Khas Al-Qur'an & B. Arab)",
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Talaqqi & contoh pelafalan guru (musyafahah), 2) Tiruan bertahap & koreksi makhraj/harakat, 3) Drill berpasangan, 4) Setoran & refleksi makna',
    metodeRekomendasi: 'Talaqqi, musyafahah, tikrar (pengulangan terukur), murojaah berpasangan',
  },
  {
    value: 'Uswah Hasanah & Pembiasaan Praktik Ibadah (Khas Akidah Akhlak & Fikih)',
    label: 'Uswah Hasanah & Praktik Ibadah Terbimbing (Khas Akidah & Fikih)',
    kategori: 'Kontekstual, Digital & Khas Madrasah',
    sintaks: '1) Keteladanan & kisah hikmah, 2) Demonstrasi tata cara ibadah/adab, 3) Simulasi & praktik terbimbing, 4) Pembiasaan harian & muhasabah',
    metodeRekomendasi: 'Keteladanan (uswah), demonstrasi praktik, simulasi ibadah, pembiasaan adab',
  },
];

export const LEARNING_MODEL_SELECT_GROUPS = [
  {
    label: 'Pembelajaran Mendalam (Deep Learning 2025–2027)',
    options: LEARNING_MODEL_CATALOG.filter((m) => m.kategori === 'Pembelajaran Mendalam (2025–2027)').map((m) => ({
      value: m.value,
      label: m.label,
    })),
  },
  {
    label: 'Berbasis Masalah, Proyek & Inkuiri',
    options: LEARNING_MODEL_CATALOG.filter((m) => m.kategori === 'Masalah, Proyek & Inkuiri').map((m) => ({
      value: m.value,
      label: m.label,
    })),
  },
  {
    label: 'Kooperatif & Kolaboratif',
    options: LEARNING_MODEL_CATALOG.filter((m) => m.kategori === 'Kooperatif & Kolaboratif').map((m) => ({
      value: m.value,
      label: m.label,
    })),
  },
  {
    label: 'Kontekstual, Digital & Kekhasan Madrasah',
    options: [
      ...LEARNING_MODEL_CATALOG.filter((m) => m.kategori === 'Kontekstual, Digital & Khas Madrasah').map((m) => ({
        value: m.value,
        label: m.label,
      })),
      { value: CUSTOM_OPTION_VALUE, label: 'Kustom (Ketik Model Pembelajaran Sendiri)...' },
    ],
  },
];

export function getLearningModelSpec(value?: string | null): LearningModelSpec | undefined {
  if (!value) return undefined;
  return LEARNING_MODEL_CATALOG.find((m) => m.value === value);
}

export const LEARNING_METHOD_PRESETS: Array<{ value: string; label: string }> = [
  {
    value: 'Eksplorasi kontekstual, diskusi kelompok, demonstrasi, dan refleksi terbimbing',
    label: 'Pembelajaran Mendalam (Eksplorasi, Diskusi, Demonstrasi & Refleksi)',
  },
  {
    value: 'Tanya jawab, diskusi kelompok, demonstrasi, dan latihan terbimbing',
    label: 'Aktif Klasikal (Tanya Jawab, Diskusi, Demonstrasi & Latihan)',
  },
  {
    value: 'Studi kasus, observasi lapangan mini, presentasi karya, dan umpan balik sejawat',
    label: 'Eksploratif & Presentasi (Studi Kasus, Observasi & Umpan Balik)',
  },
  {
    value: 'Talaqqi, musyafahah, tikrar terbimbing, dan setoran berpasangan',
    label: 'Praktik Al-Qur’an & Bahasa Arab (Talaqqi, Musyafahah & Tikrar)',
  },
  {
    value: 'Keteladanan (uswah), simulasi praktik ibadah, bermain peran, dan pembiasaan adab',
    label: 'Praktik Ibadah & Adab (Uswah, Simulasi & Pembiasaan)',
  },
  {
    value: 'Unplugged coding, pemetaan algoritma sederhana, permainan logika, dan diskusi etika digital',
    label: 'Koding & AI MI (Unplugged Coding, Logika & Etika Digital)',
  },
];

export const DOCUMENT_KINDS: DocumentKind[] = [
  'Kalender Pendidikan',
  'RPE',
  'CP',
  'TP',
  'ATP',
  'PROTA',
  'PROMES',
  'KKTP',
  'Modul Ajar',
  'Asesmen',
  'LKPD',
  'Bahan Ajar',
  'Administrasi Guru',
  'Absensi Siswa',
  'Laporan Hasil Belajar',
  'Rapor Siswa',
  'Bimbingan Konseling',
  'Bukti Kinerja dan PKB',
  'Jadwal Mengajar',
];

export const KEPEGAWAIAN_OPTIONS = [
  'PNS',
  'PPPK',
  'GTY (Guru Tetap Yayasan)',
  'GTT (Guru Tidak Tetap)',
  'Honorer Madrasah',
];

export const JABATAN_OPTIONS = [
  'Guru Kelas',
  'Guru Mata Pelajaran PAI',
  'Guru Mata Pelajaran PJOK',
  'Guru Bahasa Arab',
  'Guru Bahasa Inggris',
  'Wali Kelas',
  'Guru BK / Konselor MI',
  'Koordinator Kurikulum',
  'Kepala Madrasah',
];

export const DOCUMENT_STATUS_OPTIONS = [
  'Draft',
  'Dalam pemeriksaan',
  'Disetujui guru',
  'Final',
  'Arsip',
] as const;

export const TEMPLATE_DESIGN_STYLES = [
  { value: 'Formal', label: 'Formal (Resmi Kemenag / Klasik)' },
  { value: 'Minimalis', label: 'Minimalis (Bersih & Ringkas)' },
  { value: 'Modern', label: 'Modern (Tipografi Kontemporer)' },
  { value: 'Madrasah', label: 'Madrasah (Hijau Zamrud & Emas)' },
] as const;

export const TEMPLATE_CATEGORIES = [
  'Kalender Pendidikan',
  'RPE',
  'CP',
  'TP',
  'ATP',
  'PROTA',
  'PROMES',
  'KKTP',
  'Modul Ajar',
  'Asesmen',
  'Kisi-kisi',
  'Kartu Soal',
  'LKPD',
  'Bahan Ajar',
  'Jurnal Guru',
  'Absensi Siswa',
  'Laporan Hasil Belajar',
  'Rapor Siswa',
  'Bimbingan Konseling',
  'Bukti Kinerja dan PKB',
  'Jadwal Mengajar',
] as const;

export function getFaseByTingkat(tingkat: number): FaseType {
  if (tingkat <= 2) return 'A';
  if (tingkat <= 4) return 'B';
  return 'C';
}
