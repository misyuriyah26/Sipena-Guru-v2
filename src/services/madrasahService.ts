import { apiRequest } from '../lib/apiClient';
import type { Madrasah } from '../types/database';

export type MadrasahInput = Omit<Madrasah, 'id' | 'userId' | 'createdAt' | 'updatedAt'>;

export const madrasahService = {
  async list(_userId: string): Promise<Madrasah[]> {
    const res = await apiRequest<{ data: Madrasah[] }>('/api/db/madrasah');
    return res.data;
  },

  async create(_userId: string, payload: Partial<MadrasahInput>): Promise<Madrasah> {
    const res = await apiRequest<{ data: Madrasah }>('/api/db/madrasah', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(_userId: string, id: string, payload: Partial<MadrasahInput>): Promise<Madrasah> {
    const res = await apiRequest<{ data: Madrasah }>(`/api/db/madrasah/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/madrasah/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
