import { apiRequest } from '../lib/apiClient';
import type { AppSetting } from '../types/database';

export type AppSettingInput = Partial<
  Omit<AppSetting, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
>;

const pendingSettingsCreates = new Map<string, Promise<AppSetting>>();

export const settingsService = {
  async getOrCreate(userId: string): Promise<AppSetting> {
    const existingPromise = pendingSettingsCreates.get(userId);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async () => {
      const res = await apiRequest<{ data: AppSetting }>('/api/db/settings');
      return res.data;
    })();

    pendingSettingsCreates.set(userId, promise);
    try {
      return await promise;
    } finally {
      pendingSettingsCreates.delete(userId);
    }
  },

  async update(_userId: string, payload: AppSettingInput): Promise<AppSetting> {
    const res = await apiRequest<{ data: AppSetting }>('/api/db/settings', {
      method: 'PUT',
      body: payload,
    });
    return res.data;
  },
};
