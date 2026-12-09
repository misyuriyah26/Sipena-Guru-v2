import { apiRequest } from '../lib/apiClient';
import type { AcademicYear } from '../types/database';

export type AcademicYearInput = Omit<AcademicYear, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export const academicYearService = {
  async list(_userId: string): Promise<AcademicYear[]> {
    const res = await apiRequest<{ data: AcademicYear[] }>('/api/db/academic-years');
    return res.data;
  },

  async getActive(userId: string): Promise<AcademicYear | null> {
    const all = await this.list(userId);
    return all.find((y) => y.is_active) ?? null;
  },

  async create(_userId: string, payload: Partial<AcademicYearInput>): Promise<AcademicYear> {
    const res = await apiRequest<{ data: AcademicYear }>('/api/db/academic-years', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(
    _userId: string,
    id: string,
    payload: Partial<AcademicYearInput>
  ): Promise<AcademicYear> {
    const res = await apiRequest<{ data: AcademicYear }>(
      `/api/db/academic-years/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
    return res.data;
  },

  async setActive(userId: string, id: string): Promise<AcademicYear> {
    return this.update(userId, id, { is_active: true });
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/academic-years/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
