import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLearningContext } from '../../hooks/useLearningContext';
import { useToast } from '../../hooks/useToast';
import { settingsService } from '../../services/settingsService';
import type {
  DocumentBlock,
  KopDokumenConfig,
  PaperSize,
  TemplateDesignStyle,
} from '../../types/database';
import type { AttendanceCardExportItem } from '../../utils/barcodeAttendance';
import type { KaldikCalendarExportData } from '../../utils/academicCalendarGrid';
import { blocksToHtml } from '../../utils/documentBlocks';
import { downloadDocxFile } from '../../utils/exportDocx';
import { downloadPdfFile } from '../../utils/exportPdf';
import { dedupeClassText } from '../../utils/format';
import { resolveImageUrlToPngDataUrl } from '../../utils/imageUpload';
import {
  buildKopSuratHtml,
  DEFAULT_KOP_CONFIG,
  normalizeKopConfig,
} from '../../utils/kopDokumen';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

export interface PrintSection {
  heading?: string;
  bodyHtml?: string;
}

interface PrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  periodLabel?: string;
  htmlBody?: string;
  blocks?: DocumentBlock[];
  attendanceCards?: AttendanceCardExportItem[];
  kaldikExport?: KaldikCalendarExportData;
  defaultIncludeKop?: boolean;
  defaultDesignStyle?: TemplateDesignStyle;
}

export function escapeHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdownSafe(escapedText: string): string {
  return escapedText.replace(/\*\*([^*\n]{1,200}?)\*\*/g, '<strong>$1</strong>');
}

export function nl2brHtml(text: string | null | undefined): string {
  if (!text || !text.trim()) return '<p>—</p>';
  return escapeHtml(text)
    .split('\n')
    .map((rawLine) => {
      const trimmed = rawLine.trim();
      if (!trimmed) return '<div style="height:5px;"></div>';
      const cleaned = formatInlineMarkdownSafe(trimmed);
      if (/^[-*•]\s+/.test(trimmed)) {
        const body = formatInlineMarkdownSafe(trimmed.replace(/^[-*•]\s+/, ''));
        return `<p style="margin: 0 0 4px 0; padding-left: 14px; text-indent: -10px;">• ${body}</p>`;
      }
      return `<p style="margin: 0 0 6px 0;">${cleaned}</p>`;
    })
    .join('');
}

const PREVIEW_THEMES: Record<
  TemplateDesignStyle,
  { font: string; accent: string; thBg: string; thColor: string; kopBorder: string }
> = {
  Formal: {
    font: '"Times New Roman", Georgia, serif',
    accent: '#0f172a',
    thBg: '#f1f5f9',
    thColor: '#0f172a',
    kopBorder: '3px double #0f172a',
  },
  Minimalis: {
    font: '"Plus Jakarta Sans", Arial, sans-serif',
    accent: '#1e293b',
    thBg: '#f8fafc',
    thColor: '#1e293b',
    kopBorder: '1px solid #cbd5e1',
  },
  Modern: {
    font: '"Plus Jakarta Sans", Arial, sans-serif',
    accent: '#0f766e',
    thBg: '#ecfeff',
    thColor: '#134e4a',
    kopBorder: '2px solid #0f766e',
  },
  Madrasah: {
    font: '"Times New Roman", Georgia, serif',
    accent: '#0f764a',
    thBg: '#ecfdf5',
    thColor: '#064e3b',
    kopBorder: '3px double #0f764a',
  },
};

export function PrintPreviewModal({
  open,
  onClose,
  title,
  subtitle,
  periodLabel,
  htmlBody,
  blocks,
  attendanceCards,
  kaldikExport,
  defaultIncludeKop,
  defaultDesignStyle,
}: PrintPreviewModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { madrasahs, teachers, years, draftContext } = useLearningContext();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [paperSize, setPaperSize] = useState<PaperSize>('A4');
  const [includeKop, setIncludeKop] = useState(
    defaultIncludeKop !== undefined ? defaultIncludeKop : true
  );
  const [designStyle, setDesignStyle] = useState<TemplateDesignStyle>(
    defaultDesignStyle || 'Madrasah'
  );
  const [kopConfig, setKopConfig] = useState<KopDokumenConfig>(DEFAULT_KOP_CONFIG);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    if (defaultIncludeKop !== undefined) {
      setIncludeKop(defaultIncludeKop);
    }
    settingsService
      .getOrCreate(user.uid)
      .then((s) => {
        setPaperSize(s.ukuran_kertas || 'A4');
        if (defaultIncludeKop === undefined) {
          setIncludeKop(s.kop_surat_otomatis !== false);
        }
        setKopConfig(normalizeKopConfig(s.kop_config));
        setDesignStyle(defaultDesignStyle || s.default_template_style || 'Madrasah');
      })
      .catch(() => {
        if (defaultDesignStyle) setDesignStyle(defaultDesignStyle);
      });
  }, [open, user, defaultDesignStyle, defaultIncludeKop]);

  const activeMadrasah =
    madrasahs.find((m) => m.id === draftContext.madrasah_id) ?? madrasahs[0];
  const activeTeacher =
    teachers.find((t) => t.id === draftContext.teacher_id) ??
    teachers.find((t) => t.is_primary) ??
    teachers[0];
  const activeYear =
    years.find((y) => y.id === draftContext.academic_year_id) ??
    years.find((y) => y.is_active) ??
    years[0];

  const resolvedHtmlBody = useMemo(() => {
    if (blocks && blocks.length > 0) {
      return blocksToHtml(blocks, designStyle);
    }
    return dedupeClassText(htmlBody || '<p>Belum ada konten dokumen.</p>');
  }, [blocks, htmlBody, designStyle]);

  const theme = PREVIEW_THEMES[designStyle];

  const kopHtml =
    includeKop && activeMadrasah
      ? buildKopSuratHtml({
          madrasah: activeMadrasah,
          kopConfig,
          accentColor: theme.accent,
        })
      : '';

  const kepalaIdText = activeMadrasah?.nip_kepala_madrasah?.trim()
    ? `NIP. ${activeMadrasah.nip_kepala_madrasah.trim()}`
    : 'NIP. -';
  const teacherIdText = activeTeacher?.nip?.trim()
    ? `NIP. ${activeTeacher.nip.trim()}`
    : activeTeacher?.nuptk?.trim()
    ? `NUPTK. ${activeTeacher.nuptk.trim()}`
    : 'NIP. -';
  const teacherRoleText = activeTeacher?.jabatan?.trim() || 'Guru Kelas / Mata Pelajaran';

  const signatureHtml =
    includeKop && (activeMadrasah || activeTeacher)
      ? `
      <div class="ttd-grid">
        <div class="ttd-box">
          <div>Mengetahui,</div>
          <div>Kepala Madrasah</div>
          <div class="ttd-space"></div>
          <div class="ttd-name">${escapeHtml(
            activeMadrasah?.nama_kepala_madrasah || '........................................'
          )}</div>
          <div class="ttd-nip">${escapeHtml(kepalaIdText)}</div>
        </div>
        <div class="ttd-box">
          <div>${escapeHtml(activeMadrasah?.kabupaten_kota || 'Madrasah')}, ${new Date().toLocaleDateString(
            'id-ID',
            {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            }
          )}</div>
          <div>${escapeHtml(teacherRoleText)}</div>
          <div class="ttd-space"></div>
          <div class="ttd-name">${escapeHtml(
            activeTeacher?.nama_lengkap || '........................................'
          )}</div>
          <div class="ttd-nip">${escapeHtml(teacherIdText)}</div>
        </div>
      </div>
    `
      : '';

  const pageCssSize =
    paperSize === 'F4' ? '215mm 330mm' : paperSize === 'Letter' ? 'letter' : 'A4';

  const fullDocumentHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: ${pageCssSize}; margin: 18mm 18mm 18mm 18mm; }
    * { box-sizing: border-box; }
    body {
      font-family: ${theme.font};
      font-size: 11pt;
      line-height: 1.5;
      color: #0f172a;
      margin: 0;
      padding: 20px 26px;
      background: #ffffff;
    }
    .kop-surat {
      text-align: center;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }
    .kop-grid {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .kop-logo-slot {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .kop-center { flex: 1; min-width: 0; text-align: center; }
    .kop-top-1 { font-size: 9.5pt; font-weight: 700; letter-spacing: 0.4px; color: #1e293b; }
    .kop-top-2 { font-size: 10pt; font-weight: 700; letter-spacing: 0.3px; color: #1e293b; }
    .kop-title { font-size: 14pt; font-weight: 700; letter-spacing: 0.4px; color: ${theme.accent}; margin-top: 1px; }
    .kop-subtitle-line { font-size: 9.5pt; font-weight: 700; color: #334155; margin-top: 1px; }
    .kop-sub { font-size: 9.5pt; font-weight: 600; margin-top: 2px; }
    .kop-addr { font-size: 9pt; color: #334155; }
    .doc-header {
      text-align: center;
      margin-bottom: 16px;
    }
    .doc-header h1 { font-size: 13pt; margin: 0 0 4px 0; text-transform: uppercase; }
    .doc-header .doc-sub { font-size: 10pt; color: #475569; }
    h2 {
      font-size: 11.5pt;
      color: ${theme.accent};
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 3px;
      margin: 16px 0 8px 0;
    }
    h3 { font-size: 10.5pt; margin: 10px 0 4px 0; color: #0f172a; }
    p { margin: 0 0 6px 0; }
    ul, ol { margin: 4px 0 8px 0; padding-left: 20px; }
    li { margin-bottom: 3px; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 14px 0;
      font-size: 10pt;
      page-break-inside: auto;
    }
    tr { page-break-inside: avoid; page-break-after: auto; }
    thead { display: table-header-group; }
    th, td {
      border: 1px solid #475569;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background-color: ${theme.thBg};
      font-weight: 700;
      color: ${theme.thColor};
    }
    .meta-table td { border-color: #cbd5e1; padding: 4px 8px; }
    .summary-row td { background-color: ${theme.thBg}; font-weight: 700; color: ${theme.thColor}; }
    .kaldik-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin: 8px 0 14px 0;
    }
    .kaldik-month-card {
      border: 1px solid #94a3b8;
      border-radius: 4px;
      padding: 6px 8px;
      background: #ffffff;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .kaldik-month-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 9.5pt;
      font-weight: 700;
      color: ${theme.accent};
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 3px;
      margin: 0 0 5px 0;
    }
    .kaldik-month-sem {
      font-size: 8pt;
      font-weight: 600;
      color: #475569;
    }
    .kaldik-cal-table {
      width: 100%;
      border-collapse: collapse;
      margin: 0 0 5px 0;
      table-layout: fixed;
    }
    .kaldik-cal-table th,
    .kaldik-cal-table td {
      border: 1px solid #cbd5e1;
      padding: 2.5px 2px;
      text-align: center;
      vertical-align: middle;
    }
    .kaldik-month-stats {
      font-size: 7.8pt;
      color: #334155;
      border-top: 1px solid #e2e8f0;
      padding-top: 3px;
      margin-bottom: 3px;
    }
    .kaldik-month-notes {
      margin: 0;
      padding-left: 0;
      list-style: none;
      font-size: 7.6pt;
      line-height: 1.35;
    }
    .kaldik-month-empty {
      margin: 0;
      font-size: 7.6pt;
      color: #64748b;
    }
    .page-break { page-break-before: always; break-before: page; }
    .ttd-grid {
      display: flex;
      justify-content: space-between;
      margin-top: 32px;
      page-break-inside: avoid;
      gap: 24px;
    }
    .ttd-box { width: 44%; font-size: 10.5pt; }
    .ttd-space { height: 58px; }
    .ttd-name { font-weight: 700; text-decoration: underline; }
    .ttd-nip { font-size: 9.5pt; color: #334155; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  ${kopHtml}
  <div class="doc-header">
    <h1>${escapeHtml(dedupeClassText(title))}</h1>
    ${
      subtitle || periodLabel || activeYear
        ? `<div class="doc-sub">${escapeHtml(
            dedupeClassText(
              [
                subtitle,
                periodLabel ??
                  (activeYear
                    ? `Tahun Pelajaran ${activeYear.tahun_pelajaran} (${activeYear.semester})`
                    : ''),
              ]
                .filter(Boolean)
                .join(' · ')
            )
          )}</div>`
        : ''
    }
  </div>
  ${resolvedHtmlBody}
  ${signatureHtml}
</body>
</html>`;

  const handlePrint = () => {
    const frame = iframeRef.current;
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  };

  const handleDownloadDocx = async () => {
    setExportingDocx(true);
    try {
      await downloadDocxFile({
        title,
        subtitle,
        periodLabel,
        blocks,
        htmlBody: resolvedHtmlBody,
        attendanceCards,
        kaldikExport,
        madrasah: activeMadrasah,
        teacher: activeTeacher,
        academicYear: activeYear,
        includeKop,
        paperSize,
        designStyle,
        kopConfig,
      });
      showToast({
        variant: 'success',
        title: 'File Word (.docx) berhasil diunduh',
        description: `Format ${designStyle} · Kertas ${paperSize}`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengekspor Word (.docx)',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat berkas DOCX.',
      });
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      const [logoLeftDataUrl, logoRightDataUrl] =
        includeKop && activeMadrasah
          ? await Promise.all([
              kopConfig.tampilkan_logo_kiri && activeMadrasah.logo_url
                ? resolveImageUrlToPngDataUrl(activeMadrasah.logo_url)
                : Promise.resolve(null),
              kopConfig.tampilkan_logo_kanan && activeMadrasah.logo_kanan_url
                ? resolveImageUrlToPngDataUrl(activeMadrasah.logo_kanan_url)
                : Promise.resolve(null),
            ])
          : [null, null];

      downloadPdfFile({
        title,
        subtitle,
        periodLabel,
        blocks,
        htmlBody: resolvedHtmlBody,
        attendanceCards,
        kaldikExport,
        madrasah: activeMadrasah,
        teacher: activeTeacher,
        academicYear: activeYear,
        includeKop,
        paperSize,
        designStyle,
        kopConfig,
        logoLeftDataUrl,
        logoRightDataUrl,
      });
      showToast({
        variant: 'success',
        title: 'File PDF berhasil diunduh',
        description: `Format ${designStyle} · Kertas ${paperSize}`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengekspor PDF',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan saat membuat berkas PDF.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Pratinjau & Ekspor — ${title}`} maxWidthClass="max-w-5xl">
      <div className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={includeKop}
                onChange={(e) => setIncludeKop(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[#0f764a] focus:ring-[#0f764a]"
              />
              <span>Kop Surat &amp; Tanda Tangan</span>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Desain:</span>
              <select
                aria-label="Pilih gaya desain template"
                value={designStyle}
                onChange={(e) => setDesignStyle(e.target.value as TemplateDesignStyle)}
                className="rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
              >
                <option value="Madrasah">Madrasah</option>
                <option value="Formal">Formal</option>
                <option value="Minimalis">Minimalis</option>
                <option value="Modern">Modern</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Kertas:</span>
              <select
                aria-label="Pilih ukuran kertas"
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as PaperSize)}
                className="rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
              >
                <option value="A4">A4</option>
                <option value="F4">F4</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              loading={exportingDocx}
              onClick={handleDownloadDocx}
              icon={<FileText className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Unduh Word (.docx)
            </Button>
            <Button
              size="sm"
              variant="gold"
              loading={exportingPdf}
              onClick={handleDownloadPdf}
              icon={<Download className="h-3.5 w-3.5" />}
            >
              Unduh PDF (.pdf)
            </Button>
            <Button
              size="sm"
              onClick={handlePrint}
              icon={<Printer className="h-3.5 w-3.5" />}
            >
              Cetak
            </Button>
          </div>
        </div>

        <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-200/70 dark:bg-slate-950 p-3">
          <iframe
            ref={iframeRef}
            title={`Pratinjau ${title}`}
            srcDoc={fullDocumentHtml}
            className="w-full h-[64vh] rounded bg-white shadow-sm"
          />
        </div>
      </div>
    </Modal>
  );
}
