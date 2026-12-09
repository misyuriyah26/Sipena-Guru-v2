import { useMemo, useState } from 'react';
import type { CalendarAgendaCategory, CalendarAgendaItem, CalendarMonthRow } from '../../types/database';
import {
  buildCalendarMonthGrids,
  KALDIK_LEGEND_ENTRIES,
  KALDIK_WEEKDAY_LABELS,
  type CalendarDayCell,
  type CalendarMonthGrid,
} from '../../utils/academicCalendarGrid';

interface KaldikCalendarGridViewProps {
  monthlyRows: CalendarMonthRow[];
  agendaItems: CalendarAgendaItem[];
  hariSekolah: string;
  tahunPelajaran?: string;
  catatan?: string;
}

function getCellSurfaceClass(cell: CalendarDayCell, isSelected: boolean): string {
  const ring = isSelected ? 'ring-2 ring-[#0f764a] dark:ring-emerald-400 z-10' : '';
  if (!cell.day) {
    return 'bg-slate-50/60 dark:bg-slate-900/40 text-slate-300 dark:text-slate-700';
  }
  if (cell.primaryCategory === 'Libur') {
    return `bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-200 font-bold ${ring}`;
  }
  if (cell.primaryCategory === 'Asesmen') {
    return `bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 font-bold ${ring}`;
  }
  if (cell.primaryCategory === 'Keagamaan') {
    return `bg-violet-100 dark:bg-violet-950/70 text-violet-900 dark:text-violet-200 font-bold ${ring}`;
  }
  if (cell.primaryCategory === 'Kegiatan Madrasah') {
    return `bg-sky-100 dark:bg-sky-950/70 text-sky-900 dark:text-sky-200 font-bold ${ring}`;
  }
  if (cell.isSunday) {
    return `bg-red-50/80 dark:bg-red-950/35 text-red-600 dark:text-red-400 font-semibold ${ring}`;
  }
  if (cell.isNonSchoolWeekend) {
    return `bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 ${ring}`;
  }
  return `bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70 ${ring}`;
}

function getCategorySwatchClass(category: CalendarAgendaCategory): string {
  if (category === 'Libur') return 'bg-red-600 dark:bg-red-400';
  if (category === 'Asesmen') return 'bg-amber-600 dark:bg-amber-400';
  if (category === 'Keagamaan') return 'bg-violet-600 dark:bg-violet-400';
  return 'bg-sky-600 dark:bg-sky-400';
}

function getCategoryMarkerCode(category: CalendarAgendaCategory | null): string | null {
  if (category === 'Libur') return 'L';
  if (category === 'Asesmen') return 'A';
  if (category === 'Keagamaan') return 'K';
  if (category === 'Kegiatan Madrasah') return 'M';
  return null;
}

export function KaldikCalendarGridView({
  monthlyRows,
  agendaItems,
  hariSekolah,
  tahunPelajaran,
  catatan,
}: KaldikCalendarGridViewProps) {
  const [selectedCell, setSelectedCell] = useState<{
    dateKey: string;
    label: string;
    events: CalendarDayCell['events'];
    isNonSchoolWeekend: boolean;
    isSunday: boolean;
  } | null>(null);

  const monthGrids = useMemo(
    () =>
      buildCalendarMonthGrids({
        monthlyRows,
        agendaItems,
        hariSekolah,
        tahunPelajaran,
      }),
    [monthlyRows, agendaItems, hariSekolah, tahunPelajaran]
  );

  const legendItems = useMemo(
    () =>
      KALDIK_LEGEND_ENTRIES.filter(
        (item) => item.key !== 'weekend5' || hariSekolah.includes('5 Hari')
      ),
    [hariSekolah]
  );

  const ganjilGrids = useMemo(
    () => monthGrids.filter((g) => g.row.semester === 'Ganjil'),
    [monthGrids]
  );
  const genapGrids = useMemo(
    () => monthGrids.filter((g) => g.row.semester === 'Genap'),
    [monthGrids]
  );

  const renderMonthCard = (grid: CalendarMonthGrid) => (
    <div
      key={`${grid.row.semester}-${grid.monthName}-${grid.year}`}
      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
    >
      <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {grid.monthName} {grid.year}
        </h4>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          Sem. {grid.row.semester} · {grid.row.hari_efektif} HE
        </span>
      </div>

      <div className="p-2.5 flex-1 flex flex-col gap-2.5">
        <table className="w-full border-collapse table-fixed text-xs">
          <thead>
            <tr>
              {KALDIK_WEEKDAY_LABELS.map((dayName, dIdx) => (
                <th
                  key={dayName}
                  className={`py-1.5 text-center text-[11px] font-semibold border border-slate-200 dark:border-slate-800 ${
                    dIdx === 0
                      ? 'bg-red-50/80 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {dayName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.weeks.map((week, wIdx) => (
              <tr key={wIdx}>
                {week.map((cell, cIdx) => {
                  const isSelected = Boolean(
                    cell.dateKey && selectedCell?.dateKey === cell.dateKey
                  );
                  const marker = getCategoryMarkerCode(cell.primaryCategory);
                  const tooltip =
                    cell.events.length > 0
                      ? cell.events.map((e) => `${e.normalizedCategory}: ${e.item.kegiatan}`).join(' | ')
                      : cell.isSunday
                      ? 'Hari Ahad (Libur)'
                      : cell.isNonSchoolWeekend
                      ? 'Sabtu Non-KBM (Sistem 5 Hari)'
                      : cell.day
                      ? 'Hari Efektif Belajar'
                      : '';

                  return (
                    <td
                      key={cIdx}
                      className={`p-0 border border-slate-200 dark:border-slate-800 ${
                        cell.day ? 'h-9' : 'h-8'
                      }`}
                    >
                      {cell.day ? (
                        <button
                          type="button"
                          title={tooltip}
                          onClick={() =>
                            setSelectedCell({
                              dateKey: cell.dateKey || '',
                              label: `${cell.day} ${grid.monthName} ${grid.year}`,
                              events: cell.events,
                              isNonSchoolWeekend: cell.isNonSchoolWeekend,
                              isSunday: cell.isSunday,
                            })
                          }
                          className={`relative w-full h-full flex flex-col items-center justify-center text-xs tabular-nums transition-colors cursor-pointer focus:outline-none ${getCellSurfaceClass(
                            cell,
                            isSelected
                          )}`}
                        >
                          <span>{cell.day}</span>
                          {marker && (
                            <span className="text-[8px] leading-none font-bold opacity-85">
                              {marker}
                            </span>
                          )}
                        </button>
                      ) : (
                        <div className="w-full h-full bg-slate-50/60 dark:bg-slate-900/40" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-2 tabular-nums">
          <span>
            Hari Efektif: <strong className="text-[#0f764a] dark:text-emerald-400">{grid.row.hari_efektif}</strong>/{grid.row.jumlah_hari_kalender} hr
          </span>
          <span>
            Pekan Efektif: <strong className="text-[#0f764a] dark:text-emerald-400">{grid.row.pekan_efektif}</strong>/{grid.row.jumlah_pekan} pkn
          </span>
        </div>

        <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2 text-[11px] leading-relaxed">
          <p className="font-semibold text-slate-700 dark:text-slate-200">Keterangan Bulan Ini</p>
          {grid.monthAgendas.length > 0 || grid.undatedNotes.length > 0 ? (
            <ul className="space-y-1 text-slate-600 dark:text-slate-300">
              {grid.monthAgendas.map((ev, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-[2px] ${getCategorySwatchClass(
                      ev.normalizedCategory
                    )}`}
                  />
                  <span>
                    <strong className="text-slate-800 dark:text-slate-100">{ev.item.tanggal}</strong>
                    {' · '}
                    <span className="text-slate-500 dark:text-slate-400">{ev.normalizedCategory}:</span>{' '}
                    {ev.item.kegiatan}
                  </span>
                </li>
              ))}
              {grid.undatedNotes.map((note, idx) => (
                <li key={`note-${idx}`} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-[2px] bg-slate-400 dark:bg-slate-500" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500 dark:text-slate-400">
              Hari efektif pembelajaran reguler sesuai jadwal madrasah.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const renderSemesterSection = (title: string, grids: CalendarMonthGrid[]) => {
    if (grids.length === 0) return null;
    const totalHe = grids.reduce((acc, g) => acc + g.row.hari_efektif, 0);
    const totalPe = grids.reduce((acc, g) => acc + g.row.pekan_efektif, 0);
    return (
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {grids.length} bulan · {totalHe} hari efektif · {totalPe} pekan efektif
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{grids.map(renderMonthCard)}</div>
      </section>
    );
  };

  return (
    <div className="space-y-5">
      {/* Keterangan Warna & Kode Kalender Pendidikan */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Keterangan Warna &amp; Simbol Kalender Pendidikan
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Klik tanggal pada kalender untuk melihat detail kegiatan · Kode L: Libur · A: Asesmen · K: Keagamaan · M: Kegiatan Madrasah
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {legendItems.map((entry) => (
            <div
              key={entry.key}
              className="flex items-start gap-2.5 rounded-md border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
            >
              <span className={`mt-0.5 h-3.5 w-3.5 shrink-0 rounded-[3px] ${entry.swatchClass}`} />
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                  {entry.label}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                  {entry.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Panel Detail Tanggal Terpilih */}
      {selectedCell && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-2.5 flex flex-wrap items-start justify-between gap-3 text-xs">
          <div className="space-y-1">
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              Detail Tanggal: {selectedCell.label}
            </p>
            {selectedCell.events.length > 0 ? (
              <ul className="space-y-0.5 text-slate-700 dark:text-slate-200">
                {selectedCell.events.map((ev, idx) => (
                  <li key={idx}>
                    <strong>{ev.normalizedCategory}</strong> — {ev.item.kegiatan} ({ev.item.tanggal})
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-slate-600 dark:text-slate-300">
                {selectedCell.isSunday
                  ? 'Hari Ahad — hari libur pekanan.'
                  : selectedCell.isNonSchoolWeekend
                  ? 'Hari Sabtu non-KBM (sistem 5 hari sekolah).'
                  : 'Hari Efektif Belajar reguler di madrasah.'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedCell(null)}
            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {renderSemesterSection('Kalender Semester Ganjil (Juli – Desember)', ganjilGrids)}
      {renderSemesterSection('Kalender Semester Genap (Januari – Juni)', genapGrids)}

      {catatan && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3.5 text-xs space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            Catatan Kalender Pendidikan
          </p>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            {catatan}
          </p>
        </div>
      )}
    </div>
  );
}
