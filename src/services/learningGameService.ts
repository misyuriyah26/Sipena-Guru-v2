import { apiRequest } from '../lib/apiClient';
import type {
  LearningGame,
  LearningGameDifficulty,
  LearningGamePublishStatus,
  LearningGameQuestion,
  LearningGameSettings,
  LearningGameSourceCollection,
  LearningGameType,
} from '../types/database';
import {
  safeInt,
  safeNullableStr,
  safeOptId,
  safeReqFase,
  safeReqStr,
  safeStr,
} from '../utils/firestoreSanitize';

export type LearningGameInput = Omit<
  LearningGame,
  'id' | 'userId' | 'createdAt' | 'updatedAt'
>;

const VALID_GAME_TYPES: ReadonlySet<LearningGameType> = new Set([
  'kuis_pilihan_ganda',
  'benar_salah',
  'cocokkan_pasangan',
  'teka_teki_kata',
  'roda_keberuntungan',
  'memory_card',
  'petualangan_edukasi',
]);

const VALID_SOURCE_COLLECTIONS: ReadonlySet<LearningGameSourceCollection> = new Set([
  'learning_objectives',
  'learning_sequences',
  'teaching_modules',
  'teaching_materials',
]);

function sanitizeGameType(val: unknown): LearningGameType {
  if (typeof val === 'string' && VALID_GAME_TYPES.has(val as LearningGameType)) {
    return val as LearningGameType;
  }
  return 'kuis_pilihan_ganda';
}

function sanitizeDifficulty(val: unknown): LearningGameDifficulty {
  if (val === 'Mudah' || val === 'Sedang' || val === 'Menantang') {
    return val;
  }
  return 'Sedang';
}

function sanitizePublishStatus(val: unknown): LearningGamePublishStatus {
  if (val === 'Draft' || val === 'Publik' || val === 'Diarsipkan') {
    return val;
  }
  return 'Draft';
}

function sanitizeSourceCollection(val: unknown): LearningGameSourceCollection | null {
  if (
    typeof val === 'string' &&
    VALID_SOURCE_COLLECTIONS.has(val as LearningGameSourceCollection)
  ) {
    return val as LearningGameSourceCollection;
  }
  return null;
}

function sanitizeQuestions(raw: unknown): LearningGameQuestion[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 30).map((item, idx) => {
    const q = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const opsi = Array.isArray(q.opsi)
      ? q.opsi.slice(0, 6).map((opt) => safeStr(opt, 300))
      : undefined;
    const rawAnswer = q.jawaban_benar;
    const jawaban_benar =
      typeof rawAnswer === 'number' && Number.isFinite(rawAnswer)
        ? Math.max(0, Math.round(rawAnswer))
        : safeStr(rawAnswer ?? 0, 300);

    const out: LearningGameQuestion = {
      pertanyaan: safeReqStr(q.pertanyaan, `Pertanyaan ${idx + 1}`, 1, 1500),
      jawaban_benar,
    };
    if (opsi && opsi.length > 0) {
      out.opsi = opsi;
    }
    const pembahasan = safeStr(q.pembahasan, 1500).trim();
    if (pembahasan) {
      out.pembahasan = pembahasan;
    }
    return out;
  });
}

function sanitizeSettings(raw: unknown): LearningGameSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    waktu_detik: safeInt(s.waktu_detik, 30, 5, 600),
    acak_soal: s.acak_soal !== undefined ? Boolean(s.acak_soal) : true,
    tampilkan_pembahasan:
      s.tampilkan_pembahasan !== undefined ? Boolean(s.tampilkan_pembahasan) : true,
  };
}

function normalizeGamePayload(payload: Partial<LearningGameInput>): LearningGameInput {
  const rawAvg = Number(payload.nilai_rata_rata ?? 0);
  const nilaiRata = Number.isFinite(rawAvg)
    ? Math.min(100, Math.max(0, Math.round(rawAvg * 10) / 10))
    : 0;

  return {
    judul: safeReqStr(payload.judul, 'Game Pembelajaran MI', 2, 200),
    class_id: safeOptId(payload.class_id),
    subject_id: safeOptId(payload.subject_id),
    fase: safeReqFase(payload.fase, 'B'),
    tp_id: safeOptId(payload.tp_id),
    atp_id: safeOptId(payload.atp_id),
    tp_kode: safeNullableStr(payload.tp_kode, 60),
    module_id: safeOptId(payload.module_id),
    material_id: safeOptId(payload.material_id),
    source_collection: sanitizeSourceCollection(payload.source_collection),
    source_id: safeOptId(payload.source_id),
    kelas: safeStr(payload.kelas, 100),
    mata_pelajaran: safeStr(payload.mata_pelajaran, 150),
    materi: safeStr(payload.materi, 500),
    tujuan_pembelajaran: safeStr(payload.tujuan_pembelajaran, 3000),
    jenis_game: sanitizeGameType(payload.jenis_game),
    tingkat_kesulitan: sanitizeDifficulty(payload.tingkat_kesulitan),
    daftar_pertanyaan: sanitizeQuestions(payload.daftar_pertanyaan),
    pengaturan_permainan: sanitizeSettings(payload.pengaturan_permainan),
    status_publikasi: sanitizePublishStatus(payload.status_publikasi),
    game_code: safeReqStr(payload.game_code, 'MI-GAME', 4, 40),
    total_dimainkan: safeInt(payload.total_dimainkan, 0, 0, 1000000),
    nilai_rata_rata: nilaiRata,
  };
}

export const learningGameService = {
  async list(
    _userId: string,
    filters?: { classId?: string; subjectId?: string; status?: string }
  ): Promise<LearningGame[]> {
    const params = new URLSearchParams();
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.subjectId) params.set('subjectId', filters.subjectId);
    if (filters?.status) params.set('status', filters.status);
    const qs = params.toString();
    const res = await apiRequest<{ data: LearningGame[] }>(
      `/api/db/learning-games${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async create(_userId: string, payload: Partial<LearningGameInput>): Promise<LearningGame> {
    const clean = normalizeGamePayload(payload);
    const res = await apiRequest<{ data: LearningGame }>('/api/db/learning-games', {
      method: 'POST',
      body: clean,
    });
    return res.data;
  },

  async update(
    _userId: string,
    id: string,
    payload: Partial<LearningGameInput>
  ): Promise<LearningGame> {
    const clean = normalizeGamePayload(payload);
    const res = await apiRequest<{ data: LearningGame }>(
      `/api/db/learning-games/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: clean,
      }
    );
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/learning-games/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
