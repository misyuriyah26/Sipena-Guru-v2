export function LoadingState({ rows = 4, label = 'Memuat data...' }: { rows?: number; label?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6" aria-busy="true" aria-label={label}>
      <div className="space-y-3">
        <div className="h-5 w-44 animate-pulse rounded bg-slate-200/80 dark:bg-slate-700/70" />
        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4 py-3">
              <div className="space-y-1.5 flex-1">
                <div className="h-4 w-2/5 animate-pulse rounded bg-slate-200/75 dark:bg-slate-700/70" />
                <div className="h-3 w-1/4 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="h-8 w-20 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
