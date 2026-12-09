import type {
  CalendarAgendaCategory,
  CalendarAgendaItem,
  CalendarMonthRow,
  SemesterType,
} from '../types/database';

export type KaldikOutputFormat = 'kalender' | 'tabel' | 'lengkap';

export interface ParsedCalendarAgenda {
  item: CalendarAgendaItem;
  normalizedCategory: CalendarAgendaCategory;
  startDateKey: string | null;
  endDateKey: string | null;
}

export interface CalendarDayCell {
  day: number | null;
  dateKey: string | null;
  weekdayIndex: number; // 0 = Minggu/Ahad, 6 = Sabtu
  isSunday: boolean;
  isSaturday: boolean;
  isNonSchoolWeekend: boolean;
  events: ParsedCalendarAgenda[];
  primaryCategory: CalendarAgendaCategory | null;
}

export interface CalendarMonthGrid {
  row: CalendarMonthRow;
  monthIndex: number; // 0-11
  year: number;
  monthName: string;
  weeks: CalendarDayCell[][];
  monthAgendas: ParsedCalendarAgenda[];
  undatedNotes: string[];
}

export interface KaldikLegendEntry {
  key: 'efektif' | 'libur' | 'weekend5' | 'asesmen' | 'keagamaan' | 'kegiatan';
  label: string;
  description: string;
  bgHex: string;
  textHex: string;
  borderHex: string;
  swatchClass: string;
  badgeClass: string;
}

export const KALDIK_WEEKDAY_LABELS = ['Aha', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const KALDIK_LEGEND_ENTRIES: KaldikLegendEntry[] = [
  {
    key: 'efektif',
    label: 'Hari Efektif Belajar (HE)',
    description: 'Kegiatan belajar mengajar tatap muka aktif di madrasah.',
    bgHex: '#ffffff',
    textHex: '#0f172a',
    borderHex: '#cbd5e1',
    swatchClass: 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600',
    badgeClass: 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700',
  },
  {
    key: 'libur',
    label: 'Libur / Hari Ahad',
    description: 'Hari Ahad, libur nasional, cuti bersama, atau libur semester.',
    bgHex: '#fee2e2',
    textHex: '#b91c1c',
    borderHex: '#fca5a5',
    swatchClass: 'bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-700',
    badgeClass: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
  },
  {
    key: 'asesmen',
    label: 'Asesmen / Ujian',
    description: 'STS/PTS, SAS/PAS, Asesmen Madrasah, atau evaluasi sumatif.',
    bgHex: '#fef3c7',
    textHex: '#b45309',
    borderHex: '#fcd34d',
    swatchClass: 'bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  },
  {
    key: 'keagamaan',
    label: 'Kegiatan Keagamaan / PHBI',
    description: 'Peringatan Hari Besar Islam, Pesantren Ramadhan, dan Idul Fitri/Adha.',
    bgHex: '#ede9fe',
    textHex: '#6d28d9',
    borderHex: '#c4b5fd',
    swatchClass: 'bg-violet-100 dark:bg-violet-950/70 border border-violet-300 dark:border-violet-700',
    badgeClass: 'bg-violet-50 dark:bg-violet-950/50 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800/70',
  },
  {
    key: 'kegiatan',
    label: 'Kegiatan Madrasah',
    description: 'MATSAMA, classmeeting, pembagian rapor, atau rapat awal tahun.',
    bgHex: '#dbeafe',
    textHex: '#1d4ed8',
    borderHex: '#93c5fd',
    swatchClass: 'bg-sky-100 dark:bg-sky-950/70 border border-sky-300 dark:border-sky-700',
    badgeClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  },
  {
    key: 'weekend5',
    label: 'Sabtu Non-KBM (Sistem 5 Hari)',
    description: 'Hari Sabtu libur pembelajaran khusus madrasah sistem 5 hari kerja.',
    bgHex: '#f1f5f9',
    textHex: '#64748b',
    borderHex: '#cbd5e1',
    swatchClass: 'bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600',
    badgeClass: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
];

const MONTH_ALIASES: Record<string, number> = {
  januari: 0,
  january: 0,
  jan: 0,
  februari: 1,
  pebruari: 1,
  february: 1,
  feb: 1,
  peb: 1,
  maret: 2,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  may: 4,
  juni: 5,
  june: 5,
  jun: 5,
  juli: 6,
  july: 6,
  jul: 6,
  agustus: 7,
  august: 7,
  agu: 7,
  agt: 7,
  aug: 7,
  september: 8,
  sept: 8,
  sep: 8,
  oktober: 9,
  october: 9,
  okt: 9,
  oct: 9,
  november: 10,
  nopember: 10,
  nov: 10,
  nop: 10,
  desember: 11,
  december: 11,
  des: 11,
  dec: 11,
};

export function resolveIndonesianMonthIndex(rawMonth: string | null | undefined): number {
  if (!rawMonth) return -1;
  const cleaned = rawMonth.trim().toLowerCase().replace(/[^a-z]/g, '');
  if (cleaned in MONTH_ALIASES) {
    return MONTH_ALIASES[cleaned];
  }
  for (const [alias, idx] of Object.entries(MONTH_ALIASES)) {
    if (cleaned.startsWith(alias) || alias.startsWith(cleaned)) {
      if (cleaned.length >= 3) return idx;
    }
  }
  return -1;
}

export function parseAcademicYearStart(tahunPelajaran?: string | null): number {
  const match = (tahunPelajaran || '').match(/(20\d{2})/);
  return match ? Number(match[1]) : new Date().getFullYear();
}

export function resolveMonthYear(
  row: Pick<CalendarMonthRow, 'bulan' | 'tahun' | 'semester'>,
  tahunPelajaran?: string | null
): { monthIndex: number; year: number; monthName: string } {
  const monthIndex = resolveIndonesianMonthIndex(row.bulan);
  const explicitYearMatch = String(row.tahun || '').match(/(20\d{2})/);
  const baseStartYear = parseAcademicYearStart(tahunPelajaran);

  let year: number;
  if (explicitYearMatch) {
    year = Number(explicitYearMatch[1]);
  } else if (monthIndex >= 6) {
    year = baseStartYear;
  } else if (monthIndex >= 0) {
    year = baseStartYear + 1;
  } else {
    year = row.semester === 'Genap' ? baseStartYear + 1 : baseStartYear;
  }

  const safeMonthIndex = monthIndex >= 0 ? monthIndex : row.semester === 'Genap' ? 0 : 6;
  return {
    monthIndex: safeMonthIndex,
    year,
    monthName: INDONESIAN_MONTHS[safeMonthIndex] || row.bulan || 'Bulan',
  };
}

export function normalizeAgendaCategory(raw: string | null | undefined): CalendarAgendaCategory {
  const lower = (raw || '').trim().toLowerCase();
  if (lower.includes('libur')) return 'Libur';
  if (lower.includes('asesmen') || lower.includes('ujian') || lower.includes('sts') || lower.includes('sas') || lower.includes('pts') || lower.includes('pas')) {
    return 'Asesmen';
  }
  if (lower.includes('agama') || lower.includes('ramadhan') || lower.includes('phbi') || lower.includes('idul')) {
    return 'Keagamaan';
  }
  return 'Kegiatan Madrasah';
}

export function toDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function clampDay(year: number, monthIndex: number, day: number): number {
  const max = getDaysInMonth(year, monthIndex);
  return Math.max(1, Math.min(max, day));
}

function defaultYearForMonth(monthIndex: number, semester: SemesterType, baseStartYear: number): number {
  if (monthIndex >= 6) return baseStartYear;
  if (monthIndex >= 0) return baseStartYear + 1;
  return semester === 'Genap' ? baseStartYear + 1 : baseStartYear;
}

const MONTH_NAME_REGEX_PART =
  'januari|january|jan|februari|pebruari|february|feb|peb|maret|march|mar|april|apr|mei|may|juni|june|jun|juli|july|jul|agustus|august|agu|agt|aug|september|sept|sep|oktober|october|okt|oct|november|nopember|nov|nop|desember|december|des|dec';

/**
 * Mengurai string tanggal Indonesia (tunggal, rentang dalam 1 bulan, rentang lintas bulan/tahun,
 * maupun daftar tanggal dipisah koma) menjadi kumpulan key YYYY-MM-DD.
 */
export function expandAgendaDateKeys(
  rawTanggal: string,
  semester: SemesterType,
  tahunPelajaran?: string | null
): { dateKeys: string[]; startDateKey: string | null; endDateKey: string | null; fallbackMonths: Array<{ year: number; monthIndex: number }> } {
  const text = (rawTanggal || '').trim();
  const baseStartYear = parseAcademicYearStart(tahunPelajaran);
  const dateKeys = new Set<string>();
  const fallbackMonths: Array<{ year: number; monthIndex: number }> = [];
  let minStartKey: string | null = null;
  let maxEndKey: string | null = null;

  const recordRange = (y1: number, m1: number, d1: number, y2: number, m2: number, d2: number) => {
    const start = new Date(y1, m1, clampDay(y1, m1, d1));
    const end = new Date(y2, m2, clampDay(y2, m2, d2));
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    const from = start <= end ? start : end;
    const to = start <= end ? end : start;
    // Batasi maksimal 62 hari agar kesalahan input tidak menggantung render
    const cursor = new Date(from.getTime());
    let guard = 0;
    while (cursor <= to && guard < 62) {
      const key = toDateKey(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      dateKeys.add(key);
      if (!minStartKey || key < minStartKey) minStartKey = key;
      if (!maxEndKey || key > maxEndKey) maxEndKey = key;
      cursor.setDate(cursor.getDate() + 1);
      guard++;
    }
  };

  // Pecah berdasarkan ';' atau ',' jika berpola tanggal lengkap terpisah, namun tetap tangani "1, 17 Agustus 2026"
  const normalized = text
    .replace(/\s+(?:s\.?d\.?|s\/d|hingga|sampai)\s+/gi, ' - ')
    .replace(/[–—]/g, '-');

  // 1. Rentang lintas bulan/tahun: "21 Desember 2026 - 2 Januari 2027" atau "21 Des - 2 Jan 2027"
  const crossMonthRe = new RegExp(
    `(\\d{1,2})\\s+(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?\\s*-\\s*(\\d{1,2})\\s+(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?`,
    'gi'
  );
  let consumed = normalized;
  let match: RegExpExecArray | null;
  while ((match = crossMonthRe.exec(normalized)) !== null) {
    const d1 = Number(match[1]);
    const m1 = resolveIndonesianMonthIndex(match[2]);
    const m2 = resolveIndonesianMonthIndex(match[5]);
    const y2Raw = match[6] ? Number(match[6]) : null;
    const y1Raw = match[3] ? Number(match[3]) : null;
    if (m1 >= 0 && m2 >= 0) {
      let y1 = y1Raw ?? defaultYearForMonth(m1, semester, baseStartYear);
      let y2 = y2Raw ?? defaultYearForMonth(m2, semester, baseStartYear);
      if (!y1Raw && y2Raw && m1 > m2) {
        y1 = y2Raw - 1;
      } else if (y1Raw && !y2Raw && m2 < m1) {
        y2 = y1Raw + 1;
      }
      recordRange(y1, m1, d1, y2, m2, Number(match[4]));
      consumed = consumed.replace(match[0], ' ');
    }
  }

  // 2. Rentang dalam 1 bulan: "13-15 Juli 2026"
  const sameMonthRangeRe = new RegExp(
    `(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s+(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?`,
    'gi'
  );
  while ((match = sameMonthRangeRe.exec(consumed)) !== null) {
    const d1 = Number(match[1]);
    const d2 = Number(match[2]);
    const m = resolveIndonesianMonthIndex(match[3]);
    if (m >= 0) {
      const y = match[4] ? Number(match[4]) : defaultYearForMonth(m, semester, baseStartYear);
      recordRange(y, m, d1, y, m, d2);
      consumed = consumed.replace(match[0], ' ');
    }
  }

  // 3. Daftar tanggal dalam bulan yang sama: "1, 17 Agustus 2026" atau "14 & 19 Juli 2026"
  const multiDaySameMonthRe = new RegExp(
    `((?:\\d{1,2}\\s*(?:,|&|dan)\\s*)+\\d{1,2})\\s+(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?`,
    'gi'
  );
  while ((match = multiDaySameMonthRe.exec(consumed)) !== null) {
    const m = resolveIndonesianMonthIndex(match[2]);
    if (m >= 0) {
      const y = match[3] ? Number(match[3]) : defaultYearForMonth(m, semester, baseStartYear);
      const dayNums = match[1].match(/\d{1,2}/g) || [];
      for (const ds of dayNums) {
        recordRange(y, m, Number(ds), y, m, Number(ds));
      }
      consumed = consumed.replace(match[0], ' ');
    }
  }

  // 4. Tanggal tunggal: "17 Agustus 2026" atau "17 Agustus"
  const singleDateRe = new RegExp(
    `(\\d{1,2})\\s+(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?`,
    'gi'
  );
  while ((match = singleDateRe.exec(consumed)) !== null) {
    const d = Number(match[1]);
    const m = resolveIndonesianMonthIndex(match[2]);
    if (m >= 0) {
      const y = match[3] ? Number(match[3]) : defaultYearForMonth(m, semester, baseStartYear);
      recordRange(y, m, d, y, m, d);
      consumed = consumed.replace(match[0], ' ');
    }
  }

  // 5. Fallback nama bulan tanpa tanggal angka (mis. "Awal Juli 2026" atau "Minggu ke-2 Maret 2027")
  if (dateKeys.size === 0) {
    const monthOnlyRe = new RegExp(`(${MONTH_NAME_REGEX_PART})(?:\\s+(20\\d{2}))?`, 'gi');
    while ((match = monthOnlyRe.exec(normalized)) !== null) {
      const m = resolveIndonesianMonthIndex(match[1]);
      if (m >= 0) {
        const y = match[2] ? Number(match[2]) : defaultYearForMonth(m, semester, baseStartYear);
        fallbackMonths.push({ year: y, monthIndex: m });
      }
    }
  }

  return {
    dateKeys: Array.from(dateKeys).sort(),
    startDateKey: minStartKey,
    endDateKey: maxEndKey,
    fallbackMonths,
  };
}

const CATEGORY_PRIORITY: Record<CalendarAgendaCategory, number> = {
  Libur: 4,
  Asesmen: 3,
  Keagamaan: 2,
  'Kegiatan Madrasah': 1,
};

function pickPrimaryCategory(events: ParsedCalendarAgenda[]): CalendarAgendaCategory | null {
  if (events.length === 0) return null;
  let best = events[0].normalizedCategory;
  let bestScore = CATEGORY_PRIORITY[best] ?? 0;
  for (const ev of events) {
    const score = CATEGORY_PRIORITY[ev.normalizedCategory] ?? 0;
    if (score > bestScore) {
      best = ev.normalizedCategory;
      bestScore = score;
    }
  }
  return best;
}

export function buildCalendarMonthGrids(params: {
  monthlyRows: CalendarMonthRow[];
  agendaItems: CalendarAgendaItem[];
  hariSekolah?: '5 Hari (Senin–Jumat)' | '6 Hari (Senin–Sabtu)' | string;
  tahunPelajaran?: string | null;
}): CalendarMonthGrid[] {
  const isFiveDaySchool = (params.hariSekolah || '').includes('5 Hari');

  const dayEventMap = new Map<string, ParsedCalendarAgenda[]>();
  const fallbackByMonth = new Map<string, string[]>();

  for (const item of params.agendaItems) {
    const normalizedCategory = normalizeAgendaCategory(item.kategori);
    const expanded = expandAgendaDateKeys(item.tanggal, item.semester, params.tahunPelajaran);
    const parsed: ParsedCalendarAgenda = {
      item,
      normalizedCategory,
      startDateKey: expanded.startDateKey,
      endDateKey: expanded.endDateKey,
    };

    if (expanded.dateKeys.length > 0) {
      for (const dk of expanded.dateKeys) {
        const existing = dayEventMap.get(dk);
        if (existing) {
          existing.push(parsed);
        } else {
          dayEventMap.set(dk, [parsed]);
        }
      }
    } else if (expanded.fallbackMonths.length > 0) {
      for (const fm of expanded.fallbackMonths) {
        const mKey = `${fm.year}-${fm.monthIndex}`;
        const label = `${item.tanggal ? `${item.tanggal}: ` : ''}${item.kegiatan}`;
        const list = fallbackByMonth.get(mKey);
        if (list) list.push(label);
        else fallbackByMonth.set(mKey, [label]);
      }
    }
  }

  return params.monthlyRows.map((row) => {
    const { monthIndex, year, monthName } = resolveMonthYear(row, params.tahunPelajaran);
    const daysCount = getDaysInMonth(year, monthIndex);
    const firstWeekday = new Date(year, monthIndex, 1).getDay(); // 0 = Ahad

    const cells: CalendarDayCell[] = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({
        day: null,
        dateKey: null,
        weekdayIndex: i,
        isSunday: i === 0,
        isSaturday: i === 6,
        isNonSchoolWeekend: false,
        events: [],
        primaryCategory: null,
      });
    }

    const monthAgendaDedup = new Map<string, ParsedCalendarAgenda>();

    for (let day = 1; day <= daysCount; day++) {
      const weekdayIndex = (firstWeekday + day - 1) % 7;
      const dateKey = toDateKey(year, monthIndex, day);
      const events = dayEventMap.get(dateKey) ?? [];
      for (const ev of events) {
        const sig = `${ev.item.tanggal}__${ev.item.kegiatan}`;
        if (!monthAgendaDedup.has(sig)) {
          monthAgendaDedup.set(sig, ev);
        }
      }
      const isSunday = weekdayIndex === 0;
      const isSaturday = weekdayIndex === 6;
      const isNonSchoolWeekend = isSunday || (isFiveDaySchool && isSaturday);

      cells.push({
        day,
        dateKey,
        weekdayIndex,
        isSunday,
        isSaturday,
        isNonSchoolWeekend,
        events,
        primaryCategory: pickPrimaryCategory(events),
      });
    }

    while (cells.length % 7 !== 0) {
      const weekdayIndex = cells.length % 7;
      cells.push({
        day: null,
        dateKey: null,
        weekdayIndex,
        isSunday: weekdayIndex === 0,
        isSaturday: weekdayIndex === 6,
        isNonSchoolWeekend: false,
        events: [],
        primaryCategory: null,
      });
    }

    const weeks: CalendarDayCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }

    const mKey = `${year}-${monthIndex}`;
    const undatedNotes = [...(fallbackByMonth.get(mKey) ?? [])];
    if (monthAgendaDedup.size === 0 && undatedNotes.length === 0 && row.kegiatan_madrasah?.trim()) {
      undatedNotes.push(row.kegiatan_madrasah.trim());
    }

    return {
      row,
      monthIndex,
      year,
      monthName,
      weeks,
      monthAgendas: Array.from(monthAgendaDedup.values()),
      undatedNotes,
    };
  });
}

function escapeHtmlSafe(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getPrintCellColors(cell: CalendarDayCell): {
  bg: string;
  color: string;
  fontWeight: string;
  marker?: string;
} {
  if (!cell.day) {
    return { bg: '#f8fafc', color: '#94a3b8', fontWeight: '400' };
  }
  if (cell.primaryCategory === 'Libur') {
    return { bg: '#fee2e2', color: '#b91c1c', fontWeight: '700', marker: 'L' };
  }
  if (cell.primaryCategory === 'Asesmen') {
    return { bg: '#fef3c7', color: '#b45309', fontWeight: '700', marker: 'A' };
  }
  if (cell.primaryCategory === 'Keagamaan') {
    return { bg: '#ede9fe', color: '#6d28d9', fontWeight: '700', marker: 'K' };
  }
  if (cell.primaryCategory === 'Kegiatan Madrasah') {
    return { bg: '#dbeafe', color: '#1d4ed8', fontWeight: '700', marker: 'M' };
  }
  if (cell.isSunday) {
    return { bg: '#fef2f2', color: '#dc2626', fontWeight: '700' };
  }
  if (cell.isNonSchoolWeekend) {
    return { bg: '#f1f5f9', color: '#64748b', fontWeight: '500' };
  }
  return { bg: '#ffffff', color: '#0f172a', fontWeight: '500' };
}

export interface KaldikCalendarExportData {
  madrasahName: string;
  tahunPelajaran: string;
  kurikulum: string;
  cakupan: string;
  hariSekolah: string;
  totals: {
    hariGanjil: number;
    hariGenap: number;
    pekanGanjil: number;
    pekanGenap: number;
  };
  monthlyRows: CalendarMonthRow[];
  agendaItems: CalendarAgendaItem[];
  catatan: string;
  includeRecapTable: boolean;
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

export function buildKaldikCalendarPrintHtml(params: KaldikCalendarExportData): string {
  const totalHari = params.totals.hariGanjil + params.totals.hariGenap;
  const totalPekan = params.totals.pekanGanjil + params.totals.pekanGenap;
  const grids = buildCalendarMonthGrids({
    monthlyRows: params.monthlyRows,
    agendaItems: params.agendaItems,
    hariSekolah: params.hariSekolah,
    tahunPelajaran: params.tahunPelajaran,
  });

  const renderMonthCardHtml = (grid: CalendarMonthGrid) => {
    const agendaBullets = [
      ...grid.monthAgendas.map((ev) => {
        const catColor =
          ev.normalizedCategory === 'Libur'
            ? '#b91c1c'
            : ev.normalizedCategory === 'Asesmen'
            ? '#b45309'
            : ev.normalizedCategory === 'Keagamaan'
            ? '#6d28d9'
            : '#1d4ed8';
        return `<li style="margin:0 0 2px 0;color:#1e293b;"><span style="display:inline-block;width:7px;height:7px;background:${catColor};margin-right:4px;vertical-align:middle;"></span><strong>${escapeHtmlSafe(ev.item.tanggal)}</strong> (${escapeHtmlSafe(ev.normalizedCategory)}): ${escapeHtmlSafe(ev.item.kegiatan)}</li>`;
      }),
      ...grid.undatedNotes.map(
        (note) => `<li style="margin:0 0 2px 0;color:#334155;">${escapeHtmlSafe(note)}</li>`
      ),
    ].join('');

    return `
      <div class="kaldik-month-card">
        <h4 class="kaldik-month-head">
          <span>${escapeHtmlSafe(grid.monthName)} ${grid.year}</span>
          <span class="kaldik-month-sem">Sem. ${escapeHtmlSafe(grid.row.semester)}</span>
        </h4>
        <table class="kaldik-cal-table">
          <thead>
            <tr>
              ${KALDIK_WEEKDAY_LABELS.map(
                (lbl, idx) =>
                  `<th style="text-align:center;padding:3px 2px;font-size:7.8pt;${idx === 0 ? 'color:#b91c1c;background:#fef2f2;' : ''}">${lbl}</th>`
              ).join('')}
            </tr>
          </thead>
          <tbody>
            ${grid.weeks
              .map(
                (week) =>
                  `<tr>${week
                    .map((cell) => {
                      const c = getPrintCellColors(cell);
                      return `<td style="text-align:center;vertical-align:middle;padding:3px 2px;font-size:8pt;background:${c.bg};color:${c.color};font-weight:${c.fontWeight};">${cell.day ? `${cell.day}${c.marker ? `<sup style="font-size:6pt;margin-left:1px;">${c.marker}</sup>` : ''}` : ''}</td>`;
                    })
                    .join('')}</tr>`
              )
              .join('')}
          </tbody>
        </table>
        <div class="kaldik-month-stats">
          HE: <strong>${grid.row.hari_efektif}</strong> hr &middot; PE: <strong>${grid.row.pekan_efektif}/${grid.row.jumlah_pekan}</strong> pkn &middot; Libur: ${grid.row.hari_minggu_libur + grid.row.hari_libur_khusus} hr
        </div>
        ${
          agendaBullets
            ? `<ul class="kaldik-month-notes">${agendaBullets}</ul>`
            : `<p class="kaldik-month-empty">Hari efektif pembelajaran reguler.</p>`
        }
      </div>
    `;
  };

  const ganjilGrids = grids.filter((g) => g.row.semester === 'Ganjil');
  const genapGrids = grids.filter((g) => g.row.semester === 'Genap');

  const legendRows = KALDIK_LEGEND_ENTRIES.filter(
    (e) => e.key !== 'weekend5' || params.hariSekolah.includes('5 Hari')
  );

  const legendTableHtml = `
    <h2>Keterangan Warna &amp; Kode Kalender Pendidikan</h2>
    <table style="font-size:8.5pt;">
      <thead>
        <tr>
          <th style="width:12%;text-align:center;">Penanda</th>
          <th style="width:34%;">Kategori</th>
          <th style="width:54%;">Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${legendRows
          .map((item) => {
            const code =
              item.key === 'libur'
                ? 'L'
                : item.key === 'asesmen'
                ? 'A'
                : item.key === 'keagamaan'
                ? 'K'
                : item.key === 'kegiatan'
                ? 'M'
                : '—';
            return `<tr><td style="text-align:center;background:${item.bgHex};color:${item.textHex};font-weight:700;">${code}</td><td><strong>${escapeHtmlSafe(item.label)}</strong></td><td>${escapeHtmlSafe(item.description)}</td></tr>`;
          })
          .join('')}
      </tbody>
    </table>
  `;

  const recapTableHtml = params.includeRecapTable
    ? `
      <h2>Rekapitulasi Hari &amp; Pekan Efektif Bulanan</h2>
      <table style="font-size: 9pt;">
        <thead>
          <tr>
            <th style="width:9%">Semester</th>
            <th style="width:15%">Bulan / Tahun</th>
            <th style="width:7%">Hr Kal.</th>
            <th style="width:8%">Ahad/Libur</th>
            <th style="width:8%">Libur Khs.</th>
            <th style="width:8%">Hr Efektif</th>
            <th style="width:7%">Jml Pkn</th>
            <th style="width:8%">Tdk Ef.</th>
            <th style="width:8%">Pkn Ef.</th>
            <th style="width:22%">Kegiatan Madrasah</th>
          </tr>
        </thead>
        <tbody>
          ${params.monthlyRows
            .map(
              (r) =>
                `<tr><td style="text-align:center">${escapeHtmlSafe(r.semester)}</td><td><strong>${escapeHtmlSafe(r.bulan)}</strong> ${escapeHtmlSafe(r.tahun)}</td><td style="text-align:center">${r.jumlah_hari_kalender}</td><td style="text-align:center">${r.hari_minggu_libur}</td><td style="text-align:center">${r.hari_libur_khusus}</td><td style="text-align:center"><strong>${r.hari_efektif}</strong></td><td style="text-align:center">${r.jumlah_pekan}</td><td style="text-align:center">${r.pekan_tidak_efektif}</td><td style="text-align:center"><strong>${r.pekan_efektif}</strong></td><td>${escapeHtmlSafe(r.kegiatan_madrasah)}</td></tr>`
            )
            .join('')}
          <tr class="summary-row">
            <td colspan="5" style="text-align:right">Total Hari &amp; Pekan Efektif (${escapeHtmlSafe(params.cakupan)})</td>
            <td style="text-align:center">${totalHari}</td>
            <td colspan="2"></td>
            <td style="text-align:center">${totalPekan}</td>
            <td></td>
          </tr>
        </tbody>
      </table>
    `
    : '';

  return `
    <table class="meta-table">
      <tr><td style="width:24%"><strong>Madrasah / Sekolah</strong></td><td style="width:26%">${escapeHtmlSafe(params.madrasahName || '—')}</td><td style="width:22%"><strong>Tahun Pelajaran</strong></td><td>${escapeHtmlSafe(params.tahunPelajaran || '2026/2027')}</td></tr>
      <tr><td><strong>Cakupan</strong></td><td>${escapeHtmlSafe(params.cakupan)} (${escapeHtmlSafe(params.hariSekolah)})</td><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtmlSafe(params.kurikulum || 'Kurikulum Madrasah')}</td></tr>
      <tr><td><strong>Rekap Efektif</strong></td><td colspan="3">Ganjil: ${params.totals.hariGanjil} hr (${params.totals.pekanGanjil} pkn) &middot; Genap: ${params.totals.hariGenap} hr (${params.totals.pekanGenap} pkn) &middot; Total: ${totalHari} hari / ${totalPekan} pekan</td></tr>
    </table>
    ${legendTableHtml}
    ${
      ganjilGrids.length > 0
        ? `<h2>Kalender Pendidikan Semester Ganjil (${params.totals.hariGanjil} Hari Efektif &middot; ${params.totals.pekanGanjil} Pekan Efektif)</h2>
           <div class="kaldik-grid">${ganjilGrids.map(renderMonthCardHtml).join('')}</div>`
        : ''
    }
    ${
      genapGrids.length > 0
        ? `<div${ganjilGrids.length > 0 ? ' class="page-break"' : ''}></div>
           <h2>Kalender Pendidikan Semester Genap (${params.totals.hariGenap} Hari Efektif &middot; ${params.totals.pekanGenap} Pekan Efektif)</h2>
           <div class="kaldik-grid">${genapGrids.map(renderMonthCardHtml).join('')}</div>`
        : ''
    }
    ${recapTableHtml}
    ${
      params.agendaItems.length > 0
        ? `<h2>Daftar Keterangan &amp; Agenda Penting Madrasah</h2>
           <table style="font-size: 9pt;">
             <thead><tr><th style="width:24%">Tanggal</th><th style="width:12%">Semester</th><th style="width:18%">Kategori</th><th style="width:46%">Kegiatan / Keterangan</th></tr></thead>
             <tbody>
               ${params.agendaItems
                 .map(
                   (a) =>
                     `<tr><td>${escapeHtmlSafe(a.tanggal)}</td><td style="text-align:center">${escapeHtmlSafe(a.semester)}</td><td>${escapeHtmlSafe(normalizeAgendaCategory(a.kategori))}</td><td>${escapeHtmlSafe(a.kegiatan)}</td></tr>`
                 )
                 .join('')}
             </tbody>
           </table>`
        : ''
    }
    ${params.catatan ? `<h3>Catatan Kalender Pendidikan</h3><p>${escapeHtmlSafe(params.catatan)}</p>` : ''}
  `;
}
