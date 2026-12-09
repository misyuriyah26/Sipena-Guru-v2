import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  FileText,
  GitBranch,
  History,
  LayoutTemplate,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { curriculumDataService, listRelationships } from '../services/curriculumDataService';
import { settingsService } from '../services/settingsService';
import type {
  AiGeneration,
  DocumentBlock,
  DocumentRelationship,
  TemplateDesignStyle,
  TemplateRecord,
} from '../types/database';
import { TEMPLATE_CATEGORIES, TEMPLATE_DESIGN_STYLES } from '../utils/constants';
import { extractErrorMessage, formatDateTimeId } from '../utils/format';

type TabKey = 'templates' | 'lineage' | 'ai-logs';

interface PresetTemplate {
  nama_template: string;
  jenis_dokumen: string;
  design_style: TemplateDesignStyle;
  deskripsi: string;
  struktur_bagian: string[];
  catatan_format: string;
}

const MI_PRESET_TEMPLATES: PresetTemplate[] = [
  {
    nama_template: 'Template CP Kemenag KMA 450/2024',
    jenis_dokumen: 'CP',
    design_style: 'Madrasah',
    deskripsi: 'Pemetaan elemen dan capaian pembelajaran per fase (A, B, atau C) MI.',
    struktur_bagian: ['Identitas Fase & Mata Pelajaran', 'Ringkasan CP', 'Tabel Elemen & Capaian Pembelajaran'],
    catatan_format: 'Cantumkan kode fase dan acuan kurikulum resmi Kemenag RI.',
  },
  {
    nama_template: 'Template TP Terukur (KKO Taksonomi)',
    jenis_dokumen: 'TP',
    design_style: 'Formal',
    deskripsi: 'Penurunan tujuan pembelajaran dari CP dengan kata kerja operasional dan estimasi JP.',
    struktur_bagian: ['Identitas Materi Pokok', 'Tabel Kode TP, KKO & Indikator Ketercapaian', 'Estimasi JP'],
    catatan_format: 'Gunakan KKO spesifik sesuai tingkat kelas siswa MI.',
  },
  {
    nama_template: 'Template ATP Berjenjang Semester 1–2',
    jenis_dokumen: 'ATP',
    design_style: 'Modern',
    deskripsi: 'Urutan alur tujuan pembelajaran dari sederhana ke kompleks disertai prasyarat dan P5RA.',
    struktur_bagian: ['Identitas Alur & Total JP', 'Tabel Urutan TP Lintas Semester', 'Catatan Strategi Alur'],
    catatan_format: 'Urutkan materi secara logis dan progresif.',
  },
  {
    nama_template: 'Template PROTA Matriks Tahunan MI',
    jenis_dokumen: 'PROTA',
    design_style: 'Formal',
    deskripsi: 'Distribusi alokasi JP seluruh materi pokok Semester Ganjil & Genap dalam 1 tahun ajaran.',
    struktur_bagian: ['Identitas Tahun Pelajaran', 'Distribusi Materi Semester Ganjil', 'Distribusi Materi Semester Genap', 'Pengesahan Kepala Madrasah'],
    catatan_format: 'Pastikan total JP selaras dengan kalender pendidikan madrasah.',
  },
  {
    nama_template: 'Template PROMES Mingguan Efektif',
    jenis_dokumen: 'PROMES',
    design_style: 'Madrasah',
    deskripsi: 'Rincian program semester berbasis pekan efektif dan bulan pelaksanaan.',
    struktur_bagian: ['Rekap Hari & Pekan Efektif', 'Matriks Materi per Bulan & Minggu', 'Tanda Tangan Guru & Kepala MI'],
    catatan_format: 'Tandai pekan PAS/PAT dan libur hari besar Islam.',
  },
  {
    nama_template: 'Template Kalender Pendidikan Madrasah (Kemenag RI)',
    jenis_dokumen: 'Kalender Pendidikan',
    design_style: 'Madrasah',
    deskripsi: 'Rekapitulasi hari efektif, pekan efektif bulanan, dan agenda penting madrasah selama 1 tahun.',
    struktur_bagian: ['Identitas Madrasah & Tahun Pelajaran', 'Rekap Hari & Pekan Efektif Bulanan', 'Agenda Penting & Hari Libur Madrasah'],
    catatan_format: 'Cantumkan agenda PHBI, MATSAMA, STS, SAS, dan libur semester sesuai SK Kemenag.',
  },
  {
    nama_template: 'Template Rincian Pekan Efektif (RPE) MI',
    jenis_dokumen: 'RPE',
    design_style: 'Formal',
    deskripsi: 'Perhitungan pekan efektif, pekan tidak efektif, total jam efektif, jam cadangan, dan distribusi materi.',
    struktur_bagian: ['Distribusi Pekan per Bulan', 'Rincian Pekan Tidak Efektif', 'Rekap Pekan & Jam Efektif', 'Distribusi Alokasi JP ke Materi Pokok'],
    catatan_format: 'Pastikan total pekan efektif dikali JP per minggu selaras dengan distribusi materi.',
  },
  {
    nama_template: 'Template KKTP Rubrik & Interval Nilai',
    jenis_dokumen: 'KKTP',
    design_style: 'Minimalis',
    deskripsi: 'Kriteria ketercapaian tujuan pembelajaran berbasis rubrik 4 level atau interval nilai.',
    struktur_bagian: ['Acuan KKM & Pendekatan', 'Tabel Kriteria 4 Tingkat (Belum Muncul s.d. Mahir)', 'Tindak Lanjut Remedial & Pengayaan'],
    catatan_format: 'Gunakan deskripsi perilaku belajar siswa yang teramati.',
  },
  {
    nama_template: 'Standar Modul Ajar MI (KMA 450/2024)',
    jenis_dokumen: 'Modul Ajar',
    design_style: 'Madrasah',
    deskripsi: 'Struktur lengkap komponen Kemenag RI dengan integrasi P5RA dan diferensiasi.',
    struktur_bagian: ['Identitas Modul', 'Kompetensi Awal & P5RA', 'Tujuan & Pemahaman Bermakna', 'Kegiatan Pembelajaran', 'Asesmen & Refleksi', 'LKPD, Glosarium & Daftar Pustaka'],
    catatan_format: 'Sertakan kop surat resmi madrasah dan pembiasaan adab islami di pendahuluan.',
  },
  {
    nama_template: 'Paket Naskah Asesmen Formatif/Sumatif',
    jenis_dokumen: 'Asesmen',
    design_style: 'Formal',
    deskripsi: 'Naskah soal terstandar untuk evaluasi diagnostik, formatif, maupun sumatif.',
    struktur_bagian: ['Identitas Penilaian', 'Petunjuk Pengerjaan', 'Butir Soal Beragam Bentuk', 'Kunci Jawaban & Pedoman Penskoran'],
    catatan_format: 'Untuk Kelas 1-2 gunakan 3 opsi (A-C); Kelas 3-6 gunakan 4 opsi (A-D).',
  },
  {
    nama_template: 'Template Kisi-kisi Soal Terstandar MI',
    jenis_dokumen: 'Kisi-kisi',
    design_style: 'Formal',
    deskripsi: 'Matriks pemetaan TP, materi, indikator soal, level kognitif (L1-L3), dan nomor soal.',
    struktur_bagian: ['Identitas Mata Pelajaran & Jumlah Soal', 'Tabel Kisi-kisi Soal Lengkap', 'Pengesahan Penyusun'],
    catatan_format: 'Pastikan keseimbangan soal LOTS, MOTS, dan HOTS.',
  },
  {
    nama_template: 'Template Kartu Soal Bank Soal Madrasah',
    jenis_dokumen: 'Kartu Soal',
    design_style: 'Minimalis',
    deskripsi: 'Format kartu soal per butir berisi indikator, rumusan soal, kunci, dan skor maksimal.',
    struktur_bagian: ['Header Identitas Mata Pelajaran & Nomor Soal', 'Tujuan & Indikator Soal', 'Rumusan Soal & Kunci Jawaban'],
    catatan_format: 'Satu kartu merepresentasikan satu nomor soal secara rinci.',
  },
  {
    nama_template: 'Template LKPD Praktik & Diskusi MI',
    jenis_dokumen: 'LKPD',
    design_style: 'Modern',
    deskripsi: 'Lembar kerja ramah anak MI dengan panduan aktivitas individu dan kelompok.',
    struktur_bagian: ['Identitas Siswa', 'Tujuan Pembelajaran', 'Petunjuk & Alat Bahan', 'Materi Singkat', 'Aktivitas Individu & Kelompok', 'Pertanyaan Panduan & Refleksi'],
    catatan_format: 'Gunakan kalimat perintah singkat dan beri ruang kosong untuk jawaban siswa.',
  },
  {
    nama_template: 'Template Bahan Ajar Siswa & Glosarium',
    jenis_dokumen: 'Bahan Ajar',
    design_style: 'Modern',
    deskripsi: 'Handout atau modul bacaan siswa MI lengkap dengan contoh, latihan, dan glosarium.',
    struktur_bagian: ['Ringkasan Bab', 'Penjelasan Konsep & Contoh', 'Aktivitas Belajar', 'Latihan Soal & Glosarium', 'Rangkuman'],
    catatan_format: 'Gunakan bahasa komunikatif sesuai usia siswa MI.',
  },
  {
    nama_template: 'Template Jurnal Harian & Administrasi Guru',
    jenis_dokumen: 'Jurnal Guru',
    design_style: 'Minimalis',
    deskripsi: 'Format jurnal mengajar harian, daftar hadir, dan catatan pembiasaan siswa MI.',
    struktur_bagian: ['Identitas Kelas & Tanggal', 'Tabel Agenda & Ketuntasan Materi', 'Catatan Kejadian & Tindak Lanjut'],
    catatan_format: 'Catat siswa yang memerlukan pendampingan khusus.',
  },
  {
    nama_template: 'Template Laporan Hasil Belajar & Rapor Deskriptif',
    jenis_dokumen: 'Laporan Hasil Belajar',
    design_style: 'Madrasah',
    deskripsi: 'Rekap nilai formatif, sumatif, keterampilan, predikat, ketuntasan KKM, dan deskripsi capaian.',
    struktur_bagian: ['Identitas Kelas & Bobot Nilai', 'Tabel Rekap Nilai & Status KKTP', 'Deskripsi Capaian & Catatan Guru', 'Pengesahan Wali Kelas & Kepala MI'],
    catatan_format: 'Deskripsi capaian disusun objektif berdasarkan skor riil siswa.',
  },
];

const STYLE_VISUAL_META: Record<
  TemplateDesignStyle,
  {
    borderClass: string;
    badgeClass: string;
    fontLabel: string;
    previewBarClass: string;
    description: string;
  }
> = {
  Madrasah: {
    borderClass: 'border-emerald-300 dark:border-emerald-700/80',
    badgeClass: 'text-[#0f764a] dark:text-emerald-400',
    fontLabel: 'Times New Roman · Aksen Hijau Zamrud & Emas',
    previewBarClass: 'bg-[#0f764a]',
    description: 'Tampilan resmi bernuansa hijau madrasah dengan garis kop emas dan header tabel tegas.',
  },
  Formal: {
    borderClass: 'border-slate-300 dark:border-slate-700',
    badgeClass: 'text-slate-900 dark:text-slate-100',
    fontLabel: 'Times New Roman · Garis Ganda Resmi Dinas',
    previewBarClass: 'bg-slate-800',
    description: 'Tata letak klasik hitam-putih standar naskah dinas Kementerian Agama RI.',
  },
  Minimalis: {
    borderClass: 'border-slate-200 dark:border-slate-800',
    badgeClass: 'text-slate-700 dark:text-slate-300',
    fontLabel: 'Plus Jakarta Sans · Bersih & Ringan',
    previewBarClass: 'bg-slate-500',
    description: 'Spasi lega dengan garis pembatas halus untuk bahan bacaan, LKPD, dan catatan ringkas.',
  },
  Modern: {
    borderClass: 'border-teal-300 dark:border-teal-700/80',
    badgeClass: 'text-teal-700 dark:text-teal-400',
    fontLabel: 'Plus Jakarta Sans · Kontemporer Teal',
    previewBarClass: 'bg-teal-700',
    description: 'Tipografi modern beraksen teal terstruktur untuk modul ajar dan portofolio kreatif.',
  },
};

export function TemplatesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<TabKey>('templates');
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<TemplateRecord[]>([]);
  const [relationships, setRelationships] = useState<DocumentRelationship[]>([]);
  const [aiLogs, setAiLogs] = useState<AiGeneration[]>([]);
  const [defaultDesignStyle, setDefaultDesignStyle] = useState<TemplateDesignStyle>('Madrasah');

  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [styleFilter, setStyleFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TemplateRecord | null>(null);
  const [namaTemplate, setNamaTemplate] = useState('');
  const [jenisDokumen, setJenisDokumen] = useState('Modul Ajar');
  const [designStyle, setDesignStyle] = useState<TemplateDesignStyle>('Madrasah');
  const [deskripsi, setDeskripsi] = useState('');
  const [strukturText, setStrukturText] = useState('');
  const [catatanFormat, setCatatanFormat] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [saving, setSaving] = useState(false);

  const [previewSample, setPreviewSample] = useState<{
    title: string;
    style: TemplateDesignStyle;
    blocks: DocumentBlock[];
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<TemplateRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [tpls, rels, logs, settings] = await Promise.all([
        curriculumDataService.listTemplates(user.uid),
        listRelationships(user.uid),
        aiService.listGenerationHistory(user.uid),
        settingsService.getOrCreate(user.uid),
      ]);
      setTemplates(tpls);
      setRelationships(rels);
      setAiLogs(logs);
      setDefaultDesignStyle(settings.default_template_style || 'Madrasah');
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat template & riwayat',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (categoryFilter && t.jenis_dokumen !== categoryFilter) return false;
      if (styleFilter && t.design_style !== styleFilter) return false;
      return true;
    });
  }, [templates, categoryFilter, styleFilter]);

  const filteredPresets = useMemo(() => {
    return MI_PRESET_TEMPLATES.filter((p) => {
      if (categoryFilter && p.jenis_dokumen !== categoryFilter) return false;
      if (styleFilter && p.design_style !== styleFilter) return false;
      return true;
    });
  }, [categoryFilter, styleFilter]);

  const handleSetDefaultStyle = async (style: TemplateDesignStyle) => {
    if (!user) return;
    try {
      await settingsService.update(user.uid, { default_template_style: style });
      setDefaultDesignStyle(style);
      showToast({
        variant: 'success',
        title: `Desain "${style}" dijadikan bawaan`,
        description: 'Seluruh ekspor Word (.docx) dan PDF berikutnya akan menggunakan gaya ini secara default.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengubah gaya bawaan',
        description: extractErrorMessage(err),
      });
    }
  };

  const openPreviewSample = (item: {
    nama_template: string;
    jenis_dokumen: string;
    design_style: TemplateDesignStyle;
    deskripsi?: string | null;
    struktur_bagian: string[];
    catatan_format?: string | null;
  }) => {
    const sampleBlocks: DocumentBlock[] = [
      {
        id: 'tpl-meta',
        type: 'table',
        title: `Pratinjau Struktur ${item.jenis_dokumen}`,
        headers: ['Komponen', 'Keterangan Template'],
        rows: [
          ['Nama Template', item.nama_template],
          ['Kategori Dokumen', item.jenis_dokumen],
          ['Gaya Desain', item.design_style],
          ['Catatan Format', item.catatan_format || 'Standar resmi Madrasah Ibtidaiyah'],
        ],
      },
      {
        id: 'tpl-desc-h',
        type: 'heading',
        title: 'Deskripsi Penggunaan',
      },
      {
        id: 'tpl-desc-p',
        type: 'paragraph',
        text: item.deskripsi || 'Template struktur perangkat ajar Madrasah Ibtidaiyah.',
      },
      {
        id: 'tpl-sec-h',
        type: 'heading',
        title: 'Susunan Bagian Dokumen',
      },
      {
        id: 'tpl-sec-list',
        type: 'list',
        items:
          item.struktur_bagian.length > 0
            ? item.struktur_bagian
            : ['Identitas Perangkat', 'Kompetensi & Tujuan', 'Isi Utama', 'Penutup & Pengesahan'],
      },
    ];
    setPreviewSample({
      title: item.nama_template,
      style: item.design_style,
      blocks: sampleBlocks,
    });
  };

  const openCreateModal = () => {
    setEditing(null);
    setNamaTemplate('');
    setJenisDokumen(categoryFilter || 'Modul Ajar');
    setDesignStyle(defaultDesignStyle);
    setDeskripsi('');
    setStrukturText('');
    setCatatanFormat('');
    setIsDefault(false);
    setModalOpen(true);
  };

  const openEditModal = (tpl: TemplateRecord) => {
    setEditing(tpl);
    setNamaTemplate(tpl.nama_template);
    setJenisDokumen(tpl.jenis_dokumen);
    setDesignStyle(tpl.design_style || 'Madrasah');
    setDeskripsi(tpl.deskripsi || '');
    setStrukturText(tpl.struktur_bagian.join('\n'));
    setCatatanFormat(tpl.catatan_format || '');
    setIsDefault(tpl.is_default);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (namaTemplate.trim().length < 2) {
      showToast({ variant: 'error', title: 'Nama template minimal 2 karakter.' });
      return;
    }
    setSaving(true);
    try {
      await curriculumDataService.saveTemplate(
        user.uid,
        {
          nama_template: namaTemplate,
          jenis_dokumen: jenisDokumen,
          design_style: designStyle,
          deskripsi: deskripsi || null,
          struktur_bagian: strukturText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          catatan_format: catatanFormat || null,
          is_default: isDefault,
        },
        editing?.id
      );
      setModalOpen(false);
      await loadAll();
      showToast({
        variant: 'success',
        title: editing ? 'Template diperbarui' : 'Template disimpan',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan template',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleInstallPreset = async (preset: PresetTemplate) => {
    if (!user) return;
    try {
      await curriculumDataService.saveTemplate(user.uid, {
        ...preset,
        is_default: true,
      });
      await loadAll();
      showToast({ variant: 'success', title: `Template "${preset.nama_template}" ditambahkan` });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menambahkan preset',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeTemplate(deleteTarget.id);
      await loadAll();
      showToast({ variant: 'success', title: 'Template dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus template',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Galeri Template Dokumen &amp; Keterhubungan
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pilih desain tampilan ekspor (Formal, Minimalis, Modern, Madrasah), kelola 14 kategori template MI, dan pantau relasi perangkat ajar.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
          {[
            { key: 'templates' as const, label: `Galeri Template (${templates.length})`, icon: LayoutTemplate },
            { key: 'lineage' as const, label: `Keterhubungan (${relationships.length})`, icon: GitBranch },
            { key: 'ai-logs' as const, label: `Riwayat AI (${aiLogs.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeTab === tab.key ? 'bg-[#0f764a] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <LoadingState rows={4} />
      ) : activeTab === 'templates' ? (
        <div className="space-y-6">
          {/* 4 Design Styles Gallery */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  4 Tema Desain Ekspor Dokumen (Word .docx &amp; PDF)
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Desain bawaan aktif: <strong className="text-[#0f764a] dark:text-emerald-400">{defaultDesignStyle}</strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {TEMPLATE_DESIGN_STYLES.map((style) => {
                const isActive = defaultDesignStyle === style.value;
                const visual = STYLE_VISUAL_META[style.value];
                return (
                  <div
                    key={style.value}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                      isActive
                        ? `${visual.borderClass} bg-emerald-50/30 dark:bg-emerald-950/30 ring-1 ring-[#0f764a]/30`
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/45'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className={`h-1.5 w-12 rounded-full ${visual.previewBarClass}`} />
                      <div className="flex items-center justify-between gap-2">
                        <h3 className={`text-sm font-bold ${visual.badgeClass}`}>{style.label}</h3>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f764a] dark:text-emerald-400">
                            <Check className="h-3 w-3" /> Bawaan
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{visual.fontLabel}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{visual.description}</p>
                    </div>
                    <Button
                      size="sm"
                      variant={isActive ? 'primary' : 'outline'}
                      onClick={() => handleSetDefaultStyle(style.value)}
                    >
                      {isActive ? 'Aktif Sebagai Bawaan' : 'Gunakan Desain Ini'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Filter Bar for 14 Categories + 4 Design Styles */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 max-w-2xl">
              <Select
                aria-label="Filter Kategori Template"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                placeholder="Semua 14 Kategori Dokumen"
                options={TEMPLATE_CATEGORIES.map((c) => ({ value: c, label: `Template ${c}` }))}
              />
              <Select
                aria-label="Filter Gaya Desain"
                value={styleFilter}
                onChange={(e) => setStyleFilter(e.target.value)}
                placeholder="Semua Gaya Desain"
                options={TEMPLATE_DESIGN_STYLES.map((s) => ({ value: s.value, label: `Desain ${s.label}` }))}
              />
            </div>

            <div className="flex items-center gap-2">
              {(categoryFilter || styleFilter) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setCategoryFilter('');
                    setStyleFilter('');
                  }}
                >
                  Reset Filter
                </Button>
              )}
              <Button onClick={openCreateModal} icon={<Plus className="h-4 w-4" />}>
                Buat Template Baru
              </Button>
            </div>
          </div>

          {/* Saved Personal Templates */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Template Pribadi Tersimpan ({filteredTemplates.length})
            </h2>
            {filteredTemplates.length === 0 ? (
              <EmptyState
                icon={<LayoutTemplate className="h-6 w-6" />}
                title={
                  templates.length === 0
                    ? 'Belum ada template pribadi tersimpan'
                    : 'Tidak ada template pribadi yang cocok dengan filter'
                }
                description="Buat template struktur dokumen Anda sendiri atau instal salah satu dari 14 kategori template standar MI di bawah ini."
                action={
                  <Button size="sm" onClick={openCreateModal} icon={<Plus className="h-4 w-4" />}>
                    Tambah Template Baru
                  </Button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTemplates.map((tpl) => (
                  <article
                    key={tpl.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#0f764a] dark:text-emerald-400">
                          {tpl.jenis_dokumen} · {tpl.design_style}
                          {tpl.is_default ? ' · Standar Aktif' : ''}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(tpl)}
                            className="p-1.5 rounded text-slate-400 hover:text-[#0f764a] dark:hover:text-emerald-400 cursor-pointer"
                            title="Edit template"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tpl)}
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            title="Hapus template"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{tpl.nama_template}</h3>
                      {tpl.deskripsi && <p className="text-xs text-slate-600 dark:text-slate-300">{tpl.deskripsi}</p>}
                      {tpl.struktur_bagian.length > 0 && (
                        <ol className="text-xs text-slate-600 dark:text-slate-300 list-decimal pl-4 space-y-0.5 pt-1">
                          {tpl.struktur_bagian.slice(0, 5).map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                          {tpl.struktur_bagian.length > 5 && (
                            <li className="text-slate-400">
                              +{tpl.struktur_bagian.length - 5} bagian lainnya
                            </li>
                          )}
                        </ol>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2.5">
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTimeId(tpl.updatedAt)}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openPreviewSample(tpl)}
                      >
                        Pratinjau &amp; Ekspor
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 14-Category MI Standard Presets */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Katalog 14 Kategori Template Standar Madrasah Ibtidaiyah ({filteredPresets.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Mencakup CP, TP, ATP, PROTA, PROMES, KKTP, Modul Ajar, Asesmen, Kisi-kisi, Kartu Soal, LKPD, Bahan Ajar, Jurnal Guru, dan Laporan Hasil Belajar.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredPresets.map((preset) => (
                <div
                  key={preset.nama_template}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span className="text-[#a87b1b] dark:text-amber-400">Template {preset.jenis_dokumen}</span>
                      <span className="text-slate-500 dark:text-slate-400">Desain {preset.design_style}</span>
                    </div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{preset.nama_template}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{preset.deskripsi}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bagian: {preset.struktur_bagian.slice(0, 3).join(' · ')}
                      {preset.struktur_bagian.length > 3 ? '...' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openPreviewSample(preset)}
                    >
                      Pratinjau
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleInstallPreset(preset)}
                      icon={<Sparkles className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    >
                      Simpan ke Koleksi
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : activeTab === 'lineage' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {relationships.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<GitBranch className="h-6 w-6" />}
                title="Belum ada keterhubungan dokumen"
                description="Saat Anda menurunkan TP dari CP, ATP dari TP, atau Modul Ajar dari ATP, hubungan sinkronisasi akan tercatat di sini."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="p-3 text-left">Dokumen Induk (Sumber)</th>
                    <th className="p-3 text-left">Dokumen Turunan (Target)</th>
                    <th className="p-3 text-left">Terakhir Disinkronkan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {relationships.map((rel) => (
                    <tr key={rel.id}>
                      <td className="p-3">
                        <span className="font-semibold text-[#0f764a] dark:text-emerald-400">{rel.source_type}</span> ·{' '}
                        <span className="text-slate-900 dark:text-slate-100">{rel.source_title || rel.source_id}</span>
                      </td>
                      <td className="p-3">
                        <span className="font-semibold text-[#a87b1b] dark:text-amber-400">{rel.target_type}</span> ·{' '}
                        <span className="text-slate-900 dark:text-slate-100">{rel.target_title || rel.target_id}</span>
                      </td>
                      <td className="p-3 text-slate-500 dark:text-slate-400 tabular-nums">{formatDateTimeId(rel.synced_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {aiLogs.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<FileText className="h-6 w-6" />}
                title="Belum ada riwayat pembuatan AI"
                description="Setiap proses pembuatan atau revisi perangkat ajar dengan Gemini AI akan tercatat di sini."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="p-3 text-left">Waktu</th>
                    <th className="p-3 text-left">Jenis Dokumen</th>
                    <th className="p-3 text-left">Ringkasan Instruksi</th>
                    <th className="p-3 text-left">Model</th>
                    <th className="p-3 text-left">Durasi</th>
                    <th className="p-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aiLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {formatDateTimeId(log.createdAt)}
                      </td>
                      <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">{log.jenis_dokumen}</td>
                      <td className="p-3 text-slate-600 dark:text-slate-300 max-w-md truncate">{log.prompt_summary || '—'}</td>
                      <td className="p-3 font-mono text-slate-700 dark:text-slate-300">{log.model_name}</td>
                      <td className="p-3 tabular-nums text-slate-600 dark:text-slate-300">
                        {log.duration_ms ? `${(log.duration_ms / 1000).toFixed(1)} dtk` : '—'}
                      </td>
                      <td className="p-3">
                        <span
                          className={`font-semibold ${
                            log.status === 'success'
                              ? 'text-[#0f764a] dark:text-emerald-400'
                              : log.status === 'error'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {log.status === 'success' ? 'Berhasil' : log.status === 'error' ? 'Gagal' : 'Proses'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Template Dokumen' : 'Buat Template Dokumen Baru'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Nama Template"
                required
                placeholder="Misal: Format Modul Ajar Fikih MI"
                value={namaTemplate}
                onChange={(e) => setNamaTemplate(e.target.value)}
              />
            </div>
            <Select
              label="Kategori Dokumen (14 Pilihan)"
              value={jenisDokumen}
              onChange={(e) => setJenisDokumen(e.target.value)}
              options={TEMPLATE_CATEGORIES.map((k) => ({ value: k, label: k }))}
            />
            <Select
              label="Desain Tampilan Ekspor"
              value={designStyle}
              onChange={(e) => setDesignStyle(e.target.value as TemplateDesignStyle)}
              options={TEMPLATE_DESIGN_STYLES.map((s) => ({ value: s.value, label: s.label }))}
            />
          </div>
          <Input
            label="Deskripsi Singkat"
            placeholder="Keterangan penggunaan template..."
            value={deskripsi}
            onChange={(e) => setDeskripsi(e.target.value)}
          />
          <Textarea
            label="Susunan Struktur Bagian (satu bagian per baris)"
            rows={5}
            placeholder={'Identitas\nTujuan Pembelajaran\nLangkah Kegiatan\nAsesmen'}
            value={strukturText}
            onChange={(e) => setStrukturText(e.target.value)}
          />
          <Textarea
            label="Catatan Format & Gaya Penulisan"
            rows={3}
            placeholder="Catatan khusus kop surat, huruf, atau istilah kurikulum..."
            value={catatanFormat}
            onChange={(e) => setCatatanFormat(e.target.value)}
          />
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400"
            />
            <span>Jadikan sebagai template standar untuk kategori dokumen ini</span>
          </label>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              Simpan Template
            </Button>
          </div>
        </form>
      </Modal>

      {previewSample && (
        <PrintPreviewModal
          open={Boolean(previewSample)}
          onClose={() => setPreviewSample(null)}
          title={previewSample.title}
          subtitle={`Pratinjau Desain ${previewSample.style}`}
          blocks={previewSample.blocks}
          defaultDesignStyle={previewSample.style}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Template?"
        description={`Apakah Anda yakin ingin menghapus template "${deleteTarget?.nama_template || ''}"?`}
      />
    </div>
  );
}
