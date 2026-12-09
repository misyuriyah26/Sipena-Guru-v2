import type {
  KopDokumenConfig,
  KopLineStyle,
  KopLogoSize,
  Madrasah,
  TemplateDesignStyle,
} from '../../types/database';
import { isSafeUrl } from '../../utils/format';
import {
  buildKopAddressLine,
  buildKopContactLine,
  buildKopIdentityLine,
  getKopBorderCss,
  getKopLogoPx,
  KOP_PRESETS,
} from '../../utils/kopDokumen';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { LogoUploadSlot } from './LogoUploadSlot';

interface KopDokumenConfiguratorProps {
  kopConfig: KopDokumenConfig;
  onChangeConfig: (next: KopDokumenConfig) => void;
  kopSuratOtomatis: boolean;
  onToggleKopOtomatis: (checked: boolean) => void;
  selectedMadrasah: Madrasah | null;
  onSaveMadrasahLogo: (side: 'left' | 'right', nextUrl: string) => Promise<void>;
  designStyle: TemplateDesignStyle;
  savingLogoSide?: 'left' | 'right' | null;
}

const PREVIEW_ACCENT_BY_STYLE: Record<TemplateDesignStyle, string> = {
  Formal: '#0f172a',
  Minimalis: '#1e293b',
  Modern: '#0f766e',
  Madrasah: '#0f764a',
};

export function KopDokumenConfigurator({
  kopConfig,
  onChangeConfig,
  kopSuratOtomatis,
  onToggleKopOtomatis,
  selectedMadrasah,
  onSaveMadrasahLogo,
  designStyle,
  savingLogoSide,
}: KopDokumenConfiguratorProps) {
  const accentColor = PREVIEW_ACCENT_BY_STYLE[designStyle] || '#0f764a';
  const logoPx = getKopLogoPx(kopConfig.ukuran_logo);
  const borderCss = getKopBorderCss(kopConfig.gaya_garis, accentColor);

  const previewMadrasah: Madrasah = selectedMadrasah ?? {
    id: 'preview',
    userId: 'preview',
    nama_madrasah: 'MI SYURIYAH CONTOH',
    nsm: '111233290045',
    npsn: '60712345',
    alamat: 'Jl. Pendidikan Madrasah No. 12',
    desa_kelurahan: null,
    kecamatan: 'Wanasari',
    kabupaten_kota: 'Brebes',
    provinsi: 'Jawa Tengah',
    kode_pos: null,
    telepon: '0851-3822-8821',
    email: 'admin@madrasah.sch.id',
    logo_url: null,
    logo_kanan_url: null,
    nama_kepala_madrasah: null,
    nip_kepala_madrasah: null,
    createdAt: '',
    updatedAt: '',
  };

  const leftLogo =
    kopConfig.tampilkan_logo_kiri && isSafeUrl(previewMadrasah.logo_url)
      ? previewMadrasah.logo_url
      : null;
  const rightLogo =
    kopConfig.tampilkan_logo_kanan && isSafeUrl(previewMadrasah.logo_kanan_url)
      ? previewMadrasah.logo_kanan_url
      : null;
  const hasAnyLogo = Boolean(leftLogo || rightLogo);

  const identityLine = kopConfig.tampilkan_nsm_npsn ? buildKopIdentityLine(previewMadrasah) : '';
  const addrLine = buildKopAddressLine(previewMadrasah);
  const contactLine = kopConfig.tampilkan_kontak ? buildKopContactLine(previewMadrasah) : '';

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Pengaturan Kop Dokumen Resmi</h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Atur baris instansi, unggah logo kiri dan logo kanan, serta gaya garis kop untuk Cetak, Word (.docx), dan PDF.
          </p>
        </div>
      </div>

      <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-200 cursor-pointer">
        <input
          type="checkbox"
          checked={kopSuratOtomatis}
          onChange={(e) => onToggleKopOtomatis(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-[var(--app-primary)] focus:ring-[var(--app-primary)]"
        />
        <span>Sertakan kop dokumen otomatis di bagian atas saat pratinjau &amp; ekspor</span>
      </label>

      {/* Upload Logo Kiri & Kanan untuk Madrasah Aktif */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Logo Kop Dokumen {selectedMadrasah ? `(${selectedMadrasah.nama_madrasah})` : ''}
          </span>
          {!selectedMadrasah && (
            <span className="text-xs text-amber-700 dark:text-amber-400">
              Pilih atau buat Data Madrasah terlebih dahulu untuk mengunggah logo.
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <LogoUploadSlot
            label="Logo Kiri"
            hint="Umumnya logo Kemenag, Yayasan, atau Tut Wuri."
            value={selectedMadrasah?.logo_url ?? ''}
            disabled={!selectedMadrasah || savingLogoSide === 'left'}
            onChange={(url) => onSaveMadrasahLogo('left', url)}
          />
          <LogoUploadSlot
            label="Logo Kanan"
            hint="Umumnya logo madrasah atau emblem lembaga."
            value={selectedMadrasah?.logo_kanan_url ?? ''}
            disabled={!selectedMadrasah || savingLogoSide === 'right'}
            onChange={(url) => onSaveMadrasahLogo('right', url)}
          />
        </div>
      </div>

      {/* Preset Cepat Baris Kop */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Isi Cepat Susunan Instansi Kop
        </span>
        <div className="flex flex-wrap gap-2">
          {KOP_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChangeConfig({
                  ...kopConfig,
                  baris_atas_1: preset.baris_atas_1,
                  baris_atas_2: preset.baris_atas_2,
                  sub_judul: preset.sub_judul,
                })
              }
              title={preset.description}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[var(--app-primary)] hover:bg-[var(--app-primary-soft)] hover:text-[var(--app-primary-soft-text)] transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Baris Instansi Atas 1"
          placeholder="Contoh: KEMENTERIAN AGAMA REPUBLIK INDONESIA"
          value={kopConfig.baris_atas_1}
          onChange={(e) => onChangeConfig({ ...kopConfig, baris_atas_1: e.target.value })}
        />
        <Input
          label="Baris Instansi Atas 2"
          placeholder="Contoh: KANTOR KEMENTERIAN AGAMA KAB. BREBES"
          value={kopConfig.baris_atas_2}
          onChange={(e) => onChangeConfig({ ...kopConfig, baris_atas_2: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="Sub-judul / Keterangan Akreditasi"
          placeholder="Contoh: TERAKREDITASI A"
          value={kopConfig.sub_judul}
          onChange={(e) => onChangeConfig({ ...kopConfig, sub_judul: e.target.value })}
        />
        <Select
          label="Ukuran Logo Kop"
          value={kopConfig.ukuran_logo}
          onChange={(e) =>
            onChangeConfig({ ...kopConfig, ukuran_logo: e.target.value as KopLogoSize })
          }
          options={[
            { value: 'kecil', label: 'Kecil (48 px)' },
            { value: 'sedang', label: 'Sedang (64 px)' },
            { value: 'besar', label: 'Besar (80 px)' },
          ]}
        />
        <Select
          label="Gaya Garis Pembatas"
          value={kopConfig.gaya_garis}
          onChange={(e) =>
            onChangeConfig({ ...kopConfig, gaya_garis: e.target.value as KopLineStyle })
          }
          options={[
            { value: 'ganda', label: 'Garis Ganda Resmi' },
            { value: 'tunggal', label: 'Garis Tunggal Tipis' },
            { value: 'tebal', label: 'Garis Tunggal Tebal' },
          ]}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs text-slate-700 dark:text-slate-200">
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={kopConfig.tampilkan_logo_kiri}
            onChange={(e) =>
              onChangeConfig({ ...kopConfig, tampilkan_logo_kiri: e.target.checked })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[var(--app-primary)]"
          />
          <span>Tampil Logo Kiri</span>
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={kopConfig.tampilkan_logo_kanan}
            onChange={(e) =>
              onChangeConfig({ ...kopConfig, tampilkan_logo_kanan: e.target.checked })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[var(--app-primary)]"
          />
          <span>Tampil Logo Kanan</span>
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={kopConfig.tampilkan_nsm_npsn}
            onChange={(e) =>
              onChangeConfig({ ...kopConfig, tampilkan_nsm_npsn: e.target.checked })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[var(--app-primary)]"
          />
          <span>NSM &amp; NPSN</span>
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={kopConfig.tampilkan_kontak}
            onChange={(e) =>
              onChangeConfig({ ...kopConfig, tampilkan_kontak: e.target.checked })
            }
            className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-[var(--app-primary)]"
          />
          <span>Telp &amp; Email</span>
        </label>
      </div>

      {/* Live Pratinjau Kop Dokumen */}
      <div className="space-y-2">
        <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          Pratinjau Kop Dokumen
        </span>
        <div
          className="rounded-lg border border-slate-300 bg-white px-5 py-4 shadow-xs overflow-x-auto"
          style={{
            fontFamily:
              designStyle === 'Minimalis' || designStyle === 'Modern'
                ? '"Plus Jakarta Sans", Arial, sans-serif'
                : '"Times New Roman", Georgia, serif',
          }}
        >
          <div className="min-w-[420px] pb-2.5" style={{ borderBottom: borderCss }}>
            <div className="flex items-center justify-between gap-3">
              {hasAnyLogo && (
                <div
                  className="flex items-center justify-center shrink-0"
                  style={{ width: `${Math.max(logoPx + 6, 56)}px` }}
                >
                  {leftLogo && (
                    <img
                      src={leftLogo}
                      alt="Pratinjau Logo Kiri"
                      referrerPolicy="no-referrer"
                      style={{ width: `${logoPx}px`, height: `${logoPx}px`, objectFit: 'contain' }}
                    />
                  )}
                </div>
              )}

              <div className="flex-1 text-center leading-snug">
                {kopConfig.baris_atas_1 && (
                  <div className="text-[11px] font-bold tracking-wide text-slate-800 uppercase">
                    {kopConfig.baris_atas_1}
                  </div>
                )}
                {kopConfig.baris_atas_2 && (
                  <div className="text-[11px] font-semibold tracking-wide text-slate-700 uppercase">
                    {kopConfig.baris_atas_2}
                  </div>
                )}
                <div
                  className="text-sm sm:text-base font-bold tracking-wide uppercase"
                  style={{ color: accentColor }}
                >
                  {previewMadrasah.nama_madrasah.toUpperCase()}
                </div>
                {kopConfig.sub_judul && (
                  <div className="text-[11px] font-semibold text-slate-700">
                    {kopConfig.sub_judul}
                  </div>
                )}
                {identityLine && (
                  <div className="text-[11px] font-semibold text-slate-800">{identityLine}</div>
                )}
                {addrLine && <div className="text-[10.5px] text-slate-600">{addrLine}</div>}
                {contactLine && <div className="text-[10.5px] text-slate-600">{contactLine}</div>}
              </div>

              {hasAnyLogo && (
                <div
                  className="flex items-center justify-center shrink-0"
                  style={{ width: `${Math.max(logoPx + 6, 56)}px` }}
                >
                  {rightLogo && (
                    <img
                      src={rightLogo}
                      alt="Pratinjau Logo Kanan"
                      referrerPolicy="no-referrer"
                      style={{ width: `${logoPx}px`, height: `${logoPx}px`, objectFit: 'contain' }}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
