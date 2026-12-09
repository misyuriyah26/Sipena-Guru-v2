import { useState, type FormEvent } from 'react';
import { Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import type { DocumentStatus } from '../../types/database';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';

interface AiRevisionBarProps {
  status: DocumentStatus;
  onStatusChange: (status: DocumentStatus) => void;
  onSave: () => void | Promise<void>;
  saving?: boolean;
  onRevise?: (instruction: string) => void | Promise<void>;
  revising?: boolean;
  onPrint?: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  saveLabel?: string;
}

export function AiRevisionBar({
  status,
  onStatusChange,
  onSave,
  saving = false,
  onRevise,
  revising = false,
  onPrint,
  onDelete,
  canDelete = false,
  saveLabel = 'Simpan Dokumen',
}: AiRevisionBarProps) {
  const [instruction, setInstruction] = useState('');

  const handleReviseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onRevise || !instruction.trim()) return;
    await onRevise(instruction.trim());
    setInstruction('');
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
      {onRevise && (
        <form onSubmit={handleReviseSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <Input
              aria-label="Instruksi revisi AI"
              placeholder="Instruksi revisi AI (misal: sederhanakan bahasa untuk anak MI, tambah contoh konkret, atau sesuaikan alokasi JP)..."
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="gold"
            loading={revising}
            disabled={!instruction.trim()}
            icon={<Sparkles className="h-4 w-4" />}
          >
            Revisi dengan AI
          </Button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Status Dokumen:</span>
          <div className="w-44">
            <Select
              aria-label="Status Dokumen"
              value={status}
              onChange={(e) => onStatusChange(e.target.value as DocumentStatus)}
              options={[
                { value: 'Draft', label: 'Draft' },
                { value: 'Dalam pemeriksaan', label: 'Dalam pemeriksaan' },
                { value: 'Disetujui guru', label: 'Disetujui guru' },
                { value: 'Final', label: 'Final' },
                { value: 'Arsip', label: 'Arsip' },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canDelete && onDelete && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDelete}
              className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300"
              icon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Hapus
            </Button>
          )}
          {onPrint && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onPrint}
              icon={<Printer className="h-3.5 w-3.5" />}
            >
              Cetak / Pratinjau
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            loading={saving}
            onClick={onSave}
            icon={<Save className="h-3.5 w-3.5" />}
          >
            {saveLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
