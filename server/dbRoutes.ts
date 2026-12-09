import express, { type NextFunction, type Response } from 'express';
import { and, desc, eq, ne, or } from 'drizzle-orm';
import { db, isPostgresConfigured } from '../src/db/index.ts';
import type { AppThemeId, KopDokumenConfig } from '../src/types/database.ts';
import {
  academicCalendars,
  academicYears,
  aiConversations,
  aiGenerations,
  aiMessages,
  annualPrograms,
  appSettings,
  assessmentQuestions,
  assessments,
  bkCases,
  bkSchedules,
  classes,
  documentRelationships,
  documents,
  documentVersions,
  effectiveWeekPlans,
  learningContexts,
  learningCriteria,
  learningObjectives,
  learningOutcomes,
  learningSequences,
  madrasah,
  profiles,
  referenceDocuments,
  semesterPrograms,
  studentAttendanceSessions,
  studentRaportCards,
  studentReports,
  students,
  subjects,
  teacherJournals,
  teachers,
  teacherPerformances,
  teacherSchedules,
  teachingMaterials,
  teachingModules,
  templates,
  worksheets,
} from '../src/db/schema.ts';
import { requireFirebaseAuth, type AuthenticatedRequest } from './authMiddleware.ts';
import { validateSafeExternalBaseUrl } from './aiUrlSafety.ts';
import { BACKUP_COLLECTIONS, type BackupCollectionName } from '../src/utils/backupValidation.ts';
import {
  blocksToPlainSummary,
  deserializeBlocksFromFirestore,
  sanitizeDocumentBlocks,
} from '../src/utils/documentBlocks.ts';
import {
  safeDepthLevel,
  safeDocStatus,
  safeFase,
  safeInt,
  safeNullableStr,
  safeOptId,
  safeReqFase,
  safeReqSemester,
  safeReqStr,
  safeReqTemplateStyle,
  safeSemester,
  safeStr,
  safeTagsList,
  safeTemplateStyle,
} from '../src/utils/firestoreSanitize.ts';

function serializeRow<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  if (out.createdAt instanceof Date) {
    out.createdAt = out.createdAt.toISOString();
  }
  if (out.updatedAt instanceof Date) {
    out.updatedAt = out.updatedAt.toISOString();
  }
  return out as T;
}

function serializeRows<T extends Record<string, unknown>>(rows: T[]): T[] {
  return rows.map(serializeRow);
}

function stripProtectedKeys(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  const clone: Record<string, unknown> = { ...(body as Record<string, unknown>) };
  delete clone.id;
  delete clone.userId;
  delete clone.user_id;
  delete clone.createdAt;
  delete clone.updatedAt;
  delete clone.created_at;
  delete clone.updated_at;
  return clone;
}

function getParam(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function requireUid(req: AuthenticatedRequest): string {
  if (!req.uid) {
    throw Object.assign(new Error('Sesi autentikasi tidak ditemukan.'), { statusCode: 401 });
  }
  return req.uid;
}

// Whitelisted table map for curriculum entities & backup collections
const CURRICULUM_ENTITY_MAP = {
  learning_outcomes: learningOutcomes,
  learning_objectives: learningObjectives,
  learning_sequences: learningSequences,
  annual_programs: annualPrograms,
  semester_programs: semesterPrograms,
  academic_calendars: academicCalendars,
  effective_week_plans: effectiveWeekPlans,
  learning_criteria: learningCriteria,
  teaching_modules: teachingModules,
  assessments: assessments,
  worksheets: worksheets,
  teaching_materials: teachingMaterials,
  teacher_journals: teacherJournals,
  templates: templates,
} as const;

type CurriculumEntityKey = keyof typeof CURRICULUM_ENTITY_MAP;

const BACKUP_TABLE_MAP: Record<BackupCollectionName, (typeof CURRICULUM_ENTITY_MAP)[CurriculumEntityKey] | typeof madrasah | typeof teachers | typeof academicYears | typeof classes | typeof students | typeof subjects | typeof learningContexts | typeof documents | typeof assessmentQuestions | typeof studentReports | typeof studentAttendanceSessions | typeof studentRaportCards | typeof bkCases | typeof bkSchedules | typeof teacherPerformances | typeof teacherSchedules | typeof appSettings> = {
  madrasah,
  teachers,
  academic_years: academicYears,
  classes,
  students,
  subjects,
  learning_contexts: learningContexts,
  templates,
  documents,
  learning_outcomes: learningOutcomes,
  learning_objectives: learningObjectives,
  learning_sequences: learningSequences,
  annual_programs: annualPrograms,
  semester_programs: semesterPrograms,
  academic_calendars: academicCalendars,
  effective_week_plans: effectiveWeekPlans,
  learning_criteria: learningCriteria,
  teaching_modules: teachingModules,
  assessments,
  assessment_questions: assessmentQuestions,
  worksheets,
  teaching_materials: teachingMaterials,
  teacher_journals: teacherJournals,
  student_reports: studentReports,
  student_attendance_sessions: studentAttendanceSessions,
  student_raport_cards: studentRaportCards,
  bk_cases: bkCases,
  bk_schedules: bkSchedules,
  teacher_performances: teacherPerformances,
  teacher_schedules: teacherSchedules,
  app_settings: appSettings,
};

function normalizeExportFormat(val: unknown): 'DOCX' | 'PDF' {
  return val === 'PDF' ? 'PDF' : 'DOCX';
}

function normalizeDesignStyle(val: unknown): 'Formal' | 'Minimalis' | 'Modern' | 'Madrasah' {
  if (val === 'Formal' || val === 'Minimalis' || val === 'Modern' || val === 'Madrasah') {
    return val;
  }
  return 'Madrasah';
}

const VALID_APP_THEMES = new Set([
  'madrasah-emerald',
  'emerald-executive',
  'ocean-sapphire',
  'royal-teal',
  'warm-classic',
]);

function normalizeAppTheme(val: unknown): AppThemeId {
  return typeof val === 'string' && VALID_APP_THEMES.has(val)
    ? (val as AppThemeId)
    : 'madrasah-emerald';
}

function normalizeKopConfig(raw: unknown): KopDokumenConfig {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const size = src.ukuran_logo;
  const line = src.gaya_garis;
  const ukuran_logo: KopDokumenConfig['ukuran_logo'] =
    size === 'kecil' ? 'kecil' : size === 'besar' ? 'besar' : 'sedang';
  const gaya_garis: KopDokumenConfig['gaya_garis'] =
    line === 'tunggal' ? 'tunggal' : line === 'tebal' ? 'tebal' : 'ganda';
  return {
    baris_atas_1: safeStr(src.baris_atas_1, 160).trim(),
    baris_atas_2: safeStr(src.baris_atas_2, 160).trim(),
    sub_judul: safeStr(src.sub_judul, 200).trim(),
    tampilkan_logo_kiri: src.tampilkan_logo_kiri !== false,
    tampilkan_logo_kanan: src.tampilkan_logo_kanan !== false,
    ukuran_logo,
    gaya_garis,
    tampilkan_nsm_npsn: src.tampilkan_nsm_npsn !== false,
    tampilkan_kontak: src.tampilkan_kontak !== false,
  };
}

function sanitizeLogoUrl(val: unknown): string | null {
  const cleaned = safeNullableStr(val, 250000);
  if (!cleaned) return null;
  if (
    cleaned.startsWith('https://') ||
    cleaned.startsWith('http://') ||
    /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleaned)
  ) {
    return cleaned;
  }
  return null;
}

export function createDbRouter() {
  const router = express.Router();
  router.use(requireFirebaseAuth);
  router.use((_req, res, next) => {
    if (!isPostgresConfigured()) {
      res.status(503).json({
        error: 'Database PostgreSQL server belum dikonfigurasi.',
        code: 'DB_NOT_CONFIGURED',
      });
      return;
    }
    next();
  });

  // -------------------------------------------------------------------------
  // 1. Profile
  // -------------------------------------------------------------------------
  router.get('/profile', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const [row] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
      res.json({ data: row ? serializeRow(row) : null });
    } catch (error) {
      console.error('Error fetching profile:', error);
      next(new Error('Gagal memuat profil pengguna.', { cause: error }));
    }
  });

  router.post('/profile/ensure', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const [existing] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
      if (existing) {
        res.json({ data: serializeRow(existing) });
        return;
      }

      const email = safeNullableStr(body.email ?? req.userEmail ?? null, 150);
      const fallbackName = safeStr(
        body.full_name || (email ? email.split('@')[0] : 'Guru MI'),
        120
      );
      const now = new Date();
      const [created] = await db
        .insert(profiles)
        .values({
          id: uid,
          userId: uid,
          full_name: fallbackName || 'Guru MI',
          email,
          avatar_url: safeNullableStr(body.avatar_url, 250000),
          role: 'guru',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: profiles.id,
          set: { updatedAt: now },
        })
        .returning();

      res.json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error ensuring profile:', error);
      next(new Error('Gagal menyiapkan profil pengguna.', { cause: error }));
    }
  });

  router.put('/profile', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const fullName = safeReqStr(body.full_name, 'Guru MI', 1, 120);
      const email = safeNullableStr(body.email ?? req.userEmail ?? null, 150);
      const avatarUrl = safeNullableStr(body.avatar_url, 250000);

      const [updated] = await db
        .insert(profiles)
        .values({
          id: uid,
          userId: uid,
          full_name: fullName,
          email,
          avatar_url: avatarUrl,
          role: 'guru',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: profiles.id,
          set: {
            full_name: fullName,
            email,
            ...(body.avatar_url !== undefined ? { avatar_url: avatarUrl } : {}),
            updatedAt: now,
          },
        })
        .returning();

      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating profile:', error);
      next(new Error('Gagal memperbarui profil pengguna.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 2. App Settings
  // -------------------------------------------------------------------------
  router.get('/settings', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, uid)).limit(1);
      if (existing) {
        res.json({ data: serializeRow(existing) });
        return;
      }

      const now = new Date();
      const [created] = await db
        .insert(appSettings)
        .values({
          id: uid,
          userId: uid,
          active_academic_year_id: null,
          active_madrasah_id: null,
          active_teacher_id: null,
          kurikulum_default: 'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          ukuran_kertas: 'A4',
          kop_surat_otomatis: true,
          bahasa_dokumen: 'id',
          ai_model_default: 'gemini-4-hydrogen',
          ai_provider: 'auto',
          ai_base_url: null,
          gemini_api_key: null,
          default_export_format: 'DOCX',
          default_template_style: 'Madrasah',
          kop_config: normalizeKopConfig(null),
          app_theme: 'madrasah-emerald',
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.id,
          set: { updatedAt: now },
        })
        .returning();

      res.json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error fetching app settings:', error);
      next(new Error('Gagal memuat pengaturan aplikasi.', { cause: error }));
    }
  });

  router.put('/settings', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, uid)).limit(1);
      const now = new Date();

      const nextValues = {
        active_academic_year_id:
          body.active_academic_year_id !== undefined
            ? safeOptId(body.active_academic_year_id)
            : existing?.active_academic_year_id ?? null,
        active_madrasah_id:
          body.active_madrasah_id !== undefined
            ? safeOptId(body.active_madrasah_id)
            : existing?.active_madrasah_id ?? null,
        active_teacher_id:
          body.active_teacher_id !== undefined
            ? safeOptId(body.active_teacher_id)
            : existing?.active_teacher_id ?? null,
        kurikulum_default: safeReqStr(
          body.kurikulum_default ?? existing?.kurikulum_default,
          'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          2,
          200
        ),
        ukuran_kertas:
          body.ukuran_kertas === 'F4' || body.ukuran_kertas === 'Letter' || body.ukuran_kertas === 'A4'
            ? body.ukuran_kertas
            : existing?.ukuran_kertas ?? 'A4',
        kop_surat_otomatis:
          body.kop_surat_otomatis !== undefined
            ? Boolean(body.kop_surat_otomatis)
            : existing?.kop_surat_otomatis ?? true,
        bahasa_dokumen: 'id',
        ai_model_default: safeReqStr(
          body.ai_model_default ?? existing?.ai_model_default,
          'gemini-4-hydrogen',
          2,
          120
        ),
        ai_provider: safeReqStr(
          body.ai_provider ?? existing?.ai_provider,
          'auto',
          2,
          40
        ),
        ai_base_url:
          body.ai_base_url !== undefined
            ? (() => {
                const raw = safeNullableStr(body.ai_base_url, 300);
                return raw ? validateSafeExternalBaseUrl(raw) : null;
              })()
            : existing?.ai_base_url ?? null,
        gemini_api_key:
          body.gemini_api_key !== undefined
            ? safeNullableStr(body.gemini_api_key, 500)
            : existing?.gemini_api_key ?? null,
        default_export_format: normalizeExportFormat(
          body.default_export_format ?? existing?.default_export_format
        ),
        default_template_style: normalizeDesignStyle(
          body.default_template_style ?? existing?.default_template_style
        ),
        kop_config:
          body.kop_config !== undefined
            ? normalizeKopConfig(body.kop_config)
            : existing?.kop_config ?? normalizeKopConfig(null),
        app_theme: normalizeAppTheme(body.app_theme ?? existing?.app_theme),
      };

      const [updated] = await db
        .insert(appSettings)
        .values({
          id: uid,
          userId: uid,
          ...nextValues,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: appSettings.id,
          set: {
            ...nextValues,
            updatedAt: now,
          },
        })
        .returning();

      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating app settings:', error);
      next(new Error('Gagal menyimpan pengaturan aplikasi.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 3. Madrasah
  // -------------------------------------------------------------------------
  router.get('/madrasah', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(madrasah)
        .where(eq(madrasah.userId, uid))
        .orderBy(desc(madrasah.createdAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing madrasah:', error);
      next(new Error('Gagal memuat data madrasah.', { cause: error }));
    }
  });

  router.post('/madrasah', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(madrasah)
        .values({
          userId: uid,
          nama_madrasah: safeStr(body.nama_madrasah, 150),
          nsm: safeNullableStr(body.nsm, 30),
          npsn: safeNullableStr(body.npsn, 30),
          alamat: safeNullableStr(body.alamat, 300),
          desa_kelurahan: safeNullableStr(body.desa_kelurahan, 100),
          kecamatan: safeNullableStr(body.kecamatan, 100),
          kabupaten_kota: safeNullableStr(body.kabupaten_kota, 100),
          provinsi: safeNullableStr(body.provinsi, 100),
          kode_pos: safeNullableStr(body.kode_pos, 15),
          telepon: safeNullableStr(body.telepon, 30),
          email: safeNullableStr(body.email, 150),
          logo_url: sanitizeLogoUrl(body.logo_url),
          logo_kanan_url: sanitizeLogoUrl(body.logo_kanan_url),
          nama_kepala_madrasah: safeNullableStr(body.nama_kepala_madrasah, 150),
          nip_kepala_madrasah: safeNullableStr(body.nip_kepala_madrasah, 40),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating madrasah:', error);
      next(new Error('Gagal menyimpan data madrasah.', { cause: error }));
    }
  });

  router.put('/madrasah/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(madrasah)
        .set({
          nama_madrasah: safeStr(body.nama_madrasah, 150),
          nsm: safeNullableStr(body.nsm, 30),
          npsn: safeNullableStr(body.npsn, 30),
          alamat: safeNullableStr(body.alamat, 300),
          desa_kelurahan: safeNullableStr(body.desa_kelurahan, 100),
          kecamatan: safeNullableStr(body.kecamatan, 100),
          kabupaten_kota: safeNullableStr(body.kabupaten_kota, 100),
          provinsi: safeNullableStr(body.provinsi, 100),
          kode_pos: safeNullableStr(body.kode_pos, 15),
          telepon: safeNullableStr(body.telepon, 30),
          email: safeNullableStr(body.email, 150),
          logo_url: sanitizeLogoUrl(body.logo_url),
          logo_kanan_url: sanitizeLogoUrl(body.logo_kanan_url),
          nama_kepala_madrasah: safeNullableStr(body.nama_kepala_madrasah, 150),
          nip_kepala_madrasah: safeNullableStr(body.nip_kepala_madrasah, 40),
          updatedAt: new Date(),
        })
        .where(and(eq(madrasah.id, id), eq(madrasah.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data madrasah tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating madrasah:', error);
      next(new Error('Gagal memperbarui data madrasah.', { cause: error }));
    }
  });

  router.delete('/madrasah/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(madrasah)
        .where(and(eq(madrasah.id, id), eq(madrasah.userId, uid)))
        .returning({ id: madrasah.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data madrasah tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting madrasah:', error);
      next(new Error('Gagal menghapus data madrasah.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 4. Teachers
  // -------------------------------------------------------------------------
  router.get('/teachers', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(teachers).where(eq(teachers.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return a.nama_lengkap.localeCompare(b.nama_lengkap, 'id');
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing teachers:', error);
      next(new Error('Gagal memuat data guru.', { cause: error }));
    }
  });

  router.post('/teachers', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const isPrimary = Boolean(body.is_primary);
      const now = new Date();

      const created = await db.transaction(async (tx) => {
        if (isPrimary) {
          await tx
            .update(teachers)
            .set({ is_primary: false, updatedAt: now })
            .where(and(eq(teachers.userId, uid), eq(teachers.is_primary, true)));
        }
        const [inserted] = await tx
          .insert(teachers)
          .values({
            userId: uid,
            madrasah_id: safeOptId(body.madrasah_id),
            nama_lengkap: safeStr(body.nama_lengkap, 150),
            nip: safeNullableStr(body.nip, 40),
            nuptk: safeNullableStr(body.nuptk, 40),
            jabatan: safeReqStr(body.jabatan, 'Guru Kelas', 1, 100),
            pangkat_golongan: safeNullableStr(body.pangkat_golongan, 60),
            status_kepegawaian: safeReqStr(body.status_kepegawaian, 'PNS', 1, 60),
            telepon: safeNullableStr(body.telepon, 30),
            email: safeNullableStr(body.email, 150),
            is_primary: isPrimary,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return inserted;
      });
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating teacher:', error);
      next(new Error('Gagal menyimpan data guru.', { cause: error }));
    }
  });

  router.put('/teachers/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const isPrimary = Boolean(body.is_primary);
      const now = new Date();

      const updated = await db.transaction(async (tx) => {
        if (isPrimary) {
          await tx
            .update(teachers)
            .set({ is_primary: false, updatedAt: now })
            .where(and(eq(teachers.userId, uid), ne(teachers.id, id), eq(teachers.is_primary, true)));
        }
        const [row] = await tx
          .update(teachers)
          .set({
            madrasah_id: safeOptId(body.madrasah_id),
            nama_lengkap: safeStr(body.nama_lengkap, 150),
            nip: safeNullableStr(body.nip, 40),
            nuptk: safeNullableStr(body.nuptk, 40),
            jabatan: safeReqStr(body.jabatan, 'Guru Kelas', 1, 100),
            pangkat_golongan: safeNullableStr(body.pangkat_golongan, 60),
            status_kepegawaian: safeReqStr(body.status_kepegawaian, 'PNS', 1, 60),
            telepon: safeNullableStr(body.telepon, 30),
            email: safeNullableStr(body.email, 150),
            is_primary: isPrimary,
            updatedAt: now,
          })
          .where(and(eq(teachers.id, id), eq(teachers.userId, uid)))
          .returning();
        return row;
      });

      if (!updated) {
        res.status(404).json({ error: 'Data guru tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating teacher:', error);
      next(new Error('Gagal memperbarui data guru.', { cause: error }));
    }
  });

  router.delete('/teachers/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(teachers)
        .where(and(eq(teachers.id, id), eq(teachers.userId, uid)))
        .returning({ id: teachers.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data guru tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting teacher:', error);
      next(new Error('Gagal menghapus data guru.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 5. Academic Years
  // -------------------------------------------------------------------------
  router.get('/academic-years', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(academicYears).where(eq(academicYears.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return b.tahun_pelajaran.localeCompare(a.tahun_pelajaran);
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing academic years:', error);
      next(new Error('Gagal memuat tahun pelajaran.', { cause: error }));
    }
  });

  router.post('/academic-years', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const isActive = Boolean(body.is_active);
      const now = new Date();

      const created = await db.transaction(async (tx) => {
        if (isActive) {
          await tx
            .update(academicYears)
            .set({ is_active: false, updatedAt: now })
            .where(and(eq(academicYears.userId, uid), eq(academicYears.is_active, true)));
        }
        const [inserted] = await tx
          .insert(academicYears)
          .values({
            userId: uid,
            tahun_pelajaran: safeStr(body.tahun_pelajaran, 20),
            semester: safeReqSemester(body.semester, 'Ganjil'),
            is_active: isActive,
            tanggal_mulai: safeNullableStr(body.tanggal_mulai, 20),
            tanggal_selesai: safeNullableStr(body.tanggal_selesai, 20),
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        return inserted;
      });
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating academic year:', error);
      next(new Error('Gagal menyimpan tahun pelajaran.', { cause: error }));
    }
  });

  router.put('/academic-years/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const isActive = body.is_active === true;
      const now = new Date();

      const updated = await db.transaction(async (tx) => {
        if (isActive) {
          await tx
            .update(academicYears)
            .set({ is_active: false, updatedAt: now })
            .where(
              and(
                eq(academicYears.userId, uid),
                ne(academicYears.id, id),
                eq(academicYears.is_active, true)
              )
            );
        }
        const updateSet: Record<string, unknown> = { updatedAt: now };
        if (body.tahun_pelajaran !== undefined) {
          updateSet.tahun_pelajaran = safeStr(body.tahun_pelajaran, 20);
        }
        if (body.semester !== undefined) {
          updateSet.semester = safeReqSemester(body.semester, 'Ganjil');
        }
        if (body.is_active !== undefined) {
          updateSet.is_active = Boolean(body.is_active);
        }
        if (body.tanggal_mulai !== undefined) {
          updateSet.tanggal_mulai = safeNullableStr(body.tanggal_mulai, 20);
        }
        if (body.tanggal_selesai !== undefined) {
          updateSet.tanggal_selesai = safeNullableStr(body.tanggal_selesai, 20);
        }
        const [row] = await tx
          .update(academicYears)
          .set(updateSet)
          .where(and(eq(academicYears.id, id), eq(academicYears.userId, uid)))
          .returning();
        return row;
      });

      if (!updated) {
        res.status(404).json({ error: 'Tahun pelajaran tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating academic year:', error);
      next(new Error('Gagal memperbarui tahun pelajaran.', { cause: error }));
    }
  });

  router.delete('/academic-years/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(academicYears)
        .where(and(eq(academicYears.id, id), eq(academicYears.userId, uid)))
        .returning({ id: academicYears.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Tahun pelajaran tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting academic year:', error);
      next(new Error('Gagal menghapus tahun pelajaran.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 6. Classes
  // -------------------------------------------------------------------------
  router.get('/classes', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(classes).where(eq(classes.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.tingkat !== b.tingkat) return a.tingkat - b.tingkat;
        return a.nama_rombel.localeCompare(b.nama_rombel, 'id');
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing classes:', error);
      next(new Error('Gagal memuat data kelas.', { cause: error }));
    }
  });

  router.post('/classes', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(classes)
        .values({
          userId: uid,
          academic_year_id: safeOptId(body.academic_year_id),
          tingkat: safeInt(body.tingkat, 1, 1, 6),
          fase: safeReqFase(body.fase, 'A'),
          nama_rombel: safeStr(body.nama_rombel, 30),
          jumlah_siswa: safeInt(body.jumlah_siswa, 0, 0, 200),
          wali_kelas_id: safeOptId(body.wali_kelas_id),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating class:', error);
      next(new Error('Gagal menyimpan data kelas.', { cause: error }));
    }
  });

  router.put('/classes/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(classes)
        .set({
          academic_year_id: safeOptId(body.academic_year_id),
          tingkat: safeInt(body.tingkat, 1, 1, 6),
          fase: safeReqFase(body.fase, 'A'),
          nama_rombel: safeStr(body.nama_rombel, 30),
          jumlah_siswa: safeInt(body.jumlah_siswa, 0, 0, 200),
          wali_kelas_id: safeOptId(body.wali_kelas_id),
          updatedAt: new Date(),
        })
        .where(and(eq(classes.id, id), eq(classes.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data kelas tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating class:', error);
      next(new Error('Gagal memperbarui data kelas.', { cause: error }));
    }
  });

  router.delete('/classes/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(classes)
        .where(and(eq(classes.id, id), eq(classes.userId, uid)))
        .returning({ id: classes.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data kelas tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting class:', error);
      next(new Error('Gagal menghapus data kelas.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 7. Students
  // -------------------------------------------------------------------------
  function sanitizeFaceDescriptor(val: unknown): number[] | null {
    if (!Array.isArray(val) || val.length !== 128) return null;
    const cleaned: number[] = [];
    for (const num of val) {
      if (typeof num !== 'number' || !Number.isFinite(num) || Math.abs(num) > 10) {
        return null;
      }
      cleaned.push(Math.round(num * 1000000) / 1000000);
    }
    return cleaned;
  }

  function sanitizeStudentRow(body: Record<string, unknown>) {
    const jk =
      body.jenis_kelamin === 'P' ||
      (typeof body.jenis_kelamin === 'string' && body.jenis_kelamin.trim().toUpperCase().startsWith('P'))
        ? 'P'
        : 'L';
    const st =
      body.status_siswa === 'Aktif' ||
      body.status_siswa === 'Pindah' ||
      body.status_siswa === 'Lulus' ||
      body.status_siswa === 'Nonaktif'
        ? body.status_siswa
        : 'Aktif';
    return {
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      nis: safeNullableStr(body.nis, 30),
      nisn: safeNullableStr(body.nisn, 30),
      nama_lengkap: safeReqStr(body.nama_lengkap, 'Siswa MI', 2, 150),
      jenis_kelamin: jk,
      tempat_lahir: safeNullableStr(body.tempat_lahir, 100),
      tanggal_lahir: safeNullableStr(body.tanggal_lahir, 20),
      nama_orang_tua: safeNullableStr(body.nama_orang_tua, 150),
      telepon_orang_tua: safeNullableStr(body.telepon_orang_tua, 30),
      alamat: safeNullableStr(body.alamat, 300),
      status_siswa: st,
      catatan: safeNullableStr(body.catatan, 500),
      ...(body.barcode_code !== undefined
        ? { barcode_code: safeNullableStr(body.barcode_code, 80) }
        : {}),
    };
  }

  router.get('/students', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(students).where(eq(students.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) =>
        a.nama_lengkap.localeCompare(b.nama_lengkap, 'id')
      );
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing students:', error);
      next(new Error('Gagal memuat daftar siswa.', { cause: error }));
    }
  });

  router.post('/students', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(students)
        .values({
          userId: uid,
          ...sanitizeStudentRow(body),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating student:', error);
      next(new Error('Gagal menyimpan data siswa.', { cause: error }));
    }
  });

  router.post('/students/bulk', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rowsInput = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rowsInput.length === 0) {
        res.json({ imported: 0 });
        return;
      }
      const now = new Date();
      const values = rowsInput.slice(0, 500).map((r: unknown) => ({
        userId: uid,
        ...sanitizeStudentRow(stripProtectedKeys(r)),
        createdAt: now,
        updatedAt: now,
      }));
      await db.insert(students).values(values);
      res.status(201).json({ imported: values.length });
    } catch (error) {
      console.error('Error bulk importing students:', error);
      next(new Error('Gagal mengimpor data siswa.', { cause: error }));
    }
  });

  router.put('/students/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(students)
        .set({
          ...sanitizeStudentRow(body),
          updatedAt: new Date(),
        })
        .where(and(eq(students.id, id), eq(students.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating student:', error);
      next(new Error('Gagal memperbarui data siswa.', { cause: error }));
    }
  });

  router.patch('/students/:id/biometric', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const updateSet: Record<string, unknown> = { updatedAt: new Date() };

      if (body.barcode_code !== undefined) {
        updateSet.barcode_code = safeNullableStr(body.barcode_code, 80);
      }
      if (body.face_descriptor !== undefined) {
        if (body.face_descriptor === null) {
          updateSet.face_descriptor = null;
          updateSet.face_enrolled_at = null;
        } else {
          const cleanVec = sanitizeFaceDescriptor(body.face_descriptor);
          if (!cleanVec) {
            res.status(400).json({ error: 'Vektor fitur wajah tidak valid (harus 128 dimensi numerik).' });
            return;
          }
          updateSet.face_descriptor = cleanVec;
          updateSet.face_enrolled_at =
            safeNullableStr(body.face_enrolled_at, 40) ?? new Date().toISOString();
        }
      }

      const [updated] = await db
        .update(students)
        .set(updateSet)
        .where(and(eq(students.id, id), eq(students.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating student biometric:', error);
      next(new Error('Gagal menyimpan data wajah / barcode siswa.', { cause: error }));
    }
  });

  router.delete('/students/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(students)
        .where(and(eq(students.id, id), eq(students.userId, uid)))
        .returning({ id: students.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting student:', error);
      next(new Error('Gagal menghapus data siswa.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 8. Subjects
  // -------------------------------------------------------------------------
  router.get('/subjects', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(subjects).where(eq(subjects.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        const grp = a.kelompok.localeCompare(b.kelompok, 'id');
        if (grp !== 0) return grp;
        return a.nama_mapel.localeCompare(b.nama_mapel, 'id');
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing subjects:', error);
      next(new Error('Gagal memuat mata pelajaran.', { cause: error }));
    }
  });

  router.post('/subjects', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(subjects)
        .values({
          userId: uid,
          kode_mapel: safeNullableStr(body.kode_mapel, 20),
          nama_mapel: safeStr(body.nama_mapel, 120),
          kelompok: safeReqStr(body.kelompok, 'Umum', 1, 60),
          is_default: Boolean(body.is_default),
          kkm:
            body.kkm !== null && body.kkm !== undefined
              ? safeInt(body.kkm, 75, 0, 100)
              : null,
          deskripsi: safeNullableStr(body.deskripsi, 400),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating subject:', error);
      next(new Error('Gagal menyimpan mata pelajaran.', { cause: error }));
    }
  });

  router.post('/subjects/seed', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const presets = Array.isArray(req.body?.presets) ? req.body.presets : [];
      if (presets.length === 0) {
        res.json({ inserted: 0 });
        return;
      }
      const existing = await db.select().from(subjects).where(eq(subjects.userId, uid));
      const existingNames = new Set(existing.map((item) => item.nama_mapel.trim().toLowerCase()));
      const missing = presets.filter(
        (p: Record<string, unknown>) =>
          typeof p?.nama_mapel === 'string' && !existingNames.has(p.nama_mapel.trim().toLowerCase())
      );
      if (missing.length === 0) {
        res.json({ inserted: 0 });
        return;
      }
      const now = new Date();
      await db.insert(subjects).values(
        missing.slice(0, 50).map((p: Record<string, unknown>) => ({
          userId: uid,
          kode_mapel: safeNullableStr(p.kode_mapel, 20),
          nama_mapel: safeStr(p.nama_mapel, 120),
          kelompok: safeReqStr(p.kelompok, 'Umum', 1, 60),
          is_default: true,
          kkm: p.kkm !== null && p.kkm !== undefined ? safeInt(p.kkm, 75, 0, 100) : null,
          deskripsi: safeNullableStr(p.deskripsi, 400),
          createdAt: now,
          updatedAt: now,
        }))
      );
      res.status(201).json({ inserted: missing.length });
    } catch (error) {
      console.error('Error seeding subjects:', error);
      next(new Error('Gagal menambahkan mata pelajaran default MI.', { cause: error }));
    }
  });

  router.put('/subjects/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(subjects)
        .set({
          kode_mapel: safeNullableStr(body.kode_mapel, 20),
          nama_mapel: safeStr(body.nama_mapel, 120),
          kelompok: safeReqStr(body.kelompok, 'Umum', 1, 60),
          is_default: Boolean(body.is_default),
          kkm:
            body.kkm !== null && body.kkm !== undefined
              ? safeInt(body.kkm, 75, 0, 100)
              : null,
          deskripsi: safeNullableStr(body.deskripsi, 400),
          updatedAt: new Date(),
        })
        .where(and(eq(subjects.id, id), eq(subjects.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating subject:', error);
      next(new Error('Gagal memperbarui mata pelajaran.', { cause: error }));
    }
  });

  router.delete('/subjects/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(subjects)
        .where(and(eq(subjects.id, id), eq(subjects.userId, uid)))
        .returning({ id: subjects.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Mata pelajaran tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting subject:', error);
      next(new Error('Gagal menghapus mata pelajaran.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 9. Learning Contexts
  // -------------------------------------------------------------------------
  router.get('/learning-contexts', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(learningContexts)
        .where(eq(learningContexts.userId, uid))
        .orderBy(desc(learningContexts.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing learning contexts:', error);
      next(new Error('Gagal memuat konteks pembelajaran.', { cause: error }));
    }
  });

  router.post('/learning-contexts', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(learningContexts)
        .values({
          userId: uid,
          nama_konteks: safeNullableStr(body.nama_konteks, 150),
          madrasah_id: safeOptId(body.madrasah_id),
          academic_year_id: safeOptId(body.academic_year_id),
          semester: safeSemester(body.semester),
          class_id: safeOptId(body.class_id),
          subject_id: safeOptId(body.subject_id),
          teacher_id: safeOptId(body.teacher_id),
          fase: safeReqFase(body.fase, 'B'),
          materi_pokok: safeNullableStr(body.materi_pokok, 300),
          alokasi_waktu_jp:
            body.alokasi_waktu_jp !== null && body.alokasi_waktu_jp !== undefined
              ? safeInt(body.alokasi_waktu_jp, 2, 0, 500)
              : null,
          jumlah_pertemuan:
            body.jumlah_pertemuan !== null && body.jumlah_pertemuan !== undefined
              ? safeInt(body.jumlah_pertemuan, 1, 0, 100)
              : null,
          karakteristik_siswa: safeNullableStr(body.karakteristik_siswa, 1500),
          kurikulum: safeNullableStr(body.kurikulum, 200),
          referensi_cp: safeNullableStr(body.referensi_cp, 3000),
          tujuan_pembelajaran: safeNullableStr(body.tujuan_pembelajaran, 3000),
          model_pembelajaran: safeNullableStr(body.model_pembelajaran, 200),
          metode_pembelajaran: safeNullableStr(body.metode_pembelajaran, 300),
          catatan_kurikulum: safeNullableStr(body.catatan_kurikulum, 1500),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating learning context:', error);
      next(new Error('Gagal menyimpan konteks pembelajaran.', { cause: error }));
    }
  });

  router.put('/learning-contexts/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(learningContexts)
        .set({
          nama_konteks: safeNullableStr(body.nama_konteks, 150),
          madrasah_id: safeOptId(body.madrasah_id),
          academic_year_id: safeOptId(body.academic_year_id),
          semester: safeSemester(body.semester),
          class_id: safeOptId(body.class_id),
          subject_id: safeOptId(body.subject_id),
          teacher_id: safeOptId(body.teacher_id),
          fase: safeReqFase(body.fase, 'B'),
          materi_pokok: safeNullableStr(body.materi_pokok, 300),
          alokasi_waktu_jp:
            body.alokasi_waktu_jp !== null && body.alokasi_waktu_jp !== undefined
              ? safeInt(body.alokasi_waktu_jp, 2, 0, 500)
              : null,
          jumlah_pertemuan:
            body.jumlah_pertemuan !== null && body.jumlah_pertemuan !== undefined
              ? safeInt(body.jumlah_pertemuan, 1, 0, 100)
              : null,
          karakteristik_siswa: safeNullableStr(body.karakteristik_siswa, 1500),
          kurikulum: safeNullableStr(body.kurikulum, 200),
          referensi_cp: safeNullableStr(body.referensi_cp, 3000),
          tujuan_pembelajaran: safeNullableStr(body.tujuan_pembelajaran, 3000),
          model_pembelajaran: safeNullableStr(body.model_pembelajaran, 200),
          metode_pembelajaran: safeNullableStr(body.metode_pembelajaran, 300),
          catatan_kurikulum: safeNullableStr(body.catatan_kurikulum, 1500),
          updatedAt: new Date(),
        })
        .where(and(eq(learningContexts.id, id), eq(learningContexts.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Konteks pembelajaran tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating learning context:', error);
      next(new Error('Gagal memperbarui konteks pembelajaran.', { cause: error }));
    }
  });

  router.delete('/learning-contexts/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(learningContexts)
        .where(and(eq(learningContexts.id, id), eq(learningContexts.userId, uid)))
        .returning({ id: learningContexts.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Konteks pembelajaran tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting learning context:', error);
      next(new Error('Gagal menghapus konteks pembelajaran.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 10. Documents & Versions
  // -------------------------------------------------------------------------
  router.get('/documents', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(documents)
        .where(eq(documents.userId, uid))
        .orderBy(desc(documents.updatedAt));
      res.json({
        data: rows.map((r) => ({
          ...serializeRow(r),
          content_blocks: deserializeBlocksFromFirestore(r.content_blocks),
        })),
      });
    } catch (error) {
      console.error('Error listing documents:', error);
      next(new Error('Gagal memuat daftar dokumen.', { cause: error }));
    }
  });

  router.get('/documents/:id/versions', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const documentId = getParam(req.params.id);
      const rows = await db
        .select()
        .from(documentVersions)
        .where(
          and(
            eq(documentVersions.document_id, documentId),
            eq(documentVersions.userId, uid)
          )
        )
        .orderBy(desc(documentVersions.version_number));
      res.json({
        data: rows.map((r) => ({
          ...serializeRow(r),
          snapshot_blocks: deserializeBlocksFromFirestore(r.snapshot_blocks),
        })),
      });
    } catch (error) {
      console.error('Error listing document versions:', error);
      next(new Error('Gagal memuat riwayat versi dokumen.', { cause: error }));
    }
  });

  router.post('/documents', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const safeStatus = safeDocStatus(body.status, 'Draft');
      const safeJudul = safeReqStr(body.judul, 'Dokumen Perangkat Ajar', 3, 200);
      const blocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
      const now = new Date();

      const created = await db.transaction(async (tx) => {
        const [docRow] = await tx
          .insert(documents)
          .values({
            userId: uid,
            madrasah_id: safeOptId(body.madrasah_id),
            teacher_id: safeOptId(body.teacher_id),
            academic_year_id: safeOptId(body.academic_year_id),
            class_id: safeOptId(body.class_id),
            subject_id: safeOptId(body.subject_id),
            learning_context_id: safeOptId(body.learning_context_id),
            judul: safeJudul,
            jenis_dokumen: safeReqStr(body.jenis_dokumen, 'Modul Ajar', 2, 60),
            semester: safeSemester(body.semester),
            fase: safeFase(body.fase),
            status: safeStatus,
            ringkasan: safeNullableStr(body.ringkasan, 1000),
            file_url: safeNullableStr(body.file_url, 500),
            folder_name: safeNullableStr(body.folder_name, 100),
            template_style: safeTemplateStyle(body.template_style),
            content_blocks: blocks,
            linked_source_collection: safeNullableStr(body.linked_source_collection, 60),
            linked_source_id: safeOptId(body.linked_source_id),
            tags: safeTagsList(body.tags),
            version_number: 1,
            is_archived: body.is_archived !== undefined ? Boolean(body.is_archived) : safeStatus === 'Arsip',
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        await tx.insert(documentVersions).values({
          userId: uid,
          document_id: docRow.id,
          version_number: 1,
          judul: safeJudul,
          catatan_perubahan: 'Versi awal dokumen dibuat.',
          snapshot_blocks: blocks,
          createdAt: now,
          updatedAt: now,
        });

        return docRow;
      });

      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating document:', error);
      next(new Error('Gagal membuat dokumen baru.', { cause: error }));
    }
  });

  router.put('/documents/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const updateSet: Record<string, unknown> = { updatedAt: new Date() };

      if (body.madrasah_id !== undefined) updateSet.madrasah_id = safeOptId(body.madrasah_id);
      if (body.teacher_id !== undefined) updateSet.teacher_id = safeOptId(body.teacher_id);
      if (body.academic_year_id !== undefined) updateSet.academic_year_id = safeOptId(body.academic_year_id);
      if (body.class_id !== undefined) updateSet.class_id = safeOptId(body.class_id);
      if (body.subject_id !== undefined) updateSet.subject_id = safeOptId(body.subject_id);
      if (body.learning_context_id !== undefined) updateSet.learning_context_id = safeOptId(body.learning_context_id);
      if (body.judul !== undefined) updateSet.judul = safeReqStr(body.judul, 'Dokumen Perangkat Ajar', 3, 200);
      if (body.jenis_dokumen !== undefined) updateSet.jenis_dokumen = safeReqStr(body.jenis_dokumen, 'Modul Ajar', 2, 60);
      if (body.semester !== undefined) updateSet.semester = safeSemester(body.semester);
      if (body.fase !== undefined) updateSet.fase = safeFase(body.fase);
      if (body.status !== undefined) updateSet.status = safeDocStatus(body.status);
      if (body.ringkasan !== undefined) updateSet.ringkasan = safeNullableStr(body.ringkasan, 1000);
      if (body.file_url !== undefined) updateSet.file_url = safeNullableStr(body.file_url, 500);
      if (body.folder_name !== undefined) updateSet.folder_name = safeNullableStr(body.folder_name, 100);
      if (body.template_style !== undefined) updateSet.template_style = safeTemplateStyle(body.template_style);
      if (body.content_blocks !== undefined) {
        updateSet.content_blocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
      }
      if (body.linked_source_collection !== undefined) {
        updateSet.linked_source_collection = safeNullableStr(body.linked_source_collection, 60);
      }
      if (body.linked_source_id !== undefined) updateSet.linked_source_id = safeOptId(body.linked_source_id);
      if (body.tags !== undefined) updateSet.tags = safeTagsList(body.tags);
      if (body.is_archived !== undefined) {
        updateSet.is_archived = Boolean(body.is_archived);
      } else if (body.status !== undefined) {
        updateSet.is_archived = safeDocStatus(body.status) === 'Arsip';
      }

      const [updated] = await db
        .update(documents)
        .set(updateSet)
        .where(and(eq(documents.id, id), eq(documents.userId, uid)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      res.json({
        data: {
          ...serializeRow(updated),
          content_blocks: deserializeBlocksFromFirestore(updated.content_blocks),
        },
      });
    } catch (error) {
      console.error('Error updating document:', error);
      next(new Error('Gagal memperbarui dokumen.', { cause: error }));
    }
  });

  router.post(
    '/documents/:id/editor-content',
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const uid = requireUid(req);
        const id = getParam(req.params.id);
        const body = stripProtectedKeys(req.body);
        const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
        const safeJudul = safeReqStr(body.judul, 'Dokumen Perangkat Ajar', 3, 200);
        const safeStatus = safeDocStatus(body.status);
        const safeStyle = safeReqTemplateStyle(body.template_style, 'Madrasah');
        const createSnapshot = Boolean(body.createVersionSnapshot);
        const currentVer = safeInt(body.currentVersionNumber, 1, 1, 1000);
        const nextVersion = createSnapshot ? Math.min(currentVer + 1, 1000) : currentVer;
        const summary = blocksToPlainSummary(cleanBlocks);
        const now = new Date();

        const updated = await db.transaction(async (tx) => {
          const [docRow] = await tx
            .update(documents)
            .set({
              judul: safeJudul,
              status: safeStatus,
              folder_name: safeNullableStr(body.folder_name, 100),
              template_style: safeStyle,
              content_blocks: cleanBlocks,
              ringkasan: summary ? summary.slice(0, 1000) : null,
              version_number: nextVersion,
              is_archived: safeStatus === 'Arsip',
              updatedAt: now,
            })
            .where(and(eq(documents.id, id), eq(documents.userId, uid)))
            .returning();

          if (!docRow) return null;

          if (createSnapshot) {
            await tx.insert(documentVersions).values({
              userId: uid,
              document_id: id,
              version_number: nextVersion,
              judul: safeJudul,
              catatan_perubahan: safeNullableStr(
                body.catatanPerubahan || 'Disimpan secara manual melalui Editor Dokumen SIPENA-MISP.',
                500
              ),
              snapshot_blocks: cleanBlocks,
              createdAt: now,
              updatedAt: now,
            });
          }
          return docRow;
        });

        if (!updated) {
          res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
          return;
        }
        res.json({
          data: {
            ...serializeRow(updated),
            content_blocks: deserializeBlocksFromFirestore(updated.content_blocks),
          },
        });
      } catch (error) {
        console.error('Error saving editor content:', error);
        next(new Error('Gagal menyimpan isi editor dokumen.', { cause: error }));
      }
    }
  );

  router.delete('/documents/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(documents)
        .where(and(eq(documents.id, id), eq(documents.userId, uid)))
        .returning({ id: documents.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting document:', error);
      next(new Error('Gagal menghapus dokumen.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 11. Archive Sync & Document Relationships
  // -------------------------------------------------------------------------
  router.post('/archive/sync', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const meta = (body.meta && typeof body.meta === 'object' ? body.meta : {}) as Record<string, unknown>;
      const safeJenis = safeReqStr(body.jenisDokumen, 'Modul Ajar', 2, 60);
      const safeJudul = safeReqStr(body.judul, `Dokumen ${safeJenis}`, 3, 200);
      const status = safeDocStatus(meta.status, 'Draft');
      const safeVer = safeInt(body.versionNumber, 1, 1, 1000);
      const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.contentBlocks));
      const safeExistingDocId = safeOptId(body.existingDocumentId);
      const safeLinkedCol = safeNullableStr(body.linkedSourceCollection, 60);
      const safeLinkedId = safeOptId(body.linkedSourceId);
      const safeTags = safeTagsList([safeJenis.toLowerCase()]);
      const now = new Date();

      const documentId = await db.transaction(async (tx) => {
        if (safeExistingDocId) {
          const [existing] = await tx
            .select()
            .from(documents)
            .where(and(eq(documents.id, safeExistingDocId), eq(documents.userId, uid)))
            .limit(1);

          if (existing) {
            const blocksToSave =
              cleanBlocks.length > 0
                ? cleanBlocks
                : sanitizeDocumentBlocks(deserializeBlocksFromFirestore(existing.content_blocks));

            await tx
              .update(documents)
              .set({
                madrasah_id: safeOptId(meta.madrasah_id),
                teacher_id: safeOptId(meta.teacher_id),
                academic_year_id: safeOptId(meta.academic_year_id),
                class_id: safeOptId(meta.class_id),
                subject_id: safeOptId(meta.subject_id),
                learning_context_id: safeOptId(meta.learning_context_id),
                judul: safeJudul,
                jenis_dokumen: safeJenis,
                semester: safeSemester(meta.semester),
                fase: safeFase(meta.fase),
                status,
                ringkasan: safeNullableStr(meta.ringkasan, 1000),
                content_blocks: blocksToSave,
                linked_source_collection: safeLinkedCol ?? existing.linked_source_collection,
                linked_source_id: safeLinkedId ?? existing.linked_source_id,
                tags: safeTags,
                version_number: safeVer,
                is_archived: status === 'Arsip',
                updatedAt: now,
              })
              .where(and(eq(documents.id, safeExistingDocId), eq(documents.userId, uid)));

            await tx.insert(documentVersions).values({
              userId: uid,
              document_id: safeExistingDocId,
              version_number: safeVer,
              judul: safeJudul,
              catatan_perubahan: safeNullableStr(
                body.changeNote || 'Pembaruan perangkat ajar dari generator AI.',
                500
              ),
              snapshot_blocks: blocksToSave,
              createdAt: now,
              updatedAt: now,
            });
            return safeExistingDocId;
          }
        }

        const [docRow] = await tx
          .insert(documents)
          .values({
            userId: uid,
            madrasah_id: safeOptId(meta.madrasah_id),
            teacher_id: safeOptId(meta.teacher_id),
            academic_year_id: safeOptId(meta.academic_year_id),
            class_id: safeOptId(meta.class_id),
            subject_id: safeOptId(meta.subject_id),
            learning_context_id: safeOptId(meta.learning_context_id),
            judul: safeJudul,
            jenis_dokumen: safeJenis,
            semester: safeSemester(meta.semester),
            fase: safeFase(meta.fase),
            status,
            ringkasan: safeNullableStr(meta.ringkasan, 1000),
            file_url: null,
            folder_name: null,
            template_style: 'Madrasah',
            content_blocks: cleanBlocks,
            linked_source_collection: safeLinkedCol,
            linked_source_id: safeLinkedId,
            tags: safeTags,
            version_number: 1,
            is_archived: status === 'Arsip',
            createdAt: now,
            updatedAt: now,
          })
          .returning();

        await tx.insert(documentVersions).values({
          userId: uid,
          document_id: docRow.id,
          version_number: 1,
          judul: safeJudul,
          catatan_perubahan: safeNullableStr(
            body.changeNote || 'Dokumen dibuat melalui generator SIPENA-MISP.',
            500
          ),
          snapshot_blocks: cleanBlocks,
          createdAt: now,
          updatedAt: now,
        });

        return docRow.id;
      });

      res.json({ documentId });
    } catch (error) {
      console.error('Error syncing archive document:', error);
      next(new Error('Gagal menyinkronkan dokumen ke arsip.', { cause: error }));
    }
  });

  router.get('/relationships', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(documentRelationships)
        .where(eq(documentRelationships.userId, uid))
        .orderBy(desc(documentRelationships.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing relationships:', error);
      next(new Error('Gagal memuat relasi dokumen.', { cause: error }));
    }
  });

  router.post('/relationships', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const safeSourceId = safeOptId(body.sourceId);
      const safeTargetId = safeOptId(body.targetId);
      if (!safeSourceId || !safeTargetId) {
        res.json({ ok: true });
        return;
      }

      const targetCollection = safeReqStr(body.targetCollection, 'documents', 2, 60);
      const now = new Date();
      const nowIso = now.toISOString().slice(0, 50);

      const [existing] = await db
        .select()
        .from(documentRelationships)
        .where(
          and(
            eq(documentRelationships.userId, uid),
            eq(documentRelationships.source_id, safeSourceId),
            eq(documentRelationships.target_id, safeTargetId),
            eq(documentRelationships.target_collection, targetCollection)
          )
        )
        .limit(1);

      if (existing) {
        await db
          .update(documentRelationships)
          .set({
            source_title: safeNullableStr(body.sourceTitle, 200),
            source_updated_at: safeNullableStr(body.sourceUpdatedAt, 50),
            target_title: safeNullableStr(body.targetTitle, 200),
            synced_at: nowIso,
            updatedAt: now,
          })
          .where(eq(documentRelationships.id, existing.id));
      } else {
        await db.insert(documentRelationships).values({
          userId: uid,
          source_collection: safeReqStr(body.sourceCollection, 'documents', 2, 60),
          source_id: safeSourceId,
          source_title: safeNullableStr(body.sourceTitle, 200),
          source_type: safeReqStr(body.sourceType, 'Dokumen', 1, 60),
          source_updated_at: safeNullableStr(body.sourceUpdatedAt, 50),
          target_collection: targetCollection,
          target_id: safeTargetId,
          target_title: safeNullableStr(body.targetTitle, 200),
          target_type: safeReqStr(body.targetType, 'Dokumen', 1, 60),
          synced_at: nowIso,
          createdAt: now,
          updatedAt: now,
        });
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error recording document relationship:', error);
      next(new Error('Gagal menyimpan relasi dokumen.', { cause: error }));
    }
  });

  router.get('/upstream-status', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = requireUid(req);
      const sourceCollection = getParam(req.query.sourceCollection);
      const sourceId = getParam(req.query.sourceId);
      const recorded = getParam(req.query.recordedSourceUpdatedAt);
      const sourceTypeLabel = getParam(req.query.sourceTypeLabel) || 'Dokumen';

      if (!sourceId || !(sourceCollection in CURRICULUM_ENTITY_MAP)) {
        res.json({ data: null });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[sourceCollection as CurriculumEntityKey];
      const [row] = await db
        .select()
        .from(table)
        .where(and(eq(table.id, sourceId), eq(table.userId, uid)))
        .limit(1);

      if (!row) {
        res.json({ data: null });
        return;
      }

      const latestUpdatedAt =
        row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt ?? '');
      const isOutdated =
        !recorded || new Date(latestUpdatedAt).getTime() > new Date(recorded).getTime() + 1000;
      const title =
        'judul' in row && typeof row.judul === 'string' ? row.judul : sourceTypeLabel;

      res.json({
        data: {
          isOutdated,
          sourceId: row.id,
          sourceCollection,
          sourceTitle: title,
          sourceType: sourceTypeLabel,
          sourceLatestUpdatedAt: latestUpdatedAt,
          recordedSourceUpdatedAt: recorded,
        },
      });
    } catch {
      res.json({ data: null });
    }
  });

  // -------------------------------------------------------------------------
  // 12. Assessments Atomic Save & Questions
  // -------------------------------------------------------------------------
  router.get('/assessments/:id/questions', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const assessmentId = getParam(req.params.id);
      const rows = await db
        .select()
        .from(assessmentQuestions)
        .where(
          and(
            eq(assessmentQuestions.userId, uid),
            eq(assessmentQuestions.assessment_id, assessmentId)
          )
        );
      const sorted = serializeRows(rows).sort((a, b) => a.nomor_soal - b.nomor_soal);
      res.json({ data: sorted });
    } catch (error) {
      console.error('Error listing assessment questions:', error);
      next(new Error('Gagal memuat butir soal asesmen.', { cause: error }));
    }
  });

  router.post('/assessments/save', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const existingId = safeOptId(req.body?.existingId) ?? undefined;
      const header = stripProtectedKeys(req.body?.header);
      const questionsInput = Array.isArray(req.body?.questions) ? req.body.questions : [];
      const now = new Date();

      const result = await db.transaction(async (tx) => {
        let savedHeader: typeof assessments.$inferSelect | undefined;
        if (existingId) {
          const [updated] = await tx
            .update(assessments)
            .set({
              ...(header as Partial<typeof assessments.$inferInsert>),
              updatedAt: now,
            })
            .where(and(eq(assessments.id, existingId), eq(assessments.userId, uid)))
            .returning();
          if (!updated) return null;
          savedHeader = updated;
          await tx
            .delete(assessmentQuestions)
            .where(
              and(
                eq(assessmentQuestions.assessment_id, existingId),
                eq(assessmentQuestions.userId, uid)
              )
            );
        } else {
          const [created] = await tx
            .insert(assessments)
            .values({
              ...(header as Omit<typeof assessments.$inferInsert, 'userId'>),
              userId: uid,
              createdAt: now,
              updatedAt: now,
            })
            .returning();
          savedHeader = created;
          const docId = safeOptId(header.document_id);
          if (docId) {
            await tx
              .update(documents)
              .set({ linked_source_id: created.id })
              .where(and(eq(documents.id, docId), eq(documents.userId, uid)));
          }
        }

        let savedQuestions: Array<typeof assessmentQuestions.$inferSelect> = [];
        if (questionsInput.length > 0) {
          savedQuestions = await tx
            .insert(assessmentQuestions)
            .values(
              questionsInput.slice(0, 60).map((q: Record<string, unknown>, idx: number) => ({
                userId: uid,
                assessment_id: savedHeader!.id,
                nomor_soal: safeInt(q?.nomor_soal, idx + 1, 1, 100),
                bentuk_soal: safeStr(q?.bentuk_soal, 60),
                level_kognitif: safeNullableStr(q?.level_kognitif, 40),
                indikator_soal: safeNullableStr(q?.indikator_soal, 1000),
                tujuan_pembelajaran: safeNullableStr(q?.tujuan_pembelajaran, 1000),
                pertanyaan: safeStr(q?.pertanyaan, 4000),
                opsi_jawaban: Array.isArray(q?.opsi_jawaban) ? (q.opsi_jawaban as string[]) : [],
                pasangan_menjodohkan: Array.isArray(q?.pasangan_menjodohkan)
                  ? (q.pasangan_menjodohkan as Array<{ kiri: string; kanan: string }>)
                  : [],
                kunci_jawaban: safeStr(q?.kunci_jawaban, 2000),
                pembahasan: safeNullableStr(q?.pembahasan, 3000),
                skor_maksimal: safeInt(q?.skor_maksimal, 1, 1, 100),
                createdAt: now,
                updatedAt: now,
              }))
            )
            .returning();
        }

        return {
          assessment: serializeRow(savedHeader),
          questions: serializeRows(savedQuestions).sort((a, b) => a.nomor_soal - b.nomor_soal),
        };
      });

      if (!result) {
        res.status(404).json({ error: 'Asesmen tidak ditemukan.' });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Error saving assessment:', error);
      next(new Error('Gagal menyimpan asesmen dan butir soal.', { cause: error }));
    }
  });

  router.delete('/assessments/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(assessments)
        .where(and(eq(assessments.id, id), eq(assessments.userId, uid)))
        .returning({ id: assessments.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Asesmen tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting assessment:', error);
      next(new Error('Gagal menghapus asesmen.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13. Student Reports
  // -------------------------------------------------------------------------
  router.get('/student-reports', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(studentReports)
        .where(eq(studentReports.userId, uid))
        .orderBy(desc(studentReports.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing student reports:', error);
      next(new Error('Gagal memuat laporan hasil belajar.', { cause: error }));
    }
  });

  router.post('/student-reports', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      const body = stripProtectedKeys(req.body);
      delete body.upsertBySlot;
      const now = new Date();

      if (upsertBySlot) {
        const existingRows = await db
          .select()
          .from(studentReports)
          .where(eq(studentReports.userId, uid));
        const targetClass = safeOptId(body.class_id);
        const targetSubject = safeOptId(body.subject_id);
        const targetSem = safeReqSemester(body.semester, 'Ganjil');
        const targetYear = safeOptId(body.academic_year_id);
        const match = existingRows.find(
          (r) =>
            (r.class_id ?? null) === targetClass &&
            (r.subject_id ?? null) === targetSubject &&
            r.semester === targetSem &&
            (!targetYear || !r.academic_year_id || r.academic_year_id === targetYear)
        );
        if (match) {
          const [updated] = await db
            .update(studentReports)
            .set({
              ...(body as Partial<typeof studentReports.$inferInsert>),
              updatedAt: now,
            })
            .where(and(eq(studentReports.id, match.id), eq(studentReports.userId, uid)))
            .returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }

      const [created] = await db
        .insert(studentReports)
        .values({
          ...(body as Omit<typeof studentReports.$inferInsert, 'userId'>),
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating student report:', error);
      next(new Error('Gagal menyimpan laporan hasil belajar.', { cause: error }));
    }
  });

  router.put('/student-reports/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(studentReports)
        .set({
          ...(body as Partial<typeof studentReports.$inferInsert>),
          updatedAt: new Date(),
        })
        .where(and(eq(studentReports.id, id), eq(studentReports.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Laporan hasil belajar tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating student report:', error);
      next(new Error('Gagal memperbarui laporan hasil belajar.', { cause: error }));
    }
  });

  router.delete('/student-reports/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(studentReports)
        .where(and(eq(studentReports.id, id), eq(studentReports.userId, uid)))
        .returning({ id: studentReports.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Laporan hasil belajar tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting student report:', error);
      next(new Error('Gagal menghapus laporan hasil belajar.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13b. Student Attendance Sessions (Absensi Siswa)
  // -------------------------------------------------------------------------
  function sanitizeAttendancePayload(body: Record<string, unknown>) {
    const rawTanggal = typeof body.tanggal === 'string' ? body.tanggal.trim() : '';
    const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(rawTanggal)
      ? rawTanggal
      : new Date().toISOString().slice(0, 10);
    const jenis_presensi =
      body.jenis_presensi === 'Mata Pelajaran' ? 'Mata Pelajaran' : 'Harian';
    const rawRecords = Array.isArray(body.records) ? body.records : [];
    const records = rawRecords
      .slice(0, 120)
      .map((item: unknown) => {
        const r =
          item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const status =
          r.status === 'Hadir' ||
          r.status === 'Terlambat' ||
          r.status === 'Sakit' ||
          r.status === 'Izin' ||
          r.status === 'Alpa'
            ? r.status
            : 'Hadir';
        const jk =
          r.jenis_kelamin === 'P' ||
          (typeof r.jenis_kelamin === 'string' &&
            r.jenis_kelamin.trim().toUpperCase().startsWith('P'))
            ? ('P' as const)
            : ('L' as const);
        const metodeRaw = r.metode_absensi;
        const metode_absensi: 'Manual' | 'Wajah' | 'Barcode' | 'Impor' | undefined =
          metodeRaw === 'Wajah' ||
          metodeRaw === 'Barcode' ||
          metodeRaw === 'Impor' ||
          metodeRaw === 'Manual'
            ? metodeRaw
            : undefined;
        return {
          student_id: safeOptId(r.student_id),
          nis: safeStr(r.nis, 30),
          nisn: safeStr(r.nisn, 30),
          nama_siswa: safeReqStr(r.nama_siswa, 'Siswa MI', 1, 150),
          jenis_kelamin: jk,
          status: status as 'Hadir' | 'Terlambat' | 'Sakit' | 'Izin' | 'Alpa',
          waktu_masuk: safeStr(r.waktu_masuk, 16),
          keterangan: safeStr(r.keterangan, 300),
          ...(metode_absensi ? { metode_absensi } : {}),
        };
      });

    let total_hadir = 0;
    let total_terlambat = 0;
    let total_sakit = 0;
    let total_izin = 0;
    let total_alpa = 0;
    for (const rec of records) {
      if (rec.status === 'Hadir') total_hadir++;
      else if (rec.status === 'Terlambat') total_terlambat++;
      else if (rec.status === 'Sakit') total_sakit++;
      else if (rec.status === 'Izin') total_izin++;
      else if (rec.status === 'Alpa') total_alpa++;
    }

    const pertemuanRaw = body.pertemuan_ke;
    const pertemuan_ke =
      pertemuanRaw !== null && pertemuanRaw !== undefined && pertemuanRaw !== ''
        ? safeInt(pertemuanRaw, 1, 1, 200)
        : null;

    return {
      academic_year_id: safeOptId(body.academic_year_id),
      madrasah_id: safeOptId(body.madrasah_id),
      class_id: safeOptId(body.class_id),
      subject_id: jenis_presensi === 'Mata Pelajaran' ? safeOptId(body.subject_id) : null,
      teacher_id: safeOptId(body.teacher_id),
      tanggal,
      semester: safeReqSemester(body.semester, 'Ganjil'),
      jenis_presensi,
      pertemuan_ke,
      materi_pembelajaran: safeNullableStr(body.materi_pembelajaran, 300),
      catatan_sesi: safeNullableStr(body.catatan_sesi, 1000),
      total_hadir,
      total_terlambat,
      total_sakit,
      total_izin,
      total_alpa,
      records,
    };
  }

  router.get('/attendance', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const month = getParam(req.query.month);
      const from = getParam(req.query.from);
      const to = getParam(req.query.to);
      const semester = getParam(req.query.semester);
      const subjectId = getParam(req.query.subjectId);

      const rows = await db
        .select()
        .from(studentAttendanceSessions)
        .where(eq(studentAttendanceSessions.userId, uid));

      const filtered = serializeRows(rows)
        .filter((row) => {
          if (classId && row.class_id !== classId) return false;
          if (subjectId && row.subject_id !== subjectId) return false;
          if (semester && row.semester !== semester) return false;
          if (month && !row.tanggal.startsWith(month)) return false;
          if (from && row.tanggal < from) return false;
          if (to && row.tanggal > to) return false;
          return true;
        })
        .sort((a, b) => {
          const dateCmp = b.tanggal.localeCompare(a.tanggal);
          if (dateCmp !== 0) return dateCmp;
          return String(b.updatedAt).localeCompare(String(a.updatedAt));
        });

      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing student attendance:', error);
      next(new Error('Gagal memuat data absensi siswa.', { cause: error }));
    }
  });

  router.post('/attendance', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeAttendancePayload(body);
      const now = new Date();

      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      if (upsertBySlot) {
        const existingRows = await db
          .select()
          .from(studentAttendanceSessions)
          .where(
            and(
              eq(studentAttendanceSessions.userId, uid),
              eq(studentAttendanceSessions.tanggal, sanitized.tanggal),
              eq(studentAttendanceSessions.jenis_presensi, sanitized.jenis_presensi)
            )
          );
        const match = existingRows.find(
          (r) =>
            (r.class_id ?? null) === (sanitized.class_id ?? null) &&
            (r.subject_id ?? null) === (sanitized.subject_id ?? null)
        );
        if (match) {
          const [updated] = await db
            .update(studentAttendanceSessions)
            .set({
              ...sanitized,
              updatedAt: now,
            })
            .where(
              and(
                eq(studentAttendanceSessions.id, match.id),
                eq(studentAttendanceSessions.userId, uid)
              )
            )
            .returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }

      const [created] = await db
        .insert(studentAttendanceSessions)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating student attendance:', error);
      next(new Error('Gagal menyimpan sesi absensi siswa.', { cause: error }));
    }
  });

  router.put('/attendance/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeAttendancePayload(body);
      const [updated] = await db
        .update(studentAttendanceSessions)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(studentAttendanceSessions.id, id),
            eq(studentAttendanceSessions.userId, uid)
          )
        )
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating student attendance:', error);
      next(new Error('Gagal memperbarui sesi absensi siswa.', { cause: error }));
    }
  });

  router.delete('/attendance/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(studentAttendanceSessions)
        .where(
          and(
            eq(studentAttendanceSessions.id, id),
            eq(studentAttendanceSessions.userId, uid)
          )
        )
        .returning({ id: studentAttendanceSessions.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Sesi absensi tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting student attendance:', error);
      next(new Error('Gagal menghapus sesi absensi siswa.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13c. Student Raport Cards (Rapor Siswa & Catatan Wali Kelas)
  // -------------------------------------------------------------------------
  function sanitizeRaportCardPayload(body: Record<string, unknown>) {
    const rawEkskul = Array.isArray(body.ekstrakurikuler) ? body.ekstrakurikuler : [];
    const ekstrakurikuler = rawEkskul
      .slice(0, 15)
      .map((item: unknown) => {
        const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          kegiatan: safeStr(r.kegiatan, 120),
          predikat: safeStr(r.predikat, 40) || 'Baik',
          keterangan: safeStr(r.keterangan, 500),
        };
      })
      .filter((r) => r.kegiatan.trim().length > 0);

    const rawPrestasi = Array.isArray(body.prestasi) ? body.prestasi : [];
    const prestasi = rawPrestasi
      .slice(0, 15)
      .map((item: unknown) => {
        const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          jenis: safeStr(r.jenis, 120),
          keterangan: safeStr(r.keterangan, 500),
        };
      })
      .filter((r) => r.jenis.trim().length > 0 || r.keterangan.trim().length > 0);

    return {
      document_id: safeOptId(body.document_id),
      madrasah_id: safeOptId(body.madrasah_id),
      academic_year_id: safeOptId(body.academic_year_id),
      class_id: safeOptId(body.class_id),
      student_id: safeReqStr(body.student_id, '', 1, 128),
      teacher_id: safeOptId(body.teacher_id),
      semester: safeReqSemester(body.semester, 'Ganjil'),
      fase: safeReqFase(body.fase, 'B'),
      sikap_spiritual: safeReqStr(body.sikap_spiritual, 'Baik', 1, 200),
      sikap_sosial: safeReqStr(body.sikap_sosial, 'Baik', 1, 200),
      deskripsi_kokurikuler: safeStr(body.deskripsi_kokurikuler, 3000),
      ekstrakurikuler,
      prestasi,
      ketidakhadiran_mode: body.ketidakhadiran_mode === 'manual' ? 'manual' : 'sync',
      sakit_manual: safeInt(body.sakit_manual, 0, 0, 200),
      izin_manual: safeInt(body.izin_manual, 0, 0, 200),
      alpa_manual: safeInt(body.alpa_manual, 0, 0, 200),
      catatan_wali_kelas: safeStr(body.catatan_wali_kelas, 3000),
      keputusan_kenaikan: safeStr(body.keputusan_kenaikan, 200),
      tempat_rapor: safeStr(body.tempat_rapor, 120),
      tanggal_rapor: safeStr(body.tanggal_rapor, 30),
      status: safeDocStatus(body.status, 'Draft'),
    };
  }

  router.get('/raport-cards', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);

      const rows = await db
        .select()
        .from(studentRaportCards)
        .where(eq(studentRaportCards.userId, uid))
        .orderBy(desc(studentRaportCards.updatedAt));

      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing student raport cards:', error);
      next(new Error('Gagal memuat data rapor siswa.', { cause: error }));
    }
  });

  router.post('/raport-cards', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeRaportCardPayload(body);
      if (!sanitized.student_id) {
        res.status(400).json({ error: 'student_id wajib diisi.' });
        return;
      }
      const now = new Date();

      if (upsertBySlot) {
        const existingRows = await db
          .select()
          .from(studentRaportCards)
          .where(
            and(
              eq(studentRaportCards.userId, uid),
              eq(studentRaportCards.student_id, sanitized.student_id),
              eq(studentRaportCards.semester, sanitized.semester)
            )
          );
        const match = existingRows.find(
          (r) =>
            (r.class_id ?? null) === (sanitized.class_id ?? null) &&
            (!sanitized.academic_year_id ||
              !r.academic_year_id ||
              r.academic_year_id === sanitized.academic_year_id)
        );
        if (match) {
          const [updated] = await db
            .update(studentRaportCards)
            .set({
              ...sanitized,
              updatedAt: now,
            })
            .where(and(eq(studentRaportCards.id, match.id), eq(studentRaportCards.userId, uid)))
            .returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }

      const [created] = await db
        .insert(studentRaportCards)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error saving student raport card:', error);
      next(new Error('Gagal menyimpan data rapor siswa.', { cause: error }));
    }
  });

  router.put('/raport-cards/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeRaportCardPayload(body);
      if (!sanitized.student_id) {
        res.status(400).json({ error: 'student_id wajib diisi.' });
        return;
      }
      const [updated] = await db
        .update(studentRaportCards)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(and(eq(studentRaportCards.id, id), eq(studentRaportCards.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data rapor siswa tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating student raport card:', error);
      next(new Error('Gagal memperbarui data rapor siswa.', { cause: error }));
    }
  });

  router.delete('/raport-cards/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(studentRaportCards)
        .where(and(eq(studentRaportCards.id, id), eq(studentRaportCards.userId, uid)))
        .returning({ id: studentRaportCards.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data rapor siswa tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting student raport card:', error);
      next(new Error('Gagal menghapus data rapor siswa.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13b. Bimbingan & Konseling (BK) — Cases & Schedules
  // -------------------------------------------------------------------------
  const VALID_BK_JENIS = new Set(['Konseling', 'Pelanggaran', 'Prestasi_Apresiasi']);
  const VALID_BK_LAYANAN = new Set([
    'Konseling Individu',
    'Konseling Kelompok',
    'Bimbingan Klasikal',
    'Konsultasi Orang Tua',
    'Home Visit',
    'Mediasi',
  ]);
  const VALID_BK_BIDANG = new Set([
    'Pribadi',
    'Sosial',
    'Belajar',
    'Karier',
    'Kedisiplinan',
    'Keagamaan',
  ]);
  const VALID_BK_URGENCY = new Set(['Ringan', 'Sedang', 'Tinggi / Prioritas']);
  const VALID_BK_CASE_STATUS = new Set([
    'Terbuka',
    'Dalam Pantauan',
    'Selesai',
    'Rujukan Lanjut',
  ]);
  const VALID_BK_SCHED_TYPE = new Set([
    'Konseling Terjadwal',
    'Panggilan Orang Tua',
    'Home Visit',
    'Bimbingan Klasikal',
  ]);
  const VALID_BK_SCHED_STATUS = new Set([
    'Terjadwal',
    'Terlaksana',
    'Ditunda',
    'Dibatalkan',
  ]);

  function sanitizeBkCasePayload(body: Record<string, unknown>) {
    const jenis_entry =
      typeof body.jenis_entry === 'string' && VALID_BK_JENIS.has(body.jenis_entry)
        ? body.jenis_entry
        : 'Konseling';
    const layanan_bk =
      typeof body.layanan_bk === 'string' && VALID_BK_LAYANAN.has(body.layanan_bk)
        ? body.layanan_bk
        : 'Konseling Individu';
    const bidang_masalah =
      typeof body.bidang_masalah === 'string' && VALID_BK_BIDANG.has(body.bidang_masalah)
        ? body.bidang_masalah
        : 'Pribadi';
    const tingkat_urgensi =
      typeof body.tingkat_urgensi === 'string' && VALID_BK_URGENCY.has(body.tingkat_urgensi)
        ? body.tingkat_urgensi
        : 'Ringan';
    const status_kasus =
      typeof body.status_kasus === 'string' && VALID_BK_CASE_STATUS.has(body.status_kasus)
        ? body.status_kasus
        : 'Terbuka';

    return {
      student_id: safeReqStr(body.student_id, '', 1, 128),
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      teacher_id: safeOptId(body.teacher_id),
      semester: safeReqSemester(body.semester, 'Ganjil'),
      tanggal: safeReqStr(body.tanggal, new Date().toISOString().slice(0, 10), 4, 20),
      jenis_entry,
      layanan_bk,
      bidang_masalah,
      tingkat_urgensi,
      judul_kasus: safeReqStr(body.judul_kasus, '', 1, 200),
      keluhan_deskripsi: safeStr(body.keluhan_deskripsi, 3000),
      faktor_penyebab: safeStr(body.faktor_penyebab, 2000),
      tindakan_penanganan: safeStr(body.tindakan_penanganan, 3000),
      kesepakatan_tindak_lanjut: safeStr(body.kesepakatan_tindak_lanjut, 2000),
      poin_perubahan: safeInt(body.poin_perubahan, 0, -100, 100),
      status_kasus,
      perlu_panggil_ortu: Boolean(body.perlu_panggil_ortu),
      rahasia: Boolean(body.rahasia),
      tanggal_tindak_lanjut: safeNullableStr(body.tanggal_tindak_lanjut, 20),
    };
  }

  function sanitizeBkSchedulePayload(body: Record<string, unknown>) {
    const jenis_kegiatan =
      typeof body.jenis_kegiatan === 'string' && VALID_BK_SCHED_TYPE.has(body.jenis_kegiatan)
        ? body.jenis_kegiatan
        : 'Konseling Terjadwal';
    const status_jadwal =
      typeof body.status_jadwal === 'string' && VALID_BK_SCHED_STATUS.has(body.status_jadwal)
        ? body.status_jadwal
        : 'Terjadwal';

    return {
      student_id: safeOptId(body.student_id),
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      teacher_id: safeOptId(body.teacher_id),
      jenis_kegiatan,
      tanggal: safeReqStr(body.tanggal, new Date().toISOString().slice(0, 10), 4, 20),
      waktu_mulai: safeReqStr(body.waktu_mulai, '08:00', 1, 20),
      lokasi: safeReqStr(body.lokasi, 'Ruang BK Madrasah', 1, 200),
      topik_agenda: safeReqStr(body.topik_agenda, '', 1, 250),
      peserta_wali: safeStr(body.peserta_wali, 200),
      status_jadwal,
      catatan_hasil: safeStr(body.catatan_hasil, 3000),
      nomor_surat: safeStr(body.nomor_surat, 120),
    };
  }

  router.get('/bk-cases', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const studentId = getParam(req.query.studentId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);

      const rows = await db
        .select()
        .from(bkCases)
        .where(eq(bkCases.userId, uid))
        .orderBy(desc(bkCases.tanggal), desc(bkCases.updatedAt));

      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (studentId && row.student_id !== studentId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing BK cases:', error);
      next(new Error('Gagal memuat data catatan Bimbingan & Konseling.', { cause: error }));
    }
  });

  router.post('/bk-cases', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkCasePayload(body);
      if (!sanitized.student_id || sanitized.judul_kasus.length < 3) {
        res.status(400).json({ error: 'Siswa dan judul catatan BK (minimal 3 karakter) wajib diisi.' });
        return;
      }
      const now = new Date();
      const [created] = await db
        .insert(bkCases)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating BK case:', error);
      next(new Error('Gagal menyimpan catatan Bimbingan & Konseling.', { cause: error }));
    }
  });

  router.put('/bk-cases/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkCasePayload(body);
      if (!sanitized.student_id || sanitized.judul_kasus.length < 3) {
        res.status(400).json({ error: 'Siswa dan judul catatan BK (minimal 3 karakter) wajib diisi.' });
        return;
      }
      const [updated] = await db
        .update(bkCases)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(and(eq(bkCases.id, id), eq(bkCases.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Catatan BK tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating BK case:', error);
      next(new Error('Gagal memperbarui catatan Bimbingan & Konseling.', { cause: error }));
    }
  });

  router.delete('/bk-cases/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(bkCases)
        .where(and(eq(bkCases.id, id), eq(bkCases.userId, uid)))
        .returning({ id: bkCases.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Catatan BK tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting BK case:', error);
      next(new Error('Gagal menghapus catatan Bimbingan & Konseling.', { cause: error }));
    }
  });

  router.get('/bk-schedules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const studentId = getParam(req.query.studentId);
      const status = getParam(req.query.status);

      const rows = await db
        .select()
        .from(bkSchedules)
        .where(eq(bkSchedules.userId, uid))
        .orderBy(desc(bkSchedules.tanggal), desc(bkSchedules.updatedAt));

      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (studentId && row.student_id !== studentId) return false;
        if (status && row.status_jadwal !== status) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing BK schedules:', error);
      next(new Error('Gagal memuat jadwal layanan BK.', { cause: error }));
    }
  });

  router.post('/bk-schedules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkSchedulePayload(body);
      if (sanitized.topik_agenda.length < 3) {
        res.status(400).json({ error: 'Topik/agenda jadwal BK minimal 3 karakter.' });
        return;
      }
      const now = new Date();
      const [created] = await db
        .insert(bkSchedules)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating BK schedule:', error);
      next(new Error('Gagal menyimpan jadwal layanan BK.', { cause: error }));
    }
  });

  router.put('/bk-schedules/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkSchedulePayload(body);
      if (sanitized.topik_agenda.length < 3) {
        res.status(400).json({ error: 'Topik/agenda jadwal BK minimal 3 karakter.' });
        return;
      }
      const [updated] = await db
        .update(bkSchedules)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(and(eq(bkSchedules.id, id), eq(bkSchedules.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Jadwal BK tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating BK schedule:', error);
      next(new Error('Gagal memperbarui jadwal layanan BK.', { cause: error }));
    }
  });

  router.delete('/bk-schedules/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(bkSchedules)
        .where(and(eq(bkSchedules.id, id), eq(bkSchedules.userId, uid)))
        .returning({ id: bkSchedules.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Jadwal BK tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting BK schedule:', error);
      next(new Error('Gagal menghapus jadwal layanan BK.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13c. Bukti Kinerja & PKB Guru
  // -------------------------------------------------------------------------
  const VALID_PKB_DOMAINS = new Set([
    'Pedagogik',
    'Profesional',
    'Kepribadian',
    'Sosial',
    'Pengembangan Keprofesian Berkelanjutan (PKB)',
  ]);
  const VALID_KINERJA_STATUS = new Set([
    'Belum Dinilai',
    'Dalam Proses',
    'Terpenuhi / Baik',
    'Sangat Baik',
  ]);

  function sanitizeTeacherPerformancePayload(body: Record<string, unknown>) {
    const domain_pkb =
      typeof body.domain_pkb === 'string' && VALID_PKB_DOMAINS.has(body.domain_pkb)
        ? body.domain_pkb
        : 'Pedagogik';
    const status =
      typeof body.status === 'string' && VALID_KINERJA_STATUS.has(body.status)
        ? body.status
        : 'Terpenuhi / Baik';

    return {
      teacher_id: safeOptId(body.teacher_id),
      academic_year_id: safeOptId(body.academic_year_id),
      semester: safeReqSemester(body.semester, 'Ganjil'),
      domain_pkb,
      indikator_kinerja: safeReqStr(body.indikator_kinerja, '', 1, 250),
      bukti_fisik: safeStr(body.bukti_fisik, 300),
      tautan_dokumen: safeStr(body.tautan_dokumen, 500),
      catatan_refleksi: safeStr(body.catatan_refleksi, 2000),
      skor_penilaian: safeInt(body.skor_penilaian, 85, 0, 100),
      status,
      tanggal_unggah: safeReqStr(body.tanggal_unggah, new Date().toISOString().slice(0, 10), 4, 20),
    };
  }

  router.get('/teacher-performances', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const teacherId = getParam(req.query.teacherId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const domain = getParam(req.query.domain);

      const rows = await db
        .select()
        .from(teacherPerformances)
        .where(eq(teacherPerformances.userId, uid))
        .orderBy(desc(teacherPerformances.tanggal_unggah), desc(teacherPerformances.updatedAt));

      const filtered = serializeRows(rows).filter((row) => {
        if (teacherId && row.teacher_id && row.teacher_id !== teacherId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        if (domain && row.domain_pkb !== domain) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing teacher performances:', error);
      next(new Error('Gagal memuat data Bukti Kinerja & PKB Guru.', { cause: error }));
    }
  });

  router.post('/teacher-performances', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherPerformancePayload(body);
      if (sanitized.indikator_kinerja.length < 3) {
        res.status(400).json({ error: 'Indikator kinerja minimal 3 karakter.' });
        return;
      }
      const now = new Date();
      const [created] = await db
        .insert(teacherPerformances)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating teacher performance:', error);
      next(new Error('Gagal menyimpan bukti kinerja guru.', { cause: error }));
    }
  });

  router.put('/teacher-performances/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherPerformancePayload(body);
      if (sanitized.indikator_kinerja.length < 3) {
        res.status(400).json({ error: 'Indikator kinerja minimal 3 karakter.' });
        return;
      }
      const [updated] = await db
        .update(teacherPerformances)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(and(eq(teacherPerformances.id, id), eq(teacherPerformances.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data bukti kinerja tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating teacher performance:', error);
      next(new Error('Gagal memperbarui bukti kinerja guru.', { cause: error }));
    }
  });

  router.delete('/teacher-performances/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(teacherPerformances)
        .where(and(eq(teacherPerformances.id, id), eq(teacherPerformances.userId, uid)))
        .returning({ id: teacherPerformances.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data bukti kinerja tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting teacher performance:', error);
      next(new Error('Gagal menghapus bukti kinerja guru.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 13d. Jadwal Mengajar & TP Synchronization
  // -------------------------------------------------------------------------
  const VALID_DAYS = new Set(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']);

  function sanitizeTeacherSchedulePayload(body: Record<string, unknown>) {
    const hari =
      typeof body.hari === 'string' && VALID_DAYS.has(body.hari) ? body.hari : 'Senin';
    const linkedTpRaw = body.linked_tp_ids;
    const linked_tp_ids = Array.isArray(linkedTpRaw)
      ? linkedTpRaw.map((id) => safeStr(id, 128)).filter(Boolean)
      : [];

    return {
      teacher_id: safeOptId(body.teacher_id),
      class_id: safeOptId(body.class_id),
      subject_id: safeOptId(body.subject_id),
      academic_year_id: safeOptId(body.academic_year_id),
      semester: safeReqSemester(body.semester, 'Ganjil'),
      hari,
      jam_ke: safeReqStr(body.jam_ke, '1-2', 1, 30),
      waktu_mulai: safeReqStr(body.waktu_mulai, '07:30', 1, 20),
      waktu_selesai: safeReqStr(body.waktu_selesai, '09:00', 1, 20),
      jp_count: safeInt(body.jp_count, 2, 1, 12),
      ruangan: safeReqStr(body.ruangan, 'Kelas', 1, 80),
      catatan_materi: safeStr(body.catatan_materi, 1000),
      linked_tp_ids,
    };
  }

  router.get('/teacher-schedules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const teacherId = getParam(req.query.teacherId);
      const classId = getParam(req.query.classId);
      const subjectId = getParam(req.query.subjectId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const hari = getParam(req.query.hari);

      const rows = await db
        .select()
        .from(teacherSchedules)
        .where(eq(teacherSchedules.userId, uid))
        .orderBy(desc(teacherSchedules.updatedAt));

      const filtered = serializeRows(rows).filter((row) => {
        if (teacherId && row.teacher_id !== teacherId) return false;
        if (classId && row.class_id !== classId) return false;
        if (subjectId && row.subject_id !== subjectId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id !== academicYearId) return false;
        if (hari && row.hari !== hari) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error('Error listing teacher schedules:', error);
      next(new Error('Gagal memuat data jadwal mengajar.', { cause: error }));
    }
  });

  router.post('/teacher-schedules', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherSchedulePayload(body);
      const now = new Date();
      const [created] = await db
        .insert(teacherSchedules)
        .values({
          ...sanitized,
          userId: uid,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating teacher schedule:', error);
      next(new Error('Gagal menyimpan jadwal mengajar.', { cause: error }));
    }
  });

  router.put('/teacher-schedules/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherSchedulePayload(body);
      const [updated] = await db
        .update(teacherSchedules)
        .set({
          ...sanitized,
          updatedAt: new Date(),
        })
        .where(and(eq(teacherSchedules.id, id), eq(teacherSchedules.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Jadwal mengajar tidak ditemukan.' });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating teacher schedule:', error);
      next(new Error('Gagal memperbarui jadwal mengajar.', { cause: error }));
    }
  });

  router.delete('/teacher-schedules/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(teacherSchedules)
        .where(and(eq(teacherSchedules.id, id), eq(teacherSchedules.userId, uid)))
        .returning({ id: teacherSchedules.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Jadwal mengajar tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting teacher schedule:', error);
      next(new Error('Gagal menghapus jadwal mengajar.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 14. Stage 2 Curriculum Entities (Whitelisted Generic CRUD)
  // -------------------------------------------------------------------------
  router.get('/curriculum/:entity', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: 'Entitas kurikulum tidak dikenal.' });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity as CurriculumEntityKey];
      const rows = await db
        .select()
        .from(table)
        .where(eq(table.userId, uid))
        .orderBy(desc(table.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing curriculum entity:', error);
      next(new Error('Gagal memuat data perangkat ajar.', { cause: error }));
    }
  });

  router.post('/curriculum/:entity', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: 'Entitas kurikulum tidak dikenal.' });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity as CurriculumEntityKey];
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(table)
        .values({
          ...(body as Record<string, unknown>),
          userId: uid,
          createdAt: now,
          updatedAt: now,
        } as never)
        .returning();

      const linkedDocId = safeOptId(body.document_id);
      if (linkedDocId && created && typeof created.id === 'string') {
        await db
          .update(documents)
          .set({ linked_source_id: created.id })
          .where(and(eq(documents.id, linkedDocId), eq(documents.userId, uid)));
      }

      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating curriculum entity:', error);
      next(new Error('Gagal menyimpan data perangkat ajar.', { cause: error }));
    }
  });

  router.put('/curriculum/:entity/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      const id = getParam(req.params.id);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: 'Entitas kurikulum tidak dikenal.' });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity as CurriculumEntityKey];
      const body = stripProtectedKeys(req.body);
      const [updated] = await db
        .update(table)
        .set({
          ...(body as Record<string, unknown>),
          updatedAt: new Date(),
        } as never)
        .where(and(eq(table.id, id), eq(table.userId, uid)))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Data perangkat ajar tidak ditemukan.' });
        return;
      }

      if ('judul' in updated && typeof updated.judul === 'string') {
        await db
          .update(documentRelationships)
          .set({ source_title: updated.judul.slice(0, 200) })
          .where(
            and(
              eq(documentRelationships.userId, uid),
              eq(documentRelationships.source_collection, entity),
              eq(documentRelationships.source_id, id)
            )
          );
        await db
          .update(documentRelationships)
          .set({ target_title: updated.judul.slice(0, 200) })
          .where(
            and(
              eq(documentRelationships.userId, uid),
              eq(documentRelationships.target_collection, entity),
              eq(documentRelationships.target_id, id)
            )
          );
      }

      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error('Error updating curriculum entity:', error);
      next(new Error('Gagal memperbarui data perangkat ajar.', { cause: error }));
    }
  });

  router.delete('/curriculum/:entity/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      const id = getParam(req.params.id);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: 'Entitas kurikulum tidak dikenal.' });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity as CurriculumEntityKey];
      const deleted = await db
        .delete(table)
        .where(and(eq(table.id, id), eq(table.userId, uid)))
        .returning({ id: table.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Data perangkat ajar tidak ditemukan.' });
        return;
      }
      await db
        .delete(documentRelationships)
        .where(
          and(
            eq(documentRelationships.userId, uid),
            or(
              and(
                eq(documentRelationships.source_collection, entity),
                eq(documentRelationships.source_id, id)
              ),
              and(
                eq(documentRelationships.target_collection, entity),
                eq(documentRelationships.target_id, id)
              )
            )
          )
        );
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting curriculum entity:', error);
      next(new Error('Gagal menghapus data perangkat ajar.', { cause: error }));
    }
  });

  // -------------------------------------------------------------------------
  // 15. AI Persistence (Generations, References, Conversations, Messages)
  // -------------------------------------------------------------------------
  router.get('/ai-generations', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(aiGenerations)
        .where(eq(aiGenerations.userId, uid))
        .orderBy(desc(aiGenerations.createdAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing ai generations:', error);
      next(new Error('Gagal memuat riwayat AI.', { cause: error }));
    }
  });

  router.post('/ai-generations', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(aiGenerations)
        .values({
          userId: uid,
          document_id: null,
          jenis_dokumen: safeStr(body.jenisDokumen, 60),
          model_name: safeStr(body.modelName, 80),
          prompt_summary: safeNullableStr(body.promptSummary, 1000),
          tingkat_kedalaman: safeDepthLevel(body.depth, 'Standar'),
          status: 'pending',
          error_message: null,
          duration_ms: null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ id: created.id });
    } catch (error) {
      console.error('Error creating ai generation log:', error);
      next(new Error('Gagal mencatat sesi AI.', { cause: error }));
    }
  });

  router.patch('/ai-generations/:id', async (req: AuthenticatedRequest, res: Response) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      await db
        .update(aiGenerations)
        .set({
          status: body.status === 'error' ? 'error' : 'success',
          document_id: safeOptId(body.documentId),
          error_message: safeNullableStr(body.errorMessage, 500),
          duration_ms:
            body.durationMs !== undefined && body.durationMs !== null
              ? safeInt(body.durationMs, 0, 0, 300000)
              : null,
          updatedAt: new Date(),
        })
        .where(and(eq(aiGenerations.id, id), eq(aiGenerations.userId, uid)));
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });

  router.get('/reference-documents', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(referenceDocuments)
        .where(eq(referenceDocuments.userId, uid))
        .orderBy(desc(referenceDocuments.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing reference documents:', error);
      next(new Error('Gagal memuat dokumen referensi.', { cause: error }));
    }
  });

  router.post('/reference-documents', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(referenceDocuments)
        .values({
          userId: uid,
          title: safeReqStr(body.title, 'Dokumen Referensi', 2, 200),
          file_name: safeStr(body.file_name, 200),
          file_type:
            body.file_type === 'pdf' || body.file_type === 'docx' ? body.file_type : 'txt',
          file_size_bytes: safeInt(body.file_size_bytes, 0, 0, 10485760),
          extracted_text: safeStr(body.extracted_text, 60000),
          summary: safeNullableStr(body.summary, 5000),
          key_points: Array.isArray(body.key_points)
            ? (body.key_points as string[]).slice(0, 30)
            : [],
          detected_subject: safeNullableStr(body.detected_subject, 120),
          detected_fase: safeNullableStr(body.detected_fase, 20),
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating reference document:', error);
      next(new Error('Gagal menyimpan dokumen referensi.', { cause: error }));
    }
  });

  router.delete('/reference-documents/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(referenceDocuments)
        .where(and(eq(referenceDocuments.id, id), eq(referenceDocuments.userId, uid)))
        .returning({ id: referenceDocuments.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Dokumen referensi tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting reference document:', error);
      next(new Error('Gagal menghapus dokumen referensi.', { cause: error }));
    }
  });

  router.get('/ai-conversations', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const rows = await db
        .select()
        .from(aiConversations)
        .where(eq(aiConversations.userId, uid))
        .orderBy(desc(aiConversations.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error('Error listing ai conversations:', error);
      next(new Error('Gagal memuat percakapan AI.', { cause: error }));
    }
  });

  router.post('/ai-conversations', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = new Date();
      const [created] = await db
        .insert(aiConversations)
        .values({
          userId: uid,
          title: safeReqStr(body.title, 'Percakapan Baru', 1, 200),
          learning_context_id: safeOptId(body.learning_context_id),
          reference_document_ids: Array.isArray(body.reference_document_ids)
            ? (body.reference_document_ids as string[]).slice(0, 10)
            : [],
          model_name: safeReqStr(body.model_name, 'gemini-4-hydrogen', 2, 120),
          last_message_preview: null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error('Error creating ai conversation:', error);
      next(new Error('Gagal membuat percakapan AI.', { cause: error }));
    }
  });

  router.delete('/ai-conversations/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db
        .delete(aiConversations)
        .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, uid)))
        .returning({ id: aiConversations.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: 'Percakapan AI tidak ditemukan.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Error deleting ai conversation:', error);
      next(new Error('Gagal menghapus percakapan AI.', { cause: error }));
    }
  });

  router.get(
    '/ai-conversations/:id/messages',
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const uid = requireUid(req);
        const conversationId = getParam(req.params.id);
        const rows = await db
          .select()
          .from(aiMessages)
          .where(
            and(
              eq(aiMessages.userId, uid),
              eq(aiMessages.conversation_id, conversationId)
            )
          );
        const sorted = serializeRows(rows).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        res.json({ data: sorted });
      } catch (error) {
        console.error('Error listing ai messages:', error);
        next(new Error('Gagal memuat pesan percakapan AI.', { cause: error }));
      }
    }
  );

  router.post(
    '/ai-conversations/:id/messages',
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const uid = requireUid(req);
        const conversationId = getParam(req.params.id);
        const body = stripProtectedKeys(req.body);
        const content = safeStr(body.content, 25000);
        const role = body.role === 'assistant' ? 'assistant' : 'user';
        const now = new Date();

        const created = await db.transaction(async (tx) => {
          const [conv] = await tx
            .select({ id: aiConversations.id })
            .from(aiConversations)
            .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, uid)))
            .limit(1);

          if (!conv) return null;

          const [msg] = await tx
            .insert(aiMessages)
            .values({
              userId: uid,
              conversation_id: conversationId,
              role,
              content,
              model_name: safeNullableStr(body.model_name, 80),
              suggested_doc_type: safeNullableStr(body.suggested_doc_type, 60),
              createdAt: now,
              updatedAt: now,
            })
            .returning();

          await tx
            .update(aiConversations)
            .set({
              last_message_preview: content.replace(/\s+/g, ' ').trim().slice(0, 280),
              updatedAt: now,
            })
            .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, uid)));

          return msg;
        });

        if (!created) {
          res.status(404).json({ error: 'Percakapan AI tidak ditemukan.' });
          return;
        }
        res.status(201).json({ data: serializeRow(created) });
      } catch (error) {
        console.error('Error adding ai message:', error);
        next(new Error('Gagal menyimpan pesan percakapan AI.', { cause: error }));
      }
    }
  );

  // -------------------------------------------------------------------------
  // 16. Backup Export & Restore
  // -------------------------------------------------------------------------
  router.get('/backup/export', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const collectionsData: Record<string, Array<Record<string, unknown>>> = {};

      for (const colName of BACKUP_COLLECTIONS) {
        const table = BACKUP_TABLE_MAP[colName];
        const rows = await db.select().from(table).where(eq(table.userId, uid));
        collectionsData[colName] = rows.map((r) => {
          const serialized = serializeRow(r as Record<string, unknown>);
          if (colName === 'documents' && 'content_blocks' in serialized) {
            serialized.content_blocks = deserializeBlocksFromFirestore(serialized.content_blocks);
          }
          return serialized;
        });
      }

      res.json({
        app: 'SIPENA-MISP',
        schemaVersion: 3,
        exportedAt: new Date().toISOString(),
        collections: collectionsData,
      });
    } catch (error) {
      console.error('Error exporting backup:', error);
      next(new Error('Gagal mengekspor cadangan database.', { cause: error }));
    }
  });

  router.post('/backup/restore', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const uid = requireUid(req);
      const payload = req.body as { collections?: Record<string, Array<Record<string, unknown>>> };
      const collections = payload?.collections;
      if (!collections || typeof collections !== 'object') {
        res.status(400).json({ error: 'Data backup tidak valid.' });
        return;
      }

      let restoredCount = 0;
      let skippedCount = 0;
      const now = new Date();

      await db.transaction(async (tx) => {
        for (const colName of BACKUP_COLLECTIONS) {
          const records = collections[colName];
          if (!Array.isArray(records) || records.length === 0) continue;
          const table = BACKUP_TABLE_MAP[colName];

          for (let idx = 0; idx < records.length; idx++) {
            const raw = records[idx];
            if (!raw || typeof raw !== 'object') {
              skippedCount++;
              continue;
            }
            const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
            const targetId =
              colName === 'app_settings'
                ? uid
                : VALID_ID_RE.test(rawId)
                ? rawId
                : `restore_${Date.now()}_${idx}`;

            const clean = stripProtectedKeys(raw);
            if (colName === 'documents' && 'content_blocks' in clean) {
              clean.content_blocks = sanitizeDocumentBlocks(
                deserializeBlocksFromFirestore(clean.content_blocks)
              );
            }
            if (colName === 'app_settings') {
              clean.bahasa_dokumen = 'id';
            }

            if (colName === 'assessment_questions') {
              const parentId = typeof clean.assessment_id === 'string' ? clean.assessment_id : '';
              if (!VALID_ID_RE.test(parentId)) {
                skippedCount++;
                continue;
              }
              const [parent] = await tx
                .select({ id: assessments.id })
                .from(assessments)
                .where(and(eq(assessments.id, parentId), eq(assessments.userId, uid)))
                .limit(1);
              if (!parent) {
                skippedCount++;
                continue;
              }
            }

            const [existing] = await tx
              .select({ id: table.id, userId: table.userId })
              .from(table)
              .where(eq(table.id, targetId))
              .limit(1);

            if (existing) {
              if (existing.userId !== uid) {
                skippedCount++;
                continue;
              }
              await tx
                .update(table)
                .set({
                  ...(clean as Record<string, unknown>),
                  updatedAt: now,
                } as never)
                .where(and(eq(table.id, targetId), eq(table.userId, uid)));
            } else {
              await tx.insert(table).values({
                ...(clean as Record<string, unknown>),
                id: targetId,
                userId: uid,
                createdAt: now,
                updatedAt: now,
              } as never);
            }
            restoredCount++;
          }
        }
      });

      res.json({ restoredCount, skippedCount });
    } catch (error) {
      console.error('Error restoring backup:', error);
      next(new Error('Gagal memulihkan data backup.', { cause: error }));
    }
  });

  return router;
}
