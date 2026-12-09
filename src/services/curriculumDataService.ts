import { apiRequest } from '../lib/apiClient';
import type {
  AcademicCalendar,
  AnnualProgram,
  Assessment,
  AssessmentQuestion,
  DocumentBlock,
  DocumentRelationship,
  DocumentStatus,
  EffectiveWeekPlan,
  FaseType,
  LearningCriterion,
  LearningObjective,
  LearningOutcome,
  LearningSequence,
  SemesterProgram,
  SemesterType,
  TeacherJournal,
  TeachingMaterial,
  TeachingModule,
  TemplateRecord,
  Worksheet,
} from '../types/database';
import {
  assessmentToBlocks,
  atpToBlocks,
  cpToBlocks,
  journalToBlocks,
  kaldikToBlocks,
  kktpToBlocks,
  materialToBlocks,
  moduleToBlocks,
  promesToBlocks,
  protaToBlocks,
  rpeToBlocks,
  tpToBlocks,
  worksheetToBlocks,
} from '../utils/documentBlocks';
import {
  safeDepthLevel,
  safeDocStatus,
  safeFase,
  safeInt,
  safeNullableStr,
  safeOptId,
  safeOptInt,
  safeReqFase,
  safeReqSemester,
  safeReqStr,
  safeReqTemplateStyle,
  safeSemester,
  safeStr,
  safeStrList,
} from '../utils/firestoreSanitize';
import { dedupeClassText } from '../utils/format';

// ---------------------------------------------------------------------------
// Shared Archive & Relationship Sync Helpers
// ---------------------------------------------------------------------------
export interface ArchiveLinkMeta {
  madrasah_id?: string | null;
  teacher_id?: string | null;
  academic_year_id?: string | null;
  class_id?: string | null;
  subject_id?: string | null;
  learning_context_id?: string | null;
  semester?: SemesterType | null;
  fase?: FaseType | null;
  ringkasan?: string | null;
  status?: DocumentStatus;
}

function normalizeSafeTitle(raw: unknown, fallbackLabel: string): string {
  return safeReqStr(raw, fallbackLabel, 3, 200);
}

function nextVersionNumber(existingId?: string, rawVersion?: unknown): number {
  if (!existingId) return 1;
  const base = safeInt(rawVersion, 1, 1, 999);
  return Math.min(base + 1, 1000);
}

export async function syncToArchiveDocument(params: {
  userId: string;
  existingDocumentId?: string | null;
  judul: string;
  jenisDokumen: string;
  meta: ArchiveLinkMeta;
  versionNumber: number;
  changeNote?: string;
  contentBlocks?: DocumentBlock[];
  linkedSourceCollection?: string | null;
  linkedSourceId?: string | null;
}): Promise<string> {
  const res = await apiRequest<{ documentId: string }>('/api/db/archive/sync', {
    method: 'POST',
    body: {
      existingDocumentId: params.existingDocumentId,
      judul: dedupeClassText(params.judul),
      jenisDokumen: params.jenisDokumen,
      meta: params.meta,
      versionNumber: params.versionNumber,
      changeNote: params.changeNote,
      contentBlocks: params.contentBlocks,
      linkedSourceCollection: params.linkedSourceCollection,
      linkedSourceId: params.linkedSourceId,
    },
  });
  return res.documentId;
}

export async function recordDocumentRelationship(params: {
  userId: string;
  sourceCollection: string;
  sourceId: string;
  sourceTitle: string;
  sourceType: string;
  sourceUpdatedAt: string;
  targetCollection: string;
  targetId: string;
  targetTitle: string;
  targetType: string;
}): Promise<void> {
  await apiRequest('/api/db/relationships', {
    method: 'POST',
    body: {
      sourceCollection: params.sourceCollection,
      sourceId: params.sourceId,
      sourceTitle: params.sourceTitle,
      sourceType: params.sourceType,
      sourceUpdatedAt: params.sourceUpdatedAt,
      targetCollection: params.targetCollection,
      targetId: params.targetId,
      targetTitle: params.targetTitle,
      targetType: params.targetType,
    },
  });
}

export interface UpstreamStatusInfo {
  isOutdated: boolean;
  sourceId: string;
  sourceCollection: string;
  sourceTitle: string;
  sourceType: string;
  sourceLatestUpdatedAt: string;
  recordedSourceUpdatedAt: string;
}

export async function checkUpstreamStatus(params: {
  userId: string;
  sourceCollection: string;
  sourceId: string | null | undefined;
  recordedSourceUpdatedAt: string | null | undefined;
  sourceTypeLabel: string;
}): Promise<UpstreamStatusInfo | null> {
  if (!params.sourceId) return null;
  try {
    const q = new URLSearchParams({
      sourceCollection: params.sourceCollection,
      sourceId: params.sourceId,
      recordedSourceUpdatedAt: params.recordedSourceUpdatedAt || '',
      sourceTypeLabel: params.sourceTypeLabel,
    });
    const res = await apiRequest<{ data: UpstreamStatusInfo | null }>(
      `/api/db/upstream-status?${q.toString()}`
    );
    return res.data;
  } catch {
    return null;
  }
}

export async function listRelationships(_userId: string): Promise<DocumentRelationship[]> {
  const res = await apiRequest<{ data: DocumentRelationship[] }>('/api/db/relationships');
  return res.data;
}

// ---------------------------------------------------------------------------
// Generic Helpers
// ---------------------------------------------------------------------------
async function listEntity<T>(entity: string): Promise<T[]> {
  const res = await apiRequest<{ data: T[] }>(`/api/db/curriculum/${encodeURIComponent(entity)}`);
  return res.data;
}

async function saveEntity<T>(
  entity: string,
  data: Record<string, unknown>,
  existingId?: string
): Promise<T> {
  if (existingId) {
    const res = await apiRequest<{ data: T }>(
      `/api/db/curriculum/${encodeURIComponent(entity)}/${encodeURIComponent(existingId)}`,
      { method: 'PUT', body: data }
    );
    return res.data;
  }
  const res = await apiRequest<{ data: T }>(`/api/db/curriculum/${encodeURIComponent(entity)}`, {
    method: 'POST',
    body: data,
  });
  return res.data;
}

async function removeEntity(entity: string, id: string): Promise<void> {
  await apiRequest(`/api/db/curriculum/${encodeURIComponent(entity)}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// ---------------------------------------------------------------------------
// Exported Services for Each Stage 2 Entity
// ---------------------------------------------------------------------------
export const curriculumDataService = {
  // 1. CP (learning_outcomes)
  listCP: (_userId: string) => listEntity<LearningOutcome>('learning_outcomes'),
  async saveCP(
    userId: string,
    payload: Omit<LearningOutcome, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string
  ): Promise<LearningOutcome> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Capaian Pembelajaran MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeElemen = (Array.isArray(payload.elemen_cp) ? payload.elemen_cp : [])
      .slice(0, 20)
      .map((el) => ({
        elemen: safeStr(el?.elemen, 300),
        capaian: safeStr(el?.capaian, 4000),
      }));
    const safeRingkasan = safeNullableStr(payload.ringkasan_cp, 5000);
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'CP',
      meta: { ...archiveMeta, fase: safeFaseVal, status: safeStatus, ringkasan: safeRingkasan },
      versionNumber: versionNum,
      contentBlocks: cpToBlocks({
        ...payload,
        fase: safeFaseVal,
        status: safeStatus,
        judul: safeJudul,
        elemen_cp: safeElemen,
        ringkasan_cp: safeRingkasan,
      }),
      linkedSourceCollection: 'learning_outcomes',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      judul: safeJudul,
      kurikulum: safeNullableStr(payload.kurikulum, 150),
      referensi_cp: safeNullableStr(payload.referensi_cp, 4000),
      elemen_cp: safeElemen,
      ringkasan_cp: safeRingkasan,
      status: safeStatus,
      version_number: versionNum,
    };

    return saveEntity<LearningOutcome>('learning_outcomes', data, safeExistingId);
  },
  removeCP: (id: string) => removeEntity('learning_outcomes', id),

  // 2. TP (learning_objectives)
  listTP: (_userId: string) => listEntity<LearningObjective>('learning_objectives'),
  async saveTP(
    userId: string,
    payload: Omit<LearningObjective, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<LearningObjective> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Tujuan Pembelajaran MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeMateri = safeNullableStr(payload.materi_pokok, 300);
    const safeItems = (Array.isArray(payload.items) ? payload.items : [])
      .slice(0, 40)
      .map((it, idx) => ({
        kode_tp: safeStr(it?.kode_tp || `TP-${idx + 1}`, 40),
        materi: safeStr(it?.materi, 300),
        tujuan: safeStr(it?.tujuan, 1500),
        kata_kerja_operasional: safeStr(it?.kata_kerja_operasional, 120),
        indikator: safeStr(it?.indikator, 1000),
        estimasi_jp: safeInt(it?.estimasi_jp, 2, 0, 200),
      }));
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'TP',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: `${safeItems.length} Tujuan Pembelajaran (${safeMateri || ''})`,
      },
      versionNumber: versionNum,
      contentBlocks: tpToBlocks({
        ...payload,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        judul: safeJudul,
        materi_pokok: safeMateri,
        items: safeItems,
      }),
      linkedSourceCollection: 'learning_objectives',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      cp_id: safeOptId(payload.cp_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      materi_pokok: safeMateri,
      items: safeItems,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<LearningObjective>('learning_objectives', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'learning_objectives',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'TP',
      });
    }
    return saved;
  },
  removeTP: (id: string) => removeEntity('learning_objectives', id),

  // 3. ATP (learning_sequences)
  listATP: (_userId: string) => listEntity<LearningSequence>('learning_sequences'),
  async saveATP(
    userId: string,
    payload: Omit<LearningSequence, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<LearningSequence> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Alur Tujuan Pembelajaran MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeItems = (Array.isArray(payload.items) ? payload.items : [])
      .slice(0, 50)
      .map((it, idx) => ({
        urutan: safeInt(it?.urutan, idx + 1, 1, 200),
        kode_tp: safeStr(it?.kode_tp || `TP-${idx + 1}`, 40),
        tujuan: safeStr(it?.tujuan, 1500),
        materi: safeStr(it?.materi, 300),
        semester: safeReqSemester(it?.semester, 'Ganjil'),
        alokasi_jp: safeInt(it?.alokasi_jp, 2, 0, 200),
        prasyarat: safeStr(it?.prasyarat, 500),
        profil_lulusan: safeStr(it?.profil_lulusan, 300),
      }));
    const computedJp = safeItems.reduce((acc, it) => acc + it.alokasi_jp, 0);
    const totalJp = safeInt(computedJp || payload.total_jp, 0, 0, 500);
    const safeCatatan = safeNullableStr(payload.catatan_alur, 3000);
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'ATP',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: `${safeItems.length} Alur TP · Total ${totalJp} JP`,
      },
      versionNumber: versionNum,
      contentBlocks: atpToBlocks({
        ...payload,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        judul: safeJudul,
        items: safeItems,
        total_jp: totalJp,
        catatan_alur: safeCatatan,
      }),
      linkedSourceCollection: 'learning_sequences',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      cp_id: safeOptId(payload.cp_id),
      tp_id: safeOptId(payload.tp_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      total_jp: totalJp,
      items: safeItems,
      catatan_alur: safeCatatan,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<LearningSequence>('learning_sequences', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'learning_sequences',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'ATP',
      });
    }
    return saved;
  },
  removeATP: (id: string) => removeEntity('learning_sequences', id),

  // 4. PROTA (annual_programs)
  listPROTA: (_userId: string) => listEntity<AnnualProgram>('annual_programs'),
  async savePROTA(
    userId: string,
    payload: Omit<AnnualProgram, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<AnnualProgram> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Program Tahunan (PROTA)');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeRows = (Array.isArray(payload.rows) ? payload.rows : [])
      .slice(0, 60)
      .map((r, idx) => ({
        semester: safeReqSemester(r?.semester, 'Ganjil'),
        no: safeInt(r?.no, idx + 1, 1, 200),
        materi_pokok: safeStr(r?.materi_pokok, 300),
        tujuan_pembelajaran: safeStr(r?.tujuan_pembelajaran, 1500),
        alokasi_jp: safeInt(r?.alokasi_jp, 2, 0, 200),
        keterangan: safeStr(r?.keterangan, 500),
      }));
    const computedJp = safeRows.reduce((acc, r) => acc + r.alokasi_jp, 0);
    const totalJpTahunan = safeInt(computedJp || payload.total_jp_tahunan, 0, 0, 600);
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'PROTA',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        status: safeStatus,
        ringkasan: `${safeRows.length} baris program tahunan · ${totalJpTahunan} JP`,
      },
      versionNumber: versionNum,
      contentBlocks: protaToBlocks({
        ...payload,
        fase: safeFaseVal,
        status: safeStatus,
        judul: safeJudul,
        rows: safeRows,
        total_jp_tahunan: totalJpTahunan,
      }),
      linkedSourceCollection: 'annual_programs',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      atp_id: safeOptId(payload.atp_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      judul: safeJudul,
      total_jp_tahunan: totalJpTahunan,
      rows: safeRows,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<AnnualProgram>('annual_programs', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'annual_programs',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'PROTA',
      });
    }
    return saved;
  },
  removePROTA: (id: string) => removeEntity('annual_programs', id),

  // 5. PROMES (semester_programs)
  listPROMES: (_userId: string) => listEntity<SemesterProgram>('semester_programs'),
  async savePROMES(
    userId: string,
    payload: Omit<SemesterProgram, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<SemesterProgram> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Program Semester (PROMES)');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeReqSemester(payload.semester, 'Ganjil');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeRows = (Array.isArray(payload.rows) ? payload.rows : [])
      .slice(0, 60)
      .map((r, idx) => ({
        no: safeInt(r?.no, idx + 1, 1, 200),
        materi_pokok: safeStr(r?.materi_pokok, 300),
        tujuan_pembelajaran: safeStr(r?.tujuan_pembelajaran, 1500),
        alokasi_jp: safeInt(r?.alokasi_jp, 2, 0, 200),
        bulan: safeStr(r?.bulan, 60),
        minggu_efektif: safeStr(r?.minggu_efektif, 120),
      }));
    const safeHariEfektif = safeInt(payload.hari_efektif, 0, 0, 200);
    const computedJp = safeRows.reduce((acc, r) => acc + r.alokasi_jp, 0);
    const totalJp = safeInt(computedJp || payload.total_jp, 0, 0, 400);
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'PROMES',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        status: safeStatus,
        semester: safeSem,
        ringkasan: `Semester ${safeSem} · ${safeHariEfektif} hari efektif · ${totalJp} JP`,
      },
      versionNumber: versionNum,
      contentBlocks: promesToBlocks({
        ...payload,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        judul: safeJudul,
        rows: safeRows,
        hari_efektif: safeHariEfektif,
        total_jp: totalJp,
      }),
      linkedSourceCollection: 'semester_programs',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      prota_id: safeOptId(payload.prota_id),
      atp_id: safeOptId(payload.atp_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      semester: safeSem,
      fase: safeFaseVal,
      judul: safeJudul,
      hari_efektif: safeHariEfektif,
      total_jp: totalJp,
      rows: safeRows,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<SemesterProgram>('semester_programs', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'semester_programs',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'PROMES',
      });
    }
    return saved;
  },
  removePROMES: (id: string) => removeEntity('semester_programs', id),

  // 5b. Kalender Pendidikan (academic_calendars)
  listKaldik: (_userId: string) => listEntity<AcademicCalendar>('academic_calendars'),
  async saveKaldik(
    userId: string,
    payload: Omit<AcademicCalendar, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string
  ): Promise<AcademicCalendar> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Kalender Pendidikan Madrasah');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeCakupan: AcademicCalendar['semester_cakupan'] =
      payload.semester_cakupan === 'Ganjil' || payload.semester_cakupan === 'Genap'
        ? payload.semester_cakupan
        : '1 Tahun';
    const safeBulanan = (Array.isArray(payload.rekap_bulanan) ? payload.rekap_bulanan : [])
      .slice(0, 24)
      .map((r) => {
        const jumlahHari = safeInt(r?.jumlah_hari_kalender, 30, 1, 31);
        const hariMinggu = safeInt(r?.hari_minggu_libur, 4, 0, 31);
        const hariLiburKhusus = safeInt(r?.hari_libur_khusus, 0, 0, 31);
        const hariEfektif = Math.max(0, jumlahHari - hariMinggu - hariLiburKhusus);
        const jumlahPekan = safeInt(r?.jumlah_pekan, 4, 1, 6);
        const pekanTidakEfektif = Math.min(jumlahPekan, safeInt(r?.pekan_tidak_efektif, 0, 0, 6));
        const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
        return {
          semester: safeReqSemester(r?.semester, 'Ganjil'),
          bulan: safeStr(r?.bulan, 40),
          tahun: safeStr(r?.tahun, 20),
          jumlah_hari_kalender: jumlahHari,
          hari_minggu_libur: hariMinggu,
          hari_libur_khusus: hariLiburKhusus,
          hari_efektif: hariEfektif,
          jumlah_pekan: jumlahPekan,
          pekan_tidak_efektif: pekanTidakEfektif,
          pekan_efektif: pekanEfektif,
          kegiatan_madrasah: safeStr(r?.kegiatan_madrasah, 500),
        };
      });
    const safeAgenda = (Array.isArray(payload.agenda_penting) ? payload.agenda_penting : [])
      .slice(0, 60)
      .map((a) => ({
        tanggal: safeStr(a?.tanggal, 80),
        kegiatan: safeStr(a?.kegiatan, 300),
        semester: safeReqSemester(a?.semester, 'Ganjil'),
        kategori: (
          a?.kategori === 'Libur' ||
          a?.kategori === 'Asesmen' ||
          a?.kategori === 'Keagamaan' ||
          a?.kategori === 'Kegiatan Madrasah'
            ? a.kategori
            : 'Kegiatan Madrasah'
        ) as 'Libur' | 'Asesmen' | 'Keagamaan' | 'Kegiatan Madrasah',
      }));
    const ganjil = safeBulanan.filter((r) => r.semester === 'Ganjil');
    const genap = safeBulanan.filter((r) => r.semester === 'Genap');
    const totalHariGanjil = safeBulanan.length
      ? ganjil.reduce((acc, r) => acc + r.hari_efektif, 0)
      : safeInt(payload.total_hari_efektif_ganjil, 0, 0, 200);
    const totalHariGenap = safeBulanan.length
      ? genap.reduce((acc, r) => acc + r.hari_efektif, 0)
      : safeInt(payload.total_hari_efektif_genap, 0, 0, 200);
    const totalPekanGanjil = safeBulanan.length
      ? ganjil.reduce((acc, r) => acc + r.pekan_efektif, 0)
      : safeInt(payload.total_pekan_efektif_ganjil, 0, 0, 40);
    const totalPekanGenap = safeBulanan.length
      ? genap.reduce((acc, r) => acc + r.pekan_efektif, 0)
      : safeInt(payload.total_pekan_efektif_genap, 0, 0, 40);
    const safeCatatan = safeStr(payload.catatan, 4000);
    const safeKurikulum = safeNullableStr(payload.kurikulum, 150);

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'Kalender Pendidikan',
      meta: {
        ...archiveMeta,
        status: safeStatus,
        ringkasan: `${safeCakupan} · Ganjil ${totalHariGanjil} hr / ${totalPekanGanjil} pkn · Genap ${totalHariGenap} hr / ${totalPekanGenap} pkn`,
      },
      versionNumber: versionNum,
      contentBlocks: kaldikToBlocks({
        ...payload,
        semester_cakupan: safeCakupan,
        kurikulum: safeKurikulum,
        judul: safeJudul,
        total_hari_efektif_ganjil: totalHariGanjil,
        total_hari_efektif_genap: totalHariGenap,
        total_pekan_efektif_ganjil: totalPekanGanjil,
        total_pekan_efektif_genap: totalPekanGenap,
        rekap_bulanan: safeBulanan,
        agenda_penting: safeAgenda,
        catatan: safeCatatan,
        status: safeStatus,
      }),
      linkedSourceCollection: 'academic_calendars',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      madrasah_id: safeOptId(payload.madrasah_id),
      semester_cakupan: safeCakupan,
      judul: safeJudul,
      kurikulum: safeKurikulum,
      total_hari_efektif_ganjil: totalHariGanjil,
      total_hari_efektif_genap: totalHariGenap,
      total_pekan_efektif_ganjil: totalPekanGanjil,
      total_pekan_efektif_genap: totalPekanGenap,
      rekap_bulanan: safeBulanan,
      agenda_penting: safeAgenda,
      catatan: safeCatatan,
      status: safeStatus,
      version_number: versionNum,
    };

    return saveEntity<AcademicCalendar>('academic_calendars', data, safeExistingId);
  },
  removeKaldik: (id: string) => removeEntity('academic_calendars', id),

  // 5c. RPE — Rincian Pekan Efektif (effective_week_plans)
  listRPE: (_userId: string) => listEntity<EffectiveWeekPlan>('effective_week_plans'),
  async saveRPE(
    userId: string,
    payload: Omit<EffectiveWeekPlan, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<EffectiveWeekPlan> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Rincian Pekan Efektif (RPE)');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeSem: EffectiveWeekPlan['semester'] =
      payload.semester === 'Genap' || payload.semester === '1 Tahun' ? payload.semester : 'Ganjil';
    const safeMonthly = (Array.isArray(payload.rincian_bulanan) ? payload.rincian_bulanan : [])
      .slice(0, 24)
      .map((r) => {
        const jumlahPekan = safeInt(r?.jumlah_pekan, 4, 1, 6);
        const pekanTidakEfektif = Math.min(jumlahPekan, safeInt(r?.pekan_tidak_efektif, 0, 0, 6));
        const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
        return {
          semester: safeReqSemester(r?.semester, 'Ganjil'),
          bulan: safeStr(r?.bulan, 40),
          jumlah_pekan: jumlahPekan,
          pekan_tidak_efektif: pekanTidakEfektif,
          pekan_efektif: pekanEfektif,
          keterangan: safeStr(r?.keterangan, 400),
        };
      });
    const safeTidakEfektif = (
      Array.isArray(payload.rincian_tidak_efektif) ? payload.rincian_tidak_efektif : []
    )
      .slice(0, 40)
      .map((t) => ({
        semester: safeReqSemester(t?.semester, 'Ganjil'),
        bulan: safeStr(t?.bulan, 40),
        kegiatan: safeStr(t?.kegiatan, 300),
        jumlah_pekan: safeInt(t?.jumlah_pekan, 1, 0, 12),
      }));
    const safeDistribusi = (Array.isArray(payload.distribusi_materi) ? payload.distribusi_materi : [])
      .slice(0, 40)
      .map((d, idx) => ({
        no: safeInt(d?.no, idx + 1, 1, 100),
        semester: safeReqSemester(d?.semester, 'Ganjil'),
        materi_pokok: safeStr(d?.materi_pokok, 300),
        jumlah_pekan: safeInt(d?.jumlah_pekan, 1, 0, 40),
        alokasi_jp: safeInt(d?.alokasi_jp, 2, 0, 300),
        bulan_pelaksanaan: safeStr(d?.bulan_pelaksanaan, 120),
      }));
    const jpPerMinggu = safeInt(payload.jp_per_minggu, 2, 1, 20);
    const totalPekan = safeMonthly.length
      ? safeMonthly.reduce((acc, r) => acc + r.jumlah_pekan, 0)
      : safeInt(payload.total_pekan, 0, 0, 60);
    const pekanTidakEfektif = safeMonthly.length
      ? safeMonthly.reduce((acc, r) => acc + r.pekan_tidak_efektif, 0)
      : safeInt(payload.pekan_tidak_efektif, 0, 0, 60);
    const pekanEfektif = Math.max(0, totalPekan - pekanTidakEfektif);
    const totalJamEfektif = pekanEfektif * jpPerMinggu;
    const jamCadangan = Math.min(totalJamEfektif, safeInt(payload.jam_cadangan, 0, 0, 100));
    const jamPembelajaranEfektif = Math.max(0, totalJamEfektif - jamCadangan);
    const safeHariEfektif = safeInt(payload.hari_efektif, 0, 0, 300);
    const safeCatatan = safeStr(payload.catatan, 4000);

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'RPE',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem === 'Genap' ? 'Genap' : 'Ganjil',
        status: safeStatus,
        ringkasan: `${safeSem} · ${pekanEfektif} pekan efektif · ${totalJamEfektif} JP (${jamPembelajaranEfektif} JP inti)`,
      },
      versionNumber: versionNum,
      contentBlocks: rpeToBlocks({
        ...payload,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        judul: safeJudul,
        jp_per_minggu: jpPerMinggu,
        total_pekan: totalPekan,
        pekan_tidak_efektif: pekanTidakEfektif,
        pekan_efektif: pekanEfektif,
        total_jam_efektif: totalJamEfektif,
        jam_cadangan: jamCadangan,
        jam_pembelajaran_efektif: jamPembelajaranEfektif,
        hari_efektif: safeHariEfektif,
        rincian_bulanan: safeMonthly,
        rincian_tidak_efektif: safeTidakEfektif,
        distribusi_materi: safeDistribusi,
        catatan: safeCatatan,
      }),
      linkedSourceCollection: 'effective_week_plans',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      kaldik_id: safeOptId(payload.kaldik_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      jp_per_minggu: jpPerMinggu,
      total_pekan: totalPekan,
      pekan_tidak_efektif: pekanTidakEfektif,
      pekan_efektif: pekanEfektif,
      total_jam_efektif: totalJamEfektif,
      jam_cadangan: jamCadangan,
      jam_pembelajaran_efektif: jamPembelajaranEfektif,
      hari_efektif: safeHariEfektif,
      rincian_bulanan: safeMonthly,
      rincian_tidak_efektif: safeTidakEfektif,
      distribusi_materi: safeDistribusi,
      catatan: safeCatatan,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<EffectiveWeekPlan>('effective_week_plans', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'effective_week_plans',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'RPE',
      });
    }
    return saved;
  },
  removeRPE: (id: string) => removeEntity('effective_week_plans', id),

  // 6. KKTP (learning_criteria)
  listKKTP: (_userId: string) => listEntity<LearningCriterion>('learning_criteria'),
  async saveKKTP(
    userId: string,
    payload: Omit<LearningCriterion, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<LearningCriterion> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Kriteria Ketercapaian (KKTP)');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safePendekatan: LearningCriterion['pendekatan'] =
      payload.pendekatan === 'Deskripsi Kriteria' ||
      payload.pendekatan === 'Rubrik' ||
      payload.pendekatan === 'Interval Nilai'
        ? payload.pendekatan
        : 'Deskripsi Kriteria';
    const safeRows = (Array.isArray(payload.rows) ? payload.rows : [])
      .slice(0, 40)
      .map((r, idx) => ({
        kode_tp: safeStr(r?.kode_tp || `TP-${idx + 1}`, 40),
        tujuan_pembelajaran: safeStr(r?.tujuan_pembelajaran, 1500),
        indikator_ketercapaian: safeStr(r?.indikator_ketercapaian, 1500),
        bukti_asesmen: safeStr(r?.bukti_asesmen, 800),
        deskripsi_kriteria: safeStr(r?.deskripsi_kriteria, 1500),
        kategori_belum_muncul: safeStr(r?.kategori_belum_muncul, 600),
        kategori_mulai_muncul: safeStr(r?.kategori_mulai_muncul, 600),
        kategori_cakap: safeStr(r?.kategori_cakap, 600),
        kategori_mahir: safeStr(r?.kategori_mahir, 600),
      }));
    const safeKkm = safeOptInt(payload.kkm_referensi, 0, 100);
    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'KKTP',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        status: safeStatus,
        ringkasan: `Pendekatan ${safePendekatan} · ${safeRows.length} kriteria TP`,
      },
      versionNumber: versionNum,
      contentBlocks: kktpToBlocks({
        ...payload,
        fase: safeFaseVal,
        pendekatan: safePendekatan,
        status: safeStatus,
        judul: safeJudul,
        rows: safeRows,
        kkm_referensi: safeKkm,
      }),
      linkedSourceCollection: 'learning_criteria',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      tp_id: safeOptId(payload.tp_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      judul: safeJudul,
      pendekatan: safePendekatan,
      kkm_referensi: safeKkm,
      rows: safeRows,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<LearningCriterion>('learning_criteria', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'learning_criteria',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'KKTP',
      });
    }
    return saved;
  },
  removeKKTP: (id: string) => removeEntity('learning_criteria', id),

  // 7. Modul Ajar (teaching_modules)
  listModules: (_userId: string) => listEntity<TeachingModule>('teaching_modules'),
  async saveModule(
    userId: string,
    payload: Omit<TeachingModule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<TeachingModule> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Modul Ajar MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeSemester(payload.semester);
    const safeDepth = safeDepthLevel(payload.tingkat_kedalaman, 'Standar');
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeKegiatan = (Array.isArray(payload.kegiatan_pembelajaran)
      ? payload.kegiatan_pembelajaran
      : []
    )
      .slice(0, 20)
      .map((k, idx) => ({
        pertemuan_ke: safeInt(k?.pertemuan_ke, idx + 1, 1, 50),
        topik: safeStr(k?.topik, 300),
        pendahuluan: safeStr(k?.pendahuluan, 3000),
        inti: safeStr(k?.inti, 6000),
        penutup: safeStr(k?.penutup, 3000),
      }));
    const safeGlosarium = (Array.isArray(payload.glosarium) ? payload.glosarium : [])
      .slice(0, 30)
      .map((g) => ({
        istilah: safeStr(g?.istilah, 150),
        arti: safeStr(g?.arti, 1000),
      }));
    const safePayload: Omit<TeachingModule, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      ...payload,
      judul: safeJudul,
      fase: safeFaseVal,
      semester: safeSem,
      tingkat_kedalaman: safeDepth,
      status: safeStatus,
      identitas_modul: safeStr(payload.identitas_modul, 3000),
      kompetensi_awal: safeStr(payload.kompetensi_awal, 3000),
      karakteristik_peserta_didik: safeStr(payload.karakteristik_peserta_didik, 3000),
      profil_lulusan: safeStrList(payload.profil_lulusan, 12, 200),
      sarana_prasarana: safeStr(payload.sarana_prasarana, 3000),
      target_peserta_didik: safeStr(payload.target_peserta_didik, 1500),
      model_pembelajaran: safeStr(payload.model_pembelajaran, 300),
      metode_pembelajaran: safeStr(payload.metode_pembelajaran, 500),
      tujuan_pembelajaran: safeStr(payload.tujuan_pembelajaran, 4000),
      pemahaman_bermakna: safeStr(payload.pemahaman_bermakna, 3000),
      pertanyaan_pemantik: safeStrList(payload.pertanyaan_pemantik, 15, 500),
      persiapan_pembelajaran: safeStr(payload.persiapan_pembelajaran, 3000),
      kegiatan_pembelajaran: safeKegiatan,
      diferensiasi: safeStr(payload.diferensiasi, 4000),
      asesmen_awal: safeStr(payload.asesmen_awal, 3000),
      asesmen_formatif: safeStr(payload.asesmen_formatif, 3000),
      asesmen_sumatif: safeStr(payload.asesmen_sumatif, 3000),
      pengayaan_remedial: safeStr(payload.pengayaan_remedial, 4000),
      refleksi_guru: safeStr(payload.refleksi_guru, 3000),
      refleksi_peserta_didik: safeStr(payload.refleksi_peserta_didik, 3000),
      lkpd_ringkas: safeStr(payload.lkpd_ringkas, 6000),
      bahan_bacaan: safeStr(payload.bahan_bacaan, 6000),
      glosarium: safeGlosarium,
      daftar_pustaka: safeStrList(payload.daftar_pustaka, 20, 500),
      lampiran: safeStr(payload.lampiran, 4000),
    };

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'Modul Ajar',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: safePayload.pemahaman_bermakna || safePayload.tujuan_pembelajaran,
      },
      versionNumber: versionNum,
      contentBlocks: moduleToBlocks(safePayload),
      linkedSourceCollection: 'teaching_modules',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      atp_id: safeOptId(payload.atp_id),
      cp_id: safeOptId(payload.cp_id),
      tp_id: safeOptId(payload.tp_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      teacher_id: safeOptId(payload.teacher_id),
      madrasah_id: safeOptId(payload.madrasah_id),
      judul: safeJudul,
      mode_penyusunan: safeNullableStr(payload.mode_penyusunan, 60),
      tingkat_kedalaman: safeDepth,
      fase: safeFaseVal,
      semester: safeSem,
      kurikulum: safeNullableStr(payload.kurikulum, 150),
      jumlah_pertemuan: safeInt(payload.jumlah_pertemuan, 1, 0, 50),
      alokasi_waktu_jp: safeInt(payload.alokasi_waktu_jp, 2, 0, 200),
      identitas_modul: safePayload.identitas_modul,
      kompetensi_awal: safePayload.kompetensi_awal,
      karakteristik_peserta_didik: safePayload.karakteristik_peserta_didik,
      profil_lulusan: safePayload.profil_lulusan,
      sarana_prasarana: safePayload.sarana_prasarana,
      target_peserta_didik: safePayload.target_peserta_didik,
      model_pembelajaran: safePayload.model_pembelajaran,
      metode_pembelajaran: safePayload.metode_pembelajaran,
      tujuan_pembelajaran: safePayload.tujuan_pembelajaran,
      pemahaman_bermakna: safePayload.pemahaman_bermakna,
      pertanyaan_pemantik: safePayload.pertanyaan_pemantik,
      persiapan_pembelajaran: safePayload.persiapan_pembelajaran,
      kegiatan_pembelajaran: safePayload.kegiatan_pembelajaran,
      diferensiasi: safePayload.diferensiasi,
      asesmen_awal: safePayload.asesmen_awal,
      asesmen_formatif: safePayload.asesmen_formatif,
      asesmen_sumatif: safePayload.asesmen_sumatif,
      pengayaan_remedial: safePayload.pengayaan_remedial,
      refleksi_guru: safePayload.refleksi_guru,
      refleksi_peserta_didik: safePayload.refleksi_peserta_didik,
      lkpd_ringkas: safePayload.lkpd_ringkas,
      bahan_bacaan: safePayload.bahan_bacaan,
      glosarium: safePayload.glosarium,
      daftar_pustaka: safePayload.daftar_pustaka,
      lampiran: safePayload.lampiran,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<TeachingModule>('teaching_modules', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'teaching_modules',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'Modul Ajar',
      });
    }
    return saved;
  },
  removeModule: (id: string) => removeEntity('teaching_modules', id),

  // 8. Asesmen + Questions (assessments + assessment_questions)
  listAssessments: (_userId: string) => listEntity<Assessment>('assessments'),
  async listAssessmentQuestions(_userId: string, assessmentId: string): Promise<AssessmentQuestion[]> {
    const res = await apiRequest<{ data: AssessmentQuestion[] }>(
      `/api/db/assessments/${encodeURIComponent(assessmentId)}/questions`
    );
    return res.data;
  },
  async saveAssessment(
    userId: string,
    payload: Omit<Assessment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    questions: Array<
      Omit<AssessmentQuestion, 'id' | 'userId' | 'assessment_id' | 'createdAt' | 'updatedAt'>
    >,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<{ assessment: Assessment; questions: AssessmentQuestion[] }> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const safeQuestions = (Array.isArray(questions) ? questions : []).slice(0, 60).map((q, idx) => ({
      nomor_soal: safeInt(q?.nomor_soal, idx + 1, 1, 100),
      bentuk_soal: safeStr(q?.bentuk_soal, 60).trim(),
      level_kognitif: safeNullableStr(q?.level_kognitif, 40),
      indikator_soal: safeNullableStr(q?.indikator_soal, 1000),
      tujuan_pembelajaran: safeNullableStr(q?.tujuan_pembelajaran, 1000),
      pertanyaan: safeStr(q?.pertanyaan, 4000).trim(),
      opsi_jawaban: safeStrList(q?.opsi_jawaban, 10, 1000),
      pasangan_menjodohkan: (Array.isArray(q?.pasangan_menjodohkan)
        ? q.pasangan_menjodohkan
        : []
      )
        .slice(0, 10)
        .map((p) => ({ kiri: safeStr(p?.kiri, 500), kanan: safeStr(p?.kanan, 500) })),
      kunci_jawaban: safeStr(q?.kunci_jawaban, 2000).trim(),
      pembahasan: safeNullableStr(q?.pembahasan, 3000),
      skor_maksimal: safeInt(q?.skor_maksimal, 1, 1, 100),
    }));

    for (const q of safeQuestions) {
      if (q.bentuk_soal.length < 2) {
        throw new Error(`Soal #${q.nomor_soal}: Bentuk soal minimal 2 karakter.`);
      }
      if (q.pertanyaan.length < 2) {
        throw new Error(`Soal #${q.nomor_soal}: Pertanyaan soal minimal 2 karakter.`);
      }
      if (q.kunci_jawaban.length < 1) {
        throw new Error(`Soal #${q.nomor_soal}: Kunci jawaban wajib diisi.`);
      }
    }

    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Perangkat Asesmen MI');
    const safeFaseVal = safeFase(payload.fase);
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeJenisAsesmen: Assessment['jenis_asesmen'] =
      payload.jenis_asesmen === 'Diagnostik' ||
      payload.jenis_asesmen === 'Formatif' ||
      payload.jenis_asesmen === 'Sumatif'
        ? payload.jenis_asesmen
        : 'Formatif';
    const safeMateri = safeNullableStr(payload.materi_pokok, 300);
    const safeKisi = (Array.isArray(payload.kisi_kisi) ? payload.kisi_kisi : [])
      .slice(0, 60)
      .map((k, idx) => ({
        nomor_soal: safeInt(k?.nomor_soal, idx + 1, 1, 100),
        tujuan_pembelajaran: safeStr(k?.tujuan_pembelajaran, 1000),
        indikator_soal: safeStr(k?.indikator_soal, 1000),
        bentuk_soal: safeStr(k?.bentuk_soal, 60),
        level_kognitif: safeStr(k?.level_kognitif, 40),
        materi: safeStr(k?.materi, 300),
      }));
    const safeHeaderForBlocks: Omit<Assessment, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      ...payload,
      fase: safeFaseVal,
      semester: safeSem,
      status: safeStatus,
      jenis_asesmen: safeJenisAsesmen,
      materi_pokok: safeMateri,
      judul: safeJudul,
      kisi_kisi: safeKisi,
      rubrik_penilaian: safeStr(payload.rubrik_penilaian, 6000),
      pedoman_penskoran: safeStr(payload.pedoman_penskoran, 4000),
      analisis_hasil: safeStr(payload.analisis_hasil, 5000),
    };

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'Asesmen',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: `Asesmen ${safeJenisAsesmen} · ${safeQuestions.length} soal (${safeMateri || ''})`,
      },
      versionNumber: versionNum,
      contentBlocks: assessmentToBlocks(safeHeaderForBlocks, safeQuestions),
      linkedSourceCollection: 'assessments',
      linkedSourceId: safeExistingId ?? null,
    });

    const headerData = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      module_id: safeOptId(payload.module_id),
      tp_id: safeOptId(payload.tp_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      jenis_asesmen: safeJenisAsesmen,
      materi_pokok: safeMateri,
      jumlah_soal: safeInt(safeQuestions.length || payload.jumlah_soal, 1, 1, 100),
      tingkat_kesulitan: safeNullableStr(payload.tingkat_kesulitan, 80),
      kisi_kisi: safeKisi,
      rubrik_penilaian: safeHeaderForBlocks.rubrik_penilaian,
      pedoman_penskoran: safeHeaderForBlocks.pedoman_penskoran,
      analisis_hasil: safeHeaderForBlocks.analisis_hasil,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const result = await apiRequest<{ assessment: Assessment; questions: AssessmentQuestion[] }>(
      '/api/db/assessments/save',
      {
        method: 'POST',
        body: {
          existingId: safeExistingId,
          header: headerData,
          questions: safeQuestions,
        },
      }
    );

    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'assessments',
        targetId: result.assessment.id,
        targetTitle: result.assessment.judul,
        targetType: 'Asesmen',
      });
    }

    return result;
  },
  async removeAssessment(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/assessments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  // 9. LKPD (worksheets)
  listWorksheets: (_userId: string) => listEntity<Worksheet>('worksheets'),
  async saveWorksheet(
    userId: string,
    payload: Omit<Worksheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<Worksheet> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'LKPD Peserta Didik MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safePayload: Omit<Worksheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      ...payload,
      judul: safeJudul,
      fase: safeFaseVal,
      semester: safeSem,
      status: safeStatus,
      identitas_siswa: safeStr(payload.identitas_siswa, 1000),
      tujuan_pembelajaran: safeStr(payload.tujuan_pembelajaran, 3000),
      petunjuk_pengerjaan: safeStr(payload.petunjuk_pengerjaan, 3000),
      alat_bahan: safeStrList(payload.alat_bahan, 25, 300),
      materi_singkat: safeStr(payload.materi_singkat, 5000),
      langkah_kegiatan: safeStrList(payload.langkah_kegiatan, 25, 1000),
      aktivitas_individu: safeStr(payload.aktivitas_individu, 5000),
      aktivitas_kelompok: safeStr(payload.aktivitas_kelompok, 5000),
      pertanyaan_panduan: safeStrList(payload.pertanyaan_panduan, 25, 1000),
      kesimpulan: safeStr(payload.kesimpulan, 2000),
      refleksi_siswa: safeStr(payload.refleksi_siswa, 2000),
    };

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'LKPD',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: safePayload.tujuan_pembelajaran,
      },
      versionNumber: versionNum,
      contentBlocks: worksheetToBlocks(safePayload),
      linkedSourceCollection: 'worksheets',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      module_id: safeOptId(payload.module_id),
      assessment_id: safeOptId(payload.assessment_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      identitas_siswa: safePayload.identitas_siswa,
      tujuan_pembelajaran: safePayload.tujuan_pembelajaran,
      petunjuk_pengerjaan: safePayload.petunjuk_pengerjaan,
      alat_bahan: safePayload.alat_bahan,
      materi_singkat: safePayload.materi_singkat,
      langkah_kegiatan: safePayload.langkah_kegiatan,
      aktivitas_individu: safePayload.aktivitas_individu,
      aktivitas_kelompok: safePayload.aktivitas_kelompok,
      pertanyaan_panduan: safePayload.pertanyaan_panduan,
      kesimpulan: safePayload.kesimpulan,
      refleksi_siswa: safePayload.refleksi_siswa,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<Worksheet>('worksheets', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'worksheets',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'LKPD',
      });
    }
    return saved;
  },
  removeWorksheet: (id: string) => removeEntity('worksheets', id),

  // 10. Bahan Ajar (teaching_materials)
  listMaterials: (_userId: string) => listEntity<TeachingMaterial>('teaching_materials'),
  async saveMaterial(
    userId: string,
    payload: Omit<TeachingMaterial, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string,
    sourceLink?: { collection: string; id: string; title: string; type: string; updatedAt: string }
  ): Promise<TeachingMaterial> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const safeJudul = normalizeSafeTitle(payload.judul, 'Bahan Ajar MI');
    const safeFaseVal = safeReqFase(payload.fase, 'B');
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeLatihan = (Array.isArray(payload.latihan_soal) ? payload.latihan_soal : [])
      .slice(0, 25)
      .map((l) => ({
        soal: safeStr(l?.soal, 1500),
        petunjuk_jawaban: safeStr(l?.petunjuk_jawaban, 1500),
      }));
    const safeGlosarium = (Array.isArray(payload.glosarium) ? payload.glosarium : [])
      .slice(0, 30)
      .map((g) => ({
        istilah: safeStr(g?.istilah, 150),
        arti: safeStr(g?.arti, 1000),
      }));
    const safePayload: Omit<TeachingMaterial, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      ...payload,
      judul: safeJudul,
      fase: safeFaseVal,
      semester: safeSem,
      status: safeStatus,
      bab_materi: safeNullableStr(payload.bab_materi, 300),
      ringkasan_materi: safeStr(payload.ringkasan_materi, 5000),
      penjelasan_konsep: safeStr(payload.penjelasan_konsep, 10000),
      contoh_penerapan: safeStr(payload.contoh_penerapan, 6000),
      aktivitas_belajar: safeStr(payload.aktivitas_belajar, 5000),
      latihan_soal: safeLatihan,
      glosarium: safeGlosarium,
      rangkuman: safeStr(payload.rangkuman, 4000),
      refleksi: safeStr(payload.refleksi, 3000),
    };

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: 'Bahan Ajar',
      meta: {
        ...archiveMeta,
        fase: safeFaseVal,
        semester: safeSem,
        status: safeStatus,
        ringkasan: safePayload.ringkasan_materi,
      },
      versionNumber: versionNum,
      contentBlocks: materialToBlocks(safePayload),
      linkedSourceCollection: 'teaching_materials',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      module_id: safeOptId(payload.module_id),
      subject_id: safeOptId(payload.subject_id),
      class_id: safeOptId(payload.class_id),
      fase: safeFaseVal,
      semester: safeSem,
      judul: safeJudul,
      bab_materi: safePayload.bab_materi,
      ringkasan_materi: safePayload.ringkasan_materi,
      penjelasan_konsep: safePayload.penjelasan_konsep,
      contoh_penerapan: safePayload.contoh_penerapan,
      aktivitas_belajar: safePayload.aktivitas_belajar,
      latihan_soal: safePayload.latihan_soal,
      glosarium: safePayload.glosarium,
      rangkuman: safePayload.rangkuman,
      refleksi: safePayload.refleksi,
      status: safeStatus,
      source_doc_id: safeOptId(sourceLink?.id ?? payload.source_doc_id),
      source_updated_at: safeNullableStr(sourceLink?.updatedAt ?? payload.source_updated_at, 50),
      version_number: versionNum,
    };

    const saved = await saveEntity<TeachingMaterial>('teaching_materials', data, safeExistingId);
    if (sourceLink) {
      await recordDocumentRelationship({
        userId,
        sourceCollection: sourceLink.collection,
        sourceId: sourceLink.id,
        sourceTitle: sourceLink.title,
        sourceType: sourceLink.type,
        sourceUpdatedAt: sourceLink.updatedAt,
        targetCollection: 'teaching_materials',
        targetId: saved.id,
        targetTitle: saved.judul,
        targetType: 'Bahan Ajar',
      });
    }
    return saved;
  },
  removeMaterial: (id: string) => removeEntity('teaching_materials', id),

  // 11. Administrasi Guru & Laporan Hasil Belajar (teacher_journals)
  listJournals: (_userId: string) => listEntity<TeacherJournal>('teacher_journals'),
  async saveJournal(
    userId: string,
    payload: Omit<TeacherJournal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    archiveMeta: ArchiveLinkMeta,
    existingId?: string
  ): Promise<TeacherJournal> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const versionNum = nextVersionNumber(safeExistingId, payload.version_number);
    const jenisArsip =
      payload.jenis_administrasi === 'Laporan Hasil Belajar'
        ? 'Laporan Hasil Belajar'
        : 'Administrasi Guru';
    const safeJudul = normalizeSafeTitle(payload.judul, jenisArsip);
    const safeSem = safeSemester(payload.semester);
    const safeStatus = safeDocStatus(payload.status, 'Draft');
    const safeEntries = (Array.isArray(payload.entries) ? payload.entries : [])
      .slice(0, 50)
      .map((e) => ({
        kolom_utama: safeStr(e?.kolom_utama, 300),
        waktu_atau_kode: safeStr(e?.waktu_atau_kode, 120),
        uraian: safeStr(e?.uraian, 2000),
        status_atau_nilai: safeStr(e?.status_atau_nilai, 120),
        catatan: safeStr(e?.catatan, 1000),
      }));
    const safePayload: Omit<TeacherJournal, 'id' | 'userId' | 'createdAt' | 'updatedAt'> = {
      ...payload,
      judul: safeJudul,
      semester: safeSem,
      status: safeStatus,
      jenis_administrasi: safeReqStr(payload.jenis_administrasi, 'Jurnal Mengajar', 2, 80),
      entries: safeEntries,
      catatan_naratif: safeStr(payload.catatan_naratif, 10000),
      rekomendasi_tindak_lanjut: safeStr(payload.rekomendasi_tindak_lanjut, 4000),
    };

    const docId = await syncToArchiveDocument({
      userId,
      existingDocumentId: payload.document_id,
      judul: safeJudul,
      jenisDokumen: jenisArsip,
      meta: {
        ...archiveMeta,
        semester: safeSem,
        status: safeStatus,
        ringkasan: safePayload.catatan_naratif,
      },
      versionNumber: versionNum,
      contentBlocks: journalToBlocks(safePayload),
      linkedSourceCollection: 'teacher_journals',
      linkedSourceId: safeExistingId ?? null,
    });

    const data = {
      document_id: docId,
      learning_context_id: safeOptId(payload.learning_context_id),
      academic_year_id: safeOptId(payload.academic_year_id),
      class_id: safeOptId(payload.class_id),
      subject_id: safeOptId(payload.subject_id),
      teacher_id: safeOptId(payload.teacher_id),
      jenis_administrasi: safePayload.jenis_administrasi,
      judul: safeJudul,
      tanggal: safeNullableStr(payload.tanggal, 30),
      semester: safeSem,
      entries: safePayload.entries,
      catatan_naratif: safePayload.catatan_naratif,
      rekomendasi_tindak_lanjut: safePayload.rekomendasi_tindak_lanjut,
      status: safeStatus,
      version_number: versionNum,
    };

    return saveEntity<TeacherJournal>('teacher_journals', data, safeExistingId);
  },
  removeJournal: (id: string) => removeEntity('teacher_journals', id),

  // 12. Templates (templates)
  listTemplates: (_userId: string) => listEntity<TemplateRecord>('templates'),
  async saveTemplate(
    _userId: string,
    payload: Omit<TemplateRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    existingId?: string
  ): Promise<TemplateRecord> {
    const safeExistingId = safeOptId(existingId) ?? undefined;
    const namaTemplate = safeStr(payload.nama_template, 150).trim();
    const jenisDokumen = safeStr(payload.jenis_dokumen, 60).trim();
    if (namaTemplate.length < 2) {
      throw new Error('Nama template minimal 2 karakter.');
    }
    if (jenisDokumen.length < 2) {
      throw new Error('Jenis dokumen template minimal 2 karakter.');
    }

    const data = {
      nama_template: namaTemplate,
      jenis_dokumen: jenisDokumen,
      design_style: safeReqTemplateStyle(payload.design_style, 'Madrasah'),
      deskripsi: safeNullableStr(payload.deskripsi, 500),
      struktur_bagian: safeStrList(payload.struktur_bagian, 25, 200),
      catatan_format: safeNullableStr(payload.catatan_format, 3000),
      is_default: Boolean(payload.is_default),
    };

    return saveEntity<TemplateRecord>('templates', data, safeExistingId);
  },
  removeTemplate: (id: string) => removeEntity('templates', id),
};
