import { apiRequest } from '../lib/apiClient';
import type { StudentReport } from '../types/database';
import {
  formativeReportToBlocks,
  studentReportToBlocks,
  type FormativeTpRefItem,
} from '../utils/documentBlocks';
import {
  safeDocStatus,
  safeOptId,
  safeReqFase,
  safeReqSemester,
  safeReqStr,
  safeStr,
} from '../utils/firestoreSanitize';
import { dedupeClassText } from '../utils/format';
import { syncToArchiveDocument } from './curriculumDataService';

const COLLECTION = 'student_reports';

function sanitizeTpScores(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 50);
  const cleaned: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of entries) {
    const key = String(k || '').trim().slice(0, 60);
    if (!key) continue;
    const num = Number(v);
    if (!Number.isFinite(num)) continue;
    cleaned[key] = Math.min(Math.max(0, Math.round(num * 10) / 10), 100);
    count++;
  }
  return count > 0 ? cleaned : undefined;
}

function sanitizeSumatifBab(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 24);
  const cleaned: Record<string, number> = {};
  let count = 0;
  for (const [k, v] of entries) {
    const key = String(k || '').trim().slice(0, 30);
    if (!key) continue;
    const num = Number(v);
    if (!Number.isFinite(num)) continue;
    cleaned[key] = Math.min(Math.max(0, Math.round(num * 10) / 10), 100);
    count++;
  }
  return count > 0 ? cleaned : undefined;
}

export const studentReportService = {
  async list(_userId: string): Promise<StudentReport[]> {
    const res = await apiRequest<{ data: StudentReport[] }>('/api/db/student-reports');
    return res.data;
  },

  async save(
    userId: string,
    payload: Omit<StudentReport, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    metaNames?: {
      className?: string;
      subjectName?: string;
      academicYearName?: string;
      formativeTpItems?: FormativeTpRefItem[];
    },
    existingId?: string,
    options?: { upsertBySlot?: boolean }
  ): Promise<StudentReport> {
    const baseVer = Math.max(1, Math.round(Number(payload.version_number) || 1));
    const versionNum = existingId ? Math.min(baseVer + 1, 1000) : 1;
    const rawStudents = Array.isArray(payload.students) ? payload.students : [];
    const sanitizedStudents = rawStudents.slice(0, 60).map((s) => {
      const tpScores = sanitizeTpScores(s.tp_scores);
      const sumatifBab = sanitizeSumatifBab(s.sumatif_bab);
      const hasSas =
        s.nilai_sas !== undefined &&
        s.nilai_sas !== null &&
        Number.isFinite(Number(s.nilai_sas));
      const safeSas = hasSas
        ? Math.min(Math.max(0, Math.round(Number(s.nilai_sas) * 10) / 10), 100)
        : undefined;
      return {
        id: String(s.id || Math.random().toString(36).slice(2, 9)).slice(0, 60),
        nama_siswa: String(s.nama_siswa || '').trim().slice(0, 120),
        nisn: String(s.nisn || '').trim().slice(0, 30),
        ...(tpScores ? { tp_scores: tpScores } : {}),
        ...(sumatifBab ? { sumatif_bab: sumatifBab } : {}),
        nilai_formatif: Math.min(Math.max(0, Number(s.nilai_formatif) || 0), 100),
        nilai_sumatif: Math.min(Math.max(0, Number(s.nilai_sumatif) || 0), 100),
        nilai_keterampilan: Math.min(Math.max(0, Number(s.nilai_keterampilan) || 0), 100),
        ...(safeSas !== undefined ? { nilai_sas: safeSas } : {}),
        nilai_sikap: String(s.nilai_sikap || 'Baik').slice(0, 40),
        nilai_akhir: Math.min(Math.max(0, Number(s.nilai_akhir) || 0), 100),
        predikat: String(s.predikat || 'B').slice(0, 10),
        status_kktp: (s.status_kktp === 'Tuntas' ? 'Tuntas' : 'Perlu Bimbingan') as
          | 'Tuntas'
          | 'Perlu Bimbingan',
        deskripsi_capaian: String(s.deskripsi_capaian || '').slice(0, 1200),
        catatan_guru: String(s.catatan_guru || '').slice(0, 800),
      };
    });

    const safeJudul = dedupeClassText(
      safeReqStr(payload.judul, 'Nilai Asesmen Formatif Siswa MI', 3, 200)
    );
    const safeSem = safeReqSemester(payload.semester, 'Ganjil');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeKkm = Math.min(Math.max(0, Math.round(Number(payload.kkm) || 75)), 100);
    const safeJumlahBab = Math.min(Math.max(1, Math.round(Number(payload.jumlah_bab) || 4)), 15);
    const safeBobotF = Math.min(Math.max(0, Math.round(Number(payload.bobot_formatif) || 0)), 100);
    const safeBobotS = Math.min(
      Math.max(0, Math.round(Number(payload.bobot_sumatif ?? 50) || 0)),
      100
    );
    const safeBobotK = Math.min(
      Math.max(0, Math.round(Number(payload.bobot_keterampilan) || 0)),
      100
    );
    const safeBobotSas = Math.min(
      Math.max(0, Math.round(Number(payload.bobot_sas ?? 50) || 0)),
      100
    );

    const blocks = metaNames?.formativeTpItems
      ? formativeReportToBlocks(
          {
            ...payload,
            semester: safeSem,
            fase: safeFaseVal,
            status: safeStatus,
            judul: safeJudul,
            kkm: safeKkm,
            jumlah_bab: safeJumlahBab,
            bobot_formatif: safeBobotF,
            bobot_sumatif: safeBobotS,
            bobot_keterampilan: safeBobotK,
            bobot_sas: safeBobotSas,
            students: sanitizedStudents,
          },
          metaNames,
          metaNames.formativeTpItems
        )
      : studentReportToBlocks(
          {
            ...payload,
            semester: safeSem,
            fase: safeFaseVal,
            status: safeStatus,
            judul: safeJudul,
            kkm: safeKkm,
            jumlah_bab: safeJumlahBab,
            bobot_formatif: safeBobotF,
            bobot_sumatif: safeBobotS,
            bobot_keterampilan: safeBobotK,
            bobot_sas: safeBobotSas,
            students: sanitizedStudents,
          },
          metaNames
        );

    const tuntasCount = sanitizedStudents.filter((s) => s.status_kktp === 'Tuntas').length;
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'Laporan Hasil Belajar',
      meta: {
        madrasah_id: payload.madrasah_id,
        teacher_id: payload.teacher_id,
        academic_year_id: payload.academic_year_id,
        class_id: payload.class_id,
        subject_id: payload.subject_id,
        semester: safeSem,
        fase: safeFaseVal,
        status: safeStatus,
        ringkasan: `${sanitizedStudents.length} siswa · ${tuntasCount} Tuntas · KKM ${safeKkm}`,
      },
      versionNumber: versionNum,
      changeNote: metaNames?.formativeTpItems
        ? 'Nilai asesmen formatif per TP diperbarui.'
        : 'Rekap nilai Sumatif per BAB & SAS diperbarui.',
      contentBlocks: blocks,
      linkedSourceCollection: COLLECTION,
      linkedSourceId: existingId ?? null,
    });

    const data = {
      document_id: docId,
      madrasah_id: safeOptId(payload.madrasah_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      class_id: safeOptId(payload.class_id),
      subject_id: safeOptId(payload.subject_id),
      teacher_id: safeOptId(payload.teacher_id),
      semester: safeSem,
      fase: safeFaseVal,
      judul: safeJudul,
      kkm: safeKkm,
      jumlah_bab: safeJumlahBab,
      bobot_formatif: safeBobotF,
      bobot_sumatif: safeBobotS,
      bobot_keterampilan: safeBobotK,
      bobot_sas: safeBobotSas,
      students: sanitizedStudents,
      catatan_kelas: safeStr(payload.catatan_kelas, 5000),
      status: safeStatus,
      version_number: versionNum,
    };

    if (existingId) {
      const res = await apiRequest<{ data: StudentReport }>(
        `/api/db/student-reports/${encodeURIComponent(existingId)}`,
        { method: 'PUT', body: data }
      );
      return res.data;
    }

    const res = await apiRequest<{ data: StudentReport }>('/api/db/student-reports', {
      method: 'POST',
      body: {
        ...data,
        upsertBySlot: Boolean(options?.upsertBySlot),
      },
    });
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/db/student-reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
