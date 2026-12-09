import { apiRequest } from '../lib/apiClient';
import type {
  DocumentBlock,
  FaseType,
  HariMengajarType,
  SemesterType,
  TeacherScheduleItem,
  LearningObjective,
} from '../types/database';
import { syncToArchiveDocument } from './curriculumDataService';

export type TeacherScheduleInput = Omit<
  TeacherScheduleItem,
  'id' | 'userId' | 'createdAt' | 'updatedAt'
>;

export const teacherScheduleService = {
  async list(filters?: {
    teacherId?: string;
    classId?: string;
    subjectId?: string;
    semester?: SemesterType | '';
    academicYearId?: string;
    hari?: HariMengajarType | '';
  }): Promise<TeacherScheduleItem[]> {
    const params = new URLSearchParams();
    if (filters?.teacherId) params.set('teacherId', filters.teacherId);
    if (filters?.classId) params.set('classId', filters.classId);
    if (filters?.subjectId) params.set('subjectId', filters.subjectId);
    if (filters?.semester) params.set('semester', filters.semester);
    if (filters?.academicYearId) params.set('academicYearId', filters.academicYearId);
    if (filters?.hari) params.set('hari', filters.hari);
    const qs = params.toString();
    const res = await apiRequest<{ data: TeacherScheduleItem[] }>(
      `/api/db/teacher-schedules${qs ? `?${qs}` : ''}`
    );
    return res.data;
  },

  async create(payload: TeacherScheduleInput): Promise<TeacherScheduleItem> {
    const res = await apiRequest<{ data: TeacherScheduleItem }>('/api/db/teacher-schedules', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(id: string, payload: TeacherScheduleInput): Promise<TeacherScheduleItem> {
    const res = await apiRequest<{ data: TeacherScheduleItem }>(
      `/api/db/teacher-schedules/${encodeURIComponent(id)}`,
      { method: 'PUT', body: payload }
    );
    return res.data;
  },

  async remove(id: string): Promise<void> {
    await apiRequest(`/api/db/teacher-schedules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async listTp(userId: string): Promise<LearningObjective[]> {
    try {
      const res = await apiRequest<{ data: LearningObjective[] }>(
        '/api/db/curriculum/learning_objectives'
      );
      return res.data ?? [];
    } catch {
      return [];
    }
  },

  async archiveScheduleDocument(params: {
    userId: string;
    judul: string;
    madrasahId: string | null;
    teacherId: string | null;
    academicYearId: string | null;
    semester: SemesterType;
    fase: FaseType;
    ringkasan: string;
    blocks: DocumentBlock[];
  }): Promise<string> {
    return syncToArchiveDocument({
      userId: params.userId,
      judul: params.judul,
      jenisDokumen: 'Jadwal Mengajar',
      meta: {
        madrasah_id: params.madrasahId,
        teacher_id: params.teacherId,
        academic_year_id: params.academicYearId,
        semester: params.semester,
        fase: params.fase,
        status: 'Final',
        ringkasan: params.ringkasan,
      },
      versionNumber: 1,
      changeNote: 'Jadwal Mengajar & Sinkronisasi TP diarsipkan dari menu Jadwal Mengajar.',
      contentBlocks: params.blocks,
    });
  },
};
