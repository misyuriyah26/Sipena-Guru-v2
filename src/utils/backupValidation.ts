import { z } from 'zod';

export const BACKUP_COLLECTIONS = [
  'madrasah',
  'teachers',
  'academic_years',
  'classes',
  'students',
  'subjects',
  'learning_contexts',
  'templates',
  'documents',
  'learning_outcomes',
  'learning_objectives',
  'learning_sequences',
  'annual_programs',
  'semester_programs',
  'academic_calendars',
  'effective_week_plans',
  'learning_criteria',
  'teaching_modules',
  'assessments',
  'assessment_questions',
  'worksheets',
  'teaching_materials',
  'teacher_journals',
  'student_reports',
  'student_attendance_sessions',
  'student_raport_cards',
  'bk_cases',
  'bk_schedules',
  'teacher_performances',
  'teacher_schedules',
  'app_settings',
] as const;

export type BackupCollectionName = (typeof BACKUP_COLLECTIONS)[number];

export interface BackupPayload {
  app: 'SIPENA-MISP' | 'SIPENA MI';
  schemaVersion: number;
  exportedAt: string;
  collections: Record<string, Array<Record<string, unknown>>>;
}

export interface ValidatedBackupResult {
  payload: BackupPayload;
  counts: Array<{ collection: string; count: number }>;
  totalRecords: number;
}

const backupSchema = z.object({
  app: z.enum(['SIPENA-MISP', 'SIPENA MI']),
  schemaVersion: z.number().int().min(1).max(100),
  exportedAt: z.string().min(4).max(80),
  collections: z.record(
    z.string(),
    z.array(z.record(z.string(), z.unknown())).max(1000)
  ),
});

export function validateBackupPayload(rawJsonText: string): ValidatedBackupResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJsonText);
  } catch {
    throw new Error('Berkas bukan JSON yang valid atau struktur file rusak.');
  }

  const parsed = backupSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      `Format backup SIPENA-MISP tidak valid (${issue?.path.join('.') || 'root'}: ${issue?.message ?? 'skema tidak sesuai'}).`
    );
  }

  const allowedSet = new Set<string>(BACKUP_COLLECTIONS);
  const filteredCollections: Record<string, Array<Record<string, unknown>>> = {};
  const counts: Array<{ collection: string; count: number }> = [];
  let totalRecords = 0;

  for (const colName of BACKUP_COLLECTIONS) {
    const rows = parsed.data.collections[colName];
    if (Array.isArray(rows) && rows.length > 0) {
      filteredCollections[colName] = rows;
      counts.push({ collection: colName, count: rows.length });
      totalRecords += rows.length;
    }
  }

  for (const key of Object.keys(parsed.data.collections)) {
    if (!allowedSet.has(key) && Array.isArray(parsed.data.collections[key]) && parsed.data.collections[key].length > 0) {
      // Abaikan koleksi tidak dikenal agar restore tetap aman terhadap Firestore Rules
      continue;
    }
  }

  if (totalRecords === 0) {
    throw new Error('Berkas backup valid, tetapi tidak memiliki data perangkat ajar untuk dipulihkan.');
  }

  return {
    payload: {
      app: parsed.data.app,
      schemaVersion: parsed.data.schemaVersion,
      exportedAt: parsed.data.exportedAt,
      collections: filteredCollections,
    },
    counts,
    totalRecords,
  };
}
