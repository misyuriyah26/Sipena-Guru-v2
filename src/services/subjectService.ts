import { apiRequest } from '../lib/apiClient';
import type { Subject } from '../types/database';
import { DEFAULT_MI_SUBJECTS } from '../utils/constants';

export type SubjectInput = Omit<Subject, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export const subjectService = {
  async list(_userId: string): Promise<Subject[]> {
    const res = await apiRequest<{ data: Subject[] }>('/api/db/subjects');
    return res.data;
  },

  async create(_userId: string, payload: Partial<SubjectInput>): Promise<Subject> {
    const res = await apiRequest<{ data: Subject }>('/api/db/subjects', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: Partial<SubjectInput>): Promise<Subject> {
    const res = await apiRequest<{ data: Subject }>(`/api/db/subjects/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/subjects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async seedDefaultMiSubjects(_userId: string): Promise<{ inserted: number }> {
    return apiRequest<{ inserted: number }>('/api/db/subjects/seed', {
      method: 'POST',
      body: { presets: DEFAULT_MI_SUBJECTS },
    });
  },
};
