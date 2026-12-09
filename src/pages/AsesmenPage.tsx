import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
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
  Assessment,
  AssessmentGridRow,
  DocumentStatus,
  LearningObjective,
  TeachingModule,
} from '../types/database';
import { buildModuleUpstreamSummary, resolveCurriculumProfile } from '../utils/curriculumProfiles';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

type AssessmentTab = 'soal' | 'kartu' | 'kisi' | 'rubrik' | 'analisis';

interface EditableQuestion {
  nomor_soal: number;
  bentuk_soal: string;
  level_kognitif: string;
  indikator_soal: string;
  tujuan_pembelajaran: string;
  pertanyaan: string;
  opsi_jawaban: string[];
  pasangan_menjodohkan: Array<{ kiri: string; kanan: string }>;
  kunci_jawaban: string;
  pembahasan: string;
  skor_maksimal: number;
}

const QUESTION_TYPES = [
  'Pilihan Ganda',
  'Pilihan Ganda Kompleks',
  'Benar / Salah',
  'Menjodohkan',
  'Isian Singkat',
  'Uraian',
  'HOTS',
];

export function AsesmenPage() {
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
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [modules, setModules] = useState<TeachingModule[]>([]);
  const [tpList, setTpList] = useState<LearningObjective[]>([]);
  const [searchTerm, setSearchTerm] = useState('');

  // Config inputs
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docId, setDocId] = useState<string | null>(null);
  const [versionNum, setVersionNum] = useState(1);
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [sourceModuleId, setSourceModuleId] = useState('');
  const [sourceTpId, setSourceTpId] = useState('');
  const [jenisAsesmen, setJenisAsesmen] = useState<'Diagnostik' | 'Formatif' | 'Sumatif'>('Formatif');
  const [jumlahSoal, setJumlahSoal] = useState(10);
  const [selectedShapes, setSelectedShapes] = useState<string[]>(['Pilihan Ganda', 'Isian Singkat', 'Uraian']);
  const [tingkatKesulitan, setTingkatKesulitan] = useState('Campuran (C1–C5)');
  const [indikatorFokus, setIndikatorFokus] = useState('');
  const [upstream, setUpstream] = useState<UpstreamStatusInfo | null>(null);

  // Content state
  const [judul, setJudul] = useState('');
  const [materiPokok, setMateriPokok] = useState('');
  const [kisiKisi, setKisiKisi] = useState<AssessmentGridRow[]>([]);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [rubrikPenilaian, setRubrikPenilaian] = useState('');
  const [pedomanPenskoran, setPedomanPenskoran] = useState('');
  const [analisisHasil, setAnalisisHasil] = useState('');

  const [activeTab, setActiveTab] = useState<AssessmentTab>('soal');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [printTeacherMode, setPrintTeacherMode] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Assessment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const [asms, mods, tps] = await Promise.all([
        curriculumDataService.listAssessments(user.uid),
        curriculumDataService.listModules(user.uid),
        curriculumDataService.listTP(user.uid),
      ]);
      setAssessments(asms);
      setModules(mods);
      setTpList(tps);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal memuat asesmen', description: extractErrorMessage(err) });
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
        if (mod.tp_id) setSourceTpId((prev) => prev || mod.tp_id || '');
        if (!materiPokok.trim()) {
          const firstTopic = mod.kegiatan_pembelajaran?.[0]?.topik?.trim();
          setMateriPokok(firstTopic || mod.judul || '');
        }
      }
    }
  }, [editingId, sourceModuleId, syncedModuleId, modules, materiPokok, applyModuleToContext]);

  useEffect(() => {
    if (!editingId && !materiPokok.trim() && draftContext.materi_pokok?.trim()) {
      setMateriPokok(draftContext.materi_pokok);
    }
  }, [editingId, materiPokok, draftContext.materi_pokok]);

  const handleSelectSourceModule = (modId: string) => {
    setSourceModuleId(modId);
    if (!modId) return;
    setSyncedModuleId(modId);
    const mod = modules.find((m) => m.id === modId);
    if (mod) {
      applyModuleToContext(mod);
      if (mod.tp_id) setSourceTpId(mod.tp_id);
      const firstTopic = mod.kegiatan_pembelajaran?.[0]?.topik?.trim();
      if (!materiPokok.trim()) {
        setMateriPokok(firstTopic || mod.judul || '');
      }
    }
  };

  const buildUpstreamText = useCallback(() => {
    const parts: string[] = [];
    const tp = tpList.find((t) => t.id === sourceTpId);
    if (selectedModule) {
      parts.push(buildModuleUpstreamSummary(selectedModule, 'asesmen', { jenisAsesmen }));
    }
    if (tp) {
      parts.push(
        `TP Acuan Tambahan (${tp.judul}):\n${(tp.items || [])
          .map((i) => `- [${i.kode_tp}] ${i.tujuan} | Indikator: ${i.indikator}`)
          .join('\n')}`
      );
    }
    return parts.join('\n\n') || undefined;
  }, [selectedModule, tpList, sourceTpId, jenisAsesmen]);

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
        materiPokok.trim() ||
        (moduleTopics.length > 0 ? moduleTopics.slice(0, 4).join('; ') : base.materi || selectedModule.judul),
    };
  }, [buildPromptContext, buildUpstreamText, selectedModule, materiPokok]);

  const loadAssessmentIntoEditor = async (a: Assessment) => {
    if (!user) return;
    setEditingId(a.id);
    setDocId(a.document_id);
    setVersionNum(a.version_number);
    setStatus(a.status);
    setSourceModuleId(a.module_id || '');
    setSourceTpId(a.tp_id || '');
    setJenisAsesmen(a.jenis_asesmen);
    setJumlahSoal(a.jumlah_soal);
    setTingkatKesulitan(a.tingkat_kesulitan || 'Campuran (C1–C5)');
    setJudul(a.judul);
    setMateriPokok(a.materi_pokok || '');
    if (a.materi_pokok) {
      setDraftContext((prev) => ({ ...prev, materi_pokok: a.materi_pokok || prev.materi_pokok }));
    }
    setKisiKisi(Array.isArray(a.kisi_kisi) ? a.kisi_kisi : []);
    setRubrikPenilaian(a.rubrik_penilaian || '');
    setPedomanPenskoran(a.pedoman_penskoran || '');
    setAnalisisHasil(a.analisis_hasil || '');

    try {
      const qs = await curriculumDataService.listAssessmentQuestions(user.uid, a.id);
      setQuestions(
        qs.map((q) => ({
          nomor_soal: q.nomor_soal,
          bentuk_soal: q.bentuk_soal,
          level_kognitif: q.level_kognitif || 'C2',
          indikator_soal: q.indikator_soal || '',
          tujuan_pembelajaran: q.tujuan_pembelajaran || '',
          pertanyaan: q.pertanyaan,
          opsi_jawaban: Array.isArray(q.opsi_jawaban) ? q.opsi_jawaban : [],
          pasangan_menjodohkan: Array.isArray(q.pasangan_menjodohkan) ? q.pasangan_menjodohkan : [],
          kunci_jawaban: q.kunci_jawaban,
          pembahasan: q.pembahasan || '',
          skor_maksimal: q.skor_maksimal,
        }))
      );
    } catch (err) {
      setQuestions([]);
      showToast({
        variant: 'error',
        title: 'Gagal memuat butir soal asesmen',
        description: extractErrorMessage(err),
      });
    }

    setUpstream(null);
    if (a.source_doc_id) {
      try {
        const col = a.module_id ? 'teaching_modules' : 'learning_objectives';
        const label = a.module_id ? 'Modul Ajar' : 'TP';
        setUpstream(
          await checkUpstreamStatus({
            userId: user.uid,
            sourceCollection: col,
            sourceId: a.source_doc_id,
            recordedSourceUpdatedAt: a.source_updated_at,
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
    setJudul('');
    setMateriPokok('');
    setKisiKisi([]);
    setQuestions([]);
    setRubrikPenilaian('');
    setPedomanPenskoran('');
    setAnalisisHasil('');
    setUpstream(null);
  };

  const toggleShape = (shape: string) => {
    setSelectedShapes((prev) =>
      prev.includes(shape) ? (prev.length > 1 ? prev.filter((s) => s !== shape) : prev) : [...prev, shape]
    );
  };

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const res = await aiService.generateAssessment<{
        judul: string;
        materi_pokok: string;
        kisi_kisi: AssessmentGridRow[];
        questions: EditableQuestion[];
        rubrik_penilaian: string;
        pedoman_penskoran: string;
        analisis_hasil: string;
      }>({
        userId: user.uid,
        context: buildSyncedPromptContext(),
        jenisAsesmen,
        jumlahSoal,
        bentukSoal: selectedShapes,
        tingkatKesulitan,
        indikatorFokus: indikatorFokus || undefined,
        depth,
        modelName,
      });
      const qs = Array.isArray(res.data.questions) ? res.data.questions : [];
      setJudul(res.data.judul ?? '');
      setMateriPokok(res.data.materi_pokok ?? '');
      setKisiKisi(Array.isArray(res.data.kisi_kisi) ? res.data.kisi_kisi : []);
      setQuestions(qs);
      setRubrikPenilaian(res.data.rubrik_penilaian ?? '');
      setPedomanPenskoran(res.data.pedoman_penskoran ?? '');
      setAnalisisHasil(res.data.analisis_hasil ?? '');
      showToast({
        variant: 'success',
        title: `Asesmen ${jenisAsesmen} berhasil disusun`,
        description: `${qs.length} soal, kisi-kisi, kartu soal, kunci jawaban, dan rubrik siap ditinjau.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyusun asesmen', description: extractErrorMessage(err) });
    } finally {
      setGenerating(false);
    }
  };

  // Answer key & field validation
  const answerValidationErrors = useMemo(() => {
    const issues: string[] = [];
    questions.forEach((q) => {
      if ((q.bentuk_soal ?? '').trim().length < 2) {
        issues.push(`Soal #${q.nomor_soal}: Bentuk soal minimal 2 karakter.`);
      }
      if ((q.pertanyaan ?? '').trim().length < 2) {
        issues.push(`Soal #${q.nomor_soal}: Pertanyaan soal minimal 2 karakter.`);
      }
      if (!(q.kunci_jawaban ?? '').trim()) {
        issues.push(`Soal #${q.nomor_soal} belum memiliki kunci jawaban.`);
      }
      if (
        (q.bentuk_soal ?? '').toLowerCase().includes('pilihan ganda') &&
        (Array.isArray(q.opsi_jawaban) ? q.opsi_jawaban.length : 0) < 3
      ) {
        issues.push(`Soal PG #${q.nomor_soal} memiliki kurang dari 3 opsi jawaban.`);
      }
    });
    return issues;
  }, [questions]);

  const handleSave = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (judul.trim().length < 3 || questions.length === 0) {
      showToast({ variant: 'error', title: 'Judul minimal 3 karakter dan minimal 1 soal wajib diisi.' });
      return;
    }
    if (answerValidationErrors.length > 0) {
      showToast({
        variant: 'error',
        title: 'Validasi kunci jawaban gagal',
        description: answerValidationErrors[0],
      });
      return;
    }
    setSaving(true);
    try {
      const parentModule = modules.find((m) => m.id === sourceModuleId);
      const parentTp = tpList.find((t) => t.id === sourceTpId);
      const sourceLink = parentModule
        ? {
            collection: 'teaching_modules',
            id: parentModule.id,
            title: parentModule.judul,
            type: 'Modul Ajar',
            updatedAt: parentModule.updatedAt,
          }
        : parentTp
        ? {
            collection: 'learning_objectives',
            id: parentTp.id,
            title: parentTp.judul,
            type: 'TP',
            updatedAt: parentTp.updatedAt,
          }
        : undefined;

      const { assessment } = await curriculumDataService.saveAssessment(
        user.uid,
        {
          document_id: docId,
          learning_context_id: selectedContextId || null,
          module_id: sourceModuleId || null,
          tp_id: sourceTpId || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          semester: draftContext.semester ?? null,
          judul,
          jenis_asesmen: jenisAsesmen,
          materi_pokok: materiPokok || null,
          jumlah_soal: questions.length,
          tingkat_kesulitan: tingkatKesulitan || null,
          kisi_kisi: kisiKisi,
          rubrik_penilaian: rubrikPenilaian,
          pedoman_penskoran: pedomanPenskoran,
          analisis_hasil: analisisHasil,
          status,
          source_doc_id: sourceLink?.id ?? null,
          source_updated_at: sourceLink?.updatedAt ?? null,
          version_number: versionNum,
        },
        questions.map((q, idx) => ({ ...q, nomor_soal: idx + 1 })),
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

      await loadAssessmentIntoEditor(assessment);
      await loadAll();
      showToast({
        variant: 'success',
        title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'Asesmen & butir soal tersimpan',
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan asesmen', description: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await curriculumDataService.removeAssessment(user.uid, deleteTarget.id);
      if (editingId === deleteTarget.id) resetEditor();
      await loadAll();
      showToast({ variant: 'success', title: 'Asesmen dihapus' });
      setDeleteTarget(null);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus asesmen', description: extractErrorMessage(err) });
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
    const kelasLabel = clsInfo ? formatClassLabel(clsInfo, 'paren') : `Fase ${draftContext.fase}`;
    const totalSkor = questions.reduce((acc, q) => acc + (Number(q.skor_maksimal) || 0), 0);
    const metaHtml = `
      <table class="meta-table">
        <tr><td style="width:28%"><strong>Madrasah</strong></td><td>${escapeHtml(activeMadrasah?.nama_madrasah || '—')}</td></tr>
        <tr><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtml(activeCurriculumProfile.shortLabel)} (${escapeHtml(activeCurriculumProfile.regulasi)})</td></tr>
        ${selectedModule ? `<tr><td><strong>Modul Ajar Acuan</strong></td><td>${escapeHtml(selectedModule.judul)}</td></tr>` : ''}
        <tr><td><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subjName || '—')}</td></tr>
        <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasLabel)} · Fase ${escapeHtml(selectedModule?.fase || draftContext.fase)}</td></tr>
        <tr><td><strong>Semester / Tahun Pelajaran</strong></td><td>${escapeHtml(periodLabel)}</td></tr>
        <tr><td><strong>Jenis Asesmen</strong></td><td>${escapeHtml(jenisAsesmen)} · ${questions.length} Butir Soal (Total Skor: ${totalSkor})</td></tr>
        <tr><td><strong>Penyusun</strong></td><td>${escapeHtml(activeTeacher?.nama_lengkap || '—')}</td></tr>
      </table>
    `;
    const studentIdentityBox = !printTeacherMode
      ? `
        <table class="meta-table">
          <tr>
            <td style="width:50%"><strong>Nama Peserta Didik:</strong> _________________________</td>
            <td style="width:25%"><strong>Kelas:</strong> _________</td>
            <td style="width:25%"><strong>Tanggal:</strong> __________</td>
          </tr>
        </table>
      `
      : '';

    const soalHtml = `
      <h2>Naskah Soal (${questions.length} Butir)</h2>
      <ol>
        ${questions
          .map(
            (q) => `
            <li style="margin-bottom: 12px;">
              <div>${escapeHtml(q.pertanyaan)} <span style="color:#64748b;font-size:9pt;">(${escapeHtml(q.bentuk_soal)} · Skor: ${q.skor_maksimal})</span></div>
              ${
                q.opsi_jawaban.length > 0
                  ? `<ul style="list-style:none;padding-left:14px;">${q.opsi_jawaban.map((op) => `<li>${escapeHtml(op)}</li>`).join('')}</ul>`
                  : ''
              }
              ${
                q.pasangan_menjodohkan.length > 0
                  ? `<table><thead><tr><th>Premis</th><th>Pasangan</th></tr></thead><tbody>${q.pasangan_menjodohkan.map((p) => `<tr><td>${escapeHtml(p.kiri)}</td><td>${escapeHtml(p.kanan)}</td></tr>`).join('')}</tbody></table>`
                  : ''
              }
            </li>
          `
          )
          .join('')}
      </ol>
    `;

    if (!printTeacherMode) return `${metaHtml}${studentIdentityBox}${soalHtml}`;

    return `
      ${metaHtml}
      <h2>Kisi-Kisi Asesmen</h2>
      <table>
        <thead><tr><th style="width:6%">No</th><th style="width:22%">Tujuan Pembelajaran</th><th style="width:28%">Indikator Soal</th><th style="width:16%">Bentuk</th><th style="width:10%">Level</th><th style="width:18%">Materi</th></tr></thead>
        <tbody>
          ${kisiKisi
            .map(
              (k) =>
                `<tr><td style="text-align:center">${k.nomor_soal}</td><td>${escapeHtml(k.tujuan_pembelajaran)}</td><td>${escapeHtml(k.indikator_soal)}</td><td>${escapeHtml(k.bentuk_soal)}</td><td style="text-align:center">${escapeHtml(k.level_kognitif)}</td><td>${escapeHtml(k.materi)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      ${soalHtml}
      <div class="page-break"></div>
      <h2>Kunci Jawaban &amp; Pembahasan</h2>
      <table>
        <thead><tr><th style="width:8%">No</th><th style="width:28%">Kunci Jawaban</th><th>Pembahasan</th><th style="width:10%">Skor</th></tr></thead>
        <tbody>
          ${questions
            .map(
              (q) =>
                `<tr><td style="text-align:center">${q.nomor_soal}</td><td><strong>${escapeHtml(q.kunci_jawaban)}</strong></td><td>${escapeHtml(q.pembahasan)}</td><td style="text-align:center">${q.skor_maksimal}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
      <h2>Rubrik Penilaian</h2>${nl2brHtml(rubrikPenilaian)}
      <h2>Pedoman Penskoran</h2>${nl2brHtml(pedomanPenskoran)}
      <h2>Rencana Analisis Hasil Asesmen</h2>${nl2brHtml(analisisHasil)}
    `;
  }, [
    questions,
    kisiKisi,
    rubrikPenilaian,
    pedomanPenskoran,
    analisisHasil,
    printTeacherMode,
    activeMadrasah,
    activeTeacher,
    activeCurriculumProfile,
    selectedModule,
    subjName,
    clsInfo,
    draftContext.fase,
    jenisAsesmen,
    periodLabel,
  ]);

  const filteredList = useMemo(
    () => assessments.filter((a) => a.judul.toLowerCase().includes(searchTerm.toLowerCase())),
    [assessments, searchTerm]
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Generator Asesmen &amp; Bank Soal MI
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Buat asesmen Diagnostik, Formatif, atau Sumatif lengkap dengan kisi-kisi, kartu soal, kunci jawaban tervalidasi, dan pedoman penskoran.
        </p>
      </div>

      <LearningContextPanel
        compactByDefault
        mode="asesmen"
        linkedSourceLabel={
          selectedModule
            ? `Tersinkron dengan Modul Ajar: ${selectedModule.judul}`
            : sourceTpId
            ? `Tersambung ke TP: ${tpList.find((t) => t.id === sourceTpId)?.judul || 'TP Terpilih'}`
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
                <ClipboardCheck className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Konfigurasi Paket Asesmen</h2>
              </div>
              <div className="flex items-center gap-2">
                {editingId && (
                  <Button size="sm" variant="ghost" onClick={resetEditor} icon={<FilePlus2 className="h-3.5 w-3.5" />}>
                    Buat Baru
                  </Button>
                )}
                <Button loading={generating} onClick={handleGenerate} icon={<Sparkles className="h-4 w-4" />}>
                  Susun Asesmen dengan AI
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
                  Pilih Sumber Modul Ajar agar kisi-kisi, soal, dan rubrik otomatis mengacu pada TP dan materi modul.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Select
                label="Jenis Asesmen"
                value={jenisAsesmen}
                onChange={(e) => setJenisAsesmen(e.target.value as 'Diagnostik' | 'Formatif' | 'Sumatif')}
                options={[
                  { value: 'Diagnostik', label: 'Diagnostik (Awal)' },
                  { value: 'Formatif', label: 'Formatif (Proses)' },
                  { value: 'Sumatif', label: 'Sumatif (Akhir Bab/Smt)' },
                ]}
              />
              <Input
                label="Jumlah Soal"
                type="number"
                min={1}
                max={40}
                value={jumlahSoal}
                onChange={(e) => setJumlahSoal(Number(e.target.value) || 5)}
              />
              <Select
                label="Tingkat Kesulitan"
                value={tingkatKesulitan}
                onChange={(e) => setTingkatKesulitan(e.target.value)}
                options={[
                  { value: 'Mudah (C1–C2)', label: 'Mudah (C1–C2)' },
                  { value: 'Sedang (C2–C3)', label: 'Sedang (C2–C3)' },
                  { value: 'Sulit / HOTS (C4–C6)', label: 'Sulit / HOTS (C4–C6)' },
                  { value: 'Campuran (C1–C5)', label: 'Campuran Proporsional' },
                ]}
              />
              <Select
                label="Sumber Modul Ajar"
                value={sourceModuleId}
                onChange={(e) => handleSelectSourceModule(e.target.value)}
                placeholder="Pilih Modul (opsional)..."
                options={modules.map((m) => ({ value: m.id, label: m.judul }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Sumber Tujuan Pembelajaran (Opsional)"
                value={sourceTpId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSourceTpId(id);
                  const tp = tpList.find((t) => t.id === id);
                  if (tp) {
                    const nextMateri = !materiPokok.trim() && tp.materi_pokok ? tp.materi_pokok : materiPokok;
                    if (!materiPokok.trim() && tp.materi_pokok) {
                      setMateriPokok(tp.materi_pokok);
                    }
                    setDraftContext((prev) => ({
                      ...prev,
                      tujuan_pembelajaran: tp.items.map((i) => `${i.kode_tp}: ${i.tujuan}`).join('\n'),
                      materi_pokok: nextMateri || prev.materi_pokok,
                    }));
                  }
                }}
                placeholder="Pilih TP..."
                options={tpList.map((t) => ({ value: t.id, label: t.judul }))}
              />
              <Input
                label="Materi Pokok yang Diujikan"
                placeholder="Contoh: Ketentuan Shalat Berjamaah"
                value={materiPokok}
                onChange={(e) => {
                  const val = e.target.value;
                  setMateriPokok(val);
                  setDraftContext((prev) => ({ ...prev, materi_pokok: val }));
                }}
              />
              <Input
                label="Fokus Indikator Soal Tambahan"
                placeholder="Misal: Penekanan soal cerita kontekstual madrasah"
                value={indikatorFokus}
                onChange={(e) => setIndikatorFokus(e.target.value)}
              />
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">Bentuk Soal yang Disertakan</p>
              <div className="flex flex-wrap gap-2">
                {QUESTION_TYPES.map((shape) => {
                  const checked = selectedShapes.includes(shape);
                  return (
                    <label
                      key={shape}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        checked
                          ? 'border-[#0f764a] dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleShape(shape)}
                        className="sr-only"
                      />
                      <span>{shape}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {questions.length > 0 && (
              <>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <Input
                    label="Judul Asesmen"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                  />
                </div>

                {/* Answer Key Validation Strip */}
                {answerValidationErrors.length > 0 ? (
                  <div className="rounded-lg border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/45 px-3.5 py-2.5 flex items-start gap-2 text-xs text-red-700 dark:text-red-400">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{answerValidationErrors[0]}</span>
                  </div>
                ) : (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 px-3.5 py-2 flex items-center gap-2 text-xs text-[#0f764a] dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Validasi Kunci Jawaban Terpenuhi: Seluruh {questions.length} butir soal memiliki kunci jawaban dan skor maksimal (Total Skor:{' '}
                      <strong className="tabular-nums">
                        {questions.reduce((a, b) => a + (Number(b.skor_maksimal) || 0), 0)}
                      </strong>
                      ).
                    </span>
                  </div>
                )}

                {/* Result Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  {[
                    { key: 'soal' as const, label: `Daftar Soal & Kunci (${questions.length})` },
                    { key: 'kartu' as const, label: 'Kartu Soal' },
                    { key: 'kisi' as const, label: `Kisi-Kisi (${kisiKisi.length})` },
                    { key: 'rubrik' as const, label: 'Rubrik & Penskoran' },
                    { key: 'analisis' as const, label: 'Analisis Hasil' },
                  ].map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        activeTab === t.key
                          ? 'bg-[#0f764a] text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'soal' && (
                  <div className="space-y-3">
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setQuestions((prev) => [
                            ...prev,
                            {
                              nomor_soal: prev.length + 1,
                              bentuk_soal: 'Uraian',
                              level_kognitif: 'C3',
                              indikator_soal: '',
                              tujuan_pembelajaran: '',
                              pertanyaan: '',
                              opsi_jawaban: [],
                              pasangan_menjodohkan: [],
                              kunci_jawaban: '',
                              pembahasan: '',
                              skor_maksimal: 5,
                            },
                          ])
                        }
                        icon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Tambah Soal Manual
                      </Button>
                    </div>
                    {questions.map((q, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0f764a] dark:text-emerald-400">
                            Soal #{idx + 1} · {q.bentuk_soal} · {q.level_kognitif}
                          </span>
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              min={1}
                              max={100}
                              aria-label={`Skor soal ${idx + 1}`}
                              value={q.skor_maksimal}
                              onChange={(e) =>
                                setQuestions((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, skor_maksimal: Number(e.target.value) || 1 } : row
                                  )
                                )
                              }
                              className="w-16 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev
                                    .filter((_, i) => i !== idx)
                                    .map((row, i) => ({ ...row, nomor_soal: i + 1 }))
                                )
                              }
                              className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <Textarea
                          label="Pertanyaan"
                          rows={2}
                          value={q.pertanyaan}
                          onChange={(e) =>
                            setQuestions((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, pertanyaan: e.target.value } : row))
                            )
                          }
                        />

                        {q.opsi_jawaban.length > 0 && (
                          <Textarea
                            label="Opsi Jawaban (satu opsi per baris)"
                            rows={3}
                            value={q.opsi_jawaban.join('\n')}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        opsi_jawaban: e.target.value
                                          .split('\n')
                                          .filter((l) => l.trim() !== ''),
                                      }
                                    : row
                                )
                              )
                            }
                          />
                        )}

                        {q.pasangan_menjodohkan.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            {q.pasangan_menjodohkan.map((pair, pIdx) => (
                              <div key={pIdx} className="rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
                                <strong>{pair.kiri}</strong> → {pair.kanan}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <Input
                            label="Kunci Jawaban"
                            value={q.kunci_jawaban}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, kunci_jawaban: e.target.value } : row
                                )
                              )
                            }
                          />
                          <Input
                            label="Pembahasan Singkat"
                            value={q.pembahasan}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, pembahasan: e.target.value } : row
                                )
                              )
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'kartu' && (
                  <div className="space-y-4">
                    {questions.map((q) => (
                      <div key={q.nomor_soal} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-xs space-y-2">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 font-bold text-slate-900 dark:text-slate-100">
                          <span>KARTU SOAL NOMOR {q.nomor_soal}</span>
                          <span>Level: {q.level_kognitif} · Skor Maks: {q.skor_maksimal}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                          <div><strong>Tujuan Pembelajaran:</strong> {q.tujuan_pembelajaran || '—'}</div>
                          <div><strong>Bentuk Soal:</strong> {q.bentuk_soal}</div>
                          <div className="sm:col-span-2"><strong>Indikator Soal:</strong> {q.indikator_soal || '—'}</div>
                        </div>
                        <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3 space-y-1.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">{q.pertanyaan}</p>
                          {q.opsi_jawaban.map((op, i) => (
                            <p key={i} className="pl-3 text-slate-700 dark:text-slate-300">{op}</p>
                          ))}
                        </div>
                        <div className="text-emerald-800 dark:text-emerald-300">
                          <strong>Kunci Jawaban:</strong> {q.kunci_jawaban}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'kisi' && (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="p-2.5 text-left w-12">No</th>
                          <th className="p-2.5 text-left">Tujuan Pembelajaran</th>
                          <th className="p-2.5 text-left">Indikator Soal</th>
                          <th className="p-2.5 text-left">Bentuk</th>
                          <th className="p-2.5 text-left w-16">Level</th>
                          <th className="p-2.5 text-left">Materi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {kisiKisi.map((row, idx) => (
                          <tr key={idx} className="align-top">
                            <td className="p-2 font-mono">{row.nomor_soal}</td>
                            <td className="p-2">{row.tujuan_pembelajaran}</td>
                            <td className="p-2">{row.indikator_soal}</td>
                            <td className="p-2">{row.bentuk_soal}</td>
                            <td className="p-2">{row.level_kognitif}</td>
                            <td className="p-2">{row.materi}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === 'rubrik' && (
                  <div className="space-y-4">
                    <Textarea
                      label="Rubrik Penilaian"
                      rows={5}
                      value={rubrikPenilaian}
                      onChange={(e) => setRubrikPenilaian(e.target.value)}
                    />
                    <Textarea
                      label="Pedoman Penskoran & Konversi Nilai"
                      rows={4}
                      value={pedomanPenskoran}
                      onChange={(e) => setPedomanPenskoran(e.target.value)}
                    />
                  </div>
                )}

                {activeTab === 'analisis' && (
                  <div className="space-y-3">
                    <Textarea
                      label="Analisis Hasil Asesmen & Tindak Lanjut Remedial/Pengayaan"
                      rows={6}
                      value={analisisHasil}
                      onChange={(e) => setAnalisisHasil(e.target.value)}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          {questions.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-end gap-3 text-xs text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={printTeacherMode}
                    onChange={(e) => setPrintTeacherMode(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400"
                  />
                  <span>Sertakan Kisi-Kisi, Kunci Jawaban &amp; Rubrik saat Cetak (Mode Guru)</span>
                </label>
              </div>
              <AiRevisionBar
                status={status}
                onStatusChange={setStatus}
                onSave={() => handleSave(false)}
                saving={saving}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingId)}
                onDelete={() => {
                  const found = assessments.find((a) => a.id === editingId);
                  if (found) setDeleteTarget(found);
                }}
                saveLabel={editingId ? 'Perbarui Asesmen' : 'Simpan Asesmen'}
              />
            </div>
          )}
        </div>

        {/* Saved List */}
        <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Asesmen Tersimpan ({assessments.length})</h2>
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari asesmen..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
            />
          </div>

          {loadingList ? (
            <LoadingState rows={4} />
          ) : filteredList.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-5 w-5" />}
              title="Belum ada asesmen"
              description="Buat paket asesmen Diagnostik, Formatif, atau Sumatif lalu simpan ke arsip."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[600px] overflow-y-auto">
              {filteredList.map((a) => (
                <li key={a.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => loadAssessmentIntoEditor(a)}
                    className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                  >
                    <p
                      className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                        editingId === a.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {a.judul}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {a.jenis_asesmen} · {a.jumlah_soal} soal · {a.status}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateTimeId(a.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(a)}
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
        title={judul || `Asesmen ${jenisAsesmen}`}
        subtitle={`${subjName}${clsInfo ? ` · ${formatClassLabel(clsInfo, 'paren')}` : ` · Fase ${draftContext.fase}`}`}
        periodLabel={periodLabel}
        htmlBody={printHtml}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Asesmen?"
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}" beserta seluruh butir soalnya?`}
      />
    </div>
  );
}
