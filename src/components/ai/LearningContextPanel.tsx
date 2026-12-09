import { useEffect, useState } from 'react';
import {
  BookOpenCheck,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  FileUp,
  Link2,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useLearningContext } from '../../hooks/useLearningContext';
import { useToast } from '../../hooks/useToast';
import type { DepthLevel, FaseType, SemesterType } from '../../types/database';
import { getPresetModelsForProvider } from '../../utils/aiProviders';
import {
  CURRICULUM_SELECT_GROUPS,
  CUSTOM_OPTION_VALUE,
  DEFAULT_CURRICULUM_LABEL,
  LEARNING_METHOD_PRESETS,
  LEARNING_MODEL_SELECT_GROUPS,
  getCurriculumSpec,
  getLearningModelSpec,
} from '../../utils/constants';
import { resolveCurriculumProfile } from '../../utils/curriculumProfiles';
import { extractErrorMessage, formatClassLabel } from '../../utils/format';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { ReferenceDocumentModal } from './ReferenceDocumentModal';

export type GeneratorContextMode =
  | 'kalender-pendidikan'
  | 'rpe'
  | 'cp'
  | 'tp'
  | 'atp'
  | 'prota'
  | 'promes'
  | 'kktp'
  | 'modul-ajar'
  | 'asesmen'
  | 'lkpd'
  | 'bahan-ajar'
  | 'administrasi-guru'
  | 'general';

interface ModeFieldConfig {
  badgeLabel: string;
  hint: string;
  annualScope?: boolean;
  showSemester: boolean;
  showMateriPokok: boolean;
  materiLabel?: string;
  materiPlaceholder?: string;
  showAlokasiJp: boolean;
  jpLabel?: string;
  showPertemuan: boolean;
  showModelMetode: boolean;
  showReferensiCp: boolean;
  referensiCpLabel?: string;
  referensiCpPlaceholder?: string;
  showTujuanPembelajaran: boolean;
  tujuanLabel?: string;
  tujuanPlaceholder?: string;
  showKarakteristik: boolean;
  karakteristikLabel?: string;
  karakteristikPlaceholder?: string;
  catatanLabel?: string;
  catatanPlaceholder?: string;
}

const MODE_CONTEXT_CONFIG: Record<GeneratorContextMode, ModeFieldConfig> = {
  'kalender-pendidikan': {
    badgeLabel: 'Konteks Kalender Pendidikan',
    hint: 'Kalender Pendidikan mengacu pada identitas Madrasah, Tahun Pelajaran, dan Kurikulum aktif. Cakupan tahun/semester dan sistem hari belajar (5/6 hari) diatur langsung di bawah.',
    annualScope: true,
    showSemester: false,
    showMateriPokok: false,
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: false,
    showKarakteristik: false,
    catatanLabel: 'Catatan Hari Libur & Agenda Khusus Madrasah',
    catatanPlaceholder:
      'Misal: Haflah akhirussanah, pekan maulid/pondok Ramadhan, atau jadwal libur lokal madrasah...',
  },
  rpe: {
    badgeLabel: 'Konteks RPE (Pekan Efektif)',
    hint: 'RPE menghitung pekan efektif & jam pelajaran mata pelajaran berdasarkan Kalender Pendidikan. Beban JP/minggu dan jam cadangan diatur pada panel pengaturan RPE.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Garis Besar Materi / Bab Semester (Opsional)',
    materiPlaceholder:
      'Kosongkan agar AI mengisi otomatis sesuai mapel & fase, atau tuliskan daftar bab utama...',
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Ringkasan TP / Materi Acuan (Opsional)',
    tujuanPlaceholder: 'Otomatis atau tuliskan garis besar TP untuk distribusi pekan ke materi...',
    showKarakteristik: false,
    catatanLabel: 'Catatan Agenda Madrasah & Cadangan JP',
    catatanPlaceholder:
      'Misal: Kegiatan proyek P5RA, ulangan harian terpadu, atau hari libur khusus madrasah...',
  },
  cp: {
    badgeLabel: 'Konteks CP (Per Fase)',
    hint: 'CP disusun berdasarkan Fase, Mata Pelajaran, dan Kurikulum. Kolom semester, materi harian, dan sintaks pembelajaran disembunyikan karena tidak diperlukan pada tahap ini.',
    annualScope: true,
    showSemester: false,
    showMateriPokok: false,
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: true,
    referensiCpLabel: 'Draf / Referensi Resmi CP (Opsional)',
    referensiCpPlaceholder:
      'Tempelkan salinan resmi CP (BSKAP/KMA) jika ingin AI merapikan atau memetakannya ke elemen...',
    showTujuanPembelajaran: false,
    showKarakteristik: false,
    catatanLabel: 'Catatan Khusus Penyusunan CP',
    catatanPlaceholder:
      'Misal: Tekankan muatan lokal madrasah, integrasi adab islami, atau fokus elemen tertentu...',
  },
  tp: {
    badgeLabel: 'Konteks TP (Turunan CP)',
    hint: 'TP diturunkan dari CP Induk. Pastikan Acuan CP terisi (otomatis dari CP Induk) serta lengkapi lingkup materi bila menyusun TP per bab.',
    annualScope: true,
    showSemester: false,
    showMateriPokok: true,
    materiLabel: 'Lingkup Materi / Bab (Jika Per Bab)',
    materiPlaceholder: 'Kosongkan untuk 1 tahun penuh, atau isi misal: Bab 2 — Shalat Berjamaah',
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: true,
    referensiCpLabel: 'Acuan Capaian Pembelajaran (CP)',
    referensiCpPlaceholder:
      'Otomatis terisi saat memilih CP Induk di bawah, atau tempelkan bunyi CP acuan secara manual...',
    showTujuanPembelajaran: false,
    showKarakteristik: true,
    karakteristikLabel: 'Karakteristik & Kesiapan Siswa (Opsional)',
    karakteristikPlaceholder:
      'Misal: Kemampuan awal membaca teks Arab/Latin, kesiapan belajar, atau kebutuhan khusus kelas...',
    catatanLabel: 'Catatan Penyusunan TP',
    catatanPlaceholder: 'Misal: Gunakan KKO bertahap C1–C4 yang sesuai untuk usia siswa MI...',
  },
  atp: {
    badgeLabel: 'Konteks ATP (1 Tahun)',
    hint: 'ATP mengurutkan TP untuk 1 tahun penuh (Ganjil & Genap). Fokus pada Target Total JP Tahunan serta acuan TP/CP.',
    annualScope: true,
    showSemester: false,
    showMateriPokok: false,
    showAlokasiJp: true,
    jpLabel: 'Target Total JP Tahunan (Opsional)',
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: true,
    referensiCpLabel: 'Acuan Capaian Pembelajaran (CP)',
    referensiCpPlaceholder: 'Otomatis terisi dari CP Induk atau biarkan mengikuti TP Induk...',
    showTujuanPembelajaran: true,
    tujuanLabel: 'Daftar Tujuan Pembelajaran (TP) Acuan',
    tujuanPlaceholder:
      'Otomatis terisi saat memilih Sumber TP di bawah, atau tempel daftar TP yang akan diurutkan...',
    showKarakteristik: false,
    catatanLabel: 'Catatan Pengurutan Alur (Ganjil → Genap)',
    catatanPlaceholder:
      'Misal: Dahulukan materi prasyarat dasar di Semester Ganjil dan praktik proyek di Semester Genap...',
  },
  prota: {
    badgeLabel: 'Konteks PROTA (Tahunan)',
    hint: 'PROTA membagi distribusi topik dan alokasi JP selama 1 tahun pelajaran (Semester Ganjil & Genap).',
    annualScope: true,
    showSemester: false,
    showMateriPokok: false,
    showAlokasiJp: true,
    jpLabel: 'Target Total JP Tahunan',
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Ringkasan TP / Topik Tahunan (Otomatis dari ATP)',
    tujuanPlaceholder:
      'Otomatis terisi saat memilih Sumber ATP, atau tuliskan garis besar materi/TP selama 1 tahun...',
    showKarakteristik: false,
    catatanLabel: 'Catatan Kalender & Distribusi JP Tahunan',
    catatanPlaceholder:
      'Misal: Sisihkan cadangan JP untuk asesmen sumatif tengah/akhir semester dan kegiatan P5RA/madrasah...',
  },
  promes: {
    badgeLabel: 'Konteks PROMES (Semester)',
    hint: 'PROMES menjadwalkan materi ke minggu efektif pada semester aktif berdasarkan PROTA atau ATP induk.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: false,
    showAlokasiJp: true,
    jpLabel: 'Target JP Semester Aktif',
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Daftar TP / Topik Semester (Otomatis dari PROTA/ATP)',
    tujuanPlaceholder:
      'Otomatis terisi dari PROTA/ATP untuk semester terpilih, atau tuliskan daftar TP semester ini...',
    showKarakteristik: false,
    catatanLabel: 'Catatan Kalender Pendidikan Semester',
    catatanPlaceholder:
      'Misal: Hari efektif madrasah, pekan PTS/PAS, libur hari besar Islam/nasional...',
  },
  kktp: {
    badgeLabel: 'Konteks KKTP',
    hint: 'KKTP menyusun indikator ketercapaian dan rubrik dari setiap butir TP pada dokumen TP Induk.',
    annualScope: true,
    showSemester: false,
    showMateriPokok: true,
    materiLabel: 'Lingkup Materi / Bab Acuan (Opsional)',
    materiPlaceholder: 'Contoh: Ketentuan Shalat Berjamaah & Hikmahnya',
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Daftar TP Acuan (Otomatis dari Sumber TP)',
    tujuanPlaceholder: 'Pilih Sumber TP di bawah atau tuliskan TP yang akan dibuatkan kriteria KKTP...',
    showKarakteristik: true,
    karakteristikLabel: 'Karakteristik & Kesiapan Belajar Siswa',
    karakteristikPlaceholder:
      'Misal: Variasi kemampuan siswa sehingga butuh pembedaan deskripsi Belum Muncul – Mahir...',
    catatanLabel: 'Catatan Standar Penilaian Madrasah',
    catatanPlaceholder: 'Misal: Penekanan observasi praktik ibadah, sikap, atau asesmen kinerja...',
  },
  'modul-ajar': {
    badgeLabel: 'Konteks Modul Ajar (Lengkap)',
    hint: 'Modul Ajar 25 komponen memakai seluruh konteks: alokasi JP, pertemuan, model/metode, CP/TP, serta karakteristik peserta didik.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Materi Pokok atau Bab',
    materiPlaceholder: 'Contoh: Bab 2 — Ketentuan Shalat Berjamaah',
    showAlokasiJp: true,
    jpLabel: 'Alokasi Waktu (JP)',
    showPertemuan: true,
    showModelMetode: true,
    showReferensiCp: true,
    referensiCpLabel: 'Capaian Pembelajaran / Referensi CP',
    referensiCpPlaceholder: 'Tempelkan bunyi Capaian Pembelajaran atau pilih Sumber CP di bawah...',
    showTujuanPembelajaran: true,
    tujuanLabel: 'Tujuan Pembelajaran (TP) Acuan',
    tujuanPlaceholder: 'Otomatis terisi saat memilih TP/ATP di bawah, atau tuliskan TP modul ini...',
    showKarakteristik: true,
    karakteristikLabel: 'Karakteristik Peserta Didik',
    karakteristikPlaceholder:
      'Kondisi kelas, kesiapan belajar, gaya belajar (visual/auditori/kinestetik), kebutuhan khusus siswa MI...',
    catatanLabel: 'Catatan Tambahan & Pembiasaan Adab',
    catatanPlaceholder: 'Permintaan khusus, kearifan lokal madrasah, atau pembiasaan akhlak mulia...',
  },
  asesmen: {
    badgeLabel: 'Konteks Asesmen',
    hint: 'Asesmen memerlukan Materi Pokok, Tujuan Pembelajaran yang diukur, serta profil kesiapan siswa agar tingkat kesulitan soal tepat.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Materi Pokok yang Diujikan',
    materiPlaceholder: 'Otomatis terisi saat memilih Modul Ajar, atau isi topik yang diujikan...',
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Tujuan Pembelajaran (TP) yang Diukur',
    tujuanPlaceholder:
      'Otomatis tersinkron dari Modul Ajar / TP sumber, atau tuliskan TP yang ingin diuji...',
    showKarakteristik: true,
    karakteristikLabel: 'Level Kesiapan & Karakteristik Siswa',
    karakteristikPlaceholder:
      'Misal: Kemampuan literasi membaca siswa kelas awal, siswa butuh stimulus gambar/cerita sederhana...',
    catatanLabel: 'Catatan Penyusunan Soal',
    catatanPlaceholder:
      'Misal: Gunakan konteks kehidupan madrasah sehari-hari, hindari kalimat ambigu...',
  },
  lkpd: {
    badgeLabel: 'Konteks LKPD',
    hint: 'LKPD memerlukan topik kegiatan, estimasi waktu, model/metode belajar, TP, dan profil siswa MI agar langkah kerja aplikatif.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Topik / Materi Aktivitas LKPD',
    materiPlaceholder: 'Contoh: Praktik Tata Cara Wudhu yang Benar',
    showAlokasiJp: true,
    jpLabel: 'Estimasi Waktu Pengerjaan (JP)',
    showPertemuan: false,
    showModelMetode: true,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Tujuan Pembelajaran LKPD',
    tujuanPlaceholder: 'Otomatis tersinkron dari Modul Ajar sumber atau tuliskan TP aktivitas...',
    showKarakteristik: true,
    karakteristikLabel: 'Karakteristik & Gaya Belajar Siswa',
    karakteristikPlaceholder:
      'Misal: Siswa aktif menyukai praktik langsung, diskusi kelompok kecil, dan lembar bergambar...',
    catatanLabel: 'Catatan Aktivitas & Alat Bahan Madrasah',
    catatanPlaceholder: 'Misal: Gunakan alat sederhana yang mudah tersedia di kelas/madrasah...',
  },
  'bahan-ajar': {
    badgeLabel: 'Konteks Bahan Ajar',
    hint: 'Bahan Ajar menyesuaikan kedalaman bahasa dengan usia kelas/fase, bab pembahasan, TP, dan karakteristik peserta didik.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Bab / Pokok Bahasan',
    materiPlaceholder: 'Contoh: Bab 3 — Kisah Teladan Nabi Ibrahim AS',
    showAlokasiJp: false,
    showPertemuan: false,
    showModelMetode: false,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Tujuan Pembelajaran Acuan',
    tujuanPlaceholder: 'Otomatis tersinkron dari Modul Ajar sumber atau tuliskan TP bab ini...',
    showKarakteristik: true,
    karakteristikLabel: 'Profil Membaca & Minat Siswa MI',
    karakteristikPlaceholder:
      'Misal: Bahasa komunikatif, banyak contoh keseharian siswa, sertakan kisah teladan singkat...',
    catatanLabel: 'Catatan Pengayaan Materi & Nilai Islami',
    catatanPlaceholder:
      'Misal: Sertakan dalil/hadis singkat yang relevan (dengan terjemah ramah anak) dan pesan akhlak...',
  },
  'administrasi-guru': {
    badgeLabel: 'Konteks Administrasi Guru',
    hint: 'Administrasi guru menyesuaikan identitas madrasah, wali/guru, rombel, semester, materi berjalan, dan catatan kelas.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    materiLabel: 'Materi / Topik Pembelajaran Berjalan',
    materiPlaceholder: 'Contoh: Bab 2 — Ketentuan Shalat Berjamaah',
    showAlokasiJp: true,
    jpLabel: 'Alokasi Waktu (JP)',
    showPertemuan: true,
    showModelMetode: true,
    showReferensiCp: false,
    showTujuanPembelajaran: true,
    tujuanLabel: 'Tujuan Pembelajaran Terkait (Opsional)',
    tujuanPlaceholder: 'Tuliskan TP yang sedang dilaksanakan atau remedial/pengayaannya...',
    showKarakteristik: true,
    karakteristikLabel: 'Kondisi Kelas & Perkembangan Siswa',
    karakteristikPlaceholder:
      'Misal: Kehadiran siswa, kendala pemahaman di kelas, siswa yang perlu pendampingan khusus...',
    catatanLabel: 'Catatan Kejadian / Tindak Lanjut Guru',
    catatanPlaceholder: 'Misal: Catatan khusus pembinaan karakter, remedial, atau komunikasi wali murid...',
  },
  general: {
    badgeLabel: 'Konteks Lengkap',
    hint: 'Seluruh parameter konteks pembelajaran tersedia untuk diskusi atau pembuatan draf lintas perangkat ajar.',
    annualScope: false,
    showSemester: true,
    showMateriPokok: true,
    showAlokasiJp: true,
    showPertemuan: true,
    showModelMetode: true,
    showReferensiCp: true,
    showTujuanPembelajaran: true,
    showKarakteristik: true,
  },
};

interface LearningContextPanelProps {
  compactByDefault?: boolean;
  hideDepthAndModel?: boolean;
  mode?: GeneratorContextMode;
  linkedSourceLabel?: string;
}

export function LearningContextPanel({
  compactByDefault = false,
  hideDepthAndModel = false,
  mode = 'general',
  linkedSourceLabel,
}: LearningContextPanelProps) {
  const {
    madrasahs,
    teachers,
    years,
    classes,
    subjects,
    savedContexts,
    selectedContextId,
    selectedReferenceIds,
    referenceDocs,
    draftContext,
    setDraftContext,
    depth,
    setDepth,
    modelName,
    setModelName,
    selectSavedContext,
    saveCurrentContext,
    deleteSavedContext,
  } = useLearningContext();
  const { showToast } = useToast();

  const [expanded, setExpanded] = useState(!compactByDefault);
  const [showAllFields, setShowAllFields] = useState(false);
  const [savingCtx, setSavingCtx] = useState(false);
  const [deletingCtx, setDeletingCtx] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [forceCustomCurriculum, setForceCustomCurriculum] = useState(false);
  const [forceCustomModel, setForceCustomModel] = useState(false);
  const [forceCustomMethod, setForceCustomMethod] = useState(false);

  useEffect(() => {
    setForceCustomCurriculum(false);
    setForceCustomModel(false);
    setForceCustomMethod(false);
  }, [selectedContextId]);

  // Reset "show all" whenever navigating to a different generator mode
  useEffect(() => {
    setShowAllFields(false);
  }, [mode]);

  const modeCfg = MODE_CONTEXT_CONFIG[mode];
  const hasFilteredFields =
    mode !== 'general' && mode !== 'modul-ajar' && mode !== 'administrasi-guru';

  const vis = {
    semester: showAllFields || modeCfg.showSemester,
    materiPokok: showAllFields || modeCfg.showMateriPokok,
    alokasiJp: showAllFields || modeCfg.showAlokasiJp,
    pertemuan: showAllFields || modeCfg.showPertemuan,
    modelMetode: showAllFields || modeCfg.showModelMetode,
    referensiCp: showAllFields || modeCfg.showReferensiCp,
    tujuanPembelajaran: showAllFields || modeCfg.showTujuanPembelajaran,
    karakteristik: showAllFields || modeCfg.showKarakteristik,
  };

  const selectedSubject = subjects.find((s) => s.id === draftContext.subject_id);
  const selectedClass = classes.find((c) => c.id === draftContext.class_id);
  const selectedYear = years.find((y) => y.id === draftContext.academic_year_id);
  const curriculumProfile = resolveCurriculumProfile(draftContext.kurikulum);

  const curriculumSpec = getCurriculumSpec(draftContext.kurikulum);
  const isCustomCurriculum =
    forceCustomCurriculum ||
    (Boolean(draftContext.kurikulum?.trim()) && !curriculumSpec);

  const modelSpec = getLearningModelSpec(draftContext.model_pembelajaran);
  const isCustomModel =
    forceCustomModel ||
    (Boolean(draftContext.model_pembelajaran?.trim()) && !modelSpec);

  const methodPresetOptions = [
    ...(modelSpec &&
    !LEARNING_METHOD_PRESETS.some((p) => p.value === modelSpec.metodeRekomendasi)
      ? [
          {
            value: modelSpec.metodeRekomendasi,
            label: `Rekomendasi Model (${modelSpec.metodeRekomendasi.slice(0, 46)}${
              modelSpec.metodeRekomendasi.length > 46 ? '…' : ''
            })`,
          },
        ]
      : []),
    ...LEARNING_METHOD_PRESETS,
    { value: CUSTOM_OPTION_VALUE, label: 'Kustom (Ketik Metode Sendiri)...' },
  ];
  const matchedMethodPreset = methodPresetOptions.find(
    (opt) => opt.value !== CUSTOM_OPTION_VALUE && opt.value === draftContext.metode_pembelajaran
  );
  const isCustomMethod =
    forceCustomMethod ||
    (Boolean(draftContext.metode_pembelajaran?.trim()) && !matchedMethodPreset);

  const handleSave = async () => {
    setSavingCtx(true);
    try {
      const saved = await saveCurrentContext();
      showToast({
        variant: 'success',
        title: 'Konteks pembelajaran disimpan',
        description: `"${saved.nama_konteks}" siap dipakai lintas generator.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan konteks',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingCtx(false);
    }
  };

  const handleSaveAsNew = async () => {
    setSavingCtx(true);
    try {
      const label =
        draftContext.materi_pokok?.trim() ||
        `${selectedSubject?.nama_mapel || 'Mapel'} ${selectedClass ? `Kls ${selectedClass.tingkat}` : ''}`;
      const saved = await saveCurrentContext(label);
      showToast({
        variant: 'success',
        title: 'Konteks baru dibuat',
        description: `Tersimpan sebagai "${saved.nama_konteks}".`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal membuat konteks baru',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingCtx(false);
    }
  };

  const selectedSavedContext = savedContexts.find((c) => c.id === selectedContextId);

  const handleConfirmDeleteContext = async () => {
    if (!selectedContextId) return;
    const deletedLabel = selectedSavedContext?.nama_konteks || 'Konteks tersimpan';
    setDeletingCtx(true);
    try {
      await deleteSavedContext(selectedContextId);
      setConfirmDeleteOpen(false);
      showToast({
        variant: 'success',
        title: 'Konteks tersimpan dihapus',
        description: `"${deletedLabel}" telah dihapus dari daftar konteks tersimpan.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus konteks',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeletingCtx(false);
    }
  };

  const showSectionB =
    vis.semester || vis.materiPokok || vis.alokasiJp || vis.pertemuan || vis.modelMetode;

  const periodSummary = modeCfg.annualScope
    ? mode === 'cp'
      ? `Fase ${selectedClass?.fase || draftContext.fase}`
      : `1 Tahun (${selectedYear?.tahun_pelajaran || 'Ganjil & Genap'})`
    : `Semester ${draftContext.semester || selectedYear?.semester || 'Ganjil'}`;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
      {/* Header Strip */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 px-5 py-3.5 bg-slate-50/70 dark:bg-slate-800/55">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100/80 dark:bg-emerald-950/65 text-[#0f764a] dark:text-emerald-400 shrink-0">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {modeCfg.badgeLabel}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {curriculumProfile.shortLabel} ·{' '}
                {selectedSubject?.nama_mapel || 'Belum pilih mapel'} ·{' '}
                {selectedClass
                  ? `${formatClassLabel(selectedClass, 'paren')} · Fase ${selectedClass.fase}`
                  : `Fase ${draftContext.fase}`}{' '}
                · {periodSummary}
                {vis.materiPokok && draftContext.materi_pokok ? ` · ${draftContext.materi_pokok}` : ''}
              </span>
            </div>
            {linkedSourceLabel && (
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">
                <Link2 className="h-3 w-3 shrink-0" />
                <span className="truncate">{linkedSourceLabel}</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setRefModalOpen(true)}
            icon={<FileUp className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
          >
            Referensi ({selectedReferenceIds.length}/{referenceDocs.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setExpanded((v) => !v)}
            icon={expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          >
            {expanded ? 'Tutup Konteks' : 'Sesuaikan Konteks'}
          </Button>
        </div>
      </div>

      {/* Saved Context Bar + AI Depth/Model */}
      <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="w-full sm:w-72">
            <Select
              aria-label="Pilih Konteks Tersimpan"
              value={selectedContextId}
              onChange={(e) => selectSavedContext(e.target.value)}
              placeholder="Muat konteks tersimpan..."
              options={savedContexts.map((c) => ({
                value: c.id,
                label: c.nama_konteks || `${c.fase} · ${c.materi_pokok || 'Konteks'}`,
              }))}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={savingCtx}
            onClick={handleSave}
            icon={<Save className="h-3.5 w-3.5" />}
          >
            {selectedContextId ? 'Perbarui Konteks' : 'Simpan Konteks'}
          </Button>
          {selectedContextId && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={savingCtx || deletingCtx}
              onClick={handleSaveAsNew}
            >
              Simpan Sebagai Baru
            </Button>
          )}
          {savedContexts.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedContextId || savingCtx || deletingCtx}
              loading={deletingCtx}
              onClick={() => setConfirmDeleteOpen(true)}
              className="!border-red-200 !text-red-600 hover:!bg-red-50 hover:!border-red-300"
              title={
                selectedContextId
                  ? 'Hapus konteks tersimpan yang sedang dipilih'
                  : 'Pilih konteks tersimpan terlebih dahulu untuk menghapus'
              }
              icon={<Trash2 className="h-3.5 w-3.5" />}
            >
              Hapus Konteks
            </Button>
          )}
        </div>

        {!hideDepthAndModel && (
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-0.5">
              {(['Ringkas', 'Standar', 'Lengkap'] as DepthLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setDepth(lvl)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    depth === lvl
                      ? 'bg-[#0f764a] text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="w-52">
              <Select
                aria-label="Model AI"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                options={getPresetModelsForProvider('auto', modelName)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mode-Aware Editable Context Form */}
      {expanded && (
        <div className="p-5 space-y-5 bg-white dark:bg-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{modeCfg.hint}</p>
            {hasFilteredFields && (
              <button
                type="button"
                onClick={() => setShowAllFields((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-[#0f764a] dark:hover:border-emerald-500 hover:text-[#0f764a] dark:hover:text-emerald-400 cursor-pointer shrink-0"
              >
                {showAllFields ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    <span>Ringkas sesuai generator</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    <span>Tampilkan semua kolom</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Section A: Identitas Satuan, Kelas & Kurikulum */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              1. Identitas Madrasah, Kelas &amp; Kurikulum
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Nama Label Konteks"
                placeholder="Contoh: Fikih Kls 4 Bab Thaharah"
                value={draftContext.nama_konteks ?? ''}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, nama_konteks: e.target.value }))
                }
              />

              <Select
                label="Madrasah"
                value={draftContext.madrasah_id ?? ''}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, madrasah_id: e.target.value }))
                }
                placeholder="Pilih madrasah"
                options={madrasahs.map((m) => ({ value: m.id, label: m.nama_madrasah }))}
              />

              <Select
                label="Guru Penyusun"
                value={draftContext.teacher_id ?? ''}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, teacher_id: e.target.value }))
                }
                placeholder="Pilih guru"
                options={teachers.map((t) => ({ value: t.id, label: t.nama_lengkap }))}
              />

              <Select
                label="Tahun Pelajaran"
                value={draftContext.academic_year_id ?? ''}
                onChange={(e) => {
                  const yr = years.find((y) => y.id === e.target.value);
                  setDraftContext((prev) => ({
                    ...prev,
                    academic_year_id: e.target.value,
                    semester: yr?.semester ?? prev.semester,
                  }));
                }}
                placeholder="Pilih tahun pelajaran"
                options={years.map((y) => ({
                  value: y.id,
                  label: `${y.tahun_pelajaran} (${y.semester})`,
                }))}
              />

              <Select
                label="Kelas / Rombel"
                value={draftContext.class_id ?? ''}
                onChange={(e) => {
                  const cls = classes.find((c) => c.id === e.target.value);
                  setDraftContext((prev) => ({
                    ...prev,
                    class_id: e.target.value,
                    fase: cls?.fase ?? prev.fase,
                  }));
                }}
                placeholder="Pilih kelas"
                options={classes.map((c) => ({
                  value: c.id,
                  label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
                }))}
              />

              <Select
                label="Fase"
                value={draftContext.fase}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, fase: e.target.value as FaseType }))
                }
                options={[
                  { value: 'A', label: 'Fase A (Kelas 1–2)' },
                  { value: 'B', label: 'Fase B (Kelas 3–4)' },
                  { value: 'C', label: 'Fase C (Kelas 5–6)' },
                ]}
              />

              <Select
                label="Mata Pelajaran"
                value={draftContext.subject_id ?? ''}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, subject_id: e.target.value }))
                }
                placeholder="Pilih mata pelajaran"
                options={subjects.map((s) => ({ value: s.id, label: s.nama_mapel }))}
              />

              <div className="space-y-2">
                <Select
                  label="Kurikulum Acuan"
                  value={
                    isCustomCurriculum
                      ? CUSTOM_OPTION_VALUE
                      : draftContext.kurikulum || DEFAULT_CURRICULUM_LABEL
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === CUSTOM_OPTION_VALUE) {
                      setForceCustomCurriculum(true);
                      setDraftContext((prev) => ({
                        ...prev,
                        kurikulum: getCurriculumSpec(prev.kurikulum) ? '' : prev.kurikulum,
                      }));
                    } else {
                      setForceCustomCurriculum(false);
                      setDraftContext((prev) => ({ ...prev, kurikulum: val }));
                    }
                  }}
                  groups={CURRICULUM_SELECT_GROUPS}
                />
                {isCustomCurriculum && (
                  <Input
                    aria-label="Nama Kurikulum Kustom"
                    placeholder="Ketik acuan kurikulum kustom (misal: Kurikulum Terpadu Yayasan 2027)"
                    value={draftContext.kurikulum ?? ''}
                    onChange={(e) =>
                      setDraftContext((prev) => ({ ...prev, kurikulum: e.target.value }))
                    }
                  />
                )}
                {curriculumSpec && !isCustomCurriculum && (
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {curriculumSpec.regulasi}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Section B: Cakupan Waktu, Materi & Strategi Pembelajaran */}
          {showSectionB && (
            <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                2. Cakupan Waktu, Materi &amp; Strategi Pembelajaran
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {vis.semester && (
                  <Select
                    label="Semester"
                    value={draftContext.semester ?? 'Ganjil'}
                    onChange={(e) =>
                      setDraftContext((prev) => ({
                        ...prev,
                        semester: e.target.value as SemesterType,
                      }))
                    }
                    options={[
                      { value: 'Ganjil', label: 'Semester Ganjil' },
                      { value: 'Genap', label: 'Semester Genap' },
                    ]}
                  />
                )}

                {vis.materiPokok && (
                  <div className="sm:col-span-2">
                    <Input
                      label={modeCfg.materiLabel || 'Materi Pokok atau Bab'}
                      placeholder={
                        modeCfg.materiPlaceholder ||
                        'Contoh: Bab 2 — Ketentuan Shalat Berjamaah'
                      }
                      value={draftContext.materi_pokok ?? ''}
                      onChange={(e) =>
                        setDraftContext((prev) => ({ ...prev, materi_pokok: e.target.value }))
                      }
                    />
                  </div>
                )}

                {vis.alokasiJp && (
                  <Input
                    label={modeCfg.jpLabel || 'Alokasi Waktu (JP)'}
                    type="number"
                    min={1}
                    max={500}
                    value={draftContext.alokasi_waktu_jp ?? 2}
                    onChange={(e) =>
                      setDraftContext((prev) => ({
                        ...prev,
                        alokasi_waktu_jp: Number(e.target.value) || 2,
                      }))
                    }
                  />
                )}

                {vis.pertemuan && (
                  <Input
                    label="Jumlah Pertemuan"
                    type="number"
                    min={1}
                    max={100}
                    value={draftContext.jumlah_pertemuan ?? 1}
                    onChange={(e) =>
                      setDraftContext((prev) => ({
                        ...prev,
                        jumlah_pertemuan: Number(e.target.value) || 1,
                      }))
                    }
                  />
                )}

                {vis.modelMetode && (
                  <>
                    <div className="space-y-2 sm:col-span-2">
                      <Select
                        label="Model Pembelajaran"
                        value={
                          isCustomModel
                            ? CUSTOM_OPTION_VALUE
                            : draftContext.model_pembelajaran || ''
                        }
                        placeholder="Pilih model pembelajaran..."
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === CUSTOM_OPTION_VALUE) {
                            setForceCustomModel(true);
                            setDraftContext((prev) => ({
                              ...prev,
                              model_pembelajaran: getLearningModelSpec(prev.model_pembelajaran)
                                ? ''
                                : prev.model_pembelajaran,
                            }));
                          } else {
                            setForceCustomModel(false);
                            const picked = getLearningModelSpec(val);
                            setDraftContext((prev) => ({
                              ...prev,
                              model_pembelajaran: val,
                              metode_pembelajaran:
                                !prev.metode_pembelajaran?.trim() && picked
                                  ? picked.metodeRekomendasi
                                  : prev.metode_pembelajaran,
                            }));
                          }
                        }}
                        groups={LEARNING_MODEL_SELECT_GROUPS}
                      />
                      {isCustomModel && (
                        <Input
                          aria-label="Model Pembelajaran Kustom"
                          placeholder="Ketik nama model pembelajaran..."
                          value={draftContext.model_pembelajaran ?? ''}
                          onChange={(e) =>
                            setDraftContext((prev) => ({
                              ...prev,
                              model_pembelajaran: e.target.value,
                            }))
                          }
                        />
                      )}
                      {modelSpec && !isCustomModel && (
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                          Sintaks: {modelSpec.sintaks}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 sm:col-span-2">
                      <Select
                        label="Metode Pembelajaran"
                        value={
                          isCustomMethod
                            ? CUSTOM_OPTION_VALUE
                            : draftContext.metode_pembelajaran || ''
                        }
                        placeholder="Pilih preset metode..."
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === CUSTOM_OPTION_VALUE) {
                            setForceCustomMethod(true);
                            setDraftContext((prev) => ({
                              ...prev,
                              metode_pembelajaran: LEARNING_METHOD_PRESETS.some(
                                (p) => p.value === prev.metode_pembelajaran
                              )
                                ? ''
                                : prev.metode_pembelajaran,
                            }));
                          } else {
                            setForceCustomMethod(false);
                            setDraftContext((prev) => ({ ...prev, metode_pembelajaran: val }));
                          }
                        }}
                        options={methodPresetOptions}
                      />
                      {isCustomMethod && (
                        <Input
                          aria-label="Metode Pembelajaran Kustom"
                          placeholder="Contoh: Diskusi, demonstrasi, tanya jawab"
                          value={draftContext.metode_pembelajaran ?? ''}
                          onChange={(e) =>
                            setDraftContext((prev) => ({
                              ...prev,
                              metode_pembelajaran: e.target.value,
                            }))
                          }
                        />
                      )}
                      {modelSpec &&
                        draftContext.metode_pembelajaran !== modelSpec.metodeRekomendasi && (
                          <button
                            type="button"
                            onClick={() => {
                              setForceCustomMethod(false);
                              setDraftContext((prev) => ({
                                ...prev,
                                metode_pembelajaran: modelSpec.metodeRekomendasi,
                              }));
                            }}
                            className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer text-left"
                          >
                            Terapkan metode rekomendasi model ini
                          </button>
                        )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Section C: Acuan Kompetensi, Profil Siswa & Catatan */}
          <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {showSectionB ? '3.' : '2.'} Acuan Kompetensi &amp; Catatan Tambahan
            </h3>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {vis.referensiCp && (
                <Textarea
                  label={modeCfg.referensiCpLabel || 'Capaian Pembelajaran / Referensi CP'}
                  rows={3}
                  placeholder={
                    modeCfg.referensiCpPlaceholder ||
                    'Tempelkan bunyi Capaian Pembelajaran atau uraian elemen CP resmi...'
                  }
                  value={draftContext.referensi_cp ?? ''}
                  onChange={(e) =>
                    setDraftContext((prev) => ({ ...prev, referensi_cp: e.target.value }))
                  }
                />
              )}

              {vis.tujuanPembelajaran && (
                <Textarea
                  label={modeCfg.tujuanLabel || 'Tujuan Pembelajaran (Opsional)'}
                  rows={3}
                  placeholder={
                    modeCfg.tujuanPlaceholder ||
                    'Tuliskan TP acuan atau biarkan AI menyusun/mengembangkan dari CP...'
                  }
                  value={draftContext.tujuan_pembelajaran ?? ''}
                  onChange={(e) =>
                    setDraftContext((prev) => ({ ...prev, tujuan_pembelajaran: e.target.value }))
                  }
                />
              )}

              {vis.karakteristik && (
                <Textarea
                  label={modeCfg.karakteristikLabel || 'Karakteristik Peserta Didik'}
                  rows={2}
                  placeholder={
                    modeCfg.karakteristikPlaceholder ||
                    'Kondisi kelas, kesiapan belajar, gaya belajar, kebutuhan khusus siswa MI...'
                  }
                  value={draftContext.karakteristik_siswa ?? ''}
                  onChange={(e) =>
                    setDraftContext((prev) => ({ ...prev, karakteristik_siswa: e.target.value }))
                  }
                />
              )}

              <Textarea
                label={modeCfg.catatanLabel || 'Catatan Tambahan Guru'}
                rows={2}
                placeholder={
                  modeCfg.catatanPlaceholder ||
                  'Permintaan khusus, konteks lokal madrasah, atau pembiasaan adab islami...'
                }
                value={draftContext.catatan_kurikulum ?? ''}
                onChange={(e) =>
                  setDraftContext((prev) => ({ ...prev, catatan_kurikulum: e.target.value }))
                }
              />
            </div>
          </div>

          {selectedReferenceIds.length > 0 && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/45 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <span className="inline-flex items-center gap-1.5">
                <BookOpenCheck className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />
                Referensi aktif:{' '}
                <strong>
                  {referenceDocs
                    .filter((r) => selectedReferenceIds.includes(r.id))
                    .map((r) => r.title)
                    .join(', ')}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setRefModalOpen(true)}
                className="font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
              >
                Kelola
              </button>
            </div>
          )}
        </div>
      )}

      <ReferenceDocumentModal open={refModalOpen} onClose={() => setRefModalOpen(false)} />

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDeleteContext}
        loading={deletingCtx}
        title="Hapus Konteks Tersimpan?"
        description={`Apakah Anda yakin ingin menghapus konteks "${
          selectedSavedContext?.nama_konteks || 'terpilih'
        }"? Dokumen perangkat ajar yang sudah disimpan tidak akan ikut terhapus.`}
        confirmLabel="Hapus Konteks"
      />
    </section>
  );
}
