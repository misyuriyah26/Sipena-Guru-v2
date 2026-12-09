import { apiRequest } from '../lib/apiClient';
import type { Student } from '../types/database';
import { academicYearService } from './academicYearService';
import { classService } from './classService';

export type StudentInput = Omit<
  Student,
  'id' | 'userId' | 'createdAt' | 'updatedAt' | 'school_class' | 'academic_year'
>;

export const studentService = {
  async listRaw(_userId: string): Promise<Student[]> {
    const res = await apiRequest<{ data: Student[] }>('/api/db/students');
    return res.data;
  },

  async list(userId: string): Promise<Student[]> {
    const [rawStudents, classes, years] = await Promise.all([
      this.listRaw(userId),
      classService.listRaw(userId),
      academicYearService.list(userId),
    ]);
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const yearMap = new Map(years.map((y) => [y.id, y]));

    return rawStudents.map((st) => {
      const cls = st.class_id ? classMap.get(st.class_id) : undefined;
      const yr = st.academic_year_id ? yearMap.get(st.academic_year_id) : undefined;
      return {
        ...st,
        school_class: cls
          ? { id: cls.id, tingkat: cls.tingkat, nama_rombel: cls.nama_rombel, fase: cls.fase }
          : null,
        academic_year: yr
          ? { id: yr.id, tahun_pelajaran: yr.tahun_pelajaran, semester: yr.semester }
          : null,
      };
    });
  },

  async listActiveByClass(userId: string, classId?: string): Promise<Student[]> {
    const all = await this.listRaw(userId);
    return all.filter((s) => {
      if (s.status_siswa !== 'Aktif') return false;
      if (classId && s.class_id !== classId) return false;
      return true;
    });
  },

  async create(_userId: string, payload: Partial<StudentInput>): Promise<Student> {
    const res = await apiRequest<{ data: Student }>('/api/db/students', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: Partial<StudentInput>): Promise<Student> {
    const res = await apiRequest<{ data: Student }>(`/api/db/students/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },

  async bulkImport(_userId: string, rows: Array<Partial<StudentInput>>): Promise<number> {
    const res = await apiRequest<{ imported: number }>('/api/db/students/bulk', {
      method: 'POST',
      body: { rows },
    });
    return res.imported;
  },

  async updateBiometric(
    _userId: string,
    id: string,
    payload: {
      barcode_code?: string | null;
      face_descriptor?: number[] | null;
      face_enrolled_at?: string | null;
    }
  ): Promise<Student> {
    const res = await apiRequest<{ data: Student }>(
      `/api/db/students/${encodeURIComponent(id)}/biometric`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/students/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
