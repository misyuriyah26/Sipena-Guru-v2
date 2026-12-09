import path from 'node:path';

export type SupportedRefFileType = 'pdf' | 'docx' | 'txt';

export interface ExtractedDocumentResult {
  fileType: SupportedRefFileType;
  text: string;
  charCount: number;
  truncated: boolean;
}

const MAX_EXTRACTED_CHARS = 58000;

export function detectFileType(fileName: string, mimeType?: string): SupportedRefFileType | null {
  const ext = path.extname(fileName).toLowerCase();
  const mime = (mimeType ?? '').toLowerCase();
  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf';
  if (
    ext === '.docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (ext === '.txt' || mime === 'text/plain') return 'txt';
  return null;
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocumentText(
  buffer: Buffer,
  fileName: string,
  mimeType?: string
): Promise<ExtractedDocumentResult> {
  if (path.extname(fileName).toLowerCase() === '.doc') {
    throw Object.assign(
      new Error('Format .doc lama belum didukung. Simpan ulang berkas sebagai .docx, .pdf, atau .txt lalu coba lagi.'),
      { statusCode: 400 }
    );
  }

  const fileType = detectFileType(fileName, mimeType);
  if (!fileType) {
    throw Object.assign(
      new Error('Format berkas tidak didukung. Gunakan berkas PDF, DOCX, atau TXT.'),
      { statusCode: 400 }
    );
  }

  if (!buffer || buffer.length === 0) {
    throw Object.assign(new Error('Berkas kosong dan tidak dapat dibaca.'), { statusCode: 400 });
  }

  let rawText = '';

  if (fileType === 'txt') {
    rawText = buffer.toString('utf-8');
  } else if (fileType === 'docx') {
    try {
      const mammothModule = await import('mammoth');
      const mammoth = mammothModule.default ?? mammothModule;
      const result = await mammoth.extractRawText({ buffer });
      rawText = result.value ?? '';
    } catch {
      throw Object.assign(
        new Error(
          'Berkas DOCX tidak dapat dibaca. Pastikan berkas adalah dokumen Word (.docx) yang valid dan tidak terproteksi kata sandi.'
        ),
        { statusCode: 400 }
      );
    }
  } else if (fileType === 'pdf') {
    const { PDFParse } = await import('pdf-parse');
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      rawText = typeof result === 'string' ? result : (result?.text ?? '');
    } catch {
      throw Object.assign(
        new Error(
          'Berkas PDF tidak dapat dibaca. Pastikan berkas PDF tidak rusak dan tidak dikunci kata sandi.'
        ),
        { statusCode: 400 }
      );
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  const cleaned = normalizeText(rawText);
  if (!cleaned || cleaned.length < 15) {
    throw Object.assign(
      new Error(
        'Teks tidak dapat diekstrak dari berkas ini (kemungkinan PDF berupa hasil pindaian gambar tanpa lapisan teks atau dokumen kosong). Silakan unggah berkas PDF berbasis teks, DOCX, atau TXT.'
      ),
      { statusCode: 400 }
    );
  }

  const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
  const text = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;

  return {
    fileType,
    text,
    charCount: text.length,
    truncated,
  };
}
