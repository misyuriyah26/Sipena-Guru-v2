import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CalendarDays,
  FilePlus2,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { AiRevisionBar } from '../ai/AiRevisionBar';
import { LineageSourceAlert } from '../ai/LineageSourceAlert';
import { escapeHtml, PrintPreviewModal } from '../ai/PrintPreviewModal';
import { KaldikCalendarGridView } from './KaldikCalendarGridView';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/Input';
import { LoadingState } from '../ui/LoadingState';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { useAuth } from '../../hooks/useAuth';
import { useLearningContext } from '../../hooks/useLearningContext';
import { useToast } from '../../hooks/useToast';
import { aiService } from '../../services/aiService';
import {
  checkUpstreamStatus,
  curriculumDataService,
  type UpstreamStatusInfo,
} from '../../services/curriculumDataService';
import type {
  AcademicCalendar,
  CalendarAgendaCategory,
  CalendarAgendaItem,
  CalendarMonthRow,
  DocumentStatus,
  EffectiveWeekPlan,
  RpeMonthRow,
  RpeNonEffectiveRow,
  RpeTopicDistributionRow,
  SemesterType,
} from '../../types/database';
import type { AppRouteKey } from '../../types/navigation';
import {
  buildKaldikCalendarPrintHtml,
  type KaldikCalendarExportData,
  type KaldikOutputFormat,
} from '../../utils/academicCalendarGrid';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../../utils/format';

interface CalendarRpePanelsProps {
  activeTab: 'program-kaldik' | 'program-rpe';
  kaldikList: AcademicCalendar[];
  rpeList: EffectiveWeekPlan[];
  loadingList: boolean;
  searchTerm: string;
  onSearchTermChange: (val: string) => void;
  onReload: () => Promise<void>;
  onNavigate: (route: AppRouteKey) => void;
  onLinkedSourceLabelChange?: (label: string | undefined) => void;
}

function normalizeCalendarRow(row: CalendarMonthRow): CalendarMonthRow {
  const jumlahHari = Math.max(1, Math.min(31, Number(row.jumlah_hari_kalender) || 30));
  const hariMinggu = Math.max(0, Math.min(31, Number(row.hari_minggu_libur) || 0));
  const hariLiburKhusus = Math.max(0, Math.min(31, Number(row.hari_libur_khusus) || 0));
  const hariEfektif = Math.max(0, jumlahHari - hariMinggu - hariLiburKhusus);
  const jumlahPekan = Math.max(1, Math.min(6, Number(row.jumlah_pekan) || 4));
  const pekanTidakEfektif = Math.min(jumlahPekan, Math.max(0, Number(row.pekan_tidak_efektif) || 0));
  const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
  return {
    ...row,
    jumlah_hari_kalender: jumlahHari,
    hari_minggu_libur: hariMinggu,
    hari_libur_khusus: hariLiburKhusus,
    hari_efektif: hariEfektif,
    jumlah_pekan: jumlahPekan,
    pekan_tidak_efektif: pekanTidakEfektif,
    pekan_efektif: pekanEfektif,
  };
}

function normalizeRpeMonthRow(row: RpeMonthRow): RpeMonthRow {
  const jumlahPekan = Math.max(1, Math.min(6, Number(row.jumlah_pekan) || 4));
  const pekanTidakEfektif = Math.min(jumlahPekan, Math.max(0, Number(row.pekan_tidak_efektif) || 0));
  const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
  return {
    ...row,
    jumlah_pekan: jumlahPekan,
    pekan_tidak_efektif: pekanTidakEfektif,
    pekan_efektif: pekanEfektif,
  };
}

export function CalendarRpePanels({
  activeTab,
  kaldikList,
  rpeList,
  loadingList,
  searchTerm,
  onSearchTermChange,
  onReload,
  onNavigate,
  onLinkedSourceLabelChange,
}: CalendarRpePanelsProps) {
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

  const [generating, setGenerating] = useState(false);
  const [revising, setRevising] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'Kalender Pendidikan' | 'RPE';
    id: string;
    judul: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Kalender Pendidikan state
  const [editingKaldikId, setEditingKaldikId] = useState<string | undefined>(undefined);
  const [kaldikDocId, setKaldikDocId] = useState<string | null>(null);
  const [kaldikVersion, setKaldikVersion] = useState(1);
  const [kaldikCakupan, setKaldikCakupan] = useState<'1 Tahun' | 'Ganjil' | 'Genap'>('1 Tahun');
  const [kaldikHariSekolah, setKaldikHariSekolah] = useState<'5 Hari (Senin–Jumat)' | '6 Hari (Senin–Sabtu)'>(
    '6 Hari (Senin–Sabtu)'
  );
  const [kaldikJudul, setKaldikJudul] = useState('');
  const [kaldikFormat, setKaldikFormat] = useState<KaldikOutputFormat>(() => {
    try {
      const saved = localStorage.getItem('kaldik_format_tampilan');
      if (saved === 'kalender' || saved === 'tabel' || saved === 'lengkap') {
        return saved;
      }
    } catch {
      // ignore storage failure
    }
    return 'kalender';
  });
  const [kaldikViewTab, setKaldikViewTab] = useState<'kalender' | 'tabel'>(() => {
    try {
      return localStorage.getItem('kaldik_format_tampilan') === 'tabel' ? 'tabel' : 'kalender';
    } catch {
      return 'kalender';
    }
  });
  const [kaldikMonthly, setKaldikMonthly] = useState<CalendarMonthRow[]>([]);
  const [kaldikAgenda, setKaldikAgenda] = useState<CalendarAgendaItem[]>([]);
  const [kaldikCatatan, setKaldikCatatan] = useState('');
  const [kaldikStatus, setKaldikStatus] = useState<DocumentStatus>('Draft');

  const handleChangeKaldikFormat = (next: KaldikOutputFormat) => {
    setKaldikFormat(next);
    setKaldikViewTab(next === 'tabel' ? 'tabel' : 'kalender');
    try {
      localStorage.setItem('kaldik_format_tampilan', next);
    } catch {
      // ignore storage failure
    }
  };

  // RPE state
  const [editingRpeId, setEditingRpeId] = useState<string | undefined>(undefined);
  const [rpeDocId, setRpeDocId] = useState<string | null>(null);
  const [rpeVersion, setRpeVersion] = useState(1);
  const [rpeKaldikId, setRpeKaldikId] = useState('');
  const [rpeSemester, setRpeSemester] = useState<'Ganjil' | 'Genap' | '1 Tahun'>('Ganjil');
  const [rpeJpPerMinggu, setRpeJpPerMinggu] = useState(4);
  const [rpeJamCadangan, setRpeJamCadangan] = useState(4);
  const [rpeHariEfektif, setRpeHariEfektif] = useState(105);
  const [rpeJudul, setRpeJudul] = useState('');
  const [rpeMonthly, setRpeMonthly] = useState<RpeMonthRow[]>([]);
  const [rpeNonEffective, setRpeNonEffective] = useState<RpeNonEffectiveRow[]>([]);
  const [rpeDistribution, setRpeDistribution] = useState<RpeTopicDistributionRow[]>([]);
  const [rpeCatatan, setRpeCatatan] = useState('');
  const [rpeStatus, setRpeStatus] = useState<DocumentStatus>('Draft');
  const [rpeUpstream, setRpeUpstream] = useState<UpstreamStatusInfo | null>(null);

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

  // Sync linkedSourceLabel up to parent LearningContextPanel
  useEffect(() => {
    if (!onLinkedSourceLabelChange) return;
    if (activeTab === 'program-rpe' && rpeKaldikId) {
      const k = kaldikList.find((item) => item.id === rpeKaldikId);
      onLinkedSourceLabelChange(
        k ? `Tersambung ke Kalender Pendidikan: ${k.judul}` : undefined
      );
    } else {
      onLinkedSourceLabelChange(undefined);
    }
  }, [activeTab, rpeKaldikId, kaldikList, onLinkedSourceLabelChange]);

  // Sync RPE default semester with global draftContext when composing new
  useEffect(() => {
    if (!editingRpeId && draftContext.semester && rpeSemester !== '1 Tahun' && rpeSemester !== draftContext.semester) {
      setRpeSemester(draftContext.semester);
    }
  }, [editingRpeId, draftContext.semester, rpeSemester]);

  // Auto-select latest Kaldik into RPE when empty
  useEffect(() => {
    if (loadingList || rpeKaldikId || editingRpeId || kaldikList.length === 0) return;
    const match =
      kaldikList.find(
        (k) => !draftContext.academic_year_id || k.academic_year_id === draftContext.academic_year_id
      ) ?? kaldikList[0];
    if (match) {
      setRpeKaldikId(match.id);
      const eff =
        rpeSemester === 'Genap'
          ? match.total_hari_efektif_genap
          : rpeSemester === '1 Tahun'
          ? match.total_hari_efektif_ganjil + match.total_hari_efektif_genap
          : match.total_hari_efektif_ganjil;
      if (eff > 0) setRpeHariEfektif(eff);
    }
  }, [loadingList, rpeKaldikId, editingRpeId, kaldikList, draftContext.academic_year_id, rpeSemester]);

  // Computed Kaldik Totals
  const kaldikTotals = useMemo(() => {
    const ganjil = kaldikMonthly.filter((r) => r.semester === 'Ganjil');
    const genap = kaldikMonthly.filter((r) => r.semester === 'Genap');
    return {
      hariGanjil: ganjil.reduce((acc, r) => acc + r.hari_efektif, 0),
      hariGenap: genap.reduce((acc, r) => acc + r.hari_efektif, 0),
      pekanGanjil: ganjil.reduce((acc, r) => acc + r.pekan_efektif, 0),
      pekanGenap: genap.reduce((acc, r) => acc + r.pekan_efektif, 0),
    };
  }, [kaldikMonthly]);

  // Computed RPE Metrics
  const rpeMetrics = useMemo(() => {
    const totalPekan = rpeMonthly.reduce((acc, r) => acc + r.jumlah_pekan, 0);
    const pekanTidakEfektif = rpeMonthly.reduce((acc, r) => acc + r.pekan_tidak_efektif, 0);
    const pekanEfektif = Math.max(0, totalPekan - pekanTidakEfektif);
    const totalJamEfektif = pekanEfektif * Math.max(1, rpeJpPerMinggu);
    const jamCadangan = Math.min(totalJamEfektif, Math.max(0, rpeJamCadangan));
    const jamPembelajaranEfektif = Math.max(0, totalJamEfektif - jamCadangan);
    const nonEffectiveSum = rpeNonEffective.reduce((acc, r) => acc + (Number(r.jumlah_pekan) || 0), 0);
    const distributedJpSum = rpeDistribution.reduce((acc, r) => acc + (Number(r.alokasi_jp) || 0), 0);
    return {
      totalPekan,
      pekanTidakEfektif,
      pekanEfektif,
      totalJamEfektif,
      jamCadangan,
      jamPembelajaranEfektif,
      nonEffectiveSum,
      distributedJpSum,
    };
  }, [rpeMonthly, rpeJpPerMinggu, rpeJamCadangan, rpeNonEffective, rpeDistribution]);

  const buildKaldikSourceText = useCallback(
    (kaldikId: string, targetSem: 'Ganjil' | 'Genap' | '1 Tahun') => {
      const k = kaldikList.find((item) => item.id === kaldikId);
      if (!k) return '';
      const filteredBulanan =
        targetSem === '1 Tahun'
          ? k.rekap_bulanan
          : k.rekap_bulanan.filter((r) => r.semester === targetSem);
      const filteredAgenda =
        targetSem === '1 Tahun'
          ? k.agenda_penting
          : k.agenda_penting.filter((a) => a.semester === targetSem);
      return [
        `KALENDER PENDIDIKAN INDUK: ${k.judul} (Cakupan: ${k.semester_cakupan})`,
        `Ringkasan Kaldik: Ganjil ${k.total_hari_efektif_ganjil} hr efektif (${k.total_pekan_efektif_ganjil} pekan) · Genap ${k.total_hari_efektif_genap} hr efektif (${k.total_pekan_efektif_genap} pekan)`,
        'Rincian Bulanan Kaldik:',
        ...filteredBulanan.map(
          (b) =>
            `- ${b.semester} | ${b.bulan} ${b.tahun}: ${b.jumlah_pekan} pekan (${b.pekan_tidak_efektif} tidak efektif, ${b.pekan_efektif} efektif), ${b.hari_efektif} hari efektif | Agenda: ${b.kegiatan_madrasah}`
        ),
        'Agenda Penting / Hari Libur / Asesmen Kaldik:',
        ...filteredAgenda.map((a) => `- [${a.kategori}] ${a.tanggal} (${a.semester}): ${a.kegiatan}`),
      ].join('\n');
    },
    [kaldikList]
  );

  // Pull monthly weeks directly from Kaldik
  const handlePullWeeksFromKaldik = () => {
    const k = kaldikList.find((item) => item.id === rpeKaldikId);
    if (!k) {
      showToast({ variant: 'error', title: 'Pilih Kalender Pendidikan terlebih dahulu.' });
      return;
    }
    const rows = (
      rpeSemester === '1 Tahun'
        ? k.rekap_bulanan
        : k.rekap_bulanan.filter((r) => r.semester === rpeSemester)
    ).map((r) =>
      normalizeRpeMonthRow({
        semester: r.semester,
        bulan: `${r.bulan}${r.tahun ? ` ${r.tahun}` : ''}`.trim(),
        jumlah_pekan: r.jumlah_pekan,
        pekan_tidak_efektif: r.pekan_tidak_efektif,
        pekan_efektif: r.pekan_efektif,
        keterangan: r.kegiatan_madrasah,
      })
    );
    if (rows.length === 0) {
      showToast({
        variant: 'info',
        title: `Data bulan untuk Semester ${rpeSemester} belum tersedia pada Kaldik terpilih.`,
      });
      return;
    }
    setRpeMonthly(rows);
    const effDays =
      rpeSemester === 'Genap'
        ? k.total_hari_efektif_genap
        : rpeSemester === '1 Tahun'
        ? k.total_hari_efektif_ganjil + k.total_hari_efektif_genap
        : k.total_hari_efektif_ganjil;
    if (effDays > 0) setRpeHariEfektif(effDays);

    const nonEffAgenda = k.agenda_penting
      .filter(
        (a) =>
          (rpeSemester === '1 Tahun' || a.semester === rpeSemester) &&
          (a.kategori === 'Libur' || a.kategori === 'Asesmen')
      )
      .map((a) => ({
        semester: a.semester,
        bulan: a.tanggal,
        kegiatan: a.kegiatan,
        jumlah_pekan: 1,
      }));
    if (nonEffAgenda.length > 0 && rpeNonEffective.length === 0) {
      setRpeNonEffective(nonEffAgenda);
    }
    showToast({
      variant: 'success',
      title: 'Rekap pekan berhasil ditarik dari Kalender Pendidikan',
      description: `${rows.length} bulan dan ${effDays} hari efektif dimuat ke RPE.`,
    });
  };

  // Loaders
  const loadKaldikIntoEditor = (k: AcademicCalendar) => {
    setEditingKaldikId(k.id);
    setKaldikDocId(k.document_id ?? null);
    setKaldikVersion(k.version_number ?? 1);
    setKaldikCakupan(k.semester_cakupan ?? '1 Tahun');
    setKaldikJudul(k.judul);
    setKaldikMonthly((k.rekap_bulanan ?? []).map(normalizeCalendarRow));
    setKaldikAgenda(k.agenda_penting ?? []);
    setKaldikCatatan(k.catatan ?? '');
    setKaldikStatus(k.status);
  };

  const loadRpeIntoEditor = async (r: EffectiveWeekPlan) => {
    setEditingRpeId(r.id);
    setRpeDocId(r.document_id ?? null);
    setRpeVersion(r.version_number ?? 1);
    setRpeKaldikId(r.kaldik_id ?? '');
    setRpeSemester(r.semester ?? 'Ganjil');
    setRpeJpPerMinggu(r.jp_per_minggu ?? 4);
    setRpeJamCadangan(r.jam_cadangan ?? 0);
    setRpeHariEfektif(r.hari_efektif ?? 100);
    setRpeJudul(r.judul);
    setRpeMonthly((r.rincian_bulanan ?? []).map(normalizeRpeMonthRow));
    setRpeNonEffective(r.rincian_tidak_efektif ?? []);
    setRpeDistribution(r.distribusi_materi ?? []);
    setRpeCatatan(r.catatan ?? '');
    setRpeStatus(r.status);
    if (user && r.kaldik_id) {
      const up = await checkUpstreamStatus({
        userId: user.uid,
        sourceCollection: 'academic_calendars',
        sourceId: r.kaldik_id,
        recordedSourceUpdatedAt: r.source_updated_at,
        sourceTypeLabel: 'Kalender Pendidikan',
      });
      setRpeUpstream(up);
    } else {
      setRpeUpstream(null);
    }
  };

  // Generate Handlers
  const handleGenerateKaldik = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const promptCtx = buildPromptContext();
      promptCtx.materi = `Kalender Pendidikan Madrasah Ibtidaiyah (${kaldikCakupan}, Sistem ${kaldikHariSekolah})`;
      const res = await aiService.generateDocument<{
        judul: string;
        rekap_bulanan: CalendarMonthRow[];
        agenda_penting: CalendarAgendaItem[];
        catatan: string;
      }>({
        userId: user.uid,
        jenisDokumen: 'Kalender Pendidikan',
        context: promptCtx,
        depth,
        modelName,
        options: {
          semesterCakupan: kaldikCakupan,
          hariSekolah: kaldikHariSekolah,
          formatTampilan: kaldikFormat,
        },
      });
      const rows = (Array.isArray(res.data.rekap_bulanan) ? res.data.rekap_bulanan : []).map(
        normalizeCalendarRow
      );
      setKaldikJudul(res.data.judul ?? '');
      setKaldikMonthly(rows);
      setKaldikAgenda(Array.isArray(res.data.agenda_penting) ? res.data.agenda_penting : []);
      setKaldikCatatan(res.data.catatan ?? '');
      setKaldikViewTab(kaldikFormat === 'tabel' ? 'tabel' : 'kalender');
      showToast({
        variant: 'success',
        title: 'Kalender Pendidikan berhasil disusun AI',
        description:
          kaldikFormat === 'tabel'
            ? `${rows.length} rekap bulan siap ditinjau dan disunting.`
            : `${rows.length} bulan Kalender Pendidikan dengan keterangan siap ditinjau.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyusun Kalender Pendidikan',
        description: extractErrorMessage(err),
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateRPE = async () => {
    if (!user) return;
    setGenerating(true);
    try {
      const kaldikSource = rpeKaldikId ? buildKaldikSourceText(rpeKaldikId, rpeSemester) : undefined;
      const promptCtx = buildPromptContext(kaldikSource);
      promptCtx.semester = rpeSemester === 'Genap' ? 'Genap' : 'Ganjil';
      const subjName = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel;
      if (!promptCtx.materi || promptCtx.materi === '-') {
        promptCtx.materi = `Rincian Pekan Efektif ${subjName || 'Mata Pelajaran MI'} (${rpeSemester})`;
      }
      const res = await aiService.generateDocument<{
        judul: string;
        jp_per_minggu: number;
        jam_cadangan: number;
        hari_efektif: number;
        rincian_bulanan: RpeMonthRow[];
        rincian_tidak_efektif: RpeNonEffectiveRow[];
        distribusi_materi: RpeTopicDistributionRow[];
        catatan: string;
      }>({
        userId: user.uid,
        jenisDokumen: 'RPE',
        context: promptCtx,
        depth,
        modelName,
        options: {
          targetRpeSemester: rpeSemester,
          jpPerMinggu: rpeJpPerMinggu,
          jamCadangan: rpeJamCadangan,
          hariEfektif: rpeHariEfektif,
        },
      });
      const monthly = (Array.isArray(res.data.rincian_bulanan) ? res.data.rincian_bulanan : []).map(
        normalizeRpeMonthRow
      );
      setRpeJudul(res.data.judul ?? '');
      if (res.data.jp_per_minggu) setRpeJpPerMinggu(res.data.jp_per_minggu);
      if (res.data.jam_cadangan !== undefined) setRpeJamCadangan(res.data.jam_cadangan);
      if (res.data.hari_efektif) setRpeHariEfektif(res.data.hari_efektif);
      setRpeMonthly(monthly);
      setRpeNonEffective(
        Array.isArray(res.data.rincian_tidak_efektif) ? res.data.rincian_tidak_efektif : []
      );
      setRpeDistribution(
        Array.isArray(res.data.distribusi_materi)
          ? res.data.distribusi_materi.map((d, idx) => ({ ...d, no: idx + 1 }))
          : []
      );
      setRpeCatatan(res.data.catatan ?? '');
      showToast({
        variant: 'success',
        title: `RPE (${rpeSemester}) berhasil disusun AI`,
        description: `${monthly.length} bulan & distribusi materi siap disunting.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyusun RPE',
        description: extractErrorMessage(err),
      });
    } finally {
      setGenerating(false);
    }
  };

  // Revise
  const handleReviseActive = async (instruction: string) => {
    if (!user) return;
    setRevising(true);
    try {
      if (activeTab === 'program-kaldik') {
        const promptCtx = buildPromptContext();
        promptCtx.materi = `Kalender Pendidikan Madrasah (${kaldikCakupan}, ${kaldikHariSekolah})`;
        const res = await aiService.reviseDocument<{
          judul: string;
          rekap_bulanan: CalendarMonthRow[];
          agenda_penting: CalendarAgendaItem[];
          catatan: string;
        }>({
          userId: user.uid,
          jenisDokumen: 'Kalender Pendidikan',
          currentData: {
            judul: kaldikJudul,
            total_hari_efektif_ganjil: kaldikTotals.hariGanjil,
            total_hari_efektif_genap: kaldikTotals.hariGenap,
            total_pekan_efektif_ganjil: kaldikTotals.pekanGanjil,
            total_pekan_efektif_genap: kaldikTotals.pekanGenap,
            rekap_bulanan: kaldikMonthly,
            agenda_penting: kaldikAgenda,
            catatan: kaldikCatatan,
          },
          instruction,
          context: promptCtx,
          modelName,
        });
        setKaldikJudul(res.data.judul ?? '');
        setKaldikMonthly(
          (Array.isArray(res.data.rekap_bulanan) ? res.data.rekap_bulanan : []).map(normalizeCalendarRow)
        );
        setKaldikAgenda(Array.isArray(res.data.agenda_penting) ? res.data.agenda_penting : []);
        setKaldikCatatan(res.data.catatan ?? '');
      } else {
        const kaldikSource = rpeKaldikId ? buildKaldikSourceText(rpeKaldikId, rpeSemester) : undefined;
        const promptCtx = buildPromptContext(kaldikSource);
        promptCtx.semester = rpeSemester === 'Genap' ? 'Genap' : 'Ganjil';
        const res = await aiService.reviseDocument<{
          judul: string;
          jp_per_minggu: number;
          jam_cadangan: number;
          hari_efektif: number;
          rincian_bulanan: RpeMonthRow[];
          rincian_tidak_efektif: RpeNonEffectiveRow[];
          distribusi_materi: RpeTopicDistributionRow[];
          catatan: string;
        }>({
          userId: user.uid,
          jenisDokumen: 'RPE',
          currentData: {
            judul: rpeJudul,
            jp_per_minggu: rpeJpPerMinggu,
            total_pekan: rpeMetrics.totalPekan,
            pekan_tidak_efektif: rpeMetrics.pekanTidakEfektif,
            pekan_efektif: rpeMetrics.pekanEfektif,
            total_jam_efektif: rpeMetrics.totalJamEfektif,
            jam_cadangan: rpeJamCadangan,
            jam_pembelajaran_efektif: rpeMetrics.jamPembelajaranEfektif,
            hari_efektif: rpeHariEfektif,
            rincian_bulanan: rpeMonthly,
            rincian_tidak_efektif: rpeNonEffective,
            distribusi_materi: rpeDistribution,
            catatan: rpeCatatan,
          },
          instruction,
          context: promptCtx,
          modelName,
        });
        setRpeJudul(res.data.judul ?? '');
        if (res.data.jp_per_minggu) setRpeJpPerMinggu(res.data.jp_per_minggu);
        if (res.data.jam_cadangan !== undefined) setRpeJamCadangan(res.data.jam_cadangan);
        if (res.data.hari_efektif) setRpeHariEfektif(res.data.hari_efektif);
        setRpeMonthly(
          (Array.isArray(res.data.rincian_bulanan) ? res.data.rincian_bulanan : []).map(normalizeRpeMonthRow)
        );
        setRpeNonEffective(
          Array.isArray(res.data.rincian_tidak_efektif) ? res.data.rincian_tidak_efektif : []
        );
        setRpeDistribution(
          Array.isArray(res.data.distribusi_materi)
            ? res.data.distribusi_materi.map((d, idx) => ({ ...d, no: idx + 1 }))
            : []
        );
        setRpeCatatan(res.data.catatan ?? '');
      }
      showToast({ variant: 'success', title: 'Dokumen berhasil direvisi oleh AI' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal merevisi dokumen',
        description: extractErrorMessage(err),
      });
    } finally {
      setRevising(false);
    }
  };

  // Save Handlers
  const handleSaveKaldik = async () => {
    if (!user) return;
    if (kaldikJudul.trim().length < 3 || kaldikMonthly.length === 0) {
      showToast({
        variant: 'error',
        title: 'Judul minimal 3 karakter dan minimal 1 rekap bulan wajib diisi.',
      });
      return;
    }
    setSaving(true);
    try {
      const saved = await curriculumDataService.saveKaldik(
        user.uid,
        {
          document_id: kaldikDocId,
          learning_context_id: selectedContextId || null,
          academic_year_id: draftContext.academic_year_id || null,
          madrasah_id: draftContext.madrasah_id || null,
          semester_cakupan: kaldikCakupan,
          judul: kaldikJudul,
          kurikulum: draftContext.kurikulum || null,
          total_hari_efektif_ganjil: kaldikTotals.hariGanjil,
          total_hari_efektif_genap: kaldikTotals.hariGenap,
          total_pekan_efektif_ganjil: kaldikTotals.pekanGanjil,
          total_pekan_efektif_genap: kaldikTotals.pekanGenap,
          rekap_bulanan: kaldikMonthly,
          agenda_penting: kaldikAgenda,
          catatan: kaldikCatatan,
          status: kaldikStatus,
          version_number: kaldikVersion,
        },
        currentArchiveMeta,
        editingKaldikId
      );
      loadKaldikIntoEditor(saved);
      if (!editingRpeId && !rpeKaldikId) {
        setRpeKaldikId(saved.id);
      }
      await onReload();
      showToast({ variant: 'success', title: 'Kalender Pendidikan disimpan ke database & arsip' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan Kalender Pendidikan',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRPE = async (acknowledgeOnly = false) => {
    if (!user) return;
    if (rpeJudul.trim().length < 3 || rpeMonthly.length === 0) {
      showToast({
        variant: 'error',
        title: 'Judul minimal 3 karakter dan rincian pekan bulanan wajib diisi.',
      });
      return;
    }
    setSaving(true);
    try {
      const parentKaldik = kaldikList.find((k) => k.id === rpeKaldikId);
      const saved = await curriculumDataService.saveRPE(
        user.uid,
        {
          document_id: rpeDocId,
          learning_context_id: selectedContextId || null,
          kaldik_id: rpeKaldikId || null,
          academic_year_id: draftContext.academic_year_id || null,
          subject_id: draftContext.subject_id || null,
          class_id: draftContext.class_id || null,
          fase: draftContext.fase,
          semester: rpeSemester,
          judul: rpeJudul,
          jp_per_minggu: rpeJpPerMinggu,
          total_pekan: rpeMetrics.totalPekan,
          pekan_tidak_efektif: rpeMetrics.pekanTidakEfektif,
          pekan_efektif: rpeMetrics.pekanEfektif,
          total_jam_efektif: rpeMetrics.totalJamEfektif,
          jam_cadangan: rpeMetrics.jamCadangan,
          jam_pembelajaran_efektif: rpeMetrics.jamPembelajaranEfektif,
          hari_efektif: rpeHariEfektif,
          rincian_bulanan: rpeMonthly,
          rincian_tidak_efektif: rpeNonEffective,
          distribusi_materi: rpeDistribution.map((d, idx) => ({ ...d, no: idx + 1 })),
          catatan: rpeCatatan,
          status: rpeStatus,
          source_doc_id: parentKaldik?.id ?? null,
          source_updated_at: parentKaldik?.updatedAt ?? null,
          version_number: rpeVersion,
        },
        currentArchiveMeta,
        editingRpeId,
        parentKaldik
          ? {
              collection: 'academic_calendars',
              id: parentKaldik.id,
              title: parentKaldik.judul,
              type: 'Kalender Pendidikan',
              updatedAt: parentKaldik.updatedAt,
            }
          : undefined
      );
      await loadRpeIntoEditor(saved);
      await onReload();
      showToast({
        variant: 'success',
        title: acknowledgeOnly ? 'Status keselarasan diperbarui' : 'RPE disimpan ke database & arsip',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan RPE',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'Kalender Pendidikan') {
        await curriculumDataService.removeKaldik(deleteTarget.id);
        if (editingKaldikId === deleteTarget.id) {
          setEditingKaldikId(undefined);
          setKaldikDocId(null);
          setKaldikJudul('');
          setKaldikMonthly([]);
          setKaldikAgenda([]);
          setKaldikCatatan('');
        }
      } else {
        await curriculumDataService.removeRPE(deleteTarget.id);
        if (editingRpeId === deleteTarget.id) {
          setEditingRpeId(undefined);
          setRpeDocId(null);
          setRpeJudul('');
          setRpeMonthly([]);
          setRpeNonEffective([]);
          setRpeDistribution([]);
          setRpeCatatan('');
          setRpeUpstream(null);
        }
      }
      await onReload();
      showToast({ variant: 'success', title: `${deleteTarget.kind} dihapus` });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus dokumen',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  // Filtered Sidebar List
  const filteredKaldik = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return kaldikList.filter((k) => k.judul.toLowerCase().includes(q));
  }, [kaldikList, searchTerm]);

  const filteredRpe = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return rpeList.filter((r) => r.judul.toLowerCase().includes(q));
  }, [rpeList, searchTerm]);

  // Print HTML Payload
  const printPayload = useMemo(() => {
    const subj = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel || 'Semua Mapel';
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
    const kelasFaseText = cls
      ? `${formatClassLabel(cls, 'paren')} / Fase ${draftContext.fase}`
      : `Fase ${draftContext.fase}`;

    if (activeTab === 'program-kaldik') {
      const totalHari = kaldikTotals.hariGanjil + kaldikTotals.hariGenap;
      const totalPekan = kaldikTotals.pekanGanjil + kaldikTotals.pekanGenap;
      if (kaldikFormat !== 'tabel') {
        const kaldikExportData: KaldikCalendarExportData = {
          madrasahName: madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah',
          tahunPelajaran: year?.tahun_pelajaran || '2026/2027',
          kurikulum: draftContext.kurikulum || 'Kurikulum Madrasah',
          cakupan: kaldikCakupan,
          hariSekolah: kaldikHariSekolah,
          totals: kaldikTotals,
          monthlyRows: kaldikMonthly,
          agendaItems: kaldikAgenda,
          catatan: kaldikCatatan,
          includeRecapTable: kaldikFormat === 'lengkap',
        };
        return {
          title: kaldikJudul || 'Kalender Pendidikan Madrasah Ibtidaiyah',
          subtitle: `${madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'} · ${kaldikCakupan} · ${totalHari} Hari Efektif`,
          periodLabel: `Tahun Pelajaran ${year?.tahun_pelajaran || '2026/2027'} (${kaldikCakupan})`,
          html: buildKaldikCalendarPrintHtml(kaldikExportData),
          kaldikExport: kaldikExportData,
        };
      }
      return {
        title: kaldikJudul || 'Kalender Pendidikan Madrasah Ibtidaiyah',
        subtitle: `${madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'} · ${kaldikCakupan} · ${totalHari} Hari Efektif`,
        periodLabel: `Tahun Pelajaran ${year?.tahun_pelajaran || '2026/2027'} (${kaldikCakupan})`,
        html: `
          <table class="meta-table">
            <tr><td style="width:24%"><strong>Madrasah / Sekolah</strong></td><td style="width:26%">${escapeHtml(madrasah?.nama_madrasah || '—')}</td><td style="width:22%"><strong>Tahun Pelajaran</strong></td><td>${escapeHtml(year?.tahun_pelajaran || '2026/2027')}</td></tr>
            <tr><td><strong>Cakupan</strong></td><td>${escapeHtml(kaldikCakupan)} (${escapeHtml(kaldikHariSekolah)})</td><td><strong>Kurikulum Acuan</strong></td><td>${escapeHtml(draftContext.kurikulum || 'Kurikulum Madrasah')}</td></tr>
            <tr><td><strong>Rekap Efektif</strong></td><td colspan="3">Ganjil: ${kaldikTotals.hariGanjil} hr (${kaldikTotals.pekanGanjil} pkn) · Genap: ${kaldikTotals.hariGenap} hr (${kaldikTotals.pekanGenap} pkn) · Total: ${totalHari} hari / ${totalPekan} pekan</td></tr>
          </table>
          <h2>Rekapitulasi Hari &amp; Pekan Efektif Bulanan</h2>
          <table style="font-size: 9pt;">
            <thead>
              <tr>
                <th style="width:9%">Semester</th>
                <th style="width:15%">Bulan / Tahun</th>
                <th style="width:7%">Hr Kal.</th>
                <th style="width:8%">Ahad/Libur</th>
                <th style="width:8%">Libur Khs.</th>
                <th style="width:8%">Hr Efektif</th>
                <th style="width:7%">Jml Pkn</th>
                <th style="width:8%">Tdk Ef.</th>
                <th style="width:8%">Pkn Ef.</th>
                <th style="width:22%">Kegiatan Madrasah</th>
              </tr>
            </thead>
            <tbody>
              ${kaldikMonthly
                .map(
                  (r) =>
                    `<tr><td style="text-align:center">${escapeHtml(r.semester)}</td><td><strong>${escapeHtml(r.bulan)}</strong> ${escapeHtml(r.tahun)}</td><td style="text-align:center">${r.jumlah_hari_kalender}</td><td style="text-align:center">${r.hari_minggu_libur}</td><td style="text-align:center">${r.hari_libur_khusus}</td><td style="text-align:center"><strong>${r.hari_efektif}</strong></td><td style="text-align:center">${r.jumlah_pekan}</td><td style="text-align:center">${r.pekan_tidak_efektif}</td><td style="text-align:center"><strong>${r.pekan_efektif}</strong></td><td>${escapeHtml(r.kegiatan_madrasah)}</td></tr>`
                )
                .join('')}
              <tr class="summary-row">
                <td colspan="5" style="text-align:right">Total Hari &amp; Pekan Efektif (${escapeHtml(kaldikCakupan)})</td>
                <td style="text-align:center">${totalHari}</td>
                <td colspan="2"></td>
                <td style="text-align:center">${totalPekan}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
          <h2>Agenda Penting &amp; Hari Libur Madrasah</h2>
          <table style="font-size: 9pt;">
            <thead><tr><th style="width:22%">Tanggal</th><th style="width:12%">Semester</th><th style="width:18%">Kategori</th><th style="width:48%">Kegiatan / Keterangan</th></tr></thead>
            <tbody>
              ${kaldikAgenda
                .map(
                  (a) =>
                    `<tr><td>${escapeHtml(a.tanggal)}</td><td style="text-align:center">${escapeHtml(a.semester)}</td><td>${escapeHtml(a.kategori)}</td><td>${escapeHtml(a.kegiatan)}</td></tr>`
                )
                .join('')}
            </tbody>
          </table>
          ${kaldikCatatan ? `<h3>Catatan Kalender Pendidikan</h3><p>${escapeHtml(kaldikCatatan)}</p>` : ''}
        `,
      };
    }

    return {
      title: rpeJudul || `Rincian Pekan Efektif (RPE) ${rpeSemester}`,
      subtitle: `${subj} · ${kelasFaseText} · ${rpeMetrics.pekanEfektif} Pekan Efektif (${rpeMetrics.totalJamEfektif} JP)`,
      periodLabel: `${rpeSemester === '1 Tahun' ? '1 Tahun Pelajaran' : `Semester ${rpeSemester}`} · Tahun Pelajaran ${year?.tahun_pelajaran || '2026/2027'}`,
      html: `
        <table class="meta-table">
          <tr><td style="width:24%"><strong>Madrasah / Sekolah</strong></td><td style="width:26%">${escapeHtml(madrasah?.nama_madrasah || '—')}</td><td style="width:22%"><strong>Mata Pelajaran</strong></td><td>${escapeHtml(subj)}</td></tr>
          <tr><td><strong>Kelas / Fase</strong></td><td>${escapeHtml(kelasFaseText)}</td><td><strong>Semester / Tahun</strong></td><td>${escapeHtml(rpeSemester)} · ${escapeHtml(year?.tahun_pelajaran || '2026/2027')}</td></tr>
          <tr><td><strong>Guru Penyusun</strong></td><td>${escapeHtml(teacher?.nama_lengkap || '—')}</td><td><strong>Beban JP / Minggu</strong></td><td>${rpeJpPerMinggu} JP/minggu (${rpeHariEfektif} hari efektif)</td></tr>
        </table>
        <h2>A. Banyaknya Pekan dalam Periode</h2>
        <table style="font-size: 9pt;">
          <thead><tr><th style="width:12%">Semester</th><th style="width:20%">Bulan</th><th style="width:12%">Jml Pekan</th><th style="width:14%">Tidak Efektif</th><th style="width:12%">Pekan Efektif</th><th style="width:30%">Keterangan</th></tr></thead>
          <tbody>
            ${rpeMonthly
              .map(
                (r) =>
                  `<tr><td style="text-align:center">${escapeHtml(r.semester)}</td><td><strong>${escapeHtml(r.bulan)}</strong></td><td style="text-align:center">${r.jumlah_pekan}</td><td style="text-align:center">${r.pekan_tidak_efektif}</td><td style="text-align:center"><strong>${r.pekan_efektif}</strong></td><td>${escapeHtml(r.keterangan)}</td></tr>`
              )
              .join('')}
            <tr class="summary-row">
              <td colspan="2" style="text-align:right">Jumlah Total</td>
              <td style="text-align:center">${rpeMetrics.totalPekan}</td>
              <td style="text-align:center">${rpeMetrics.pekanTidakEfektif}</td>
              <td style="text-align:center">${rpeMetrics.pekanEfektif}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <h2>B. Rincian Pekan Tidak Efektif &amp; Perhitungan Jam Efektif</h2>
        <table style="font-size: 9pt;">
          <thead><tr><th style="width:14%">Semester</th><th style="width:22%">Bulan / Waktu</th><th style="width:48%">Kegiatan / Penyebab</th><th style="width:16%">Jumlah Pekan</th></tr></thead>
          <tbody>
            ${rpeNonEffective
              .map(
                (t) =>
                  `<tr><td style="text-align:center">${escapeHtml(t.semester)}</td><td>${escapeHtml(t.bulan)}</td><td>${escapeHtml(t.kegiatan)}</td><td style="text-align:center">${t.jumlah_pekan} pekan</td></tr>`
              )
              .join('')}
          </tbody>
        </table>
        <p style="margin-top:8px;"><strong>Perhitungan Jam Efektif:</strong> ${rpeMetrics.pekanEfektif} pekan efektif &times; ${rpeJpPerMinggu} JP/minggu = <strong>${rpeMetrics.totalJamEfektif} JP</strong> &minus; Jam Cadangan (${rpeMetrics.jamCadangan} JP) = <strong>${rpeMetrics.jamPembelajaranEfektif} JP Inti Pembelajaran</strong>.</p>
        <h2>C. Distribusi Alokasi Waktu ke Materi Pokok</h2>
        <table style="font-size: 9pt;">
          <thead><tr><th style="width:6%">No</th><th style="width:12%">Semester</th><th style="width:42%">Materi Pokok / Bab</th><th style="width:10%">Pekan</th><th style="width:12%">Alokasi JP</th><th style="width:18%">Bulan</th></tr></thead>
          <tbody>
            ${rpeDistribution
              .map(
                (d, idx) =>
                  `<tr><td style="text-align:center">${idx + 1}</td><td style="text-align:center">${escapeHtml(d.semester)}</td><td><strong>${escapeHtml(d.materi_pokok)}</strong></td><td style="text-align:center">${d.jumlah_pekan}</td><td style="text-align:center">${d.alokasi_jp} JP</td><td>${escapeHtml(d.bulan_pelaksanaan)}</td></tr>`
              )
              .join('')}
            <tr class="summary-row">
              <td colspan="4" style="text-align:right">Total JP Terdistribusi</td>
              <td style="text-align:center">${rpeMetrics.distributedJpSum} JP</td>
              <td>Target Inti: ${rpeMetrics.jamPembelajaranEfektif} JP</td>
            </tr>
          </tbody>
        </table>
        ${rpeCatatan ? `<h3>Catatan RPE</h3><p>${escapeHtml(rpeCatatan)}</p>` : ''}
      `,
    };
  }, [
    activeTab,
    kaldikJudul,
    kaldikFormat,
    kaldikCakupan,
    kaldikHariSekolah,
    kaldikMonthly,
    kaldikAgenda,
    kaldikCatatan,
    kaldikTotals,
    rpeJudul,
    rpeSemester,
    rpeJpPerMinggu,
    rpeHariEfektif,
    rpeMonthly,
    rpeNonEffective,
    rpeDistribution,
    rpeCatatan,
    rpeMetrics,
    subjects,
    classes,
    madrasahs,
    teachers,
    years,
    draftContext,
  ]);

  return (
    <>
      {/* ---------------- KALENDER PENDIDIKAN ---------------- */}
      {activeTab === 'program-kaldik' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generator Kalender Pendidikan Madrasah
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editingKaldikId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingKaldikId(undefined);
                        setKaldikDocId(null);
                        setKaldikJudul('');
                        setKaldikMonthly([]);
                        setKaldikAgenda([]);
                        setKaldikCatatan('');
                      }}
                      icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                      Buat Baru
                    </Button>
                  )}
                  <Button
                    loading={generating}
                    onClick={handleGenerateKaldik}
                    icon={<Sparkles className="h-4 w-4" />}
                  >
                    Susun Kaldik dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Cakupan Kalender"
                  value={kaldikCakupan}
                  onChange={(e) =>
                    setKaldikCakupan(e.target.value as '1 Tahun' | 'Ganjil' | 'Genap')
                  }
                  options={[
                    { value: '1 Tahun', label: '1 Tahun Pelajaran (Ganjil & Genap)' },
                    { value: 'Ganjil', label: 'Semester Ganjil (Jul–Des)' },
                    { value: 'Genap', label: 'Semester Genap (Jan–Jun)' },
                  ]}
                />
                <Select
                  label="Sistem Hari Belajar"
                  value={kaldikHariSekolah}
                  onChange={(e) =>
                    setKaldikHariSekolah(
                      e.target.value as '5 Hari (Senin–Jumat)' | '6 Hari (Senin–Sabtu)'
                    )
                  }
                  options={[
                    { value: '6 Hari (Senin–Sabtu)', label: '6 Hari (Senin–Sabtu)' },
                    { value: '5 Hari (Senin–Jumat)', label: '5 Hari (Senin–Jumat)' },
                  ]}
                />
                <Select
                  label="Format Hasil Generate"
                  value={kaldikFormat}
                  onChange={(e) => handleChangeKaldikFormat(e.target.value as KaldikOutputFormat)}
                  options={[
                    { value: 'kalender', label: 'Bentuk Kalender (Grid Bulanan + Keterangan)' },
                    { value: 'lengkap', label: 'Bentuk Kalender + Tabel Rekap Efektif' },
                    { value: 'tabel', label: 'Bentuk Tabel Rekap Efektif Saja' },
                  ]}
                />
                <Input
                  label="Judul Kalender Pendidikan"
                  placeholder="Misal: Kaldik MI Tahun Pelajaran 2026/2027"
                  value={kaldikJudul}
                  onChange={(e) => setKaldikJudul(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hari Efektif Ganjil</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kaldikTotals.hariGanjil} hr
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hari Efektif Genap</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {kaldikTotals.hariGenap} hr
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Pekan Efektif Ganjil</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                    {kaldikTotals.pekanGanjil} pkn
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Pekan Efektif Genap</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                    {kaldikTotals.pekanGenap} pkn
                  </p>
                </div>
              </div>

              {kaldikMonthly.length > 0 && (
                <div className="w-full overflow-x-auto py-1">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 min-w-[320px]">
                    <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
                      <button
                        type="button"
                        onClick={() => setKaldikViewTab('kalender')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          kaldikViewTab === 'kalender'
                            ? 'bg-white dark:bg-slate-900 text-[#0f764a] dark:text-emerald-400 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                        <span>Bentuk Kalender &amp; Keterangan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setKaldikViewTab('tabel')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          kaldikViewTab === 'tabel'
                            ? 'bg-white dark:bg-slate-900 text-[#0f764a] dark:text-emerald-400 shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <Table2 className="h-3.5 w-3.5 shrink-0" />
                        <span>Tabel Rekap &amp; Edit Data</span>
                      </button>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {kaldikFormat === 'lengkap'
                        ? 'Pratinjau cetak memuat Kalender Grid + Tabel Rekap'
                        : kaldikFormat === 'kalender'
                        ? 'Pratinjau cetak berbentuk Kalender Bulanan + Keterangan'
                        : 'Pratinjau cetak berbentuk Tabel Rekap Efektif'}
                    </span>
                  </div>
                </div>
              )}

              {kaldikMonthly.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Klik &ldquo;Susun Kaldik dengan AI&rdquo; atau tambahkan baris bulan untuk menyusun Kalender Pendidikan.
                </p>
              ) : kaldikViewTab === 'kalender' ? (
                <div className="space-y-4">
                  <KaldikCalendarGridView
                    monthlyRows={kaldikMonthly}
                    agendaItems={kaldikAgenda}
                    hariSekolah={kaldikHariSekolah}
                    tahunPelajaran={
                      (
                        years.find((y) => y.id === draftContext.academic_year_id) ??
                        years.find((y) => y.is_active) ??
                        years[0]
                      )?.tahun_pelajaran
                    }
                    catatan={kaldikCatatan}
                  />
                  {kaldikFormat !== 'lengkap' && (
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate('program-rpe')}
                        icon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        Lanjut Susun RPE dari Kaldik
                      </Button>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Monthly Breakdown Table (Editable, shown on tabel view or when Format Lengkap is active) */}
              {kaldikMonthly.length > 0 && (kaldikViewTab === 'tabel' || kaldikFormat === 'lengkap') && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Rekapitulasi Hari &amp; Pekan Efektif Bulanan ({kaldikMonthly.length} bulan)
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setKaldikMonthly((prev) => [
                          ...prev,
                          normalizeCalendarRow({
                            semester: 'Ganjil',
                            bulan: 'Juli',
                            tahun: '2026',
                            jumlah_hari_kalender: 31,
                            hari_minggu_libur: 4,
                            hari_libur_khusus: 1,
                            hari_efektif: 26,
                            jumlah_pekan: 5,
                            pekan_tidak_efektif: 1,
                            pekan_efektif: 4,
                            kegiatan_madrasah: '',
                          }),
                        ])
                      }
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Tambah Bulan
                    </Button>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="p-2 text-left w-24">Semester</th>
                          <th className="p-2 text-left w-28">Bulan</th>
                          <th className="p-2 text-left w-16">Tahun</th>
                          <th className="p-2 text-left w-16" title="Jumlah hari kalender">Hr Kal</th>
                          <th className="p-2 text-left w-16" title="Hari Ahad / akhir pekan libur">Libur</th>
                          <th className="p-2 text-left w-16" title="Hari libur nasional / khusus">Khs</th>
                          <th className="p-2 text-center w-16">Hr Ef</th>
                          <th className="p-2 text-left w-16">Pkn</th>
                          <th className="p-2 text-left w-16" title="Pekan tidak efektif">Tdk Ef</th>
                          <th className="p-2 text-center w-16">Pkn Ef</th>
                          <th className="p-2 text-left min-w-[160px]">Kegiatan Madrasah</th>
                          <th className="p-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {kaldikMonthly.map((row, idx) => (
                          <tr key={idx} className="align-top">
                            <td className="p-1.5">
                              <select
                                value={row.semester}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, semester: e.target.value as SemesterType } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs bg-white dark:bg-slate-900"
                              >
                                <option value="Ganjil">Ganjil</option>
                                <option value="Genap">Genap</option>
                              </select>
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.bulan}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, bulan: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.tahun}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, tahun: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={1}
                                max={31}
                                value={row.jumlah_hari_kalender}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeCalendarRow({
                                            ...r,
                                            jumlah_hari_kalender: Number(e.target.value) || 30,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0}
                                max={31}
                                value={row.hari_minggu_libur}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeCalendarRow({
                                            ...r,
                                            hari_minggu_libur: Number(e.target.value) || 0,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0}
                                max={31}
                                value={row.hari_libur_khusus}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeCalendarRow({
                                            ...r,
                                            hari_libur_khusus: Number(e.target.value) || 0,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2 text-center font-semibold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                              {row.hari_efektif}
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={1}
                                max={6}
                                value={row.jumlah_pekan}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeCalendarRow({
                                            ...r,
                                            jumlah_pekan: Number(e.target.value) || 4,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                min={0}
                                max={6}
                                value={row.pekan_tidak_efektif}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeCalendarRow({
                                            ...r,
                                            pekan_tidak_efektif: Number(e.target.value) || 0,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-1.5 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2 text-center font-semibold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                              {row.pekan_efektif}
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={row.kegiatan_madrasah}
                                onChange={(e) =>
                                  setKaldikMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, kegiatan_madrasah: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setKaldikMonthly((prev) => prev.filter((_, i) => i !== idx))
                                }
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
                </div>
              )}

              {/* Important Agenda Table */}
              {kaldikMonthly.length > 0 && (kaldikViewTab === 'tabel' || kaldikFormat === 'lengkap') && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Agenda Penting &amp; Hari Libur Madrasah ({kaldikAgenda.length} agenda)
                    </h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setKaldikAgenda((prev) => [
                          ...prev,
                          {
                            tanggal: '',
                            kegiatan: '',
                            semester: 'Ganjil',
                            kategori: 'Kegiatan Madrasah',
                          },
                        ])
                      }
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Tambah Agenda
                    </Button>
                  </div>

                  {kaldikAgenda.length > 0 && (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="p-2.5 text-left w-36">Tanggal / Rentang</th>
                            <th className="p-2.5 text-left w-24">Semester</th>
                            <th className="p-2.5 text-left w-40">Kategori</th>
                            <th className="p-2.5 text-left">Kegiatan / Keterangan</th>
                            <th className="p-2.5 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {kaldikAgenda.map((item, idx) => (
                            <tr key={idx}>
                              <td className="p-2">
                                <input
                                  type="text"
                                  value={item.tanggal}
                                  placeholder="14–19 Juli 2026"
                                  onChange={(e) =>
                                    setKaldikAgenda((prev) =>
                                      prev.map((a, i) => (i === idx ? { ...a, tanggal: e.target.value } : a))
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <select
                                  value={item.semester}
                                  onChange={(e) =>
                                    setKaldikAgenda((prev) =>
                                      prev.map((a, i) =>
                                        i === idx ? { ...a, semester: e.target.value as SemesterType } : a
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
                                <select
                                  value={item.kategori}
                                  onChange={(e) =>
                                    setKaldikAgenda((prev) =>
                                      prev.map((a, i) =>
                                        i === idx
                                          ? { ...a, kategori: e.target.value as CalendarAgendaCategory }
                                          : a
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs bg-white dark:bg-slate-900"
                                >
                                  <option value="Kegiatan Madrasah">Kegiatan Madrasah</option>
                                  <option value="Asesmen">Asesmen</option>
                                  <option value="Keagamaan">Keagamaan</option>
                                  <option value="Libur">Libur</option>
                                </select>
                              </td>
                              <td className="p-2">
                                <input
                                  type="text"
                                  value={item.kegiatan}
                                  onChange={(e) =>
                                    setKaldikAgenda((prev) =>
                                      prev.map((a, i) =>
                                        i === idx ? { ...a, kegiatan: e.target.value } : a
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setKaldikAgenda((prev) => prev.filter((_, i) => i !== idx))
                                  }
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

                  <Textarea
                    label="Catatan Kalender Pendidikan"
                    rows={2}
                    value={kaldikCatatan}
                    onChange={(e) => setKaldikCatatan(e.target.value)}
                    placeholder="Keterangan tambahan mengenai penetapan hari libur khusus, pondok Ramadhan, atau asesmen madrasah..."
                  />

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onNavigate('program-rpe')}
                      icon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Lanjut Susun RPE dari Kaldik
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {kaldikMonthly.length > 0 && (
              <AiRevisionBar
                status={kaldikStatus}
                onStatusChange={setKaldikStatus}
                onSave={handleSaveKaldik}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingKaldikId)}
                onDelete={() =>
                  editingKaldikId &&
                  setDeleteTarget({
                    kind: 'Kalender Pendidikan',
                    id: editingKaldikId,
                    judul: kaldikJudul,
                  })
                }
                saveLabel={editingKaldikId ? 'Perbarui Kaldik' : 'Simpan Kaldik'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Kalender Pendidikan Tersimpan ({kaldikList.length})
            </h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchTermChange(e.target.value)}
                placeholder="Cari Kalender Pendidikan..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredKaldik.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="Belum ada Kalender Pendidikan"
                description="Susun Kalender Pendidikan madrasah lalu simpan ke arsip."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {filteredKaldik.map((k) => (
                  <li
                    key={k.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => loadKaldikIntoEditor(k)}
                      className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                    >
                      <p
                        className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                          editingKaldikId === k.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {k.judul}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {k.semester_cakupan} ·{' '}
                        {k.total_hari_efektif_ganjil + k.total_hari_efektif_genap} hari ·{' '}
                        {k.total_pekan_efektif_ganjil + k.total_pekan_efektif_genap} pekan · {k.status}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {formatDateTimeId(k.updatedAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          kind: 'Kalender Pendidikan',
                          id: k.id,
                          judul: k.judul,
                        })
                      }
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

      {/* ---------------- RPE (RINCIAN PEKAN EFEKTIF) ---------------- */}
      {activeTab === 'program-rpe' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 min-w-0 space-y-5">
            <LineageSourceAlert
              upstream={rpeUpstream}
              regenerating={generating}
              onRegenerateFromParent={handleGenerateRPE}
              onAcknowledgeSync={() => handleSaveRPE(true)}
            />

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Generator Rincian Pekan Efektif (RPE)
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editingRpeId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingRpeId(undefined);
                        setRpeDocId(null);
                        setRpeJudul('');
                        setRpeMonthly([]);
                        setRpeNonEffective([]);
                        setRpeDistribution([]);
                        setRpeCatatan('');
                        setRpeUpstream(null);
                      }}
                      icon={<FilePlus2 className="h-3.5 w-3.5" />}
                    >
                      Buat Baru
                    </Button>
                  )}
                  {rpeKaldikId && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handlePullWeeksFromKaldik}
                      className="whitespace-nowrap shrink-0"
                    >
                      Tarik Pekan dari Kaldik
                    </Button>
                  )}
                  <Button
                    loading={generating}
                    onClick={handleGenerateRPE}
                    icon={<Sparkles className="h-4 w-4" />}
                  >
                    Susun RPE dengan AI
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="sm:col-span-2">
                  <Select
                    label="Sumber Kalender Pendidikan"
                    value={rpeKaldikId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setRpeKaldikId(id);
                      const k = kaldikList.find((item) => item.id === id);
                      if (k) {
                        const eff =
                          rpeSemester === 'Genap'
                            ? k.total_hari_efektif_genap
                            : rpeSemester === '1 Tahun'
                            ? k.total_hari_efektif_ganjil + k.total_hari_efektif_genap
                            : k.total_hari_efektif_ganjil;
                        if (eff > 0) setRpeHariEfektif(eff);
                      }
                    }}
                    placeholder="Pilih Kalender Pendidikan (opsional)..."
                    options={kaldikList.map((k) => ({
                      value: k.id,
                      label: `${k.judul} (${k.total_pekan_efektif_ganjil + k.total_pekan_efektif_genap} pkn)`,
                    }))}
                  />
                </div>
                <Select
                  label="Cakupan Semester"
                  value={rpeSemester}
                  onChange={(e) => {
                    const nextSem = e.target.value as 'Ganjil' | 'Genap' | '1 Tahun';
                    setRpeSemester(nextSem);
                    if (nextSem === 'Ganjil' || nextSem === 'Genap') {
                      setDraftContext((prev) => ({ ...prev, semester: nextSem }));
                    }
                    const k = kaldikList.find((item) => item.id === rpeKaldikId);
                    if (k) {
                      const eff =
                        nextSem === 'Genap'
                          ? k.total_hari_efektif_genap
                          : nextSem === '1 Tahun'
                          ? k.total_hari_efektif_ganjil + k.total_hari_efektif_genap
                          : k.total_hari_efektif_ganjil;
                      if (eff > 0) setRpeHariEfektif(eff);
                    }
                  }}
                  options={[
                    { value: 'Ganjil', label: 'Semester Ganjil' },
                    { value: 'Genap', label: 'Semester Genap' },
                    { value: '1 Tahun', label: '1 Tahun Penuh' },
                  ]}
                />
                <Input
                  label="JP / Minggu"
                  type="number"
                  min={1}
                  max={20}
                  value={rpeJpPerMinggu}
                  onChange={(e) =>
                    setRpeJpPerMinggu(Math.max(1, Math.min(20, Number(e.target.value) || 2)))
                  }
                />
                <Input
                  label="Jam Cadangan (JP)"
                  type="number"
                  min={0}
                  max={40}
                  value={rpeJamCadangan}
                  onChange={(e) =>
                    setRpeJamCadangan(Math.max(0, Math.min(40, Number(e.target.value) || 0)))
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <Input
                    label="Judul Dokumen RPE"
                    placeholder="Misal: Rincian Pekan Efektif Fikih Kelas 4 Semester Ganjil"
                    value={rpeJudul}
                    onChange={(e) => setRpeJudul(e.target.value)}
                  />
                </div>
                <Input
                  label="Hari Efektif"
                  type="number"
                  min={1}
                  max={300}
                  value={rpeHariEfektif}
                  onChange={(e) =>
                    setRpeHariEfektif(Math.max(1, Math.min(300, Number(e.target.value) || 96)))
                  }
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Pekan</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {rpeMetrics.totalPekan}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tidak Efektif</p>
                  <p className="text-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                    {rpeMetrics.pekanTidakEfektif}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Pekan Efektif</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                    {rpeMetrics.pekanEfektif} pkn
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 p-3">
                  <p className="text-[11px] font-medium text-[#0f764a] dark:text-emerald-400">Total JP Efektif</p>
                  <p className="text-lg font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                    {rpeMetrics.totalJamEfektif} JP
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">JP Inti Materi</p>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {rpeMetrics.jamPembelajaranEfektif} JP
                  </p>
                </div>
              </div>

              {/* 1. Monthly Weeks Table */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    1. Distribusi Jumlah Pekan per Bulan ({rpeMonthly.length} bulan)
                  </h3>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setRpeMonthly((prev) => [
                        ...prev,
                        normalizeRpeMonthRow({
                          semester: rpeSemester === 'Genap' ? 'Genap' : 'Ganjil',
                          bulan: rpeSemester === 'Genap' ? 'Januari' : 'Juli',
                          jumlah_pekan: 4,
                          pekan_tidak_efektif: 0,
                          pekan_efektif: 4,
                          keterangan: '',
                        }),
                      ])
                    }
                    icon={<Plus className="h-3.5 w-3.5" />}
                  >
                    Tambah Bulan
                  </Button>
                </div>

                {rpeMonthly.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    Pilih Kalender Pendidikan atau klik &ldquo;Susun RPE dengan AI&rdquo; untuk menghitung pekan efektif.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="p-2.5 text-left w-24">Semester</th>
                          <th className="p-2.5 text-left w-32">Bulan</th>
                          <th className="p-2.5 text-left w-20">Jml Pekan</th>
                          <th className="p-2.5 text-left w-24">Tidak Efektif</th>
                          <th className="p-2.5 text-center w-24">Pekan Efektif</th>
                          <th className="p-2.5 text-left">Keterangan</th>
                          <th className="p-2.5 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {rpeMonthly.map((row, idx) => (
                          <tr key={idx}>
                            <td className="p-2">
                              <select
                                value={row.semester}
                                onChange={(e) =>
                                  setRpeMonthly((prev) =>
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
                                value={row.bulan}
                                onChange={(e) =>
                                  setRpeMonthly((prev) =>
                                    prev.map((r, i) => (i === idx ? { ...r, bulan: e.target.value } : r))
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={1}
                                max={6}
                                value={row.jumlah_pekan}
                                onChange={(e) =>
                                  setRpeMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeRpeMonthRow({
                                            ...r,
                                            jumlah_pekan: Number(e.target.value) || 4,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="number"
                                min={0}
                                max={6}
                                value={row.pekan_tidak_efektif}
                                onChange={(e) =>
                                  setRpeMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? normalizeRpeMonthRow({
                                            ...r,
                                            pekan_tidak_efektif: Number(e.target.value) || 0,
                                          })
                                        : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                              />
                            </td>
                            <td className="p-2 text-center font-semibold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                              {row.pekan_efektif}
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                value={row.keterangan}
                                onChange={(e) =>
                                  setRpeMonthly((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, keterangan: e.target.value } : r
                                    )
                                  )
                                }
                                className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                              />
                            </td>
                            <td className="p-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setRpeMonthly((prev) => prev.filter((_, i) => i !== idx))
                                }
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

              {/* 2. Non-effective weeks breakdown */}
              {rpeMonthly.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        2. Rincian Pekan Tidak Efektif
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Total terinci: {rpeMetrics.nonEffectiveSum} / {rpeMetrics.pekanTidakEfektif} pekan
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setRpeNonEffective((prev) => [
                          ...prev,
                          {
                            semester: rpeSemester === 'Genap' ? 'Genap' : 'Ganjil',
                            bulan: '',
                            kegiatan: '',
                            jumlah_pekan: 1,
                          },
                        ])
                      }
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Tambah Baris
                    </Button>
                  </div>

                  {rpeNonEffective.length > 0 && (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="p-2.5 text-left w-24">Semester</th>
                            <th className="p-2.5 text-left w-32">Bulan</th>
                            <th className="p-2.5 text-left">Kegiatan / Penyebab</th>
                            <th className="p-2.5 text-left w-24">Jml Pekan</th>
                            <th className="p-2.5 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {rpeNonEffective.map((row, idx) => (
                            <tr key={idx}>
                              <td className="p-2">
                                <select
                                  value={row.semester}
                                  onChange={(e) =>
                                    setRpeNonEffective((prev) =>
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
                                  value={row.bulan}
                                  onChange={(e) =>
                                    setRpeNonEffective((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, bulan: e.target.value } : r))
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="text"
                                  value={row.kegiatan}
                                  onChange={(e) =>
                                    setRpeNonEffective((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, kegiatan: e.target.value } : r))
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={12}
                                  value={row.jumlah_pekan}
                                  onChange={(e) =>
                                    setRpeNonEffective((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, jumlah_pekan: Math.max(0, Number(e.target.value) || 0) }
                                          : r
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                                />
                              </td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRpeNonEffective((prev) => prev.filter((_, i) => i !== idx))
                                  }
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
              )}

              {/* 3. Topic Allocation Table */}
              {rpeMonthly.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        3. Distribusi Materi ke Pekan &amp; JP
                      </h3>
                      <span className="text-xs font-medium text-[#0f764a] dark:text-emerald-400 tabular-nums">
                        Terbagi: {rpeMetrics.distributedJpSum} / {rpeMetrics.jamPembelajaranEfektif} JP Inti
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setRpeDistribution((prev) => [
                          ...prev,
                          {
                            no: prev.length + 1,
                            semester: rpeSemester === 'Genap' ? 'Genap' : 'Ganjil',
                            materi_pokok: '',
                            jumlah_pekan: 2,
                            alokasi_jp: 2 * Math.max(1, rpeJpPerMinggu),
                            bulan_pelaksanaan: '',
                          },
                        ])
                      }
                      icon={<Plus className="h-3.5 w-3.5" />}
                    >
                      Tambah Materi
                    </Button>
                  </div>

                  {rpeDistribution.length > 0 && (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                          <tr>
                            <th className="p-2.5 text-left w-24">Semester</th>
                            <th className="p-2.5 text-left">Materi Pokok / Bab</th>
                            <th className="p-2.5 text-left w-20">Pekan</th>
                            <th className="p-2.5 text-left w-20">JP</th>
                            <th className="p-2.5 text-left w-36">Bulan Pelaksanaan</th>
                            <th className="p-2.5 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {rpeDistribution.map((row, idx) => (
                            <tr key={idx}>
                              <td className="p-2">
                                <select
                                  value={row.semester}
                                  onChange={(e) =>
                                    setRpeDistribution((prev) =>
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
                                    setRpeDistribution((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, materi_pokok: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  value={row.jumlah_pekan}
                                  onChange={(e) => {
                                    const weeks = Math.max(0, Number(e.target.value) || 0);
                                    setRpeDistribution((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? {
                                              ...r,
                                              jumlah_pekan: weeks,
                                              alokasi_jp: weeks * Math.max(1, rpeJpPerMinggu),
                                            }
                                          : r
                                      )
                                    );
                                  }}
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="number"
                                  min={0}
                                  max={300}
                                  value={row.alokasi_jp}
                                  onChange={(e) =>
                                    setRpeDistribution((prev) =>
                                      prev.map((r, i) =>
                                        i === idx
                                          ? { ...r, alokasi_jp: Math.max(0, Number(e.target.value) || 0) }
                                          : r
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs tabular-nums"
                                />
                              </td>
                              <td className="p-2">
                                <input
                                  type="text"
                                  value={row.bulan_pelaksanaan}
                                  onChange={(e) =>
                                    setRpeDistribution((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, bulan_pelaksanaan: e.target.value } : r
                                      )
                                    )
                                  }
                                  className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1.5 text-xs"
                                />
                              </td>
                              <td className="p-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRpeDistribution((prev) => prev.filter((_, i) => i !== idx))
                                  }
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

                  <Textarea
                    label="Catatan RPE"
                    rows={2}
                    value={rpeCatatan}
                    onChange={(e) => setRpeCatatan(e.target.value)}
                    placeholder="Keterangan pemanfaatan jam cadangan, pengayaan, atau penyesuaian kalender madrasah..."
                  />

                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onNavigate('program-promes')}
                      icon={<ArrowRight className="h-3.5 w-3.5" />}
                    >
                      Lanjut Susun PROMES
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {rpeMonthly.length > 0 && (
              <AiRevisionBar
                status={rpeStatus}
                onStatusChange={setRpeStatus}
                onSave={() => handleSaveRPE(false)}
                saving={saving}
                onRevise={handleReviseActive}
                revising={revising}
                onPrint={() => setPrintOpen(true)}
                canDelete={Boolean(editingRpeId)}
                onDelete={() =>
                  editingRpeId &&
                  setDeleteTarget({ kind: 'RPE', id: editingRpeId, judul: rpeJudul })
                }
                saveLabel={editingRpeId ? 'Perbarui RPE' : 'Simpan RPE'}
              />
            )}
          </div>

          <aside className="xl:col-span-4 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 h-fit">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              RPE Tersimpan ({rpeList.length})
            </h2>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => onSearchTermChange(e.target.value)}
                placeholder="Cari RPE..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 pl-9 pr-3 py-2 text-xs focus:border-[#0f764a] focus:outline-none"
              />
            </div>

            {loadingList ? (
              <LoadingState rows={3} />
            ) : filteredRpe.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="h-5 w-5" />}
                title="Belum ada RPE tersimpan"
                description="Susun Rincian Pekan Efektif lalu simpan ke arsip."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {filteredRpe.map((r) => {
                  const parentKaldik = r.kaldik_id
                    ? kaldikList.find((k) => k.id === r.kaldik_id)
                    : undefined;
                  const parentChanged =
                    parentKaldik &&
                    (!r.source_updated_at ||
                      new Date(parentKaldik.updatedAt).getTime() >
                        new Date(r.source_updated_at).getTime() + 1000);
                  return (
                    <li
                      key={r.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => loadRpeIntoEditor(r)}
                        className="text-left w-full min-w-0 flex-1 cursor-pointer group"
                      >
                        <p
                          className={`text-sm font-semibold break-words line-clamp-2 group-hover:text-[#0f764a] ${
                            editingRpeId === r.id ? 'text-[#0f764a] dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {r.judul}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {r.semester} · {r.pekan_efektif} pkn · {r.total_jam_efektif} JP · {r.status}
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            parentChanged
                              ? 'font-semibold text-amber-700 dark:text-amber-400'
                              : parentKaldik
                              ? 'text-[#0f764a] dark:text-emerald-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {parentChanged
                            ? `Kaldik induk diperbarui (${parentKaldik.judul})`
                            : parentKaldik
                            ? `Selaras Kaldik: ${parentKaldik.judul}`
                            : 'Belum terhubung ke Kaldik induk'}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {formatDateTimeId(r.updatedAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'RPE', id: r.id, judul: r.judul })
                        }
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
        kaldikExport={'kaldikExport' in printPayload ? printPayload.kaldikExport : undefined}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={`Hapus ${deleteTarget?.kind || 'Dokumen'}?`}
        description={`Apakah Anda yakin ingin menghapus "${deleteTarget?.judul || ''}"?`}
      />
    </>
  );
}
