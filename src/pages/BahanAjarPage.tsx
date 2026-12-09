import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilePlus2, FileText, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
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
import type { DocumentStatus, GlossaryEntry, TeachingMaterial, TeachingModule } from '../types/database';
import { buildModuleUpstreamSummary, resolveCurriculumProfile } from '../utils/curriculumProfiles';
import { safeStr } from '../utils/firestoreSanitize';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

interface BahanAjarDraft {
  judul: string;
  bab_materi: string;
  ringkasan_materi: string;
  penjelasan_konsep: string;
  contoh_penerapan: string;
  aktivitas_belajar: string;
  latihan_soal: Array<{ soal: string; petunjuk_jawaban: string }>;
  glosarium: GlossaryEntry[];
  rangkuman: string;
  refleksi: string;
}

const EMPTY_MATERIAL: BahanAjarDraft = {
  judul: '',
  bab_materi: '',
  ringkasan_materi: '',
  penjelasan_konsep: '',
  contoh_penerapan: '',
  aktivitas_belajar: '',
  latihan_soal: [],
  glosarium: [],
  rangkuman: '',
  refleksi: '',
};

function sanitizeMaterialDraft(raw?: Partial<BahanAjarDraft> | null): BahanAjarDraft {
  const src = raw ?? {};
  return {
    judul: safeStr(src.judul, 200),
    bab_materi: safeStr(src.bab_materi, 300),
    ringkasan_materi: safeStr(src.ringkasan_materi, 5000),
    penjelasan_konsep: safeStr(src.penjelasan_konsep, 10000),
    contoh_penerapan: safeStr(src.contoh_penerapan, 6000),
    aktivitas_belajar: safeStr(src.aktivitas_belajar, 5000),
    latihan_soal: (Array.isArray(src.latihan_soal) ? src.latihan_soal : [])
      .slice(0, 25)
      .map((l) => ({
        soal: safeStr(l?.soal, 1500),
        petunjuk_jawaban: safeStr(l?.petunjuk_jawaban, 1500),
      })),
    glosarium: (Array.isArray(src.glosarium) ? src.glosarium : [])
      .slice(0, 30)
      .map((g) => ({
        istilah: safeStr(g?.istilah, 150),
        arti: safeStr(g?.arti, 1000),
      })),
    rangkuman: safeStr(src.rangkuman, 4000),
    refleksi: safeStr(src.refleksi, 3000),
  };
}

export function BahanAjarPage() {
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
  const [materials, setMaterials] = useState<TeachingMaterial[]>([]);
  const [modules, setModules] = useState<TeachingModule[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docId, setDocId] = useState<string | null>(null);
  const [versionNum, setVersionNum] = useState(1);
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [sourceModuleId, setSourceModuleId] = useState('');
  const [upstream, setUpstream] = useState<UpstreamStatusInfo | null>(null);

  const [draft, setDraft] = useState<BahanAjarDraft>(EMPTY_MATERIAL);
  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeachingMaterial | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [mats, mods] = await Promise.all([
        curriculumDataService.listMaterials(user.uid),
        curriculumDataService.listModules(user.uid),
      ]);
      setMaterials(mats);
      setModules(mods);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal memuat bahan ajar', description: extractErrorMessage(err) });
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
        setDraft((prev) => {
          if (prev.bab_materi.trim()) return prev;
          const topics = Array.isArray(mod.kegiatan_pembelajaran)
            ? mod.kegiatan_pembelajaran.map((k) => k.topik?.trim()).filter(Boolean)
            : [];
          return {
            ...prev,
            bab_materi: topics[0] || mod.judul || prev.bab_materi,
          };
        });
      }
    }
  }, [editingId, sourceModuleId, syncedModuleId, modules, applyModuleToContext]);

  useEffect(() => {
    if (!editingId && !draft.bab_materi.trim() && draftContext.materi_pokok?.trim()) {
      setDraft((prev) =>
        prev.bab_materi.trim() ? prev : { ...prev, bab_materi: draftContext.materi_pokok || '' }
      );
    }
  }, [editingId, draft.bab_materi, draftContext.materi_pokok]);

  const handleSelectSourceModule = (modId: string) => {
    setSourceModuleId(modId);
    if (!modId) return;
    setSyncedModuleId(modId);
    const mod = modules.find((m) => m.id === modId);
    if (mod) {
      applyModuleToContext(mod);
      setDraft((prev) => {
        if (prev.bab_materi.trim()) return prev;
        const topics = Array.isArray(mod.kegiatan_pembelajaran)
          ? mod.kegiatan_pembelajaran.map((k) => k.topik?.trim()).filter(Boolean)
          : [];
        return {
          ...prev,
          bab_materi: topics[0] || mod.judul || prev.bab_materi,
        };
      });
    }
  };

  const buildUpstreamText = useCallback(() => {
    if (!selectedModule) return undefined;
    return buildModuleUpstreamSummary(selectedModule, 'bahan_ajar');
  }, [selectedModule]);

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
        draft.bab_materi.trim() ||
        (moduleTopics.length > 0 ? moduleTopics.slice(0, 4).join('; ') : base.materi || selectedModule.judul),
    };
  }, [buildPromptContext, buildUpstreamText, selectedModule, draft.bab_materi]);

  const loadIntoEditor = async (m: TeachingMaterial) => {
    setEditingId(m.id);
    setDocId(m.document_id);
    setVersionNum(m.version_number);
    setStatus(m.status);
    setSourceModuleId(m.module_id || '');
    setDraft({
      judul: m.judul || '',
      bab_materi: m.bab_materi || '',
      ringkasan_materi: m.ringkasan_materi || '',
      penjelasan_konsep: m.penjelasan_konsep || '',
      contoh_penerapan: m.contoh_penerapan || '',
      aktivitas_belajar: m.aktivitas_belajar || '',
      latihan_soal: Array.isArray(m.latihan_soal) ? m.latihan_soal : [],
      glosarium: Array.isArray(m.glosarium) ? m.glosarium : [],
      rangkuman: m.rangkuman || '',
      refleksi: m.refleksi || '',
    });
    setUpstream(null);
    if (user && m.module_id) {
      try {
        setUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: 'teaching_modules',
            sourceId: m.module_id,
            recordedSourceUpdatedAt: m.source_updated_at,
            sourceTypeLabel: 'Modul Ajar',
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
    setDraft(EMPTY_MATERIAL);
    setUpstream(null);
  };

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await aiService.generateTeachingMaterial<BahanAjarDraft>({
        userId: user.uid,
        context: buildSyncedPromptContext(),
        depth,
        modelName,
      });
      setDraft(sanitizeMaterialDraft(res.data));
      showToast({
        variant: 'success',
        title: 'Bahan Ajar berhasil disusun AI',
        description: 'Ringkasan, penjelasan konsep, contoh nyata, latihan, dan glosarium siap ditinjau.',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun Bahan Ajar', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleRevise = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      const res = await aiService.reviseDocument<BahanAjarDraft>({
        userId: user.uid,
        jenisDokumen: 'Bahan Ajar',
        currentData: draft as unknown as Record<string, unknown>,
        instruction,
        context: buildSyncedPromptContext(),
        modelName,
      });
      setDraft(sanitizeMaterialDraft(res.data));
      showToast({ variant: 'success', title: 'Bahan Ajar berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal merevisi Bahan Ajar', description: extractErrorMessage(err) });
    } finally {
      setRevising(false);
    }
  };

  const handleSave = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (draft.judul.trim().length < 3) {
      showToast({ variant: 'error', title: 'Judul Bahan Ajar minimal 3 karakter.' });
      return;
    }
    setSaving(true);
    try {
      const parentModule = modules.find((m) => m.id === sourceModuleId);
      const sourceLink = parentModule
        ? {
            collection: 'teaching_modules',
            id: parentModule.id,
            title: parentModule.judul,
            type: 'Modul Ajar',
            updatedAt: parentModule.updatedAt,
          }
        : undefined;

      const saved = await curriculumDataService.saveMaterial(
        user.uid,
        {
          ...draft,
          document_id: docId,
          learning_context_id: selectedContextId || null,
          module_id: sourceModuleId || null,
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
        title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'Bahan Ajar disimpan ke database & arsip',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan Bahan Ajar', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeMaterial(deleteTarget.id);
      if (editingId === deleteTarget.id) resetEditor();
      await loadAll();
      showToast({ variant: 'success', title: 'Bahan Ajar dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus Bahan Ajar', description: extractErrorMessage(err) });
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
        <tr><td><strong>Bab / Pokok Bahasan</strong></td><td>${escapeHtml(draft.bab_materi || draftContext.materi_pokok || '—')}</td></tr>
        <tr><td><strong>Semester / Tahun Pelajaran</strong></td><td>${escapeHtml(periodLabel)}</td></tr>
        <tr><td><strong>Penyusun</strong></td><td>${escapeHtml(activeTeacher?.nama_lengkap || '—')}</td></tr>
      </table>
      <h2>1. Ringkasan Materi</h2>${nl2brHtml(draft.ringkasan_materi)}
      <h2>2. Penjelasan Konsep Utama</h2>${nl2brHtml(draft.penjelasan_konsep)}
      <h2>3. Contoh Penerapan dalam Kehidupan Sehari-hari</h2>${nl2brHtml(draft.contoh_penerapan)}
      <h2>4. Aktivitas Belajar Siswa</h2>${nl2brHtml(draft.aktivitas_belajar)}
      <h2>5. Latihan Soal &amp; Petunjuk</h2>
      <ol>
        ${draft.latihan_soal
          .map(
            (l) =>
              `<li><strong>${escapeHtml(l.soal)}</strong><br/><span style="color:#475569;font-size:9.5pt;">Petunjuk: ${escapeHtml(l.petunjuk_jawaban)}</span></li>`
          )
          .join('')}
      </ol>
      <h2>6. Glosarium</h2>
      <table><thead><tr><th style="width:30%">Istilah</th><th>Arti</th></tr></thead><tbody>${draft.glosarium.map((g) => `<tr><td><strong>${escapeHtml(g.istilah)}</strong></td><td>${escapeHtml(g.arti)}</td></tr>`).join('')}</tbody></table>
      <h2>7. Rangkuman</h2>${nl2brHtml(draft.rangkuman)}
      <h2>8. Refleksi</h2>${nl2brHtml(draft.refleksi)}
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
    draftContext.materi_pokok,
    periodLabel,
  ]);

  const filteredList = useMemo(
    () => materials.filter((m) => m.judul.toLowerCase().includes(searchTerm.toLowerCase())),
    [materials, searchTerm]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Generator Bahan Ajar MI</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Susun bahan bacaan siswa per bab lengkap dengan konsep, contoh penerapan nyata, aktivitas, latihan soal, glosarium, dan rangkuman.
        </p>
      </div>

      <LearningContextPanel
        compactByDefault
        mode="bahan-ajar"
        linkedSourceLabel={
          selectedModule
            ? `Tersinkron dengan Modul Ajar: ${selectedModule.judul}`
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
                <FileText className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Editor Bahan Ajar 9 Komponen</h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <Button size="sm" variant="ghost" onClick={resetEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                    Buat Baru
                  </Button>
                )}
                <Button loading={generating} onClick={handleGenerate} icon={<Sparkles className="h-4 w-4" />}>
                  Buat Bahan Ajar dengan AI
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
                  Hubungkan ke Modul Ajar agar konsep, glosarium, dan latihan soal selaras otomatis.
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
              <Input
                label="Bab / Sub-bab Materi"
                placeholder="Misal: Bab 3 — Kisah Teladan Nabi Ibrahim AS"
                value={draft.bab_materi}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft((p) => ({ ...p, bab_materi: val }));
                  setDraftContext((prev) => ({ ...prev, materi_pokok: val }));
                }}
              />
            </div>

            <Input
              label="Judul Bahan Ajar"
              placeholder="Misal: Bahan Ajar Akidah Akhlak Kelas 4"
              value={draft.judul}
              onChange={(e) => setDraft((p) => ({ ...p, judul: e.target.value }))}
            />

            <Textarea
              label="Ringkasan Materi"
              rows={3}
              value={draft.ringkasan_materi}
              onChange={(e) => setDraft((p) => ({ ...p, ringkasan_materi: e.target.value }))}
            />

            <Textarea
              label="Penjelasan Konsep (Sesuai Usia Perkembangan Siswa MI)"
              rows={6}
              value={draft.penjelasan_konsep}
              onChange={(e) => setDraft((p) => ({ ...p, penjelasan_konsep: e.target.value }))}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="Contoh Penerapan di Kehidupan Sehari-hari"
                rows={4}
                value={draft.contoh_penerapan}
                onChange={(e) => setDraft((p) => ({ ...p, contoh_penerapan: e.target.value }))}
              />
              <Textarea
                label="Aktivitas Belajar Mandiri / Terbimbing"
                rows={4}
                value={draft.aktivitas_belajar}
                onChange={(e) => setDraft((p) => ({ ...p, aktivitas_belajar: e.target.value }))}
              />
            </div>

            {/* Latihan Soal */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Latihan Soal ({draft.latihan_soal.length})
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft((p) => ({
                      ...p,
                      latihan_soal: [...p.latihan_soal, { soal: '', petunjuk_jawaban: '' }],
                    }))
                  }
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Tambah Latihan
                </Button>
              </div>
              {draft.latihan_soal.map((item, idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0f764a] dark:text-emerald-400">Latihan #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          latihan_soal: p.latihan_soal.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <Input
                    label="Pertanyaan"
                    value={item.soal}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        latihan_soal: p.latihan_soal.map((r, i) =>
                          i === idx ? { ...r, soal: e.target.value } : r
                        ),
                      }))
                    }
                  />
                  <Input
                    label="Petunjuk Jawaban"
                    value={item.petunjuk_jawaban}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        latihan_soal: p.latihan_soal.map((r, i) =>
                          i === idx ? { ...r, petunjuk_jawaban: e.target.value } : r
                        ),
                      }))
                    }
                  />
                </div>
              ))}
            </div>

            {/* Glosarium */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">Glosarium ({draft.glosarium.length})</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setDraft((p) => ({ ...p, glosarium: [...p.glosarium, { istilah: '', arti: '' }] }))
                  }
                  icon={<Plus className="h-3.5 w-3.5" />}
                >
                  Tambah Istilah
                </Button>
              </div>
              {draft.glosarium.map((g, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-4">
                    <Input
                      placeholder="Istilah"
                      value={g.istilah}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          glosarium: p.glosarium.map((r, i) =>
                            i === idx ? { ...r, istilah: e.target.value } : r
                          ),
                        }))
                      }
                    />
                  </div>
                  <div className="col-span-7">
                    <Input
                      placeholder="Arti"
                      value={g.arti}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          glosarium: p.glosarium.map((r, i) =>
                            i === idx ? { ...r, arti: e.target.value } : r
                          ),
                        }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, glosarium: p.glosarium.filter((_, i) => i !== idx) }))
                    }
                    className="col-span-1 p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Textarea
                label="Rangkuman Akhir Bab"
                rows={3}
                value={draft.rangkuman}
                onChange={(e) => setDraft((p) => ({ ...p, rangkuman: e.target.value }))}
              />
              <Textarea
                label="Refleksi Pembelajaran"
                rows={3}
                value={draft.refleksi}
                onChange={(e) => setDraft((p) => ({ ...p, refleksi: e.target.value }))}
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
                const found = materials.find((m) => m.id === editingId);
                if (found) setDeleteTarget(found);
              }}
              saveLabel={editingId ? 'Perbarui Bahan Ajar' : 'Simpan Bahan Ajar'}
            />
          )}
        </div>

        <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Bahan Ajar Tersimpan ({materials.length})</h2>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari bahan ajar..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
            />
          </div>

          {loadingList ? (
            <LoadingState rows={4} />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Belum ada Bahan Ajar"
              description="Susun bahan ajar siswa per bab dengan AI lalu simpan ke arsip."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredList.map((m) => (
                <li key={m.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(m)}
                    className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                  >
                    <p
                      className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                        editingId === m.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {m.judul}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {m.bab_materi || `Fase ${m.fase}`} · {m.status}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeId(m.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(m)}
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
        title={draft.judul || 'Bahan Ajar Siswa MI'}
        subtitle={`${subjName}${clsInfo ? ` · ${formatClassLabel(clsInfo, 'paren')}` : ` · Fase ${draftContext.fase}`}`}
        periodLabel={periodLabel}
        htmlBody={printHtml}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Bahan Ajar?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />
    </div>
  );
}
