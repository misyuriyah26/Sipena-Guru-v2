import { apiRequest } from '../lib/apiClient';
import {
  BACKUP_COLLECTIONS,
  validateBackupPayload,
  type BackupCollectionName,
  type BackupPayload,
  type ValidatedBackupResult,
} from '../utils/backupValidation';

export { BACKUP_COLLECTIONS, validateBackupPayload };
export type { BackupCollectionName, BackupPayload, ValidatedBackupResult };

export const backupService = {
  async exportAllData(_userId: string): Promise<BackupPayload> {
    return apiRequest<BackupPayload>('/api/db/backup/export');
  },

  downloadBackupJson(payload: BackupPayload) {
    const dateTag = new Date().toISOString().slice(0, 10);
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sipena-misp-backup-${dateTag}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  },

  async restoreBackupData(
    _userId: string,
    payload: BackupPayload
  ): Promise<{ restoredCount: number; skippedCount: number }> {
    return apiRequest<{ restoredCount: number; skippedCount: number }>('/api/db/backup/restore', {
      method: 'POST',
      body: payload,
    });
  },
};
