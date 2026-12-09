import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookMarked,
  ClipboardCheck,
  FilePlus2,
  FileText,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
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
import type {
  DocumentStatus,
  GlossaryEntry,
  LearningObjective,
  LearningOutcome,
  LearningSequence,
  ModuleMeetingStep,
  TeachingModule,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import {
  CUSTOM_OPTION_VALUE,
  LEARNING_MODEL_SELECT_GROUPS,
  getLearningModelSpec,
} from '../utils/constants';
import { resolveCurriculumProfile } from '../utils/curriculumProfiles';
import { safeStr, safeStrList } from '../utils/firestoreSanitize';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

type ModuleTabKey = 'umum' | 'inti' | 'kegiatan' | 'asesmen' | 'lampiran';

interface ModuleDraftState {
  judul: string;
  identitas_modul: string;
  kompetensi_awal: string;
  karakteristik_peserta_didik: string;
  profil_lulusan: string[];
  sarana_prasarana: string;
  target_peserta_didik: string;
  model_pembelajaran: string;
  metode_pembelajaran: string;
  tujuan_pembelajaran: string;
  pemahaman_bermakna: string;
  pertanyaan_pemantik: string[];
  persiapan_pembelajaran: string;
  kegiatan_pembelajaran: ModuleMeetingStep[];
  diferensiasi: string;
  asesmen_awal: string;
  asesmen_formatif: string;
  asesmen_sumatif: string;
  pengayaan_remedial: string;
  refleksi_guru: string;
  refleksi_peserta_didik: string;
  lkpd_ringkas: string;
  bahan_bacaan: string;
  glosarium: GlossaryEntry[];
  daftar_pustaka: string[];
  lampiran: string;
}

const EMPTY_MODULE: ModuleDraftState = {
  judul: '',
  identitas_modul: '',
  kompetensi_awal: '',
  karakteristik_peserta_didik: '',
  profil_lulusan: [],
  sarana_prasarana: '',
  target_peserta_didik: '',
  model_pembelajaran: '',
  metode_pembelajaran: '',
  tujuan_pembelajaran: '',
  pemahaman_bermakna: '',
  pertanyaan_pemantik: [],
  persiapan_pembelajaran: '',
  kegiatan_pembelajaran: [],
  diferensiasi: '',
  asesmen_awal: '',
  asesmen_formatif: '',
  asesmen_sumatif: '',
  pengayaan_remedial: '',
  refleksi_guru: '',
  refleksi_peserta_didik: '',
  lkpd_ringkas: '',
  bahan_bacaan: '',
  glosarium: [],
  daftar_pustaka: [],
  lampiran: '',
};

function sanitizeModuleDraft(raw?: Partial<ModuleDraftState> | null): ModuleDraftState {
  const src = raw ?? {};
  return {
    judul: safeStr(src.judul, 200),
    identitas_modul: safeStr(src.identitas_modul, 3000),
    kompetensi_awal: safeStr(src.kompetensi_awal, 3000),
    karakteristik_peserta_didik: safeStr(src.karakteristik_peserta_didik, 3000),
    profil_lulusan: safeStrList(src.profil_lulusan, 12, 200),
    sarana_prasarana: safeStr(src.sarana_prasarana, 3000),
    target_peserta_didik: safeStr(src.target_peserta_didik, 1500),
    model_pembelajaran: safeStr(src.model_pembelajaran, 300),
    metode_pembelajaran: safeStr(src.metode_pembelajaran, 500),
    tujuan_pembelajaran: safeStr(src.tujuan_pembelajaran, 4000),
    pemahaman_bermakna: safeStr(src.pemahaman_bermakna, 3000),
    pertanyaan_pemantik: safeStrList(src.pertanyaan_pemantik, 15, 500),
    persiapan_pembelajaran: safeStr(src.persiapan_pembelajaran, 3000),
    kegiatan_pembelajaran: (Array.isArray(src.kegiatan_pembelajaran) ? src.kegiatan_pembelajaran : [])
      .slice(0, 20)
      .map((k, idx) => ({
        pertemuan_ke: Number.isFinite(Number(k?.pertemuan_ke)) ? Math.round(Number(k.pertemuan_ke)) : idx + 1,
        topik: safeStr(k?.topik, 300),
        pendahuluan: safeStr(k?.pendahuluan, 3000),
        inti: safeStr(k?.inti, 6000),
        penutup: safeStr(k?.penutup, 3000),
      })),
    diferensiasi: safeStr(src.diferensiasi, 4000),
    asesmen_awal: safeStr(src.asesmen_awal, 3000),
    asesmen_formatif: safeStr(src.asesmen_formatif, 3000),
    asesmen_sumatif: safeStr(src.asesmen_sumatif, 3000),
    pengayaan_remedial: safeStr(src.pengayaan_remedial, 4000),
    refleksi_guru: safeStr(src.refleksi_guru, 3000),
    refleksi_peserta_didik: safeStr(src.refleksi_peserta_didik, 3000),
    lkpd_ringkas: safeStr(src.lkpd_ringkas, 6000),
    bahan_bacaan: safeStr(src.bahan_bacaan, 6000),
    glosarium: (Array.isArray(src.glosarium) ? src.glosarium : [])
      .slice(0, 30)
      .map((g) => ({
        istilah: safeStr(g?.istilah, 150),
        arti: safeStr(g?.arti, 1000),
      })),
    daftar_pustaka: safeStrList(src.daftar_pustaka, 20, 500),
    lampiran: safeStr(src.lampiran, 4000),
  };
}

const MODE_OPTIONS = [
  { value: '1 Pertemuan', label: '1 Pertemuan Fokus' },
  { value: 'Beberapa Pertemuan', label: 'Beberapa Pertemuan Terintegrasi' },
  { value: 'Per Bab', label: 'Modul Lengkap Per Bab / Tema' },
  { value: 'Dari ATP', label: 'Disusun dari Alur Tujuan Pembelajaran (ATP)' },
  { value: 'Dari CP dan TP', label: 'Disusun dari CP dan TP' },
];

export function ModulAjarPage({ onNavigate }: { onNavigate?: (route: AppRouteKey) => void }) {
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
    setSyncedModuleId,
    applyModuleToContext,
  } = useLearningContext();

  const [loadingList, setLoadingList] = useState(true);
  const [modules, setModules] = useState<TeachingModule[]>([]);
  const [cpList, setCpList] = useState<LearningOutcome[]>([]);
  const [tpList, setTpList] = useState<LearningObjective[]>([]);
  const [atpList, setAtpList] = useState<LearningSequence[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docId, setDocId] = useState<string | null>(null);
  const [versionNum, setVersionNum] = useState(1);
  const [status, setStatus] = useState<DocumentStatus>('Draft');

  const [sourceCpId, setSourceCpId] = useState('');
  const [sourceTpId, setSourceTpId] = useState('');
  const [sourceAtpId, setSourceAtpId] = useState('');
  const [selectedTpKeys, setSelectedTpKeys] = useState<string[]>([]);
  const [targetPertemuanInput, setTargetPertemuanInput] = useState<number>(1);
  const [modePenyusunan, setModePenyusunan] = useState('1 Pertemuan');
  const [upstream, setUpstream] = useState<UpstreamStatusInfo | null>(null);

  const [draft, setDraft] = useState<ModuleDraftState>(EMPTY_MODULE);
  const [activeTab, setActiveTab] = useState<ModuleTabKey>('umum');
  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [regeneratingKey, setRegeneratingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeachingModule | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [forceCustomModel, setForceCustomModel] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [mods, cps, tps, atps] = await Promise.all([
        curriculumDataService.listModules(user.uid),
        curriculumDataService.listCP(user.uid),
        curriculumDataService.listTP(user.uid),
        curriculumDataService.listATP(user.uid),
      ]);
      setModules(mods);
      setCpList(cps);
      setTpList(tps);
      setAtpList(atps);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat modul ajar',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoadingList(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedSourceTp = useMemo(
    () => tpList.find((t) => t.id === sourceTpId),
    [tpList, sourceTpId]
  );
  const selectedSourceAtp = useMemo(
    () => atpList.find((a) => a.id === sourceAtpId),
    [atpList, sourceAtpId]
  );

  interface UnifiedTpAtpItem {
    key: string;
    urutan: number;
    kode_tp: string;
    materi: string;
    tujuan: string;
    indikator: string;
    semester?: 'Ganjil' | 'Genap';
    alokasi_jp: number;
    prasyarat?: string;
    profil_lulusan?: string;
  }

  const availableTpAtpItems = useMemo<UnifiedTpAtpItem[]>(() => {
    const tpByCode = new Map(
      (selectedSourceTp?.items ?? []).map((item) => [item.kode_tp.trim().toUpperCase(), item])
    );

    if (selectedSourceAtp && selectedSourceAtp.items.length > 0) {
      return selectedSourceAtp.items.map((item, idx) => {
        const matchedTp = tpByCode.get(item.kode_tp.trim().toUpperCase());
        return {
          key: `atp:${item.kode_tp || idx + 1}:${idx}`,
          urutan: item.urutan || idx + 1,
          kode_tp: item.kode_tp || `TP-${idx + 1}`,
          materi: item.materi || matchedTp?.materi || '',
          tujuan: item.tujuan || matchedTp?.tujuan || '',
          indikator: matchedTp?.indikator || '',
          semester: item.semester,
          alokasi_jp: Number(item.alokasi_jp) || Number(matchedTp?.estimasi_jp) || 2,
          prasyarat: item.prasyarat,
          profil_lulusan: item.profil_lulusan,
        };
      });
    }

    if (selectedSourceTp && selectedSourceTp.items.length > 0) {
      return selectedSourceTp.items.map((item, idx) => ({
        key: `tp:${item.kode_tp || idx + 1}:${idx}`,
        urutan: idx + 1,
        kode_tp: item.kode_tp || `TP-${idx + 1}`,
        materi: item.materi,
        tujuan: item.tujuan,
        indikator: item.indikator,
        alokasi_jp: Number(item.estimasi_jp) || 2,
      }));
    }

    return [];
  }, [selectedSourceAtp, selectedSourceTp]);

  useEffect(() => {
    if (availableTpAtpItems.length === 0) {
      setSelectedTpKeys([]);
      return;
    }
    const allKeys = availableTpAtpItems.map((i) => i.key);
    setSelectedTpKeys(allKeys);
    setTargetPertemuanInput(Math.min(16, Math.max(1, allKeys.length)));
  }, [availableTpAtpItems]);

  useEffect(() => {
    if (availableTpAtpItems.length === 0) {
      setTargetPertemuanInput(draftContext.jumlah_pertemuan || 1);
    }
  }, [availableTpAtpItems.length, draftContext.jumlah_pertemuan]);

  const selectedTpAtpItems = useMemo(() => {
    if (availableTpAtpItems.length === 0) return [];
    const keySet = new Set(selectedTpKeys);
    return availableTpAtpItems.filter((i) => keySet.has(i.key));
  }, [availableTpAtpItems, selectedTpKeys]);

  const plannedTotalJp = useMemo(() => {
    if (selectedTpAtpItems.length > 0) {
      return selectedTpAtpItems.reduce((sum, item) => sum + (Number(item.alokasi_jp) || 0), 0);
    }
    return draftContext.alokasi_waktu_jp || 2;
  }, [selectedTpAtpItems, draftContext.alokasi_waktu_jp]);

  const effectivePertemuan = useMemo(() => {
    if (availableTpAtpItems.length === 0) {
      return Math.max(1, draftContext.jumlah_pertemuan || 1);
    }
    return Math.min(24, Math.max(1, targetPertemuanInput || selectedTpAtpItems.length || 1));
  }, [availableTpAtpItems.length, draftContext.jumlah_pertemuan, targetPertemuanInput, selectedTpAtpItems.length]);

  const selectTpAtpSubset = (items: UnifiedTpAtpItem[]) => {
    setSelectedTpKeys(items.map((i) => i.key));
    if (items.length === 1) {
      const jp = items[0].alokasi_jp || 2;
      const suggestedMeetings =
        modePenyusunan === '1 Pertemuan' ? 1 : Math.min(6, Math.max(1, Math.round(jp / 2) || 1));
      setTargetPertemuanInput(suggestedMeetings);
    } else if (items.length > 1) {
      setTargetPertemuanInput(Math.min(16, items.length));
    }
  };

  const buildUpstreamText = useCallback(() => {
    const parts: string[] = [];
    const cp = cpList.find((c) => c.id === sourceCpId);

    if (cp) {
      parts.push(
        `CP Acuan (${cp.judul}):\n${cp.elemen_cp.map((e) => `- ${e.elemen}: ${e.capaian}`).join('\n')}`
      );
    }

    if (selectedTpAtpItems.length > 0) {
      const sourceNames = [
        selectedSourceTp ? `TP: ${selectedSourceTp.judul} (${selectedSourceTp.items.length} butir)` : '',
        selectedSourceAtp ? `ATP: ${selectedSourceAtp.judul} (${selectedSourceAtp.items.length} alur)` : '',
      ]
        .filter(Boolean)
        .join(' & ');

      parts.push(
        `Daftar TP/ATP Acuan Terpilih (${selectedTpAtpItems.length} butir dari ${sourceNames}, Total ${plannedTotalJp} JP):\n` +
          selectedTpAtpItems
            .map(
              (item, idx) =>
                `${idx + 1}. [${item.kode_tp}]${item.semester ? ` (Semester ${item.semester}, ${item.alokasi_jp} JP)` : ` (${item.alokasi_jp} JP)`} Materi: ${item.materi} | TP: ${item.tujuan}${item.indikator ? ` | Indikator: ${item.indikator}` : ''}${item.prasyarat ? ` | Prasyarat: ${item.prasyarat}` : ''}`
            )
            .join('\n')
      );
    } else {
      if (selectedSourceTp) {
        parts.push(
          `TP Acuan (${selectedSourceTp.judul}):\n${selectedSourceTp.items.map((i) => `- [${i.kode_tp}] ${i.tujuan} (Indikator: ${i.indikator})`).join('\n')}`
        );
      }
      if (selectedSourceAtp) {
        parts.push(
          `ATP Acuan (${selectedSourceAtp.judul}):\n${selectedSourceAtp.items.map((i) => `${i.urutan}. [${i.kode_tp}] ${i.materi} - ${i.tujuan} (${i.alokasi_jp} JP)`).join('\n')}`
        );
      }
    }
    return parts.join('\n\n') || undefined;
  }, [cpList, sourceCpId, selectedTpAtpItems, selectedSourceTp, selectedSourceAtp, plannedTotalJp]);

  const loadModuleIntoEditor = async (m: TeachingModule) => {
    setEditingId(m.id);
    setSyncedModuleId(m.id);
    applyModuleToContext(m);
    setDocId(m.document_id);
    setVersionNum(m.version_number);
    setStatus(m.status);
    setSourceCpId(m.cp_id || '');
    setSourceTpId(m.tp_id || '');
    setSourceAtpId(m.atp_id || '');
    setModePenyusunan(m.mode_penyusunan || '1 Pertemuan');
    setForceCustomModel(false);
    setDraft({
      judul: m.judul || '',
      identitas_modul: m.identitas_modul || '',
      kompetensi_awal: m.kompetensi_awal || '',
      karakteristik_peserta_didik: m.karakteristik_peserta_didik || '',
      profil_lulusan: Array.isArray(m.profil_lulusan) ? m.profil_lulusan : [],
      sarana_prasarana: m.sarana_prasarana || '',
      target_peserta_didik: m.target_peserta_didik || '',
      model_pembelajaran: m.model_pembelajaran || '',
      metode_pembelajaran: m.metode_pembelajaran || '',
      tujuan_pembelajaran: m.tujuan_pembelajaran || '',
      pemahaman_bermakna: m.pemahaman_bermakna || '',
      pertanyaan_pemantik: Array.isArray(m.pertanyaan_pemantik) ? m.pertanyaan_pemantik : [],
      persiapan_pembelajaran: m.persiapan_pembelajaran || '',
      kegiatan_pembelajaran: Array.isArray(m.kegiatan_pembelajaran) ? m.kegiatan_pembelajaran : [],
      diferensiasi: m.diferensiasi || '',
      asesmen_awal: m.asesmen_awal || '',
      asesmen_formatif: m.asesmen_formatif || '',
      asesmen_sumatif: m.asesmen_sumatif || '',
      pengayaan_remedial: m.pengayaan_remedial || '',
      refleksi_guru: m.refleksi_guru || '',
      refleksi_peserta_didik: m.refleksi_peserta_didik || '',
      lkpd_ringkas: m.lkpd_ringkas || '',
      bahan_bacaan: m.bahan_bacaan || '',
      glosarium: Array.isArray(m.glosarium) ? m.glosarium : [],
      daftar_pustaka: Array.isArray(m.daftar_pustaka) ? m.daftar_pustaka : [],
      lampiran: m.lampiran || '',
    });

    setUpstream(null);
    if (user && m.source_doc_id) {
      try {
        const col = m.atp_id
          ? 'learning_sequences'
          : m.tp_id
          ? 'learning_objectives'
          : 'learning_outcomes';
        const label = m.atp_id ? 'ATP' : m.tp_id ? 'TP' : 'CP';
        setUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: col,
            sourceId: m.source_doc_id,
            recordedSourceUpdatedAt: m.source_updated_at,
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
    setForceCustomModel(false);
    setDraft(EMPTY_MODULE);
    setUpstream(null);
  };

  const buildAlignedPromptContext = useCallback(() => {
    const baseCtx = buildPromptContext(buildUpstreamText());
    if (selectedTpAtpItems.length === 0) {
      return {
        promptCtx: baseCtx,
        targetPertemuan: effectivePertemuan,
        selectedTpCodes: [] as string[],
      };
    }
    const uniqueMateri = Array.from(
      new Set(selectedTpAtpItems.map((i) => i.materi.trim()).filter(Boolean))
    );
    const materiSummary =
      selectedTpAtpItems.length === 1
        ? `${selectedTpAtpItems[0].materi} (${selectedTpAtpItems[0].kode_tp})`
        : uniqueMateri.slice(0, 5).join(', ') + (uniqueMateri.length > 5 ? ', dll.' : '');

    return {
      promptCtx: {
        ...baseCtx,
        materi: materiSummary || baseCtx.materi,
        alokasiWaktuJp: plannedTotalJp,
        jumlahPertemuan: effectivePertemuan,
        tujuanPembelajaran: selectedTpAtpItems
          .map((item, idx) => `${idx + 1}. [${item.kode_tp}] ${item.tujuan}`)
          .join('\n'),
      },
      targetPertemuan: effectivePertemuan,
      selectedTpCodes: selectedTpAtpItems.map((i) => i.kode_tp),
    };
  }, [buildPromptContext, buildUpstreamText, selectedTpAtpItems, effectivePertemuan, plannedTotalJp]);

  const handleGenerate = async () => {
    if (!user) return;
    if (availableTpAtpItems.length > 0 && selectedTpAtpItems.length === 0) {
      showToast({
        variant: 'error',
        title: 'Pilih minimal 1 butir TP/ATP',
        description: 'Centang minimal satu TP/ATP acuan atau klik Semua agar Modul Ajar sesuai dengan TP Anda.',
      });
      return;
    }
    setGenerating(true);
    try {
      const { promptCtx, targetPertemuan, selectedTpCodes } = buildAlignedPromptContext();
      const res = await aiService.generateDocument<ModuleDraftState>({
        userId: user.uid,
        jenisDokumen: 'Modul Ajar',
        context: promptCtx,
        depth,
        modelName,
        options: {
          modePenyusunan,
          targetPertemuan,
          selectedTpCodes,
        },
      });
      setDraft(sanitizeModuleDraft(res.data));
      showToast({
        variant: 'success',
        title:
          selectedTpCodes.length > 0
            ? `Modul Ajar tersusun sesuai ${selectedTpCodes.length} TP (${targetPertemuan} pertemuan)`
            : 'Modul Ajar 25 komponen berhasil disusun',
        description: 'Silakan tinjau tiap tab dan gunakan Regenerate Bagian Ini jika ada bagian yang ingin disesuaikan.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyusun Modul Ajar',
        description: extractErrorMessage(err),
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleFullRevise = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      const { promptCtx } = buildAlignedPromptContext();
      const res = await aiService.reviseDocument<ModuleDraftState>({
        userId: user.uid,
        jenisDokumen: 'Modul Ajar',
        currentData: draft as unknown as Record<string, unknown>,
        instruction,
        context: promptCtx,
        modelName,
      });
      setDraft(sanitizeModuleDraft(res.data));
      showToast({ variant: 'success', title: 'Seluruh Modul Ajar berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal merevisi Modul Ajar',
        description: extractErrorMessage(err),
      });
    } finally {
      setRevising(false);
    }
  };

  const handleRegenerateSection = async (
    sectionKey: keyof ModuleDraftState,
    label: string,
    customInstruction?: string
  ) => {
    if (!user) return;
    setRegeneratingKey(sectionKey);
    try {
      const { promptCtx } = buildAlignedPromptContext();
      const res = await aiService.reviseDocument<{ sectionKey: string; updatedText: string }>({
        userId: user.uid,
        jenisDokumen: 'Modul Ajar',
        currentData: draft as unknown as Record<string, unknown>,
        targetSection: sectionKey,
        instruction:
          customInstruction ||
          `Perbarui dan sempurnakan bagian "${label}" agar lebih kontekstual untuk siswa MI Fase ${draftContext.fase} dan selaras dengan tujuan pembelajaran.`,
        context: promptCtx,
        modelName,
      });

      const updatedText = safeStr(res.data?.updatedText, 6000).trim();
      setDraft((prev) => {
        if (
          sectionKey === 'profil_lulusan' ||
          sectionKey === 'pertanyaan_pemantik' ||
          sectionKey === 'daftar_pustaka'
        ) {
          const lines = updatedText
            .split('\n')
            .map((l) => l.replace(/^[-*\d.)\s]+/, '').trim())
            .filter(Boolean);
          return { ...prev, [sectionKey]: lines.length > 0 ? lines : prev[sectionKey] };
        }
        return { ...prev, [sectionKey]: updatedText };
      });
      showToast({ variant: 'success', title: `Bagian "${label}" diperbarui oleh AI` });
    } catch (err) {
      showToast({
        variant: 'error',
        title: `Gagal memperbarui ${label}`,
        description: extractErrorMessage(err),
      });
    } finally {
      setRegeneratingKey(null);
    }
  };

  const saveCurrentModule = async (acknowledgeOnly = false): Promise<TeachingModule | null> => {
    if (!user) return null;
    if (draft.judul.trim().length < 3) {
      showToast({ variant: 'error', title: 'Judul Modul Ajar minimal 3 karakter.' });
      return null;
    }
    setSaving(true);
    try {
      const primarySource =
        (sourceAtpId && {
          collection: 'learning_sequences',
          doc: atpList.find((a) => a.id === sourceAtpId),
          type: 'ATP',
        }) ||
        (sourceTpId && {
          collection: 'learning_objectives',
          doc: tpList.find((t) => t.id === sourceTpId),
          type: 'TP',
        }) ||
        (sourceCpId && {
          collection: 'learning_outcomes',
          doc: cpList.find((c) => c.id === sourceCpId),
          type: 'CP',
        }) ||
        null;

      const sourceLink =
        primarySource && primarySource.doc
          ? {
              collection: primarySource.collection,
              id: primarySource.doc.id,
              title: primarySource.doc.judul,
              type: primarySource.type,
              updatedAt: primarySource.doc.updatedAt,
            }
          : undefined;

      const saved = await curriculumDataService.saveModule(
        user.uid,
        {
          ...draft,
          document_id: docId,
          learning_context_id: selectedContextId || null,
          atp_id: sourceAtpId || null,
          cp_id: sourceCpId || null,
          tp_id: sourceTpId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          academic_year_id: draftContext.academic_year_id || null,
          teacher_id: draftContext.teacher_id || null,
          madrasah_id: draftContext.madrasah_id || null,
          mode_penyusunan: modePenyusunan,
          tingkat_kedalaman: depth,
          fase: draftContext.fase,
          semester: draftContext.semester ?? null,
          kurikulum: draftContext.kurikulum || null,
          jumlah_pertemuan: draft.kegiatan_pembelajaran.length || effectivePertemuan || 1,
          alokasi_waktu_jp: plannedTotalJp || draftContext.alokasi_waktu_jp || 2,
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

      await loadModuleIntoEditor(saved);
      await loadAll();
      setSyncedModuleId(saved.id);
      showToast({
        variant: 'success',
        title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'Modul Ajar disimpan ke database & arsip',
      });
      return saved;
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan Modul Ajar', description: extractErrorMessage(err) });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (acknowledgeOnly = false) => {
    await saveCurrentModule(acknowledgeOnly);
  };

  const handleSyncToNextGenerator = async (target: 'asesmen' | 'lkpd' | 'bahan-ajar') => {
    const saved = await saveCurrentModule(false);
    if (!saved) return;
    applyModuleToContext(saved);
    onNavigate?.(target);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeModule(deleteTarget.id);
      if (editingId === deleteTarget.id) resetEditor();
      await loadAll();
      showToast({ variant: 'success', title: 'Modul Ajar dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus modul', description: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const SectionHeader = ({
    label,
    sectionKey,
    number,
  }: {
    label: string;
    sectionKey: keyof ModuleDraftState;
    number: number;
  }) => (
    <div className="flex items-center justify-between gap-2 mb-1.5">
      <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
        {number}. {label}
      </span>
      <button
        type="button"
        disabled={regeneratingKey !== null || !draft.judul}
        onClick={() => handleRegenerateSection(sectionKey, label)}
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-[#0f764a] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 disabled:opacity-40 cursor-pointer"
      >
        <RefreshCw className={`h-3 w-3 ${regeneratingKey === sectionKey ? 'animate-spin' : ''}`} />
        <span>{regeneratingKey === sectionKey ? 'Memproses...' : 'Regenerate Bagian Ini'}</span>
      </button>
    </div>
  );

  const activeMadrasah = madrasahs.find((m) => m.id === draftContext.madrasah_id) || madrasahs[0];
  const activeTeacher = teachers.find((t) => t.id === draftContext.teacher_id) || teachers[0];
  const activeYear = years.find((y) => y.id === draftContext.academic_year_id) || years[0];
  const subjName = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel || '';
  const clsInfo = classes.find((c) => c.id === draftContext.class_id);
  const semesterLabel = draftContext.semester || activeYear?.semester || 'Ganjil';
  const periodLabel = activeYear
    ? `Semester ${semesterLabel} · Tahun Pelajaran ${activeYear.tahun_pelajaran}`
    : `Semester ${semesterLabel}`;

  const activeCurriculumProfile = useMemo(
    () => resolveCurriculumProfile(draftContext.kurikulum),
    [draftContext.kurikulum]
  );

  const printHtml = useMemo(() => {
    const kelasLabel = clsInfo ? formatClassLabel(clsInfo, 'paren') : `Fase ${draftContext.fase}`;
    const totalMeetingsPrint = draft.kegiatan_pembelajaran.length || effectivePertemuan || 1;
    const tpCodesSummary =
      selectedTpAtpItems.length > 0
        ? selectedTpAtpItems.map((i) => i.kode_tp).join(', ')
        : '';
    const profilHtml =
      draft.profil_lulusan.length > 0
        ? draft.profil_lulusan.map((p) => `• ${escapeHtml(p)}`).join('<br/>')
        : '—';
    const glosariumHtml =
      draft.glosarium.length > 0
        ? `<table><thead><tr><th style="width:30%">Istilah</th><th>Arti</th></tr></thead><tbody>${draft.glosarium.map((g) => `<tr><td><strong>${escapeHtml(g.istilah)}</strong></td><td>${escapeHtml(g.arti)}</td></tr>`).join('')}</tbody></table>`
        : '<p>—</p>';
    const pustakaHtml =
      draft.daftar_pustaka.length > 0
        ? `<ol>${draft.daftar_pustaka.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ol>`
        : '<p>—</p>';

    return `
      <table class="meta-table">
        <tr><td style="width:28%"><strong>Madrasah</strong></td><td>${escapeHtml(activeMadrasah?.nama_madrasah || '—')}</td></tr>
        <tr><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtml(activeCurriculumProfile.shortLabel)} (${escapeHtml(activeCurriculumProfile.regulasi)})</td></tr>
        <tr><td><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subjName || '—')}</td></tr>
        <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasLabel)} · Fase ${escapeHtml(draftContext.fase)}</td></tr>
        <tr><td><strong>Semester / Tahun Pelajaran</strong></td><td>${escapeHtml(periodLabel)}</td></tr>
        <tr><td><strong>Alokasi Waktu &amp; Pertemuan</strong></td><td>${plannedTotalJp} JP (${totalMeetingsPrint} Pertemuan)</td></tr>
        ${tpCodesSummary ? `<tr><td><strong>Kode TP / ATP Acuan</strong></td><td>${escapeHtml(tpCodesSummary)} (${selectedTpAtpItems.length} butir)</td></tr>` : ''}
        <tr><td><strong>Penyusun</strong></td><td>${escapeHtml(activeTeacher?.nama_lengkap || '—')}</td></tr>
      </table>

      <h2>A. Informasi Umum</h2>
      <table class="meta-table">
        <tr><td style="width:28%"><strong>1. Identitas Modul</strong></td><td>${nl2brHtml(draft.identitas_modul)}</td></tr>
        <tr><td><strong>2. Kompetensi Awal</strong></td><td>${nl2brHtml(draft.kompetensi_awal)}</td></tr>
        <tr><td><strong>3. Karakteristik Peserta Didik</strong></td><td>${nl2brHtml(draft.karakteristik_peserta_didik)}</td></tr>
        <tr><td><strong>4. ${escapeHtml(activeCurriculumProfile.profilDimensiLabel)}</strong></td><td>${profilHtml}</td></tr>
        <tr><td><strong>5. Sarana dan Prasarana</strong></td><td>${nl2brHtml(draft.sarana_prasarana)}</td></tr>
        <tr><td><strong>6. Target Peserta Didik</strong></td><td>${nl2brHtml(draft.target_peserta_didik)}</td></tr>
        <tr><td><strong>7. Model Pembelajaran</strong></td><td>${escapeHtml(draft.model_pembelajaran || '—')}</td></tr>
        <tr><td><strong>8. Metode Pembelajaran</strong></td><td>${escapeHtml(draft.metode_pembelajaran || '—')}</td></tr>
      </table>

      <h2>B. Komponen Inti</h2>
      <h3>9. Tujuan Pembelajaran</h3>${nl2brHtml(draft.tujuan_pembelajaran)}
      <h3>10. Pemahaman Bermakna</h3>${nl2brHtml(draft.pemahaman_bermakna)}
      <h3>11. Pertanyaan Pemantik</h3>${draft.pertanyaan_pemantik.length > 0 ? `<ul>${draft.pertanyaan_pemantik.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}</ul>` : '<p>—</p>'}
      <h3>12. Persiapan Pembelajaran</h3>${nl2brHtml(draft.persiapan_pembelajaran)}

      <h2>C. Kegiatan Pembelajaran (Komponen 13 · ${totalMeetingsPrint} Pertemuan)</h2>
      ${draft.kegiatan_pembelajaran
        .map(
          (k) => `
          <h3>Pertemuan ke-${k.pertemuan_ke}: ${escapeHtml(k.topik)}</h3>
          <table>
            <thead><tr><th style="width:22%">Tahap</th><th>Uraian Kegiatan</th></tr></thead>
            <tbody>
              <tr><td><strong>Pendahuluan</strong></td><td>${nl2brHtml(k.pendahuluan)}</td></tr>
              <tr><td><strong>Kegiatan Inti</strong></td><td>${nl2brHtml(k.inti)}</td></tr>
              <tr><td><strong>Penutup</strong></td><td>${nl2brHtml(k.penutup)}</td></tr>
            </tbody>
          </table>
        `
        )
        .join('')}

      <h2>D. Diferensiasi, Asesmen &amp; Refleksi</h2>
      <h3>14. Pembelajaran Berdiferensiasi</h3>${nl2brHtml(draft.diferensiasi)}
      <h3>15. Asesmen Awal (Diagnostik)</h3>${nl2brHtml(draft.asesmen_awal)}
      <h3>16. Asesmen Formatif</h3>${nl2brHtml(draft.asesmen_formatif)}
      <h3>17. Asesmen Sumatif</h3>${nl2brHtml(draft.asesmen_sumatif)}
      <h3>18. Pengayaan dan Remedial</h3>${nl2brHtml(draft.pengayaan_remedial)}
      <h3>19. Refleksi Guru</h3>${nl2brHtml(draft.refleksi_guru)}
      <h3>20. Refleksi Peserta Didik</h3>${nl2brHtml(draft.refleksi_peserta_didik)}

      <div class="page-break"></div>
      <h2>E. Lampiran &amp; Pustaka</h2>
      <h3>21. LKPD Ringkas</h3>${nl2brHtml(draft.lkpd_ringkas)}
      <h3>22. Bahan Bacaan Guru dan Siswa</h3>${nl2brHtml(draft.bahan_bacaan)}
      <h3>23. Glosarium</h3>${glosariumHtml}
      <h3>24. Daftar Pustaka</h3>${pustakaHtml}
      <h3>25. Lampiran Lainnya</h3>${nl2brHtml(draft.lampiran)}
    `;
  }, [
    draft,
    activeMadrasah,
    activeTeacher,
    activeCurriculumProfile,
    subjName,
    clsInfo,
    draftContext.fase,
    effectivePertemuan,
    plannedTotalJp,
    selectedTpAtpItems,
    periodLabel,
  ]);

  const filteredModules = useMemo(
    () => modules.filter((m) => m.judul.toLowerCase().includes(searchTerm.toLowerCase())),
    [modules, searchTerm]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Generator Modul Ajar MI (25 Komponen)
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Susun modul ajar lengkap dengan dukungan 5 mode penyusunan, penyuntingan tiap bagian, dan regenerasi per bagian oleh AI.
        </p>
      </div>

      <LearningContextPanel
        compactByDefault
        mode="modul-ajar"
        linkedSourceLabel={
          selectedTpAtpItems.length > 0
            ? `Acuan aktif: ${selectedTpAtpItems.length} butir TP/ATP (${plannedTotalJp} JP · ${effectivePertemuan} pertemuan)`
            : sourceCpId
            ? `Tersambung ke CP: ${cpList.find((c) => c.id === sourceCpId)?.judul || 'CP Terpilih'}`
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

          {/* Generation Controls */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <BookMarked className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Pengaturan Penyusunan Modul</h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <Button size="sm" variant="ghost" onClick={resetEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                    Buat Baru
                  </Button>
                )}
                <Button loading={generating} onClick={handleGenerate} icon={<Sparkles className="h-4 w-4" />}>
                  Buat Modul Ajar 25 Komponen
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/45 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold text-[#0f764a] dark:text-emerald-400">Kurikulum Acuan: {activeCurriculumProfile.shortLabel}</span>
                <span className="text-slate-500 dark:text-slate-400"> · {activeCurriculumProfile.regulasi}</span>
              </div>
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Fokus: {activeCurriculumProfile.profilDimensiLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Select
                label="Mode Penyusunan"
                value={modePenyusunan}
                onChange={(e) => setModePenyusunan(e.target.value)}
                options={MODE_OPTIONS}
              />
              <Select
                label="Sumber CP (Opsional)"
                value={sourceCpId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceCpId(id);
                  const cp = cpList.find((c) => c.id === id);
                  if (cp) {
                    setDraftContext((prev) => ({
                      ...prev,
                      referensi_cp: cp.elemen_cp.map((el) => `${el.elemen}: ${el.capaian}`).join('\n'),
                    }));
                  }
                }}
                placeholder="Pilih CP..."
                options={cpList.map((c) => ({
                  value: c.id,
                  label: `${c.judul} (${c.elemen_cp.length} elemen)`,
                }))}
              />
              <Select
                label="Sumber TP (Opsional)"
                value={sourceTpId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceTpId(id);
                  const tp = tpList.find((t) => t.id === id);
                  if (tp) {
                    if (tp.cp_id && !sourceCpId) setSourceCpId(tp.cp_id);
                    setDraftContext((prev) => ({
                      ...prev,
                      tujuan_pembelajaran: tp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
                      materi_pokok:
                        !prev.materi_pokok?.trim() && tp.materi_pokok
                          ? tp.materi_pokok
                          : prev.materi_pokok,
                    }));
                  }
                }}
                placeholder="Pilih TP..."
                options={tpList.map((t) => ({
                  value: t.id,
                  label: `${t.judul} (${t.items.length} TP)`,
                }))}
              />
              <Select
                label="Sumber ATP (Opsional)"
                value={sourceAtpId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceAtpId(id);
                  const atp = atpList.find((a) => a.id === id);
                  if (atp) {
                    if (atp.tp_id && !sourceTpId) setSourceTpId(atp.tp_id);
                    if (atp.cp_id && !sourceCpId) setSourceCpId(atp.cp_id);
                    setDraftContext((prev) => ({
                      ...prev,
                      tujuan_pembelajaran: atp.items
                        .map((i) => `${i.kode_tp}: ${i.tujuan}`)
                        .join('\n'),
                    }));
                  }
                }}
                placeholder="Pilih ATP..."
                options={atpList.map((a) => ({
                  value: a.id,
                  label: `${a.judul} (${a.items.length} alur · ${a.total_jp} JP)`,
                }))}
              />
            </div>

            {availableTpAtpItems.length > 0 && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/35 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Pemetaan Butir TP &amp; ATP Acuan ({selectedTpAtpItems.length} dari {availableTpAtpItems.length} butir dipilih · {plannedTotalJp} JP)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      Centang beberapa TP untuk modul terintegrasi, atau klik &ldquo;Fokus TP Ini&rdquo; untuk menyusun Modul Ajar khusus satu TP.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectTpAtpSubset(availableTpAtpItems)}
                      className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
                    >
                      Semua ({availableTpAtpItems.length})
                    </button>
                    {availableTpAtpItems.some((i) => i.semester === 'Ganjil') && (
                      <button
                        type="button"
                        onClick={() =>
                          selectTpAtpSubset(availableTpAtpItems.filter((i) => i.semester === 'Ganjil'))
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
                      >
                        Ganjil ({availableTpAtpItems.filter((i) => i.semester === 'Ganjil').length})
                      </button>
                    )}
                    {availableTpAtpItems.some((i) => i.semester === 'Genap') && (
                      <button
                        type="button"
                        onClick={() =>
                          selectTpAtpSubset(availableTpAtpItems.filter((i) => i.semester === 'Genap'))
                        }
                        className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
                      >
                        Genap ({availableTpAtpItems.filter((i) => i.semester === 'Genap').length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedTpKeys([])}
                      className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                {selectedSourceTp &&
                  selectedSourceAtp &&
                  selectedSourceTp.items.length !== selectedSourceAtp.items.length && (
                    <p className="rounded-md border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/45 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                      Catatan: Dokumen TP memiliki {selectedSourceTp.items.length} butir sedangkan ATP memiliki {selectedSourceAtp.items.length} alur. Daftar berikut mengikuti urutan ATP dan memadukan indikator dari TP berkode sama.
                    </p>
                  )}

                <div className="max-h-56 overflow-y-auto rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {availableTpAtpItems.map((item) => {
                    const checked = selectedTpKeys.includes(item.key);
                    return (
                      <div
                        key={item.key}
                        className={`flex items-start gap-2.5 px-3 py-2 text-xs ${
                          checked ? 'bg-emerald-50/40 dark:bg-emerald-950/35' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextKeys = e.target.checked
                              ? [...selectedTpKeys, item.key]
                              : selectedTpKeys.filter((k) => k !== item.key);
                            const nextItems = availableTpAtpItems.filter((x) => nextKeys.includes(x.key));
                            selectTpAtpSubset(nextItems);
                          }}
                          className="mt-1 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a] cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-slate-800 dark:text-slate-100">
                            <span className="text-[#0f764a] dark:text-emerald-400">{item.kode_tp}</span>
                            <span className="text-slate-400">·</span>
                            <span>{item.materi}</span>
                            {item.semester && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="text-slate-600 dark:text-slate-300">Semester {item.semester}</span>
                              </>
                            )}
                            <span className="text-slate-400">·</span>
                            <span className="tabular-nums text-slate-600 dark:text-slate-300">{item.alokasi_jp} JP</span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">{item.tujuan}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectTpAtpSubset([item])}
                          className="shrink-0 rounded border border-emerald-200 dark:border-emerald-800/70 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-[#0f764a] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                        >
                          Fokus TP Ini
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <label htmlFor="modul-pertemuan-input" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Jumlah Pertemuan Modul:
                    </label>
                    <input
                      id="modul-pertemuan-input"
                      type="number"
                      min={1}
                      max={24}
                      value={targetPertemuanInput}
                      onChange={(e) =>
                        setTargetPertemuanInput(Math.min(24, Math.max(1, Number(e.target.value) || 1)))
                      }
                      className="w-20 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100"
                    />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      pertemuan (total {plannedTotalJp} JP)
                    </span>
                  </div>
                  {selectedTpAtpItems.length > 8 && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Tips: Pilih Ganjil, Genap, atau Fokus TP Ini agar langkah tiap pertemuan lebih rinci.
                    </span>
                  )}
                </div>
              </div>
            )}

            <Input
              label="Judul Modul Ajar"
              placeholder="Contoh: Modul Ajar Fikih Kelas 4 — Ketentuan Shalat Berjamaah"
              value={draft.judul}
              onChange={(e) => setDraft((prev) => ({ ...prev, judul: e.target.value }))}
            />

            {/* Group Tabs */}
            <div className="flex flex-wrap gap-1.5 border-t border-b border-slate-100 dark:border-slate-800 py-2.5">
              {[
                { key: 'umum' as const, label: 'A. Informasi Umum (1–8)' },
                { key: 'inti' as const, label: 'B. Komponen Inti (9–12)' },
                { key: 'kegiatan' as const, label: 'C. Kegiatan Pertemuan (13)' },
                { key: 'asesmen' as const, label: 'D. Diferensiasi & Asesmen (14–20)' },
                { key: 'lampiran' as const, label: 'E. LKPD, Bacaan & Lampiran (21–25)' },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveTab(t.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === t.key
                      ? 'bg-[#0f764a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Tab A: 1-8 */}
            {activeTab === 'umum' && (
              <div className="space-y-4">
                <div>
                  <SectionHeader number={1} label="Identitas Modul" sectionKey="identitas_modul" />
                  <Textarea
                    rows={3}
                    value={draft.identitas_modul}
                    onChange={(e) => setDraft((p) => ({ ...p, identitas_modul: e.target.value }))}
                  />
                </div>
                <div>
                  <SectionHeader number={2} label="Kompetensi Awal" sectionKey="kompetensi_awal" />
                  <Textarea
                    rows={2}
                    value={draft.kompetensi_awal}
                    onChange={(e) => setDraft((p) => ({ ...p, kompetensi_awal: e.target.value }))}
                  />
                </div>
                <div>
                  <SectionHeader
                    number={3}
                    label="Karakteristik Peserta Didik"
                    sectionKey="karakteristik_peserta_didik"
                  />
                  <Textarea
                    rows={2}
                    value={draft.karakteristik_peserta_didik}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, karakteristik_peserta_didik: e.target.value }))
                    }
                  />
                </div>
                <div>
                  <SectionHeader
                    number={4}
                    label="Profil atau Dimensi Profil Lulusan (satu per baris)"
                    sectionKey="profil_lulusan"
                  />
                  <Textarea
                    rows={3}
                    value={draft.profil_lulusan.join('\n')}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        profil_lulusan: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                      }))
                    }
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <SectionHeader number={5} label="Sarana dan Prasarana" sectionKey="sarana_prasarana" />
                    <Textarea
                      rows={3}
                      value={draft.sarana_prasarana}
                      onChange={(e) => setDraft((p) => ({ ...p, sarana_prasarana: e.target.value }))}
                    />
                  </div>
                  <div>
                    <SectionHeader number={6} label="Target Peserta Didik" sectionKey="target_peserta_didik" />
                    <Textarea
                      rows={3}
                      value={draft.target_peserta_didik}
                      onChange={(e) => setDraft((p) => ({ ...p, target_peserta_didik: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <SectionHeader number={7} label="Model Pembelajaran" sectionKey="model_pembelajaran" />
                    {(() => {
                      const spec = getLearningModelSpec(draft.model_pembelajaran);
                      const isCustom =
                        forceCustomModel ||
                        (Boolean(draft.model_pembelajaran.trim()) && !spec);
                      return (
                        <>
                          <Select
                            aria-label="Model Pembelajaran Modul"
                            value={isCustom ? CUSTOM_OPTION_VALUE : draft.model_pembelajaran}
                            placeholder="Pilih model pembelajaran..."
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === CUSTOM_OPTION_VALUE) {
                                setForceCustomModel(true);
                                setDraft((p) => ({
                                  ...p,
                                  model_pembelajaran: getLearningModelSpec(p.model_pembelajaran)
                                    ? ''
                                    : p.model_pembelajaran,
                                }));
                              } else {
                                setForceCustomModel(false);
                                const picked = getLearningModelSpec(val);
                                setDraft((p) => ({
                                  ...p,
                                  model_pembelajaran: val,
                                  metode_pembelajaran:
                                    !p.metode_pembelajaran.trim() && picked
                                      ? picked.metodeRekomendasi
                                      : p.metode_pembelajaran,
                                }));
                              }
                            }}
                            groups={LEARNING_MODEL_SELECT_GROUPS}
                          />
                          {isCustom && (
                            <Input
                              aria-label="Model Pembelajaran Kustom"
                              placeholder="Ketik model pembelajaran..."
                              value={draft.model_pembelajaran}
                              onChange={(e) =>
                                setDraft((p) => ({ ...p, model_pembelajaran: e.target.value }))
                              }
                            />
                          )}
                          {spec && !isCustom && (
                            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                              Sintaks: {spec.sintaks}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  <div>
                    <SectionHeader number={8} label="Metode Pembelajaran" sectionKey="metode_pembelajaran" />
                    <Input
                      value={draft.metode_pembelajaran}
                      onChange={(e) => setDraft((p) => ({ ...p, metode_pembelajaran: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Tab B: 9-12 */}
            {activeTab === 'inti' && (
              <div className="space-y-4">
                <div>
                  <SectionHeader number={9} label="Tujuan Pembelajaran" sectionKey="tujuan_pembelajaran" />
                  <Textarea
                    rows={3}
                    value={draft.tujuan_pembelajaran}
                    onChange={(e) => setDraft((p) => ({ ...p, tujuan_pembelajaran: e.target.value }))}
                  />
                </div>
                <div>
                  <SectionHeader number={10} label="Pemahaman Bermakna" sectionKey="pemahaman_bermakna" />
                  <Textarea
                    rows={3}
                    value={draft.pemahaman_bermakna}
                    onChange={(e) => setDraft((p) => ({ ...p, pemahaman_bermakna: e.target.value }))}
                  />
                </div>
                <div>
                  <SectionHeader
                    number={11}
                    label="Pertanyaan Pemantik (satu per baris)"
                    sectionKey="pertanyaan_pemantik"
                  />
                  <Textarea
                    rows={3}
                    value={draft.pertanyaan_pemantik.join('\n')}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        pertanyaan_pemantik: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                      }))
                    }
                  />
                </div>
                <div>
                  <SectionHeader
                    number={12}
                    label="Persiapan Pembelajaran"
                    sectionKey="persiapan_pembelajaran"
                  />
                  <Textarea
                    rows={3}
                    value={draft.persiapan_pembelajaran}
                    onChange={(e) => setDraft((p) => ({ ...p, persiapan_pembelajaran: e.target.value }))}
                  />
                </div>
              </div>
            )}

            {/* Tab C: 13 */}
            {activeTab === 'kegiatan' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    13. Kegiatan Pembelajaran per Pertemuan ({draft.kegiatan_pembelajaran.length} pertemuan)
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        kegiatan_pembelajaran: [
                          ...p.kegiatan_pembelajaran,
                          {
                            pertemuan_ke: p.kegiatan_pembelajaran.length + 1,
                            topik: '',
                            pendahuluan: '',
                            inti: '',
                            penutup: '',
                          },
                        ],
                      }))
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Pertemuan
                  </Button>
                </div>

                {draft.kegiatan_pembelajaran.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Klik &ldquo;Buat Modul Ajar 25 Komponen&rdquo; untuk menyusun skenario pembelajaran otomatis.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {draft.kegiatan_pembelajaran.map((step, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex-1">
                            <Input
                              label={`Topik Pertemuan ${step.pertemuan_ke}`}
                              value={step.topik}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  kegiatan_pembelajaran: p.kegiatan_pembelajaran.map((k, i) =>
                                    i === idx ? { ...k, topik: e.target.value } : k
                                  ),
                                }))
                              }
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                kegiatan_pembelajaran: p.kegiatan_pembelajaran
                                  .filter((_, i) => i !== idx)
                                  .map((k, i) => ({ ...k, pertemuan_ke: i + 1 })),
                              }))
                            }
                            className="p-2 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer mt-5"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <Textarea
                          label="Pendahuluan (Apersepsi, Doa, Motivasi)"
                          rows={3}
                          value={step.pendahuluan}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              kegiatan_pembelajaran: p.kegiatan_pembelajaran.map((k, i) =>
                                i === idx ? { ...k, pendahuluan: e.target.value } : k
                              ),
                            }))
                          }
                        />
                        <Textarea
                          label="Kegiatan Inti (Langkah Model Pembelajaran)"
                          rows={5}
                          value={step.inti}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              kegiatan_pembelajaran: p.kegiatan_pembelajaran.map((k, i) =>
                                i === idx ? { ...k, inti: e.target.value } : k
                              ),
                            }))
                          }
                        />
                        <Textarea
                          label="Penutup (Simpulan, Refleksi, Doa)"
                          rows={3}
                          value={step.penutup}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              kegiatan_pembelajaran: p.kegiatan_pembelajaran.map((k, i) =>
                                i === idx ? { ...k, penutup: e.target.value } : k
                              ),
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab D: 14-20 */}
            {activeTab === 'asesmen' && (
              <div className="space-y-4">
                <div>
                  <SectionHeader number={14} label="Pembelajaran Berdiferensiasi" sectionKey="diferensiasi" />
                  <Textarea
                    rows={3}
                    value={draft.diferensiasi}
                    onChange={(e) => setDraft((p) => ({ ...p, diferensiasi: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <SectionHeader number={15} label="Asesmen Awal" sectionKey="asesmen_awal" />
                    <Textarea
                      rows={3}
                      value={draft.asesmen_awal}
                      onChange={(e) => setDraft((p) => ({ ...p, asesmen_awal: e.target.value }))}
                    />
                  </div>
                  <div>
                    <SectionHeader number={16} label="Asesmen Formatif" sectionKey="asesmen_formatif" />
                    <Textarea
                      rows={3}
                      value={draft.asesmen_formatif}
                      onChange={(e) => setDraft((p) => ({ ...p, asesmen_formatif: e.target.value }))}
                    />
                  </div>
                  <div>
                    <SectionHeader number={17} label="Asesmen Sumatif" sectionKey="asesmen_sumatif" />
                    <Textarea
                      rows={3}
                      value={draft.asesmen_sumatif}
                      onChange={(e) => setDraft((p) => ({ ...p, asesmen_sumatif: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <SectionHeader number={18} label="Pengayaan dan Remedial" sectionKey="pengayaan_remedial" />
                  <Textarea
                    rows={3}
                    value={draft.pengayaan_remedial}
                    onChange={(e) => setDraft((p) => ({ ...p, pengayaan_remedial: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <SectionHeader number={19} label="Refleksi Guru" sectionKey="refleksi_guru" />
                    <Textarea
                      rows={3}
                      value={draft.refleksi_guru}
                      onChange={(e) => setDraft((p) => ({ ...p, refleksi_guru: e.target.value }))}
                    />
                  </div>
                  <div>
                    <SectionHeader
                      number={20}
                      label="Refleksi Peserta Didik"
                      sectionKey="refleksi_peserta_didik"
                    />
                    <Textarea
                      rows={3}
                      value={draft.refleksi_peserta_didik}
                      onChange={(e) => setDraft((p) => ({ ...p, refleksi_peserta_didik: e.target.value }))}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Tab E: 21-25 */}
            {activeTab === 'lampiran' && (
              <div className="space-y-4">
                <div>
                  <SectionHeader number={21} label="LKPD Ringkas" sectionKey="lkpd_ringkas" />
                  <Textarea
                    rows={4}
                    value={draft.lkpd_ringkas}
                    onChange={(e) => setDraft((p) => ({ ...p, lkpd_ringkas: e.target.value }))}
                  />
                </div>
                <div>
                  <SectionHeader number={22} label="Bahan Bacaan Guru dan Siswa" sectionKey="bahan_bacaan" />
                  <Textarea
                    rows={4}
                    value={draft.bahan_bacaan}
                    onChange={(e) => setDraft((p) => ({ ...p, bahan_bacaan: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      23. Glosarium ({draft.glosarium.length} istilah)
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          glosarium: [...p.glosarium, { istilah: '', arti: '' }],
                        }))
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
                              glosarium: p.glosarium.map((row, i) =>
                                i === idx ? { ...row, istilah: e.target.value } : row
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="col-span-7">
                        <Input
                          placeholder="Arti / definisi singkat"
                          value={g.arti}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              glosarium: p.glosarium.map((row, i) =>
                                i === idx ? { ...row, arti: e.target.value } : row
                              ),
                            }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((p) => ({
                            ...p,
                            glosarium: p.glosarium.filter((_, i) => i !== idx),
                          }))
                        }
                        className="col-span-1 p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <div>
                  <SectionHeader
                    number={24}
                    label="Daftar Pustaka (satu referensi per baris)"
                    sectionKey="daftar_pustaka"
                  />
                  <Textarea
                    rows={3}
                    value={draft.daftar_pustaka.join('\n')}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        daftar_pustaka: e.target.value.split('\n').filter((x) => x.trim() !== ''),
                      }))
                    }
                  />
                </div>
                <div>
                  <SectionHeader number={25} label="Lampiran Tambahan" sectionKey="lampiran" />
                  <Textarea
                    rows={3}
                    value={draft.lampiran}
                    onChange={(e) => setDraft((p) => ({ ...p, lampiran: e.target.value }))}
                  />
                </div>
              </div>
            )}
          </div>

          {draft.judul && (
            <div className="space-y-4">
              <AiRevisionBar
                status={status}
                onStatusChange={setStatus}
                onSave={() => handleSave(false)}
                saving={saving}
                onRevise={handleFullRevise}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingId)}
                onDelete={() => {
                  const mod = modules.find((m) => m.id === editingId);
                  if (mod) setDeleteTarget(mod);
                }}
                saveLabel={editingId ? 'Perbarui Modul Ajar' : 'Simpan Modul Ajar'}
              />

              {onNavigate && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/40 p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Sinkronkan ke Generator Selanjutnya
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Modul Ajar akan otomatis disimpan dan disinkronkan (Kurikulum, TP, Model Pembelajaran, Materi, serta Glosarium) ke generator pilihan Anda.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={saving}
                      onClick={() => handleSyncToNextGenerator('asesmen')}
                      icon={<ClipboardCheck className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    >
                      <span>Buat Asesmen Selaras</span>
                      <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={saving}
                      onClick={() => handleSyncToNextGenerator('lkpd')}
                      icon={<NotebookPen className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    >
                      <span>Buat LKPD Selaras</span>
                      <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={saving}
                      onClick={() => handleSyncToNextGenerator('bahan-ajar')}
                      icon={<FileText className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                    >
                      <span>Buat Bahan Ajar Selaras</span>
                      <ArrowRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Saved List */}
        <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Modul Ajar Tersimpan ({modules.length})</h2>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari modul ajar..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
            />
          </div>

          {loadingList ? (
            <LoadingState rows={4} />
          ) : filteredModules.length === 0 ? (
            <EmptyState
              icon={<BookMarked className="h-5 w-5" />}
              title="Belum ada Modul Ajar"
              description="Susun Modul Ajar lengkap 25 komponen dengan bantuan AI lalu simpan."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredModules.map((mod) => (
                <li key={mod.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => loadModuleIntoEditor(mod)}
                    className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                  >
                    <p
                      className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                        editingId === mod.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {mod.judul}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Fase {mod.fase} · {mod.tingkat_kedalaman} · {mod.status}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeId(mod.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(mod)}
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
        title={draft.judul || 'Modul Ajar MI'}
        subtitle={`${subjName}${clsInfo ? ` · ${formatClassLabel(clsInfo, 'paren')}` : ` · Fase ${draftContext.fase}`}`}
        periodLabel={periodLabel}
        htmlBody={printHtml}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Modul Ajar?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />
    </div>
  );
}
