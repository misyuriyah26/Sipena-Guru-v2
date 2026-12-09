import type { TeachingModule } from '../types/database';

export type CurriculumProfileId =
  | 'kma_1503_2025'
  | 'kbc_6077_2025'
  | 'kma_450_2024'
  | 'kemendikdasmen_13_2025'
  | 'merdeka_12_2024'
  | 'kka_2025'
  | 'k13_transisi'
  | 'custom';

export interface CurriculumProfile {
  id: CurriculumProfileId;
  rawName: string;
  shortLabel: string;
  lembaga: 'Kemenag RI' | 'Kemendikdasmen RI' | 'Transisi' | 'Kustom';
  regulasi: string;
  isK13: boolean;
  isKemenag: boolean;
  isDinas: boolean;
  isDeepLearning: boolean;
  isKbc: boolean;
  isKka: boolean;
  profilDimensiLabel: string;
  systemRules: string;
  modulRules: string;
  asesmenRules: string;
  lkpdRules: string;
  bahanAjarRules: string;
}

export function resolveCurriculumProfile(kurikulum?: string | null): CurriculumProfile {
  const raw = (kurikulum ?? '').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('2013') || lower.includes('k-13') || lower.includes('k13')) {
    return {
      id: 'k13_transisi',
      rawName: raw || 'Kurikulum 2013 (K-13 Revisi Transisi)',
      shortLabel: 'Kurikulum 2013 (KI/KD & Pendekatan Saintifik 5M)',
      lembaga: 'Transisi',
      regulasi: 'Permendikbud No. 37/2018 & KMA No. 183/184 Tahun 2019',
      isK13: true,
      isKemenag: lower.includes('kma') || lower.includes('madrasah'),
      isDinas: !lower.includes('kma') && !lower.includes('madrasah'),
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: 'Penguatan Pendidikan Karakter (PPK) & Keterampilan Abad 21 (4C)',
      systemRules:
        'Kurikulum acuan adalah Kurikulum 2013 (K-13 Revisi). WAJIB gunakan terminologi resmi K-13: Kompetensi Inti (KI-1 Spiritual, KI-2 Sosial, KI-3 Pengetahuan, KI-4 Keterampilan), Kompetensi Dasar (KD), Indikator Pencapaian Kompetensi (IPK), Tujuan Pembelajaran format ABCD, pendekatan Saintifik 5M (Mengamati, Menanya, Mengumpulkan Informasi/Mencoba, Menalar/Mengasosiasi, Mengomunikasikan), serta KKM. DILARANG mencampur istilah CP, TP, ATP, KKTP, atau P5RA kecuali jika tercantum khusus pada input guru.',
      modulRules:
        '- Identitas modul mencantumkan RPP/Modul Ajar K-13, KI-1 s.d. KI-4, KD, dan alokasi JP (1 JP MI = 35 menit).\n' +
        '- Kompetensi awal memetakan KI-1 s.d. KI-4 dan pasangan KD pengetahuan (3.x) & keterampilan (4.x).\n' +
        '- Profil lulusan berisi nilai Penguatan Pendidikan Karakter (Religius, Nasionalis, Mandiri, Gotong Royong, Integritas) dan 4C.\n' +
        '- Tujuan pembelajaran memuat IPK dan rumusan tujuan berformat ABCD.\n' +
        '- Kegiatan Inti wajib mengintegrasikan langkah Saintifik 5M (Mengamati, Menanya, Mencoba, Menalar, Mengomunikasikan) sesuai sintaks model terpilih.\n' +
        '- Asesmen Awal/Formatif/Sumatif mencakup teknik Penilaian Sikap (KI-1/2), Pengetahuan (KI-3), dan Keterampilan (KI-4) beserta KKM.',
      asesmenRules:
        'Gunakan pemetaan Kompetensi Dasar (KD), Indikator Pencapaian Kompetensi (IPK), level kognitif (C1–C6), serta pedoman penskoran berbasis KKM untuk Pengetahuan (KI-3) dan Keterampilan (KI-4).',
      lkpdRules:
        'Susun LKPD berbasis K-13 dengan alur Saintifik 5M (Mengamati, Menanya, Mencoba, Menalar, Mengomunikasikan) dan penguatan karakter PPK.',
      bahanAjarRules:
        'Susun Bahan Ajar K-13 yang memuat uraian KD/IPK, materi faktual-konseptual-prosedural, penguatan nilai PPK, dan latihan berbasis HOTS.',
    };
  }

  if (lower.includes('kka') || lower.includes('koding') || lower.includes('artifisial')) {
    return {
      id: 'kka_2025',
      rawName: raw || 'Kurikulum Nasional + Koding & Kecerdasan Artifisial (KKA Fase C 2026/2027)',
      shortLabel: 'Kurikulum Nasional + Koding & AI (KKA)',
      lembaga: 'Kemendikdasmen RI',
      regulasi: 'Permendikdasmen No. 13/2025 & KMA No. 1503/2025 (Implementasi KKA)',
      isK13: false,
      isKemenag: lower.includes('kma') || lower.includes('madrasah'),
      isDinas: true,
      isDeepLearning: true,
      isKbc: false,
      isKka: true,
      profilDimensiLabel: '8 Dimensi Profil Lulusan & Literasi Digital / Berpikir Komputasional',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Nasional dengan penguatan Koding & Kecerdasan Artifisial (KKA) serta Pembelajaran Mendalam. Gunakan istilah CP, TP, ATP, KKTP. Wajib mengintegrasikan 8 Dimensi Profil Lulusan dan 4 pilar Berpikir Komputasional (Dekomposisi, Pengenalan Pola, Abstraksi, Algoritma) serta etika penggunaan AI ramah anak.',
      modulRules:
        '- Profil lulusan menggunakan 8 Dimensi Profil Lulusan (Keimanan & Ketakwaan, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi) plus kecakapan literasi digital/AI.\n' +
        '- Kegiatan Inti menggabungkan sintaks model terpilih dengan pengalaman Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi; Berkesadaran, Bermakna, Menggembirakan) dan aktivitas berpikir komputasional (unplugged/plugged) serta etika digital.\n' +
        '- Diferensiasi dibagi tegas menjadi Konten, Proses, dan Produk.\n' +
        '- Asesmen dan Lampiran memuat rubrik proyek/praktik logika dan rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      asesmenRules:
        'Sertakan soal penalaran logika, pemecahan masalah algoritmik, studi kasus etika digital/AI yang ramah anak, serta rubrik KKTP 4 kategori.',
      lkpdRules:
        'Rancang aktivitas unplugged coding/algoritma bertahap (Dekomposisi, Pola, Abstraksi, Langkah Algoritmik) dengan alur Memahami–Mengaplikasi–Merefleksi.',
      bahanAjarRules:
        'Sajikan penjelasan konsep komputasional/AI dengan analogi kehidupan sehari-hari anak MI, contoh langkah algoritmik, dan etika digital.',
    };
  }

  if (lower.includes('13/2025') || lower.includes('10/2025') || (lower.includes('pembelajaran mendalam') && lower.includes('nasional'))) {
    return {
      id: 'kemendikdasmen_13_2025',
      rawName: raw,
      shortLabel: 'Kemendikdasmen (Permendikdasmen 13/2025 & SKL 10/2025)',
      lembaga: 'Kemendikdasmen RI',
      regulasi: 'Permendikdasmen No. 10/2025 (SKL) & No. 13/2025',
      isK13: false,
      isKemenag: false,
      isDinas: true,
      isDeepLearning: true,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: '8 Dimensi Profil Lulusan (Permendikdasmen 10/2025)',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Nasional Pembelajaran Mendalam (Permendikdasmen No. 10/2025 & No. 13/2025). Gunakan struktur resmi CP, TP, ATP, KKTP. Terapkan kerangka Pembelajaran Mendalam: 3 Prinsip (Berkesadaran/Mindful, Bermakna/Meaningful, Menggembirakan/Joyful) dan 3 Pengalaman Belajar (Memahami, Mengaplikasi, Merefleksi), serta 8 Dimensi Profil Lulusan. Jangan menggunakan istilah KI/KD K-13.',
      modulRules:
        '- Identitas modul mencantumkan acuan Permendikdasmen No. 10/2025 & No. 13/2025.\n' +
        '- Komponen 4 (profil_lulusan) WAJIB memilih dimensi relevan dari 8 Dimensi Profil Lulusan (Keimanan & Ketakwaan terhadap Tuhan YME, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi).\n' +
        '- Kegiatan Inti tiap pertemuan WAJIB memuat sintaks model terpilih yang dipetakan eksplisit ke tahap Memahami, Mengaplikasi, dan Merefleksi dengan prinsip Berkesadaran, Bermakna, dan Menggembirakan.\n' +
        '- Diferensiasi diuraikan menjadi Konten, Proses, dan Produk; Asesmen mencakup Diagnostik/Awal, Formatif, Sumatif berbasis KKTP 4 kategori.',
      asesmenRules:
        'Susun butir soal yang mengukur penguasaan TP dengan penekanan pada pemahaman konseptual, aplikasi nyata, penalaran kritis (HOTS), serta rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      lkpdRules:
        'Susun LKPD dengan alur Pembelajaran Mendalam (Memahami konsep, Mengaplikasi dalam kasus nyata, Merefleksi pemahaman) yang selaras dengan sintaks model di Modul Ajar.',
      bahanAjarRules:
        'Susun Bahan Ajar yang membangun pemahaman konseptual mendalam, transfer pengetahuan ke situasi nyata, serta refleksi bermakna.',
    };
  }

  if (lower.includes('12/2024') || lower.includes('merdeka nasional')) {
    return {
      id: 'merdeka_12_2024',
      rawName: raw,
      shortLabel: 'Kurikulum Merdeka Nasional (Permendikbudristek 12/2024)',
      lembaga: 'Kemendikdasmen RI',
      regulasi: 'Permendikbudristek No. 12 Tahun 2024',
      isK13: false,
      isKemenag: false,
      isDinas: true,
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: '6 Dimensi Profil Pelajar Pancasila (P5)',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Merdeka Nasional (Permendikbudristek No. 12/2024). Gunakan struktur CP, TP, ATP, KKTP, pembelajaran berdiferensiasi (Konten, Proses, Produk), dan 6 Dimensi Profil Pelajar Pancasila (Beriman & Bertakwa kepada Tuhan YME serta Berakhlak Mulia, Berkebinekaan Global, Bergotong Royong, Mandiri, Bernalar Kritis, Kreatif). Jangan gunakan KI/KD K-13.',
      modulRules:
        '- Identitas modul merujuk Permendikbudristek No. 12/2024.\n' +
        '- Profil lulusan memuat dimensi relevan dari 6 Dimensi Profil Pelajar Pancasila (P5).\n' +
        '- Kegiatan Inti mengikuti sintaks model pembelajaran terpilih secara sistematis disertai pembelajaran berdiferensiasi (Konten, Proses, Produk).\n' +
        '- Asesmen merujuk pada ketercapaian TP dan KKTP (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      asesmenRules:
        'Selaraskan kisi-kisi dengan TP/KKTP Kurikulum Merdeka (Permendikbudristek 12/2024), lengkapi rubrik KKTP dan tindak lanjut berdiferensiasi.',
      lkpdRules:
        'Susun LKPD Kurikulum Merdeka yang memfasilitasi pembelajaran aktif, diferensiasi tugas individu/kelompok, dan penguatan Profil Pelajar Pancasila.',
      bahanAjarRules:
        'Susun Bahan Ajar Kurikulum Merdeka yang komunikatif, kontekstual, mendukung diferensiasi belajar, dan selaras dengan Profil Pelajar Pancasila.',
    };
  }

  if (lower.includes('450/2024') || (lower.includes('450') && lower.includes('madrasah'))) {
    return {
      id: 'kma_450_2024',
      rawName: raw,
      shortLabel: 'Kurikulum Merdeka Madrasah (KMA 450/2024)',
      lembaga: 'Kemenag RI',
      regulasi: 'KMA No. 450 Tahun 2024 tentang Pedoman Implementasi Kurikulum Madrasah',
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: 'Profil Pelajar Pancasila & Rahmatan lil Alamin (P5RA)',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Merdeka Madrasah (KMA No. 450/2024). Gunakan struktur resmi CP, TP, ATP, KKTP, Modul Ajar Madrasah, serta integrasi Profil Pelajar Pancasila dan Rahmatan lil Alamin (P5RA: Ta’addub, Qudwah, Muwathanah, Tawasuth, Tawazun, I’tidal, Musawah, Syura, Tasamuh, Tathawwur wa Ibtikar). Jangan gunakan KI/KD K-13.',
      modulRules:
        '- Identitas modul merujuk KMA No. 450/2024.\n' +
        '- Komponen 4 (profil_lulusan) WAJIB memadukan Dimensi Profil Pelajar Pancasila dan Nilai Rahmatan lil Alamin (P5RA).\n' +
        '- Kegiatan pembelajaran mengintegrasikan sintaks model terpilih, adab islami madrasah, dan diferensiasi Konten/Proses/Produk.\n' +
        '- Asesmen dan Lampiran memakai pendekatan KKTP Madrasah (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      asesmenRules:
        'Susun asesmen berstandar KMA 450/2024 yang mengukur TP/KKTP madrasah secara objektif dengan konteks kehidupan madrasah dan nilai P5RA.',
      lkpdRules:
        'Susun LKPD berstandar KMA 450/2024 dengan pembiasaan doa/adab, aktivitas kontekstual madrasah, dan refleksi nilai P5RA.',
      bahanAjarRules:
        'Susun Bahan Ajar MI berstandar KMA 450/2024 dengan nilai keislaman moderat (P5RA) dan bahasa ramah anak MI.',
    };
  }

  if (lower.includes('6077') || (lower.includes('berbasis cinta') && !lower.includes('1503'))) {
    return {
      id: 'kbc_6077_2025',
      rawName: raw,
      shortLabel: 'Kurikulum Berbasis Cinta (KBC · Kepdirjen Pendis 6077/2025)',
      lembaga: 'Kemenag RI',
      regulasi: 'Kepdirjen Pendis No. 6077/2025 & KMA No. 1503/2025',
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: true,
      isKbc: true,
      isKka: false,
      profilDimensiLabel: 'Panca Cinta (KBC) & P5RA',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Berbasis Cinta (KBC) Madrasah (Kepdirjen Pendis No. 6077/2025). Gunakan struktur CP, TP, ATP, KKTP. Wajib menjiwai Panca Cinta (1. Cinta Allah & Rasul-Nya, 2. Cinta Ilmu, 3. Cinta Sesama, 4. Cinta Lingkungan, 5. Cinta Tanah Air), pendekatan empati, anti-perundungan, dan kasih sayang guru-siswa.',
      modulRules:
        '- Identitas modul merujuk Kepdirjen Pendis No. 6077/2025 (Kurikulum Berbasis Cinta).\n' +
        '- Komponen 4 (profil_lulusan) WAJIB mencantumkan butir Panca Cinta KBC yang relevan bersama nilai P5RA.\n' +
        '- Pemahaman bermakna, kegiatan pendahuluan-inti-penutup, dan refleksi WAJIB menampakkan suasana belajar penuh cinta, empati, adab, bebas perundungan, serta pengalaman Memahami–Mengaplikasi–Merefleksi.\n' +
        '- Diferensiasi menghargai keunikan tiap anak sebagai amanah (Konten, Proses, Produk).',
      asesmenRules:
        'Susun asesmen ramah anak (tanpa tekanan psikologis berlebih), mengukur TP secara autentik, dan menyertakan rubrik observasi empati/Panca Cinta & KKTP.',
      lkpdRules:
        'Susun LKPD Kurikulum Berbasis Cinta yang mendorong kerja sama penuh empati, kepedulian sesama/lingkungan, dan refleksi hati.',
      bahanAjarRules:
        'Susun Bahan Ajar KBC dengan narasi hangat, kisah teladan penuh kasih sayang, dan keterkaitan dengan Panca Cinta.',
    };
  }

  if (
    !raw ||
    lower.includes('1503') ||
    (lower.includes('madrasah') && (lower.includes('kbc') || lower.includes('deep learning') || lower.includes('2026')))
  ) {
    return {
      id: 'kma_1503_2025',
      rawName: raw || 'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
      shortLabel: 'Kemenag Terbaru — KMA 1503/2025 (Deep Learning & KBC)',
      lembaga: 'Kemenag RI',
      regulasi: 'KMA No. 1503/2025 (Penyempurnaan KMA 450/2024) & Kepdirjen Pendis No. 6077/2025',
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: true,
      isKbc: true,
      isKka: false,
      profilDimensiLabel: '8 Dimensi Profil Lulusan, P5RA & Panca Cinta (KBC)',
      systemRules:
        'Kurikulum acuan adalah Kurikulum Madrasah Terbaru (KMA No. 1503/2025 & Kepdirjen Pendis No. 6077/2025). Gunakan struktur CP, TP, ATP, KKTP (DILARANG memakai KI/KD K-13). Wajib memadukan: (1) Kerangka Pembelajaran Mendalam (Prinsip: Berkesadaran, Bermakna, Menggembirakan; Pengalaman Belajar: Memahami, Mengaplikasi, Merefleksi), (2) Panca Cinta KBC (Cinta Allah & Rasul, Ilmu, Sesama, Lingkungan, Tanah Air), dan (3) 8 Dimensi Profil Lulusan / P5RA.',
      modulRules:
        '- Identitas modul merujuk KMA No. 1503/2025 & Kepdirjen Pendis No. 6077/2025.\n' +
        '- Komponen 4 (profil_lulusan) WAJIB memadukan 8 Dimensi Profil Lulusan, nilai Rahmatan lil Alamin (P5RA), dan Panca Cinta KBC yang paling relevan.\n' +
        '- Komponen 13 (kegiatan_pembelajaran.inti) tiap pertemuan WAJIB mengikuti sintaks model terpilih yang terstruktur jelas ke dalam 3 tahap Pembelajaran Mendalam: Memahami (Berkesadaran/Bermakna), Mengaplikasi (Bermakna/Kontekstual), dan Merefleksi (Menggembirakan/Panca Cinta).\n' +
        '- Komponen 14 (diferensiasi) wajib dibagi menjadi 1. Diferensiasi Konten, 2. Diferensiasi Proses, 3. Diferensiasi Produk.\n' +
        '- Asesmen Awal, Formatif, Sumatif, dan Lampiran memakai rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      asesmenRules:
        'Susun Asesmen berstandar KMA 1503/2025: kisi-kisi terikat ke kode TP, soal kontekstual madrasah bernilai Panca Cinta & penalaran mendalam (termasuk HOTS bila diminta), serta rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
      lkpdRules:
        'Susun LKPD berstandar KMA 1503/2025: alur langkah kegiatan memandu siswa Memahami–Mengaplikasi–Merefleksi, memuat aktivitas berdiferensiasi, adab islami, dan refleksi Panca Cinta.',
      bahanAjarRules:
        'Susun Bahan Ajar MI berstandar KMA 1503/2025: konsep mendalam namun bahasa ramah anak MI, contoh nyata kehidupan madrasah, penguatan Panca Cinta KBC, dan latihan bertahap.',
    };
  }

  // Fallback for user-entered custom curriculum name
  return {
    id: 'custom',
    rawName: raw,
    shortLabel: raw,
    lembaga: 'Kustom',
    regulasi: raw,
    isK13: false,
    isKemenag: lower.includes('madrasah') || lower.includes('islam') || lower.includes('yayasan'),
    isDinas: !lower.includes('madrasah'),
    isDeepLearning: lower.includes('mendalam') || lower.includes('deep'),
    isKbc: lower.includes('cinta') || lower.includes('kbc'),
    isKka: lower.includes('koding') || lower.includes('ai'),
    profilDimensiLabel: `Profil Lulusan & Karakter sesuai "${raw}"`,
    systemRules: `Kurikulum acuan yang dipilih guru adalah "${raw}". Seluruh istilah, struktur kompetensi, kegiatan pembelajaran, karakter/profil lulusan, dan sistem penilaian WAJIB konsisten mengikuti ketentuan "${raw}".`,
    modulRules:
      `- Identitas modul dan daftar pustaka wajib mencantumkan acuan "${raw}".\n` +
      '- Susun seluruh 25 komponen secara resmi, sistematis, dan konsisten dengan sintaks model pembelajaran serta ketentuan kurikulum tersebut.',
    asesmenRules: `Pastikan kisi-kisi, soal, kunci jawaban, dan rubrik penilaian konsisten dengan ketentuan "${raw}".`,
    lkpdRules: `Pastikan langkah kegiatan dan refleksi pada LKPD konsisten dengan ketentuan "${raw}".`,
    bahanAjarRules: `Pastikan kedalaman materi, contoh, dan latihan soal pada Bahan Ajar konsisten dengan ketentuan "${raw}".`,
  };
}

export function buildModuleUpstreamSummary(
  mod: TeachingModule,
  target: 'asesmen' | 'lkpd' | 'bahan_ajar',
  options?: { jenisAsesmen?: 'Diagnostik' | 'Formatif' | 'Sumatif' }
): string {
  const meetingsSummary = Array.isArray(mod.kegiatan_pembelajaran)
    ? mod.kegiatan_pembelajaran
        .slice(0, 10)
        .map(
          (k) =>
            `  - Pertemuan ${k.pertemuan_ke}: ${k.topik}${
              target === 'lkpd' && k.inti
                ? `\n    Inti Kegiatan: ${k.inti.slice(0, 450)}`
                : ''
            }`
        )
        .join('\n')
    : '';

  const glossarySummary = Array.isArray(mod.glosarium)
    ? mod.glosarium
        .slice(0, 12)
        .map((g) => `${g.istilah}: ${g.arti}`)
        .join('; ')
    : '';

  const lines: string[] = [
    `MODUL AJAR INDUK RESMI (WAJIB SINKRON 100%): ${mod.judul}`,
    `Kurikulum Acuan Modul: ${mod.kurikulum || 'Mengikuti konteks aktif'}`,
    `Fase / Semester: Fase ${mod.fase} · Semester ${mod.semester || 'Ganjil'} · ${mod.alokasi_waktu_jp ?? 2} JP (${mod.jumlah_pertemuan ?? (mod.kegiatan_pembelajaran?.length || 1)} Pertemuan)`,
    `Model Pembelajaran: ${mod.model_pembelajaran || '-'}`,
    `Metode Pembelajaran: ${mod.metode_pembelajaran || '-'}`,
    mod.profil_lulusan?.length
      ? `Profil Lulusan / Nilai Karakter Modul:\n- ${mod.profil_lulusan.join('\n- ')}`
      : '',
    `Tujuan Pembelajaran Modul (WAJIB DIPERTAHANKAN KODE & RUMUSANNYA):\n${mod.tujuan_pembelajaran || '-'}`,
    mod.pemahaman_bermakna ? `Pemahaman Bermakna:\n${mod.pemahaman_bermakna}` : '',
    meetingsSummary ? `Rincian Pertemuan Modul:\n${meetingsSummary}` : '',
  ];

  if (target === 'asesmen') {
    const jenis = options?.jenisAsesmen || 'Formatif';
    lines.push(
      `Jenis Asesmen Target: ${jenis}`,
      mod.kompetensi_awal ? `Kompetensi Awal (Acuan Diagnostik):\n${mod.kompetensi_awal}` : '',
      mod.asesmen_awal && jenis === 'Diagnostik'
        ? `Rancangan Asesmen Awal di Modul:\n${mod.asesmen_awal}`
        : '',
      mod.asesmen_formatif && (jenis === 'Formatif' || jenis === 'Diagnostik')
        ? `Rancangan Asesmen Formatif di Modul:\n${mod.asesmen_formatif}`
        : '',
      mod.asesmen_sumatif && jenis === 'Sumatif'
        ? `Rancangan Asesmen Sumatif di Modul:\n${mod.asesmen_sumatif}`
        : '',
      mod.diferensiasi ? `Catatan Diferensiasi Modul:\n${mod.diferensiasi.slice(0, 1000)}` : '',
      mod.lampiran ? `Rubrik / Lampiran Modul:\n${mod.lampiran.slice(0, 1500)}` : '',
      mod.bahan_bacaan ? `Materi / Bahan Bacaan Modul:\n${mod.bahan_bacaan.slice(0, 3500)}` : '',
      glossarySummary ? `Istilah Kunci (Glosarium): ${glossarySummary}` : '',
      'INSTRUKSI SINKRONISASI ASESMEN: Seluruh kisi-kisi dan butir soal WAJIB mengacu langsung pada kode TP dan materi di atas, selaras dengan kurikulum modul, dan tidak keluar dari cakupan materi modul.'
    );
  } else if (target === 'lkpd') {
    lines.push(
      mod.sarana_prasarana ? `Sarana & Prasarana (Acuan Alat & Bahan LKPD):\n${mod.sarana_prasarana}` : '',
      mod.pertanyaan_pemantik?.length
        ? `Pertanyaan Pemantik Modul:\n- ${mod.pertanyaan_pemantik.join('\n- ')}`
        : '',
      mod.diferensiasi ? `Diferensiasi Pembelajaran Modul:\n${mod.diferensiasi.slice(0, 1200)}` : '',
      mod.lkpd_ringkas ? `Draf LKPD Ringkas dalam Modul (kembangkan menjadi LKPD 12 komponen lengkap):\n${mod.lkpd_ringkas.slice(0, 3000)}` : '',
      mod.bahan_bacaan ? `Ringkasan Bahan Bacaan Modul:\n${mod.bahan_bacaan.slice(0, 2500)}` : '',
      mod.refleksi_peserta_didik ? `Refleksi Peserta Didik di Modul:\n${mod.refleksi_peserta_didik}` : '',
      'INSTRUKSI SINKRONISASI LKPD: Tujuan pembelajaran, alat/bahan, langkah kegiatan, aktivitas individu & kelompok, pertanyaan panduan, dan refleksi WAJIB selaras 100% dengan sintaks model pembelajaran dan skenario pertemuan pada Modul Ajar di atas.'
    );
  } else {
    lines.push(
      mod.kompetensi_awal ? `Kompetensi Awal Siswa:\n${mod.kompetensi_awal}` : '',
      mod.pertanyaan_pemantik?.length
        ? `Pertanyaan Pemantik Modul:\n- ${mod.pertanyaan_pemantik.join('\n- ')}`
        : '',
      mod.bahan_bacaan ? `Bahan Bacaan Dasar dalam Modul (perdalam & lengkapi menjadi Bahan Ajar utuh):\n${mod.bahan_bacaan.slice(0, 4000)}` : '',
      mod.asesmen_formatif ? `Target Penguasaan Formatif Modul:\n${mod.asesmen_formatif}` : '',
      mod.pengayaan_remedial ? `Pengayaan & Remedial Modul:\n${mod.pengayaan_remedial.slice(0, 1000)}` : '',
      glossarySummary ? `Glosarium Modul (pertahankan & lengkapi): ${glossarySummary}` : '',
      mod.daftar_pustaka?.length ? `Daftar Pustaka Modul:\n- ${mod.daftar_pustaka.join('\n- ')}` : '',
      'INSTRUKSI SINKRONISASI BAHAN AJAR: Pastikan seluruh topik pertemuan dan TP pada Modul Ajar terjelaskan tuntas dalam penjelasan_konsep, contoh penerapan sesuai karakter kurikulum modul, dan latihan soal menguji TP yang sama.'
    );
  }

  return lines.filter(Boolean).join('\n\n');
}
