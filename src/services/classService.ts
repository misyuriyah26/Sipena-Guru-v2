import { apiRequest } from '../lib/apiClient';
import type { SchoolClass } from '../types/database';
import { academicYearService } from './academicYearService';
import { teacherService } from './teacherService';

export type SchoolClassInput = Omit<
  SchoolClass,
  'id' | 'userId' | 'createdAt' | 'updatedAt' | 'wali_kelas' | 'academic_year'
>;

export const classService = {
  async listRaw(_userId: string): Promise<SchoolClass[]> {
    const res = await apiRequest<{ data: SchoolClass[] }>('/api/db/classes');
    return res.data;
  },

  attachRelations(
    rawClasses: SchoolClass[],
    teachers: Array<{ id: string; nama_lengkap: string }>,
    years: Array<{ id: string; tahun_pelajaran: string; semester: 'Ganjil' | 'Genap' }>
  ): SchoolClass[] {
    const teacherMap = new Map(teachers.map((t) => [t.id, t]));
    const yearMap = new Map(years.map((y) => [y.id, y]));
    return rawClasses.map((item) => {
      const wali = item.wali_kelas_id ? teacherMap.get(item.wali_kelas_id) : undefined;
      const yr = item.academic_year_id ? yearMap.get(item.academic_year_id) : undefined;
      return {
        ...item,
        wali_kelas: wali ? { id: wali.id, nama_lengkap: wali.nama_lengkap } : null,
        academic_year: yr
          ? { id: yr.id, tahun_pelajaran: yr.tahun_pelajaran, semester: yr.semester }
          : null,
      };
    });
  },

  async list(userId: string): Promise<SchoolClass[]> {
    const [rawClasses, teachers, years] = await Promise.all([
      this.listRaw(userId),
      teacherService.list(userId),
      academicYearService.list(userId),
    ]);
    return this.attachRelations(rawClasses, teachers, years);
  },

  async create(_userId: string, payload: Partial<SchoolClassInput>): Promise<SchoolClass> {
    const res = await apiRequest<{ data: SchoolClass }>('/api/db/classes', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: Partial<SchoolClassInput>): Promise<SchoolClass> {
    const res = await apiRequest<{ data: SchoolClass }>(`/api/db/classes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/classes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
