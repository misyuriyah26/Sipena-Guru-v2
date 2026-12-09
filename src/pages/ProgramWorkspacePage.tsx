import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  CheckSquare,
  FilePlus2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CalendarRpePanels } from '../components/program/CalendarRpePanels';
import { AiRevisionBar } from '../components/ai/AiRevisionBar';
import { LearningContextPanel } from '../components/ai/LearningContextPanel';
import { LineageSourceAlert } from '../components/ai/LineageSourceAlert';
import { escapeHtml, PrintPreviewModal } from '../components/ai/PrintPreviewModal';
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
  AcademicCalendar,
  AnnualProgram,
  DocumentStatus,
  EffectiveWeekPlan,
  KktpRow,
  LearningCriterion,
  LearningObjective,
  LearningSequence,
  PromesRow,
  ProtaRow,
  SemesterProgram,
  SemesterType,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

interface ProgramWorkspacePageProps {
  activeTab: 'program-kaldik' | 'program-rpe' | 'program-prota' | 'program-promes' | 'program-kktp';
  onNavigate: (route: AppRouteKey) => void;
}

export function ProgramWorkspacePage({ activeTab, onNavigate }: ProgramWorkspacePageProps) {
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
  const [kaldikList, setKaldikList] = useState<AcademicCalendar[]>([]);
  const [rpeList, setRpeList] = useState<EffectiveWeekPlan[]>([]);
  const [calendarRpeLinkedLabel, setCalendarRpeLinkedLabel] = useState<string | undefined>(undefined);
  const [atpList, setAtpList] = useState<LearningSequence[]>([]);
  const [tpList, setTpList] = useState<LearningObjective[]>([]);
  const [protaList, setProtaList] = useState<AnnualProgram[]>([]);
  const [promesList, setPromesList] = useState<SemesterProgram[]>([]);
  const [kktpList, setKktpList] = useState<LearningCriterion[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'PROTA' | 'PROMES' | 'KKTP'; id: string; judul: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // PROTA state
  const [editingProtaId, setEditingProtaId] = useState<string | undefined>(undefined);
  const [protaDocId, setProtaDocId] = useState<string | null>(null);
  const [protaVersion, setProtaVersion] = useState(1);
  const [protaAtpId, setProtaAtpId] = useState('');
  const [protaJudul, setProtaJudul] = useState('');
  const [protaRows, setProtaRows] = useState<ProtaRow[]>([]);
  const [protaStatus, setProtaStatus] = useState<DocumentStatus>('Draft');
  const [protaUpstream, setProtaUpstream] = useState<UpstreamStatusInfo | null>(null);

  // PROMES state
  const [editingPromesId, setEditingPromesId] = useState<string | undefined>(undefined);
  const [promesDocId, setPromesDocId] = useState<string | null>(null);
  const [promesVersion, setPromesVersion] = useState(1);
  const [promesProtaId, setPromesProtaId] = useState('');
  const [promesAtpId, setPromesAtpId] = useState('');
  const [promesRpeId, setPromesRpeId] = useState('');
  const [promesSemester, setPromesSemester] = useState<SemesterType>('Ganjil');
  const [promesHariEfektif, setPromesHariEfektif] = useState(96);
  const [promesJudul, setPromesJudul] = useState('');
  const [promesRows, setPromesRows] = useState<PromesRow[]>([]);
  const [promesStatus, setPromesStatus] = useState<DocumentStatus>('Draft');
  const [promesUpstream, setPromesUpstream] = useState<UpstreamStatusInfo | null>(null);

  // KKTP state
  const [editingKktpId, setEditingKktpId] = useState<string | undefined>(undefined);
  const [kktpDocId, setKktpDocId] = useState<string | null>(null);
  const [kktpVersion, setKktpVersion] = useState(1);
  const [kktpTpId, setKktpTpId] = useState('');
  const [kktpPendekatan, setKktpPendekatan] = useState<'Deskripsi Kriteria' | 'Rubrik' | 'Interval Nilai'>('Deskripsi Kriteria');
  const [kktpKkm, setKktpKkm] = useState(75);
  const [kktpJudul, setKktpJudul] = useState('');
  const [kktpRows, setKktpRows] = useState<KktpRow[]>([]);
  const [kktpStatus, setKktpStatus] = useState<DocumentStatus>('Draft');
  const [kktpUpstream, setKktpUpstream] = useState<UpstreamStatusInfo | null>(null);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [kaldiks, rpes, atps, tps, protas, promess, kktps] = await Promise.all([
        curriculumDataService.listKaldik(user.uid),
        curriculumDataService.listRPE(user.uid),
        curriculumDataService.listATP(user.uid),
        curriculumDataService.listTP(user.uid),
        curriculumDataService.listPROTA(user.uid),
        curriculumDataService.listPROMES(user.uid),
        curriculumDataService.listKKTP(user.uid),
      ]);
      setKaldikList(kaldiks);
      setRpeList(rpes);
      setAtpList(atps);
      setTpList(tps);
      setProtaList(protas);
      setPromesList(promess);
      setKktpList(kktps);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat data program pembelajaran',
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

  // Source text builders
  const buildAtpSourceText = useCallback(
    (atpId: string) => {
      const atp = atpList.find((a) => a.id === atpId);
      if (!atp) return '';
      return [
        `ATP: ${atp.judul} (Total ${atp.total_jp} JP)`,
        ...atp.items.map(
          (i) =>
            `${i.urutan}. [${i.kode_tp}] Semester ${i.semester} (${i.alokasi_jp} JP) | ${i.materi}: ${i.tujuan}`
        ),
      ].join('\n');
    },
    [atpList]
  );

  const buildRpeSourceText = useCallback(
    (rpeId: string, semester: SemesterType) => {
      const rpe = rpeList.find((r) => r.id === rpeId);
      if (!rpe) return '';
      const filteredMonths = rpe.rincian_bulanan.filter((m) => m.semester === semester);
      const effectiveMonths = filteredMonths.length > 0 ? filteredMonths : rpe.rincian_bulanan;
      const filteredTopics = rpe.distribusi_materi.filter((t) => t.semester === semester);
      const effectiveTopics = filteredTopics.length > 0 ? filteredTopics : rpe.distribusi_materi;
      const bulanLines = effectiveMonths
        .map(
          (m) =>
            `- ${m.bulan} (${m.semester}): ${m.pekan_efektif} pekan efektif dari ${m.jumlah_pekan} pekan (${m.pekan_tidak_efektif} tidak efektif: ${m.keterangan || '-'})`
        )
        .join('\n');
      const topicLines = effectiveTopics
        .map((t) => `- ${t.materi_pokok} (${t.semester}): ${t.jumlah_pekan} pekan / ${t.alokasi_jp} JP`)
        .join('\n');
      return [
        `RPE ACUAN: ${rpe.judul} (${rpe.jp_per_minggu} JP/minggu, ${rpe.pekan_efektif} pekan efektif, ${rpe.jam_pembelajaran_efektif} JP efektif, ${rpe.hari_efektif} hari efektif)`,
        bulanLines ? `Rincian Pekan Efektif per Bulan:\n${bulanLines}` : '',
        topicLines ? `Distribusi Materi RPE:\n${topicLines}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    },
    [rpeList]
  );

  const buildProtaAtpSourceText = useCallback(
    (protaId: string, atpId: string, rpeId?: string, semester: SemesterType = 'Ganjil') => {
      const prota = protaList.find((p) => p.id === protaId);
      const effectiveAtpId = atpId || prota?.atp_id || '';
      const pText = prota
        ? [
            `PROTA: ${prota.judul} (Total ${prota.total_jp_tahunan} JP)`,
            ...prota.rows.map(
              (r) => `- Smt ${r.semester} (${r.alokasi_jp} JP) | ${r.materi_pokok}: ${r.tujuan_pembelajaran}`
            ),
          ].join('\n')
        : '';
      const aText = effectiveAtpId ? buildAtpSourceText(effectiveAtpId) : '';
      const rText = rpeId ? buildRpeSourceText(rpeId, semester) : '';
      return [pText, aText, rText].filter(Boolean).join('\n\n');
    },
    [protaList, buildAtpSourceText, buildRpeSourceText]
  );

  const buildTpSourceText = useCallback(
    (tpId: string) => {
      const tp = tpList.find((t) => t.id === tpId);
      if (!tp) return '';
      return [
        `TP: ${tp.judul} (${tp.materi_pokok || ''})`,
        ...tp.items.map((i) => `- [${i.kode_tp}] ${i.tujuan} | Indikator: ${i.indikator}`),
      ].join('\n');
    },
    [tpList]
  );

  // Keep PROMES semester synced with global learning context when composing a new PROMES
  useEffect(() => {
    if (!editingPromesId && draftContext.semester && promesSemester !== draftContext.semester) {
      setPromesSemester(draftContext.semester);
    }
  }, [editingPromesId, draftContext.semester, promesSemester]);

  // Auto-select latest matching parent documents when empty so continuity works out of the box
  useEffect(() => {
    if (loadingList) return;
    if (!protaAtpId && !editingProtaId && atpList.length > 0) {
      const matchingAtp =
        atpList.find(
          (a) =>
            (!draftContext.subject_id || a.subject_id === draftContext.subject_id) &&
            a.fase === draftContext.fase
        ) ??
        atpList.find((a) => draftContext.subject_id && a.subject_id === draftContext.subject_id);
      if (matchingAtp) {
        setProtaAtpId(matchingAtp.id);
        setDraftContext((prev) =>
          prev.tujuan_pembelajaran?.trim()
            ? prev
            : {
                ...prev,
                tujuan_pembelajaran: matchingAtp.items
                  .map((i) => `[${i.kode_tp}] (${i.semester}, ${i.alokasi_jp} JP) ${i.tujuan}`)
                  .join('\n'),
              }
        );
      }
    }
  }, [loadingList, atpList, protaAtpId, editingProtaId, draftContext.subject_id, draftContext.fase, setDraftContext]);

  useEffect(() => {
    if (loadingList) return;
    if (!promesProtaId && !editingPromesId && protaList.length > 0) {
      const matchingProta =
        protaList.find(
          (p) =>
            (!draftContext.subject_id || p.subject_id === draftContext.subject_id) &&
            p.fase === draftContext.fase
        ) ??
        protaList.find((p) => draftContext.subject_id && p.subject_id === draftContext.subject_id);
      if (matchingProta) {
        setPromesProtaId(matchingProta.id);
        if (matchingProta.atp_id && !promesAtpId) {
          setPromesAtpId(matchingProta.atp_id);
        }
        return;
      }
    }
    if (!promesAtpId && !editingPromesId && atpList.length > 0) {
      const matchingAtp =
        atpList.find(
          (a) =>
            (!draftContext.subject_id || a.subject_id === draftContext.subject_id) &&
            a.fase === draftContext.fase
        ) ??
        atpList.find((a) => draftContext.subject_id && a.subject_id === draftContext.subject_id);
      if (matchingAtp) {
        setPromesAtpId(matchingAtp.id);
      }
    }
  }, [
    loadingList,
    protaList,
    atpList,
    promesProtaId,
    promesAtpId,
    editingPromesId,
    draftContext.subject_id,
    draftContext.fase,
  ]);

  // Auto-select matching RPE for PROMES when none selected yet
  useEffect(() => {
    if (loadingList || promesRpeId || editingPromesId || rpeList.length === 0) return;
    const matchingRpe =
      rpeList.find(
        (r) =>
          (!draftContext.subject_id || r.subject_id === draftContext.subject_id) &&
          r.fase === draftContext.fase &&
          (r.semester === promesSemester || r.semester === '1 Tahun')
      ) ??
      rpeList.find(
        (r) =>
          (!draftContext.subject_id || r.subject_id === draftContext.subject_id) &&
          (r.semester === promesSemester || r.semester === '1 Tahun')
      );
    if (matchingRpe) {
      setPromesRpeId(matchingRpe.id);
      const derivedDays =
        matchingRpe.semester === '1 Tahun'
          ? Math.round((matchingRpe.hari_efektif || 192) / 2)
          : matchingRpe.hari_efektif || 96;
      setPromesHariEfektif(Math.max(10, Math.min(200, derivedDays)));
    }
  }, [loadingList, rpeList, promesRpeId, editingPromesId, draftContext.subject_id, draftContext.fase, promesSemester]);

  useEffect(() => {
    if (loadingList) return;
    if (!kktpTpId && !editingKktpId && tpList.length > 0) {
      const matchingTp =
        tpList.find(
          (t) =>
            (!draftContext.subject_id || t.subject_id === draftContext.subject_id) &&
            t.fase === draftContext.fase
        ) ??
        tpList.find((t) => draftContext.subject_id && t.subject_id === draftContext.subject_id);
      if (matchingTp) {
        setKktpTpId(matchingTp.id);
        setDraftContext((prev) => ({
          ...prev,
          tujuan_pembelajaran: prev.tujuan_pembelajaran?.trim()
            ? prev.tujuan_pembelajaran
            : matchingTp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
          materi_pokok:
            !prev.materi_pokok?.trim() && matchingTp.materi_pokok
              ? matchingTp.materi_pokok
              : prev.materi_pokok,
        }));
      }
    }
  }, [loadingList, tpList, kktpTpId, editingKktpId, draftContext.subject_id, draftContext.fase, setDraftContext]);

  // Re-check upstream lineage status whenever switching tabs or refreshing parent documents
  useEffect(() => {
    if (!user || activeTab !== 'program-prota' || !editingProtaId || !protaAtpId) return;
    const currentProta = protaList.find((p) => p.id === editingProtaId);
    if (!currentProta || currentProta.atp_id !== protaAtpId) return;
    let cancelled = false;
    checkUpstreamStatus({
      userId: user.uid,
      sourceCollection: 'learning_sequences',
      sourceId: protaAtpId,
      recordedSourceUpdatedAt: currentProta.source_updated_at,
      sourceTypeLabel: 'ATP',
    })
      .then((status) => {
        if (!cancelled) setProtaUpstream(status);
      })
      .catch(() => {
        if (!cancelled) setProtaUpstream(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, editingProtaId, protaAtpId, protaList, atpList]);

  useEffect(() => {
    if (!user || activeTab !== 'program-promes' || !editingPromesId) return;
    const currentPromes = promesList.find((p) => p.id === editingPromesId);
    if (!currentPromes) return;
    const sourceCol = currentPromes.prota_id
      ? 'annual_programs'
      : currentPromes.atp_id
      ? 'learning_sequences'
      : null;
    const sourceId = currentPromes.prota_id || currentPromes.atp_id || '';
    const sourceLabel = currentPromes.prota_id ? 'PROTA' : 'ATP';
    if (!sourceCol || !sourceId) return;
    let cancelled = false;
    checkUpstreamStatus({
      userId: user.uid,
      sourceCollection: sourceCol,
      sourceId,
      recordedSourceUpdatedAt: currentPromes.source_updated_at,
      sourceTypeLabel: sourceLabel,
    })
      .then((status) => {
        if (!cancelled) setPromesUpstream(status);
      })
      .catch(() => {
        if (!cancelled) setPromesUpstream(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, editingPromesId, promesList, protaList, atpList]);

  useEffect(() => {
    if (!user || activeTab !== 'program-kktp' || !editingKktpId || !kktpTpId) return;
    const currentKktp = kktpList.find((k) => k.id === editingKktpId);
    if (!currentKktp || currentKktp.tp_id !== kktpTpId) return;
    let cancelled = false;
    checkUpstreamStatus({
      userId: user.uid,
      sourceCollection: 'learning_objectives',
      sourceId: kktpTpId,
      recordedSourceUpdatedAt: currentKktp.source_updated_at,
      sourceTypeLabel: 'Tujuan Pembelajaran (TP)',
    })
      .then((status) => {
        if (!cancelled) setKktpUpstream(status);
      })
      .catch(() => {
        if (!cancelled) setKktpUpstream(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeTab, editingKktpId, kktpTpId, kktpList, tpList]);

  // Load saved records into editor
  const loadProtaIntoEditor = async (p: AnnualProgram) => {
    setEditingProtaId(p.id);
    setProtaDocId(p.document_id);
    setProtaVersion(p.version_number);
    setProtaAtpId(p.atp_id || '');
    setProtaJudul(p.judul || '');
    const rows = Array.isArray(p.rows) ? p.rows : [];
    setProtaRows(rows);
    setProtaStatus(p.status);
    setProtaUpstream(null);
    setDraftContext((prev) => ({
      ...prev,
      subject_id: p.subject_id || prev.subject_id,
      class_id: p.class_id || prev.class_id,
      fase: p.fase || prev.fase,
      tujuan_pembelajaran: rows.map((r) => `${r.materi_pokok}: ${r.tujuan_pembelajaran}`).join('\n'),
    }));
    if (!editingPromesId) {
      setPromesProtaId(p.id);
      if (p.atp_id) setPromesAtpId(p.atp_id);
    }
    if (user && p.atp_id) {
      try {
        setProtaUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: 'learning_sequences',
            sourceId: p.atp_id,
            recordedSourceUpdatedAt: p.source_updated_at,
            sourceTypeLabel: 'ATP',
          })
        );
      } catch {
        setProtaUpstream(null);
      }
    }
  };

  const loadPromesIntoEditor = async (p: SemesterProgram) => {
    setEditingPromesId(p.id);
    setPromesDocId(p.document_id);
    setPromesVersion(p.version_number);
    setPromesProtaId(p.prota_id || '');
    setPromesAtpId(p.atp_id || '');
    setPromesSemester(p.semester);
    setPromesHariEfektif(p.hari_efektif);
    setPromesJudul(p.judul || '');
    const rows = Array.isArray(p.rows) ? p.rows : [];
    setPromesRows(rows);
    setPromesStatus(p.status);
    setPromesUpstream(null);
    setDraftContext((prev) => ({
      ...prev,
      subject_id: p.subject_id || prev.subject_id,
      class_id: p.class_id || prev.class_id,
      fase: p.fase || prev.fase,
      semester: p.semester || prev.semester,
      tujuan_pembelajaran: rows.map((r) => `${r.materi_pokok}: ${r.tujuan_pembelajaran}`).join('\n'),
    }));
    const sourceCol = p.prota_id
      ? 'annual_programs'
      : p.atp_id
      ? 'learning_sequences'
      : null;
    const sourceId = p.prota_id || p.atp_id || '';
    const sourceLabel = p.prota_id ? 'PROTA' : 'ATP';
    if (user && sourceCol && sourceId) {
      try {
        setPromesUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: sourceCol,
            sourceId,
            recordedSourceUpdatedAt: p.source_updated_at,
            sourceTypeLabel: sourceLabel,
          })
        );
      } catch {
        setPromesUpstream(null);
      }
    }
  };

  const loadKktpIntoEditor = async (k: LearningCriterion) => {
    setEditingKktpId(k.id);
    setKktpDocId(k.document_id);
    setKktpVersion(k.version_number);
    setKktpTpId(k.tp_id || '');
    setKktpPendekatan(k.pendekatan);
    setKktpKkm(k.kkm_referensi ?? 75);
    setKktpJudul(k.judul || '');
    const rows = Array.isArray(k.rows) ? k.rows : [];
    setKktpRows(rows);
    setKktpStatus(k.status);
    setKktpUpstream(null);
    setDraftContext((prev) => ({
      ...prev,
      subject_id: k.subject_id || prev.subject_id,
      class_id: k.class_id || prev.class_id,
      fase: k.fase || prev.fase,
      tujuan_pembelajaran: rows.map((r) => `${r.kode_tp}: ${r.tujuan_pembelajaran}`).join('\n'),
    }));
    if (user && k.tp_id) {
      try {
        setKktpUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: 'learning_objectives',
            sourceId: k.tp_id,
            recordedSourceUpdatedAt: k.source_updated_at,
            sourceTypeLabel: 'Tujuan Pembelajaran (TP)',
          })
        );
      } catch {
        setKktpUpstream(null);
      }
    }
  };

  // AI Generate Handlers
  const handleGeneratePROTA = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const sourceText = protaAtpId ? buildAtpSourceText(protaAtpId) : undefined;
      const promptCtx = buildPromptContext(sourceText);
      // PROTA strictly covers 1 full academic year (Semester Ganjil + Semester Genap)
      promptCtx.materi = 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
      const selectedAtp = atpList.find((a) => a.id === protaAtpId);
      if (selectedAtp && selectedAtp.items.length > 0) {
        promptCtx.tujuanPembelajaran = selectedAtp.items
          .map((i) => `[${i.kode_tp}] (${i.semester}, ${i.alokasi_jp} JP) ${i.tujuan}`)
          .join('\n');
      }
      const res = await aiService.generateDocument<{
        judul: string;
        total_jp_tahunan: number;
        rows: ProtaRow[];
      }>({
        userId: user.uid,
        jenisDokumen: 'PROTA',
        context: promptCtx,
        depth,
        modelName,
      });
      const rowsRes = Array.isArray(res.data.rows)
        ? res.data.rows.map((r, idx) => ({ ...r, no: idx + 1 }))
        : [];
      setProtaJudul(res.data.judul ?? '');
      setProtaRows(rowsRes);
      if (rowsRes.length > 0) {
        setDraftContext((prev) => ({
          ...prev,
          tujuan_pembelajaran: rowsRes.map((r) => `${r.materi_pokok}: ${r.tujuan_pembelajaran}`).join('\n'),
        }));
      }
      showToast({
        variant: 'success',
        title: 'PROTA berhasil disusun AI',
        description: `${rowsRes.length} baris program tahunan (Ganjil & Genap) siap ditinjau.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun PROTA', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleGeneratePROMES = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const sourceText = buildProtaAtpSourceText(promesProtaId, promesAtpId, promesRpeId, promesSemester);
      const baseCtx = buildPromptContext(sourceText || undefined);
      baseCtx.semester = promesSemester;

      const selectedProta = protaList.find((p) => p.id === promesProtaId);
      const selectedAtp = atpList.find((a) => a.id === (promesAtpId || selectedProta?.atp_id || ''));
      if (selectedProta && selectedProta.rows.length > 0) {
        const semRows = selectedProta.rows.filter((r) => r.semester === promesSemester);
        if (semRows.length > 0) {
          baseCtx.materi = semRows.map((r) => r.materi_pokok).join('; ');
          baseCtx.tujuanPembelajaran = semRows
            .map((r) => `- (${r.alokasi_jp} JP) ${r.materi_pokok}: ${r.tujuan_pembelajaran}`)
            .join('\n');
        } else {
          baseCtx.tujuanPembelajaran = '';
          baseCtx.materi = `Seluruh materi esensial Semester ${promesSemester} (lanjutan dari semester sebelumnya pada PROTA induk)`;
        }
      } else if (selectedAtp && selectedAtp.items.length > 0) {
        const semItems = selectedAtp.items.filter((i) => i.semester === promesSemester);
        if (semItems.length > 0) {
          baseCtx.materi = semItems.map((i) => i.materi).join('; ');
          baseCtx.tujuanPembelajaran = semItems
            .map((i) => `- [${i.kode_tp}] (${i.alokasi_jp} JP) ${i.materi}: ${i.tujuan}`)
            .join('\n');
        } else {
          baseCtx.tujuanPembelajaran = '';
          baseCtx.materi = `Seluruh materi esensial Semester ${promesSemester} (lanjutan dari semester sebelumnya pada ATP induk)`;
        }
      } else {
        baseCtx.materi = `Seluruh materi esensial Semester ${promesSemester} sesuai Fase ${draftContext.fase}`;
      }

      const res = await aiService.generateDocument<{
        judul: string;
        hari_efektif: number;
        total_jp: number;
        rows: PromesRow[];
      }>({
        userId: user.uid,
        jenisDokumen: 'PROMES',
        context: baseCtx,
        depth,
        modelName,
        options: { hariEfektif: promesHariEfektif },
      });
      const rowsRes = Array.isArray(res.data.rows)
        ? res.data.rows.map((r, idx) => ({ ...r, no: idx + 1 }))
        : [];
      setPromesJudul(res.data.judul ?? '');
      setPromesHariEfektif(res.data.hari_efektif || promesHariEfektif);
      setPromesRows(rowsRes);
      showToast({
        variant: 'success',
        title: `PROMES Semester ${promesSemester} berhasil disusun AI`,
        description: `${rowsRes.length} baris jadwal bulanan siap ditinjau.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun PROMES', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateKKTP = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const sourceText = kktpTpId ? buildTpSourceText(kktpTpId) : undefined;
      const promptCtx = buildPromptContext(sourceText);
      const selectedTp = tpList.find((t) => t.id === kktpTpId);
      if (selectedTp && selectedTp.items.length > 0) {
        promptCtx.tujuanPembelajaran = selectedTp.items
          .map((i) => `${i.kode_tp}: ${i.tujuan}`)
          .join('\n');
      }
      const res = await aiService.generateDocument<{
        judul: string;
        rows: KktpRow[];
      }>({
        userId: user.uid,
        jenisDokumen: 'KKTP',
        context: promptCtx,
        depth,
        modelName,
        options: { pendekatanKktp: kktpPendekatan, kkm: kktpKkm },
      });
      const rowsRes = Array.isArray(res.data.rows) ? res.data.rows : [];
      setKktpJudul(res.data.judul ?? '');
      setKktpRows(rowsRes);
      showToast({
        variant: 'success',
        title: 'KKTP berhasil disusun AI',
        description: `${rowsRes.length} kriteria ketercapaian siap disunting.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun KKTP', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  // Revise
  const handleReviseActive = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      if (activeTab === 'program-prota') {
        const promptCtx = buildPromptContext(protaAtpId ? buildAtpSourceText(protaAtpId) : undefined);
        promptCtx.materi = 'Seluruh Materi 1 Tahun Pelajaran (Semester Ganjil & Semester Genap)';
        const selectedAtp = atpList.find((a) => a.id === protaAtpId);
        if (selectedAtp && selectedAtp.items.length > 0) {
          promptCtx.tujuanPembelajaran = selectedAtp.items
            .map((i) => `[${i.kode_tp}] (${i.semester}, ${i.alokasi_jp} JP) ${i.tujuan}`)
            .join('\n');
        }
        const res = await aiService.reviseDocument<{
          judul: string;
          total_jp_tahunan: number;
          rows: ProtaRow[];
        }>({
          userId: user.uid,
          jenisDokumen: 'PROTA',
          currentData: {
            judul: protaJudul,
            total_jp_tahunan: protaRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0),
            rows: protaRows,
          },
          instruction,
          context: promptCtx,
          modelName,
        });
        setProtaJudul(res.data.judul ?? '');
        setProtaRows(
          Array.isArray(res.data.rows) ? res.data.rows.map((r, idx) => ({ ...r, no: idx + 1 })) : []
        );
      } else if (activeTab === 'program-promes') {
        const promptCtx = buildPromptContext(
          buildProtaAtpSourceText(promesProtaId, promesAtpId, promesRpeId, promesSemester) || undefined
        );
        promptCtx.semester = promesSemester;
        const res = await aiService.reviseDocument<{
          judul: string;
          hari_efektif: number;
          total_jp: number;
          rows: PromesRow[];
        }>({
          userId: user.uid,
          jenisDokumen: 'PROMES',
          currentData: {
            judul: promesJudul,
            hari_efektif: promesHariEfektif,
            total_jp: promesRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0),
            rows: promesRows,
          },
          instruction,
          context: promptCtx,
          modelName,
        });
        setPromesJudul(res.data.judul ?? '');
        setPromesHariEfektif(res.data.hari_efektif || promesHariEfektif);
        setPromesRows(
          Array.isArray(res.data.rows) ? res.data.rows.map((r, idx) => ({ ...r, no: idx + 1 })) : []
        );
      } else {
        const promptCtx = buildPromptContext(kktpTpId ? buildTpSourceText(kktpTpId) : undefined);
        const selectedTp = tpList.find((t) => t.id === kktpTpId);
        if (selectedTp && selectedTp.items.length > 0) {
          promptCtx.tujuanPembelajaran = selectedTp.items
            .map((i) => `${i.kode_tp}: ${i.tujuan}`)
            .join('\n');
        }
        const res = await aiService.reviseDocument<{ judul: string; rows: KktpRow[] }>({
          userId: user.uid,
          jenisDokumen: 'KKTP',
          currentData: { judul: kktpJudul, rows: kktpRows },
          instruction,
          context: promptCtx,
          modelName,
        });
        setKktpJudul(res.data.judul ?? '');
        setKktpRows(Array.isArray(res.data.rows) ? res.data.rows : []);
      }
      showToast({ variant: 'success', title: 'Dokumen berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal merevisi dokumen', description: extractErrorMessage(err) });
    } finally {
      setRevising(false);
    }
  };

  // Save Handlers
  const handleSavePROTA = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (protaJudul.trim().length < 3 || protaRows.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan baris PROTA wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const parentAtp = atpList.find((a) => a.id === protaAtpId);
      const totalJp = protaRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0);
      const saved = await curriculumDataService.savePROTA(
        user.uid,
        {
          document_id: protaDocId,
          learning_context_id: selectedContextId || null,
          atp_id: protaAtpId || null,
          academic_year_id: draftContext.academic_year_id || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          judul: protaJudul,
          total_jp_tahunan: totalJp,
          rows: protaRows.map((r, idx) => ({ ...r, no: idx + 1 })),
          status: protaStatus,
          source_doc_id: parentAtp?.id ?? null,
          source_updated_at: parentAtp?.updatedAt ?? null,
          version_number: protaVersion,
        },
        currentArchiveMeta,
        editingProtaId,
        parentAtp
          ? {
              collection: 'learning_sequences',
              id: parentAtp.id,
              title: parentAtp.judul,
              type: 'ATP',
              updatedAt: parentAtp.updatedAt,
            }
          : undefined
      );
      await loadProtaIntoEditor(saved);
      if (!editingPromesId || !promesProtaId) {
        setPromesProtaId(saved.id);
        if (saved.atp_id) setPromesAtpId(saved.atp_id);
      }
      await loadAll();
      showToast({ variant: 'success', title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'PROTA disimpan' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan PROTA', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePROMES = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (promesJudul.trim().length < 3 || promesRows.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan baris PROMES wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const parentProta = protaList.find((p) => p.id === promesProtaId);
      const effectiveAtpId = promesAtpId || parentProta?.atp_id || '';
      const parentAtp = atpList.find((a) => a.id === effectiveAtpId);
      const primarySource = parentProta
        ? {
            collection: 'annual_programs',
            id: parentProta.id,
            title: parentProta.judul,
            type: 'PROTA',
            updatedAt: parentProta.updatedAt,
          }
        : parentAtp
        ? {
            collection: 'learning_sequences',
            id: parentAtp.id,
            title: parentAtp.judul,
            type: 'ATP',
            updatedAt: parentAtp.updatedAt,
          }
        : undefined;

      const totalJp = promesRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0);
      const saved = await curriculumDataService.savePROMES(
        user.uid,
        {
          document_id: promesDocId,
          learning_context_id: selectedContextId || null,
          prota_id: promesProtaId || null,
          atp_id: effectiveAtpId || null,
          academic_year_id: draftContext.academic_year_id || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          semester: promesSemester,
          fase: draftContext.fase,
          judul: promesJudul,
          hari_efektif: promesHariEfektif,
          total_jp: totalJp,
          rows: promesRows.map((r, idx) => ({ ...r, no: idx + 1 })),
          status: promesStatus,
          source_doc_id: primarySource?.id ?? null,
          source_updated_at: primarySource?.updatedAt ?? null,
          version_number: promesVersion,
        },
        currentArchiveMeta,
        editingPromesId,
        primarySource
      );
      await loadPromesIntoEditor(saved);
      await loadAll();
      showToast({ variant: 'success', title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'PROMES disimpan' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan PROMES', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKKTP = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (kktpJudul.trim().length < 3 || kktpRows.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan baris KKTP wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const parentTp = tpList.find((t) => t.id === kktpTpId);
      const saved = await curriculumDataService.saveKKTP(
        user.uid,
        {
          document_id: kktpDocId,
          learning_context_id: selectedContextId || null,
          tp_id: kktpTpId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          judul: kktpJudul,
          pendekatan: kktpPendekatan,
          kkm_referensi: kktpKkm,
          rows: kktpRows,
          status: kktpStatus,
          source_doc_id: parentTp?.id ?? null,
          source_updated_at: parentTp?.updatedAt ?? null,
          version_number: kktpVersion,
        },
        currentArchiveMeta,
        editingKktpId,
        parentTp
          ? {
              collection: 'learning_objectives',
              id: parentTp.id,
              title: parentTp.judul,
              type: 'TP',
              updatedAt: parentTp.updatedAt,
            }
          : undefined
      );
      await loadKktpIntoEditor(saved);
      await loadAll();
      showToast({ variant: 'success', title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'KKTP disimpan' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan KKTP', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'PROTA') {
        await curriculumDataService.removePROTA(deleteTarget.id);
        if (editingProtaId === deleteTarget.id) {
          setEditingProtaId(undefined);
          setProtaRows([]);
          setProtaJudul('');
        }
      } else if (deleteTarget.kind === 'PROMES') {
        await curriculumDataService.removePROMES(deleteTarget.id);
        if (editingPromesId === deleteTarget.id) {
          setEditingPromesId(undefined);
          setPromesRows([]);
          setPromesJudul('');
        }
      } else {
        await curriculumDataService.removeKKTP(deleteTarget.id);
        if (editingKktpId === deleteTarget.id) {
          setEditingKktpId(undefined);
          setKktpRows([]);
          setKktpJudul('');
        }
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

  const protaJpGanjil = useMemo(
    () => protaRows.filter((r) => r.semester === 'Ganjil').reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0),
    [protaRows]
  );
  const protaJpGenap = useMemo(
    () => protaRows.filter((r) => r.semester === 'Genap').reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0),
    [protaRows]
  );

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
    const semesterPeriodLabel = `Semester ${promesSemester}${year ? ` · Tahun Pelajaran ${year.tahun_pelajaran}` : ''}`;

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

    if (activeTab === 'program-kaldik' || activeTab === 'program-rpe') {
      return { title: '', subtitle: '', periodLabel: '', html: '' };
    }

    if (activeTab === 'program-prota') {
      const totalProta = protaJpGanjil + protaJpGenap;
      return {
        title: protaJudul || 'Program Tahunan (PROTA)',
        subtitle: `${subtitle} · Total ${totalProta} JP`,
        periodLabel: annualPeriodLabel,
        html: `
          ${buildIdentityTable([
            ['Rekap Alokasi Tahunan', `Semester Ganjil: ${protaJpGanjil} JP · Semester Genap: ${protaJpGenap} JP · Total: ${totalProta} JP`],
          ])}
          <h2>Matriks Program Tahunan (PROTA)</h2>
          <table>
            <thead><tr><th style="width:9%">Semester</th><th style="width:5%">No</th><th style="width:23%">Materi Pokok</th><th style="width:37%">Tujuan Pembelajaran</th><th style="width:8%">JP</th><th style="width:18%">Keterangan</th></tr></thead>
            <tbody>
              ${protaRows
                .map(
                  (r, i) =>
                    `<tr><td style="text-align:center">${escapeHtml(r.semester)}</td><td style="text-align:center">${i + 1}</td><td><strong>${escapeHtml(r.materi_pokok)}</strong></td><td>${escapeHtml(r.tujuan_pembelajaran)}</td><td style="text-align:center">${r.alokasi_jp}</td><td>${escapeHtml(r.keterangan)}</td></tr>`
                )
                .join('')}
              <tr class="summary-row">
                <td colspan="4" style="text-align:right">Subtotal Semester Ganjil</td>
                <td style="text-align:center">${protaJpGanjil} JP</td>
                <td></td>
              </tr>
              <tr class="summary-row">
                <td colspan="4" style="text-align:right">Subtotal Semester Genap</td>
                <td style="text-align:center">${protaJpGenap} JP</td>
                <td></td>
              </tr>
              <tr class="summary-row">
                <td colspan="4" style="text-align:right">Total Alokasi Waktu Tahunan</td>
                <td style="text-align:center">${totalProta} JP</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        `,
      };
    }

    if (activeTab === 'program-promes') {
      const totalPromesJp = promesRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0);
      return {
        title: promesJudul || `Program Semester (PROMES) ${promesSemester}`,
        subtitle: `${subtitle} · ${promesHariEfektif} Hari Efektif · ${totalPromesJp} JP`,
        periodLabel: semesterPeriodLabel,
        html: `
          ${buildIdentityTable([
            ['Semester & Hari Efektif', `Semester ${promesSemester} · ${promesHariEfektif} Hari Efektif · Total ${totalPromesJp} JP`],
          ])}
          <h2>Distribusi Program Semester (PROMES)</h2>
          <table>
            <thead><tr><th style="width:5%">No</th><th style="width:22%">Materi Pokok</th><th style="width:35%">Tujuan Pembelajaran</th><th style="width:8%">JP</th><th style="width:14%">Bulan</th><th style="width:16%">Minggu Efektif</th></tr></thead>
            <tbody>
              ${promesRows
                .map(
                  (r, i) =>
                    `<tr><td style="text-align:center">${i + 1}</td><td><strong>${escapeHtml(r.materi_pokok)}</strong></td><td>${escapeHtml(r.tujuan_pembelajaran)}</td><td style="text-align:center">${r.alokasi_jp}</td><td>${escapeHtml(r.bulan)}</td><td>${escapeHtml(r.minggu_efektif)}</td></tr>`
                )
                .join('')}
              <tr class="summary-row">
                <td colspan="3" style="text-align:right">Total Alokasi Waktu Semester ${escapeHtml(promesSemester)}</td>
                <td style="text-align:center">${totalPromesJp} JP</td>
                <td colspan="2">${promesHariEfektif} Hari Efektif</td>
              </tr>
            </tbody>
          </table>
        `,
      };
    }

    return {
      title: kktpJudul || 'Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)',
      subtitle: `${subtitle} · Pendekatan: ${kktpPendekatan}`,
      periodLabel: annualPeriodLabel,
      html: `
        ${buildIdentityTable([
          ['Pendekatan & Ambang Batas', `${kktpPendekatan} · KKM Referensi: ${kktpKkm}`],
        ])}
        <h2>Matriks Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)</h2>
        <table style="font-size: 9pt;">
          <thead>
            <tr>
              <th style="width:7%">Kode</th>
              <th style="width:19%">Tujuan Pembelajaran</th>
              <th style="width:19%">Indikator &amp; Bukti Asesmen</th>
              <th style="width:19%">Deskripsi Kriteria</th>
              <th style="width:9%">Belum Muncul</th>
              <th style="width:9%">Mulai Muncul</th>
              <th style="width:9%">Cakap</th>
              <th style="width:9%">Mahir</th>
            </tr>
          </thead>
          <tbody>
            ${kktpRows
              .map(
                (r) =>
                  `<tr><td><strong>${escapeHtml(r.kode_tp)}</strong></td><td>${escapeHtml(r.tujuan_pembelajaran)}</td><td><strong>Indikator:</strong> ${escapeHtml(r.indikator_ketercapaian)}<br/><strong>Bukti:</strong> ${escapeHtml(r.bukti_asesmen)}</td><td>${escapeHtml(r.deskripsi_kriteria)}</td><td>${escapeHtml(r.kategori_belum_muncul)}</td><td>${escapeHtml(r.kategori_mulai_muncul)}</td><td>${escapeHtml(r.kategori_cakap)}</td><td>${escapeHtml(r.kategori_mahir)}</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
      `,
    };
  }, [activeTab, protaJudul, protaRows, protaJpGanjil, protaJpGenap, promesJudul, promesSemester, promesHariEfektif, promesRows, kktpJudul, kktpPendekatan, kktpKkm, kktpRows, subjects, classes, madrasahs, teachers, years, draftContext]);

  const filteredList = useMemo(() => {
    const q = searchTerm.toLowerCase();
    if (activeTab === 'program-prota') return protaList.filter((i) => i.judul.toLowerCase().includes(q));
    if (activeTab === 'program-promes') return promesList.filter((i) => i.judul.toLowerCase().includes(q));
    return kktpList.filter((i) => i.judul.toLowerCase().includes(q));
  }, [activeTab, protaList, promesList, kktpList, searchTerm]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Program Pembelajaran MI
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola Kalender Pendidikan, Rincian Pekan Efektif (RPE), Program Tahunan (PROTA), Program Semester (PROMES), dan KKTP.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 gap-1">
          {[
            { key: 'program-kaldik' as const, label: 'Kalender Pendidikan', icon: Calendar },
            { key: 'program-rpe' as const, label: 'RPE', icon: CalendarClock },
            { key: 'program-prota' as const, label: 'PROTA', icon: CalendarRange },
            { key: 'program-promes' as const, label: 'PROMES', icon: CalendarCheck },
            { key: 'program-kktp' as const, label: 'KKTP', icon: CheckSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => onNavigate(tab.key)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active ? 'bg-[#0f764a] text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <LearningContextPanel
        compactByDefault
        mode={
          activeTab === 'program-kaldik'
            ? 'kalender-pendidikan'
            : activeTab === 'program-rpe'
            ? 'rpe'
            : activeTab === 'program-prota'
            ? 'prota'
            : activeTab === 'program-promes'
            ? 'promes'
            : 'kktp'
        }
        linkedSourceLabel={
          activeTab === 'program-kaldik' || activeTab === 'program-rpe'
            ? calendarRpeLinkedLabel
            : activeTab === 'program-prota'
            ? protaAtpId
              ? `Tersambung ke ATP Induk: ${atpList.find((a) => a.id === protaAtpId)?.judul || 'ATP Terpilih'}`
              : undefined
            : activeTab === 'program-promes'
            ? promesProtaId
              ? `Tersambung ke PROTA: ${protaList.find((p) => p.id === promesProtaId)?.judul || 'PROTA Terpilih'}${
                  promesRpeId ? ` + RPE: ${rpeList.find((r) => r.id === promesRpeId)?.judul || 'RPE'}` : ''
                } (Semester ${promesSemester})`
              : promesAtpId
              ? `Tersambung ke ATP: ${atpList.find((a) => a.id === promesAtpId)?.judul || 'ATP Terpilih'}${
                  promesRpeId ? ` + RPE: ${rpeList.find((r) => r.id === promesRpeId)?.judul || 'RPE'}` : ''
                } (Semester ${promesSemester})`
              : promesRpeId
              ? `Tersambung ke RPE: ${rpeList.find((r) => r.id === promesRpeId)?.judul || 'RPE Terpilih'} (Semester ${promesSemester})`
              : undefined
            : kktpTpId
            ? `Tersambung ke TP Induk: ${tpList.find((t) => t.id === kktpTpId)?.judul || 'TP Terpilih'}`
            : undefined
        }
      />

      {/* ---------------- KALENDER PENDIDIKAN & RPE ---------------- */}
      {(activeTab === 'program-kaldik' || activeTab === 'program-rpe') && (
        <CalendarRpePanels
          activeTab={activeTab}
          kaldikList={kaldikList}
          rpeList={rpeList}
          loadingList={loadingList}
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          onReload={loadAll}
          onNavigate={onNavigate}
          onLinkedSourceLabelChange={setCalendarRpeLinkedLabel}
        />
      )}

      {/* ---------------- PROTA ---------------- */}
      {activeTab === 'program-prota' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={protaUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGeneratePROTA}
              onAcknowledgeSync={() => handleSavePROTA(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarRange className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generator Program Tahunan (PROTA)</h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingProtaId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingProtaId(undefined);
                        setProtaDocId(null);
                        setProtaJudul('');
                        setProtaRows([]);
                        setProtaUpstream(null);
                      }}
                      icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGeneratePROTA} icon={<Sparkles className="h-4 w-4" />}>
                    Susun PROTA dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Sumber Alur Tujuan Pembelajaran (ATP)"
                  value={protaAtpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setProtaAtpId(id);
                    const atp = atpList.find((a) => a.id === id);
                    if (atp) {
                      setDraftContext((prev) => ({
                        ...prev,
                        tujuan_pembelajaran: atp.items
                          .map((i) => `[${i.kode_tp}] (${i.semester}, ${i.alokasi_jp} JP) ${i.tujuan}`)
                          .join('\n'),
                      }));
                    }
                  }}
                  placeholder="Pilih ATP tersimpan (opsional)..."
                  options={atpList.map((a) => ({ value: a.id, label: `${a.judul} (${a.total_jp} JP)` }))}
                />
                <Input
                  label="Judul PROTA"
                  placeholder="Misal: Program Tahunan Fikih Kelas 4"
                  value={protaJudul}
                  onChange={(e) => setProtaJudul(e.target.value)}
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                {protaAtpId ? (
                  <span>
                    Kesinambungan aktif: <strong className="text-[#0f764a] dark:text-emerald-400">ATP &rarr; PROTA</strong> (
                    {atpList.find((a) => a.id === protaAtpId)?.judul || 'ATP Terpilih'})
                  </span>
                ) : (
                  <span>
                    Belum terhubung ke ATP tersimpan. Pilih ATP sumber di atas agar distribusi topik &amp; JP selaras.
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Semester Ganjil</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{protaJpGanjil} JP</p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Semester Genap</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">{protaJpGenap} JP</p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Total JP Tahunan</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">{protaJpGanjil + protaJpGenap} JP</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Tabel Program Tahunan ({protaRows.length} baris)</h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setProtaRows((prev) => [
                        ...prev,
                        {
                          semester: 'Ganjil',
                          no: prev.length + 1,
                          materi_pokok: '',
                          tujuan_pembelajaran: '',
                          alokasi_jp: 4,
                          keterangan: '',
                        },
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Baris
                  </Button>
                </div>

                {protaRows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih ATP acuan atau langsung klik &ldquo;Susun PROTA dengan AI&rdquo;.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="p-2.5 text-left w-28">Semester</th>
                          <th className="p-2.5 text-left">Materi Pokok</th>
                          <th className="p-2.5 text-left">Tujuan Pembelajaran</th>
                          <th className="p-2.5 text-left w-20">JP</th>
                          <th className="p-2.5 text-left">Keterangan</th>
                          <th className="p-2.5 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {protaRows.map((row, idx) => (
                          <tr key={idx} className="align-top">
                            <td className="p-2">
                              <select
                                value={row.semester}
                                onChange={(e) =>
                                  setProtaRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, semester: e.target.value as SemesterType } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs bg-white dark:bg-slate-900"
                              >
                                <option value="Ganjil">Ganjil</option>
                                <option value="Genap">Genap</option>
                              </select>
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.materi_pokok}
                                onChange={(e) =>
                                  setProtaRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, materi_pokok: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <textarea
                                rows={2}
                                value={row.tujuan_pembelajaran}
                                onChange={(e) =>
                                  setProtaRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, tujuan_pembelajaran: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                max={200}
                                value={row.alokasi_jp}
                                onChange={(e) =>
                                  setProtaRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, alokasi_jp: Math.max(0, Number(e.target.value) || 0) } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.keterangan}
                                onChange={(e) =>
                                  setProtaRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, keterangan: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <button
                                type="button"
                                onClick={() => setProtaRows((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {protaRows.length > 0 && (
              <AiRevisionBar
                status={protaStatus}
                onStatusChange={setProtaStatus}
                onSave={() => handleSavePROTA(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingProtaId)}
                onDelete={() => editingProtaId && setDeleteTarget({ kind: 'PROTA', id: editingProtaId, judul: protaJudul })}
                saveLabel={editingProtaId ? 'Perbarui PROTA' : 'Simpan PROTA'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">PROTA Tersimpan ({protaList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari PROTA..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<CalendarRange className="h-5 w-5" />} title="Belum ada PROTA tersimpan" description="Susun PROTA tahunan lalu simpan ke arsip." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as AnnualProgram[]).map((p) => {
                  const parentAtp = p.atp_id ? atpList.find((a) => a.id === p.atp_id) : undefined;
                  const parentChanged =
                    parentAtp &&
                    (!p.source_updated_at ||
                      new Date(parentAtp.updatedAt).getTime() >
                        new Date(p.source_updated_at).getTime() + 1000);
                  return (
                    <li key={p.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => loadProtaIntoEditor(p)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingProtaId === p.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {p.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {p.rows.length} topik · {p.total_jp_tahunan} JP · {p.status}
                        </p>
                        <p className={`text-[11px] mt-0.5 ${parentChanged ? 'font-semibold text-amber-700 dark:text-amber-400' : parentAtp ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'}`}>
                          {parentChanged
                            ? `Induk ATP diperbarui (${parentAtp.judul})`
                            : parentAtp
                            ? `Selaras dengan ATP: ${parentAtp.judul}`
                            : 'Belum terhubung ke ATP induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(p.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'PROTA', id: p.id, judul: p.judul })}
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

      {/* ---------------- PROMES ---------------- */}
      {activeTab === 'program-promes' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={promesUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGeneratePROMES}
              onAcknowledgeSync={() => handleSavePROMES(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarCheck className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generator Program Semester (PROMES)</h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingPromesId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingPromesId(undefined);
                        setPromesDocId(null);
                        setPromesJudul('');
                        setPromesRows([]);
                        setPromesUpstream(null);
                      }}
                      icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGeneratePROMES} icon={<Sparkles className="h-4 w-4" />}>
                    Susun PROMES dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <Select
                  label="Sumber PROTA"
                  value={promesProtaId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPromesProtaId(id);
                    const p = protaList.find((x) => x.id === id);
                    if (p?.atp_id) setPromesAtpId(p.atp_id);
                    if (p) {
                      const semRows = p.rows.filter((r) => r.semester === promesSemester);
                      if (semRows.length > 0) {
                        setDraftContext((prev) => ({
                          ...prev,
                          tujuan_pembelajaran: semRows
                            .map((r) => `${r.materi_pokok}: ${r.tujuan_pembelajaran}`)
                            .join('\n'),
                        }));
                      }
                    }
                  }}
                  placeholder="Pilih PROTA..."
                  options={protaList.map((p) => ({ value: p.id, label: p.judul }))}
                />
                <Select
                  label="Sumber ATP (Opsional)"
                  value={promesAtpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPromesAtpId(id);
                    const a = atpList.find((x) => x.id === id);
                    if (a && !promesProtaId) {
                      const semItems = a.items.filter((i) => i.semester === promesSemester);
                      if (semItems.length > 0) {
                        setDraftContext((prev) => ({
                          ...prev,
                          tujuan_pembelajaran: semItems
                            .map((i) => `${i.kode_tp}: ${i.tujuan}`)
                            .join('\n'),
                        }));
                      }
                    }
                  }}
                  placeholder="Pilih ATP..."
                  options={atpList.map((a) => ({ value: a.id, label: a.judul }))}
                />
                <Select
                  label="Sumber RPE (Opsional)"
                  value={promesRpeId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setPromesRpeId(id);
                    const rpe = rpeList.find((x) => x.id === id);
                    if (rpe) {
                      const derivedDays =
                        rpe.semester === '1 Tahun'
                          ? Math.round((rpe.hari_efektif || 192) / 2)
                          : rpe.hari_efektif || 96;
                      setPromesHariEfektif(Math.max(10, Math.min(200, derivedDays)));
                    }
                  }}
                  placeholder="Pilih RPE untuk sinkron hari & pekan efektif..."
                  options={rpeList.map((r) => ({
                    value: r.id,
                    label: `${r.judul} (${r.pekan_efektif} pekan · ${r.hari_efektif} hari)`,
                  }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Semester"
                  value={promesSemester}
                  onChange={(e) => {
                    const nextSem = e.target.value as SemesterType;
                    setPromesSemester(nextSem);
                    setDraftContext((prev) => ({ ...prev, semester: nextSem }));
                  }}
                  options={[
                    { value: 'Ganjil', label: 'Semester Ganjil' },
                    { value: 'Genap', label: 'Semester Genap' },
                  ]}
                />
                <Input
                  label="Hari Efektif Semester"
                  type="number"
                  min={10}
                  max={200}
                  value={promesHariEfektif}
                  onChange={(e) => setPromesHariEfektif(Number(e.target.value) || 96)}
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                {promesProtaId || promesAtpId || promesRpeId ? (
                  <span>
                    Kesinambungan aktif:{' '}
                    <strong className="text-[#0f764a] dark:text-emerald-400">
                      {[
                        promesRpeId ? 'RPE' : null,
                        promesAtpId ? 'ATP' : null,
                        promesProtaId ? 'PROTA' : null,
                        'PROMES',
                      ]
                        .filter(Boolean)
                        .join(' → ')}
                    </strong>{' '}
                    (
                    {[
                      promesProtaId
                        ? protaList.find((p) => p.id === promesProtaId)?.judul || 'PROTA'
                        : null,
                      promesRpeId
                        ? rpeList.find((r) => r.id === promesRpeId)?.judul || 'RPE'
                        : null,
                      !promesProtaId && promesAtpId
                        ? atpList.find((a) => a.id === promesAtpId)?.judul || 'ATP'
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    )
                  </span>
                ) : (
                  <span>
                    Belum terhubung ke PROTA/ATP/RPE tersimpan. Pilih sumber acuan di atas agar jadwal semester selaras.
                  </span>
                )}
              </div>

              <Input
                label="Judul PROMES"
                placeholder="Misal: Program Semester Ganjil Fikih Kelas 4"
                value={promesJudul}
                onChange={(e) => setPromesJudul(e.target.value)}
              />

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Matriks Bulan &amp; Minggu Efektif · Total{' '}
                    <span className="text-[#0f764a] dark:text-emerald-400 tabular-nums">
                      {promesRows.reduce((a, b) => a + (Number(b.alokasi_jp) || 0), 0)} JP
                    </span>
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setPromesRows((prev) => [
                        ...prev,
                        {
                          no: prev.length + 1,
                          materi_pokok: '',
                          tujuan_pembelajaran: '',
                          alokasi_jp: 4,
                          bulan: promesSemester === 'Ganjil' ? 'Juli' : 'Januari',
                          minggu_efektif: 'Minggu 1–2',
                        },
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Baris
                  </Button>
                </div>

                {promesRows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih PROTA/ATP, tentukan hari efektif, lalu klik &ldquo;Susun PROMES dengan AI&rdquo;.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="p-2.5 text-left">Materi Pokok</th>
                          <th className="p-2.5 text-left">Tujuan Pembelajaran</th>
                          <th className="p-2.5 text-left w-20">JP</th>
                          <th className="p-2.5 text-left w-28">Bulan</th>
                          <th className="p-2.5 text-left w-32">Minggu Efektif</th>
                          <th className="p-2.5 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {promesRows.map((row, idx) => (
                          <tr key={idx} className="align-top">
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.materi_pokok}
                                onChange={(e) =>
                                  setPromesRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, materi_pokok: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <textarea
                                rows={2}
                                value={row.tujuan_pembelajaran}
                                onChange={(e) =>
                                  setPromesRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, tujuan_pembelajaran: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                max={200}
                                value={row.alokasi_jp}
                                onChange={(e) =>
                                  setPromesRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, alokasi_jp: Math.max(0, Number(e.target.value) || 0) } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.bulan}
                                onChange={(e) =>
                                  setPromesRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, bulan: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.minggu_efektif}
                                onChange={(e) =>
                                  setPromesRows((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, minggu_efektif: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <button
                                type="button"
                                onClick={() => setPromesRows((prev) => prev.filter((_, i) => i !== idx))}
                                className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {promesRows.length > 0 && (
              <AiRevisionBar
                status={promesStatus}
                onStatusChange={setPromesStatus}
                onSave={() => handleSavePROMES(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingPromesId)}
                onDelete={() => editingPromesId && setDeleteTarget({ kind: 'PROMES', id: editingPromesId, judul: promesJudul })}
                saveLabel={editingPromesId ? 'Perbarui PROMES' : 'Simpan PROMES'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">PROMES Tersimpan ({promesList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari PROMES..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="Belum ada PROMES tersimpan" description="Susun PROMES bulanan lalu simpan ke arsip." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as SemesterProgram[]).map((p) => {
                  const parentProta = p.prota_id ? protaList.find((x) => x.id === p.prota_id) : undefined;
                  const parentAtp = p.atp_id ? atpList.find((a) => a.id === p.atp_id) : undefined;
                  const primaryParent = parentProta ?? parentAtp;
                  const parentChanged =
                    primaryParent &&
                    (!p.source_updated_at ||
                      new Date(primaryParent.updatedAt).getTime() >
                        new Date(p.source_updated_at).getTime() + 1000);
                  return (
                    <li key={p.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => loadPromesIntoEditor(p)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingPromesId === p.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {p.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Smt {p.semester} · {p.hari_efektif} hari · {p.total_jp} JP
                        </p>
                        <p className={`text-[11px] mt-0.5 ${parentChanged ? 'font-semibold text-amber-700 dark:text-amber-400' : primaryParent ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'}`}>
                          {parentChanged
                            ? `Induk diperbarui (${primaryParent.judul})`
                            : parentProta
                            ? `Selaras dengan PROTA: ${parentProta.judul}`
                            : parentAtp
                            ? `Selaras dengan ATP: ${parentAtp.judul}`
                            : 'Belum terhubung ke PROTA/ATP induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(p.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'PROMES', id: p.id, judul: p.judul })}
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

      {/* ---------------- KKTP ---------------- */}
      {activeTab === 'program-kktp' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={kktpUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGenerateKKTP}
              onAcknowledgeSync={() => handleSaveKKTP(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckSquare className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Generator Kriteria Ketercapaian (KKTP)</h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingKktpId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingKktpId(undefined);
                        setKktpDocId(null);
                        setKktpJudul('');
                        setKktpRows([]);
                        setKktpUpstream(null);
                      }}
                      icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                      Buat Baru
                    </Button>
                  )}
                  <Button loading={generating} onClick={handleGenerateKKTP} icon={<Sparkles className="h-4 w-4" />}>
                    Susun KKTP dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Sumber Tujuan Pembelajaran (TP)"
                  value={kktpTpId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setKktpTpId(id);
                    const tp = tpList.find((t) => t.id === id);
                    if (tp) {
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
                  placeholder="Pilih TP tersimpan..."
                  options={tpList.map((t) => ({ value: t.id, label: `${t.judul} (${t.items.length} TP)` }))}
                />
                <Select
                  label="Pendekatan KKTP"
                  value={kktpPendekatan}
                  onChange={(e) =>
                    setKktpPendekatan(e.target.value as 'Deskripsi Kriteria' | 'Rubrik' | 'Interval Nilai')
                  }
                  options={[
                    { value: 'Deskripsi Kriteria', label: 'Deskripsi Kriteria' },
                    { value: 'Rubrik', label: 'Rubrik Ketercapaian' },
                    { value: 'Interval Nilai', label: 'Interval Nilai' },
                  ]}
                />
                <Input
                  label="Ambang / KKM Referensi"
                  type="number"
                  min={50}
                  max={100}
                  value={kktpKkm}
                  onChange={(e) => setKktpKkm(Number(e.target.value) || 75)}
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 px-3.5 py-2 text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
                {kktpTpId ? (
                  <span>
                    Kesinambungan aktif: <strong className="text-[#0f764a] dark:text-emerald-400">TP &rarr; KKTP</strong> (
                    {tpList.find((t) => t.id === kktpTpId)?.judul || 'TP Terpilih'})
                  </span>
                ) : (
                  <span>
                    Belum terhubung ke dokumen TP tersimpan. Pilih TP induk di atas agar setiap kode TP diturunkan menjadi kriteria ketercapaian.
                  </span>
                )}
              </div>

              <Input
                label="Judul Dokumen KKTP"
                placeholder="Misal: KKTP Fikih Kelas 4 Semester Ganjil"
                value={kktpJudul}
                onChange={(e) => setKktpJudul(e.target.value)}
              />

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Kriteria &amp; Deskripsi Capaian per TP ({kktpRows.length})
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setKktpRows((prev) => [
                        ...prev,
                        {
                          kode_tp: `TP-${prev.length + 1}`,
                          tujuan_pembelajaran: '',
                          indikator_ketercapaian: '',
                          bukti_asesmen: '',
                          deskripsi_kriteria: '',
                          kategori_belum_muncul: 'Belum mampu menyelesaikan tugas secara mandiri',
                          kategori_mulai_muncul: 'Mampu dengan bimbingan guru',
                          kategori_cakap: 'Mampu menyelesaikan dengan tepat dan mandiri',
                          kategori_mahir: 'Mampu menjelaskan kembali serta memberi contoh baru',
                        },
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Kriteria
                  </Button>
                </div>

                {kktpRows.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih TP induk dan pendekatan KKTP, lalu klik &ldquo;Susun KKTP dengan AI&rdquo;.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {kktpRows.map((row, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="w-32">
                            <Input
                              label="Kode TP"
                              value={row.kode_tp}
                              onChange={(e) =>
                                setKktpRows((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, kode_tp: e.target.value } : r))
                                )
                              }
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setKktpRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-2 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <Textarea
                          label="Tujuan Pembelajaran"
                          rows={2}
                          value={row.tujuan_pembelajaran}
                          onChange={(e) =>
                            setKktpRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, tujuan_pembelajaran: e.target.value } : r))
                            )
                          }
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <Textarea
                            label="Indikator Ketercapaian"
                            rows={2}
                            value={row.indikator_ketercapaian}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, indikator_ketercapaian: e.target.value } : r
                                )
                              )
                            }
                          />
                          <Textarea
                            label="Bukti Asesmen"
                            rows={2}
                            value={row.bukti_asesmen}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, bukti_asesmen: e.target.value } : r))
                              )
                            }
                          />
                        </div>

                        <Textarea
                          label="Deskripsi Kriteria Ketercapaian"
                          rows={2}
                          value={row.deskripsi_kriteria}
                          onChange={(e) =>
                            setKktpRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, deskripsi_kriteria: e.target.value } : r))
                            )
                          }
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <Textarea
                            label="Belum Muncul"
                            rows={2}
                            value={row.kategori_belum_muncul}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, kategori_belum_muncul: e.target.value } : r
                                )
                              )
                            }
                          />
                          <Textarea
                            label="Mulai Muncul"
                            rows={2}
                            value={row.kategori_mulai_muncul}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, kategori_mulai_muncul: e.target.value } : r
                                )
                              )
                            }
                          />
                          <Textarea
                            label="Cakap"
                            rows={2}
                            value={row.kategori_cakap}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, kategori_cakap: e.target.value } : r))
                              )
                            }
                          />
                          <Textarea
                            label="Mahir"
                            rows={2}
                            value={row.kategori_mahir}
                            onChange={(e) =>
                              setKktpRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, kategori_mahir: e.target.value } : r))
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {kktpRows.length > 0 && (
              <AiRevisionBar
                status={kktpStatus}
                onStatusChange={setKktpStatus}
                onSave={() => handleSaveKKTP(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingKktpId)}
                onDelete={() => editingKktpId && setDeleteTarget({ kind: 'KKTP', id: editingKktpId, judul: kktpJudul })}
                saveLabel={editingKktpId ? 'Perbarui KKTP' : 'Simpan KKTP'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">KKTP Tersimpan ({kktpList.length})</h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari KKTP..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredList.length === 0 ? (
              <EmptyState icon={<CheckSquare className="h-5 w-5" />} title="Belum ada KKTP tersimpan" description="Susun KKTP berdasarkan TP lalu simpan ke arsip." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {(filteredList as LearningCriterion[]).map((k) => {
                  const parentTp = k.tp_id ? tpList.find((t) => t.id === k.tp_id) : undefined;
                  const parentChanged =
                    parentTp &&
                    (!k.source_updated_at ||
                      new Date(parentTp.updatedAt).getTime() >
                        new Date(k.source_updated_at).getTime() + 1000);
                  return (
                    <li key={k.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => loadKktpIntoEditor(k)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${editingKktpId === k.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {k.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {k.pendekatan} · {k.rows.length} kriteria · {k.status}
                        </p>
                        <p className={`text-[11px] mt-0.5 ${parentChanged ? 'font-semibold text-amber-700 dark:text-amber-400' : parentTp ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-400'}`}>
                          {parentChanged
                            ? `Induk TP diperbarui (${parentTp.judul})`
                            : parentTp
                            ? `Selaras dengan TP: ${parentTp.judul}`
                            : 'Belum terhubung ke TP induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">{formatDateTimeId(k.updatedAt)}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'KKTP', id: k.id, judul: k.judul })}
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

      {activeTab !== 'program-kaldik' && activeTab !== 'program-rpe' && (
        <PrintPreviewModal
          open={printOpen}
          onClose={() => setPrintOpen(false)}
          title={printPayload.title}
          subtitle={printPayload.subtitle}
          periodLabel={printPayload.periodLabel}
          htmlBody={printPayload.html}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Hapus ${deleteTarget?.kind || 'Dokumen'}?`}
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />
    </div>
  );
}
