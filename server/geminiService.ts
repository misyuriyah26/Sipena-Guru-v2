import { ThinkingLevel, Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { resolveCurriculumProfile } from '../src/utils/curriculumProfiles.ts';
import {
  executePlainConnectionTest,
  executeStructuredPrompt,
  formatUniversalAiError,
  resolveUserAiConfig,
} from './aiGateway.ts';
import type { GeminiKeyMode } from '../src/utils/aiProviders.ts';

export const ALLOWED_FREE_MODELS = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
] as const;
export type AllowedModelName = string;

export type DepthLevel = 'Ringkas' | 'Standar' | 'Lengkap';

export interface LearningContextPayload {
  madrasah?: string;
  guru?: string;
  tahunPelajaran?: string;
  semester?: string;
  kelas?: string;
  fase?: string;
  mapel?: string;
  materi?: string;
  alokasiWaktuJp?: number;
  jumlahPertemuan?: number;
  karakteristikSiswa?: string;
  kurikulum?: string;
  referensiCp?: string;
  tujuanPembelajaran?: string;
  modelPembelajaran?: string;
  metodePembelajaran?: string;
  catatanTambahan?: string;
  sourceContentText?: string;
  referenceTexts?: Array<{ title: string; summary?: string; excerpt: string }>;
}

const DEFAULT_TIMEOUT_MS = 150_000;

function resolveThinkingConfig(
  model: string,
  depth: DepthLevel = 'Standar',
  preferFast = false
): { thinkingLevel: ThinkingLevel } | undefined {
  const lower = model.toLowerCase();
  if (!lower.includes('gemini-4') && !lower.includes('gemini-3')) {
    return undefined;
  }
  if (preferFast || depth !== 'Lengkap') {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return { thinkingLevel: ThinkingLevel.MEDIUM };
}

async function withTimeout<T>(
  fn: (abortSignal: AbortSignal) => Promise<T>,
  ms: number
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Batas waktu tunggu permintaan AI terlampaui (timeout).');
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callWithRetry<T>(
  fn: (ctx: { abortSignal: AbortSignal; timeoutMs: number }) => Promise<T>,
  retries = 1,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  providerLabel = 'AI'
): Promise<T> {
  let lastErr: unknown;
  const overallStarted = Date.now();
  for (let attempt = 0; attempt <= retries; attempt++) {
    const remainingBudgetMs = timeoutMs - (Date.now() - overallStarted);
    if (remainingBudgetMs < 5_000) {
      break;
    }
    try {
      return await withTimeout(
        (abortSignal) => fn({ abortSignal, timeoutMs: remainingBudgetMs }),
        remainingBudgetMs
      );
    } catch (err) {
      lastErr = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const retryable =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('unavailable') ||
        msg.includes('network') ||
        msg.includes('econnreset');

      const enoughTimeLeft = Date.now() - overallStarted < timeoutMs * 0.55;
      if (!retryable || attempt === retries || !enoughTimeLeft) {
        throw formatUniversalAiError(err, providerLabel);
      }
      const backoffMs = 800 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
  throw formatUniversalAiError(lastErr, providerLabel);
}

function depthInstruction(depth: DepthLevel = 'Standar'): string {
  if (depth === 'Ringkas') {
    return 'Kedalaman output: RINGKAS. Tulis padat, langsung ke inti, poin-poin esensial siap pakai tanpa bertele-tele.';
  }
  if (depth === 'Lengkap') {
    return 'Kedalaman output: LENGKAP & MENDALAM. Berikan uraian komprehensif, contoh konkret kelas MI, langkah pedagogis terperinci, dan variasi diferensiasi yang kaya.';
  }
  return 'Kedalaman output: STANDAR PROFESIONAL. Seimbang antara kejelasan struktur administrasi MI dan kepraktisan penerapan di kelas.';
}

type DocumentScope = 'annual' | 'semester' | 'unit';

function getDocumentScope(
  jenisDokumen: string,
  options?: { semesterCakupan?: '1 Tahun' | 'Ganjil' | 'Genap'; targetRpeSemester?: '1 Tahun' | 'Ganjil' | 'Genap' }
): DocumentScope {
  if (jenisDokumen === 'Kalender Pendidikan') {
    return options?.semesterCakupan === 'Ganjil' || options?.semesterCakupan === 'Genap'
      ? 'semester'
      : 'annual';
  }
  if (jenisDokumen === 'RPE') {
    return options?.targetRpeSemester === '1 Tahun' ? 'annual' : 'semester';
  }
  if (['CP', 'TP', 'ATP', 'PROTA', 'KKTP'].includes(jenisDokumen)) return 'annual';
  if (jenisDokumen === 'PROMES') return 'semester';
  return 'unit';
}

function buildContextPromptBlock(
  ctx: LearningContextPayload,
  scope: DocumentScope = 'unit',
  unitMeta?: { targetPertemuan?: number; selectedTpCodes?: string[] }
): string {
  const kurikulumText =
    ctx.kurikulum ||
    'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)';
  const modelText =
    ctx.modelPembelajaran ||
    'Pembelajaran Mendalam (Deep Learning: Memahami – Mengaplikasi – Merefleksi)';
  const metodeText =
    ctx.metodePembelajaran ||
    'Eksplorasi kontekstual, diskusi kelompok, demonstrasi, dan refleksi terbimbing';

  const effectivePertemuan = unitMeta?.targetPertemuan ?? ctx.jumlahPertemuan ?? 1;
  const selectedCodes = (unitMeta?.selectedTpCodes ?? []).filter((c) => c.trim().length > 0);

  const semesterLine =
    scope === 'annual'
      ? 'Cakupan Waktu Dokumen: 1 TAHUN PELAJARAN PENUH (WAJIB mencakup Semester Ganjil DAN Semester Genap secara lengkap dan proporsional)'
      : `Semester Target: Semester ${ctx.semester || 'Ganjil'}`;

  const timeLines =
    scope === 'annual'
      ? [
          'Cakupan Materi Dokumen: Seluruh elemen & bab esensial dalam 1 tahun pelajaran (kecuali jika pada Konteks/TP Induk tertulis khusus 1 bab saja). Abaikan batasan "2 JP / 1 pertemuan" karena ini adalah dokumen perencanaan TAHUNAN.',
          `Materi Fokus Tambahan (opsional): ${ctx.materi || 'Seluruh materi pokok 1 tahun pelajaran (Semester Ganjil & Semester Genap)'}`,
        ]
      : scope === 'semester'
      ? [
          `Cakupan Materi Semester ${ctx.semester || 'Ganjil'}: ${ctx.materi || `Seluruh bab/topik pada Semester ${ctx.semester || 'Ganjil'}`}`,
          `Rentang Bulan Wajib: ${ctx.semester === 'Genap' ? 'Januari, Februari, Maret, April, Mei, Juni' : 'Juli, Agustus, September, Oktober, November, Desember'}`,
        ]
      : [
          `Materi / Bab: ${ctx.materi || '-'}`,
          `Alokasi Waktu: ${ctx.alokasiWaktuJp ?? 2} JP`,
          `Jumlah Pertemuan: ${effectivePertemuan} pertemuan`,
        ];

  const lines: string[] = [
    `Madrasah / Sekolah: ${ctx.madrasah || 'Madrasah Ibtidaiyah'}`,
    `Guru Penyusun: ${ctx.guru || 'Guru MI'}`,
    `Tahun Pelajaran: ${ctx.tahunPelajaran || '2026/2027'}`,
    semesterLine,
    `Kelas: ${ctx.kelas || '-'}`,
    `Fase: ${ctx.fase || 'B'}`,
    `Mata Pelajaran: ${ctx.mapel || '-'}`,
    ...timeLines,
    `Kurikulum Acuan: ${kurikulumText}`,
    `Karakteristik Peserta Didik: ${ctx.karakteristikSiswa || 'Peserta didik MI dengan gaya belajar visual, auditori, dan kinestetik yang beragam.'}`,
    `Model Pembelajaran Terpilih: ${modelText}`,
    `Metode Pembelajaran: ${metodeText}`,
    scope === 'unit'
      ? `INSTRUKSI SINTAKS MODEL & PERTEMUAN: Susun kegiatan inti secara eksplisit mengikuti tahapan sintaks pedagogis dari model "${modelText}" dengan metode "${metodeText}". Jika menyusun Modul Ajar, jumlah elemen array kegiatan_pembelajaran HARUS tepat ${effectivePertemuan} pertemuan dengan topik berurutan.`
      : `INSTRUKSI KESINAMBUNGAN & SINTAKS MODEL: Selaraskan kompetensi dengan model "${modelText}" dan metode "${metodeText}" serta jaga kesesuaian 100% dengan dokumen sumber induk.`,
  ];

  if (scope === 'unit' && selectedCodes.length > 0) {
    lines.push(
      `ATURAN MUTLAK KESESUAIAN TP & ATP (${selectedCodes.length} BUTIR TP TERPILIH):\n` +
        `- Kode TP wajib yang menjadi acuan modul ini: ${selectedCodes.join(', ')}.\n` +
        `- Komponen 9 (tujuan_pembelajaran) WAJIB menuliskan SELURUH ${selectedCodes.length} butir TP tersebut lengkap dengan kode TP masing-masing (format bernomor 1. [KODE_TP] ... s.d. ${selectedCodes.length}. [...]) secara konsisten dengan dokumen sumber TP/ATP. DILARANG memangkas, melewatkan, atau menambah kode TP di luar daftar ini.\n` +
        `- Komponen 13 (kegiatan_pembelajaran) WAJIB berisi TEPAT ${effectivePertemuan} pertemuan berurutan (pertemuan_ke: 1..${effectivePertemuan}), dan setiap field "topik" harus menuliskan kode TP yang dibelajarkan pada pertemuan tersebut.`
    );
  }

  if (ctx.referensiCp) lines.push(`Referensi CP:\n${ctx.referensiCp}`);
  if (ctx.tujuanPembelajaran) lines.push(`Tujuan Pembelajaran Acuan:\n${ctx.tujuanPembelajaran}`);
  if (ctx.catatanTambahan) lines.push(`Catatan Tambahan Guru:\n${ctx.catatanTambahan}`);
  if (ctx.sourceContentText) {
    lines.push(
      `\n=== DOKUMEN SUMBER / INDUK TERKAIT (WAJIB MENJADI ACUAN UTAMA & JAGA KESINAMBUNGAN 100%) ===\n${ctx.sourceContentText.slice(0, 12000)}`
    );
  }
  if (ctx.referenceTexts && ctx.referenceTexts.length > 0) {
    lines.push('\nDokumen Referensi Terunggah:');
    ctx.referenceTexts.slice(0, 5).forEach((ref, idx) => {
      lines.push(
        `[Referensi ${idx + 1}: ${ref.title}]\n${ref.summary ? `Ringkasan: ${ref.summary.slice(0, 1200)}\n` : ''}Kutipan:\n${ref.excerpt.slice(0, 2500)}`
      );
    });
  }

  return lines.join('\n');
}

function buildMiSystemInstruction(kurikulum?: string, fase?: string): string {
  const profile = resolveCurriculumProfile(kurikulum);

  const faseGuide =
    fase === 'A'
      ? 'Peserta didik Fase A (Kelas 1–2 SD/MI, usia 7–8 tahun): gunakan bahasa Indonesia sangat sederhana, konkret, menyenangkan, instruksi singkat, bertahap, serta dekat dengan keseharian anak.'
      : fase === 'C'
      ? 'Peserta didik Fase C (Kelas 5–6 SD/MI, usia 11–12 tahun): gunakan bahasa komunikatif, latih penalaran kritis, analisis kontekstual, kolaborasi, serta pengaitan nilai karakter/keislaman dengan kehidupan nyata.'
      : 'Peserta didik Fase B (Kelas 3–4 SD/MI, usia 9–10 tahun): gunakan bahasa jelas, kontekstual, eksploratif, dan mendorong kerja sama serta pemahaman bermakna.';

  const persona =
    profile.isDinas && !profile.isKemenag
      ? 'Anda adalah Pakar Teknologi Kurikulum dan Guru Senior SD/MI sesuai standar Kemendikdasmen RI.'
      : 'Anda adalah Pakar Teknologi Kurikulum dan Guru Senior Madrasah Ibtidaiyah (MI) sesuai standar Kementerian Agama RI.';

  return [
    persona,
    `Regulasi / Acuan Resmi Aktif: ${profile.rawName} (${profile.regulasi}).`,
    'Seluruh output wajib berbahasa Indonesia yang baku, pedagogis, terstruktur profesional, berkarakter mulia, dan siap dicetak sebagai perangkat ajar resmi guru.',
    'ATURAN FORMAT BERSIH: Tulis narasi siap cetak tanpa sintaks Markdown mentah. DILARANG memakai tanda **bintang ganda**, ### heading, atau blok kode ``` di dalam nilai string JSON. Gunakan penomoran 1., 2., 3. atau baris baru yang terstruktur.',
    faseGuide,
    profile.systemRules,
    'Jika menyusun mata pelajaran PAI & Bahasa Arab (Al-Quran Hadis, Akidah Akhlak, Fikih, SKI, Bahasa Arab), sertakan nilai-nilai keislaman dan adab yang autentik dan ramah anak MI.',
    'Pastikan seluruh bagian saling konsisten antara acuan kurikulum, tujuan pembelajaran, materi, sintaks model pembelajaran, kegiatan inti, dan asesmen.',
  ].join(' ');
}

function cleanMarkdownText(str: string): string {
  return str
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/__([^_\n]+)__/g, '$1')
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/```/g, '')
    .trim();
}

function sanitizeStructuredStrings<T>(val: T): T {
  if (typeof strOrVal(val) === 'string') {
    return cleanMarkdownText(val as unknown as string) as unknown as T;
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeStructuredStrings(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = sanitizeStructuredStrings(v);
    }
    return out as T;
  }
  return val;
}

function strOrVal(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function parseJsonSafe<T>(rawText: string | undefined, validator: z.ZodType<T>, contextLabel: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`AI mengembalikan respons kosong saat menyusun ${contextLabel}.`);
  }
  let parsed: unknown;
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        throw new Error(`Format JSON hasil AI untuk ${contextLabel} tidak valid. Silakan coba generate ulang.`);
      }
    } else {
      throw new Error(`Format JSON hasil AI untuk ${contextLabel} tidak valid. Silakan coba generate ulang.`);
    }
  }

  const result = validator.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new Error(
      `Validasi struktur ${contextLabel} gagal (${firstIssue?.path.join('.') || 'root'}: ${firstIssue?.message || 'struktur tidak sesuai'}).`
    );
  }
  return result.data;
}

// ---------------------------------------------------------------------------
// Zod Validators & Gemini ResponseSchemas for Each Document Kind
// ---------------------------------------------------------------------------
const cpOutputZod = z.object({
  judul: z.string().min(3),
  ringkasan_cp: z.string().min(5),
  elemen_cp: z
    .array(
      z.object({
        elemen: z.string().min(2),
        capaian: z.string().min(5),
      })
    )
    .min(1),
});

const tpOutputZod = z.object({
  judul: z.string().min(3),
  materi_pokok: z.string().min(2),
  items: z
    .array(
      z.object({
        kode_tp: z.string().min(1),
        materi: z.string().min(2),
        tujuan: z.string().min(5),
        kata_kerja_operasional: z.string().min(2),
        indikator: z.string().min(3),
        estimasi_jp: z.number().min(0).max(200).transform((n) => Math.round(n)),
      })
    )
    .min(1),
});

const atpOutputZod = z.object({
  judul: z.string().min(3),
  total_jp: z.number().min(0).transform((n) => Math.round(n)),
  catatan_alur: z.string(),
  items: z
    .array(
      z.object({
        urutan: z.number().min(0).transform((n) => Math.max(1, Math.round(n))),
        kode_tp: z.string().min(1),
        tujuan: z.string().min(5),
        materi: z.string().min(2),
        semester: z.enum(['Ganjil', 'Genap']),
        alokasi_jp: z.number().min(0).max(200).transform((n) => Math.round(n)),
        prasyarat: z.string(),
        profil_lulusan: z.string(),
      })
    )
    .min(1),
});

const protaOutputZod = z.object({
  judul: z.string().min(3),
  total_jp_tahunan: z.number().min(0).transform((n) => Math.round(n)),
  rows: z
    .array(
      z.object({
        semester: z.enum(['Ganjil', 'Genap']),
        no: z.number().min(0).transform((n) => Math.max(1, Math.round(n))),
        materi_pokok: z.string().min(2),
        tujuan_pembelajaran: z.string().min(5),
        alokasi_jp: z.number().min(0).max(200).transform((n) => Math.round(n)),
        keterangan: z.string(),
      })
    )
    .min(1),
});

const promesOutputZod = z.object({
  judul: z.string().min(3),
  hari_efektif: z.number().min(1).transform((n) => Math.max(1, Math.round(n))),
  total_jp: z.number().min(0).transform((n) => Math.round(n)),
  rows: z
    .array(
      z.object({
        no: z.number().min(0).transform((n) => Math.max(1, Math.round(n))),
        materi_pokok: z.string().min(2),
        tujuan_pembelajaran: z.string().min(5),
        alokasi_jp: z.number().min(0).max(200).transform((n) => Math.round(n)),
        bulan: z.string().min(1),
        minggu_efektif: z.string().min(1),
      })
    )
    .min(1),
});

const kktpOutputZod = z.object({
  judul: z.string().min(3),
  rows: z
    .array(
      z.object({
        kode_tp: z.string().min(1),
        tujuan_pembelajaran: z.string().min(5),
        indikator_ketercapaian: z.string().min(3),
        bukti_asesmen: z.string().min(3),
        deskripsi_kriteria: z.string().min(5),
        kategori_belum_muncul: z.string(),
        kategori_mulai_muncul: z.string(),
        kategori_cakap: z.string(),
        kategori_mahir: z.string(),
      })
    )
    .min(1),
});

const kaldikOutputZod = z.object({
  judul: z.string().min(3),
  total_hari_efektif_ganjil: z.number().min(0).transform((n) => Math.round(n)),
  total_hari_efektif_genap: z.number().min(0).transform((n) => Math.round(n)),
  total_pekan_efektif_ganjil: z.number().min(0).transform((n) => Math.round(n)),
  total_pekan_efektif_genap: z.number().min(0).transform((n) => Math.round(n)),
  rekap_bulanan: z
    .array(
      z.object({
        semester: z.enum(['Ganjil', 'Genap']),
        bulan: z.string().min(2),
        tahun: z.string().min(2),
        jumlah_hari_kalender: z.number().min(1).max(31).transform((n) => Math.round(n)),
        hari_minggu_libur: z.number().min(0).max(31).transform((n) => Math.round(n)),
        hari_libur_khusus: z.number().min(0).max(31).transform((n) => Math.round(n)),
        hari_efektif: z.number().min(0).max(31).transform((n) => Math.round(n)),
        jumlah_pekan: z.number().min(1).max(6).transform((n) => Math.round(n)),
        pekan_tidak_efektif: z.number().min(0).max(6).transform((n) => Math.round(n)),
        pekan_efektif: z.number().min(0).max(6).transform((n) => Math.round(n)),
        kegiatan_madrasah: z.string(),
      })
    )
    .min(1),
  agenda_penting: z
    .array(
      z.object({
        tanggal: z.string().min(2),
        kegiatan: z.string().min(2),
        semester: z.enum(['Ganjil', 'Genap']),
        kategori: z.enum(['Libur', 'Asesmen', 'Keagamaan', 'Kegiatan Madrasah']),
      })
    )
    .min(1),
  catatan: z.string(),
});

const rpeOutputZod = z.object({
  judul: z.string().min(3),
  jp_per_minggu: z.number().min(1).max(20).transform((n) => Math.round(n)),
  total_pekan: z.number().min(1).transform((n) => Math.round(n)),
  pekan_tidak_efektif: z.number().min(0).transform((n) => Math.round(n)),
  pekan_efektif: z.number().min(0).transform((n) => Math.round(n)),
  total_jam_efektif: z.number().min(0).transform((n) => Math.round(n)),
  jam_cadangan: z.number().min(0).transform((n) => Math.round(n)),
  jam_pembelajaran_efektif: z.number().min(0).transform((n) => Math.round(n)),
  hari_efektif: z.number().min(1).transform((n) => Math.round(n)),
  rincian_bulanan: z
    .array(
      z.object({
        semester: z.enum(['Ganjil', 'Genap']),
        bulan: z.string().min(2),
        jumlah_pekan: z.number().min(1).max(6).transform((n) => Math.round(n)),
        pekan_tidak_efektif: z.number().min(0).max(6).transform((n) => Math.round(n)),
        pekan_efektif: z.number().min(0).max(6).transform((n) => Math.round(n)),
        keterangan: z.string(),
      })
    )
    .min(1),
  rincian_tidak_efektif: z
    .array(
      z.object({
        semester: z.enum(['Ganjil', 'Genap']),
        bulan: z.string().min(2),
        kegiatan: z.string().min(2),
        jumlah_pekan: z.number().min(0).max(10).transform((n) => Math.round(n)),
      })
    )
    .min(1),
  distribusi_materi: z
    .array(
      z.object({
        no: z.number().min(0).transform((n) => Math.max(1, Math.round(n))),
        semester: z.enum(['Ganjil', 'Genap']),
        materi_pokok: z.string().min(2),
        jumlah_pekan: z.number().min(1).max(30).transform((n) => Math.round(n)),
        alokasi_jp: z.number().min(1).max(200).transform((n) => Math.round(n)),
        bulan_pelaksanaan: z.string().min(2),
      })
    )
    .min(1),
  catatan: z.string(),
});

const modulAjarOutputZod = z.object({
  judul: z.string().min(3),
  identitas_modul: z.string().min(5),
  kompetensi_awal: z.string().min(5),
  karakteristik_peserta_didik: z.string().min(5),
  profil_lulusan: z.array(z.string()).min(1),
  sarana_prasarana: z.string().min(3),
  target_peserta_didik: z.string().min(3),
  model_pembelajaran: z.string().min(2),
  metode_pembelajaran: z.string().min(2),
  tujuan_pembelajaran: z.string().min(5),
  pemahaman_bermakna: z.string().min(5),
  pertanyaan_pemantik: z.array(z.string()).min(1),
  persiapan_pembelajaran: z.string().min(5),
  kegiatan_pembelajaran: z
    .array(
      z.object({
        pertemuan_ke: z.number().int().min(1),
        topik: z.string().min(2),
        pendahuluan: z.string().min(5),
        inti: z.string().min(10),
        penutup: z.string().min(5),
      })
    )
    .min(1),
  diferensiasi: z.string().min(5),
  asesmen_awal: z.string().min(3),
  asesmen_formatif: z.string().min(3),
  asesmen_sumatif: z.string().min(3),
  pengayaan_remedial: z.string().min(5),
  refleksi_guru: z.string().min(3),
  refleksi_peserta_didik: z.string().min(3),
  lkpd_ringkas: z.string().min(5),
  bahan_bacaan: z.string().min(5),
  glosarium: z
    .array(
      z.object({
        istilah: z.string().min(1),
        arti: z.string().min(2),
      })
    )
    .min(1),
  daftar_pustaka: z.array(z.string()).min(1),
  lampiran: z.string().min(3),
});

const teacherJournalOutputZod = z.object({
  judul: z.string().min(3),
  entries: z
    .array(
      z.object({
        kolom_utama: z.string().min(1),
        waktu_atau_kode: z.string(),
        uraian: z.string().min(3),
        status_atau_nilai: z.string(),
        catatan: z.string(),
      })
    )
    .min(1),
  catatan_naratif: z.string().min(5),
  rekomendasi_tindak_lanjut: z.string().min(5),
});

const assessmentOutputZod = z.object({
  judul: z.string().min(3),
  materi_pokok: z.string().min(2),
  kisi_kisi: z
    .array(
      z.object({
        nomor_soal: z.number().int().min(1),
        tujuan_pembelajaran: z.string().min(3),
        indikator_soal: z.string().min(3),
        bentuk_soal: z.string().min(2),
        level_kognitif: z.string().min(2),
        materi: z.string().min(2),
      })
    )
    .min(1),
  questions: z
    .array(
      z.object({
        nomor_soal: z.number().int().min(1),
        bentuk_soal: z.string().min(2),
        level_kognitif: z.string().min(2),
        indikator_soal: z.string().min(3),
        tujuan_pembelajaran: z.string().min(3),
        pertanyaan: z.string().min(5),
        opsi_jawaban: z.array(z.string()),
        pasangan_menjodohkan: z.array(
          z.object({
            kiri: z.string(),
            kanan: z.string(),
          })
        ),
        kunci_jawaban: z.string().min(1),
        pembahasan: z.string().min(3),
        skor_maksimal: z.number().int().min(1),
      })
    )
    .min(1),
  rubrik_penilaian: z.string().min(5),
  pedoman_penskoran: z.string().min(5),
  analisis_hasil: z.string().min(5),
});

const worksheetOutputZod = z.object({
  judul: z.string().min(3),
  identitas_siswa: z.string().min(3),
  tujuan_pembelajaran: z.string().min(5),
  petunjuk_pengerjaan: z.string().min(5),
  alat_bahan: z.array(z.string()).min(1),
  materi_singkat: z.string().min(10),
  langkah_kegiatan: z.array(z.string()).min(1),
  aktivitas_individu: z.string().min(5),
  aktivitas_kelompok: z.string().min(5),
  pertanyaan_panduan: z.array(z.string()).min(1),
  kesimpulan: z.string().min(5),
  refleksi_siswa: z.string().min(5),
});

const teachingMaterialOutputZod = z.object({
  judul: z.string().min(3),
  bab_materi: z.string().min(2),
  ringkasan_materi: z.string().min(10),
  penjelasan_konsep: z.string().min(20),
  contoh_penerapan: z.string().min(10),
  aktivitas_belajar: z.string().min(5),
  latihan_soal: z
    .array(
      z.object({
        soal: z.string().min(5),
        petunjuk_jawaban: z.string().min(3),
      })
    )
    .min(1),
  glosarium: z
    .array(
      z.object({
        istilah: z.string().min(1),
        arti: z.string().min(2),
      })
    )
    .min(1),
  rangkuman: z.string().min(5),
  refleksi: z.string().min(5),
});

const analysisOutputZod = z.object({
  summary: z.string().min(10),
  key_points: z.array(z.string()).min(1),
  detected_subject: z.string(),
  detected_fase: z.string(),
  alignment_notes: z.string(),
});

function getDocumentSchemaAndValidator(jenisDokumen: string): {
  schema: Schema;
  validator: z.ZodType<Record<string, unknown>>;
  promptDirective: string;
} {
  switch (jenisDokumen) {
    case 'CP':
      return {
        validator: cpOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Capaian Pembelajaran (CP) resmi untuk 1 Fase utuh (mencakup seluruh elemen kompetensi dalam 1 tahun pelajaran penuh, Semester Ganjil dan Genap) sesuai mata pelajaran, kelas, fase (A/B/C), dan kurikulum. Jika tersedia Referensi CP atau Dokumen Referensi Terunggah, JADIKAN acuan utama tanpa mencampur mata pelajaran/fase lain. Uraikan setiap elemen CP secara lengkap dan terstruktur beserta ringkasan umum CP.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            ringkasan_cp: { type: Type.STRING },
            elemen_cp: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  elemen: { type: Type.STRING },
                  capaian: { type: Type.STRING },
                },
                required: ['elemen', 'capaian'],
              },
            },
          },
          required: ['judul', 'ringkasan_cp', 'elemen_cp'],
        },
      };

    case 'TP':
      return {
        validator: tpOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Turunkan Tujuan Pembelajaran (TP) secara langsung dan konsisten dari Dokumen Sumber / Referensi CP. JIKA cakupan adalah 1 tahun pelajaran penuh (tidak dibatasi khusus 1 bab saja), WAJIB turunkan minimal 8–12 butir TP yang mencakup SELURUH materi Semester Ganjil DAN Semester Genap secara seimbang, dan tandai kelompok materinya dengan jelas (misal: "Bab 1 (Ganjil): ...", "Bab 4 (Genap): ..."). Setiap butir TP wajib menggunakan Kata Kerja Operasional (KKO Taksonomi Bloom/Anderson) yang terukur, indikator pencapaian spesifik, kode TP berurutan (TP-1, TP-2, dst.), dan estimasi JP realistis (6–18 JP per TP untuk perencanaan tahunan agar total JP setara 1 tahun pelajaran).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            materi_pokok: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kode_tp: { type: Type.STRING },
                  materi: { type: Type.STRING },
                  tujuan: { type: Type.STRING },
                  kata_kerja_operasional: { type: Type.STRING },
                  indikator: { type: Type.STRING },
                  estimasi_jp: { type: Type.INTEGER },
                },
                required: ['kode_tp', 'materi', 'tujuan', 'kata_kerja_operasional', 'indikator', 'estimasi_jp'],
              },
            },
          },
          required: ['judul', 'materi_pokok', 'items'],
        },
      };

    case 'ATP':
      return {
        validator: atpOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Alur Tujuan Pembelajaran (ATP) untuk SATU TAHUN PELAJARAN PENUH (WAJIB mencakup BOTH semester "Ganjil" DAN semester "Genap" secara seimbang, misal minimal 3-6 TP di Semester Ganjil dan 3-6 TP di Semester Genap) dengan tetap menjaga KESINAMBUNGAN dengan Dokumen Sumber TP dan CP induk: (1) jika tersedia TP induk, pertahankan kode_tp dan kembangkan agar genap 1 tahun (atau gunakan seluruh TP jika sudah 1 tahun), (2) urutkan secara progresif dari konsep sederhana/konkret menuju kompleks dengan urutan 1..N, (3) distribusikan secara realistis antara semester "Ganjil" dan "Genap" dengan alokasi JP realistis (misal total ~72–144 JP/tahun atau ~36–72 JP per semester, bukan 2 JP total!), (4) isi prasyarat antar-TP secara konkret dan profil_lulusan (8 Dimensi Profil Lulusan / P5RA), serta jelaskan rasional alur & kesinambungannya dengan CP/TP dalam catatan_alur.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_jp: { type: Type.INTEGER },
            catatan_alur: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  urutan: { type: Type.INTEGER },
                  kode_tp: { type: Type.STRING },
                  tujuan: { type: Type.STRING },
                  materi: { type: Type.STRING },
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  alokasi_jp: { type: Type.INTEGER },
                  prasyarat: { type: Type.STRING },
                  profil_lulusan: { type: Type.STRING },
                },
                required: ['urutan', 'kode_tp', 'tujuan', 'materi', 'semester', 'alokasi_jp', 'prasyarat', 'profil_lulusan'],
              },
            },
          },
          required: ['judul', 'total_jp', 'catatan_alur', 'items'],
        },
      };

    case 'PROTA':
      return {
        validator: protaOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Program Tahunan (PROTA) LENGKAP 1 TAHUN PELAJARAN yang WAJIB memuat baris untuk BOTH semester "Ganjil" DAN semester "Genap" (masing-masing minimal 3-5 materi pokok yang realistis, total ~18 minggu efektif per semester, misal total_jp_tahunan 72–144 JP atau selaras dengan total_jp ATP induk). JANGAN PERNAH hanya menghasilkan satu semester saja! Jika Dokumen Sumber ATP ada, selaraskan seluruh materi pokok, tujuan pembelajaran, pembagian Semester Ganjil dan Genap, serta alokasi JP-nya secara konsisten. Isi kolom keterangan dengan pekan efektif/rencana asesmen (misal: Pekan 1–4 Juli / STS / SAS).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_jp_tahunan: { type: Type.INTEGER },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  no: { type: Type.INTEGER },
                  materi_pokok: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  alokasi_jp: { type: Type.INTEGER },
                  keterangan: { type: Type.STRING },
                },
                required: ['semester', 'no', 'materi_pokok', 'tujuan_pembelajaran', 'alokasi_jp', 'keterangan'],
              },
            },
          },
          required: ['judul', 'total_jp_tahunan', 'rows'],
        },
      };

    case 'PROMES':
      return {
        validator: promesOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Program Semester (PROMES) LENGKAP khusus untuk Semester Target yang diminta (Ganjil: Juli–Desember; Genap: Januari–Juni). Ambil seluruh materi pokok, tujuan pembelajaran, dan alokasi JP yang sesuai dengan semester tersebut dari PROTA/ATP induk (jangan campur materi semester lain), lalu distribusikan secara kronologis dan realistis ke seluruh bulan efektif dalam semester tersebut beserta rincian minggu efektifnya (misal: Minggu 1–3). Untuk baris kegiatan evaluasi (STS/SAS/Remedial), alokasi_jp dapat diisi 0 atau sesuai JP pelaksanaannya.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            hari_efektif: { type: Type.INTEGER },
            total_jp: { type: Type.INTEGER },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  no: { type: Type.INTEGER },
                  materi_pokok: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  alokasi_jp: { type: Type.INTEGER },
                  bulan: { type: Type.STRING },
                  minggu_efektif: { type: Type.STRING },
                },
                required: ['no', 'materi_pokok', 'tujuan_pembelajaran', 'alokasi_jp', 'bulan', 'minggu_efektif'],
              },
            },
          },
          required: ['judul', 'hari_efektif', 'total_jp', 'rows'],
        },
      };

    case 'KKTP':
      return {
        validator: kktpOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) 1 baris untuk setiap kode_tp dari TP induk (pertahankan kode_tp dan rumusan tujuan pembelajaran yang sama; jika tidak ada TP induk, buat 6-8 kriteria mencakup Semester Ganjil dan Genap): tentukan indikator ketercapaian terukur, bukti asesmen konkret, deskripsi kriteria sesuai pendekatan terpilih (Deskripsi Kriteria / Rubrik / Interval Nilai + KKM), serta 4 kategori capaian operasional (Belum Muncul, Mulai Muncul, Cakap, Mahir).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kode_tp: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  indikator_ketercapaian: { type: Type.STRING },
                  bukti_asesmen: { type: Type.STRING },
                  deskripsi_kriteria: { type: Type.STRING },
                  kategori_belum_muncul: { type: Type.STRING },
                  kategori_mulai_muncul: { type: Type.STRING },
                  kategori_cakap: { type: Type.STRING },
                  kategori_mahir: { type: Type.STRING },
                },
                required: [
                  'kode_tp',
                  'tujuan_pembelajaran',
                  'indikator_ketercapaian',
                  'bukti_asesmen',
                  'deskripsi_kriteria',
                  'kategori_belum_muncul',
                  'kategori_mulai_muncul',
                  'kategori_cakap',
                  'kategori_mahir',
                ],
              },
            },
          },
          required: ['judul', 'rows'],
        },
      };

    case 'Kalender Pendidikan':
      return {
        validator: kaldikOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Kalender Pendidikan Madrasah Ibtidaiyah (Kemenag RI / Kemendikdasmen) yang akurat secara kalender Masehi, matematis konsisten, dan siap ditampilkan baik sebagai Kalender Grid Bulanan maupun Rekap Tabel: (1) Jika cakupan "1 Tahun", wajib memuat 12 bulan lengkap berurutan dari Juli–Desember (Semester Ganjil, tahun awal Tahun Pelajaran) dan Januari–Juni (Semester Genap, tahun kedua Tahun Pelajaran); jika "Ganjil" muat Juli–Desember; jika "Genap" muat Januari–Juni. Gunakan jumlah_hari_kalender sesuai kalender asli (Juli 31, Agustus 31, September 30, Oktober 31, November 30, Desember 31, Januari 31, Februari 28 atau 29 jika kabisat, Maret 31, April 30, Mei 31, Juni 30). (2) Pada setiap baris rekap_bulanan, pastikan hari_efektif = jumlah_hari_kalender - hari_minggu_libur - hari_libur_khusus (untuk 5 hari kerja Senin–Jumat, hari_minggu_libur menghitung Sabtu+Minggu = 8–10 hari; untuk 6 hari kerja Senin–Sabtu, hari_minggu_libur menghitung Ahad/Minggu = 4–5 hari), dan pekan_efektif = jumlah_pekan - pekan_tidak_efektif. (3) SANGAT PENTING UNTUK GRID KALENDER: Pada setiap item agenda_penting[], field "tanggal" WAJIB memakai tanggal kalender eksplisit berformat "DD Bulan YYYY", "DD–DD Bulan YYYY", atau lintas bulan "DD Bulan YYYY – DD Bulan YYYY" (contoh: "13–15 Juli 2026", "17 Agustus 2026", "21 Desember 2026 – 2 Januari 2027") — JANGAN menulis keterangan abstrak seperti "Minggu ke-2 Juli" tanpa angka tanggal. Pastikan mencakup lengkap semua kategori (Libur, Asesmen, Keagamaan, Kegiatan Madrasah): Awal Masuk & MATSAMA, HUT RI 17 Agustus, PHBI (Tahun Baru Islam, Maulid Nabi, Isra Miraj, Awal Ramadhan, Libur Idul Fitri, Idul Adha), STS/PTS Ganjil & Genap, SAS/PAS Ganjil & Genap, Asesmen Madrasah kelas VI, Classmeeting, Pembagian Rapor, serta Libur Akhir Semester.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_hari_efektif_ganjil: { type: Type.INTEGER },
            total_hari_efektif_genap: { type: Type.INTEGER },
            total_pekan_efektif_ganjil: { type: Type.INTEGER },
            total_pekan_efektif_genap: { type: Type.INTEGER },
            rekap_bulanan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  bulan: { type: Type.STRING },
                  tahun: { type: Type.STRING },
                  jumlah_hari_kalender: { type: Type.INTEGER },
                  hari_minggu_libur: { type: Type.INTEGER },
                  hari_libur_khusus: { type: Type.INTEGER },
                  hari_efektif: { type: Type.INTEGER },
                  jumlah_pekan: { type: Type.INTEGER },
                  pekan_tidak_efektif: { type: Type.INTEGER },
                  pekan_efektif: { type: Type.INTEGER },
                  kegiatan_madrasah: { type: Type.STRING },
                },
                required: [
                  'semester',
                  'bulan',
                  'tahun',
                  'jumlah_hari_kalender',
                  'hari_minggu_libur',
                  'hari_libur_khusus',
                  'hari_efektif',
                  'jumlah_pekan',
                  'pekan_tidak_efektif',
                  'pekan_efektif',
                  'kegiatan_madrasah',
                ],
              },
            },
            agenda_penting: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  tanggal: { type: Type.STRING },
                  kegiatan: { type: Type.STRING },
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  kategori: {
                    type: Type.STRING,
                    enum: ['Libur', 'Asesmen', 'Keagamaan', 'Kegiatan Madrasah'],
                  },
                },
                required: ['tanggal', 'kegiatan', 'semester', 'kategori'],
              },
            },
            catatan: { type: Type.STRING },
          },
          required: [
            'judul',
            'total_hari_efektif_ganjil',
            'total_hari_efektif_genap',
            'total_pekan_efektif_ganjil',
            'total_pekan_efektif_genap',
            'rekap_bulanan',
            'agenda_penting',
            'catatan',
          ],
        },
      };

    case 'RPE':
      return {
        validator: rpeOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Rincian Pekan Efektif (RPE) Madrasah Ibtidaiyah yang sinkron 100% dengan Kalender Pendidikan Induk (jika tersedia) dan beban JP/minggu mata pelajaran: (1) Muat rincian_bulanan seluruh bulan pada cakupan semester (Ganjil: Juli–Desember; Genap: Januari–Juni; atau 1 Tahun lengkap jika diminta) beserta jumlah_pekan, pekan_tidak_efektif, pekan_efektif, dan keterangan kegiatan. (2) Muat rincian_tidak_efektif yang jumlah pekan-nya TEPAT sama dengan total pekan_tidak_efektif pada rincian_bulanan (misal: MATSAMA, STS, SAS/PAS, Classmeeting, Libur Semester/Ramadhan). (3) Hitung secara konsisten: total_jam_efektif = pekan_efektif × jp_per_minggu; jam_pembelajaran_efektif = total_jam_efektif - jam_cadangan. (4) Distribusikan jam_pembelajaran_efektif pada tabel distribusi_materi per bab/materi pokok sehingga jumlah alokasi_jp selaras dengan jam_pembelajaran_efektif.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            jp_per_minggu: { type: Type.INTEGER },
            total_pekan: { type: Type.INTEGER },
            pekan_tidak_efektif: { type: Type.INTEGER },
            pekan_efektif: { type: Type.INTEGER },
            total_jam_efektif: { type: Type.INTEGER },
            jam_cadangan: { type: Type.INTEGER },
            jam_pembelajaran_efektif: { type: Type.INTEGER },
            hari_efektif: { type: Type.INTEGER },
            rincian_bulanan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  bulan: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER },
                  pekan_tidak_efektif: { type: Type.INTEGER },
                  pekan_efektif: { type: Type.INTEGER },
                  keterangan: { type: Type.STRING },
                },
                required: [
                  'semester',
                  'bulan',
                  'jumlah_pekan',
                  'pekan_tidak_efektif',
                  'pekan_efektif',
                  'keterangan',
                ],
              },
            },
            rincian_tidak_efektif: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  bulan: { type: Type.STRING },
                  kegiatan: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER },
                },
                required: ['semester', 'bulan', 'kegiatan', 'jumlah_pekan'],
              },
            },
            distribusi_materi: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  no: { type: Type.INTEGER },
                  semester: { type: Type.STRING, enum: ['Ganjil', 'Genap'] },
                  materi_pokok: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER },
                  alokasi_jp: { type: Type.INTEGER },
                  bulan_pelaksanaan: { type: Type.STRING },
                },
                required: ['no', 'semester', 'materi_pokok', 'jumlah_pekan', 'alokasi_jp', 'bulan_pelaksanaan'],
              },
            },
            catatan: { type: Type.STRING },
          },
          required: [
            'judul',
            'jp_per_minggu',
            'total_pekan',
            'pekan_tidak_efektif',
            'pekan_efektif',
            'total_jam_efektif',
            'jam_cadangan',
            'jam_pembelajaran_efektif',
            'hari_efektif',
            'rincian_bulanan',
            'rincian_tidak_efektif',
            'distribusi_materi',
            'catatan',
          ],
        },
      };

    case 'Modul Ajar':
      return {
        validator: modulAjarOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun Modul Ajar SD/MI LENGKAP 25 komponen berstandar resmi dan siap cetak tanpa markdown mentah (** atau ###): (1) Identitas modul terstruktur baris per baris (Nama Penyusun, Madrasah, Mata Pelajaran, Fase/Kelas, Semester/Tahun Pelajaran, Alokasi Waktu, Kode TP/ATP Acuan), (2) Kompetensi awal, (3) Karakteristik peserta didik, (4) Dimensi Profil Lulusan / P5RA / Panca Cinta KBC sesuai kurikulum terpilih, (5) Sarana prasarana konkret, (6) Target peserta didik, (7) Model pembelajaran (wajib persis model terpilih), (8) Metode pembelajaran, (9) Tujuan pembelajaran: CANTUMKAN SELURUH TP dari dokumen acuan/konteks beserta kode TP dan indikatornya dengan jumlah butir PERSIS sama (format bernomor 1. [KODE_TP] ...), (10) Pemahaman bermakna, (11) Pertanyaan pemantik (3–5 butir), (12) Persiapan pembelajaran, (13) Kegiatan pembelajaran per pertemuan sebanyak tepat jumlah pertemuan yang diminta — setiap pertemuan memuat topik berlabel [KODE_TP], Pendahuluan (salam, doa, presensi, apersepsi, penyampaian tujuan, estimasi menit), Kegiatan Inti (langkah bernomor sesuai sintaks model terpilih + Memahami, Mengaplikasi, Merefleksi), dan Penutup (simpulan, refleksi, umpan balik, doa), (14) Pembelajaran berdiferensiasi (konten, proses, produk), (15) Asesmen awal, (16) Asesmen formatif (instrumen & kriteria), (17) Asesmen sumatif, (18) Pengayaan dan remedial konkret, (19) Refleksi guru, (20) Refleksi peserta didik, (21) LKPD ringkas siap pakai (judul aktivitas, petunjuk, 3–5 soal/tugas), (22) Bahan bacaan guru & siswa terstruktur, (23) Glosarium (minimal 4–6 istilah kunci), (24) Daftar pustaka resmi, (25) Lampiran rubrik/pedoman penilaian.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            identitas_modul: { type: Type.STRING },
            kompetensi_awal: { type: Type.STRING },
            karakteristik_peserta_didik: { type: Type.STRING },
            profil_lulusan: { type: Type.ARRAY, items: { type: Type.STRING } },
            sarana_prasarana: { type: Type.STRING },
            target_peserta_didik: { type: Type.STRING },
            model_pembelajaran: { type: Type.STRING },
            metode_pembelajaran: { type: Type.STRING },
            tujuan_pembelajaran: { type: Type.STRING },
            pemahaman_bermakna: { type: Type.STRING },
            pertanyaan_pemantik: { type: Type.ARRAY, items: { type: Type.STRING } },
            persiapan_pembelajaran: { type: Type.STRING },
            kegiatan_pembelajaran: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pertemuan_ke: { type: Type.INTEGER },
                  topik: { type: Type.STRING },
                  pendahuluan: { type: Type.STRING },
                  inti: { type: Type.STRING },
                  penutup: { type: Type.STRING },
                },
                required: ['pertemuan_ke', 'topik', 'pendahuluan', 'inti', 'penutup'],
              },
            },
            diferensiasi: { type: Type.STRING },
            asesmen_awal: { type: Type.STRING },
            asesmen_formatif: { type: Type.STRING },
            asesmen_sumatif: { type: Type.STRING },
            pengayaan_remedial: { type: Type.STRING },
            refleksi_guru: { type: Type.STRING },
            refleksi_peserta_didik: { type: Type.STRING },
            lkpd_ringkas: { type: Type.STRING },
            bahan_bacaan: { type: Type.STRING },
            glosarium: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  istilah: { type: Type.STRING },
                  arti: { type: Type.STRING },
                },
                required: ['istilah', 'arti'],
              },
            },
            daftar_pustaka: { type: Type.ARRAY, items: { type: Type.STRING } },
            lampiran: { type: Type.STRING },
          },
          required: [
            'judul',
            'identitas_modul',
            'kompetensi_awal',
            'karakteristik_peserta_didik',
            'profil_lulusan',
            'sarana_prasarana',
            'target_peserta_didik',
            'model_pembelajaran',
            'metode_pembelajaran',
            'tujuan_pembelajaran',
            'pemahaman_bermakna',
            'pertanyaan_pemantik',
            'persiapan_pembelajaran',
            'kegiatan_pembelajaran',
            'diferensiasi',
            'asesmen_awal',
            'asesmen_formatif',
            'asesmen_sumatif',
            'pengayaan_remedial',
            'refleksi_guru',
            'refleksi_peserta_didik',
            'lkpd_ringkas',
            'bahan_bacaan',
            'glosarium',
            'daftar_pustaka',
            'lampiran',
          ],
        },
      };

    default:
      return {
        validator: teacherJournalOutputZod as z.ZodType<Record<string, unknown>>,
        promptDirective:
          'Susun dokumen administrasi guru / laporan hasil belajar MI secara terstruktur berupa entri tabel, catatan naratif profesional, dan rekomendasi tindak lanjut.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kolom_utama: { type: Type.STRING },
                  waktu_atau_kode: { type: Type.STRING },
                  uraian: { type: Type.STRING },
                  status_atau_nilai: { type: Type.STRING },
                  catatan: { type: Type.STRING },
                },
                required: ['kolom_utama', 'waktu_atau_kode', 'uraian', 'status_atau_nilai', 'catatan'],
              },
            },
            catatan_naratif: { type: Type.STRING },
            rekomendasi_tindak_lanjut: { type: Type.STRING },
          },
          required: ['judul', 'entries', 'catatan_naratif', 'rekomendasi_tindak_lanjut'],
        },
      };
  }
}

function normalizeGeneratedTotals(
  jenisDokumen: string,
  data: Record<string, unknown>
): Record<string, unknown> {
  if (jenisDokumen === 'ATP' && Array.isArray(data.items)) {
    const items = (data.items as Array<Record<string, unknown>>).map(
      (item, idx): Record<string, unknown> => ({
        ...item,
        urutan: idx + 1,
      })
    );
    const sum = items.reduce((acc, it) => acc + (Number(it['alokasi_jp']) || 0), 0);
    return {
      ...data,
      items,
      total_jp: sum > 0 ? sum : data.total_jp,
    };
  }
  if (jenisDokumen === 'PROTA' && Array.isArray(data.rows)) {
    const rows = (data.rows as Array<Record<string, unknown>>).map(
      (row, idx): Record<string, unknown> => ({
        ...row,
        no: idx + 1,
      })
    );
    const sum = rows.reduce((acc, r) => acc + (Number(r['alokasi_jp']) || 0), 0);
    return {
      ...data,
      rows,
      total_jp_tahunan: sum > 0 ? sum : data.total_jp_tahunan,
    };
  }
  if (jenisDokumen === 'PROMES' && Array.isArray(data.rows)) {
    const rows = (data.rows as Array<Record<string, unknown>>).map(
      (row, idx): Record<string, unknown> => ({
        ...row,
        no: idx + 1,
      })
    );
    const sum = rows.reduce((acc, r) => acc + (Number(r['alokasi_jp']) || 0), 0);
    return {
      ...data,
      rows,
      total_jp: sum > 0 ? sum : data.total_jp,
    };
  }
  if (jenisDokumen === 'Kalender Pendidikan' && Array.isArray(data.rekap_bulanan)) {
    const rows = (data.rekap_bulanan as Array<Record<string, unknown>>).map(
      (
        row
      ): Record<string, unknown> & {
        hari_efektif: number;
        pekan_efektif: number;
      } => {
        const jumlahHari = Math.max(1, Number(row['jumlah_hari_kalender']) || 30);
        const hariMinggu = Math.max(0, Number(row['hari_minggu_libur']) || 0);
        const hariLiburKhusus = Math.max(0, Number(row['hari_libur_khusus']) || 0);
        const hariEfektif = Math.max(0, jumlahHari - hariMinggu - hariLiburKhusus);
        const jumlahPekan = Math.max(1, Number(row['jumlah_pekan']) || 4);
        const pekanTidakEfektif = Math.min(jumlahPekan, Math.max(0, Number(row['pekan_tidak_efektif']) || 0));
        const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
        return {
          ...row,
          jumlah_hari_kalender: jumlahHari,
          hari_minggu_libur: hariMinggu,
          hari_libur_khusus: hariLiburKhusus,
          hari_efektif: hariEfektif,
          jumlah_pekan: jumlahPekan,
          pekan_tidak_efektif: pekanTidakEfektif,
          pekan_efektif: pekanEfektif,
        };
      }
    );
    const ganjil = rows.filter((r) => r['semester'] === 'Ganjil');
    const genap = rows.filter((r) => r['semester'] === 'Genap');
    return {
      ...data,
      rekap_bulanan: rows,
      total_hari_efektif_ganjil: ganjil.reduce((acc, r) => acc + r.hari_efektif, 0),
      total_hari_efektif_genap: genap.reduce((acc, r) => acc + r.hari_efektif, 0),
      total_pekan_efektif_ganjil: ganjil.reduce((acc, r) => acc + r.pekan_efektif, 0),
      total_pekan_efektif_genap: genap.reduce((acc, r) => acc + r.pekan_efektif, 0),
    };
  }
  if (jenisDokumen === 'RPE' && Array.isArray(data.rincian_bulanan)) {
    const monthly = (data.rincian_bulanan as Array<Record<string, unknown>>).map((row) => {
      const jumlahPekan = Math.max(1, Number(row['jumlah_pekan']) || 4);
      const pekanTidakEfektif = Math.min(jumlahPekan, Math.max(0, Number(row['pekan_tidak_efektif']) || 0));
      const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
      return {
        ...row,
        jumlah_pekan: jumlahPekan,
        pekan_tidak_efektif: pekanTidakEfektif,
        pekan_efektif: pekanEfektif,
      };
    });
    const totalPekan = monthly.reduce((acc, r) => acc + r.jumlah_pekan, 0);
    const pekanTidakEfektif = monthly.reduce((acc, r) => acc + r.pekan_tidak_efektif, 0);
    const pekanEfektif = Math.max(0, totalPekan - pekanTidakEfektif);
    const jpPerMinggu = Math.max(1, Number(data.jp_per_minggu) || 2);
    const totalJamEfektif = pekanEfektif * jpPerMinggu;
    const jamCadangan = Math.min(totalJamEfektif, Math.max(0, Number(data.jam_cadangan) || 0));
    const jamPembelajaranEfektif = Math.max(0, totalJamEfektif - jamCadangan);
    const dist = Array.isArray(data.distribusi_materi)
      ? (data.distribusi_materi as Array<Record<string, unknown>>).map((row, idx) => ({
          ...row,
          no: idx + 1,
        }))
      : [];
    return {
      ...data,
      rincian_bulanan: monthly,
      distribusi_materi: dist,
      jp_per_minggu: jpPerMinggu,
      total_pekan: totalPekan,
      pekan_tidak_efektif: pekanTidakEfektif,
      pekan_efektif: pekanEfektif,
      total_jam_efektif: totalJamEfektif,
      jam_cadangan: jamCadangan,
      jam_pembelajaran_efektif: jamPembelajaranEfektif,
    };
  }
  if (jenisDokumen === 'Modul Ajar' && Array.isArray(data.kegiatan_pembelajaran)) {
    const steps = (data.kegiatan_pembelajaran as Array<Record<string, unknown>>).map(
      (k, idx): Record<string, unknown> => ({
        ...k,
        pertemuan_ke: idx + 1,
      })
    );
    return {
      ...data,
      kegiatan_pembelajaran: steps,
    };
  }
  return data;
}

function isModuleAlignedWithTp(
  data: Record<string, unknown>,
  selectedTpCodes: string[],
  targetPertemuan?: number
): { ok: boolean; reason: string } {
  const tpText = String(data.tujuan_pembelajaran || '').toUpperCase();
  const missingCodes = selectedTpCodes.filter(
    (code) => code.trim().length > 0 && !tpText.includes(code.trim().toUpperCase())
  );
  if (missingCodes.length > 0) {
    return {
      ok: false,
      reason: `Komponen tujuan_pembelajaran belum mencantumkan kode TP berikut: ${missingCodes.join(', ')}.`,
    };
  }
  const steps = Array.isArray(data.kegiatan_pembelajaran) ? data.kegiatan_pembelajaran : [];
  if (targetPertemuan && targetPertemuan >= 1 && targetPertemuan <= 12 && steps.length !== targetPertemuan) {
    return {
      ok: false,
      reason: `Jumlah pertemuan pada kegiatan_pembelajaran adalah ${steps.length}, padahal wajib tepat ${targetPertemuan} pertemuan.`,
    };
  }
  return { ok: true, reason: '' };
}

function hasBothSemesters(jenisDokumen: string, data: Record<string, unknown>): boolean {
  if (jenisDokumen === 'ATP' && Array.isArray(data.items)) {
    const items = data.items as Array<Record<string, unknown>>;
    const hasGanjil = items.some((it) => it.semester === 'Ganjil');
    const hasGenap = items.some((it) => it.semester === 'Genap');
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === 'PROTA' && Array.isArray(data.rows)) {
    const rows = data.rows as Array<Record<string, unknown>>;
    const hasGanjil = rows.some((r) => r.semester === 'Ganjil');
    const hasGenap = rows.some((r) => r.semester === 'Genap');
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === 'Kalender Pendidikan' && Array.isArray(data.rekap_bulanan)) {
    const rows = data.rekap_bulanan as Array<Record<string, unknown>>;
    const hasGanjil = rows.some((r) => r.semester === 'Ganjil');
    const hasGenap = rows.some((r) => r.semester === 'Genap');
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === 'RPE' && Array.isArray(data.rincian_bulanan)) {
    const rows = data.rincian_bulanan as Array<Record<string, unknown>>;
    const hasGanjil = rows.some((r) => r.semester === 'Ganjil');
    const hasGenap = rows.some((r) => r.semester === 'Genap');
    return hasGanjil && hasGenap;
  }
  return true;
}

function shouldEnforceTwoSemesters(
  jenisDokumen: string,
  context: LearningContextPayload,
  options?: { semesterCakupan?: '1 Tahun' | 'Ganjil' | 'Genap'; targetRpeSemester?: '1 Tahun' | 'Ganjil' | 'Genap' }
): boolean {
  if (jenisDokumen === 'Kalender Pendidikan') {
    return options?.semesterCakupan !== 'Ganjil' && options?.semesterCakupan !== 'Genap';
  }
  if (jenisDokumen === 'RPE') {
    return options?.targetRpeSemester === '1 Tahun';
  }
  if (jenisDokumen !== 'ATP' && jenisDokumen !== 'PROTA') return false;
  const materiLower = (context.materi || '').toLowerCase();
  const explicitlySingleBab =
    materiLower.includes('khusus bab') ||
    materiLower.includes('hanya semester') ||
    materiLower.includes('1 semester saja');
  return !explicitlySingleBab;
}

// ---------------------------------------------------------------------------
// 1. generate-document
// ---------------------------------------------------------------------------
function buildCurriculumModulAjarDirective(
  context: LearningContextPayload,
  targetPertemuan = 1
): string {
  const profile = resolveCurriculumProfile(context.kurikulum);
  const totalJp = Math.max(1, Number(context.alokasiWaktuJp) || 2);
  const countPertemuan = Math.max(1, targetPertemuan || Number(context.jumlahPertemuan) || 1);
  const totalMinutes = totalJp * 35;
  const minutesPerMeeting = Math.max(35, Math.round(totalMinutes / countPertemuan));
  const introMinutes = Math.max(5, Math.round(minutesPerMeeting * 0.15));
  const closingMinutes = Math.max(5, Math.round(minutesPerMeeting * 0.15));
  const coreMinutes = Math.max(20, minutesPerMeeting - introMinutes - closingMinutes);

  return [
    `STANDAR PROFESIONAL MODUL AJAR 25 KOMPONEN — KURIKULUM: ${profile.shortLabel} (${profile.regulasi})`,
    profile.modulRules,
    `RINCIAN MUTLAK 25 KOMPONEN MODUL AJAR (SIAP CETAK TANPA MARKDOWN MENTAH):`,
    `- (1) identitas_modul: tulis terstruktur baris per baris:\n  Satuan Pendidikan: ${context.madrasah || 'Madrasah Ibtidaiyah'}\n  Nama Penyusun: ${context.guru || 'Guru MI'}\n  Mata Pelajaran: ${context.mapel || '-'}\n  Fase / Kelas: Fase ${context.fase || 'B'} / ${context.kelas || '-'}\n  Semester / Tahun Pelajaran: ${context.semester || 'Ganjil'} / ${context.tahunPelajaran || '2026/2027'}\n  Kurikulum Acuan: ${profile.rawName}\n  Alokasi Waktu: ${totalJp} JP (${countPertemuan} Pertemuan × ${minutesPerMeeting} menit)`,
    `- (2) kompetensi_awal: uraikan pengetahuan/keterampilan prasyarat konkret yang harus dimiliki siswa sebelum memulai materi${profile.isK13 ? ' beserta pemetaan KI-1 s.d. KI-4 dan KD terkait' : ''}.`,
    `- (3) karakteristik_peserta_didik: deskripsikan kesiapan kognitif, gaya belajar (visual, auditori, kinestetik), serta kebutuhan bimbingan siswa sesuai usia Fase ${context.fase || 'B'}.`,
    `- (4) profil_lulusan: pilih 3–5 butir paling relevan dan operasional sesuai "${profile.profilDimensiLabel}".`,
    `- (5) sarana_prasarana: rinci media, alat peraga, bahan ajar cetak/digital, dan lingkungan belajar konkret (nanti dipakai langsung sebagai acuan Alat & Bahan pada LKPD).`,
    `- (6) target_peserta_didik: klasifikasikan peserta didik reguler, peserta didik perlu bimbingan khusus, dan peserta didik berpencapaian tinggi beserta penanganannya.`,
    `- (7) model_pembelajaran: WAJIB mencantumkan persis model terpilih ("${context.modelPembelajaran || 'Pembelajaran Mendalam'}").`,
    `- (8) metode_pembelajaran: selaraskan dengan model terpilih ("${context.metodePembelajaran || '-'}").`,
    `- (9) tujuan_pembelajaran: ${profile.isK13 ? 'rumuskan IPK dan Tujuan Pembelajaran format ABCD secara bernomor konsisten' : 'CANTUMKAN SELURUH TP dari dokumen acuan/konteks beserta kode TP masing-masing (format bernomor 1. [KODE_TP] ... ) tanpa memangkas atau menambah kode TP di luar acuan'}.`,
    `- (10) pemahaman_bermakna: rumuskan 2–3 kalimat esensial manfaat nyata pembelajaran dalam kehidupan siswa.`,
    `- (11) pertanyaan_pemantik: tulis 3–5 pertanyaan terbuka yang memicu rasa ingin tahu dan berpikir tingkat tinggi.`,
    `- (12) persiapan_pembelajaran: langkah teknis guru sebelum masuk kelas (penyiapan media, asesmen awal, penataan tempat duduk).`,
    `- (13) kegiatan_pembelajaran: WAJIB berisi tepat ${countPertemuan} pertemuan berurutan (estimasi ±${minutesPerMeeting} menit per pertemuan). Setiap pertemuan memuat:\n  • topik: cantumkan kode TP terkait + sub-materi pertemuan.\n  • pendahuluan (±${introMinutes} menit): salam, doa, presensi, apersepsi kontekstual, pertanyaan pemantik, penyampaian tujuan belajar.\n  • inti (±${coreMinutes} menit): tulis langkah bernomor yang secara eksplisit mengikuti tahapan sintaks "${context.modelPembelajaran || 'model terpilih'}" dengan metode "${context.metodePembelajaran || 'aktif'}" serta tahapan resmi kurikulum terpilih.\n  • penutup (±${closingMinutes} menit): simpulan bersama, umpan balik formatif singkat, refleksi, tindak lanjut, dan doa penutup.`,
    `- (14) diferensiasi: wajib dibagi tegas bernomor:\n  1. Diferensiasi Konten: ...\n  2. Diferensiasi Proses: ...\n  3. Diferensiasi Produk: ...`,
    `- (15–17) asesmen_awal, asesmen_formatif, asesmen_sumatif: sertakan instrumen konkret (teknik, bentuk, contoh butir/observasi, dan kriteria ketercapaian) agar siap diturunkan langsung ke Generator Asesmen.`,
    `- (18) pengayaan_remedial: program spesifik untuk siswa yang sudah melampaui target dan siswa yang perlu bimbingan.`,
    `- (19–20) refleksi_guru & refleksi_peserta_didik: masing-masing minimal 3 pertanyaan reflektif operasional.`,
    `- (21) lkpd_ringkas: muat kerangka aktivitas siswa (tujuan, petunjuk singkat, tugas individu & kelompok, pertanyaan panduan) yang siap dikembangkan ke Generator LKPD.`,
    `- (22) bahan_bacaan: sajikan ringkasan materi guru & bacaan siswa yang sistematis sesuai usia MI agar siap dikembangkan ke Generator Bahan Ajar.`,
    `- (23) glosarium: minimal 5 istilah kunci beserta arti yang mudah dipahami siswa MI.`,
    `- (24) daftar_pustaka: rujuk regulasi resmi (${profile.regulasi}), buku teks/modul resmi Kemenag/Kemendikdasmen, dan referensi relevan.`,
    `- (25) lampiran: sertakan kisi-kisi singkat dan rubrik penilaian (kriteria & skala capaian ${profile.isK13 ? 'Pengetahuan/Keterampilan KKM' : 'KKTP: Belum Muncul, Mulai Muncul, Cakap, Mahir'}).`,
  ].join('\n');
}

export async function generateDocument(params: {
  jenisDokumen: string;
  context: LearningContextPayload;
  depth?: DepthLevel;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
  options?: {
    modePenyusunan?: string;
    pendekatanKktp?: string;
    hariEfektif?: number;
    jenisAdministrasi?: string;
    kkm?: number;
    targetPertemuan?: number;
    selectedTpCodes?: string[];
    semesterCakupan?: '1 Tahun' | 'Ganjil' | 'Genap';
    hariSekolah?: string;
    formatTampilan?: 'kalender' | 'tabel' | 'lengkap';
    jpPerMinggu?: number;
    jamCadangan?: number;
    targetRpeSemester?: '1 Tahun' | 'Ganjil' | 'Genap';
  };
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;
  const { schema, validator, promptDirective } = getDocumentSchemaAndValidator(params.jenisDokumen);
  const effectiveDirective =
    params.jenisDokumen === 'Modul Ajar'
      ? buildCurriculumModulAjarDirective(
          params.context,
          params.options?.targetPertemuan ?? params.context.jumlahPertemuan ?? 1
        )
      : promptDirective;
  const scope = getDocumentScope(params.jenisDokumen, params.options);

  const extraOpts: string[] = [];
  if (params.options?.modePenyusunan) extraOpts.push(`Mode Penyusunan Modul: ${params.options.modePenyusunan}`);
  if (params.options?.pendekatanKktp) extraOpts.push(`Pendekatan KKTP: ${params.options.pendekatanKktp}`);
  if (params.options?.hariEfektif) extraOpts.push(`Jumlah Hari Efektif Acuan: ${params.options.hariEfektif}`);
  if (params.options?.jenisAdministrasi) extraOpts.push(`Jenis Administrasi/Laporan: ${params.options.jenisAdministrasi}`);
  if (params.options?.kkm) extraOpts.push(`KKM Referensi: ${params.options.kkm}`);
  if (params.options?.semesterCakupan) extraOpts.push(`Cakupan Kalender Pendidikan: ${params.options.semesterCakupan}`);
  if (params.options?.hariSekolah) extraOpts.push(`Sistem Hari Belajar Madrasah: ${params.options.hariSekolah}`);
  if (params.options?.formatTampilan) {
    const fmtLabel =
      params.options.formatTampilan === 'kalender'
        ? 'Bentuk Kalender Pendidikan (Grid Bulanan dengan Keterangan Warna & Tanggal Penting)'
        : params.options.formatTampilan === 'lengkap'
        ? 'Bentuk Kalender Pendidikan (Grid Bulanan + Keterangan) disertai Tabel Rekap Efektif'
        : 'Bentuk Tabel Rekapitulasi Hari & Pekan Efektif';
    extraOpts.push(`Format Tampilan Hasil Generate: ${fmtLabel}`);
  }
  if (params.options?.targetRpeSemester) extraOpts.push(`Cakupan Semester RPE: ${params.options.targetRpeSemester}`);
  if (params.options?.jpPerMinggu) extraOpts.push(`Beban JP per Minggu Mata Pelajaran: ${params.options.jpPerMinggu} JP/minggu`);
  if (params.options?.jamCadangan !== undefined) extraOpts.push(`Alokasi Jam Cadangan (Penilaian/Remedial/Pengayaan): ${params.options.jamCadangan} JP`);

  const basePrompt = [
    `Tugas: Susun dokumen perangkat ajar jenis "${params.jenisDokumen}" dengan kualitas administrasi resmi guru Indonesia.`,
    effectiveDirective,
    depthInstruction(params.depth),
    extraOpts.length > 0 ? `Pengaturan Khusus:\n${extraOpts.join('\n')}` : '',
    '\nKonteks Pembelajaran:\n' +
      buildContextPromptBlock(params.context, scope, {
        targetPertemuan: params.options?.targetPertemuan,
        selectedTpCodes: params.options?.selectedTpCodes,
      }),
  ]
    .filter(Boolean)
    .join('\n\n');

  const enforceBoth = shouldEnforceTwoSemesters(params.jenisDokumen, params.context, params.options);
  const preferFastThinking =
    params.depth !== 'Lengkap' &&
    [
      'CP',
      'TP',
      'ATP',
      'PROTA',
      'PROMES',
      'KKTP',
      'Kalender Pendidikan',
      'RPE',
      'Administrasi Guru',
      'Laporan Hasil Belajar',
    ].includes(params.jenisDokumen);
  const thinkingConfig = resolveThinkingConfig(model, params.depth, preferFastThinking);
  const systemInstruction = buildMiSystemInstruction(params.context.kurikulum, params.context.fase);

  const overallStarted = Date.now();
  let data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt: basePrompt,
        systemInstruction,
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      const parsed = parseJsonSafe(text, validator, params.jenisDokumen);
      return normalizeGeneratedTotals(params.jenisDokumen, parsed);
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  if (enforceBoth && !hasBothSemesters(params.jenisDokumen, data)) {
    const remainingBudget = DEFAULT_TIMEOUT_MS - (Date.now() - overallStarted);
    if (remainingBudget >= 20_000) {
      const correctivePrompt = [
        basePrompt,
        `\nKOREKSI WAJIB: Dokumen "${params.jenisDokumen}" adalah dokumen TAHUNAN 1 tahun pelajaran penuh, tetapi hasil sebelumnya HANYA berisi 1 semester. Anda WAJIB melengkapi output sehingga memuat topik & alokasi JP untuk BOTH Semester "Ganjil" DAN Semester "Genap" secara proporsional (minimal 3 topik per semester)!`,
      ].join('\n\n');
      const retryThinking = resolveThinkingConfig(model, params.depth, true);
      data = await callWithRetry(
        async ({ abortSignal, timeoutMs }) => {
          const text = await executeStructuredPrompt({
            config: aiConfig,
            prompt: correctivePrompt,
            systemInstruction,
            schema,
            thinkingConfig: retryThinking,
            timeoutMs,
            abortSignal,
          });
          const retried = parseJsonSafe(text, validator, params.jenisDokumen);
          return normalizeGeneratedTotals(params.jenisDokumen, retried);
        },
        0,
        remainingBudget,
        aiConfig.providerLabel
      );
    }
  }

  if (
    params.jenisDokumen === 'Modul Ajar' &&
    ((params.options?.selectedTpCodes && params.options.selectedTpCodes.length > 0) ||
      params.options?.targetPertemuan)
  ) {
    const alignmentCheck = isModuleAlignedWithTp(
      data,
      params.options?.selectedTpCodes ?? [],
      params.options?.targetPertemuan
    );
    const remainingBudget = DEFAULT_TIMEOUT_MS - (Date.now() - overallStarted);
    if (!alignmentCheck.ok && remainingBudget >= 20_000) {
      const correctivePrompt = [
        basePrompt,
        `\nKOREKSI WAJIB KESESUAIAN TP/ATP: ${alignmentCheck.reason} Perbaiki output agar 100% sesuai dengan seluruh kode TP acuan dan jumlah pertemuan yang diminta!`,
      ].join('\n\n');
      const retryThinking = resolveThinkingConfig(model, params.depth, true);
      data = await callWithRetry(
        async ({ abortSignal, timeoutMs }) => {
          const text = await executeStructuredPrompt({
            config: aiConfig,
            prompt: correctivePrompt,
            systemInstruction,
            schema,
            thinkingConfig: retryThinking,
            timeoutMs,
            abortSignal,
          });
          const retried = parseJsonSafe(text, validator, params.jenisDokumen);
          return normalizeGeneratedTotals(params.jenisDokumen, retried);
        },
        0,
        remainingBudget,
        aiConfig.providerLabel
      );
    }
  }

  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}

// ---------------------------------------------------------------------------
// 2. revise-document (full or single section)
// ---------------------------------------------------------------------------
export async function reviseDocument(params: {
  jenisDokumen: string;
  currentData: Record<string, unknown>;
  instruction: string;
  targetSection?: string;
  context: LearningContextPayload;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;
  const scope = getDocumentScope(params.jenisDokumen);
  const systemInstruction = buildMiSystemInstruction(params.context.kurikulum, params.context.fase);

  if (params.targetSection) {
    const sectionSchema: Schema = {
      type: Type.OBJECT,
      properties: {
        sectionKey: { type: Type.STRING },
        updatedText: { type: Type.STRING },
      },
      required: ['sectionKey', 'updatedText'],
    };
    const sectionZod = z.object({
      sectionKey: z.string(),
      updatedText: z.string().min(2),
    });

    const prompt = [
      `Revisi bagian "${params.targetSection}" dari dokumen "${params.jenisDokumen}" sesuai instruksi guru.`,
      `Instruksi Revisi: ${params.instruction}`,
      `Konten bagian saat ini:\n${JSON.stringify(params.currentData[params.targetSection] ?? '', null, 2)}`,
      `Konteks Pembelajaran:\n${buildContextPromptBlock(params.context, scope)}`,
    ].join('\n\n');

    const fastThinking = resolveThinkingConfig(model, 'Ringkas', true);
    const data = await callWithRetry(
      async ({ abortSignal, timeoutMs }) => {
        const text = await executeStructuredPrompt({
          config: aiConfig,
          prompt,
          systemInstruction,
          schema: sectionSchema,
          thinkingConfig: fastThinking,
          timeoutMs,
          abortSignal,
        });
        return parseJsonSafe(text, sectionZod, `Revisi Bagian ${params.targetSection}`);
      },
      1,
      DEFAULT_TIMEOUT_MS,
      aiConfig.providerLabel
    );
    return { modelUsed: model, mode: 'section' as const, data: sanitizeStructuredStrings(data) };
  }

  const { schema, validator } = getDocumentSchemaAndValidator(params.jenisDokumen);
  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const revisionCurriculumRule =
    params.jenisDokumen === 'Modul Ajar'
      ? buildCurriculumModulAjarDirective(
          params.context,
          Math.max(1, Number(params.context.jumlahPertemuan) || 1)
        )
      : params.jenisDokumen === 'LKPD'
      ? `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.lkpdRules}`
      : params.jenisDokumen === 'Bahan Ajar'
      ? `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.bahanAjarRules}`
      : `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.systemRules}`;

  const prompt = [
    `Revisi dokumen "${params.jenisDokumen}" berikut sesuai instruksi guru sambil mempertahankan konsistensi kurikulum "${curriculumProfile.shortLabel}", konteks MI, dan cakupan waktunya.`,
    revisionCurriculumRule,
    `Instruksi Revisi: ${params.instruction}`,
    `Data Dokumen Saat Ini:\n${JSON.stringify(params.currentData).slice(0, 18000)}`,
    `Konteks Pembelajaran:\n${buildContextPromptBlock(params.context, scope)}`,
  ].join('\n\n');

  const reviseThinking = resolveThinkingConfig(model, 'Standar', true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction,
        schema,
        thinkingConfig: reviseThinking,
        timeoutMs,
        abortSignal,
      });
      const parsed = parseJsonSafe(text, validator, `Revisi ${params.jenisDokumen}`);
      return normalizeGeneratedTotals(params.jenisDokumen, parsed);
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, mode: 'full' as const, data: sanitizeStructuredStrings(data) };
}

// ---------------------------------------------------------------------------
// 3. analyze-document
// ---------------------------------------------------------------------------
export async function analyzeDocument(params: {
  title: string;
  textContent: string;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING },
      key_points: { type: Type.ARRAY, items: { type: Type.STRING } },
      detected_subject: { type: Type.STRING },
      detected_fase: { type: Type.STRING },
      alignment_notes: { type: Type.STRING },
    },
    required: ['summary', 'key_points', 'detected_subject', 'detected_fase', 'alignment_notes'],
  };

  const prompt = [
    `Analisis dokumen kurikulum/perangkat ajar berjudul "${params.title}" berikut secara objektif hanya berdasarkan isi teks yang diberikan.`,
    'Ekstrak: (1) ringkasan padat, (2) 5–10 poin penting CP/TP/materi/struktur, (3) mata pelajaran yang terdeteksi, (4) fase/kelas yang terdeteksi (A/B/C), dan (5) catatan keselarasan untuk perangkat ajar MI.',
    `Isi Teks Dokumen:\n${params.textContent.slice(0, 28000)}`,
  ].join('\n\n');

  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(),
        schema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, analysisOutputZod, 'Analisis Dokumen');
    },
    1,
    35_000,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data };
}

// ---------------------------------------------------------------------------
// 4. generate-assessment
// ---------------------------------------------------------------------------
export async function generateAssessment(params: {
  context: LearningContextPayload;
  jenisAsesmen: 'Diagnostik' | 'Formatif' | 'Sumatif';
  jumlahSoal: number;
  bentukSoal: string[];
  tingkatKesulitan: string;
  indikatorFokus?: string;
  depth?: DepthLevel;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;
  const count = Math.min(Math.max(1, params.jumlahSoal), 40);
  const shapes = params.bentukSoal.length > 0 ? params.bentukSoal : ['Pilihan Ganda', 'Uraian'];

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      materi_pokok: { type: Type.STRING },
      kisi_kisi: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nomor_soal: { type: Type.INTEGER },
            tujuan_pembelajaran: { type: Type.STRING },
            indikator_soal: { type: Type.STRING },
            bentuk_soal: { type: Type.STRING },
            level_kognitif: { type: Type.STRING },
            materi: { type: Type.STRING },
          },
          required: ['nomor_soal', 'tujuan_pembelajaran', 'indikator_soal', 'bentuk_soal', 'level_kognitif', 'materi'],
        },
      },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nomor_soal: { type: Type.INTEGER },
            bentuk_soal: { type: Type.STRING },
            level_kognitif: { type: Type.STRING },
            indikator_soal: { type: Type.STRING },
            tujuan_pembelajaran: { type: Type.STRING },
            pertanyaan: { type: Type.STRING },
            opsi_jawaban: { type: Type.ARRAY, items: { type: Type.STRING } },
            pasangan_menjodohkan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kiri: { type: Type.STRING },
                  kanan: { type: Type.STRING },
                },
                required: ['kiri', 'kanan'],
              },
            },
            kunci_jawaban: { type: Type.STRING },
            pembahasan: { type: Type.STRING },
            skor_maksimal: { type: Type.INTEGER },
          },
          required: [
            'nomor_soal',
            'bentuk_soal',
            'level_kognitif',
            'indikator_soal',
            'tujuan_pembelajaran',
            'pertanyaan',
            'opsi_jawaban',
            'pasangan_menjodohkan',
            'kunci_jawaban',
            'pembahasan',
            'skor_maksimal',
          ],
        },
      },
      rubrik_penilaian: { type: Type.STRING },
      pedoman_penskoran: { type: Type.STRING },
      analisis_hasil: { type: Type.STRING },
    },
    required: [
      'judul',
      'materi_pokok',
      'kisi_kisi',
      'questions',
      'rubrik_penilaian',
      'pedoman_penskoran',
      'analisis_hasil',
    ],
  };

  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes('MODUL AJAR INDUK'));

  const prompt = [
    `Susun paket Asesmen "${params.jenisAsesmen}" lengkap, profesional, dan siap cetak untuk SD/MI sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.asesmenRules,
    hasLinkedModule
      ? 'SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Seluruh isi kisi_kisi dan butir soal WAJIB diturunkan langsung dari Tujuan Pembelajaran (pertahankan kode TP seperti [TP-1]), materi bacaan, dan rancangan asesmen pada Modul Ajar Induk. DILARANG menguji materi di luar Modul Ajar.'
      : '',
    `Jumlah soal TEPAT: ${count} butir soal.`,
    `Bentuk soal yang harus digunakan: ${shapes.join(', ')}.`,
    `Tingkat kesulitan: ${params.tingkatKesulitan}.`,
    params.indikatorFokus ? `Indikator / Fokus Soal Tambahan: ${params.indikatorFokus}` : '',
    'ATURAN KETAT KUNCI JAWABAN & FORMAT:',
    '- Untuk Pilihan Ganda: isi opsi_jawaban dengan 4 pilihan berlabel "A. ...", "B. ...", "C. ...", "D. ..." (atau 3 pilihan A-C untuk Fase A kelas 1-2) dan kunci_jawaban WAJIB mencantumkan huruf + isi jawaban yang ada di opsi_jawaban.',
    '- Untuk PG Kompleks: isi opsi_jawaban dan sebutkan seluruh pilihan benar pada kunci_jawaban.',
    '- Untuk Benar/Salah: isi opsi_jawaban dengan ["Benar", "Salah"] dan kunci_jawaban salah satunya.',
    '- Untuk Menjodohkan: isi pasangan_menjodohkan minimal 3 pasangan {kiri, kanan} dan kunci_jawaban merinci pasangan benarnya.',
    '- Untuk Isian Singkat, Uraian, atau HOTS: isi opsi_jawaban=[] dan pasangan_menjodohkan=[], serta tulis kunci_jawaban + poin penilaian secara jelas.',
    `- Pastikan kisi_kisi berjumlah TEPAT ${count} baris, selaras dengan nomor_soal 1..${count}, serta rubrik_penilaian, pedoman_penskoran, dan analisis_hasil mengikuti ketentuan ${curriculumProfile.shortLabel}.`,
    depthInstruction(params.depth),
    '\nKonteks Pembelajaran:\n' + buildContextPromptBlock(params.context),
  ]
    .filter(Boolean)
    .join('\n\n');

  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      const parsed = parseJsonSafe(text, assessmentOutputZod, 'Asesmen');
      for (const q of parsed.questions) {
        if (!q.kunci_jawaban || q.kunci_jawaban.trim().length === 0) {
          throw new Error(`Soal nomor ${q.nomor_soal} tidak memiliki kunci jawaban yang valid.`);
        }
        if (q.bentuk_soal.toLowerCase().includes('pilihan ganda') && q.opsi_jawaban.length < 3) {
          throw new Error(`Soal Pilihan Ganda nomor ${q.nomor_soal} harus memiliki minimal 3 opsi jawaban.`);
        }
      }
      return parsed;
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}

// ---------------------------------------------------------------------------
// 5. generate-worksheet (LKPD)
// ---------------------------------------------------------------------------
export async function generateWorksheet(params: {
  context: LearningContextPayload;
  depth?: DepthLevel;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      identitas_siswa: { type: Type.STRING },
      tujuan_pembelajaran: { type: Type.STRING },
      petunjuk_pengerjaan: { type: Type.STRING },
      alat_bahan: { type: Type.ARRAY, items: { type: Type.STRING } },
      materi_singkat: { type: Type.STRING },
      langkah_kegiatan: { type: Type.ARRAY, items: { type: Type.STRING } },
      aktivitas_individu: { type: Type.STRING },
      aktivitas_kelompok: { type: Type.STRING },
      pertanyaan_panduan: { type: Type.ARRAY, items: { type: Type.STRING } },
      kesimpulan: { type: Type.STRING },
      refleksi_siswa: { type: Type.STRING },
    },
    required: [
      'judul',
      'identitas_siswa',
      'tujuan_pembelajaran',
      'petunjuk_pengerjaan',
      'alat_bahan',
      'materi_singkat',
      'langkah_kegiatan',
      'aktivitas_individu',
      'aktivitas_kelompok',
      'pertanyaan_panduan',
      'kesimpulan',
      'refleksi_siswa',
    ],
  };

  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes('MODUL AJAR INDUK'));

  const prompt = [
    `Susun Lembar Kerja Peserta Didik (LKPD) 12 komponen yang profesional, menarik, dan ramah usia anak SD/MI sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.lkpdRules,
    hasLinkedModule
      ? 'SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Pertahankan kode & rumusan tujuan_pembelajaran dari Modul Ajar, sesuaikan alat_bahan dengan sarana_prasarana modul, turunkan langkah_kegiatan & aktivitas sesuai sintaks model pembelajaran dan pertemuan pada modul, serta selaraskan dengan draf LKPD ringkas modul.'
      : '',
    'Wajib mencakup 12 komponen lengkap: Judul, Identitas siswa, Tujuan pembelajaran, Petunjuk pengerjaan, Alat & bahan, Materi singkat, Langkah kegiatan terurut, Aktivitas individu, Aktivitas kelompok, Pertanyaan panduan, Kolom kesimpulan isian siswa, dan Refleksi siswa.',
    depthInstruction(params.depth),
    '\nKonteks Pembelajaran:\n' + buildContextPromptBlock(params.context),
  ]
    .filter(Boolean)
    .join('\n\n');

  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, worksheetOutputZod, 'LKPD');
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}

// ---------------------------------------------------------------------------
// 6. generate-teaching-material (Bahan Ajar)
// ---------------------------------------------------------------------------
export async function generateTeachingMaterial(params: {
  context: LearningContextPayload;
  depth?: DepthLevel;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      bab_materi: { type: Type.STRING },
      ringkasan_materi: { type: Type.STRING },
      penjelasan_konsep: { type: Type.STRING },
      contoh_penerapan: { type: Type.STRING },
      aktivitas_belajar: { type: Type.STRING },
      latihan_soal: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            soal: { type: Type.STRING },
            petunjuk_jawaban: { type: Type.STRING },
          },
          required: ['soal', 'petunjuk_jawaban'],
        },
      },
      glosarium: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            istilah: { type: Type.STRING },
            arti: { type: Type.STRING },
          },
          required: ['istilah', 'arti'],
        },
      },
      rangkuman: { type: Type.STRING },
      refleksi: { type: Type.STRING },
    },
    required: [
      'judul',
      'bab_materi',
      'ringkasan_materi',
      'penjelasan_konsep',
      'contoh_penerapan',
      'aktivitas_belajar',
      'latihan_soal',
      'glosarium',
      'rangkuman',
      'refleksi',
    ],
  };

  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes('MODUL AJAR INDUK'));

  const prompt = [
    `Susun Bahan Ajar Siswa SD/MI yang jelas, mendalam, komunikatif, dan sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.bahanAjarRules,
    hasLinkedModule
      ? 'SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Pastikan seluruh topik pertemuan dan TP pada Modul Ajar teruraikan tuntas dalam penjelasan_konsep, kembangkan bahan bacaan dasar modul, pertahankan dan lengkapi istilah glosarium modul, serta susun latihan_soal yang menguji ketercapaian TP dan asesmen formatif modul.'
      : '',
    'Wajib mencakup: Judul, Bab/Materi pokok, Ringkasan materi, Penjelasan konsep sistematis, Contoh penerapan sehari-hari, Aktivitas belajar siswa, Latihan soal (minimal 5 soal) beserta petunjuk jawaban, Glosarium (minimal 5 istilah), Rangkuman, dan Refleksi.',
    depthInstruction(params.depth),
    '\nKonteks Pembelajaran:\n' + buildContextPromptBlock(params.context),
  ]
    .filter(Boolean)
    .join('\n\n');

  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, teachingMaterialOutputZod, 'Bahan Ajar');
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}

// ---------------------------------------------------------------------------
// 7. AI Assistant Chat Guru MI
// ---------------------------------------------------------------------------
export async function chatAssistant(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: LearningContextPayload;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      reply: { type: Type.STRING },
      suggested_doc_type: { type: Type.STRING },
    },
    required: ['reply', 'suggested_doc_type'],
  };
  const chatZod = z.object({
    reply: z.string().min(1),
    suggested_doc_type: z.string(),
  });

  const sysLines = [
    buildMiSystemInstruction(params.context?.kurikulum, params.context?.fase),
    'Anda bertindak sebagai Asisten Pribadi Guru Madrasah Ibtidaiyah (AI Assistant SIPENA-MISP).',
    'Anda dapat membantu tanya jawab kurikulum MI, menyusun draf materi/soal/LKPD, merevisi teks perangkat ajar, menganalisis dokumen, dan merekomendasikan metode/aktivitas pembelajaran aktif.',
    'Isi field suggested_doc_type dengan salah satu jenis dokumen paling relevan ("CP", "TP", "ATP", "PROTA", "PROMES", "KKTP", "Modul Ajar", "Asesmen", "LKPD", "Bahan Ajar", "Administrasi Guru", atau "" jika hanya diskusi singkat).',
  ];

  if (params.context) {
    sysLines.push('\nKonteks Pembelajaran Aktif Guru:\n' + buildContextPromptBlock(params.context));
  }

  const historyText = params.history
    .slice(-10)
    .map((h) => `${h.role === 'user' ? 'Guru' : 'Asisten'}: ${h.content}`)
    .join('\n\n');

  const fullPrompt = historyText
    ? `Riwayat Percakapan:\n${historyText}\n\nPertanyaan/Instruksi Terbaru Guru:\n${params.message}`
    : params.message;

  const thinkingConfig = resolveThinkingConfig(model, 'Ringkas', true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt: fullPrompt,
        systemInstruction: sysLines.join('\n'),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, chatZod, 'AI Assistant');
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data };
}

// ---------------------------------------------------------------------------
// 8. Generate Student Report Descriptions (Laporan Hasil Belajar)
// ---------------------------------------------------------------------------
export interface StudentScorePromptInput {
  id: string;
  nama_siswa: string;
  nilai_formatif: number;
  nilai_sumatif: number;
  nilai_keterampilan: number;
  nilai_sas?: number;
  sumatif_bab_summary?: string;
  nilai_sikap: string;
  nilai_akhir: number;
  predikat: string;
  status_kktp: 'Tuntas' | 'Perlu Bimbingan';
}

export async function generateStudentReportDescriptions(params: {
  mapel: string;
  kelas: string;
  fase: string;
  semester: string;
  kkm: number;
  materiPokok?: string;
  students: StudentScorePromptInput[];
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      students: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            deskripsi_capaian: { type: Type.STRING },
            catatan_guru: { type: Type.STRING },
          },
          required: ['id', 'deskripsi_capaian', 'catatan_guru'],
        },
      },
      catatan_kelas: { type: Type.STRING },
    },
    required: ['students', 'catatan_kelas'],
  };

  const reportZod = z.object({
    students: z.array(
      z.object({
        id: z.string(),
        deskripsi_capaian: z.string(),
        catatan_guru: z.string(),
      })
    ),
    catatan_kelas: z.string(),
  });

  const tuntasCount = params.students.filter((s) => s.status_kktp === 'Tuntas').length;
  const studentRowsText = params.students
    .map((s, i) => {
      if (s.nilai_sas !== undefined) {
        const babText = s.sumatif_bab_summary ? ` (${s.sumatif_bab_summary})` : '';
        return `${i + 1}. [id=${s.id}] ${s.nama_siswa} | Rata2 Sumatif=${s.nilai_sumatif}${babText}, SAS=${s.nilai_sas}, Sikap=${s.nilai_sikap}, Nilai Akhir=${s.nilai_akhir}, Predikat=${s.predikat}, Status=${s.status_kktp}`;
      }
      return `${i + 1}. [id=${s.id}] ${s.nama_siswa} | Formatif=${s.nilai_formatif}, Sumatif=${s.nilai_sumatif}, Keterampilan=${s.nilai_keterampilan}, Sikap=${s.nilai_sikap}, Nilai Akhir=${s.nilai_akhir}, Predikat=${s.predikat}, Status=${s.status_kktp}`;
    })
    .join('\n');

  const prompt = [
    `Susun deskripsi capaian kompetensi rapor dan catatan guru yang objektif, hangat, dan konstruktif untuk siswa Madrasah Ibtidaiyah.`,
    `Mata Pelajaran: ${params.mapel}`,
    `Kelas / Fase: ${params.kelas} (Fase ${params.fase})`,
    `Semester: ${params.semester} | KKM/KKTP Acuan: ${params.kkm}`,
    params.materiPokok ? `Fokus Materi: ${params.materiPokok}` : '',
    `Rekap Ketuntasan Kelas: ${tuntasCount} dari ${params.students.length} siswa Tuntas.`,
    `\nData Nilai Asli Siswa (DILARANG mengarang siswa baru atau mengubah angka nilai):\n${studentRowsText}`,
    `\nATURAN KETAT:\n- Kembalikan tepat ${params.students.length} item pada array students dengan field "id" PERSIS sama seperti input [id=...].\n- deskripsi_capaian (2-3 kalimat) wajib mencerminkan kekuatan dan area penguatan siswa berdasarkan nilai sumatif/asesmen dan sikap yang diberikan.\n- catatan_guru (1-2 kalimat) memberikan motivasi konkret atau langkah pendampingan.\n- catatan_kelas (1 paragraf ringkas) merangkum analisis ketuntasan kelas dan rekomendasi tindak lanjut guru (remedial/pengayaan).`,
  ]
    .filter(Boolean)
    .join('\n');

  const thinkingConfig = resolveThinkingConfig(model, 'Ringkas', true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(
          'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          params.fase
        ),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, reportZod, 'Laporan Hasil Belajar');
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data };
}

export interface LearningGameGenInput {
  jenisGame: string;
  jumlahSoal: number;
  kesulitan: string;
  mapel: string;
  materi: string;
  tujuanPembelajaran: string;
  sourceContentText?: string;
  modelName?: string;
  userId?: string;
  geminiKeyMode?: GeminiKeyMode;
  customApiKey?: string;
}

const learningGameGenOutputZod = z.object({
  daftar_pertanyaan: z.array(
    z.object({
      pertanyaan: z.string().min(5),
      opsi: z.array(z.string()).optional(),
      jawaban_benar: z.union([z.number().int().min(0), z.string()]),
      pembahasan: z.string().min(3),
    })
  ).min(1),
});

export async function generateLearningGame(params: LearningGameGenInput) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey,
  });
  const model = aiConfig.model;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      daftar_pertanyaan: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            pertanyaan: { type: Type.STRING },
            opsi: { type: Type.ARRAY, items: { type: Type.STRING } },
            jawaban_benar: { type: Type.INTEGER },
            pembahasan: { type: Type.STRING },
          },
          required: ['pertanyaan', 'jawaban_benar', 'pembahasan'],
        },
      },
    },
    required: ['daftar_pertanyaan'],
  };

  const prompt = [
    `Buatlah daftar soal/tantangan game pembelajaran interaktif Madrasah Ibtidaiyah (MI) yang akurat, edukatif, dan sesuai kurikulum resmi.`,
    `Jenis Game: ${params.jenisGame}`,
    `Jumlah Soal Wajib: ${params.jumlahSoal}`,
    `Tingkat Kesulitan: ${params.kesulitan}`,
    `Mata Pelajaran: ${params.mapel}`,
    `Materi Pokok: ${params.materi}`,
    `Tujuan Pembelajaran (TP): ${params.tujuanPembelajaran}`,
    params.sourceContentText ? `\nSumber Materi / Dokumen Terkait:\n${params.sourceContentText.slice(0, 10000)}` : '',
    `\nATURAN KETAT:\n- Buat tepat ${params.jumlahSoal} butir soal.\n- Setiap soal wajib memiliki pertanyaan yang jelas sesuai materi MI.\n- Jika jenis game kuis pilihan ganda atau benar/salah, berikan array "opsi" (misal 4 opsi A-D untuk pilihan ganda atau ["Benar", "Salah"] untuk benar/salah) dan "jawaban_benar" berupa indeks angka 0, 1, 2, atau 3.\n- Berikan "pembahasan" ringkas yang mengaitkan jawaban dengan tujuan pembelajaran.\n- Jangan mengarang informasi di luar konteks materi sumber.`,
  ].filter(Boolean).join('\n');

  const thinkingConfig = resolveThinkingConfig(model, 'Standar', true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction('Kurikulum Madrasah Terbaru (KMA 1503/2025)', 'B'),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal,
      });
      return parseJsonSafe(text, learningGameGenOutputZod, 'AI Game Generator');
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );

  return { modelUsed: model, data };
}

export async function testApiKey(params: {
  mode?: GeminiKeyMode;
  apiKey?: string;
  modelName?: string;
}) {
  const mode: GeminiKeyMode = params.mode === 'custom' ? 'custom' : 'default';
  const cleanKey = (params.apiKey ?? '').trim();
  if (mode === 'custom' && !cleanKey) {
    throw Object.assign(new Error('API Key Kustom Gemini belum diisi.'), { statusCode: 400 });
  }
  const config = await resolveUserAiConfig({
    keyMode: mode,
    overrideApiKey: mode === 'custom' ? cleanKey : undefined,
    requestedModel: params.modelName,
  });
  try {
    return await withTimeout(() => executePlainConnectionTest(config), 35_000);
  } catch (err) {
    throw formatUniversalAiError(err, config.providerLabel);
  }
}



