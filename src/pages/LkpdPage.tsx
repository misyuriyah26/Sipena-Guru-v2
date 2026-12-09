import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, NotebookPen, Search, Sparkles, Trash2 } from 'lucide-react';
import { AiRevisionBar } from '../components/ai/AiRevisionBar';
import { LearningContextPanel } from '../components/ai/LearningContextPanel';
import { LineageSourceAlert } from '../components/ai/LineageSourceAlert';
import { escapeHtml, nl2brHtml, PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import {
  checkUpstreamStatus,
  curriculumDataService,
  type UpstreamStatusInfo,
} from '../services/curriculumDataService';
import type { Assessment, DocumentStatus, TeachingModule, Worksheet } from '../types/database';
import { buildModuleUpstreamSummary, resolveCurriculumProfile } from '../utils/curriculumProfiles';
import { safeStr, safeStrList } from '../utils/firestoreSanitize';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

interface LkpdDraft {
  judul: string;
  identitas_siswa: string;
  tujuan_pembelajaran: string;
  petunjuk_pengerjaan: string;
  alat_bahan: string[];
  materi_singkat: string;
  langkah_kegiatan: string[];
  aktivitas_individu: string;
  aktivitas_kelompok: string;
  pertanyaan_panduan: string[];
  kesimpulan: string;
  refleksi_siswa: string;
}

const EMPTY_LKPD: LkpdDraft = {
  judul: '',
  identitas_siswa: 'Nama: ..........................   Kelas: ..........   No. Absen: ......',
  tujuan_pembelajaran: '',
  petunjuk_pengerjaan: '',
  alat_bahan: [],
  materi_singkat: '',
  langkah_kegiatan: [],
  aktivitas_individu: '',
  aktivitas_kelompok: '',
  pertanyaan_panduan: [],
  kesimpulan: '',
  refleksi_siswa: '',
};

function sanitizeLkpdDraft(raw?: Partial<LkpdDraft> | null): LkpdDraft {
  const src = raw ?? {};
  return {
    judul: safeStr(src.judul, 200),
    identitas_siswa: safeStr(src.identitas_siswa, 1000) || EMPTY_LKPD.identitas_siswa,
    tujuan_pembelajaran: safeStr(src.tujuan_pembelajaran, 3000),
    petunjuk_pengerjaan: safeStr(src.petunjuk_pengerjaan, 3000),
    alat_bahan: safeStrList(src.alat_bahan, 25, 300),
    materi_singkat: safeStr(src.materi_singkat, 5000),
    langkah_kegiatan: safeStrList(src.langkah_kegiatan, 25, 1000),
    aktivitas_individu: safeStr(src.aktivitas_individu, 5000),
    aktivitas_kelompok: safeStr(src.aktivitas_kelompok, 5000),
    pertanyaan_panduan: safeStrList(src.pertanyaan_panduan, 25, 1000),
    kesimpulan: safeStr(src.kesimpulan, 2000),
    refleksi_siswa: safeStr(src.refleksi_siswa, 2000),
  };
}

export function LkpdPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    draftContext,
    setDraftContext,
    selectedContextId,
    depth,
    modelName,
    madrasahs,
    teachers,
    years,
    subjects,
    classes,
    buildPromptContext,
    syncedModuleId,
    setSyncedModuleId,
    applyModuleToContext,
  } = useLearningContext();

  const [loadingList, setLoadingList] = useState(true);
  const [worksheets, setWorksheets] = useState<Worksheet[]>([]);
  const [modules, setModules] = useState<TeachingModule[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docId, setDocId] = useState<string | null>(null);
  const [versionNum, setVersionNum] = useState(1);
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [sourceModuleId, setSourceModuleId] = useState('');
  const [sourceAssessmentId, setSourceAssessmentId] = useState('');
  const [upstream, setUpstream] = useState<UpstreamStatusInfo | null>(null);

  const [draft, setDraft] = useState<LkpdDraft>(EMPTY_LKPD);
  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Worksheet | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [ws, mods, asms] = await Promise.all([
        curriculumDataService.listWorksheets(user.uid),
        curriculumDataService.listModules(user.uid),
        curriculumDataService.listAssessments(user.uid),
      ]);
      setWorksheets(ws);
      setModules(mods);
      setAssessments(asms);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal memuat LKPD', description: extractErrorMessage(err) });
    } finally {
      setLoadingList(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedModule = useMemo(
    () => modules.find((m) => m.id === sourceModuleId) || null,
    [modules, sourceModuleId]
  );

  const effectiveKurikulum = selectedModule?.kurikulum || draftContext.kurikulum;
  const activeCurriculumProfile = useMemo(
    () => resolveCurriculumProfile(effectiveKurikulum),
    [effectiveKurikulum]
  );

  useEffect(() => {
    if (!editingId && !sourceModuleId && syncedModuleId) {
      const mod = modules.find((m) => m.id === syncedModuleId);
      if (mod) {
        setSourceModuleId(mod.id);
        applyModuleToContext(mod);
      }
    }
  }, [editingId, sourceModuleId, syncedModuleId, modules, applyModuleToContext]);

  const handleSelectSourceModule = (modId: string) => {
    setSourceModuleId(modId);
    if (!modId) return;
    setSyncedModuleId(modId);
    const mod = modules.find((m) => m.id === modId);
    if (mod) {
      applyModuleToContext(mod);
    }
  };

  const buildUpstreamText = useCallback(() => {
    const parts: string[] = [];
    const asm = assessments.find((a) => a.id === sourceAssessmentId);
    if (selectedModule) {
      parts.push(buildModuleUpstreamSummary(selectedModule, 'lkpd'));
    }
    if (asm) {
      parts.push(
        `Asesmen Terkait (${asm.judul} - ${asm.jenis_asesmen}): Materi ${asm.materi_pokok || ''}` +
          (asm.kisi_kisi?.length
            ? `\nIndikator Kisi-Kisi:\n${asm.kisi_kisi
                .slice(0, 6)
                .map((k) => `- ${k.tujuan_pembelajaran}: ${k.indikator_soal}`)
                .join('\n')}`
            : '')
      );
    }
    return parts.join('\n\n') || undefined;
  }, [selectedModule, assessments, sourceAssessmentId]);

  const buildSyncedPromptContext = useCallback(() => {
    const base = buildPromptContext(buildUpstreamText());
    if (!selectedModule) return base;
    const moduleTopics = Array.isArray(selectedModule.kegiatan_pembelajaran)
      ? selectedModule.kegiatan_pembelajaran.map((k) => k.topik?.trim()).filter(Boolean)
      : [];
    return {
      ...base,
      kurikulum: selectedModule.kurikulum || base.kurikulum,
      fase: selectedModule.fase || base.fase,
      semester: selectedModule.semester || base.semester,
      modelPembelajaran: selectedModule.model_pembelajaran || base.modelPembelajaran,
      metodePembelajaran: selectedModule.metode_pembelajaran || base.metodePembelajaran,
      tujuanPembelajaran: selectedModule.tujuan_pembelajaran || base.tujuanPembelajaran,
      alokasiWaktuJp: selectedModule.alokasi_waktu_jp ?? base.alokasiWaktuJp,
      jumlahPertemuan: selectedModule.jumlah_pertemuan ?? base.jumlahPertemuan,
      materi:
        moduleTopics.length > 0
          ? moduleTopics.slice(0, 4).join('; ')
          : base.materi || selectedModule.judul,
    };
  }, [buildPromptContext, buildUpstreamText, selectedModule]);

  const loadIntoEditor = async (w: Worksheet) => {
    setEditingId(w.id);
    setDocId(w.document_id);
    setVersionNum(w.version_number);
    setStatus(w.status);
    setSourceModuleId(w.module_id || '');
    setSourceAssessmentId(w.assessment_id || '');
    setDraft({
      judul: w.judul || '',
      identitas_siswa: w.identitas_siswa || '',
      tujuan_pembelajaran: w.tujuan_pembelajaran || '',
      petunjuk_pengerjaan: w.petunjuk_pengerjaan || '',
      alat_bahan: Array.isArray(w.alat_bahan) ? w.alat_bahan : [],
      materi_singkat: w.materi_singkat || '',
      langkah_kegiatan: Array.isArray(w.langkah_kegiatan) ? w.langkah_kegiatan : [],
      aktivitas_individu: w.aktivitas_individu || '',
      aktivitas_kelompok: w.aktivitas_kelompok || '',
      pertanyaan_panduan: Array.isArray(w.pertanyaan_panduan) ? w.pertanyaan_panduan : [],
      kesimpulan: w.kesimpulan || '',
      refleksi_siswa: w.refleksi_siswa || '',
    });
    setUpstream(null);
    if (user && w.source_doc_id) {
      try {
        const col = w.module_id ? 'teaching_modules' : 'assessments';
        const label = w.module_id ? 'Modul Ajar' : 'Asesmen';
        setUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: col,
            sourceId: w.source_doc_id,
            recordedSourceUpdatedAt: w.source_updated_at,
            sourceTypeLabel: label,
          })
        );
      } catch {
        setUpstream(null);
      }
    }
  };

  const resetEditor = () => {
    setEditingId(undefined);
    setDocId(null);
    setVersionNum(1);
    setStatus('Draft');
    setDraft(EMPTY_LKPD);
    setUpstream(null);
  };

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await aiService.generateWorksheet<LkpdDraft>({
        userId: user.uid,
        context: buildSyncedPromptContext(),
        depth,
        modelName,
      });
      setDraft(sanitizeLkpdDraft(res.data));
      showToast({
        variant: 'success',
        title: 'LKPD 12 komponen berhasil disusun',
        description: 'Sesuaikan aktivitas individu/kelompok lalu simpan atau cetak.',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun LKPD', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleRevise = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      const res = await aiService.reviseDocument<LkpdDraft>({
        userId: user.uid,
        jenisDokumen: 'LKPD',
        currentData: draft as unknown as Record<string, unknown>,
        instruction,
        context: buildSyncedPromptContext(),
        modelName,
      });
      setDraft(sanitizeLkpdDraft(res.data));
      showToast({ variant: 'success', title: 'LKPD berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal merevisi LKPD', description: extractErrorMessage(err) });
    } finally {
      setRevising(false);
    }
  };

  const handleSave = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (draft.judul.trim().length < 3) {
      showToast({ variant: 'error', title: 'Judul LKPD minimal 3 karakter.' });
      return;
    }
    setSaving(true);
    try {
      const parentModule = modules.find((m) => m.id === sourceModuleId);
      const parentAsm = assessments.find((a) => a.id === sourceAssessmentId);
      const sourceLink = parentModule
        ? {
            collection: 'teaching_modules',
            id: parentModule.id,
            title: parentModule.judul,
            type: 'Modul Ajar',
            updatedAt: parentModule.updatedAt,
          }
        : parentAsm
        ? {
            collection: 'assessments',
            id: parentAsm.id,
            title: parentAsm.judul,
            type: 'Asesmen',
            updatedAt: parentAsm.updatedAt,
          }
        : undefined;

      const saved = await curriculumDataService.saveWorksheet(
        user.uid,
        {
          ...draft,
          document_id: docId,
          learning_context_id: selectedContextId || null,
          module_id: sourceModuleId || null,
          assessment_id: sourceAssessmentId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          semester: draftContext.semester ?? null,
          status,
          source_doc_id: sourceLink?.id ?? null,
          source_updated_at: sourceLink?.updatedAt ?? null,
          version_number: versionNum,
        },
        {
          madrasah_id: draftContext.madrasah_id || null,
          teacher_id: draftContext.teacher_id || null,
          academic_year_id: draftContext.academic_year_id || null,
          class_id: draftContext.class_id || null,
          subject_id: draftContext.subject_id || null,
          learning_context_id: selectedContextId || null,
          semester: draftContext.semester ?? null,
          fase: draftContext.fase,
        },
        editingId,
        sourceLink
      );

      await loadIntoEditor(saved);
      await loadAll();
      showToast({
        variant: 'success',
        title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'LKPD disimpan ke database & arsip',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan LKPD', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeWorksheet(deleteTarget.id);
      if (editingId === deleteTarget.id) resetEditor();
      await loadAll();
      showToast({ variant: 'success', title: 'LKPD dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus LKPD', description: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const activeMadrasah = madrasahs.find((m) => m.id === draftContext.madrasah_id) || madrasahs[0];
  const activeTeacher = teachers.find((t) => t.id === draftContext.teacher_id) || teachers[0];
  const activeYear = years.find((y) => y.id === draftContext.academic_year_id) || years[0];
  const subjName = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel || '';
  const clsInfo = classes.find((c) => c.id === draftContext.class_id);
  const semesterLabel = draftContext.semester || activeYear?.semester || 'Ganjil';
  const periodLabel = activeYear
    ? `Semester ${semesterLabel} · Tahun Pelajaran ${activeYear.tahun_pelajaran}`
    : `Semester ${semesterLabel}`;

  const printHtml = useMemo(() => {
    const kelasLabel = clsInfo ? formatClassLabel(clsInfo, 'paren') : `Fase ${selectedModule?.fase || draftContext.fase}`;
    return `
      <table class="meta-table">
        <tr><td style="width:28%"><strong>Madrasah</strong></td><td>${escapeHtml(activeMadrasah?.nama_madrasah || '—')}</td></tr>
        <tr><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtml(activeCurriculumProfile.shortLabel)} (${escapeHtml(activeCurriculumProfile.regulasi)})</td></tr>
        ${selectedModule ? `<tr><td><strong>Modul Ajar Acuan</strong></td><td>${escapeHtml(selectedModule.judul)}</td></tr>` : ''}
        <tr><td><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subjName || '—')}</td></tr>
        <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasLabel)} · Fase ${escapeHtml(selectedModule?.fase || draftContext.fase)}</td></tr>
        <tr><td><strong>Semester / Tahun Pelajaran</strong></td><td>${escapeHtml(periodLabel)}</td></tr>
        <tr><td><strong>Alokasi Waktu</strong></td><td>${selectedModule?.alokasi_waktu_jp ?? draftContext.alokasi_waktu_jp} JP</td></tr>
        <tr><td><strong>Penyusun</strong></td><td>${escapeHtml(activeTeacher?.nama_lengkap || '—')}</td></tr>
        <tr><td><strong>Identitas Peserta Didik</strong></td><td>${nl2brHtml(draft.identitas_siswa)}</td></tr>
      </table>
      <h2>Tujuan Pembelajaran</h2>${nl2brHtml(draft.tujuan_pembelajaran)}
      <h2>Petunjuk Pengerjaan</h2>${nl2brHtml(draft.petunjuk_pengerjaan)}
      <h2>Alat dan Bahan</h2><ul>${draft.alat_bahan.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
      <h2>Materi Singkat</h2>${nl2brHtml(draft.materi_singkat)}
      <h2>Langkah-Langkah Kegiatan</h2><ol>${draft.langkah_kegiatan.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ol>
      <h2>Aktivitas Individu</h2>${nl2brHtml(draft.aktivitas_individu)}
      <h2>Aktivitas Kelompok</h2>${nl2brHtml(draft.aktivitas_kelompok)}
      <h2>Pertanyaan Panduan</h2><ol>${draft.pertanyaan_panduan.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}</ol>
      <h2>Kesimpulan</h2>${nl2brHtml(draft.kesimpulan)}
      <h2>Refleksi Siswa</h2>${nl2brHtml(draft.refleksi_siswa)}
    `;
  }, [
    draft,
    activeMadrasah,
    activeTeacher,
    activeCurriculumProfile,
    selectedModule,
    subjName,
    clsInfo,
    draftContext.fase,
    draftContext.alokasi_waktu_jp,
    periodLabel,
  ]);

  const filteredList = useMemo(
    () => worksheets.filter((w) => w.judul.toLowerCase().includes(searchTerm.toLowerCase())),
    [worksheets, searchTerm]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Generator LKPD (Lembar Kerja Peserta Didik)
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Buat LKPD 12 komponen yang ramah anak MI, mendukung aktivitas individu &amp; kelompok, serta terhubung dengan Modul Ajar.
        </p>
      </div>

      <LearningContextPanel
        compactByDefault
        mode="lkpd"
        linkedSourceLabel={
          selectedModule
            ? `Tersinkron dengan Modul Ajar: ${selectedModule.judul}`
            : sourceAssessmentId
            ? `Tersambung ke Asesmen: ${assessments.find((a) => a.id === sourceAssessmentId)?.judul || 'Asesmen Terpilih'}`
            : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 min-w-0 space-y-5">
          <LineageSourceAlert
            upstream={upstream}
            regenerating={generating}
            onRegenerateFromParent={handleGenerate}
            onAcknowledgeSync={() => handleSave(true)}
          />

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <NotebookPen className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Editor LKPD 12 Komponen</h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <Button size="sm" variant="ghost" onClick={resetEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                    Buat Baru
                  </Button>
                )}
                <Button loading={generating} onClick={handleGenerate} icon={<Sparkles className="h-4 w-4" />}>
                  Buat LKPD dengan AI
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/45 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0f764a] dark:text-emerald-400">
                  Kurikulum Acuan: {activeCurriculumProfile.shortLabel}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">{activeCurriculumProfile.regulasi}</span>
              </div>
              {selectedModule ? (
                <p className="text-[11px] text-slate-700 dark:text-slate-300">
                  Tersinkron dengan Modul Ajar: <strong>{selectedModule.judul}</strong> · Model:{' '}
                  {selectedModule.model_pembelajaran || '—'} · Fase {selectedModule.fase}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Hubungkan ke Modul Ajar agar langkah kegiatan, alat/bahan, dan refleksi LKPD selaras otomatis.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Hubungkan ke Modul Ajar (Opsional)"
                value={sourceModuleId}
                onChange={(e) => handleSelectSourceModule(e.target.value)}
                placeholder="Pilih Modul Ajar..."
                options={modules.map((m) => ({ value: m.id, label: m.judul }))}
              />
              <Select
                label="Hubungkan ke Asesmen (Opsional)"
                value={sourceAssessmentId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceAssessmentId(id);
                  const asm = assessments.find((a) => a.id === id);
                  if (asm && !sourceModuleId) {
                    setDraftContext((prev) => ({
                      ...prev,
                      materi_pokok: !prev.materi_pokok?.trim() && asm.materi_pokok ? asm.materi_pokok : prev.materi_pokok,
                      tujuan_pembelajaran:
                        !prev.tujuan_pembelajaran?.trim() && asm.kisi_kisi?.length
                          ? asm.kisi_kisi.map((k) => k.tujuan_pembelajaran).filter(Boolean).join('\n')
                          : prev.tujuan_pembelajaran,
                    }));
                  }
                }}
                placeholder="Pilih Asesmen..."
                options={assessments.map((a) => ({ value: a.id, label: a.judul }))}
              />
            </div>

            <Input
              label="1. Judul LKPD"
              placeholder="Misal: LKPD Praktik Tata Cara Wudhu yang Benar"
              value={draft.judul}
              onChange={(e) => setDraft((p) => ({ ...p, judul: e.target.value }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="2. Format Identitas Siswa"
                rows={2}
                value={draft.identitas_siswa}
                onChange={(e) => setDraft((p) => ({ ...p, identitas_siswa: e.target.value }))}
              />
              <Textarea
                label="3. Tujuan Pembelajaran"
                rows={2}
                value={draft.tujuan_pembelajaran}
                onChange={(e) => setDraft((p) => ({ ...p, tujuan_pembelajaran: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="4. Petunjuk Pengerjaan"
                rows={3}
                value={draft.petunjuk_pengerjaan}
                onChange={(e) => setDraft((p) => ({ ...p, petunjuk_pengerjaan: e.target.value }))}
              />
              <Textarea
                label="5. Alat dan Bahan (satu per baris)"
                rows={3}
                value={draft.alat_bahan.join('\n')}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    alat_bahan: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                  }))
                }
              />
            </div>

            <Textarea
              label="6. Materi Singkat (Ramah Anak MI)"
              rows={4}
              value={draft.materi_singkat}
              onChange={(e) => setDraft((p) => ({ ...p, materi_singkat: e.target.value }))}
            />

            <Textarea
              label="7. Langkah Kegiatan (satu langkah per baris)"
              rows={4}
              value={draft.langkah_kegiatan.join('\n')}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  langkah_kegiatan: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                }))
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="8. Aktivitas Individu"
                rows={4}
                value={draft.aktivitas_individu}
                onChange={(e) => setDraft((p) => ({ ...p, aktivitas_individu: e.target.value }))}
              />
              <Textarea
                label="9. Aktivitas Kelompok"
                rows={4}
                value={draft.aktivitas_kelompok}
                onChange={(e) => setDraft((p) => ({ ...p, aktivitas_kelompok: e.target.value }))}
              />
            </div>

            <Textarea
              label="10. Pertanyaan Panduan (satu pertanyaan per baris)"
              rows={3}
              value={draft.pertanyaan_panduan.join('\n')}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  pertanyaan_panduan: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                }))
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="11. Kesimpulan (Kolom Isian Siswa)"
                rows={3}
                value={draft.kesimpulan}
                onChange={(e) => setDraft((p) => ({ ...p, kesimpulan: e.target.value }))}
              />
              <Textarea
                label="12. Refleksi Siswa"
                rows={3}
                value={draft.refleksi_siswa}
                onChange={(e) => setDraft((p) => ({ ...p, refleksi_siswa: e.target.value }))}
              />
            </div>
          </div>

          {draft.judul && (
            <AiRevisionBar
              status={status}
              onStatusChange={setStatus}
              onSave={() => handleSave(false)}
              saving={saving}
              onRevise={handleRevise}
              revising={revising}
              onPrint={() => setPrintOpen(true)}
              canDelete={Boolean(editingId)}
              onDelete={() => {
                const found = worksheets.find((w) => w.id === editingId);
                if (found) setDeleteTarget(found);
              }}
              saveLabel={editingId ? 'Perbarui LKPD' : 'Simpan LKPD'}
            />
          )}
        </div>

        <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">LKPD Tersimpan ({worksheets.length})</h2>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari LKPD..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
            />
          </div>

          {loadingList ? (
            <LoadingState rows={4} />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={<NotebookPen className="h-5 w-5" />}
              title="Belum ada LKPD"
              description="Buat LKPD interaktif untuk peserta didik MI lalu simpan ke arsip."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredList.map((w) => (
                <li key={w.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(w)}
                    className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                  >
                    <p
                      className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                        editingId === w.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {w.judul}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Fase {w.fase} · {w.status}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeId(w.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(w)}
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={draft.judul || 'Lembar Kerja Peserta Didik (LKPD)'}
        subtitle={`${subjName}${clsInfo ? ` · ${formatClassLabel(clsInfo, 'paren')}` : ` · Fase ${draftContext.fase}`}`}
        periodLabel={periodLabel}
        htmlBody={printHtml}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus LKPD?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />
    </div>
  );
}
