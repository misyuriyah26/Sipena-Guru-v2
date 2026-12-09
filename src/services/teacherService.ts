import { apiRequest } from '../lib/apiClient';
import type { Teacher } from '../types/database';

export type TeacherInput = Omit<Teacher, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export const teacherService = {
  async list(_userId: string): Promise<Teacher[]> {
    const res = await apiRequest<{ data: Teacher[] }>('/api/db/teachers');
    return res.data;
  },

  async create(_userId: string, payload: Partial<TeacherInput>): Promise<Teacher> {
    const res = await apiRequest<{ data: Teacher }>('/api/db/teachers', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: Partial<TeacherInput>): Promise<Teacher> {
    const res = await apiRequest<{ data: Teacher }>(`/api/db/teachers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/teachers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
