import type {
  AcademicCalendar,
  AnnualProgram,
  Assessment,
  AssessmentQuestion,
  DocumentBlock,
  EffectiveWeekPlan,
  LearningCriterion,
  LearningObjective,
  LearningOutcome,
  LearningSequence,
  SemesterProgram,
  StudentAttendanceSession,
  StudentReport,
  TeacherJournal,
  TeachingMaterial,
  TeachingModule,
  TemplateDesignStyle,
  Worksheet,
} from '../types/database';

import { dedupeClassText } from './format';

function makeBlockId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

export function escapeHtmlText(text: string | null | undefined): string {
  if (!text) return '';
  return dedupeClassText(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&times;/gi, '×');
}

function stripTags(html: string): string {
  return dedupeClassText(
    decodeHtmlEntities(
      html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
    )
      .replace(/\*\*([^*\n]{1,200}?)\*\*/g, '$1')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s+/g, '\n')
      .trim()
  );
}

/**
 * Fallback parser converting structured HTML body into DocumentBlock[]
 * so every PrintPreviewModal caller automatically supports genuine DOCX & PDF export.
 */
export function htmlToDocumentBlocks(html: string): DocumentBlock[] {
  if (!html || !html.trim()) return [];
  const blocks: DocumentBlock[] = [];
  let idx = 0;

  // Match top-level structural tags in sequence
  const tokenRegex = /(<h[1-4][^>]*>[\s\S]*?<\/h[1-4]>|<table[^>]*>[\s\S]*?<\/table>|<ul[^>]*>[\s\S]*?<\/ul>|<ol[^>]*>[\s\S]*?<\/ol>|<p[^>]*>[\s\S]*?<\/p>)/gi;
  let match: RegExpExecArray | null;
  let lastIndex = 0;

  while ((match = tokenRegex.exec(html)) !== null) {
    const gap = stripTags(html.slice(lastIndex, match.index));
    if (gap) {
      blocks.push({
        id: makeBlockId('p', idx++),
        type: 'paragraph',
        text: gap,
      });
    }
    lastIndex = match.index + match[0].length;
    const chunk = match[0];

    if (/^<h[1-4]/i.test(chunk)) {
      const text = stripTags(chunk);
      if (text) {
        blocks.push({
          id: makeBlockId('h', idx++),
          type: 'heading',
          title: text,
        });
      }
    } else if (/^<table/i.test(chunk)) {
      const rowsMatch = chunk.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
      let headers: string[] = [];
      const rows: string[][] = [];
      rowsMatch.forEach((tr, rIdx) => {
        const ths = tr.match(/<th[^>]*>[\s\S]*?<\/th>/gi);
        const tds = tr.match(/<td[^>]*>[\s\S]*?<\/td>/gi);
        if (ths && ths.length > 0 && rIdx === 0) {
          headers = ths.map((cell) => stripTags(cell));
        } else if (tds && tds.length > 0) {
          rows.push(tds.map((cell) => stripTags(cell)));
        } else if (ths && ths.length > 0) {
          rows.push(ths.map((cell) => stripTags(cell)));
        }
      });
      const isMetaTable = /class=["'][^"']*meta-table[^"']*["']/i.test(chunk);
      if (!isMetaTable && headers.length === 0 && rows.length > 0) {
        headers = rows[0].map((_, cIdx) => `Kolom ${cIdx + 1}`);
      }
      if (headers.length > 0 || rows.length > 0) {
        blocks.push({
          id: makeBlockId('tbl', idx++),
          type: 'table',
          headers,
          rows,
        });
      }
    } else if (/^<(ul|ol)/i.test(chunk)) {
      const lis = chunk.match(/<li[^>]*>[\s\S]*?<\/li>/gi) || [];
      const items = lis.map((li) => stripTags(li)).filter(Boolean);
      if (items.length > 0) {
        blocks.push({
          id: makeBlockId('lst', idx++),
          type: 'list',
          items,
        });
      }
    } else {
      const text = stripTags(chunk);
      if (text) {
        blocks.push({
          id: makeBlockId('p', idx++),
          type: 'paragraph',
          text,
        });
      }
    }
  }

  const tail = stripTags(html.slice(lastIndex));
  if (tail) {
    blocks.push({
      id: makeBlockId('p', idx++),
      type: 'paragraph',
      text: tail,
    });
  }

  return blocks.slice(0, 80);
}

export function blocksToHtml(
  blocks: DocumentBlock[],
  style: TemplateDesignStyle = 'Madrasah'
): string {
  const accentColor =
    style === 'Formal'
      ? '#1e293b'
      : style === 'Minimalis'
      ? '#334155'
      : style === 'Modern'
      ? '#0f766e'
      : '#0f764a';

  return blocks
    .map((block) => {
      const align = block.formatting?.align || 'left';
      const weight = block.formatting?.bold ? 'font-weight:700;' : '';
      const italic = block.formatting?.italic ? 'font-style:italic;' : '';
      const textStyle = `text-align:${align};${weight}${italic}`;

      const fmtInline = (txt: string) =>
        escapeHtmlText(txt).replace(/\*\*([^*\n]{1,200}?)\*\*/g, '<strong>$1</strong>');

      if (block.type === 'heading') {
        return `<h2 style="color:${accentColor};text-align:${align};">${escapeHtmlText(block.title || 'Bagian Dokumen')}</h2>`;
      }
      if (block.type === 'paragraph') {
        const lines = (block.text || '')
          .split('\n')
          .map((line) =>
            line.trim()
              ? `<p style="${textStyle}">${fmtInline(line)}</p>`
              : '<div style="height:6px;"></div>'
          )
          .join('');
        return lines || '<p>—</p>';
      }
      if (block.type === 'list') {
        const items = (block.items || [])
          .filter((item) => item.trim().length > 0)
          .map((item) => `<li style="${textStyle}">${fmtInline(item)}</li>`)
          .join('');
        return block.title
          ? `<h3 style="text-align:${align};">${escapeHtmlText(block.title)}</h3><ul>${items}</ul>`
          : `<ul>${items}</ul>`;
      }
      if (block.type === 'table') {
        const headers = Array.isArray(block.headers) ? block.headers : [];
        const rows = Array.isArray(block.rows) ? block.rows : [];
        const colCount = Math.max(
          headers.length,
          ...rows.map((r) => (Array.isArray(r) ? r.length : 0)),
          1
        );
        const thHtml = headers
          .map((h) => `<th>${escapeHtmlText(h)}</th>`)
          .join('');
        const bodyHtml = rows
          .map((row) => {
            const safeRow = Array.isArray(row) ? row : [];
            return `<tr>${Array.from({ length: colCount })
              .map((_, cIdx) => `<td>${escapeHtmlText(safeRow[cIdx] ?? '')}</td>`)
              .join('')}</tr>`;
          })
          .join('');
        return `
          ${block.title ? `<h3 style="text-align:${align};">${escapeHtmlText(block.title)}</h3>` : ''}
          <table>
            ${headers.length > 0 ? `<thead><tr>${thHtml}</tr></thead>` : ''}
            <tbody>${bodyHtml}</tbody>
          </table>
        `;
      }
      return '';
    })
    .join('\n');
}

export function blocksToPlainSummary(blocks: DocumentBlock[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.type === 'heading' && b.title) parts.push(b.title);
    if (b.type === 'paragraph' && b.text) parts.push(b.text);
    if (b.type === 'list' && b.items) parts.push(b.items.join('; '));
    if (parts.join(' ').length > 500) break;
  }
  return parts.join(' — ').slice(0, 950);
}

export interface FirestoreTableRow {
  cells: string[];
}

export type FirestoreDocumentBlock = Omit<DocumentBlock, 'rows'> & {
  rows?: FirestoreTableRow[];
};

function normalizeRowToCells(row: unknown): string[] {
  if (Array.isArray(row)) {
    return row.slice(0, 28).map((cell) => String(cell ?? '').slice(0, 2000));
  }
  if (row && typeof row === 'object' && 'cells' in row && Array.isArray((row as { cells?: unknown }).cells)) {
    return (row as { cells: unknown[] }).cells
      .slice(0, 28)
      .map((cell) => String(cell ?? '').slice(0, 2000));
  }
  return [];
}

/**
 * Sanitize DocumentBlock[] into canonical in-memory shape (`rows: string[][]`) and <= 80 blocks.
 */
export function sanitizeDocumentBlocks(blocks: unknown): DocumentBlock[] {
  if (!Array.isArray(blocks)) return [];
  const validTypes = new Set(['heading', 'paragraph', 'list', 'table']);
  return blocks
    .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
    .slice(0, 80)
    .map((b, i) => {
      const rawType = typeof b.type === 'string' ? b.type : 'paragraph';
      const type = (validTypes.has(rawType) ? rawType : 'paragraph') as DocumentBlock['type'];
      const formattingRaw =
        b.formatting && typeof b.formatting === 'object'
          ? (b.formatting as Record<string, unknown>)
          : null;
      const formatting: DocumentBlock['formatting'] | undefined = formattingRaw
        ? {
            ...(formattingRaw.align === 'left' ||
            formattingRaw.align === 'center' ||
            formattingRaw.align === 'right' ||
            formattingRaw.align === 'justify'
              ? { align: formattingRaw.align }
              : {}),
            ...(typeof formattingRaw.bold === 'boolean' ? { bold: formattingRaw.bold } : {}),
            ...(typeof formattingRaw.italic === 'boolean' ? { italic: formattingRaw.italic } : {}),
          }
        : undefined;

      return {
        id: (typeof b.id === 'string' && b.id.trim() ? b.id : `blk-${i}`).slice(0, 60),
        type,
        ...(b.title !== undefined ? { title: String(b.title ?? '').slice(0, 300) } : {}),
        ...(b.text !== undefined ? { text: String(b.text ?? '').slice(0, 8000) } : {}),
        ...(Array.isArray(b.items)
          ? { items: b.items.slice(0, 40).map((it) => String(it ?? '').slice(0, 1000)) }
          : {}),
        ...(Array.isArray(b.headers)
          ? { headers: b.headers.slice(0, 28).map((h) => String(h ?? '').slice(0, 150)) }
          : {}),
        ...(Array.isArray(b.rows)
          ? {
              rows: b.rows.slice(0, 80).map((r) => normalizeRowToCells(r)),
            }
          : {}),
        ...(formatting && Object.keys(formatting).length > 0 ? { formatting } : {}),
      };
    });
}

/**
 * Convert DocumentBlock[] into Firestore-safe objects (`rows: { cells: string[] }[]`)
 * because Cloud Firestore forbids nested arrays (`string[][]`).
 */
export function serializeBlocksForFirestore(blocks: unknown): FirestoreDocumentBlock[] {
  return sanitizeDocumentBlocks(blocks).map((b) => {
    const { rows, ...rest } = b;
    return {
      ...rest,
      ...(rows !== undefined ? { rows: rows.map((cells) => ({ cells })) } : {}),
    };
  });
}

/**
 * Restore Firestore-stored blocks (`rows: { cells: string[] }[]` or legacy `string[][]`)
 * back into canonical `DocumentBlock[]` (`rows: string[][]`).
 */
export function deserializeBlocksFromFirestore(rawBlocks: unknown): DocumentBlock[] {
  return sanitizeDocumentBlocks(rawBlocks);
}

// ---------------------------------------------------------------------------
// Converters from Stage 2 Curriculum Entities -> DocumentBlock[]
// ---------------------------------------------------------------------------
export function cpToBlocks(cp: Omit<LearningOutcome, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const elemenCp = Array.isArray(cp.elemen_cp) ? cp.elemen_cp : [];
  return [
    {
      id: makeBlockId('cp', i++),
      type: 'table',
      title: 'Identitas Capaian Pembelajaran',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase', `Fase ${cp.fase || 'A'}`],
        ['Kurikulum', cp.kurikulum || 'Kurikulum Merdeka (KMA 450/2024)'],
        ['Status', cp.status || 'Draft'],
      ],
    },
    { id: makeBlockId('cp', i++), type: 'heading', title: 'Ringkasan Capaian Pembelajaran' },
    { id: makeBlockId('cp', i++), type: 'paragraph', text: cp.ringkasan_cp || '—' },
    { id: makeBlockId('cp', i++), type: 'heading', title: 'Elemen dan Deskripsi CP' },
    {
      id: makeBlockId('cp', i++),
      type: 'table',
      headers: ['Elemen', 'Capaian Pembelajaran'],
      rows: elemenCp.map((e) => [e?.elemen ?? '', e?.capaian ?? '']),
    },
  ];
}

export function tpToBlocks(tp: Omit<LearningObjective, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const items = Array.isArray(tp.items) ? tp.items : [];
  return [
    {
      id: makeBlockId('tp', i++),
      type: 'table',
      title: 'Identitas Tujuan Pembelajaran',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase / Semester', `Fase ${tp.fase || 'A'}${tp.semester ? ` · Semester ${tp.semester}` : ''}`],
        ['Materi Pokok', tp.materi_pokok || '—'],
      ],
    },
    { id: makeBlockId('tp', i++), type: 'heading', title: 'Daftar Tujuan Pembelajaran (TP)' },
    {
      id: makeBlockId('tp', i++),
      type: 'table',
      headers: ['Kode TP', 'Materi', 'Tujuan Pembelajaran', 'KKO', 'Indikator', 'JP'],
      rows: items.map((it) => [
        it?.kode_tp ?? '',
        it?.materi ?? '',
        it?.tujuan ?? '',
        it?.kata_kerja_operasional ?? '',
        it?.indikator ?? '',
        String(it?.estimasi_jp ?? 0),
      ]),
    },
  ];
}

export function atpToBlocks(atp: Omit<LearningSequence, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const items = Array.isArray(atp.items) ? atp.items : [];
  return [
    {
      id: makeBlockId('atp', i++),
      type: 'table',
      title: 'Identitas Alur Tujuan Pembelajaran',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase', `Fase ${atp.fase || 'A'}`],
        ['Total Alokasi Waktu', `${atp.total_jp ?? 0} JP`],
      ],
    },
    { id: makeBlockId('atp', i++), type: 'heading', title: 'Urutan Alur Tujuan Pembelajaran (ATP)' },
    {
      id: makeBlockId('atp', i++),
      type: 'table',
      headers: ['No', 'Kode TP', 'Semester', 'Tujuan Pembelajaran', 'Materi', 'JP', 'Profil Lulusan'],
      rows: items.map((it) => [
        String(it?.urutan ?? ''),
        it?.kode_tp ?? '',
        it?.semester ?? '',
        it?.tujuan ?? '',
        it?.materi ?? '',
        String(it?.alokasi_jp ?? 0),
        it?.profil_lulusan ?? '',
      ]),
    },
    ...(atp.catatan_alur
      ? [
          { id: makeBlockId('atp', i++), type: 'heading' as const, title: 'Catatan Alur Pembelajaran' },
          { id: makeBlockId('atp', i++), type: 'paragraph' as const, text: atp.catatan_alur },
        ]
      : []),
  ];
}

export function protaToBlocks(prota: Omit<AnnualProgram, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const rows = Array.isArray(prota.rows) ? prota.rows : [];
  return [
    {
      id: makeBlockId('prota', i++),
      type: 'table',
      title: 'Ringkasan Program Tahunan',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase', `Fase ${prota.fase || 'A'}`],
        ['Total Alokasi JP Tahunan', `${prota.total_jp_tahunan ?? 0} JP`],
      ],
    },
    { id: makeBlockId('prota', i++), type: 'heading', title: 'Rincian Program Tahunan (PROTA)' },
    {
      id: makeBlockId('prota', i++),
      type: 'table',
      headers: ['Semester', 'No', 'Materi Pokok', 'Tujuan Pembelajaran', 'JP', 'Keterangan'],
      rows: rows.map((r) => [
        r?.semester ?? '',
        String(r?.no ?? ''),
        r?.materi_pokok ?? '',
        r?.tujuan_pembelajaran ?? '',
        String(r?.alokasi_jp ?? 0),
        r?.keterangan ?? '',
      ]),
    },
  ];
}

export function promesToBlocks(promes: Omit<SemesterProgram, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const rows = Array.isArray(promes.rows) ? promes.rows : [];
  return [
    {
      id: makeBlockId('promes', i++),
      type: 'table',
      title: 'Ringkasan Program Semester',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase / Semester', `Fase ${promes.fase || 'A'} · Semester ${promes.semester || 'Ganjil'}`],
        ['Hari Efektif', `${promes.hari_efektif ?? 0} hari`],
        ['Total JP', `${promes.total_jp ?? 0} JP`],
      ],
    },
    { id: makeBlockId('promes', i++), type: 'heading', title: 'Distribusi Program Semester (PROMES)' },
    {
      id: makeBlockId('promes', i++),
      type: 'table',
      headers: ['No', 'Materi Pokok', 'Tujuan Pembelajaran', 'JP', 'Bulan', 'Minggu Efektif'],
      rows: rows.map((r) => [
        String(r?.no ?? ''),
        r?.materi_pokok ?? '',
        r?.tujuan_pembelajaran ?? '',
        String(r?.alokasi_jp ?? 0),
        r?.bulan ?? '',
        r?.minggu_efektif ?? '',
      ]),
    },
  ];
}

export function kaldikToBlocks(
  kaldik: Omit<AcademicCalendar, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): DocumentBlock[] {
  let i = 0;
  const bulanan = Array.isArray(kaldik.rekap_bulanan) ? kaldik.rekap_bulanan : [];
  const agenda = Array.isArray(kaldik.agenda_penting) ? kaldik.agenda_penting : [];
  const totalHari = (kaldik.total_hari_efektif_ganjil ?? 0) + (kaldik.total_hari_efektif_genap ?? 0);
  const totalPekan = (kaldik.total_pekan_efektif_ganjil ?? 0) + (kaldik.total_pekan_efektif_genap ?? 0);

  return [
    {
      id: makeBlockId('kaldik', i++),
      type: 'table',
      title: 'Ringkasan Kalender Pendidikan Madrasah',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Cakupan', kaldik.semester_cakupan || '1 Tahun'],
        ['Kurikulum', kaldik.kurikulum || 'Kurikulum Madrasah'],
        [
          'Semester Ganjil',
          `${kaldik.total_hari_efektif_ganjil ?? 0} hari efektif · ${kaldik.total_pekan_efektif_ganjil ?? 0} pekan efektif`,
        ],
        [
          'Semester Genap',
          `${kaldik.total_hari_efektif_genap ?? 0} hari efektif · ${kaldik.total_pekan_efektif_genap ?? 0} pekan efektif`,
        ],
        ['Total 1 Tahun', `${totalHari} hari efektif · ${totalPekan} pekan efektif`],
      ],
    },
    { id: makeBlockId('kaldik', i++), type: 'heading', title: 'Rekapitulasi Hari & Pekan Efektif Bulanan' },
    {
      id: makeBlockId('kaldik', i++),
      type: 'table',
      headers: [
        'Semester',
        'Bulan / Tahun',
        'Hari Kalender',
        'Ahad/Libur Pekan',
        'Libur Khusus',
        'Hari Efektif',
        'Pekan Efektif',
        'Kegiatan Madrasah',
      ],
      rows: bulanan.map((b) => [
        b?.semester ?? 'Ganjil',
        `${b?.bulan ?? ''} ${b?.tahun ?? ''}`.trim(),
        String(b?.jumlah_hari_kalender ?? 0),
        String(b?.hari_minggu_libur ?? 0),
        String(b?.hari_libur_khusus ?? 0),
        String(b?.hari_efektif ?? 0),
        `${b?.pekan_efektif ?? 0}/${b?.jumlah_pekan ?? 0}`,
        b?.kegiatan_madrasah ?? '—',
      ]),
    },
    { id: makeBlockId('kaldik', i++), type: 'heading', title: 'Agenda Penting & Hari Libur Madrasah' },
    {
      id: makeBlockId('kaldik', i++),
      type: 'table',
      headers: ['Tanggal', 'Semester', 'Kategori', 'Kegiatan / Keterangan'],
      rows: agenda.map((a) => [
        a?.tanggal ?? '',
        a?.semester ?? 'Ganjil',
        a?.kategori ?? 'Kegiatan Madrasah',
        a?.kegiatan ?? '',
      ]),
    },
    ...(kaldik.catatan
      ? [
          { id: makeBlockId('kaldik', i++), type: 'heading' as const, title: 'Catatan Kalender Pendidikan' },
          { id: makeBlockId('kaldik', i++), type: 'paragraph' as const, text: kaldik.catatan },
        ]
      : []),
  ];
}

export function rpeToBlocks(
  rpe: Omit<EffectiveWeekPlan, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): DocumentBlock[] {
  let i = 0;
  const bulanan = Array.isArray(rpe.rincian_bulanan) ? rpe.rincian_bulanan : [];
  const tidakEfektif = Array.isArray(rpe.rincian_tidak_efektif) ? rpe.rincian_tidak_efektif : [];
  const distribusi = Array.isArray(rpe.distribusi_materi) ? rpe.distribusi_materi : [];

  return [
    {
      id: makeBlockId('rpe', i++),
      type: 'table',
      title: 'Ringkasan Rincian Pekan Efektif (RPE)',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase / Semester', `Fase ${rpe.fase || 'B'} · Semester ${rpe.semester || 'Ganjil'}`],
        ['Beban JP / Minggu', `${rpe.jp_per_minggu ?? 2} JP`],
        ['Total Pekan', `${rpe.total_pekan ?? 0} pekan`],
        ['Pekan Tidak Efektif', `${rpe.pekan_tidak_efektif ?? 0} pekan`],
        ['Pekan Efektif', `${rpe.pekan_efektif ?? 0} pekan (${rpe.hari_efektif ?? 0} hari efektif)`],
        [
          'Total Jam Efektif',
          `${rpe.total_jam_efektif ?? 0} JP (Cadangan ${rpe.jam_cadangan ?? 0} JP · Inti ${rpe.jam_pembelajaran_efektif ?? 0} JP)`,
        ],
      ],
    },
    { id: makeBlockId('rpe', i++), type: 'heading', title: '1. Distribusi Jumlah Pekan per Bulan' },
    {
      id: makeBlockId('rpe', i++),
      type: 'table',
      headers: ['Semester', 'Bulan', 'Jumlah Pekan', 'Pekan Tidak Efektif', 'Pekan Efektif', 'Keterangan'],
      rows: bulanan.map((b) => [
        b?.semester ?? 'Ganjil',
        b?.bulan ?? '',
        String(b?.jumlah_pekan ?? 0),
        String(b?.pekan_tidak_efektif ?? 0),
        String(b?.pekan_efektif ?? 0),
        b?.keterangan ?? '—',
      ]),
    },
    { id: makeBlockId('rpe', i++), type: 'heading', title: '2. Rincian Pekan Tidak Efektif' },
    {
      id: makeBlockId('rpe', i++),
      type: 'table',
      headers: ['Semester', 'Bulan', 'Kegiatan / Penyebab', 'Jumlah Pekan'],
      rows: tidakEfektif.map((t) => [
        t?.semester ?? 'Ganjil',
        t?.bulan ?? '',
        t?.kegiatan ?? '',
        String(t?.jumlah_pekan ?? 0),
      ]),
    },
    { id: makeBlockId('rpe', i++), type: 'heading', title: '3. Distribusi Alokasi Waktu ke Materi Pokok' },
    {
      id: makeBlockId('rpe', i++),
      type: 'table',
      headers: ['No', 'Semester', 'Materi Pokok', 'Pekan', 'Alokasi JP', 'Bulan Pelaksanaan'],
      rows: distribusi.map((d, idx) => [
        String(d?.no ?? idx + 1),
        d?.semester ?? 'Ganjil',
        d?.materi_pokok ?? '',
        String(d?.jumlah_pekan ?? 0),
        String(d?.alokasi_jp ?? 0),
        d?.bulan_pelaksanaan ?? '',
      ]),
    },
    ...(rpe.catatan
      ? [
          { id: makeBlockId('rpe', i++), type: 'heading' as const, title: 'Catatan RPE' },
          { id: makeBlockId('rpe', i++), type: 'paragraph' as const, text: rpe.catatan },
        ]
      : []),
  ];
}

export function kktpToBlocks(kktp: Omit<LearningCriterion, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const rows = Array.isArray(kktp.rows) ? kktp.rows : [];
  return [
    {
      id: makeBlockId('kktp', i++),
      type: 'table',
      title: 'Informasi Kriteria Ketercapaian (KKTP)',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Fase', `Fase ${kktp.fase || 'A'}`],
        ['Pendekatan', kktp.pendekatan || 'Rubrik'],
        ['KKM Referensi', kktp.kkm_referensi !== null && kktp.kkm_referensi !== undefined ? String(kktp.kkm_referensi) : '—'],
      ],
    },
    { id: makeBlockId('kktp', i++), type: 'heading', title: 'Matriks Kriteria Ketercapaian' },
    {
      id: makeBlockId('kktp', i++),
      type: 'table',
      headers: ['Kode', 'Tujuan Pembelajaran', 'Indikator', 'Belum Muncul', 'Mulai Muncul', 'Cakap', 'Mahir'],
      rows: rows.map((r) => [
        r?.kode_tp ?? '',
        r?.tujuan_pembelajaran ?? '',
        r?.indikator_ketercapaian ?? '',
        r?.kategori_belum_muncul ?? '',
        r?.kategori_mulai_muncul ?? '',
        r?.kategori_cakap ?? '',
        r?.kategori_mahir ?? '',
      ]),
    },
  ];
}

export function moduleToBlocks(mod: Omit<TeachingModule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const profilLulusan = Array.isArray(mod.profil_lulusan) ? mod.profil_lulusan : [];
  const pertanyaanPemantik = Array.isArray(mod.pertanyaan_pemantik) ? mod.pertanyaan_pemantik : [];
  const kegiatan = Array.isArray(mod.kegiatan_pembelajaran) ? mod.kegiatan_pembelajaran : [];
  const glosarium = Array.isArray(mod.glosarium) ? mod.glosarium : [];
  const daftarPustaka = Array.isArray(mod.daftar_pustaka) ? mod.daftar_pustaka : [];

  const blocks: DocumentBlock[] = [
    { id: makeBlockId('mod', i++), type: 'heading', title: '1. Informasi Umum & Identitas Modul' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.identitas_modul ?? '' },
    {
      id: makeBlockId('mod', i++),
      type: 'table',
      headers: ['Komponen', 'Uraian'],
      rows: [
        ['Fase / Semester', `Fase ${mod.fase || 'A'}${mod.semester ? ` · Semester ${mod.semester}` : ''}`],
        ['Kurikulum', mod.kurikulum || 'Kurikulum Merdeka (KMA 450/2024)'],
        ['Alokasi Waktu', `${mod.alokasi_waktu_jp ?? 2} JP (${mod.jumlah_pertemuan ?? 1} pertemuan)`],
        ['Model & Metode', `${mod.model_pembelajaran || ''} — ${mod.metode_pembelajaran || ''}`],
        ['Profil Pelajar / P5RA', profilLulusan.join(', ') || '—'],
      ],
    },
    { id: makeBlockId('mod', i++), type: 'heading', title: '2. Kompetensi Awal & Karakteristik Peserta Didik' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.kompetensi_awal ?? '' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.karakteristik_peserta_didik ?? '' },
    { id: makeBlockId('mod', i++), type: 'heading', title: '3. Sarana Prasarana & Target Peserta Didik' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.sarana_prasarana ?? '' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.target_peserta_didik ?? '' },
    { id: makeBlockId('mod', i++), type: 'heading', title: '4. Tujuan Pembelajaran & Pemahaman Bermakna' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.tujuan_pembelajaran ?? '' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.pemahaman_bermakna ?? '' },
    {
      id: makeBlockId('mod', i++),
      type: 'list',
      title: 'Pertanyaan Pemantik',
      items: pertanyaanPemantik,
    },
    { id: makeBlockId('mod', i++), type: 'heading', title: '5. Persiapan & Langkah Kegiatan Pembelajaran' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.persiapan_pembelajaran ?? '' },
    {
      id: makeBlockId('mod', i++),
      type: 'table',
      headers: ['Pertemuan', 'Topik', 'Pendahuluan', 'Kegiatan Inti', 'Penutup'],
      rows: kegiatan.map((k) => [
        `Pertemuan ${k?.pertemuan_ke ?? ''}`,
        k?.topik ?? '',
        k?.pendahuluan ?? '',
        k?.inti ?? '',
        k?.penutup ?? '',
      ]),
    },
    { id: makeBlockId('mod', i++), type: 'heading', title: '6. Pembelajaran Berdiferensiasi' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.diferensiasi ?? '' },
    { id: makeBlockId('mod', i++), type: 'heading', title: '7. Asesmen, Pengayaan & Remedial' },
    {
      id: makeBlockId('mod', i++),
      type: 'table',
      headers: ['Jenis Asesmen / Tindak Lanjut', 'Rancangan'],
      rows: [
        ['Asesmen Awal', mod.asesmen_awal ?? ''],
        ['Asesmen Formatif', mod.asesmen_formatif ?? ''],
        ['Asesmen Sumatif', mod.asesmen_sumatif ?? ''],
        ['Pengayaan & Remedial', mod.pengayaan_remedial ?? ''],
      ],
    },
    { id: makeBlockId('mod', i++), type: 'heading', title: '8. Refleksi Guru & Peserta Didik' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: `Refleksi Guru:\n${mod.refleksi_guru ?? ''}` },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: `Refleksi Peserta Didik:\n${mod.refleksi_peserta_didik ?? ''}` },
    { id: makeBlockId('mod', i++), type: 'heading', title: '9. Lampiran, LKPD & Bahan Bacaan' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.lkpd_ringkas ?? '' },
    { id: makeBlockId('mod', i++), type: 'paragraph', text: mod.bahan_bacaan ?? '' },
  ];

  if (glosarium.length > 0) {
    blocks.push({
      id: makeBlockId('mod', i++),
      type: 'table',
      title: 'Glosarium',
      headers: ['Istilah', 'Arti'],
      rows: glosarium.map((g) => [g?.istilah ?? '', g?.arti ?? '']),
    });
  }
  if (daftarPustaka.length > 0) {
    blocks.push({
      id: makeBlockId('mod', i++),
      type: 'list',
      title: 'Daftar Pustaka',
      items: daftarPustaka,
    });
  }
  return blocks;
}

export function assessmentToBlocks(
  header: Omit<Assessment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  questions: Array<Omit<AssessmentQuestion, 'id' | 'userId' | 'assessment_id' | 'createdAt' | 'updatedAt'>>
): DocumentBlock[] {
  let i = 0;
  const kisi = Array.isArray(header.kisi_kisi) ? header.kisi_kisi : [];
  const safeQuestions = Array.isArray(questions) ? questions : [];
  return [
    {
      id: makeBlockId('as', i++),
      type: 'table',
      title: 'Identitas Perangkat Asesmen',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Jenis Asesmen', header.jenis_asesmen || 'Formatif'],
        ['Materi Pokok', header.materi_pokok || '—'],
        ['Jumlah Soal', `${safeQuestions.length} butir soal`],
        ['Tingkat Kesulitan', header.tingkat_kesulitan || 'Campuran'],
      ],
    },
    { id: makeBlockId('as', i++), type: 'heading', title: 'Kisi-Kisi Soal' },
    {
      id: makeBlockId('as', i++),
      type: 'table',
      headers: ['No', 'Tujuan Pembelajaran', 'Indikator Soal', 'Bentuk', 'Level', 'Materi'],
      rows: kisi.map((k) => [
        String(k?.nomor_soal ?? ''),
        k?.tujuan_pembelajaran ?? '',
        k?.indikator_soal ?? '',
        k?.bentuk_soal ?? '',
        k?.level_kognitif ?? '',
        k?.materi ?? '',
      ]),
    },
    { id: makeBlockId('as', i++), type: 'heading', title: 'Naskah Soal & Kartu Soal' },
    {
      id: makeBlockId('as', i++),
      type: 'table',
      headers: ['No', 'Bentuk / Level', 'Pertanyaan & Opsi', 'Kunci Jawaban', 'Skor'],
      rows: safeQuestions.map((q) => {
        const opsi = Array.isArray(q?.opsi_jawaban) ? q.opsi_jawaban : [];
        return [
          String(q?.nomor_soal ?? ''),
          `${q?.bentuk_soal ?? ''} (${q?.level_kognitif || 'C2'})`,
          `${q?.pertanyaan ?? ''}${opsi.length ? `\nOpsi:\n${opsi.join('\n')}` : ''}`,
          q?.kunci_jawaban ?? '',
          String(q?.skor_maksimal ?? 1),
        ];
      }),
    },
    { id: makeBlockId('as', i++), type: 'heading', title: 'Rubrik Penilaian & Pedoman Penskoran' },
    { id: makeBlockId('as', i++), type: 'paragraph', text: header.rubrik_penilaian ?? '' },
    { id: makeBlockId('as', i++), type: 'paragraph', text: header.pedoman_penskoran ?? '' },
    ...(header.analisis_hasil
      ? [{ id: makeBlockId('as', i++), type: 'paragraph' as const, text: header.analisis_hasil }]
      : []),
  ];
}

export function worksheetToBlocks(ws: Omit<Worksheet, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  return [
    { id: makeBlockId('lkpd', i++), type: 'heading', title: 'Identitas Siswa & Tujuan Pembelajaran' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.identitas_siswa ?? '' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.tujuan_pembelajaran ?? '' },
    { id: makeBlockId('lkpd', i++), type: 'heading', title: 'Petunjuk Pengerjaan & Alat Bahan' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.petunjuk_pengerjaan ?? '' },
    { id: makeBlockId('lkpd', i++), type: 'list', title: 'Alat dan Bahan', items: Array.isArray(ws.alat_bahan) ? ws.alat_bahan : [] },
    { id: makeBlockId('lkpd', i++), type: 'heading', title: 'Materi Singkat & Langkah Kegiatan' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.materi_singkat ?? '' },
    { id: makeBlockId('lkpd', i++), type: 'list', title: 'Langkah Kegiatan', items: Array.isArray(ws.langkah_kegiatan) ? ws.langkah_kegiatan : [] },
    { id: makeBlockId('lkpd', i++), type: 'heading', title: 'Aktivitas Individu & Kelompok' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: `Aktivitas Individu:\n${ws.aktivitas_individu ?? ''}` },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: `Aktivitas Kelompok:\n${ws.aktivitas_kelompok ?? ''}` },
    { id: makeBlockId('lkpd', i++), type: 'list', title: 'Pertanyaan Panduan', items: Array.isArray(ws.pertanyaan_panduan) ? ws.pertanyaan_panduan : [] },
    { id: makeBlockId('lkpd', i++), type: 'heading', title: 'Kesimpulan & Refleksi Siswa' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.kesimpulan ?? '' },
    { id: makeBlockId('lkpd', i++), type: 'paragraph', text: ws.refleksi_siswa ?? '' },
  ];
}

export function materialToBlocks(mat: Omit<TeachingMaterial, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const latihanSoal = Array.isArray(mat.latihan_soal) ? mat.latihan_soal : [];
  return [
    { id: makeBlockId('mat', i++), type: 'heading', title: 'Ringkasan Materi' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.ringkasan_materi ?? '' },
    { id: makeBlockId('mat', i++), type: 'heading', title: 'Penjelasan Konsep' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.penjelasan_konsep ?? '' },
    { id: makeBlockId('mat', i++), type: 'heading', title: 'Contoh Penerapan Nyata' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.contoh_penerapan ?? '' },
    { id: makeBlockId('mat', i++), type: 'heading', title: 'Aktivitas Belajar Siswa' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.aktivitas_belajar ?? '' },
    ...(latihanSoal.length > 0
      ? [
          {
            id: makeBlockId('mat', i++),
            type: 'table' as const,
            title: 'Latihan Pemahaman',
            headers: ['No', 'Soal', 'Petunjuk Jawaban'],
            rows: latihanSoal.map((l, idx) => [String(idx + 1), l?.soal ?? '', l?.petunjuk_jawaban ?? '']),
          },
        ]
      : []),
    { id: makeBlockId('mat', i++), type: 'heading', title: 'Rangkuman & Refleksi' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.rangkuman ?? '' },
    { id: makeBlockId('mat', i++), type: 'paragraph', text: mat.refleksi ?? '' },
  ];
}

export function journalToBlocks(j: Omit<TeacherJournal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): DocumentBlock[] {
  let i = 0;
  const entries = Array.isArray(j.entries) ? j.entries : [];
  return [
    {
      id: makeBlockId('jrn', i++),
      type: 'table',
      title: 'Informasi Administrasi',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Jenis Administrasi', j.jenis_administrasi ?? 'Administrasi Guru'],
        ['Tanggal', j.tanggal || '—'],
      ],
    },
    { id: makeBlockId('jrn', i++), type: 'heading', title: 'Rincian Data Administrasi' },
    {
      id: makeBlockId('jrn', i++),
      type: 'table',
      headers: ['Topik / Aspek', 'Waktu / Kode', 'Uraian', 'Status / Nilai', 'Catatan'],
      rows: entries.map((r) => [
        r?.kolom_utama ?? '',
        r?.waktu_atau_kode ?? '',
        r?.uraian ?? '',
        r?.status_atau_nilai ?? '',
        r?.catatan ?? '',
      ]),
    },
    { id: makeBlockId('jrn', i++), type: 'heading', title: 'Catatan Naratif & Rekomendasi Tindak Lanjut' },
    { id: makeBlockId('jrn', i++), type: 'paragraph', text: j.catatan_naratif ?? '' },
    { id: makeBlockId('jrn', i++), type: 'paragraph', text: j.rekomendasi_tindak_lanjut ?? '' },
  ];
}

export function studentReportToBlocks(
  report: Omit<StudentReport, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  metaNames?: { className?: string; subjectName?: string; academicYearName?: string }
): DocumentBlock[] {
  let i = 0;
  const students = Array.isArray(report.students) ? report.students : [];
  const total = students.length;
  const tuntasCount = students.filter((s) => s.status_kktp === 'Tuntas').length;
  const avg =
    total > 0
      ? (students.reduce((acc, s) => acc + (Number(s.nilai_akhir) || 0), 0) / total).toFixed(1)
      : '0';
  const jumlahBab = Math.min(Math.max(1, Number(report.jumlah_bab) || 4), 15);
  const bobotSumatif = Number(report.bobot_sumatif ?? 50);
  const bobotSas = Number(report.bobot_sas ?? 50);
  const babIndices = Array.from({ length: jumlahBab }, (_, idx) => idx + 1);

  return [
    {
      id: makeBlockId('rep', i++),
      type: 'table',
      title: 'Identitas & Ringkasan Ketuntasan Kelas',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Mata Pelajaran', metaNames?.subjectName || '—'],
        ['Kelas / Fase', `${metaNames?.className || `Fase ${report.fase}`} (Fase ${report.fase})`],
        ['Semester / Tahun Pelajaran', `${report.semester}${metaNames?.academicYearName ? ` · ${metaNames.academicYearName}` : ''}`],
        ['KKM / KKTP Acuan', String(report.kkm ?? 75)],
        ['Jumlah BAB Sumatif', `${jumlahBab} BAB`],
        ['Bobot Penilaian', `Sumatif ${bobotSumatif}% · SAS ${bobotSas}%`],
        ['Rekap Ketuntasan', `${tuntasCount} dari ${total} siswa Tuntas · Rata-rata Nilai Akhir: ${avg}`],
      ],
    },
    { id: makeBlockId('rep', i++), type: 'heading', title: 'Daftar Nilai & Deskripsi Capaian Siswa' },
    {
      id: makeBlockId('rep', i++),
      type: 'table',
      headers: [
        'No',
        'NISN',
        'Nama Siswa',
        ...babIndices.map((n) => `Sumatif BAB ${n}`),
        'Rata2 Sumatif',
        'Nilai SAS',
        'Nilai Akhir',
        'Predikat',
        'Status',
        'Deskripsi Capaian & Catatan Guru',
      ],
      rows: students.map((s, idx) => [
        String(idx + 1),
        s?.nisn || '—',
        s?.nama_siswa ?? '',
        ...babIndices.map((n) => {
          const val = s?.sumatif_bab?.[`BAB ${n}`] ?? s?.sumatif_bab?.[String(n)];
          return typeof val === 'number' && Number.isFinite(val) ? String(val) : '—';
        }),
        String(s?.nilai_sumatif ?? 0),
        typeof s?.nilai_sas === 'number' && Number.isFinite(s.nilai_sas) ? String(s.nilai_sas) : '0',
        String(s?.nilai_akhir ?? 0),
        `${s?.predikat ?? 'C'} (${s?.nilai_sikap || 'Baik'})`,
        s?.status_kktp ?? 'Belum Tuntas',
        [s?.deskripsi_capaian, s?.catatan_guru ? `Catatan: ${s.catatan_guru}` : '']
          .filter(Boolean)
          .join('\n'),
      ]),
    },
    { id: makeBlockId('rep', i++), type: 'heading', title: 'Catatan Umum & Analisis Guru' },
    { id: makeBlockId('rep', i++), type: 'paragraph', text: report.catatan_kelas || '—' },
  ];
}

export interface FormativeTpRefItem {
  kode_tp: string;
  tujuan: string;
}

function getFormativePredikat(score: number, kkm: number): string {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= kkm) return 'C';
  return 'D';
}

export function formativeReportToBlocks(
  report: Omit<StudentReport, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  metaNames?: { className?: string; subjectName?: string; academicYearName?: string },
  tpItems: FormativeTpRefItem[] = [],
  selectedTpCode?: string | null
): DocumentBlock[] {
  let i = 0;
  const students = Array.isArray(report.students) ? report.students : [];
  const kkm = Number(report.kkm) || 75;
  const targetTp = selectedTpCode && selectedTpCode !== 'ALL'
    ? tpItems.find((tp) => tp.kode_tp === selectedTpCode) || {
        kode_tp: selectedTpCode,
        tujuan: '',
      }
    : null;

  if (targetTp) {
    const scoredValues = students
      .map((s) => s.tp_scores?.[targetTp.kode_tp])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const avgTp =
      scoredValues.length > 0
        ? (scoredValues.reduce((a, b) => a + b, 0) / scoredValues.length).toFixed(1)
        : '0';
    const maxTp = scoredValues.length > 0 ? Math.max(...scoredValues) : 0;
    const minTp = scoredValues.length > 0 ? Math.min(...scoredValues) : 0;
    const tuntasTp = scoredValues.filter((v) => v >= kkm).length;

    return [
      {
        id: makeBlockId('fmt', i++),
        type: 'table',
        title: `Identitas Asesmen Formatif — ${targetTp.kode_tp}`,
        headers: ['Komponen', 'Keterangan'],
        rows: [
          ['Mata Pelajaran', metaNames?.subjectName || '—'],
          ['Kelas / Fase', `${metaNames?.className || `Fase ${report.fase}`} (Fase ${report.fase})`],
          [
            'Semester / Tahun Pelajaran',
            `${report.semester}${metaNames?.academicYearName ? ` · ${metaNames.academicYearName}` : ''}`,
          ],
          ['Kode TP', targetTp.kode_tp],
          ['Tujuan Pembelajaran', targetTp.tujuan || '—'],
          ['KKM / KKTP Acuan', String(kkm)],
          [
            'Rekap Capaian TP',
            `${tuntasTp} dari ${students.length} siswa Tuntas · Rata-rata: ${avgTp} · Tertinggi/Terendah: ${maxTp}/${minTp}`,
          ],
        ],
      },
      {
        id: makeBlockId('fmt', i++),
        type: 'heading',
        title: `Daftar Nilai Asesmen Formatif (${targetTp.kode_tp})`,
      },
      {
        id: makeBlockId('fmt', i++),
        type: 'table',
        headers: [
          'No',
          'NISN',
          'Nama Siswa',
          `Nilai ${targetTp.kode_tp}`,
          'Predikat',
          'Status KKM/KKTP',
          'Umpan Balik & Catatan Guru',
        ],
        rows: students.map((s, idx) => {
          const rawScore = s.tp_scores?.[targetTp.kode_tp];
          const hasScore = typeof rawScore === 'number' && Number.isFinite(rawScore);
          const scoreVal = hasScore ? rawScore : null;
          const pred = scoreVal !== null ? getFormativePredikat(scoreVal, kkm) : '—';
          const status =
            scoreVal !== null ? (scoreVal >= kkm ? 'Tuntas' : 'Perlu Bimbingan') : 'Belum Dinilai';
          return [
            String(idx + 1),
            s?.nisn || '—',
            s?.nama_siswa ?? '',
            scoreVal !== null ? String(scoreVal) : '—',
            pred,
            status,
            [s?.deskripsi_capaian, s?.catatan_guru ? `Catatan: ${s.catatan_guru}` : '']
              .filter(Boolean)
              .join('\n') || '—',
          ];
        }),
      },
      { id: makeBlockId('fmt', i++), type: 'heading', title: 'Catatan Umum & Analisis Guru' },
      { id: makeBlockId('fmt', i++), type: 'paragraph', text: report.catatan_kelas || '—' },
    ];
  }

  // Seluruh TP mode
  const avgFormatif =
    students.length > 0
      ? (
          students.reduce((acc, s) => acc + (Number(s?.nilai_formatif) || 0), 0) / students.length
        ).toFixed(1)
      : '0';
  const tuntasFormatif = students.filter((s) => (Number(s?.nilai_formatif) || 0) >= kkm).length;

  const blocks: DocumentBlock[] = [
    {
      id: makeBlockId('fmt', i++),
      type: 'table',
      title: 'Identitas & Ringkasan Asesmen Formatif Seluruh TP',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Mata Pelajaran', metaNames?.subjectName || '—'],
        ['Kelas / Fase', `${metaNames?.className || `Fase ${report.fase}`} (Fase ${report.fase})`],
        [
          'Semester / Tahun Pelajaran',
          `${report.semester}${metaNames?.academicYearName ? ` · ${metaNames.academicYearName}` : ''}`,
        ],
        ['KKM / KKTP Acuan', String(kkm)],
        ['Cakupan TP', tpItems.length > 0 ? `Seluruh TP (${tpItems.length} Tujuan Pembelajaran)` : 'Formatif Umum'],
        [
          'Rekap Ketuntasan Formatif',
          `${tuntasFormatif} dari ${students.length} siswa Tuntas · Rata-rata Formatif: ${avgFormatif}`,
        ],
      ],
    },
  ];

  if (tpItems.length > 0) {
    blocks.push(
      { id: makeBlockId('fmt', i++), type: 'heading', title: 'Daftar Tujuan Pembelajaran (TP) Acuan' },
      {
        id: makeBlockId('fmt', i++),
        type: 'table',
        headers: ['Kode TP', 'Rumusan Tujuan Pembelajaran'],
        rows: tpItems.map((tp) => [tp.kode_tp, tp.tujuan || '—']),
      }
    );
  }

  blocks.push(
    {
      id: makeBlockId('fmt', i++),
      type: 'heading',
      title: 'Daftar Nilai Asesmen Formatif Per TP',
    },
    {
      id: makeBlockId('fmt', i++),
      type: 'table',
      headers: [
        'No',
        'NISN',
        'Nama Siswa',
        ...(tpItems.length > 0 ? tpItems.map((tp) => tp.kode_tp) : ['Nilai Formatif']),
        ...(tpItems.length > 0 ? ['Rata-rata Formatif'] : []),
        'Predikat',
        'Status KKM/KKTP',
        'Deskripsi & Catatan Guru',
      ],
      rows: students.map((s, idx) => {
        const fScore = Number(s?.nilai_formatif) || 0;
        const pred = getFormativePredikat(fScore, kkm);
        const status = fScore >= kkm ? 'Tuntas' : 'Perlu Bimbingan';
        const tpCells =
          tpItems.length > 0
            ? tpItems.map((tp) => {
                const v = s?.tp_scores?.[tp.kode_tp];
                return typeof v === 'number' && Number.isFinite(v) ? String(v) : '—';
              })
            : [String(fScore)];
        return [
          String(idx + 1),
          s?.nisn || '—',
          s?.nama_siswa ?? '',
          ...tpCells,
          ...(tpItems.length > 0 ? [String(fScore)] : []),
          pred,
          status,
          [s?.deskripsi_capaian, s?.catatan_guru ? `Catatan: ${s.catatan_guru}` : '']
            .filter(Boolean)
            .join('\n') || '—',
        ];
      }),
    },
    { id: makeBlockId('fmt', i++), type: 'heading', title: 'Catatan Umum & Analisis Guru' },
    { id: makeBlockId('fmt', i++), type: 'paragraph', text: report.catatan_kelas || '—' }
  );

  return blocks;
}

export function attendanceSessionToBlocks(
  session: Omit<StudentAttendanceSession, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  metaNames?: { className?: string; subjectName?: string; academicYearName?: string; teacherName?: string }
): DocumentBlock[] {
  let i = 0;
  const rows = Array.isArray(session.records) ? session.records : [];
  const total = rows.length;
  const hadirPct =
    total > 0
      ? Math.round(((session.total_hadir + session.total_terlambat) / total) * 100)
      : 0;

  return [
    {
      id: makeBlockId('abs', i++),
      type: 'table',
      title: 'Informasi Sesi Presensi Siswa',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Tanggal', session.tanggal || '—'],
        ['Jenis Presensi', session.jenis_presensi === 'Mata Pelajaran' ? `Per Mata Pelajaran (${metaNames?.subjectName || 'Mapel MI'})` : 'Presensi Harian Kelas'],
        ['Kelas / Rombel', metaNames?.className || '—'],
        ['Semester / Tahun Pelajaran', `${session.semester}${metaNames?.academicYearName ? ` · ${metaNames.academicYearName}` : ''}`],
        ['Guru / Wali Kelas', metaNames?.teacherName || '—'],
        ...(session.pertemuan_ke ? [['Pertemuan ke-', String(session.pertemuan_ke)]] : []),
        ...(session.materi_pembelajaran ? [['Materi Pembelajaran', session.materi_pembelajaran]] : []),
        [
          'Rekap Kehadiran',
          `Hadir: ${session.total_hadir} · Terlambat: ${session.total_terlambat} · Sakit: ${session.total_sakit} · Izin: ${session.total_izin} · Alpa: ${session.total_alpa} (${hadirPct}% hadir)`,
        ],
      ],
    },
    { id: makeBlockId('abs', i++), type: 'heading', title: 'Daftar Kehadiran Peserta Didik' },
    {
      id: makeBlockId('abs', i++),
      type: 'table',
      headers: ['No', 'NIS / NISN', 'Nama Siswa', 'L/P', 'Status', 'Jam Masuk', 'Keterangan'],
      rows: rows.map((r, idx) => [
        String(idx + 1),
        r.nis || r.nisn || '—',
        r.nama_siswa,
        r.jenis_kelamin,
        r.status,
        r.waktu_masuk || '—',
        r.keterangan || '—',
      ]),
    },
    ...(session.catatan_sesi
      ? [
          { id: makeBlockId('abs', i++), type: 'heading' as const, title: 'Catatan Guru / Wali Kelas' },
          { id: makeBlockId('abs', i++), type: 'paragraph' as const, text: session.catatan_sesi },
        ]
      : []),
  ];
}
