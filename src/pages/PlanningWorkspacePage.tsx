import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  FilePlus2,
  GitBranch,
  Layers,
  ListChecks,
  Plus,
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
  AtpItem,
  CpElementItem,
  DocumentStatus,
  LearningObjective,
  LearningOutcome,
  LearningSequence,
  TpItem,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

interface PlanningWorkspacePageProps {
  activeTab: 'planning-cp' | 'planning-tp' | 'planning-atp';
  onNavigate: (route: AppRouteKey) => void;
}

export function PlanningWorkspacePage({ activeTab, onNavigate }: PlanningWorkspacePageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    draftContext,
    setDraftContext,
    selectedContextId,
    depth,
    modelName,
    subjects,
    classes,
    madrasahs,
    teachers,
    years,
    buildPromptContext,
  } = useLearningContext();

  const [loadingList, setLoadingList] = useState(true);
  const [cpList, setCpList] = useState<LearningOutcome[]>([]);
  const [tpList, setTpList] = useState<LearningObjective[]>([]);
  const [atpList, setAtpList] = useState<LearningSequence[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'CP' | 'TP' | 'ATP'; id: string; judul: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // CP editor state
  const [editingCpId, setEditingCpId] = useState<string | undefined>(undefined);
  const [cpDocId, setCpDocId] = useState<string | null>(null);
  const [cpVersion, setCpVersion] = useState(1);
  const [cpJudul, setCpJudul] = useState('');
  const [cpRingkasan, setCpRingkasan] = useState('');
  const [cpElemen, setCpElemen] = useState<CpElementItem[]>([]);
  const [cpStatus, setCpStatus] = useState<DocumentStatus>('Draft');

  // TP editor state
  const [editingTpId, setEditingTpId] = useState<string | undefined>(undefined);
  const [tpDocId, setTpDocId] = useState<string | null>(null);
  const [tpVersion, setTpVersion] = useState(1);
  const [tpParentCpId, setTpParentCpId] = useState('');
  const [tpScope, setTpScope] = useState<'tahunan' | 'bab'>('tahunan');
  const [tpJudul, setTpJudul] = useState('');
  const [tpMateriPokok, setTpMateriPokok] = useState('');
  const [tpItems, setTpItems] = useState<TpItem[]>([]);
  const [tpStatus, setTpStatus] = useState<DocumentStatus>('Draft');
  const [tpUpstream, setTpUpstream] = useState<UpstreamStatusInfo | null>(null);

  // ATP editor state
  const [editingAtpId, setEditingAtpId] = useState<string | undefined>(undefined);
  const [atpDocId, setAtpDocId] = useState<string | null>(null);
  const [atpVersion, setAtpVersion] = useState(1);
  const [atpParentCpId, setAtpParentCpId] = useState('');
  const [atpParentTpId, setAtpParentTpId] = useState('');
  const [atpJudul, setAtpJudul] = useState('');
  const [atpCatatan, setAtpCatatan] = useState('');
  const [atpItems, setAtpItems] = useState<AtpItem[]>([]);
  const [atpStatus, setAtpStatus] = useState<DocumentStatus>('Draft');
  const [atpUpstream, setAtpUpstream] = useState<UpstreamStatusInfo | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [cps, tps, atps] = await Promise.all([
        curriculumDataService.listCP(user.uid),
        curriculumDataService.listTP(user.uid),
        curriculumDataService.listATP(user.uid),
      ]);
      setCpList(cps);
      setTpList(tps);
      setAtpList(atps);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat data perencanaan',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoadingList(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const currentArchiveMeta = useMemo(
    () => ({
      madrasah_id: draftContext.madrasah_id || null,
      teacher_id: draftContext.teacher_id || null,
      academic_year_id: draftContext.academic_year_id || null,
      class_id: draftContext.class_id || null,
      subject_id: draftContext.subject_id || null,
      learning_context_id: selectedContextId || null,
      semester: draftContext.semester ?? null,
      fase: draftContext.fase,
    }),
    [draftContext, selectedContextId]
  );

  // Build parent text helpers
  const buildCpSourceText = useCallback(
    (cpId: string) => {
      const cp = cpList.find((c) => c.id === cpId);
      if (!cp) return '';
      return [
        `CP: ${cp.judul} (Fase ${cp.fase})`,
        cp.ringkasan_cp ? `Ringkasan: ${cp.ringkasan_cp}` : '',
        ...cp.elemen_cp.map((e) => `Elemen ${e.elemen}: ${e.capaian}`),
      ]
        .filter(Boolean)
        .join('\n');
    },
    [cpList]
  );

  const buildEditorCpSourceText = useCallback(() => {
    if (cpElemen.length === 0) return '';
    return [
      `CP: ${cpJudul || 'Capaian Pembelajaran'} (Fase ${draftContext.fase})`,
      cpRingkasan ? `Ringkasan: ${cpRingkasan}` : '',
      ...cpElemen.map((e) => `Elemen ${e.elemen}: ${e.capaian}`),
    ]
      .filter(Boolean)
      .join('\n');
  }, [cpJudul, cpRingkasan, cpElemen, draftContext.fase]);

  const buildEditorTpSourceText = useCallback(() => {
    if (tpItems.length === 0) return '';
    return [
      `TP: ${tpJudul || 'Tujuan Pembelajaran'} (${tpMateriPokok || draftContext.materi_pokok || ''})`,
      ...tpItems.map(
        (it) =>
          `- [${it.kode_tp}] (${it.estimasi_jp} JP) ${it.materi}: ${it.tujuan} | KKO: ${it.kata_kerja_operasional} | Indikator: ${it.indikator}`
      ),
    ].join('\n');
  }, [tpJudul, tpMateriPokok, tpItems, draftContext.materi_pokok]);

  const buildTpSourceText = useCallback(
    (tpId: string, cpId?: string) => {
      const tp = tpList.find((t) => t.id === tpId);
      const effectiveCpId = cpId || tp?.cp_id || '';
      const cpText = effectiveCpId ? buildCpSourceText(effectiveCpId) : '';
      const tpText = tp
        ? [
            `TP: ${tp.judul} (${tp.materi_pokok || ''})`,
            ...tp.items.map(
              (it) =>
                `- [${it.kode_tp}] (${it.estimasi_jp} JP) ${it.materi}: ${it.tujuan} | KKO: ${it.kata_kerja_operasional} | Indikator: ${it.indikator}`
            ),
          ].join('\n')
        : '';
      return [cpText, tpText].filter(Boolean).join('\n\n');
    },
    [tpList, buildCpSourceText]
  );

  // Auto-select latest matching CP/TP when empty so CP -> TP -> ATP flow is seamless
  useEffect(() => {
    if (loadingList) return;
    if (!tpParentCpId && !editingTpId && cpList.length > 0) {
      const matchingCp =
        cpList.find(
          (c) =>
            (!draftContext.subject_id || c.subject_id === draftContext.subject_id) &&
            c.fase === draftContext.fase
        ) ??
        cpList.find((c) => draftContext.subject_id && c.subject_id === draftContext.subject_id);
      if (matchingCp) {
        setTpParentCpId(matchingCp.id);
        setDraftContext((prev) =>
          prev.referensi_cp?.trim()
            ? prev
            : {
                ...prev,
                referensi_cp: matchingCp.elemen_cp.map((e) => `${e.elemen}: ${e.capaian}`).join('\n'),
              }
        );
      }
    }
  }, [loadingList, cpList, tpParentCpId, editingTpId, draftContext.subject_id, draftContext.fase, setDraftContext]);

  useEffect(() => {
    if (loadingList) return;
    if (!atpParentTpId && !editingAtpId && tpList.length > 0) {
      const matchingTp =
        tpList.find(
          (t) =>
            (!draftContext.subject_id || t.subject_id === draftContext.subject_id) &&
            t.fase === draftContext.fase
        ) ??
        tpList.find((t) => draftContext.subject_id && t.subject_id === draftContext.subject_id);
      if (matchingTp) {
        setAtpParentTpId(matchingTp.id);
        const linkedCpId = matchingTp.cp_id || atpParentCpId;
        if (matchingTp.cp_id && !atpParentCpId) {
          setAtpParentCpId(matchingTp.cp_id);
        }
        const linkedCp = linkedCpId ? cpList.find((c) => c.id === linkedCpId) : undefined;
        setDraftContext((prev) => ({
          ...prev,
          tujuan_pembelajaran: prev.tujuan_pembelajaran?.trim()
            ? prev.tujuan_pembelajaran
            : matchingTp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
          referensi_cp:
            !prev.referensi_cp?.trim() && linkedCp
              ? linkedCp.elemen_cp.map((e) => `${e.elemen}: ${e.capaian}`).join('\n')
              : prev.referensi_cp,
        }));
      }
    }
  }, [loadingList, tpList, cpList, atpParentTpId, atpParentCpId, editingAtpId, draftContext.subject_id, draftContext.fase, setDraftContext]);

  useEffect(() => {
    if (tpScope === 'bab' && !editingTpId && !tpMateriPokok.trim() && draftContext.materi_pokok?.trim()) {
      setTpMateriPokok(draftContext.materi_pokok);
    }
  }, [tpScope, editingTpId, tpMateriPokok, draftContext.materi_pokok]);

  // Re-check upstream lineage status whenever switching tabs or parent list refreshes
  useEffect(() => {
    if (!user || activeTab !== 'planning-tp' || !editingTpId || !tpParentCpId) return;
    const currentTp = tpList.find((t) => t.id === editingTpId);
    if (!currentTp || currentTp.cp_id !== tpParentCpId) return;
    let cancelled = false;
    checkUpstreamStatus({
      userId: user.uid,
      sourceCollection: 'learning_outcomes',
      sourceId: tpParentCpId,
      recordedSourceUpdatedAt: currentTp.source_updated_at,
      sourceTypeLabel: 'Capaian Pembelajaran (CP)',
    })
      .then((status) => {
        if (!cancelled) setTpUpstream(status);
      })
      .catch(() => {
        if (!cancelled) setTpUpstream(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, editingTpId, tpParentCpId, tpList, cpList]);

  useEffect(() => {
    if (!user || activeTab !== 'planning-atp' || !editingAtpId) return;
    const currentAtp = atpList.find((a) => a.id === editingAtpId);
    if (!currentAtp) return;
    const sourceCol = currentAtp.tp_id
      ? 'learning_objectives'
      : currentAtp.cp_id
      ? 'learning_outcomes'
      : null;
    const sourceId = currentAtp.tp_id || currentAtp.cp_id || '';
    const sourceLabel = currentAtp.tp_id ? 'Tujuan Pembelajaran (TP)' : 'Capaian Pembelajaran (CP)';
    if (!sourceCol || !sourceId) return;
    let cancelled = false;
    checkUpstreamStatus({
      userId: user.uid,
      sourceCollection: sourceCol,
      sourceId,
      recordedSourceUpdatedAt: currentAtp.source_updated_at,
      sourceTypeLabel: sourceLabel,
    })
      .then((status) => {
        if (!cancelled) setAtpUpstream(status);
      })
      .catch(() => {
        if (!cancelled) setAtpUpstream(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, editingAtpId, atpList, tpList, cpList]);

  // Handlers for loading saved records
  const loadCpIntoEditor = (cp: LearningOutcome) => {
    setEditingCpId(cp.id);
    setCpDocId(cp.document_id);
    setCpVersion(cp.version_number);
    setCpJudul(cp.judul || '');
    setCpRingkasan(cp.ringkasan_cp || '');
    const elems = Array.isArray(cp.elemen_cp) ? cp.elemen_cp : [];
    setCpElemen(elems);
    setCpStatus(cp.status);
    setDraftContext((prev) => ({
      ...prev,
      subject_id: cp.subject_id || prev.subject_id,
      class_id: cp.class_id || prev.class_id,
      fase: cp.fase || prev.fase,
      referensi_cp: elems.map((e) => `${e.elemen}: ${e.capaian}`).join('\n'),
    }));
    if (!editingTpId) {
      setTpParentCpId(cp.id);
    }
  };

  const resetCpEditor = () => {
    setEditingCpId(undefined);
    setCpDocId(null);
    setCpVersion(1);
    setCpJudul('');
    setCpRingkasan('');
    setCpElemen([]);
    setCpStatus('Draft');
  };

  const loadTpIntoEditor = async (tp: LearningObjective) => {
    setEditingTpId(tp.id);
    setTpDocId(tp.document_id);
    setTpVersion(tp.version_number);
    setTpParentCpId(tp.cp_id || '');
    setTpJudul(tp.judul || '');
    setTpMateriPokok(tp.materi_pokok || '');
    const items = Array.isArray(tp.items) ? tp.items : [];
    setTpItems(items);
    setTpStatus(tp.status);
    setTpUpstream(null);

    const parentCp = tp.cp_id ? cpList.find((c) => c.id === tp.cp_id) : undefined;
    setDraftContext((prev) => ({
      ...prev,
      subject_id: tp.subject_id || prev.subject_id,
      class_id: tp.class_id || prev.class_id,
      fase: tp.fase || prev.fase,
      semester: tp.semester || prev.semester,
      materi_pokok: tp.materi_pokok || prev.materi_pokok,
      tujuan_pembelajaran: items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
      referensi_cp: parentCp
        ? parentCp.elemen_cp.map((e) => `${e.elemen}: ${e.capaian}`).join('\n')
        : prev.referensi_cp,
    }));
    if (!editingAtpId) {
      setAtpParentTpId(tp.id);
      if (tp.cp_id) setAtpParentCpId(tp.cp_id);
    }

    if (user && tp.cp_id) {
      try {
        const status = await checkUpstreamStatus({
          userId: user.uid,
          sourceCollection: 'learning_outcomes',
          sourceId: tp.cp_id,
          recordedSourceUpdatedAt: tp.source_updated_at,
          sourceTypeLabel: 'Capaian Pembelajaran (CP)',
        });
        setTpUpstream(status);
      } catch {
        setTpUpstream(null);
      }
    }
  };

  const resetTpEditor = () => {
    setEditingTpId(undefined);
    setTpDocId(null);
    setTpVersion(1);
    setTpJudul('');
    setTpMateriPokok('');
    setTpItems([]);
    setTpStatus('Draft');
    setTpUpstream(null);
  };

  const loadAtpIntoEditor = async (atp: LearningSequence) => {
    setEditingAtpId(atp.id);
    setAtpDocId(atp.document_id);
    setAtpVersion(atp.version_number);
    setAtpParentCpId(atp.cp_id || '');
    setAtpParentTpId(atp.tp_id || '');
    setAtpJudul(atp.judul || '');
    setAtpCatatan(atp.catatan_alur || '');
    const items = Array.isArray(atp.items) ? atp.items : [];
    setAtpItems(items);
    setAtpStatus(atp.status);
    setAtpUpstream(null);

    const parentTp = atp.tp_id ? tpList.find((t) => t.id === atp.tp_id) : undefined;
    const effectiveCpId = atp.cp_id || parentTp?.cp_id || '';
    const parentCp = effectiveCpId ? cpList.find((c) => c.id === effectiveCpId) : undefined;
    setDraftContext((prev) => ({
      ...prev,
      subject_id: atp.subject_id || prev.subject_id,
      class_id: atp.class_id || prev.class_id,
      fase: atp.fase || prev.fase,
      semester: atp.semester || prev.semester,
      tujuan_pembelajaran: items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
      referensi_cp: parentCp
        ? parentCp.elemen_cp.map((e) => `${e.elemen}: ${e.capaian}`).join('\n')
        : prev.referensi_cp,
    }));

    const sourceCol = atp.tp_id
      ? 'learning_objectives'
      : atp.cp_id
      ? 'learning_outcomes'
      : null;
    const sourceId = atp.tp_id || atp.cp_id || '';
    const sourceLabel = atp.tp_id ? 'Tujuan Pembelajaran (TP)' : 'Capaian Pembelajaran (CP)';
    if (user && sourceCol && sourceId) {
      try {
        const status = await checkUpstreamStatus({
          userId: user.uid,
          sourceCollection: sourceCol,
          sourceId,
          recordedSourceUpdatedAt: atp.source_updated_at,
          sourceTypeLabel: sourceLabel,
        });
        setAtpUpstream(status);
      } catch {
        setAtpUpstream(null);
      }
    }
  };

  const resetAtpEditor = () => {
    setEditingAtpId(undefined);
    setAtpDocId(null);
    setAtpVersion(1);
    setAtpJudul('');
    setAtpCatatan('');
    setAtpItems([]);
    setAtpStatus('Draft');
    setAtpUpstream(null);
  };

  // AI Generate Handlers
  const handleGenerateCP = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await aiService.generateDocument<{
        judul: string;
        ringkasan_cp: string;
        elemen_cp: CpElementItem[];
      }>({
        userId: user.uid,
        jenisDokumen: 'CP',
        context: buildPromptContext(),
        depth,
        modelName,
      });
      const elemenList = Array.isArray(res.data.elemen_cp) ? res.data.elemen_cp : [];
      setCpJudul(res.data.judul ?? '');
      setCpRingkasan(res.data.ringkasan_cp ?? '');
      setCpElemen(elemenList);
      setDraftContext((prev) => ({
        ...prev,
        referensi_cp: elemenList.map((e) => `${e.elemen}: ${e.capaian}`).join('\n'),
      }));
      showToast({
        variant: 'success',
        title: 'Capaian Pembelajaran berhasil disusun AI',
        description: `${elemenList.length} elemen CP siap ditinjau dan disunting.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun CP', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateTP = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const savedCpText = tpParentCpId ? buildCpSourceText(tpParentCpId) : '';
      const fallbackEditorCpText = !savedCpText ? buildEditorCpSourceText() : '';
      const sourceText = savedCpText || fallbackEditorCpText || undefined;

      const promptCtx = buildPromptContext(sourceText);
      if (tpScope === 'tahunan') {
        promptCtx.materi = tpMateriPokok.trim()
          ? `${tpMateriPokok.trim()} (Cakupan Lengkap 1 Tahun: Semester Ganjil & Semester Genap)`
          : 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
      } else if (tpMateriPokok.trim()) {
        promptCtx.materi = `Khusus Bab / Topik: ${tpMateriPokok.trim()}`;
      }
      if (sourceText) {
        promptCtx.referensiCp = sourceText;
        promptCtx.tujuanPembelajaran = '';
      }

      const res = await aiService.generateDocument<{
        judul: string;
        materi_pokok: string;
        items: TpItem[];
      }>({
        userId: user.uid,
        jenisDokumen: 'TP',
        context: promptCtx,
        depth,
        modelName,
      });
      const tpListRes = Array.isArray(res.data.items) ? res.data.items : [];
      setTpJudul(res.data.judul ?? '');
      setTpMateriPokok(res.data.materi_pokok ?? tpMateriPokok);
      setTpItems(tpListRes);
      setDraftContext((prev) => ({
        ...prev,
        materi_pokok: res.data.materi_pokok || tpMateriPokok || prev.materi_pokok,
        tujuan_pembelajaran: tpListRes.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
      }));
      showToast({
        variant: 'success',
        title: 'Tujuan Pembelajaran berhasil diturunkan',
        description: `${tpListRes.length} TP dengan kata kerja operasional siap disunting.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun TP', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateATP = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const savedSource = buildTpSourceText(atpParentTpId, atpParentCpId);
      const editorTpText = !atpParentTpId ? buildEditorTpSourceText() : '';
      const editorCpText = !atpParentTpId && !savedSource ? buildEditorCpSourceText() : '';
      const sourceText = [savedSource, editorCpText, editorTpText].filter(Boolean).join('\n\n');

      const promptCtx = buildPromptContext(sourceText || undefined);
      // ATP always spans 1 full academic year across Semester Ganjil and Genap
      promptCtx.materi = 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
      const selectedTp = tpList.find((t) => t.id === atpParentTpId);
      const activeTpLines = selectedTp
        ? selectedTp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n')
        : tpItems.length > 0
        ? tpItems.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n')
        : '';
      if (activeTpLines) {
        promptCtx.tujuanPembelajaran = activeTpLines;
      }
      const effectiveCpId = atpParentCpId || selectedTp?.cp_id || '';
      const effectiveCpText = effectiveCpId ? buildCpSourceText(effectiveCpId) : editorCpText;
      if (effectiveCpText) {
        promptCtx.referensiCp = effectiveCpText;
      }

      const res = await aiService.generateDocument<{
        judul: string;
        total_jp: number;
        catatan_alur: string;
        items: AtpItem[];
      }>({
        userId: user.uid,
        jenisDokumen: 'ATP',
        context: promptCtx,
        depth,
        modelName,
      });
      const atpListRes = Array.isArray(res.data.items)
        ? res.data.items.map((item, idx) => ({ ...item, urutan: idx + 1 }))
        : [];
      setAtpJudul(res.data.judul ?? '');
      setAtpCatatan(res.data.catatan_alur ?? '');
      setAtpItems(atpListRes);
      if (atpListRes.length > 0) {
        setDraftContext((prev) => ({
          ...prev,
          tujuan_pembelajaran: atpListRes.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
        }));
      }
      showToast({
        variant: 'success',
        title: 'Alur Tujuan Pembelajaran tersusun',
        description: `${atpListRes.length} alur tujuan pembelajaran mencakup Semester Ganjil & Genap.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun ATP', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  // AI Revise Handlers
  const handleReviseActive = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      if (activeTab === 'planning-cp') {
        const res = await aiService.reviseDocument<{
          judul: string;
          ringkasan_cp: string;
          elemen_cp: CpElementItem[];
        }>({
          userId: user.uid,
          jenisDokumen: 'CP',
          currentData: { judul: cpJudul, ringkasan_cp: cpRingkasan, elemen_cp: cpElemen },
          instruction,
          context: buildPromptContext(),
          modelName,
        });
        const revisedElemen = Array.isArray(res.data.elemen_cp) ? res.data.elemen_cp : [];
        setCpJudul(res.data.judul ?? '');
        setCpRingkasan(res.data.ringkasan_cp ?? '');
        setCpElemen(revisedElemen);
        setDraftContext((prev) => ({
          ...prev,
          referensi_cp: revisedElemen.map((e) => `${e.elemen}: ${e.capaian}`).join('\n'),
        }));
      } else if (activeTab === 'planning-tp') {
        const savedCpText = tpParentCpId ? buildCpSourceText(tpParentCpId) : '';
        const sourceText = savedCpText || buildEditorCpSourceText() || undefined;
        const promptCtx = buildPromptContext(sourceText);
        if (tpScope === 'tahunan') {
          promptCtx.materi = tpMateriPokok.trim()
            ? `${tpMateriPokok.trim()} (Cakupan Lengkap 1 Tahun: Semester Ganjil & Semester Genap)`
            : 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
        } else if (tpMateriPokok.trim()) {
          promptCtx.materi = `Khusus Bab / Topik: ${tpMateriPokok.trim()}`;
        }
        if (sourceText) {
          promptCtx.referensiCp = sourceText;
        }
        const res = await aiService.reviseDocument<{
          judul: string;
          materi_pokok: string;
          items: TpItem[];
        }>({
          userId: user.uid,
          jenisDokumen: 'TP',
          currentData: { judul: tpJudul, materi_pokok: tpMateriPokok, items: tpItems },
          instruction,
          context: promptCtx,
          modelName,
        });
        const revisedItems = Array.isArray(res.data.items) ? res.data.items : [];
        setTpJudul(res.data.judul ?? '');
        setTpMateriPokok(res.data.materi_pokok ?? tpMateriPokok);
        setTpItems(revisedItems);
        setDraftContext((prev) => ({
          ...prev,
          materi_pokok: res.data.materi_pokok || tpMateriPokok || prev.materi_pokok,
          tujuan_pembelajaran: revisedItems.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
        }));
      } else {
        const savedSource = buildTpSourceText(atpParentTpId, atpParentCpId);
        const editorTpText = !atpParentTpId ? buildEditorTpSourceText() : '';
        const editorCpText = !atpParentTpId && !savedSource ? buildEditorCpSourceText() : '';
        const sourceText = [savedSource, editorCpText, editorTpText].filter(Boolean).join('\n\n');
        const promptCtx = buildPromptContext(sourceText || undefined);
        promptCtx.materi = 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
        const selectedTp = tpList.find((t) => t.id === atpParentTpId);
        const activeTpLines = selectedTp
          ? selectedTp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n')
          : tpItems.length > 0
          ? tpItems.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n')
          : '';
        if (activeTpLines) {
          promptCtx.tujuanPembelajaran = activeTpLines;
        }
        const effectiveCpId = atpParentCpId || selectedTp?.cp_id || '';
        const effectiveCpText = effectiveCpId ? buildCpSourceText(effectiveCpId) : editorCpText;
        if (effectiveCpText) {
          promptCtx.referensiCp = effectiveCpText;
        }
        const res = await aiService.reviseDocument<{
          judul: string;
          total_jp: number;
          catatan_alur: string;
          items: AtpItem[];
        }>({
          userId: user.uid,
          jenisDokumen: 'ATP',
          currentData: {
            judul: atpJudul,
            total_jp: atpItems.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0),
            catatan_alur: atpCatatan,
            items: atpItems,
          },
          instruction,
          context: promptCtx,
          modelName,
        });
        const revisedAtp = Array.isArray(res.data.items)
          ? res.data.items.map((item, idx) => ({ ...item, urutan: idx + 1 }))
          : [];
        setAtpJudul(res.data.judul ?? '');
        setAtpCatatan(res.data.catatan_alur ?? '');
        setAtpItems(revisedAtp);
        if (revisedAtp.length > 0) {
          setDraftContext((prev) => ({
            ...prev,
            tujuan_pembelajaran: revisedAtp.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
          }));
        }
      }
      showToast({ variant: 'success', title: 'Dokumen berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal merevisi dokumen', description: extractErrorMessage(err) });
    } finally {
      setRevising(false);
    }
  };

  // Save Handlers
  const handleSaveCP = async () => {
    if (!user) return;
    if (cpJudul.trim().length < 3 || cpElemen.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan minimal 1 elemen CP wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const saved = await curriculumDataService.saveCP(
        user.uid,
        {
          document_id: cpDocId,
          learning_context_id: selectedContextId || null,
          academic_year_id: draftContext.academic_year_id || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          judul: cpJudul,
          kurikulum: draftContext.kurikulum || null,
          referensi_cp: draftContext.referensi_cp || null,
          elemen_cp: cpElemen,
          ringkasan_cp: cpRingkasan || null,
          status: cpStatus,
          version_number: cpVersion,
        },
        currentArchiveMeta,
        editingCpId
      );
      loadCpIntoEditor(saved);
      if (!editingTpId || !tpParentCpId) {
        setTpParentCpId(saved.id);
      }
      if (!editingAtpId && !atpParentCpId) {
        setAtpParentCpId(saved.id);
      }
      await loadAll();
      showToast({
        variant: 'success',
        title: 'Capaian Pembelajaran disimpan',
        description: 'Tersinkron ke Arsip Dokumen & siap diturunkan menjadi TP.',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan CP', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTP = async (acknowledgeParentOnly = false) => {
    if (!user) return;
    if (tpJudul.trim().length < 3 || tpItems.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan minimal 1 butir TP wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const parentCp = cpList.find((c) => c.id === tpParentCpId);
      const saved = await curriculumDataService.saveTP(
        user.uid,
        {
          document_id: tpDocId,
          learning_context_id: selectedContextId || null,
          cp_id: tpParentCpId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          semester: draftContext.semester ?? null,
          judul: tpJudul,
          materi_pokok: tpMateriPokok || null,
          items: tpItems,
          status: tpStatus,
          source_doc_id: parentCp?.id ?? null,
          source_updated_at: parentCp?.updatedAt ?? null,
          version_number: tpVersion,
        },
        currentArchiveMeta,
        editingTpId,
        parentCp
          ? {
              collection: 'learning_outcomes',
              id: parentCp.id,
              title: parentCp.judul,
              type: 'CP',
              updatedAt: parentCp.updatedAt,
            }
          : undefined
      );
      await loadTpIntoEditor(saved);
      if (!editingAtpId || !atpParentTpId) {
        setAtpParentTpId(saved.id);
        if (saved.cp_id) setAtpParentCpId(saved.cp_id);
      }
      await loadAll();
      showToast({
        variant: 'success',
        title: acknowledgeParentOnly ? 'Status keselarasan diperbarui' : 'Tujuan Pembelajaran disimpan',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan TP', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveATP = async (acknowledgeParentOnly = false) => {
    if (!user) return;
    if (atpJudul.trim().length < 3 || atpItems.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan minimal 1 alur TP wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const parentTp = tpList.find((t) => t.id === atpParentTpId);
      const effectiveCpId = atpParentCpId || parentTp?.cp_id || '';
      const parentCp = cpList.find((c) => c.id === effectiveCpId);
      const primarySource = parentTp
        ? {
            collection: 'learning_objectives',
            id: parentTp.id,
            title: parentTp.judul,
            type: 'TP',
            updatedAt: parentTp.updatedAt,
          }
        : parentCp
        ? {
            collection: 'learning_outcomes',
            id: parentCp.id,
            title: parentCp.judul,
            type: 'CP',
            updatedAt: parentCp.updatedAt,
          }
        : undefined;

      const totalJp = atpItems.reduce((acc, it) => acc + (Number(it.alokasi_jp) || 0), 0);
      const saved = await curriculumDataService.saveATP(
        user.uid,
        {
          document_id: atpDocId,
          learning_context_id: selectedContextId || null,
          cp_id: effectiveCpId || null,
          tp_id: atpParentTpId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          semester: draftContext.semester ?? null,
          judul: atpJudul,
          total_jp: totalJp,
          items: atpItems.map((it, idx) => ({ ...it, urutan: idx + 1 })),
          catatan_alur: atpCatatan || null,
          status: atpStatus,
          source_doc_id: primarySource?.id ?? null,
          source_updated_at: primarySource?.updatedAt ?? null,
          version_number: atpVersion,
        },
        currentArchiveMeta,
        editingAtpId,
        primarySource
      );
      await loadAtpIntoEditor(saved);
      await loadAll();
      showToast({
        variant: 'success',
        title: acknowledgeParentOnly ? 'Status keselarasan diperbarui' : 'Alur Tujuan Pembelajaran disimpan',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan ATP', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'CP') {
        await curriculumDataService.removeCP(deleteTarget.id);
        if (editingCpId === deleteTarget.id) resetCpEditor();
      } else if (deleteTarget.kind === 'TP') {
        await curriculumDataService.removeTP(deleteTarget.id);
        if (editingTpId === deleteTarget.id) resetTpEditor();
      } else {
        await curriculumDataService.removeATP(deleteTarget.id);
        if (editingAtpId === deleteTarget.id) resetAtpEditor();
      }
      await loadAll();
      showToast({ variant: 'success', title: `${deleteTarget.kind} dihapus` });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus', description: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  // Helper to move ATP item
  const moveAtpItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= atpItems.length) return;
    const copy = [...atpItems];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setAtpItems(copy.map((item, i) => ({ ...item, urutan: i + 1 })));
  };

  const atpJpGanjil = useMemo(
    () => atpItems.filter((a) => a.semester === 'Ganjil').reduce((s, a) => s + (Number(a.alokasi_jp) || 0), 0),
    [atpItems]
  );
  const atpJpGenap = useMemo(
    () => atpItems.filter((a) => a.semester === 'Genap').reduce((s, a) => s + (Number(a.alokasi_jp) || 0), 0),
    [atpItems]
  );

  // Print HTML generator
  const printPayload = useMemo(() => {
    const subj = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel || '—';
    const cls = classes.find((c) => c.id === draftContext.class_id);
    const madrasah = madrasahs.find((m) => m.id === draftContext.madrasah_id) ?? madrasahs[0];
    const teacher =
      teachers.find((t) => t.id === draftContext.teacher_id) ??
      teachers.find((t) => t.is_primary) ??
      teachers[0];
    const year =
      years.find((y) => y.id === draftContext.academic_year_id) ??
      years.find((y) => y.is_active) ??
      years[0];

    const kelasFaseText = cls ? `${formatClassLabel(cls, 'paren')} / Fase ${draftContext.fase}` : `Fase ${draftContext.fase}`;
    const subtitle = `${subj} · ${kelasFaseText}`;
    const annualPeriodLabel = year
      ? `Tahun Pelajaran ${year.tahun_pelajaran} (Semester Ganjil & Genap)`
      : `Fase ${draftContext.fase} (1 Tahun Pelajaran)`;

    const buildIdentityTable = (extraRows: Array<[string, string]> = []) => `
      <table class="meta-table">
        <tr><td style="width:26%"><strong>Madrasah / Sekolah</strong></td><td style="width:24%">${escapeHtml(madrasah?.nama_madrasah || '—')}</td><td style="width:22%"><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subj)}</td></tr>
        <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasFaseText)}</td><td><strong>Tahun Pelajaran</strong></td><td>${escapeHtml(year?.tahun_pelajaran || '2026/2027')}</td></tr>
        <tr><td><strong>Penyusun</strong></td><td>${escapeHtml(teacher?.nama_lengkap || '—')}</td><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtml(draftContext.kurikulum || 'Kurikulum Merdeka')}</td></tr>
        ${extraRows
          .map(([k, v]) => `<tr><td><strong>${escapeHtml(k)}</strong></td><td colspan="3">${escapeHtml(v)}</td></tr>`)
          .join('')}
      </table>
    `;

    if (activeTab === 'planning-cp') {
      return {
        title: cpJudul || 'Capaian Pembelajaran (CP)',
        subtitle,
        periodLabel: annualPeriodLabel,
        html: `
          ${buildIdentityTable()}
          <h2>Ringkasan Capaian Pembelajaran</h2>
          ${nl2brHtml(cpRingkasan)}
          <h2>Elemen dan Capaian Pembelajaran</h2>
          <table>
            <thead><tr><th style="width:26%">Elemen</th><th>Capaian Pembelajaran</th></tr></thead>
            <tbody>
              ${cpElemen
                .map(
                  (e) =>
                    `<tr><td><strong>${escapeHtml(e.elemen)}</strong></td><td>${nl2brHtml(e.capaian)}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
        `,
      };
    }

    if (activeTab === 'planning-tp') {
      const totalTpJp = tpItems.reduce((a, b) => a + (Number(b.estimasi_jp) || 0), 0);
      return {
        title: tpJudul || 'Tujuan Pembelajaran (TP)',
        subtitle: `${subtitle} · Total ${totalTpJp} JP`,
        periodLabel: annualPeriodLabel,
        html: `
          ${buildIdentityTable(
            tpMateriPokok ? [['Lingkup Materi', tpMateriPokok]] : []
          )}
          <h2>Daftar Tujuan Pembelajaran (TP)</h2>
          <table>
            <thead>
              <tr>
                <th style="width:9%">Kode</th>
                <th style="width:19%">Kelompok Materi</th>
                <th style="width:32%">Tujuan Pembelajaran</th>
                <th style="width:12%">KKO</th>
                <th style="width:20%">Indikator Ketercapaian</th>
                <th style="width:8%">JP</th>
              </tr>
            </thead>
            <tbody>
              ${tpItems
                .map(
                  (t) =>
                    `<tr><td><strong>${escapeHtml(t.kode_tp)}</strong></td><td>${escapeHtml(t.materi)}</td><td>${escapeHtml(t.tujuan)}</td><td>${escapeHtml(t.kata_kerja_operasional)}</td><td>${escapeHtml(t.indikator)}</td><td style="text-align:center">${t.estimasi_jp}</td></tr>`
                )
                .join('')}
              <tr class="summary-row">
                <td colspan="5" style="text-align:right">Total (${tpItems.length} Tujuan Pembelajaran)</td>
                <td style="text-align:center">${totalTpJp} JP</td>
              </tr>
            </tbody>
          </table>
        `,
      };
    }

    const totalAtpJp = atpJpGanjil + atpJpGenap;
    return {
      title: atpJudul || 'Alur Tujuan Pembelajaran (ATP)',
      subtitle: `${subtitle} · Total ${totalAtpJp} JP`,
      periodLabel: annualPeriodLabel,
      html: `
        ${buildIdentityTable([
          ['Distribusi JP Tahunan', `Semester Ganjil: ${atpJpGanjil} JP · Semester Genap: ${atpJpGenap} JP · Total Tahunan: ${totalAtpJp} JP`],
        ])}
        <h2>Matriks Alur Tujuan Pembelajaran (ATP)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:5%">No</th>
              <th style="width:8%">Kode</th>
              <th style="width:8%">Smt</th>
              <th style="width:16%">Materi</th>
              <th style="width:27%">Tujuan Pembelajaran</th>
              <th style="width:14%">Prasyarat</th>
              <th style="width:6%">JP</th>
              <th style="width:16%">Profil Lulusan</th>
            </tr>
          </thead>
          <tbody>
            ${atpItems
              .map(
                (a, idx) =>
                  `<tr><td style="text-align:center">${idx + 1}</td><td><strong>${escapeHtml(a.kode_tp)}</strong></td><td style="text-align:center">${escapeHtml(a.semester)}</td><td>${escapeHtml(a.materi)}</td><td>${escapeHtml(a.tujuan)}</td><td>${escapeHtml(a.prasyarat || '—')}</td><td style="text-align:center">${a.alokasi_jp}</td><td>${escapeHtml(a.profil_lulusan)}</td></tr>`
              )
              .join('')}
            <tr class="summary-row">
              <td colspan="6" style="text-align:right">Subtotal Semester Ganjil / Semester Genap / Total Tahunan</td>
              <td style="text-align:center" colspan="2">${atpJpGanjil} + ${atpJpGenap} = ${totalAtpJp} JP</td>
            </tr>
          </tbody>
        </table>
        <h2>Catatan Pengurutan Alur &amp; Rasional</h2>
        ${nl2brHtml(atpCatatan)}
      `,
    };
  }, [activeTab, cpJudul, cpRingkasan, cpElemen, tpJudul, tpMateriPokok, tpItems, atpJudul, atpItems, atpCatatan, atpJpGanjil, atpJpGenap, subjects, classes, madrasahs, teachers, years, draftContext]);

  const tabMeta = [
    { key: 'planning-cp' as const, label: 'Capaian Pembelajaran (CP)', icon: BookOpen },
    { key: 'planning-tp' as const, label: 'Tujuan Pembelajaran (TP)', icon: ListChecks },
    { key: 'planning-atp' as const, label: 'Alur Tujuan Pembelajaran (ATP)', icon: GitBranch },
  ];

  const filteredList = useMemo(() => {
    const q = searchTerm.toLowerCase();
    if (activeTab === 'planning-cp') {
      return cpList.filter((item) => item.judul.toLowerCase().includes(q));
    }
    if (activeTab === 'planning-tp') {
      return tpList.filter((item) => item.judul.toLowerCase().includes(q));
    }
    return atpList.filter((item) => item.judul.toLowerCase().includes(q));
  }, [activeTab, cpList, tpList, atpList, searchTerm]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Perencanaan Pembelajaran MI
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Susun Capaian Pembelajaran (CP), turunkan Tujuan Pembelajaran (TP) operasional, dan urutkan menjadi ATP terstruktur.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
          {tabMeta.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onNavigate(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-[#0f764a] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.key === 'planning-cp' ? 'CP' : tab.key === 'planning-tp' ? 'TP' : 'ATP'}</span>
              </button>
            );
          })}
        </div>
      </div>

      <LearningContextPanel
        compactByDefault
        mode={
          activeTab === 'planning-cp'
            ? 'cp'
            : activeTab === 'planning-tp'
            ? 'tp'
            : 'atp'
        }
        linkedSourceLabel={
          activeTab === 'planning-tp'
            ? tpParentCpId
              ? `Tersambung ke CP Induk: ${cpList.find((c) => c.id === tpParentCpId)?.judul || 'CP Terpilih'}`
              : cpElemen.length > 0
              ? 'Menggunakan draf CP aktif dari tab CP'
              : undefined
            : activeTab === 'planning-atp'
            ? atpParentTpId
              ? `Tersambung ke TP Induk: ${tpList.find((t) => t.id === atpParentTpId)?.judul || 'TP Terpilih'}`
              : atpParentCpId
              ? `Tersambung ke CP Induk: ${cpList.find((c) => c.id === atpParentCpId)?.judul || 'CP Terpilih'}`
              : undefined
            : undefined
        }
      />

      {/* ---------------- CP GENERATOR ---------------- */}
      {activeTab === 'planning-cp' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generator Capaian Pembelajaran (CP)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingCpId && (
                    <Button size="sm" variant="ghost" onClick={resetCpEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGenerateCP} icon={<Sparkles className="h-4 w-4" />}>
                    Susun CP dengan AI
                  </Button>
                </div>
              </div>

              <Input
                label="Judul Dokumen CP"
                placeholder="Misal: Capaian Pembelajaran Fikih Fase B Kelas 4"
                value={cpJudul}
                onChange={(e) => setCpJudul(e.target.value)}
              />

              <Textarea
                label="Ringkasan Umum Capaian Pembelajaran"
                rows={3}
                placeholder="Ringkasan capaian kompetensi peserta didik sesuai fase..."
                value={cpRingkasan}
                onChange={(e) => setCpRingkasan(e.target.value)}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Elemen &amp; Uraian Capaian ({cpElemen.length})
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setCpElemen((prev) => [...prev, { elemen: '', capaian: '' }])}
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Elemen
                  </Button>
                </div>

                {cpElemen.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Klik &ldquo;Susun CP dengan AI&rdquo; untuk mengolah referensi CP sesuai mata pelajaran dan fase, atau tambah elemen secara manual.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {cpElemen.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <Input
                            aria-label={`Nama Elemen ${idx + 1}`}
                            placeholder="Nama Elemen (misal: Ibadah / Pemahaman Konsep)"
                            value={item.elemen}
                            onChange={(e) =>
                              setCpElemen((prev) =>
                                prev.map((row, i) => (i === idx ? { ...row, elemen: e.target.value } : row))
                              )
                            }
                          />
                          <button
                            type="button"
                            onClick={() => setCpElemen((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                            title="Hapus elemen"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        <Textarea
                          aria-label={`Capaian Elemen ${idx + 1}`}
                          rows={3}
                          placeholder="Uraian capaian pembelajaran..."
                          value={item.capaian}
                          onChange={(e) =>
                            setCpElemen((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, capaian: e.target.value } : row))
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {cpElemen.length > 0 && (
              <AiRevisionBar
                status={cpStatus}
                onStatusChange={setCpStatus}
                onSave={handleSaveCP}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingCpId)}
                onDelete={() => editingCpId && setDeleteTarget({ kind: 'CP', id: editingCpId, judul: cpJudul })}
                saveLabel={editingCpId ? 'Perbarui CP' : 'Simpan CP'}
              />
            )}
          </div>

          {/* Saved List */}
          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">CP Tersimpan ({cpList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari CP..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<BookOpen className="h-5 w-5" />} title="Belum ada CP tersimpan" description="Susun CP pertama Anda lalu simpan ke arsip." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as LearningOutcome[]).map((cp) => (
                  <li key={cp.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => loadCpIntoEditor(cp)}
                      className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                    >
                      <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingCpId === cp.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                        {cp.judul}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Fase {cp.fase} · {cp.elemen_cp.length} elemen · {cp.status}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(cp.updatedAt)}</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'CP', id: cp.id, judul: cp.judul })}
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
      )}

      {/* ---------------- TP GENERATOR ---------------- */}
      {activeTab === 'planning-tp' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={tpUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGenerateTP}
              onAcknowledgeSync={() => handleSaveTP(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generator Tujuan Pembelajaran (TP)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingTpId && (
                    <Button size="sm" variant="ghost" onClick={resetTpEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGenerateTP} icon={<Sparkles className="h-4 w-4" />}>
                    Turunkan TP dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Select
                  label="Sumber Capaian Pembelajaran (Induk CP)"
                  value={tpParentCpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTpParentCpId(id);
                    const cp = cpList.find((c) => c.id === id);
                    if (cp) {
                      setDraftContext((prev) => ({
                        ...prev,
                        referensi_cp: cp.elemen_cp.map((el) => `${el.elemen}: ${el.capaian}`).join('\n'),
                      }));
                    }
                  }}
                  placeholder="Pilih CP tersimpan sebagai induk..."
                  options={cpList.map((c) => ({ value: c.id, label: `${c.judul} (Fase ${c.fase})` }))}
                />
                <Select
                  label="Cakupan Penyusunan TP"
                  value={tpScope}
                  onChange={(e) => {
                    const nextScope = e.target.value as 'tahunan' | 'bab';
                    setTpScope(nextScope);
                    if (nextScope === 'bab' && !tpMateriPokok.trim() && draftContext.materi_pokok?.trim()) {
                      setTpMateriPokok(draftContext.materi_pokok);
                    }
                  }}
                  options={[
                    { value: 'tahunan', label: '1 Tahun Penuh (Ganjil & Genap)' },
                    { value: 'bab', label: 'Khusus 1 Materi / Bab' },
                  ]}
                />
                <Input
                  label={tpScope === 'tahunan' ? 'Fokus Materi / Catatan (Opsional)' : 'Materi / Lingkup Bab'}
                  placeholder={tpScope === 'tahunan' ? 'Kosongkan untuk seluruh bab 1 tahun' : 'Contoh: Ketentuan Bersuci'}
                  value={tpMateriPokok}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTpMateriPokok(val);
                    if (tpScope === 'bab') {
                      setDraftContext((prev) => ({ ...prev, materi_pokok: val }));
                    }
                  }}
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                {tpParentCpId ? (
                  <span>
                    Kesinambungan aktif: <strong className="text-[#0f764a] dark:text-emerald-400">CP &rarr; TP</strong> ({cpList.find((c) => c.id === tpParentCpId)?.judul || 'CP Terpilih'})
                  </span>
                ) : cpElemen.length > 0 ? (
                  <span>
                    Menggunakan draf CP aktif di tab CP sebagai acuan (<strong className="text-[#a87b1b] dark:text-amber-400">belum disimpan sebagai induk</strong>).
                  </span>
                ) : (
                  <span>
                    Belum terhubung ke dokumen CP tersimpan. Pilih CP induk di atas atau susun CP terlebih dahulu.
                  </span>
                )}
              </div>

              <Input
                label="Judul Dokumen TP"
                placeholder="Misal: Tujuan Pembelajaran Fikih Kelas 4 (Tahun Pelajaran 2026/2027)"
                value={tpJudul}
                onChange={(e) => setTpJudul(e.target.value)}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Daftar Tujuan Pembelajaran Terukur ({tpItems.length} TP ·{' '}
                    <span className="text-[#0f764a] dark:text-emerald-400 tabular-nums">
                      {tpItems.reduce((s, t) => s + (Number(t.estimasi_jp) || 0), 0)} JP
                    </span>
                    )
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setTpItems((prev) => [
                        ...prev,
                        {
                          kode_tp: `TP-${prev.length + 1}`,
                          materi: tpMateriPokok || '',
                          tujuan: '',
                          kata_kerja_operasional: 'Menjelaskan',
                          indikator: '',
                          estimasi_jp: 2,
                        },
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Butir TP
                  </Button>
                </div>

                {tpItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih CP induk (atau isi Referensi CP pada Konteks Pembelajaran), lalu klik &ldquo;Turunkan TP dengan AI&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {tpItems.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3.5 space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                          <div className="sm:col-span-2">
                            <Input
                              label="Kode"
                              value={item.kode_tp}
                              onChange={(e) =>
                                setTpItems((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, kode_tp: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              label="Kelompok Materi"
                              value={item.materi}
                              onChange={(e) =>
                                setTpItems((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, materi: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label="KKO"
                              value={item.kata_kerja_operasional}
                              onChange={(e) =>
                                setTpItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, kata_kerja_operasional: e.target.value } : r
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Input
                              label="JP"
                              type="number"
                              min={1}
                              max={50}
                              value={item.estimasi_jp}
                              onChange={(e) =>
                                setTpItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, estimasi_jp: Number(e.target.value) || 1 } : r
                                  )
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => setTpItems((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        <Textarea
                          label="Rumusan Tujuan Pembelajaran"
                          rows={2}
                          value={item.tujuan}
                          onChange={(e) =>
                            setTpItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, tujuan: e.target.value } : r))
                            )
                          }
                        />
                        <Input
                          label="Indikator Ketercapaian Terukur"
                          value={item.indikator}
                          onChange={(e) =>
                            setTpItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, indikator: e.target.value } : r))
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {tpItems.length > 0 && (
              <AiRevisionBar
                status={tpStatus}
                onStatusChange={setTpStatus}
                onSave={() => handleSaveTP(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingTpId)}
                onDelete={() => editingTpId && setDeleteTarget({ kind: 'TP', id: editingTpId, judul: tpJudul })}
                saveLabel={editingTpId ? 'Perbarui TP' : 'Simpan TP'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">TP Tersimpan ({tpList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari TP..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<ListChecks className="h-5 w-5" />} title="Belum ada TP tersimpan" description="Turunkan TP dari CP lalu simpan hasilnya." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as LearningObjective[]).map((tp) => {
                  const parentCp = tp.cp_id ? cpList.find((c) => c.id === tp.cp_id) : undefined;
                  const parentChanged =
                    parentCp &&
                    (!tp.source_updated_at ||
                      new Date(parentCp.updatedAt).getTime() > new Date(tp.source_updated_at).getTime() + 1000);
                  return (
                    <li key={tp.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => loadTpIntoEditor(tp)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingTpId === tp.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {tp.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {tp.items.length} TP · Fase {tp.fase} · {tp.status}
                        </p>
                        <p className={`text-[11px] mt-0.5 ${parentChanged ? 'font-semibold text-amber-700 dark:text-amber-400' : parentCp ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'}`}>
                          {parentChanged
                            ? `Induk CP diperbarui (${parentCp.judul})`
                            : parentCp
                            ? `Selaras dengan CP: ${parentCp.judul}`
                            : 'Belum terhubung ke CP induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(tp.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'TP', id: tp.id, judul: tp.judul })}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      )}

      {/* ---------------- ATP GENERATOR ---------------- */}
      {activeTab === 'planning-atp' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={atpUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGenerateATP}
              onAcknowledgeSync={() => handleSaveATP(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generator Alur Tujuan Pembelajaran (ATP)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingAtpId && (
                    <Button size="sm" variant="ghost" onClick={resetAtpEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGenerateATP} icon={<Sparkles className="h-4 w-4" />}>
                    Susun ATP dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Hubungkan ke CP Induk"
                  value={atpParentCpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setAtpParentCpId(id);
                    const cp = cpList.find((c) => c.id === id);
                    if (cp) {
                      setDraftContext((prev) => ({
                        ...prev,
                        referensi_cp: cp.elemen_cp.map((el) => `${el.elemen}: ${el.capaian}`).join('\n'),
                      }));
                    }
                  }}
                  placeholder="Pilih CP (opsional)..."
                  options={cpList.map((c) => ({ value: c.id, label: c.judul }))}
                />
                <Select
                  label="Sumber Tujuan Pembelajaran (TP)"
                  value={atpParentTpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setAtpParentTpId(id);
                    const tp = tpList.find((t) => t.id === id);
                    if (tp) {
                      if (tp.cp_id) setAtpParentCpId(tp.cp_id);
                      setDraftContext((prev) => ({
                        ...prev,
                        tujuan_pembelajaran: tp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
                      }));
                    }
                  }}
                  placeholder="Pilih TP tersimpan..."
                  options={tpList.map((t) => ({ value: t.id, label: `${t.judul} (${t.items.length} TP)` }))}
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                {atpParentTpId ? (
                  <span>
                    Kesinambungan aktif:{' '}
                    <strong className="text-[#0f764a] dark:text-emerald-400">
                      {atpParentCpId ? 'CP → TP → ATP' : 'TP → ATP'}
                    </strong>{' '}
                    ({tpList.find((t) => t.id === atpParentTpId)?.judul || 'TP Terpilih'})
                  </span>
                ) : tpItems.length > 0 ? (
                  <span>
                    Menggunakan draf TP aktif di tab TP sebagai acuan (<strong className="text-[#a87b1b] dark:text-amber-400">belum disimpan sebagai induk</strong>).
                  </span>
                ) : (
                  <span>
                    Belum terhubung ke dokumen TP tersimpan. Pilih TP induk di atas atau turunkan TP terlebih dahulu.
                  </span>
                )}
              </div>

              <Input
                label="Judul Dokumen ATP"
                placeholder="Misal: Alur Tujuan Pembelajaran Fikih Fase B (1 Tahun)"
                value={atpJudul}
                onChange={(e) => setAtpJudul(e.target.value)}
              />

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Semester Ganjil</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{atpJpGanjil} JP</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Semester Genap</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{atpJpGenap} JP</p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Total JP Tahunan</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">{atpJpGanjil + atpJpGenap} JP</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Urutan Alur TP (Sederhana → Kompleks) · Total{' '}
                    <span className="text-[#0f764a] dark:text-emerald-400 tabular-nums">
                      {atpJpGanjil + atpJpGenap} JP
                    </span>
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setAtpItems((prev) => [
                        ...prev,
                        {
                          urutan: prev.length + 1,
                          kode_tp: `TP-${prev.length + 1}`,
                          tujuan: '',
                          materi: '',
                          semester: draftContext.semester ?? 'Ganjil',
                          alokasi_jp: 2,
                          prasyarat: 'Tidak ada',
                          profil_lulusan: 'Beriman, Bertakwa, Bernalar Kritis',
                        },
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Langkah Alur
                  </Button>
                </div>

                {atpItems.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih sumber CP/TP lalu klik &ldquo;Susun ATP dengan AI&rdquo; untuk mengurutkan TP secara bertahap beserta alokasi JP.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {atpItems.map((item, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                            Langkah #{idx + 1} · {item.kode_tp}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveAtpItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                              title="Geser naik"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveAtpItem(idx, 1)}
                              disabled={idx === atpItems.length - 1}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 disabled:opacity-40 cursor-pointer"
                              title="Geser turun"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setAtpItems((prev) =>
                                  prev
                                    .filter((_, i) => i !== idx)
                                    .map((r, i) => ({ ...r, urutan: i + 1 }))
                                )
                              }
                              className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <div className="sm:col-span-2">
                            <Input
                              label="Kode TP"
                              value={item.kode_tp}
                              onChange={(e) =>
                                setAtpItems((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, kode_tp: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              label="Materi"
                              value={item.materi}
                              onChange={(e) =>
                                setAtpItems((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, materi: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Select
                              label="Semester"
                              value={item.semester}
                              onChange={(e) =>
                                setAtpItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, semester: e.target.value as 'Ganjil' | 'Genap' } : r
                                  )
                                )
                              }
                              options={[
                                { value: 'Ganjil', label: 'Ganjil' },
                                { value: 'Genap', label: 'Genap' },
                              ]}
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Input
                              label="Alokasi JP"
                              type="number"
                              min={1}
                              max={100}
                              value={item.alokasi_jp}
                              onChange={(e) =>
                                setAtpItems((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, alokasi_jp: Number(e.target.value) || 1 } : r
                                  )
                                )
                              }
                            />
                          </div>
                        </div>

                        <Textarea
                          label="Tujuan Pembelajaran"
                          rows={2}
                          value={item.tujuan}
                          onChange={(e) =>
                            setAtpItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, tujuan: e.target.value } : r))
                            )
                          }
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <Input
                            label="Prasyarat"
                            value={item.prasyarat}
                            onChange={(e) =>
                              setAtpItems((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, prasyarat: e.target.value } : r))
                              )
                            }
                          />
                          <Input
                            label="Profil Lulusan / P5RA"
                            value={item.profil_lulusan}
                            onChange={(e) =>
                              setAtpItems((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, profil_lulusan: e.target.value } : r))
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Textarea
                label="Catatan Pengurutan Alur"
                rows={2}
                value={atpCatatan}
                onChange={(e) => setAtpCatatan(e.target.value)}
                placeholder="Rasional pengurutan alur pembelajaran..."
              />
            </div>

            {atpItems.length > 0 && (
              <AiRevisionBar
                status={atpStatus}
                onStatusChange={setAtpStatus}
                onSave={() => handleSaveATP(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingAtpId)}
                onDelete={() => editingAtpId && setDeleteTarget({ kind: 'ATP', id: editingAtpId, judul: atpJudul })}
                saveLabel={editingAtpId ? 'Perbarui ATP' : 'Simpan ATP'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">ATP Tersimpan ({atpList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari ATP..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<GitBranch className="h-5 w-5" />} title="Belum ada ATP tersimpan" description="Susun ATP dari TP lalu simpan untuk dipakai menyusun PROTA dan Modul Ajar." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as LearningSequence[]).map((atp) => {
                  const parentTp = atp.tp_id ? tpList.find((t) => t.id === atp.tp_id) : undefined;
                  const parentCp = atp.cp_id ? cpList.find((c) => c.id === atp.cp_id) : undefined;
                  const primaryParent = parentTp ?? parentCp;
                  const parentChanged =
                    primaryParent &&
                    (!atp.source_updated_at ||
                      new Date(primaryParent.updatedAt).getTime() >
                        new Date(atp.source_updated_at).getTime() + 1000);
                  return (
                    <li key={atp.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => loadAtpIntoEditor(atp)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingAtpId === atp.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {atp.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {atp.items.length} alur · {atp.total_jp} JP · {atp.status}
                        </p>
                        <p className={`text-[11px] mt-0.5 ${parentChanged ? 'font-semibold text-amber-700 dark:text-amber-400' : primaryParent ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'}`}>
                          {parentChanged
                            ? `Induk diperbarui (${primaryParent.judul})`
                            : parentTp
                            ? `Selaras dengan TP: ${parentTp.judul}`
                            : parentCp
                            ? `Selaras dengan CP: ${parentCp.judul}`
                            : 'Belum terhubung ke TP/CP induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(atp.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'ATP', id: atp.id, judul: atp.judul })}
                        className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      )}

      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={printPayload.title}
        subtitle={printPayload.subtitle}
        periodLabel={printPayload.periodLabel}
        htmlBody={printPayload.html}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Hapus ${deleteTarget?.kind || 'Dokumen'}?`}
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"? Tindakan ini tidak dapat dibatalkan.`}
      />
    </div>
  );
}
