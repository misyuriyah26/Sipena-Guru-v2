import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';
import type { UpstreamStatusInfo } from '../../services/curriculumDataService';
import { formatDateTimeId } from '../../utils/format';

interface LineageSourceAlertProps {
  upstream: UpstreamStatusInfo | null;
  onAcknowledgeSync?: () => void;
  onRegenerateFromParent?: () => void;
  regenerating?: boolean;
}

export function LineageSourceAlert({
  upstream,
  onAcknowledgeSync,
  onRegenerateFromParent,
  regenerating = false,
}: LineageSourceAlertProps) {
  if (!upstream || !upstream.isOutdated) return null;

  return (
    <div
      role="status"
      className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/40 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-amber-950 dark:text-amber-100">
            Dokumen Induk ({upstream.sourceType}) Telah Diperbarui
          </p>
          <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
            Sumber acuan <strong>&ldquo;{upstream.sourceTitle}&rdquo;</strong> diperbarui pada{' '}
            <span className="tabular-nums">{formatDateTimeId(upstream.sourceLatestUpdatedAt)}</span>.
            Isi dokumen turunan ini tidak ditimpa otomatis untuk menjaga hasil suntingan Anda.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {onRegenerateFromParent && (
          <Button
            size="sm"
            variant="outline"
            loading={regenerating}
            onClick={onRegenerateFromParent}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Sinkronkan via AI
          </Button>
        )}
        {onAcknowledgeSync && (
          <Button size="sm" variant="ghost" onClick={onAcknowledgeSync} disabled={regenerating}>
            Tandai Selaras
          </Button>
        )}
      </div>
    </div>
  );
}
