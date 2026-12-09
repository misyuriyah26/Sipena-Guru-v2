import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  Palette,
  PlugZap,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { UserGuideModal } from '../components/ui/UserGuideModal';
import { AvatarUploadSlot } from '../components/settings/AvatarUploadSlot';
import { KopDokumenConfigurator } from '../components/settings/KopDokumenConfigurator';
import { useAuth } from '../hooks/useAuth';
import { useColorMode } from '../hooks/useColorMode';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { optionalAvatarUrl, settingsSchema } from '../lib/validators';
import { academicYearService } from '../services/academicYearService';
import { authService } from '../services/authService';
import {
  backupService,
  validateBackupPayload,
  type ValidatedBackupResult,
} from '../services/backupService';
import { madrasahService } from '../services/madrasahService';
import { settingsService } from '../services/settingsService';
import { teacherService } from '../services/teacherService';
import type {
  AcademicYear,
  AppThemeId,
  ExportFormat,
  KopDokumenConfig,
  Madrasah,
  PaperSize,
  Teacher,
  TemplateDesignStyle,
} from '../types/database';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  getStoredCustomGeminiKey,
  getStoredGeminiKeyMode,
  normalizeGeminiKeyMode,
  setStoredCustomGeminiKey,
  setStoredGeminiKeyMode,
  type GeminiKeyMode,
} from '../utils/aiProviders';
import { APP_THEMES, applyAppTheme, normalizeAppTheme } from '../utils/appThemes';
import {
  CURRICULUM_SELECT_GROUPS,
  CUSTOM_OPTION_VALUE,
  DEFAULT_CURRICULUM_LABEL,
  getCurriculumSpec,
} from '../utils/constants';
import { extractErrorMessage, isSafeUrl } from '../utils/format';
import { DEFAULT_KOP_CONFIG, normalizeKopConfig } from '../utils/kopDokumen';

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const { colorMode, setColorMode } = useColorMode();
  const { refreshWorkspaceData } = useLearningContext();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [activeAcademicYearId, setActiveAcademicYearId] = useState('');
  const [activeMadrasahId, setActiveMadrasahId] = useState('');
  const [activeTeacherId, setActiveTeacherId] = useState('');
  const [kurikulumDefault, setKurikulumDefault] = useState(DEFAULT_CURRICULUM_LABEL);
  const [forceCustomKurikulum, setForceCustomKurikulum] = useState(false);
  const [ukuranKertas, setUkuranKertas] = useState<PaperSize>('A4');
  const [kopSuratOtomatis, setKopSuratOtomatis] = useState(true);
  const [kopConfig, setKopConfig] = useState<KopDokumenConfig>(DEFAULT_KOP_CONFIG);
  const [appTheme, setAppTheme] = useState<AppThemeId>('madrasah-emerald');
  const [savingLogoSide, setSavingLogoSide] = useState<'left' | 'right' | null>(null);
  const [geminiKeyMode, setGeminiKeyMode] = useState<GeminiKeyMode>('default');
  const [aiModelDefault, setAiModelDefault] = useState(DEFAULT_GEMINI_MODEL);
  const [forceCustomAiModel, setForceCustomAiModel] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [defaultExportFormat, setDefaultExportFormat] = useState<ExportFormat>('DOCX');
  const [defaultTemplateStyle, setDefaultTemplateStyle] = useState<TemplateDesignStyle>('Madrasah');

  const [years, setYears] = useState<AcademicYear[]>([]);
  const [madrasahs, setMadrasahs] = useState<Madrasah[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<ValidatedBackupResult | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [connectionResult, setConnectionResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const modelPresetOptions = useMemo(
    () => [
      ...GEMINI_MODELS,
      { value: CUSTOM_OPTION_VALUE, label: 'Model Gemini Kustom (Ketik ID Model)...' },
    ],
    []
  );

  const isMatchedPresetModel = useMemo(
    () =>
      modelPresetOptions.some(
        (opt) => opt.value !== CUSTOM_OPTION_VALUE && opt.value === aiModelDefault
      ),
    [modelPresetOptions, aiModelDefault]
  );

  const isCustomAiModel =
    forceCustomAiModel || (Boolean(aiModelDefault.trim()) && !isMatchedPresetModel);

  const handleTestApiKey = async () => {
    const cleanKey = geminiApiKey.trim();
    if (geminiKeyMode === 'custom' && !cleanKey) {
      const msg = 'Masukkan API Key Kustom Gemini terlebih dahulu untuk diuji.';
      setConnectionResult({ ok: false, message: msg });
      showToast({
        variant: 'error',
        title: 'API Key Kustom Kosong',
        description: msg,
      });
      return;
    }
    setTestingKey(true);
    setConnectionResult(null);
    try {
      const requestBody = JSON.stringify({
        mode: geminiKeyMode,
        apiKey: geminiKeyMode === 'custom' ? cleanKey : undefined,
        modelName: aiModelDefault.trim() || undefined,
      });

      const sendTest = async (forceRefresh: boolean) => {
        const token = await user?.getIdToken(forceRefresh);
        return fetch('/api/ai/test-key', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: requestBody,
        });
      };

      let res = await sendTest(false);
      if (res.status === 401 && user) {
        res = await sendTest(true);
      }
      const rawText = await res.text();
      let data: {
        error?: string;
        providerLabel?: string;
        modelUsed?: string;
        responseSnippet?: string;
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        const plainHint =
          !data.error && rawText
            ? ` Detail: ${rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)}`
            : '';
        throw new Error(
          data.error ||
            `Server gagal memproses pengujian koneksi (HTTP ${res.status}).${plainHint} Pastikan endpoint /api dan variabel GEMINI_API_KEY aktif di server.`
        );
      }
      const successMsg = `Terhubung ke ${data.providerLabel || 'Google Gemini'} (${data.modelUsed}). Respon: "${data.responseSnippet}"`;
      setConnectionResult({ ok: true, message: successMsg });
      showToast({
        variant: 'success',
        title: 'Koneksi Gemini Berhasil!',
        description: successMsg,
      });
    } catch (err) {
      const errMsg = extractErrorMessage(err);
      setConnectionResult({ ok: false, message: errMsg });
      showToast({
        variant: 'error',
        title: 'Koneksi Gagal',
        description: errMsg,
      });
    } finally {
      setTestingKey(false);
    }
  };

  const loadSettings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [setting, yrs, mads, tchs] = await Promise.all([
        settingsService.getOrCreate(user.uid),
        academicYearService.list(user.uid),
        madrasahService.list(user.uid),
        teacherService.list(user.uid),
      ]);
      setYears(yrs);
      setMadrasahs(mads);
      setTeachers(tchs);

      setActiveAcademicYearId(setting.active_academic_year_id ?? '');
      setActiveMadrasahId(setting.active_madrasah_id ?? '');
      setActiveTeacherId(setting.active_teacher_id ?? '');
      setKurikulumDefault(setting.kurikulum_default);
      setForceCustomKurikulum(false);
      setUkuranKertas(setting.ukuran_kertas);
      setKopSuratOtomatis(setting.kop_surat_otomatis);
      setKopConfig(normalizeKopConfig(setting.kop_config));
      const nextTheme = normalizeAppTheme(setting.app_theme);
      setAppTheme(nextTheme);
      applyAppTheme(nextTheme);
      const storedMode = getStoredGeminiKeyMode(user.uid);
      const storedKey = getStoredCustomGeminiKey(user.uid);
      const resolvedCustomKey = (setting.gemini_api_key ?? '').trim() || storedKey;
      const resolvedMode: GeminiKeyMode =
        storedMode ?? normalizeGeminiKeyMode(setting.ai_provider);
      setGeminiKeyMode(resolvedMode);
      setStoredGeminiKeyMode(user.uid, resolvedMode);
      setGeminiApiKey(resolvedCustomKey);
      if (resolvedCustomKey) {
        setStoredCustomGeminiKey(user.uid, resolvedCustomKey);
      }
      setAiModelDefault(
        setting.ai_model_default && setting.ai_model_default.toLowerCase().includes('gemini')
          ? setting.ai_model_default
          : DEFAULT_GEMINI_MODEL
      );
      setForceCustomAiModel(false);
      setConnectionResult(null);
      setDefaultExportFormat(setting.default_export_format ?? 'DOCX');
      setDefaultTemplateStyle(setting.default_template_style ?? 'Madrasah');
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat pengaturan aplikasi.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setFullName(
      profile?.full_name ||
        user.displayName ||
        user.email?.split('@')[0] ||
        ''
    );
    setAvatarUrl(
      profile ? (profile.avatar_url ?? '') : (user.photoURL ?? '')
    );
  }, [user, profile]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { geminiConfigured?: boolean } | null) => {
        if (active && data) {
          setGeminiConfigured(Boolean(data.geminiConfigured));
        }
      })
      .catch(() => {
        if (active) setGeminiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedCurriculumSpec = useMemo(
    () => getCurriculumSpec(kurikulumDefault),
    [kurikulumDefault]
  );
  const isCustomKurikulum =
    forceCustomKurikulum ||
    (Boolean(kurikulumDefault.trim()) && !selectedCurriculumSpec);

  const selectedMadrasah = useMemo(
    () => madrasahs.find((m) => m.id === activeMadrasahId) ?? madrasahs[0] ?? null,
    [madrasahs, activeMadrasahId]
  );

  const handleSaveMadrasahLogo = async (side: 'left' | 'right', nextUrl: string) => {
    if (!user || !selectedMadrasah) return;
    setSavingLogoSide(side);
    try {
      const updated = await madrasahService.update(user.uid, selectedMadrasah.id, {
        nama_madrasah: selectedMadrasah.nama_madrasah,
        nsm: selectedMadrasah.nsm,
        npsn: selectedMadrasah.npsn,
        alamat: selectedMadrasah.alamat,
        desa_kelurahan: selectedMadrasah.desa_kelurahan,
        kecamatan: selectedMadrasah.kecamatan,
        kabupaten_kota: selectedMadrasah.kabupaten_kota,
        provinsi: selectedMadrasah.provinsi,
        kode_pos: selectedMadrasah.kode_pos,
        telepon: selectedMadrasah.telepon,
        email: selectedMadrasah.email,
        logo_url: side === 'left' ? nextUrl || null : selectedMadrasah.logo_url,
        logo_kanan_url: side === 'right' ? nextUrl || null : selectedMadrasah.logo_kanan_url,
        nama_kepala_madrasah: selectedMadrasah.nama_kepala_madrasah,
        nip_kepala_madrasah: selectedMadrasah.nip_kepala_madrasah,
      });
      setMadrasahs((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      await refreshWorkspaceData();
      showToast({
        variant: 'success',
        title: nextUrl
          ? `Logo ${side === 'left' ? 'kiri' : 'kanan'} diperbarui`
          : `Logo ${side === 'left' ? 'kiri' : 'kanan'} dihapus`,
        description: `Tersimpan langsung ke data ${updated.nama_madrasah}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan logo kop',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingLogoSide(null);
    }
  };

  const handleSelectTheme = (themeId: AppThemeId) => {
    setAppTheme(themeId);
    applyAppTheme(themeId);
    if (user) {
      settingsService.update(user.uid, { app_theme: themeId }).catch(() => {
        // Explicit Simpan button handles validation & user-facing toast errors
      });
    }
  };

  const handleSaveProfileAvatar = async (nextUrl: string) => {
    if (!user) return;
    const cleanUrl = nextUrl.trim();
    const parsed = optionalAvatarUrl.safeParse(cleanUrl);
    if (!parsed.success) {
      showToast({
        variant: 'error',
        title: 'Foto profil tidak valid',
        description: parsed.error.issues[0]?.message ?? 'Periksa gambar atau URL yang dipilih.',
      });
      return;
    }

    setSavingAvatar(true);
    const prevAvatarUrl = avatarUrl;
    setAvatarUrl(cleanUrl);
    try {
      await authService.updateProfile(user.uid, {
        full_name:
          fullName.trim() ||
          profile?.full_name ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'Guru MI',
        email: user.email ?? null,
        avatar_url: cleanUrl || null,
      });
      await refreshProfile();
      showToast({
        variant: 'success',
        title: cleanUrl ? 'Foto profil diperbarui' : 'Foto profil dihapus',
        description: cleanUrl
          ? 'Foto profil akun berhasil disimpan dan ditampilkan di aplikasi.'
          : 'Foto profil dikembalikan ke tampilan inisial akun.',
      });
    } catch (err) {
      setAvatarUrl(prevAvatarUrl);
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan foto profil',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (geminiKeyMode === 'custom' && !geminiApiKey.trim()) {
      showToast({
        variant: 'error',
        title: 'API Key Kustom Gemini Kosong',
        description: 'Masukkan API Key Google Gemini Anda atau pilih opsi API Key Bawaan.',
      });
      return;
    }

    const parsed = settingsSchema.safeParse({
      active_academic_year_id: activeAcademicYearId,
      active_madrasah_id: activeMadrasahId,
      active_teacher_id: activeTeacherId,
      kurikulum_default: kurikulumDefault,
      ukuran_kertas: ukuranKertas,
      kop_surat_otomatis: kopSuratOtomatis,
      ai_provider: geminiKeyMode,
      ai_base_url: '',
      ai_model_default: aiModelDefault.trim() || DEFAULT_GEMINI_MODEL,
      gemini_api_key: geminiKeyMode === 'custom' ? geminiApiKey.trim() : '',
      default_export_format: defaultExportFormat,
      default_template_style: defaultTemplateStyle,
      kop_config: kopConfig,
      app_theme: appTheme,
    });

    if (!parsed.success) {
      showToast({
        variant: 'error',
        title: 'Validasi gagal',
        description: parsed.error.issues[0]?.message ?? 'Periksa kembali isian Anda.',
      });
      return;
    }

    setSaving(true);
    try {
      setStoredGeminiKeyMode(user.uid, geminiKeyMode);
      setStoredCustomGeminiKey(user.uid, geminiApiKey.trim());

      await Promise.all([
        authService.updateProfile(user.uid, {
          full_name: fullName.trim() || user.email?.split('@')[0] || 'Guru MI',
          email: user.email ?? null,
          avatar_url: avatarUrl.trim() || null,
        }),
        settingsService.update(user.uid, {
          active_academic_year_id: parsed.data.active_academic_year_id || null,
          active_madrasah_id: parsed.data.active_madrasah_id || null,
          active_teacher_id: parsed.data.active_teacher_id || null,
          kurikulum_default: parsed.data.kurikulum_default,
          ukuran_kertas: parsed.data.ukuran_kertas,
          kop_surat_otomatis: parsed.data.kop_surat_otomatis,
          ai_provider: geminiKeyMode,
          ai_base_url: null,
          ai_model_default: parsed.data.ai_model_default || DEFAULT_GEMINI_MODEL,
          gemini_api_key: geminiKeyMode === 'custom' ? geminiApiKey.trim() : null,
          default_export_format: parsed.data.default_export_format,
          default_template_style: parsed.data.default_template_style,
          kop_config: parsed.data.kop_config ?? kopConfig,
          app_theme: parsed.data.app_theme,
        }),
      ]);
      applyAppTheme(parsed.data.app_theme);
      await Promise.all([refreshProfile(), refreshWorkspaceData()]);
      showToast({
        variant: 'success',
        title: 'Pengaturan disimpan',
        description:
          geminiKeyMode === 'custom'
            ? 'Pengaturan tersimpan menggunakan API Key Kustom Google Gemini.'
            : 'Pengaturan tersimpan menggunakan API Key Bawaan Google Gemini.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan pengaturan',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    if (!user) return;
    setExportingBackup(true);
    try {
      const payload = await backupService.exportAllData(user.uid);
      backupService.downloadBackupJson(payload);
      const totalDocs = Object.values(payload.collections).reduce((acc, arr) => acc + arr.length, 0);
      showToast({
        variant: 'success',
        title: 'Backup berhasil diekspor',
        description: `${totalDocs} catatan dari seluruh perangkat ajar telah diunduh sebagai file JSON.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengekspor backup',
        description: extractErrorMessage(err),
      });
    } finally {
      setExportingBackup(false);
    }
  };

  const handleBackupFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const validated = validateBackupPayload(text);
      setPendingRestore(validated);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'File backup ditolak',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!user || !pendingRestore) return;
    setRestoring(true);
    try {
      const result = await backupService.restoreBackupData(user.uid, pendingRestore.payload);
      setPendingRestore(null);
      await loadSettings();
      await refreshProfile();
      showToast({
        variant: 'success',
        title: 'Pemulihan database selesai',
        description: `${result.restoredCount} data berhasil dipulihkan${
          result.skippedCount > 0 ? ` (${result.skippedCount} dilewati)` : ''
        }.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memulihkan data',
        description: extractErrorMessage(err),
      });
    } finally {
      setRestoring(false);
    }
  };

  if (loading) return <LoadingState rows={4} />;
  if (error) return <ErrorState message={error} onRetry={loadSettings} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Pengaturan</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Atur profil pengguna, mode gelap/terang, tema warna, standar desain cetak DOCX/PDF, dan cadangan database.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          icon={<BookOpen className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />}
          onClick={() => setGuideOpen(true)}
        >
          Panduan Guru (15 Langkah)
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form onSubmit={handleSave} className="lg:col-span-7 min-w-0 space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Profil Akun Pengguna</h2>
            <AvatarUploadSlot
              value={avatarUrl}
              displayName={fullName || profile?.full_name || user?.displayName || 'Guru MI'}
              googlePhotoUrl={user?.photoURL}
              onChange={handleSaveProfileAvatar}
              saving={savingAvatar}
              disabled={saving}
            />
            <Input
              label="Nama Tampilan"
              name="full_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="Email Akun (Firebase Auth)"
              name="email"
              value={user?.email ?? ''}
              disabled
              hint="Email dikelola melalui akun Google terverifikasi."
            />
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Preferensi Standar Perangkat Ajar & Ekspor
            </h2>

            <div className="space-y-3">
              <Select
                label="Madrasah Utama"
                value={activeMadrasahId}
                onChange={(e) => setActiveMadrasahId(e.target.value)}
                placeholder="Pilih madrasah utama"
                options={madrasahs.map((m) => ({ value: m.id, label: m.nama_madrasah }))}
              />

              {selectedMadrasah && (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSafeUrl(selectedMadrasah.logo_url) ? (
                      <img
                        src={selectedMadrasah.logo_url ?? ''}
                        alt={`Logo Kiri ${selectedMadrasah.nama_madrasah}`}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--app-primary-soft)] text-xs font-bold text-[var(--app-primary-soft-text)]">
                        MI
                      </div>
                    )}
                    {isSafeUrl(selectedMadrasah.logo_kanan_url) && (
                      <img
                        src={selectedMadrasah.logo_kanan_url ?? ''}
                        alt={`Logo Kanan ${selectedMadrasah.nama_madrasah}`}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-lg object-contain bg-white border border-slate-200 dark:border-slate-700 p-0.5 shrink-0"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {selectedMadrasah.nama_madrasah}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Kepala: {selectedMadrasah.nama_kepala_madrasah || 'Belum diisi'}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <Select
              label="Profil Guru Utama"
              value={activeTeacherId}
              onChange={(e) => setActiveTeacherId(e.target.value)}
              placeholder="Pilih guru utama"
              options={teachers.map((t) => ({ value: t.id, label: t.nama_lengkap }))}
            />

            <Select
              label="Tahun Pelajaran Bawaan"
              value={activeAcademicYearId}
              onChange={(e) => setActiveAcademicYearId(e.target.value)}
              placeholder="Pilih tahun pelajaran"
              options={years.map((y) => ({
                value: y.id,
                label: `${y.tahun_pelajaran} · Semester ${y.semester}`,
              }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Select
                  label="Acuan Kurikulum Bawaan"
                  value={isCustomKurikulum ? CUSTOM_OPTION_VALUE : kurikulumDefault}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === CUSTOM_OPTION_VALUE) {
                      setForceCustomKurikulum(true);
                      if (getCurriculumSpec(kurikulumDefault)) {
                        setKurikulumDefault('');
                      }
                    } else {
                      setForceCustomKurikulum(false);
                      setKurikulumDefault(val);
                    }
                  }}
                  groups={CURRICULUM_SELECT_GROUPS}
                  required
                />
                {isCustomKurikulum && (
                  <Input
                    aria-label="Acuan Kurikulum Kustom"
                    placeholder="Ketik nama kurikulum bawaan..."
                    value={kurikulumDefault}
                    onChange={(e) => setKurikulumDefault(e.target.value)}
                    required
                  />
                )}
                {selectedCurriculumSpec && !isCustomKurikulum && (
                  <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    {selectedCurriculumSpec.regulasi} · {selectedCurriculumSpec.profil}
                  </p>
                )}
              </div>
              <Select
                label="Ukuran Kertas Cetak"
                value={ukuranKertas}
                onChange={(e) => setUkuranKertas(e.target.value as PaperSize)}
                options={[
                  { value: 'A4', label: 'A4 (210 × 297 mm)' },
                  { value: 'F4', label: 'F4 / Folio (215 × 330 mm)' },
                  { value: 'Letter', label: 'Letter (216 × 279 mm)' },
                ]}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Tema Desain Template Bawaan"
                value={defaultTemplateStyle}
                onChange={(e) => setDefaultTemplateStyle(e.target.value as TemplateDesignStyle)}
                options={[
                  { value: 'Madrasah', label: 'Madrasah (Hijau & Emas)' },
                  { value: 'Formal', label: 'Formal (Kemenag Klasik)' },
                  { value: 'Minimalis', label: 'Minimalis (Bersih & Monokrom)' },
                  { value: 'Modern', label: 'Modern (Aksen Terstruktur)' },
                ]}
              />
              <Select
                label="Format Ekspor Utama"
                value={defaultExportFormat}
                onChange={(e) => setDefaultExportFormat(e.target.value as ExportFormat)}
                options={[
                  { value: 'DOCX', label: 'Microsoft Word (.docx)' },
                  { value: 'PDF', label: 'PDF Siap Cetak (.pdf)' },
                ]}
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Konfigurasi API Key Google Gemini
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih menggunakan API Key Gemini bawaan aplikasi atau API Key Google Gemini pribadi Anda.
                  </p>
                </div>
                <span className="inline-flex items-center self-start rounded-md bg-emerald-100 dark:bg-emerald-950/70 px-2.5 py-0.5 text-[11px] font-medium text-[#0f764a] dark:text-emerald-300">
                  {geminiKeyMode === 'custom' ? 'API Key Kustom (Gemini)' : 'API Key Bawaan'}
                </span>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sumber API Key Gemini
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setGeminiKeyMode('default');
                      setConnectionResult(null);
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      geminiKeyMode === 'default'
                        ? 'border-[var(--app-primary)] bg-[var(--app-primary-soft)] ring-2 ring-[var(--app-primary-ring)]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-[#0f764a] dark:text-emerald-400">
                      <Server className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          API Key Bawaan
                        </span>
                        {geminiKeyMode === 'default' && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--app-primary)]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        Langsung pakai kunci Google Gemini bawaan aplikasi tanpa perlu mengisi API Key.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setGeminiKeyMode('custom');
                      setConnectionResult(null);
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      geminiKeyMode === 'custom'
                        ? 'border-[var(--app-primary)] bg-[var(--app-primary-soft)] ring-2 ring-[var(--app-primary-ring)]'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          API Key Kustom
                        </span>
                        {geminiKeyMode === 'custom' && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--app-primary)]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                        Gunakan API Key Google Gemini pribadi Anda dari Google AI Studio (AIza...).
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Select
                  label="Model Google Gemini Bawaan"
                  value={isCustomAiModel ? CUSTOM_OPTION_VALUE : aiModelDefault}
                  onChange={(e) => {
                    const val = e.target.value;
                    setConnectionResult(null);
                    if (val === CUSTOM_OPTION_VALUE) {
                      setForceCustomAiModel(true);
                      if (isMatchedPresetModel) {
                        setAiModelDefault('');
                      }
                    } else {
                      setForceCustomAiModel(false);
                      setAiModelDefault(val);
                    }
                  }}
                  options={modelPresetOptions}
                  hint="Model Google Gemini yang digunakan untuk menyusun perangkat ajar dan asisten AI."
                />
                {isCustomAiModel && (
                  <Input
                    aria-label="ID Model Gemini Kustom"
                    placeholder={`Contoh: ${DEFAULT_GEMINI_MODEL}`}
                    value={aiModelDefault}
                    onChange={(e) => {
                      setAiModelDefault(e.target.value);
                      setConnectionResult(null);
                    }}
                  />
                )}
              </div>

              {geminiKeyMode === 'custom' ? (
                <div className="space-y-2">
                  <div className="relative">
                    <Input
                      label="API Key Kustom Google Gemini"
                      type={showApiKey ? 'text' : 'password'}
                      placeholder="Masukkan API Key Google Gemini (diawali AIza...)..."
                      value={geminiApiKey}
                      onChange={(e) => {
                        setGeminiApiKey(e.target.value);
                        setConnectionResult(null);
                      }}
                      className="pr-10"
                      hint="Khusus API Key Google Gemini dari aistudio.google.com. Diproses melalui server aplikasi."
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      className="absolute right-2.5 top-[34px] p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showApiKey ? 'Sembunyikan API Key' : 'Tampilkan API Key'}
                    >
                      {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white/80 dark:bg-slate-900/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  Mode <span className="font-semibold text-slate-900 dark:text-slate-100">API Key Bawaan</span> dipilih. Semua fitur AI menggunakan kunci Google Gemini bawaan aplikasi secara otomatis.
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {geminiKeyMode === 'custom'
                      ? 'Uji koneksi API Key Kustom Gemini Anda sebelum menyimpan.'
                      : 'Uji koneksi untuk memastikan API Key Bawaan Google Gemini aktif.'}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={testingKey}
                    icon={<PlugZap className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    onClick={handleTestApiKey}
                  >
                    Cek Koneksi API Key
                  </Button>
                </div>

                {connectionResult && (
                  <div
                    className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
                      connectionResult.ok
                        ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                        : 'border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300'
                    }`}
                  >
                    {connectionResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    )}
                    <span className="leading-relaxed break-words">{connectionResult.message}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                Simpan Pengaturan
              </Button>
            </div>
          </section>

          <KopDokumenConfigurator
            kopConfig={kopConfig}
            onChangeConfig={setKopConfig}
            kopSuratOtomatis={kopSuratOtomatis}
            onToggleKopOtomatis={setKopSuratOtomatis}
            selectedMadrasah={selectedMadrasah}
            onSaveMadrasahLogo={handleSaveMadrasahLogo}
            designStyle={defaultTemplateStyle}
            savingLogoSide={savingLogoSide}
          />

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Palette className="h-5 w-5 text-[var(--app-primary)]" />
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Mode &amp; Tema Tampilan Aplikasi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Atur mode terang atau gelap serta pilih palet warna navigasi dan ruang kerja.
                  </p>
                </div>
              </div>
              <Button type="submit" size="sm" loading={saving} icon={<Save className="h-3.5 w-3.5" />}>
                Simpan Tema
              </Button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Mode Tampilan Layar
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setColorMode('light')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    colorMode === 'light'
                      ? 'border-[var(--app-primary)] bg-[var(--app-primary-soft)] ring-2 ring-[var(--app-primary-ring)]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600">
                    <Sun className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Mode Terang
                      </span>
                      {colorMode === 'light' && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--app-primary)]" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Tampilan cerah dan bersih untuk kondisi cahaya terang.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setColorMode('dark')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                    colorMode === 'dark'
                      ? 'border-[var(--app-primary)] bg-[var(--app-primary-soft)] ring-2 ring-[var(--app-primary-ring)]'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-amber-400">
                    <Moon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Mode Gelap
                      </span>
                      {colorMode === 'dark' && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--app-primary)]" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Latar gelap nyaman di mata untuk bekerja di malam hari.
                    </p>
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Palet Warna Aplikasi
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {APP_THEMES.map((themeItem) => {
                  const isSelected = appTheme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      onClick={() => handleSelectTheme(themeItem.id)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[var(--app-primary)] bg-[var(--app-primary-soft)] ring-2 ring-[var(--app-primary-ring)]'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {/* Mini layout swatch preview */}
                      <div
                        className="flex h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-slate-300/80 dark:border-slate-600 shadow-xs"
                        style={{ backgroundColor: themeItem.previewCanvas }}
                      >
                        <div
                          className="w-5 h-full border-r border-slate-200/50"
                          style={{ backgroundColor: themeItem.previewSidebar }}
                        />
                        <div className="flex-1 p-1.5 space-y-1">
                          <div
                            className="h-2 w-full rounded-xs"
                            style={{ backgroundColor: themeItem.previewPrimary }}
                          />
                          <div className="flex items-center gap-1">
                            <div
                              className="h-1.5 w-4 rounded-xs"
                              style={{ backgroundColor: themeItem.previewAccent }}
                            />
                            <div className="h-1.5 flex-1 rounded-xs bg-slate-300/80" />
                          </div>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {themeItem.name}
                          </span>
                          {isSelected && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--app-primary)]" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                          {themeItem.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </form>

        <div className="lg:col-span-5 min-w-0 space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Database className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Cadangan & Pemulihan Database (JSON)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Unduh seluruh data master, perangkat ajar, arsip, dan rapor nilai sebagai arsip lokal.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Button
                  type="button"
                  onClick={handleExportBackup}
                  loading={exportingBackup}
                  icon={<Download className="h-4 w-4" />}
                  className="flex-1"
                >
                  Ekspor Backup (.json)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  loading={restoring}
                  icon={<Upload className="h-4 w-4" />}
                  className="flex-1"
                >
                  Pulihkan Backup (.json)
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleBackupFileSelected}
                className="hidden"
              />
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                File backup tervalidasi skema sebelum dipulihkan ke akun Anda. Gunakan fitur ini sebelum
                pergantian semester atau saat berpindah perangkat.
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Koneksi Layanan & Keamanan
              </h2>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#0f764a] dark:text-emerald-400 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Terautentikasi sebagai {user?.email}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium">
                <Sparkles className="h-4 w-4 shrink-0 text-[#a87b1b] dark:text-amber-400" />
                <span>
                  Layanan AI Generator:{' '}
                  {geminiKeyMode === 'custom'
                    ? geminiApiKey.trim()
                      ? 'Google Gemini (API Key Kustom)'
                      : 'API Key Kustom Gemini belum diisi'
                    : geminiConfigured === null
                    ? 'Memeriksa...'
                    : geminiConfigured
                    ? 'Google Gemini (API Key Bawaan Aktif)'
                    : 'API Key Bawaan belum aktif (Pilih API Key Kustom)'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 text-xs text-slate-600 dark:text-slate-300">
              <p className="leading-relaxed">
                Seluruh data akun, perangkat ajar, dan riwayat dokumen tersimpan aman serta terisolasi khusus untuk akun Google terverifikasi Anda.
              </p>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => !restoring && setPendingRestore(null)}
        onConfirm={handleConfirmRestore}
        loading={restoring}
        title="Pulihkan Data dari Backup JSON?"
        confirmLabel="Ya, Pulihkan Data"
        description={
          pendingRestore
            ? `Ditemukan ${pendingRestore.totalRecords} data pada ${pendingRestore.counts.length} koleksi (dieksport ${new Date(
                pendingRestore.payload.exportedAt
              ).toLocaleDateString('id-ID')}). Data dengan ID sama akan diperbarui ke akun Anda.`
            : ''
        }
      />

      <UserGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
