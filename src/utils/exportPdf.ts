import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { PaperSize, TemplateDesignStyle } from '../types/database';
import {
  dataUrlToUint8Array,
  getPngDimensions,
  triggerBlobDownload,
  type AttendanceCardExportItem,
} from './barcodeAttendance';
import {
  buildCalendarMonthGrids,
  getPrintCellColors,
  hexToRgbTuple,
  KALDIK_LEGEND_ENTRIES,
  KALDIK_WEEKDAY_LABELS,
  normalizeAgendaCategory,
  type CalendarMonthGrid,
} from './academicCalendarGrid';
import { htmlToDocumentBlocks } from './documentBlocks';
import type { ExportDocumentInput } from './exportDocx';
import { dedupeClassText } from './format';
import {
  buildKopAddressLine,
  buildKopContactLine,
  buildKopIdentityLine,
  getKopLogoMm,
  normalizeKopConfig,
} from './kopDokumen';

function resolveSyncPdfImage(
  raw: string | null | undefined
): { dataUrl: string; format: 'PNG' | 'JPEG' } | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return { dataUrl: trimmed, format: 'PNG' };
  }
  if (/^data:image\/(jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return { dataUrl: trimmed, format: 'JPEG' };
  }
  return null;
}

interface PdfTheme {
  font: 'times' | 'helvetica';
  accentRgb: [number, number, number];
  headBgRgb: [number, number, number];
  headTextRgb: [number, number, number];
  borderRgb: [number, number, number];
}

const PDF_THEMES: Record<TemplateDesignStyle, PdfTheme> = {
  Formal: {
    font: 'times',
    accentRgb: [15, 23, 42],
    headBgRgb: [241, 245, 249],
    headTextRgb: [15, 23, 42],
    borderRgb: [71, 85, 105],
  },
  Minimalis: {
    font: 'helvetica',
    accentRgb: [30, 41, 59],
    headBgRgb: [248, 250, 252],
    headTextRgb: [30, 41, 59],
    borderRgb: [203, 213, 225],
  },
  Modern: {
    font: 'helvetica',
    accentRgb: [15, 118, 110],
    headBgRgb: [236, 254, 255],
    headTextRgb: [19, 78, 74],
    borderRgb: [148, 163, 184],
  },
  Madrasah: {
    font: 'times',
    accentRgb: [15, 118, 74],
    headBgRgb: [236, 253, 245],
    headTextRgb: [6, 78, 59],
    borderRgb: [100, 116, 139],
  },
};

function getPdfFormat(paperSize: PaperSize = 'A4'): string | [number, number] {
  if (paperSize === 'F4') return [215, 330];
  if (paperSize === 'Letter') return 'letter';
  return 'a4';
}

export function buildPdfDocument(input: ExportDocumentInput): jsPDF {
  const style: TemplateDesignStyle = input.designStyle || 'Madrasah';
  const theme = PDF_THEMES[style];
  const includeKop = input.includeKop !== false;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: getPdfFormat(input.paperSize || 'A4'),
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 18;
  const marginTop = 20;
  const marginBottom = 18;
  const contentWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      doc.addPage();
      y = marginTop;
    }
  };

  // 1. Kop Surat Madrasah (Logo Kiri, Teks Instansi, Logo Kanan)
  if (includeKop && input.madrasah) {
    const m = input.madrasah;
    const cfg = normalizeKopConfig(input.kopConfig);
    const logoMm = getKopLogoMm(cfg.ukuran_logo);

    const leftImg = cfg.tampilkan_logo_kiri
      ? resolveSyncPdfImage(input.logoLeftDataUrl ?? m.logo_url)
      : null;
    const rightImg = cfg.tampilkan_logo_kanan
      ? resolveSyncPdfImage(input.logoRightDataUrl ?? m.logo_kanan_url)
      : null;
    const hasLogos = Boolean(leftImg || rightImg);
    const sideReserve = hasLogos ? logoMm + 4 : 0;
    const kopTextWidth = Math.max(60, contentWidth - sideReserve * 2);

    const startY = y;

    if (cfg.baris_atas_1) {
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(30, 41, 59);
      const top1Lines = doc.splitTextToSize(cfg.baris_atas_1.toUpperCase(), kopTextWidth);
      doc.text(top1Lines, pageWidth / 2, y, { align: 'center' });
      y += top1Lines.length * 4.2;
    }

    if (cfg.baris_atas_2) {
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      const top2Lines = doc.splitTextToSize(cfg.baris_atas_2.toUpperCase(), kopTextWidth);
      doc.text(top2Lines, pageWidth / 2, y, { align: 'center' });
      y += top2Lines.length * 4.3;
    }

    doc.setFont(theme.font, 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...theme.accentRgb);
    const titleLines = doc.splitTextToSize(
      (m.nama_madrasah || 'MADRASAH IBTIDAIYAH').toUpperCase(),
      kopTextWidth
    );
    doc.text(titleLines, pageWidth / 2, y, { align: 'center' });
    y += titleLines.length * 5.2;

    if (cfg.sub_judul) {
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      const subTitleLines = doc.splitTextToSize(cfg.sub_judul, kopTextWidth);
      doc.text(subTitleLines, pageWidth / 2, y, { align: 'center' });
      y += subTitleLines.length * 4;
    }

    const idLine = cfg.tampilkan_nsm_npsn ? buildKopIdentityLine(m) : '';
    if (idLine) {
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(9);
      doc.setTextColor(30, 41, 59);
      doc.text(idLine, pageWidth / 2, y, { align: 'center' });
      y += 4;
    }

    const addrLine = buildKopAddressLine(m);
    if (addrLine) {
      doc.setFont(theme.font, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const addrLines = doc.splitTextToSize(addrLine, kopTextWidth);
      doc.text(addrLines, pageWidth / 2, y, { align: 'center' });
      y += addrLines.length * 3.8;
    }

    const contactLine = cfg.tampilkan_kontak ? buildKopContactLine(m) : '';
    if (contactLine) {
      doc.setFont(theme.font, 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const contactLines = doc.splitTextToSize(contactLine, kopTextWidth);
      doc.text(contactLines, pageWidth / 2, y, { align: 'center' });
      y += contactLines.length * 3.8;
    }

    const textBlockHeight = Math.max(0, y - startY);
    const imgY = Math.max(marginTop - 3, startY - 3 + Math.max(0, (textBlockHeight - logoMm) / 2));

    if (leftImg) {
      try {
        doc.addImage(leftImg.dataUrl, leftImg.format, marginX, imgY, logoMm, logoMm);
      } catch {
        // skip unreadable image
      }
    }
    if (rightImg) {
      try {
        doc.addImage(
          rightImg.dataUrl,
          rightImg.format,
          pageWidth - marginX - logoMm,
          imgY,
          logoMm,
          logoMm
        );
      } catch {
        // skip unreadable image
      }
    }

    y = Math.max(y, hasLogos ? imgY + logoMm + 1 : y) + 1.5;
    doc.setDrawColor(...theme.accentRgb);
    if (cfg.gaya_garis === 'tunggal') {
      doc.setLineWidth(0.4);
      doc.line(marginX, y, pageWidth - marginX, y);
    } else if (cfg.gaya_garis === 'tebal') {
      doc.setLineWidth(1.0);
      doc.line(marginX, y, pageWidth - marginX, y);
    } else {
      doc.setLineWidth(0.8);
      doc.line(marginX, y, pageWidth - marginX, y);
      doc.setLineWidth(0.25);
      doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
    }
    y += 6.5;
  }

  // 2. Document Title & Subtitle
  doc.setFont(theme.font, 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  const docTitleLines = doc.splitTextToSize(
    dedupeClassText(input.title || 'DOKUMEN PERANGKAT AJAR').toUpperCase(),
    contentWidth
  );
  doc.text(docTitleLines, pageWidth / 2, y, { align: 'center' });
  y += docTitleLines.length * 5.4;

  const subText = dedupeClassText(
    [
      input.subtitle,
      input.periodLabel ??
        (input.academicYear
          ? `Tahun Pelajaran ${input.academicYear.tahun_pelajaran} (${input.academicYear.semester})`
          : ''),
    ]
      .filter(Boolean)
      .join(' · ')
  );

  if (subText) {
    doc.setFont(theme.font, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(subText, contentWidth);
    doc.text(subLines, pageWidth / 2, y, { align: 'center' });
    y += subLines.length * 4.3;
  }
  y += 4;

  // 3. Content Blocks (or Attendance Cards Portrait Grid)
  if (input.attendanceCards && input.attendanceCards.length > 0) {
    doc.setFont(theme.font, 'italic');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Gunting kartu absensi berikut dan laminating untuk digunakan pada pemindai QR/Barcode.',
      marginX,
      y
    );
    y += 6;

    const isSingle = input.attendanceCards.length === 1;
    const cardMarginX = 12;
    const cardContentW = pageWidth - cardMarginX * 2;
    const colGap = 5;
    const rowGap = 6;
    const cardW = isSingle ? 68 : (cardContentW - colGap * 2) / 3;
    const cardH = isSingle ? 106 : 92;

    const drawPortraitCard = (
      card: AttendanceCardExportItem,
      x: number,
      cardY: number,
      w: number,
      h: number
    ) => {
      // Card border & white background
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(15, 118, 74);
      doc.setLineWidth(0.45);
      doc.roundedRect(x, cardY, w, h, 2.5, 2.5, 'FD');

      // Soft emerald header strip
      doc.setFillColor(236, 253, 245);
      doc.roundedRect(x + 0.4, cardY + 0.4, w - 0.8, 12.6, 2.2, 2.2, 'F');
      doc.rect(x + 0.4, cardY + 8, w - 0.8, 5, 'F');

      // Madrasah title & card subtitle
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(isSingle ? 8.5 : 7.8);
      doc.setTextColor(15, 118, 74);
      const madrasahLines = doc
        .splitTextToSize((card.madrasahName || 'MADRASAH IBTIDAIYAH').toUpperCase(), w - 6)
        .slice(0, 1);
      doc.text(madrasahLines[0] || 'MADRASAH IBTIDAIYAH', x + w / 2, cardY + 5.5, {
        align: 'center',
      });

      doc.setFont(theme.font, 'bold');
      doc.setFontSize(isSingle ? 6.5 : 5.8);
      doc.setTextColor(71, 85, 105);
      doc.text('KARTU ABSENSI PESERTA DIDIK', x + w / 2, cardY + 10, {
        align: 'center',
      });

      // Header divider
      doc.setDrawColor(167, 243, 208);
      doc.setLineWidth(0.25);
      doc.line(x + 3, cardY + 13, x + w - 3, cardY + 13);

      // Centered QR Code
      const qrSize = isSingle ? 30 : 26;
      const qrX = x + (w - qrSize) / 2;
      const qrY = cardY + (isSingle ? 17 : 15.5);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.22);
      doc.roundedRect(qrX - 1, qrY - 1, qrSize + 2, qrSize + 2, 1.4, 1.4, 'S');
      if (card.qrDataUrl) {
        try {
          doc.addImage(card.qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
        } catch {
          // ignore malformed image
        }
      }

      // Centered Student Info below QR
      const infoW = w - 7;
      let textY = qrY + qrSize + (isSingle ? 7 : 5.5);

      doc.setFont(theme.font, 'bold');
      doc.setFontSize(isSingle ? 10 : 8.8);
      doc.setTextColor(15, 23, 42);
      const nameLines = doc.splitTextToSize(card.studentName || 'Peserta Didik', infoW).slice(0, 2);
      doc.text(nameLines, x + w / 2, textY, { align: 'center' });
      textY += nameLines.length * (isSingle ? 4.2 : 3.6) + 1.5;

      doc.setFont(theme.font, 'normal');
      doc.setFontSize(isSingle ? 8 : 7.2);
      doc.setTextColor(51, 65, 85);
      const classLine = doc.splitTextToSize(card.classLabel || 'Siswa Aktif', infoW)[0] || '';
      doc.text(classLine, x + w / 2, textY, { align: 'center' });
      textY += isSingle ? 3.8 : 3.3;

      doc.setFontSize(isSingle ? 7.2 : 6.6);
      doc.setTextColor(100, 116, 139);
      const nisLine = doc.splitTextToSize(card.nisLabel || 'Peserta Didik', infoW)[0] || '';
      doc.text(nisLine, x + w / 2, textY, { align: 'center' });
      textY += isSingle ? 4.8 : 4.2;

      doc.setFont('courier', 'bold');
      doc.setFontSize(isSingle ? 8.5 : 7.5);
      doc.setTextColor(15, 118, 74);
      doc.text(card.code.slice(0, 24), x + w / 2, textY, { align: 'center' });

      // Divider above linear barcode
      const barDividerY = cardY + h - (isSingle ? 25 : 22);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(x + 3.5, barDividerY, x + w - 3.5, barDividerY);

      // Linear Barcode centered at bottom
      const maxBarW = w - 8;
      const maxBarH = isSingle ? 19 : 16.5;
      const barTopY = barDividerY + 2;
      if (card.barcodeDataUrl) {
        try {
          const barBytes = dataUrlToUint8Array(card.barcodeDataUrl);
          const dims = getPngDimensions(barBytes);
          const scale = Math.min(maxBarW / dims.width, maxBarH / dims.height);
          const drawW = dims.width * scale;
          const drawH = dims.height * scale;
          const barX = x + (w - drawW) / 2;
          const barY = barTopY + (maxBarH - drawH) / 2;
          doc.addImage(card.barcodeDataUrl, 'PNG', barX, barY, drawW, drawH);
        } catch {
          doc.setFont('courier', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(15, 23, 42);
          doc.text(card.code, x + w / 2, barTopY + maxBarH / 2, { align: 'center' });
        }
      } else {
        doc.setFont('courier', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
        doc.text(card.code, x + w / 2, barTopY + maxBarH / 2, { align: 'center' });
      }
    };

    if (isSingle) {
      if (y + cardH > pageHeight - marginBottom) {
        doc.addPage();
        y = marginTop;
      }
      drawPortraitCard(input.attendanceCards[0], (pageWidth - cardW) / 2, y, cardW, cardH);
      y += cardH + rowGap;
    } else {
      for (let i = 0; i < input.attendanceCards.length; i += 3) {
        if (y + cardH > pageHeight - marginBottom) {
          doc.addPage();
          y = marginTop;
        }
        for (let col = 0; col < 3; col++) {
          const card = input.attendanceCards[i + col];
          if (!card) continue;
          const cardX = cardMarginX + col * (cardW + colGap);
          drawPortraitCard(card, cardX, y, cardW, cardH);
        }
        y += cardH + rowGap;
      }
    }
  } else if (input.kaldikExport) {
    const kData = input.kaldikExport;
    const totalHari = kData.totals.hariGanjil + kData.totals.hariGenap;
    const totalPekan = kData.totals.pekanGanjil + kData.totals.pekanGenap;

    const drawSectionHeader = (titleText: string) => {
      ensureSpace(14);
      y += 2;
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...theme.accentRgb);
      const hLines = doc.splitTextToSize(titleText, contentWidth);
      doc.text(hLines, marginX, y);
      y += hLines.length * 4.8;
      if (style !== 'Minimalis') {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.line(marginX, y - 1, pageWidth - marginX, y - 1);
      }
      y += 3;
    };

    // 3a. Metadata table
    autoTable(doc, {
      startY: y,
      body: [
        [
          { content: 'Madrasah / Sekolah', styles: { fontStyle: 'bold' } },
          kData.madrasahName || '—',
          { content: 'Tahun Pelajaran', styles: { fontStyle: 'bold' } },
          kData.tahunPelajaran || '2026/2027',
        ],
        [
          { content: 'Cakupan', styles: { fontStyle: 'bold' } },
          `${kData.cakupan} (${kData.hariSekolah})`,
          { content: 'Kurikulum Acuan', styles: { fontStyle: 'bold' } },
          kData.kurikulum || 'Kurikulum Madrasah',
        ],
        [
          { content: 'Rekap Efektif', styles: { fontStyle: 'bold' } },
          {
            content: `Ganjil: ${kData.totals.hariGanjil} hr (${kData.totals.pekanGanjil} pkn) · Genap: ${kData.totals.hariGenap} hr (${kData.totals.pekanGenap} pkn) · Total: ${totalHari} hari / ${totalPekan} pekan`,
            colSpan: 3,
          },
        ],
      ],
      margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
      theme: 'grid',
      styles: {
        font: theme.font,
        fontSize: 8.5,
        cellPadding: 1.8,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      columnStyles: {
        0: { cellWidth: contentWidth * 0.22 },
        1: { cellWidth: contentWidth * 0.28 },
        2: { cellWidth: contentWidth * 0.22 },
        3: { cellWidth: contentWidth * 0.28 },
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 5;

    // 3b. Color Legend Table
    drawSectionHeader('Keterangan Warna & Kode Kalender Pendidikan');
    const legendRows = KALDIK_LEGEND_ENTRIES.filter(
      (e) => e.key !== 'weekend5' || kData.hariSekolah.includes('5 Hari')
    );
    autoTable(doc, {
      startY: y,
      head: [['Penanda', 'Kategori', 'Keterangan']],
      body: legendRows.map((item) => {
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
        return [code, item.label, item.description];
      }),
      margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
      theme: 'grid',
      rowPageBreak: 'avoid',
      styles: {
        font: theme.font,
        fontSize: 8.2,
        cellPadding: 1.7,
        textColor: [15, 23, 42],
        lineColor: theme.borderRgb,
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: theme.headBgRgb,
        textColor: theme.headTextRgb,
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: contentWidth * 0.12, halign: 'center', fontStyle: 'bold' },
        1: { cellWidth: contentWidth * 0.34, fontStyle: 'bold' },
        2: { cellWidth: contentWidth * 0.54 },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 0) {
          const entry = legendRows[hookData.row.index];
          if (entry) {
            hookData.cell.styles.fillColor = hexToRgbTuple(entry.bgHex);
            hookData.cell.styles.textColor = hexToRgbTuple(entry.textHex);
          }
        }
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;

    // 3c. Monthly Calendar Cards (2-column grid matching preview)
    const grids = buildCalendarMonthGrids({
      monthlyRows: kData.monthlyRows,
      agendaItems: kData.agendaItems,
      hariSekolah: kData.hariSekolah,
      tahunPelajaran: kData.tahunPelajaran,
    });
    const ganjilGrids = grids.filter((g) => g.row.semester === 'Ganjil');
    const genapGrids = grids.filter((g) => g.row.semester === 'Genap');

    const cardGap = 4.5;
    const cardW = (contentWidth - cardGap) / 2;
    const innerPad = 3;
    const tableW = cardW - innerPad * 2;
    const cellW = tableW / 7;
    const headRowH = 4.8;
    const dayRowH = 4.9;

    const getNoteLines = (grid: CalendarMonthGrid): Array<{ swatchRgb: [number, number, number] | null; lines: string[] }> => {
      const result: Array<{ swatchRgb: [number, number, number] | null; lines: string[] }> = [];
      doc.setFont(theme.font, 'normal');
      doc.setFontSize(7.1);
      for (const ev of grid.monthAgendas) {
        const swatchHex =
          ev.normalizedCategory === 'Libur'
            ? '#b91c1c'
            : ev.normalizedCategory === 'Asesmen'
            ? '#b45309'
            : ev.normalizedCategory === 'Keagamaan'
            ? '#6d28d9'
            : '#1d4ed8';
        const full = `${ev.item.tanggal} (${ev.normalizedCategory}): ${ev.item.kegiatan}`;
        result.push({
          swatchRgb: hexToRgbTuple(swatchHex),
          lines: doc.splitTextToSize(full, tableW - 3.5),
        });
      }
      for (const note of grid.undatedNotes) {
        result.push({
          swatchRgb: null,
          lines: doc.splitTextToSize(`• ${note}`, tableW - 1),
        });
      }
      if (result.length === 0) {
        result.push({
          swatchRgb: null,
          lines: ['Hari efektif pembelajaran reguler.'],
        });
      }
      return result;
    };

    const measureCardHeight = (grid: CalendarMonthGrid): number => {
      const notes = getNoteLines(grid);
      const notesLinesCount = notes.reduce((acc, n) => acc + n.lines.length, 0);
      const gridH = headRowH + grid.weeks.length * dayRowH;
      return 3 + 6.5 + gridH + 5.5 + notesLinesCount * 3.1 + notes.length * 0.6 + 3;
    };

    const drawMonthCard = (grid: CalendarMonthGrid, cardX: number, cardY: number, cardH: number) => {
      // Card container
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.3);
      doc.roundedRect(cardX, cardY, cardW, cardH, 1.4, 1.4, 'FD');

      let cy = cardY + 5.2;
      // Month Header
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...theme.accentRgb);
      doc.text(`${grid.monthName} ${grid.year}`, cardX + innerPad, cy);

      doc.setFont(theme.font, 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(71, 85, 105);
      doc.text(`Sem. ${grid.row.semester}`, cardX + cardW - innerPad, cy, { align: 'right' });

      cy += 1.6;
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.line(cardX + innerPad, cy, cardX + cardW - innerPad, cy);
      cy += 1.6;

      // Weekday header cells
      const gx = cardX + innerPad;
      KALDIK_WEEKDAY_LABELS.forEach((lbl, idx) => {
        const cx = gx + idx * cellW;
        if (idx === 0) {
          doc.setFillColor(254, 242, 242);
          doc.setTextColor(185, 28, 28);
        } else {
          doc.setFillColor(248, 250, 252);
          doc.setTextColor(51, 65, 85);
        }
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.18);
        doc.rect(cx, cy, cellW, headRowH, 'FD');
        doc.setFont(theme.font, 'bold');
        doc.setFontSize(7.2);
        doc.text(lbl, cx + cellW / 2, cy + 3.4, { align: 'center' });
      });
      cy += headRowH;

      // Week date rows
      grid.weeks.forEach((week) => {
        week.forEach((cell, cIdx) => {
          const cx = gx + cIdx * cellW;
          const colors = getPrintCellColors(cell);
          const bgRgb = hexToRgbTuple(colors.bg);
          const textRgb = hexToRgbTuple(colors.color);
          doc.setFillColor(...bgRgb);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.18);
          doc.rect(cx, cy, cellW, dayRowH, 'FD');

          if (cell.day) {
            doc.setFont(theme.font, colors.fontWeight === '700' ? 'bold' : 'normal');
            doc.setFontSize(7.8);
            doc.setTextColor(...textRgb);
            if (colors.marker) {
              doc.text(String(cell.day), cx + cellW / 2 - 1, cy + 3.5, { align: 'center' });
              doc.setFont(theme.font, 'bold');
              doc.setFontSize(5.4);
              doc.text(colors.marker, cx + cellW / 2 + 2.3, cy + 2.3, { align: 'left' });
            } else {
              doc.text(String(cell.day), cx + cellW / 2, cy + 3.5, { align: 'center' });
            }
          }
        });
        cy += dayRowH;
      });

      // Stats footer line
      cy += 3.3;
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `HE: ${grid.row.hari_efektif} hr · PE: ${grid.row.pekan_efektif}/${grid.row.jumlah_pekan} pkn · Libur: ${grid.row.hari_minggu_libur + grid.row.hari_libur_khusus} hr`,
        gx,
        cy
      );
      cy += 1.4;
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.18);
      doc.line(gx, cy, cardX + cardW - innerPad, cy);
      cy += 3.1;

      // Monthly annotations
      const notes = getNoteLines(grid);
      for (const note of notes) {
        if (note.swatchRgb) {
          doc.setFillColor(...note.swatchRgb);
          doc.rect(gx, cy - 1.9, 1.9, 1.9, 'F');
        }
        doc.setFont(theme.font, 'normal');
        doc.setFontSize(7.1);
        doc.setTextColor(note.swatchRgb ? 30 : 71, note.swatchRgb ? 41 : 85, note.swatchRgb ? 59 : 105);
        const textX = note.swatchRgb ? gx + 3.1 : gx;
        note.lines.forEach((line, lIdx) => {
          doc.text(line, textX, cy + lIdx * 3.1);
        });
        cy += note.lines.length * 3.1 + 0.6;
      }
    };

    const drawSemesterGridPdf = (titleText: string, semGrids: CalendarMonthGrid[], startNewPage: boolean) => {
      if (semGrids.length === 0) return;
      if (startNewPage) {
        doc.addPage();
        y = marginTop;
      }
      drawSectionHeader(titleText);

      for (let i = 0; i < semGrids.length; i += 2) {
        const leftGrid = semGrids[i];
        const rightGrid = semGrids[i + 1];
        const leftH = leftGrid ? measureCardHeight(leftGrid) : 0;
        const rightH = rightGrid ? measureCardHeight(rightGrid) : 0;
        const rowH = Math.max(leftH, rightH);

        if (y + rowH > pageHeight - marginBottom) {
          doc.addPage();
          y = marginTop;
        }
        if (leftGrid) {
          drawMonthCard(leftGrid, marginX, y, rowH);
        }
        if (rightGrid) {
          drawMonthCard(rightGrid, marginX + cardW + cardGap, y, rowH);
        }
        y += rowH + 4;
      }
    };

    if (ganjilGrids.length > 0) {
      drawSemesterGridPdf(
        `Kalender Pendidikan Semester Ganjil (${kData.totals.hariGanjil} Hari Efektif · ${kData.totals.pekanGanjil} Pekan Efektif)`,
        ganjilGrids,
        false
      );
    }
    if (genapGrids.length > 0) {
      drawSemesterGridPdf(
        `Kalender Pendidikan Semester Genap (${kData.totals.hariGenap} Hari Efektif · ${kData.totals.pekanGenap} Pekan Efektif)`,
        genapGrids,
        false
      );
    }

    // 3d. Optional Recap Table
    if (kData.includeRecapTable && kData.monthlyRows.length > 0) {
      drawSectionHeader('Rekapitulasi Hari & Pekan Efektif Bulanan');
      const recapRows = [
        ...kData.monthlyRows.map((r) => [
          r.semester,
          `${r.bulan} ${r.tahun}`,
          String(r.jumlah_hari_kalender),
          String(r.hari_minggu_libur),
          String(r.hari_libur_khusus),
          String(r.hari_efektif),
          String(r.jumlah_pekan),
          String(r.pekan_tidak_efektif),
          String(r.pekan_efektif),
          r.kegiatan_madrasah || '—',
        ]),
        [
          { content: `Total Hari & Pekan Efektif (${kData.cakupan})`, colSpan: 5, styles: { halign: 'right' as const, fontStyle: 'bold' as const } },
          { content: String(totalHari), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          { content: '', colSpan: 2 },
          { content: String(totalPekan), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          '',
        ],
      ];
      autoTable(doc, {
        startY: y,
        head: [['Sem', 'Bulan / Tahun', 'Hr Kal', 'Libur', 'Khs', 'Hr Ef', 'Pkn', 'Tdk Ef', 'Pkn Ef', 'Kegiatan Madrasah']],
        body: recapRows,
        margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
        theme: 'grid',
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        styles: {
          font: theme.font,
          fontSize: 8.2,
          cellPadding: 1.7,
          textColor: [15, 23, 42],
          lineColor: theme.borderRgb,
          lineWidth: 0.2,
          valign: 'middle',
        },
        headStyles: {
          fillColor: theme.headBgRgb,
          textColor: theme.headTextRgb,
          fontStyle: 'bold',
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.row.index === recapRows.length - 1) {
            hookData.cell.styles.fillColor = theme.headBgRgb;
            hookData.cell.styles.textColor = theme.headTextRgb;
            hookData.cell.styles.fontStyle = 'bold';
          }
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    // 3e. Agenda List Table
    if (kData.agendaItems.length > 0) {
      drawSectionHeader('Daftar Keterangan & Agenda Penting Madrasah');
      autoTable(doc, {
        startY: y,
        head: [['Tanggal', 'Semester', 'Kategori', 'Kegiatan / Keterangan']],
        body: kData.agendaItems.map((a) => [
          a.tanggal,
          a.semester,
          normalizeAgendaCategory(a.kategori),
          a.kegiatan,
        ]),
        margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
        theme: 'grid',
        showHead: 'everyPage',
        rowPageBreak: 'avoid',
        styles: {
          font: theme.font,
          fontSize: 8.5,
          cellPadding: 1.9,
          textColor: [15, 23, 42],
          lineColor: theme.borderRgb,
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: theme.headBgRgb,
          textColor: theme.headTextRgb,
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: contentWidth * 0.24 },
          1: { cellWidth: contentWidth * 0.12, halign: 'center' },
          2: { cellWidth: contentWidth * 0.18 },
          3: { cellWidth: contentWidth * 0.46 },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    // 3f. Catatan
    if (kData.catatan) {
      drawSectionHeader('Catatan Kalender Pendidikan');
      doc.setFont(theme.font, 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(kData.catatan, contentWidth);
      for (const line of wrapped) {
        ensureSpace(5.5);
        doc.text(line, marginX, y);
        y += 4.6;
      }
      y += 2;
    }
  } else {
    const resolvedBlocks =
      input.blocks && input.blocks.length > 0
        ? input.blocks
        : input.htmlBody
        ? htmlToDocumentBlocks(input.htmlBody)
        : [];

    for (const block of resolvedBlocks) {
    if (block.type === 'heading') {
      ensureSpace(14);
      y += 2;
      doc.setFont(theme.font, 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...theme.accentRgb);
      const hLines = doc.splitTextToSize(dedupeClassText(block.title || 'Bagian Dokumen'), contentWidth);
      doc.text(hLines, marginX, y);
      y += hLines.length * 4.8;
      if (style !== 'Minimalis') {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.line(marginX, y - 1, pageWidth - marginX, y - 1);
      }
      y += 3;
    } else if (block.type === 'paragraph') {
      const fontStyle =
        block.formatting?.bold && block.formatting?.italic
          ? 'bolditalic'
          : block.formatting?.bold
          ? 'bold'
          : block.formatting?.italic
          ? 'italic'
          : 'normal';
      doc.setFont(theme.font, fontStyle);
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);

      const align = block.formatting?.align === 'justify' ? 'left' : block.formatting?.align || 'left';
      const anchorX =
        align === 'center' ? pageWidth / 2 : align === 'right' ? pageWidth - marginX : marginX;

      const rawParagraphs = dedupeClassText(block.text || '—').split('\n');
      for (const p of rawParagraphs) {
        if (!p.trim()) {
          y += 2.5;
          continue;
        }
        const wrapped = doc.splitTextToSize(p, contentWidth);
        for (const line of wrapped) {
          ensureSpace(6);
          doc.text(line, anchorX, y, { align });
          y += 4.8;
        }
        y += 1.2;
      }
    } else if (block.type === 'list') {
      if (block.title) {
        ensureSpace(9);
        doc.setFont(theme.font, 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(15, 23, 42);
        doc.text(dedupeClassText(block.title), marginX, y);
        y += 5;
      }
      doc.setFont(theme.font, 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      const items = (block.items || []).filter((it) => it.trim().length > 0);
      for (const item of items) {
        const wrapped = doc.splitTextToSize(dedupeClassText(item), contentWidth - 6);
        ensureSpace(wrapped.length * 4.8 + 2);
        doc.text('•', marginX + 1, y);
        doc.text(wrapped, marginX + 6, y);
        y += wrapped.length * 4.8 + 1;
      }
      y += 2;
    } else if (block.type === 'table') {
      if (block.title) {
        ensureSpace(14);
        doc.setFont(theme.font, 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(...theme.accentRgb);
        doc.text(dedupeClassText(block.title), marginX, y);
        y += 4.5;
      }

      const headers = Array.isArray(block.headers)
        ? block.headers.map((h) => dedupeClassText(String(h ?? '')))
        : [];
      const rows = Array.isArray(block.rows)
        ? block.rows.map((r) =>
            Array.isArray(r) ? r.map((cell) => dedupeClassText(String(cell ?? ''))) : []
          )
        : [];
      if (headers.length > 0 || rows.length > 0) {
        autoTable(doc, {
          startY: y,
          head: headers.length > 0 ? [headers] : undefined,
          body: rows,
          margin: { left: marginX, right: marginX, top: marginTop, bottom: marginBottom },
          theme: 'grid',
          showHead: 'everyPage',
          rowPageBreak: 'avoid',
          styles: {
            font: theme.font,
            fontSize: 9,
            cellPadding: 2.2,
            textColor: [15, 23, 42],
            lineColor: theme.borderRgb,
            lineWidth: 0.2,
            overflow: 'linebreak',
            valign: 'top',
          },
          headStyles: {
            fillColor: theme.headBgRgb,
            textColor: theme.headTextRgb,
            fontStyle: 'bold',
            lineColor: theme.borderRgb,
            lineWidth: 0.25,
          },
          didDrawPage: () => {
            // Running header/footer handled globally after document body
          },
        });
        const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY;
        y = (finalY ?? y) + 6;
      }
    }
    }
  }

  // 4. Dual Signature Block
  if (includeKop && (input.madrasah || input.teacher)) {
    ensureSpace(42);
    y += 4;
    const city = input.madrasah?.kabupaten_kota || 'Madrasah';
    const dateLabel = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const leftX = marginX;
    const rightX = pageWidth / 2 + 8;

    doc.setFont(theme.font, 'normal');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);

    doc.text('Mengetahui,', leftX, y);
    doc.text(`${city}, ${dateLabel}`, rightX, y);
    y += 4.8;

    doc.text('Kepala Madrasah', leftX, y);
    doc.text(input.teacher?.jabatan?.trim() || 'Guru Kelas / Mata Pelajaran', rightX, y);
    y += 18;

    doc.setFont(theme.font, 'bold');
    const kepName = input.madrasah?.nama_kepala_madrasah || '........................................';
    const teacherName = input.teacher?.nama_lengkap || '........................................';
    doc.text(kepName, leftX, y);
    doc.text(teacherName, rightX, y);
    y += 4.5;

    doc.setFont(theme.font, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const kepId = input.madrasah?.nip_kepala_madrasah?.trim()
      ? `NIP. ${input.madrasah.nip_kepala_madrasah.trim()}`
      : 'NIP. -';
    const teacherId = input.teacher?.nip?.trim()
      ? `NIP. ${input.teacher.nip.trim()}`
      : input.teacher?.nuptk?.trim()
      ? `NUPTK. ${input.teacher.nuptk.trim()}`
      : 'NIP. -';
    doc.text(kepId, leftX, y);
    doc.text(teacherId, rightX, y);
  }

  // 5. Running Header & Footer with Page Numbers across all pages
  const totalPages = doc.getNumberOfPages();
  const headerLabel = [input.madrasah?.nama_madrasah || 'SIPENA-MISP', input.title]
    .filter(Boolean)
    .join(' — ')
    .slice(0, 80);

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(theme.font, 'italic');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    if (p > 1) {
      doc.text(headerLabel, pageWidth - marginX, 11, { align: 'right' });
    }
    doc.text(
      `SIPENA-MISP · Halaman ${p} dari ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 9,
      { align: 'right' }
    );
  }

  return doc;
}

export function generatePdfBlob(input: ExportDocumentInput): Blob {
  const doc = buildPdfDocument(input);
  return doc.output('blob');
}

export function generatePdfBuffer(input: ExportDocumentInput): Uint8Array {
  const doc = buildPdfDocument(input);
  const ab = doc.output('arraybuffer');
  return new Uint8Array(ab);
}

export function downloadPdfFile(input: ExportDocumentInput): void {
  const doc = buildPdfDocument(input);
  const safeName =
    (input.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'perangkat-ajar-sipena-misp';
  const blob = doc.output('blob');
  triggerBlobDownload(blob, `${safeName}.pdf`);
}
