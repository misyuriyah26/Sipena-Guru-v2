import type { KopDokumenConfig, KopLineStyle, KopLogoSize, Madrasah } from '../types/database';
import { isSafeUrl } from './format';

export const DEFAULT_KOP_CONFIG: KopDokumenConfig = {
  baris_atas_1: '',
  baris_atas_2: '',
  sub_judul: '',
  tampilkan_logo_kiri: true,
  tampilkan_logo_kanan: true,
  ukuran_logo: 'sedang',
  gaya_garis: 'ganda',
  tampilkan_nsm_npsn: true,
  tampilkan_kontak: true,
};

export interface KopPresetOption {
  id: string;
  label: string;
  description: string;
  baris_atas_1: string;
  baris_atas_2: string;
  sub_judul: string;
}

export const KOP_PRESETS: KopPresetOption[] = [
  {
    id: 'kemenag',
    label: 'Kementerian Agama RI',
    description: 'Format resmi MI di bawah Kantor Kemenag Kab/Kota',
    baris_atas_1: 'KEMENTERIAN AGAMA REPUBLIK INDONESIA',
    baris_atas_2: 'KANTOR KEMENTERIAN AGAMA KABUPATEN / KOTA',
    sub_judul: 'TERAKREDITASI',
  },
  {
    id: 'yayasan',
    label: 'Yayasan / Lembaga Swasta',
    description: 'Format MI swasta di bawah naungan yayasan pendidikan',
    baris_atas_1: 'YAYASAN PENDIDIKAN ISLAM',
    baris_atas_2: 'BADAN PENYELENGGARA PENDIDIKAN MA\'ARIF / MADRASAH',
    sub_judul: 'TERAKREDITASI',
  },
  {
    id: 'mandiri',
    label: 'Minimal Madrasah Saja',
    description: 'Menampilkan nama madrasah tanpa baris instansi di atasnya',
    baris_atas_1: '',
    baris_atas_2: '',
    sub_judul: '',
  },
];

export function normalizeKopConfig(raw?: Partial<KopDokumenConfig> | null): KopDokumenConfig {
  return {
    baris_atas_1: typeof raw?.baris_atas_1 === 'string' ? raw.baris_atas_1.trim() : '',
    baris_atas_2: typeof raw?.baris_atas_2 === 'string' ? raw.baris_atas_2.trim() : '',
    sub_judul: typeof raw?.sub_judul === 'string' ? raw.sub_judul.trim() : '',
    tampilkan_logo_kiri: raw?.tampilkan_logo_kiri !== false,
    tampilkan_logo_kanan: raw?.tampilkan_logo_kanan !== false,
    ukuran_logo:
      raw?.ukuran_logo === 'kecil' || raw?.ukuran_logo === 'besar' ? raw.ukuran_logo : 'sedang',
    gaya_garis:
      raw?.gaya_garis === 'tunggal' || raw?.gaya_garis === 'tebal' ? raw.gaya_garis : 'ganda',
    tampilkan_nsm_npsn: raw?.tampilkan_nsm_npsn !== false,
    tampilkan_kontak: raw?.tampilkan_kontak !== false,
  };
}

export function getKopLogoPx(size: KopLogoSize): number {
  if (size === 'kecil') return 48;
  if (size === 'besar') return 80;
  return 64;
}

export function getKopLogoMm(size: KopLogoSize): number {
  if (size === 'kecil') return 14;
  if (size === 'besar') return 22;
  return 18;
}

export function getKopBorderCss(style: KopLineStyle, accentColor: string): string {
  if (style === 'tunggal') return `1.5px solid ${accentColor}`;
  if (style === 'tebal') return `3.5px solid ${accentColor}`;
  return `4px double ${accentColor}`;
}

export function buildKopAddressLine(madrasah: Madrasah): string {
  return [
    madrasah.alamat,
    madrasah.desa_kelurahan,
    madrasah.kecamatan,
    madrasah.kabupaten_kota,
    madrasah.provinsi,
    madrasah.kode_pos,
  ]
    .filter(Boolean)
    .join(', ');
}

export function buildKopIdentityLine(madrasah: Madrasah): string {
  return [
    madrasah.nsm ? `NSM: ${madrasah.nsm}` : '',
    madrasah.npsn ? `NPSN: ${madrasah.npsn}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');
}

export function buildKopContactLine(madrasah: Madrasah): string {
  return [
    madrasah.telepon ? `Telp: ${madrasah.telepon}` : '',
    madrasah.email ? `Email: ${madrasah.email}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function escapeKopHtml(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildKopSuratHtml(params: {
  madrasah: Madrasah;
  kopConfig?: Partial<KopDokumenConfig> | null;
  accentColor: string;
}): string {
  const { madrasah, accentColor } = params;
  const cfg = normalizeKopConfig(params.kopConfig);
  const logoPx = getKopLogoPx(cfg.ukuran_logo);
  const borderCss = getKopBorderCss(cfg.gaya_garis, accentColor);

  const leftLogo =
    cfg.tampilkan_logo_kiri && isSafeUrl(madrasah.logo_url) ? madrasah.logo_url!.trim() : null;
  const rightLogo =
    cfg.tampilkan_logo_kanan && isSafeUrl(madrasah.logo_kanan_url)
      ? madrasah.logo_kanan_url!.trim()
      : null;
  const hasAnyLogo = Boolean(leftLogo || rightLogo);

  const identityLine = cfg.tampilkan_nsm_npsn ? buildKopIdentityLine(madrasah) : '';
  const addrLine = buildKopAddressLine(madrasah);
  const contactLine = cfg.tampilkan_kontak ? buildKopContactLine(madrasah) : '';

  const slotWidth = Math.max(logoPx + 8, 68);
  const leftSlotHtml = hasAnyLogo
    ? `<div class="kop-logo-slot" style="width:${slotWidth}px;">
        ${
          leftLogo
            ? `<img src="${escapeKopHtml(leftLogo)}" alt="Logo Kiri" referrerpolicy="no-referrer" style="width:${logoPx}px;height:${logoPx}px;object-fit:contain;" />`
            : ''
        }
      </div>`
    : '';
  const rightSlotHtml = hasAnyLogo
    ? `<div class="kop-logo-slot" style="width:${slotWidth}px;">
        ${
          rightLogo
            ? `<img src="${escapeKopHtml(rightLogo)}" alt="Logo Kanan" referrerpolicy="no-referrer" style="width:${logoPx}px;height:${logoPx}px;object-fit:contain;" />`
            : ''
        }
      </div>`
    : '';

  return `
    <div class="kop-surat" style="border-bottom:${borderCss};">
      <div class="kop-grid">
        ${leftSlotHtml}
        <div class="kop-center">
          ${
            cfg.baris_atas_1
              ? `<div class="kop-top-1">${escapeKopHtml(cfg.baris_atas_1.toUpperCase())}</div>`
              : ''
          }
          ${
            cfg.baris_atas_2
              ? `<div class="kop-top-2">${escapeKopHtml(cfg.baris_atas_2.toUpperCase())}</div>`
              : ''
          }
          <div class="kop-title">${escapeKopHtml((madrasah.nama_madrasah || 'MADRASAH IBTIDAIYAH').toUpperCase())}</div>
          ${
            cfg.sub_judul
              ? `<div class="kop-subtitle-line">${escapeKopHtml(cfg.sub_judul)}</div>`
              : ''
          }
          ${identityLine ? `<div class="kop-sub">${escapeKopHtml(identityLine)}</div>` : ''}
          ${addrLine ? `<div class="kop-addr">${escapeKopHtml(addrLine)}</div>` : ''}
          ${contactLine ? `<div class="kop-addr">${escapeKopHtml(contactLine)}</div>` : ''}
        </div>
        ${rightSlotHtml}
      </div>
    </div>
  `;
}
