import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Gamepad2,
  Globe,
  Layers,
  Link2,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, ensureFirestoreConnection, timestampToIso } from '../lib/firebase';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select, type SelectGroup, type SelectOption } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { classService } from '../services/classService';
import { curriculumDataService } from '../services/curriculumDataService';
import { learningGameService } from '../services/learningGameService';
import { subjectService } from '../services/subjectService';
import type {
  AtpItem,
  DocumentBlock,
  FaseType,
  GlossaryEntry,
  LearningGame,
  LearningGameDifficulty,
  LearningGamePublishStatus,
  LearningGameQuestion,
  LearningGameSourceCollection,
  LearningGameType,
  LearningObjective,
  LearningSequence,
  SchoolClass,
  Subject,
  TeachingMaterial,
  TeachingModule,
  TpItem,
} from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';
import { generateQrDataUrl, triggerBlobDownload, dataUrlToUint8Array } from '../utils/barcodeAttendance';

export type LearningGameRecord = LearningGame;

export interface LearningGameSession {
  id: string;
  game_id: string;
  game_code: string;
  teacher_uid?: string;
  nama_siswa: string;
  kelas: string;
  jawaban_peserta?: Record<string, number | string>;
  skor: number;
  jumlah_benar: number;
  jumlah_salah: number;
  waktu_mulai?: string;
  waktu_selesai?: string;
  status_penyelesaian?: string;
  createdAt: string;
  updatedAt: string;
}

function mapSessionDoc(docId: string, raw: Record<string, unknown>): LearningGameSession {
  const createdIso = timestampToIso(raw.createdAt || raw.waktu_selesai);
  return {
    id: docId,
    game_id: String(raw.game_id || ''),
    game_code: String(raw.game_code || ''),
    teacher_uid: raw.teacher_uid ? String(raw.teacher_uid) : undefined,
    nama_siswa: String(raw.nama_siswa || 'Peserta'),
    kelas: String(raw.kelas || '—'),
    jawaban_peserta:
      raw.jawaban_peserta && typeof raw.jawaban_peserta === 'object'
        ? (raw.jawaban_peserta as Record<string, number | string>)
        : undefined,
    skor: Number.isFinite(Number(raw.skor)) ? Number(raw.skor) : 0,
    jumlah_benar: Number.isFinite(Number(raw.jumlah_benar)) ? Number(raw.jumlah_benar) : 0,
    jumlah_salah: Number.isFinite(Number(raw.jumlah_salah)) ? Number(raw.jumlah_salah) : 0,
    waktu_mulai: typeof raw.waktu_mulai === 'string' ? raw.waktu_mulai : undefined,
    waktu_selesai: typeof raw.waktu_selesai === 'string' ? raw.waktu_selesai : createdIso,
    status_penyelesaian: String(raw.status_penyelesaian || 'Selesai'),
    createdAt: createdIso,
    updatedAt: timestampToIso(raw.updatedAt || raw.createdAt),
  };
}

function isStudentAnswerCorrect(
  q: LearningGameQuestion,
  studentAns: number | string | undefined
): boolean {
  if (studentAns === undefined || studentAns === null || studentAns === '') {
    return false;
  }
  const opts = q.opsi && q.opsi.length > 0 ? q.opsi : ['Benar', 'Salah'];
  const correctAns = q.jawaban_benar;
  if (typeof correctAns === 'number') {
    return Number(studentAns) === correctAns;
  }
  const normalizedCorrect = String(correctAns ?? '').trim().toLowerCase();
  if (!normalizedCorrect) return false;
  if (typeof studentAns === 'number' || /^\d+$/.test(String(studentAns))) {
    const idx = Number(studentAns);
    const selectedText = String(opts[idx] ?? '').trim().toLowerCase();
    return selectedText === normalizedCorrect || String(idx) === normalizedCorrect;
  }
  return String(studentAns).trim().toLowerCase() === normalizedCorrect;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchSessionsForTeacherGames(
  teacherGames: LearningGameRecord[]
): Promise<LearningGameSession[]> {
  if (teacherGames.length === 0) return [];
  await ensureFirestoreConnection();
  const gameIds = Array.from(new Set(teacherGames.map((g) => g.id).filter(Boolean)));
  const gameCodes = Array.from(
    new Set(teacherGames.map((g) => g.game_code?.trim().toUpperCase()).filter(Boolean))
  );
  const byId = new Map<string, LearningGameSession>();

  const queries = [
    ...chunkArray(gameIds, 30).map((chunk) =>
      getDocs(
        query(collection(db, 'learning_game_sessions'), where('game_id', 'in', chunk), limit(500))
      )
    ),
    ...chunkArray(gameCodes, 30).map((chunk) =>
      getDocs(
        query(collection(db, 'learning_game_sessions'), where('game_code', 'in', chunk), limit(500))
      )
    ),
  ];

  const snapshots = await Promise.allSettled(queries);
  for (const res of snapshots) {
    if (res.status === 'fulfilled') {
      res.value.forEach((snapDoc) => {
        byId.set(snapDoc.id, mapSessionDoc(snapDoc.id, snapDoc.data() as Record<string, unknown>));
      });
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

interface LearningGameCenterPageProps {
  onNavigate?: (route: AppRouteKey) => void;
}

const GAME_TYPES: Array<{ id: LearningGameType; label: string; desc: string }> = [
  { id: 'kuis_pilihan_ganda', label: 'Kuis Pilihan Ganda', desc: 'Uji pemahaman dengan pilihan opsi A-D' },
  { id: 'benar_salah', label: 'Benar / Salah (True-False)', desc: 'Tantangan pernyataan cepat' },
  { id: 'cocokkan_pasangan', label: 'Cocokkan Pasangan', desc: 'Menghubungkan istilah dan arti' },
  { id: 'teka_teki_kata', label: 'Teka-Teki Kata / Glosarium', desc: 'Menyusun huruf atau tebakan kata' },
  { id: 'roda_keberuntungan', label: 'Roda Keberuntungan (Spin Wheel)', desc: 'Undian interaktif soal & tantangan' },
  { id: 'memory_card', label: 'Memory Card Matching', desc: 'Mencocokkan kartu istilah & makna' },
  { id: 'petualangan_edukasi', label: 'Petualangan Edukasi (Quest)', desc: 'Misi berantai tingkat madrasah' },
];

const GAME_TYPE_OPTIONS: SelectOption[] = GAME_TYPES.map((gt) => ({
  value: gt.id,
  label: `${gt.label} — ${gt.desc}`,
}));

const QUESTION_COUNT_OPTIONS: SelectOption[] = [
  { value: '5', label: '5 Soal (Cepat)' },
  { value: '10', label: '10 Soal (Standar)' },
  { value: '15', label: '15 Soal (Lengkap)' },
  { value: '20', label: '20 Soal (Tantangan)' },
];

const DIFFICULTY_OPTIONS: SelectOption[] = [
  { value: 'Mudah', label: 'Mudah (Dasar & Visual)' },
  { value: 'Sedang', label: 'Sedang (Standar Kurikulum)' },
  { value: 'Menantang', label: 'Menantang (Analitis / HOTS)' },
];

const FASE_OPTIONS: SelectOption[] = [
  { value: 'A', label: 'Fase A (Kelas 1–2 MI)' },
  { value: 'B', label: 'Fase B (Kelas 3–4 MI)' },
  { value: 'C', label: 'Fase C (Kelas 5–6 MI)' },
];

const PUBLISH_STATUS_OPTIONS: SelectOption[] = [
  { value: 'Draft', label: 'Draft (Disimpan Guru)' },
  { value: 'Publik', label: 'Publik (Siap Token Siswa)' },
  { value: 'Diarsipkan', label: 'Diarsipkan' },
];

function getGameTypeLabel(type: LearningGameType): string {
  return GAME_TYPES.find((g) => g.id === type)?.label || type;
}

function getModuleSummaryTopic(mod: TeachingModule): string {
  const topics = Array.isArray(mod.kegiatan_pembelajaran)
    ? mod.kegiatan_pembelajaran.map((k) => k.topik?.trim()).filter(Boolean)
    : [];
  return topics.length > 0 ? topics.slice(0, 3).join('; ') : mod.judul;
}

function buildQuestionsFromSources(params: {
  jenisGame: LearningGameType;
  jumlahSoal: number;
  kesulitan: LearningGameDifficulty;
  subjectName: string;
  materiText: string;
  tpText: string;
  tpItems: Array<{ kode_tp?: string; materi?: string; tujuan: string; indikator?: string }>;
  selectedModule: TeachingModule | null;
  selectedMaterial: TeachingMaterial | null;
}): LearningGameQuestion[] {
  const {
    jenisGame,
    jumlahSoal,
    kesulitan,
    subjectName,
    materiText,
    tpText,
    tpItems,
    selectedModule,
    selectedMaterial,
  } = params;

  const targetCount = Math.min(Math.max(1, jumlahSoal), 20);
  const questions: LearningGameQuestion[] = [];

  const glossaryPool: GlossaryEntry[] = [
    ...(Array.isArray(selectedMaterial?.glosarium) ? selectedMaterial.glosarium : []),
    ...(Array.isArray(selectedModule?.glosarium) ? selectedModule.glosarium : []),
  ].filter((g) => g?.istilah?.trim() && g?.arti?.trim());

  const latihanPool = Array.isArray(selectedMaterial?.latihan_soal)
    ? selectedMaterial.latihan_soal.filter((l) => l?.soal?.trim())
    : [];

  const pemantikPool = Array.isArray(selectedModule?.pertanyaan_pemantik)
    ? selectedModule.pertanyaan_pemantik.filter((p) => p?.trim())
    : [];

  const focusPoints: Array<{ title: string; detail: string; hint: string }> = [];

  for (const l of latihanPool) {
    focusPoints.push({
      title: l.soal.trim(),
      detail: l.petunjuk_jawaban?.trim() || `Sesuai materi ${materiText}`,
      hint: `Sumber latihan Bahan Ajar "${selectedMaterial?.judul || materiText}"`,
    });
  }

  for (const g of glossaryPool) {
    focusPoints.push({
      title: `Apa makna dari istilah "${g.istilah.trim()}" dalam ${materiText}?`,
      detail: g.arti.trim(),
      hint: `Istilah kunci (${g.istilah.trim()}) dari glosarium pembelajaran.`,
    });
  }

  for (const item of tpItems) {
    focusPoints.push({
      title: item.materi?.trim()
        ? `Penerapan konsep "${item.materi.trim()}" (${item.kode_tp || 'TP'})`
        : item.tujuan.trim(),
      detail: item.indikator?.trim() || item.tujuan.trim(),
      hint: `Mengacu pada ${item.kode_tp ? `${item.kode_tp}: ` : ''}${item.tujuan.trim()}`,
    });
  }

  for (const p of pemantikPool) {
    focusPoints.push({
      title: p.trim(),
      detail: selectedModule?.pemahaman_bermakna?.trim() || tpText,
      hint: `Pertanyaan pemantik dari Modul Ajar "${selectedModule?.judul || materiText}"`,
    });
  }

  if (focusPoints.length === 0) {
    focusPoints.push({
      title: `Pemahaman inti materi ${materiText} (${subjectName})`,
      detail: tpText,
      hint: `Disusun berdasarkan Tujuan Pembelajaran: ${tpText}`,
    });
  }

  for (let i = 0; i < targetCount; i++) {
    const src = focusPoints[i % focusPoints.length];
    const num = i + 1;

    if (jenisGame === 'benar_salah') {
      const isTrueStatement = i % 2 === 0;
      const statement = isTrueStatement
        ? `Pernyataan ${num} (${kesulitan}): ${src.detail}`
        : `Pernyataan ${num} (${kesulitan}): Materi "${materiText}" pada ${subjectName} tidak berkaitan dengan ${tpText}.`;
      questions.push({
        pertanyaan: statement,
        opsi: ['Benar', 'Salah'],
        jawaban_benar: isTrueStatement ? 0 : 1,
        pembahasan: `${src.hint}. Pernyataan tersebut bernilai ${isTrueStatement ? 'Benar' : 'Salah'}.`,
      });
      continue;
    }

    if (
      jenisGame === 'cocokkan_pasangan' ||
      jenisGame === 'memory_card' ||
      jenisGame === 'teka_teki_kata'
    ) {
      const gloss = glossaryPool[i % Math.max(1, glossaryPool.length)];
      if (gloss) {
        const distractors = glossaryPool
          .filter((g) => g.istilah !== gloss.istilah)
          .slice(0, 3)
          .map((g) => g.arti);
        while (distractors.length < 3) {
          distractors.push(`Konsep lain di luar pengertian ${gloss.istilah}`);
        }
        questions.push({
          pertanyaan:
            jenisGame === 'teka_teki_kata'
              ? `[${num}] Istilah apakah yang sesuai dengan petunjuk: "${gloss.arti}"?`
              : `[${num}] Pasangkan istilah "${gloss.istilah}" dengan arti yang paling tepat!`,
          opsi: [gloss.arti, ...distractors],
          jawaban_benar: jenisGame === 'teka_teki_kata' ? gloss.istilah : 0,
          pembahasan: `${gloss.istilah}: ${gloss.arti} (${src.hint}).`,
        });
        continue;
      }
    }

    const otherDetails = focusPoints
      .filter((fp) => fp.detail !== src.detail)
      .slice(0, 3)
      .map((fp) => fp.detail);
    while (otherDetails.length < 3) {
      const fallbackIdx = otherDetails.length + 1;
      otherDetails.push(
        fallbackIdx === 1
          ? `Pernyataan kurang tepat tentang ${materiText}`
          : fallbackIdx === 2
          ? `Contoh yang tidak mencerminkan tujuan pembelajaran`
          : `Bukan bagian utama dari ${subjectName}`
      );
    }

    questions.push({
      pertanyaan: `[Soal ${num} · ${kesulitan}] ${src.title}`,
      opsi: [src.detail, ...otherDetails],
      jawaban_benar: 0,
      pembahasan: `${src.hint}.`,
    });
  }

  return questions;
}

export function LearningGameCenterPage({ onNavigate }: LearningGameCenterPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    loadingMaster,
    subjects: contextSubjects,
    draftContext,
    setActiveSubject,
    refreshWorkspaceData,
  } = useLearningContext();
  const lastSyncedContextSubjectRef = useRef<string>(draftContext.subject_id ?? '');
  const latestContextSubjectIdRef = useRef<string>(draftContext.subject_id ?? '');
  useEffect(() => {
    latestContextSubjectIdRef.current = draftContext.subject_id ?? '';
  }, [draftContext.subject_id]);

  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'generator' | 'bank' | 'templates' | 'analytics'
  >('dashboard');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [partialWarnings, setPartialWarnings] = useState<string[]>([]);

  // Real Firestore data from SIPENA MI services
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [tpList, setTpList] = useState<LearningObjective[]>([]);
  const [atpList, setAtpList] = useState<LearningSequence[]>([]);
  const [modules, setModules] = useState<TeachingModule[]>([]);
  const [materials, setMaterials] = useState<TeachingMaterial[]>([]);
  const [games, setGames] = useState<LearningGameRecord[]>([]);
  const [sessions, setSessions] = useState<LearningGameSession[]>([]);
  const [analyticsGameFilter, setAnalyticsGameFilter] = useState('');
  const [analyticsSearch, setAnalyticsSearch] = useState('');
  const [kkmThreshold, setKkmThreshold] = useState(75);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [analyticsPrintOpen, setAnalyticsPrintOpen] = useState(false);

  // Generator form state (linked by ID)
  const [genJudul, setGenJudul] = useState('');
  const [genClassId, setGenClassId] = useState('');
  const [genFallbackFase, setGenFallbackFase] = useState<FaseType>('B');
  const [genSubjectId, setGenSubjectId] = useState('');
  const [includeAllClassesInFase, setIncludeAllClassesInFase] = useState(false);
  const [genCurriculumRef, setGenCurriculumRef] = useState(''); // 'tp:<id>' | 'atp:<id>' | ''
  const [genObjectiveItemKey, setGenObjectiveItemKey] = useState('0'); // 'ALL' | '0' | '1' ...
  const [genMaterialRef, setGenMaterialRef] = useState(''); // 'module:<id>' | 'material:<id>' | ''
  const [genCustomMateriFocus, setGenCustomMateriFocus] = useState('');
  const [genJenisGame, setGenJenisGame] = useState<LearningGameType>('kuis_pilihan_ganda');
  const [genJumlahSoal, setGenJumlahSoal] = useState(5);
  const [genKesulitan, setGenKesulitan] = useState<LearningGameDifficulty>('Sedang');
  const [savingGame, setSavingGame] = useState(false);

  // Bank filter & search
  const [bankSearch, setBankSearch] = useState('');
  const [bankSubjectFilter, setBankSubjectFilter] = useState('');
  const [bankStatusFilter, setBankStatusFilter] = useState('');

  // Reopen / Edit / Preview Modal state
  const [selectedGame, setSelectedGame] = useState<LearningGameRecord | null>(null);
  const [modalTab, setModalTab] = useState<'detail' | 'play'>('detail');
  const [editJudul, setEditJudul] = useState('');
  const [editMateri, setEditMateri] = useState('');
  const [editStatus, setEditStatus] = useState<LearningGamePublishStatus>('Draft');
  const [editWaktuDetik, setEditWaktuDetik] = useState(30);
  const [editQuestions, setEditQuestions] = useState<LearningGameQuestion[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Teacher preview quiz runner
  const [playIdx, setPlayIdx] = useState(0);
  const [playSelectedAnswer, setPlaySelectedAnswer] = useState<number | null>(null);
  const [playScore, setPlayScore] = useState(0);
  const [playFinished, setPlayFinished] = useState(false);

  // Delete dialog
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // QR Code & Share Modal state
  const [qrGameTarget, setQrGameTarget] = useState<LearningGameRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [prodBaseUrl, setProdBaseUrl] = useState<string>(() => {
    return localStorage.getItem('sipena_prod_url') || import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin;
  });

  useEffect(() => {
    if (qrGameTarget) {
      const base = prodBaseUrl.trim() || window.location.origin;
      const playUrl = `${base.replace(/\/+$/, '')}/#/play/${qrGameTarget.game_code}`;
      generateQrDataUrl(playUrl, 260)
        .then(setQrDataUrl)
        .catch(() => setQrDataUrl(''));
    } else {
      setQrDataUrl('');
    }
  }, [qrGameTarget, prodBaseUrl]);

  const loadData = useCallback(
    async (isManualRefresh = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);
      setPartialWarnings([]);

      try {
        const results = await Promise.allSettled([
          classService.listRaw(user.uid),
          subjectService.list(user.uid),
          curriculumDataService.listTP(user.uid),
          curriculumDataService.listATP(user.uid),
          curriculumDataService.listModules(user.uid),
          curriculumDataService.listMaterials(user.uid),
          learningGameService.list(user.uid),
        ]);

        const labels = [
          'Data Kelas',
          'Mata Pelajaran',
          'Tujuan Pembelajaran (TP)',
          'Alur Tujuan Pembelajaran (ATP)',
          'Modul Ajar',
          'Bahan Ajar',
          'Bank Game Pembelajaran',
        ];

        const warnings: string[] = [];
        results.forEach((r, idx) => {
          if (r.status === 'rejected') {
            warnings.push(`${labels[idx]}: ${extractErrorMessage(r.reason)}`);
          }
        });

        if (results.every((r) => r.status === 'rejected')) {
          throw (results[0] as PromiseRejectedResult).reason;
        }

        const cls = results[0].status === 'fulfilled' ? results[0].value : [];
        const subjs = results[1].status === 'fulfilled' ? results[1].value : [];
        const tps = results[2].status === 'fulfilled' ? results[2].value : [];
        const atps = results[3].status === 'fulfilled' ? results[3].value : [];
        const mods = results[4].status === 'fulfilled' ? results[4].value : [];
        const mats = results[5].status === 'fulfilled' ? results[5].value : [];
        const loadedGames = results[6].status === 'fulfilled' ? results[6].value : [];

        setClasses(cls);
        setSubjects(subjs);
        setTpList(tps);
        setAtpList(atps);
        setModules(mods);
        setMaterials(mats);
        setGames(loadedGames);
        try {
          const loadedSessions = await fetchSessionsForTeacherGames(loadedGames);
          setSessions(loadedSessions);
        } catch (sessionErr) {
          console.warn('Gagal memuat sesi permainan siswa:', sessionErr);
        }
        setPartialWarnings(warnings);

        // Preserve valid selections or pick first real item from Firestore
        setGenClassId((prev) => {
          if (prev && cls.some((c) => c.id === prev)) return prev;
          return cls[0]?.id ?? '';
        });
        setGenSubjectId((prev) => {
          const ctxSubjId = latestContextSubjectIdRef.current;
          if (ctxSubjId && subjs.some((s) => s.id === ctxSubjId)) {
            lastSyncedContextSubjectRef.current = ctxSubjId;
            return ctxSubjId;
          }
          if (prev && subjs.some((s) => s.id === prev)) return prev;
          return subjs[0]?.id ?? '';
        });

        if (isManualRefresh) {
          showToast({
            variant: warnings.length > 0 ? 'info' : 'success',
            title: 'Data SIPENA MI Disinkronkan',
            description:
              warnings.length > 0
                ? 'Sebagian data dimuat ulang dengan peringatan.'
                : `${cls.length} kelas, ${subjs.length} mapel, ${tps.length} TP, ${atps.length} ATP, ${mods.length} modul, ${mats.length} bahan ajar, dan ${loadedGames.length} game siap digunakan.`,
          });
        }
      } catch (err) {
        setLoadError(extractErrorMessage(err, 'Gagal memuat data Learning Game Center dari Firestore.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, showToast]
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (!loadingMaster) {
      setSubjects(contextSubjects);
    }
  }, [loadingMaster, contextSubjects]);

  useEffect(() => {
    if (subjects.length === 0) {
      if (genSubjectId) setGenSubjectId('');
      return;
    }
    const contextValid = Boolean(
      draftContext.subject_id && subjects.some((s) => s.id === draftContext.subject_id)
    );
    const localValid = Boolean(genSubjectId && subjects.some((s) => s.id === genSubjectId));
    const contextChanged = draftContext.subject_id !== lastSyncedContextSubjectRef.current;

    if (contextValid && (!localValid || contextChanged)) {
      lastSyncedContextSubjectRef.current = draftContext.subject_id ?? '';
      setGenSubjectId(draftContext.subject_id ?? '');
    } else if (!localValid) {
      setGenSubjectId(subjects[0].id);
    }
  }, [subjects, draftContext.subject_id, genSubjectId]);

  // Real-time live sync for student game sessions from Firestore
  const gameIdsKey = useMemo(
    () => games.map((g) => g.id).filter(Boolean).sort().join(','),
    [games]
  );
  const gameCodesKey = useMemo(
    () =>
      Array.from(new Set(games.map((g) => g.game_code?.trim().toUpperCase()).filter(Boolean)))
        .sort()
        .join(','),
    [games]
  );

  useEffect(() => {
    if (!user || (!gameIdsKey && !gameCodesKey)) {
      setSessions([]);
      return;
    }

    const ids = gameIdsKey ? gameIdsKey.split(',').filter(Boolean) : [];
    const codes = gameCodesKey ? gameCodesKey.split(',').filter(Boolean) : [];
    const bucketMap = new Map<string, LearningGameSession[]>();
    const unsubscribes: Array<() => void> = [];

    const emitMerged = () => {
      const merged = new Map<string, LearningGameSession>();
      bucketMap.forEach((list) => {
        for (const item of list) {
          merged.set(item.id, item);
        }
      });
      const sorted = Array.from(merged.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
      setSessions(sorted);
    };

    chunkArray(ids, 30).forEach((chunk, idx) => {
      const key = `id_${idx}`;
      const q = query(
        collection(db, 'learning_game_sessions'),
        where('game_id', 'in', chunk),
        limit(500)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          bucketMap.set(
            key,
            snap.docs.map((d) => mapSessionDoc(d.id, d.data() as Record<string, unknown>))
          );
          emitMerged();
        },
        (err) => {
          console.warn('Listener sesi game (game_id) gagal:', err);
        }
      );
      unsubscribes.push(unsub);
    });

    chunkArray(codes, 30).forEach((chunk, idx) => {
      const key = `code_${idx}`;
      const q = query(
        collection(db, 'learning_game_sessions'),
        where('game_code', 'in', chunk),
        limit(500)
      );
      const unsub = onSnapshot(
        q,
        (snap) => {
          bucketMap.set(
            key,
            snap.docs.map((d) => mapSessionDoc(d.id, d.data() as Record<string, unknown>))
          );
          emitMerged();
        },
        (err) => {
          console.warn('Listener sesi game (game_code) gagal:', err);
        }
      );
      unsubscribes.push(unsub);
    });

    return () => {
      unsubscribes.forEach((u) => u());
    };
  }, [user, gameIdsKey, gameCodesKey]);

  const handleManualReload = async () => {
    await Promise.all([refreshWorkspaceData(), loadData(true)]);
  };

  // Lookup maps for zero-duplication relational display
  const classMap = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const subjectMap = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);
  const tpMap = useMemo(() => new Map(tpList.map((t) => [t.id, t])), [tpList]);
  const atpMap = useMemo(() => new Map(atpList.map((a) => [a.id, a])), [atpList]);
  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.id, m])), [modules]);
  const materialMap = useMemo(() => new Map(materials.map((m) => [m.id, m])), [materials]);

  // Selected class & subject
  const selectedClass = useMemo(
    () => classes.find((c) => c.id === genClassId) ?? null,
    [classes, genClassId]
  );
  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === genSubjectId) ?? null,
    [subjects, genSubjectId]
  );
  const activeFase: FaseType = selectedClass?.fase ?? genFallbackFase;

  const matchesClassAndSubject = useCallback(
    (doc: { subject_id?: string | null; class_id?: string | null; fase?: FaseType | null }) => {
      if (genSubjectId && doc.subject_id !== genSubjectId) {
        return false;
      }
      if (!selectedClass) {
        return !doc.fase || doc.fase === activeFase;
      }
      if (doc.class_id === selectedClass.id) return true;
      if (!doc.class_id && doc.fase === selectedClass.fase) return true;
      if (includeAllClassesInFase && doc.fase === selectedClass.fase) return true;
      return false;
    },
    [genSubjectId, selectedClass, activeFase, includeAllClassesInFase]
  );

  // Filtered TP, ATP, Modul Ajar, Bahan Ajar strictly by selected Class + Subject relation
  const filteredTPs = useMemo(
    () => tpList.filter((tp) => matchesClassAndSubject(tp)),
    [tpList, matchesClassAndSubject]
  );

  const filteredATPs = useMemo(
    () => atpList.filter((atp) => matchesClassAndSubject(atp)),
    [atpList, matchesClassAndSubject]
  );

  const filteredModules = useMemo(
    () => modules.filter((mod) => matchesClassAndSubject(mod)),
    [modules, matchesClassAndSubject]
  );

  const filteredMaterials = useMemo(
    () => materials.filter((mat) => matchesClassAndSubject(mat)),
    [materials, matchesClassAndSubject]
  );

  // Auto-sync selected TP/ATP when filters change
  useEffect(() => {
    const validRefs = new Set<string>([
      ...filteredTPs.map((t) => `tp:${t.id}`),
      ...filteredATPs.map((a) => `atp:${a.id}`),
    ]);
    if (genCurriculumRef && validRefs.has(genCurriculumRef)) return;
    if (filteredTPs.length > 0) {
      setGenCurriculumRef(`tp:${filteredTPs[0].id}`);
      setGenObjectiveItemKey('0');
    } else if (filteredATPs.length > 0) {
      setGenCurriculumRef(`atp:${filteredATPs[0].id}`);
      setGenObjectiveItemKey('0');
    } else {
      setGenCurriculumRef('');
      setGenObjectiveItemKey('0');
    }
  }, [filteredTPs, filteredATPs, genCurriculumRef]);

  // Auto-sync selected Modul / Bahan Ajar when filters change
  useEffect(() => {
    const validMatRefs = new Set<string>([
      ...filteredModules.map((m) => `module:${m.id}`),
      ...filteredMaterials.map((m) => `material:${m.id}`),
    ]);
    if (genMaterialRef && validMatRefs.has(genMaterialRef)) return;
    if (filteredModules.length > 0) {
      setGenMaterialRef(`module:${filteredModules[0].id}`);
    } else if (filteredMaterials.length > 0) {
      setGenMaterialRef(`material:${filteredMaterials[0].id}`);
    } else {
      setGenMaterialRef('');
    }
  }, [filteredModules, filteredMaterials, genMaterialRef]);

  // Resolve selected TP or ATP document and its objective items
  const selectedTpDoc = useMemo(() => {
    if (!genCurriculumRef.startsWith('tp:')) return null;
    return tpMap.get(genCurriculumRef.slice(3)) ?? null;
  }, [genCurriculumRef, tpMap]);

  const selectedAtpDoc = useMemo(() => {
    if (!genCurriculumRef.startsWith('atp:')) return null;
    return atpMap.get(genCurriculumRef.slice(4)) ?? null;
  }, [genCurriculumRef, atpMap]);

  const curriculumObjectiveItems = useMemo<
    Array<{ kode_tp: string; materi: string; tujuan: string; indikator?: string; jp?: number }>
  >(() => {
    if (selectedTpDoc && Array.isArray(selectedTpDoc.items)) {
      return selectedTpDoc.items.map((it: TpItem, idx: number) => ({
        kode_tp: it.kode_tp || `TP-${idx + 1}`,
        materi: it.materi || selectedTpDoc.materi_pokok || '',
        tujuan: it.tujuan || selectedTpDoc.judul,
        indikator: it.indikator || '',
        jp: it.estimasi_jp,
      }));
    }
    if (selectedAtpDoc && Array.isArray(selectedAtpDoc.items)) {
      return selectedAtpDoc.items.map((it: AtpItem, idx: number) => ({
        kode_tp: it.kode_tp || `ATP-${idx + 1}`,
        materi: it.materi || '',
        tujuan: it.tujuan || selectedAtpDoc.judul,
        jp: it.alokasi_jp,
      }));
    }
    return [];
  }, [selectedTpDoc, selectedAtpDoc]);

  const selectedObjectiveItem = useMemo(() => {
    if (curriculumObjectiveItems.length === 0) return null;
    if (genObjectiveItemKey === 'ALL') return null;
    const idx = Number(genObjectiveItemKey);
    if (!Number.isFinite(idx) || idx < 0 || idx >= curriculumObjectiveItems.length) {
      return curriculumObjectiveItems[0];
    }
    return curriculumObjectiveItems[idx];
  }, [curriculumObjectiveItems, genObjectiveItemKey]);

  const selectedModule = useMemo(() => {
    if (!genMaterialRef.startsWith('module:')) return null;
    return moduleMap.get(genMaterialRef.slice(7)) ?? null;
  }, [genMaterialRef, moduleMap]);

  const selectedMaterial = useMemo(() => {
    if (!genMaterialRef.startsWith('material:')) return null;
    return materialMap.get(genMaterialRef.slice(9)) ?? null;
  }, [genMaterialRef, materialMap]);

  // Derived real Tujuan Pembelajaran & Materi text from sources
  const derivedTujuanPembelajaran = useMemo(() => {
    if (genObjectiveItemKey === 'ALL' && curriculumObjectiveItems.length > 0) {
      return curriculumObjectiveItems
        .map((it) => `${it.kode_tp}: ${it.tujuan}`)
        .join(' | ');
    }
    if (selectedObjectiveItem) {
      return selectedObjectiveItem.tujuan;
    }
    if (selectedTpDoc) {
      return selectedTpDoc.materi_pokok
        ? `${selectedTpDoc.judul} (${selectedTpDoc.materi_pokok})`
        : selectedTpDoc.judul;
    }
    if (selectedAtpDoc) {
      return selectedAtpDoc.judul;
    }
    if (selectedModule?.tujuan_pembelajaran?.trim()) {
      return selectedModule.tujuan_pembelajaran.trim();
    }
    return '';
  }, [
    genObjectiveItemKey,
    curriculumObjectiveItems,
    selectedObjectiveItem,
    selectedTpDoc,
    selectedAtpDoc,
    selectedModule,
  ]);

  const derivedMateriSource = useMemo(() => {
    if (selectedMaterial) {
      return selectedMaterial.bab_materi?.trim() || selectedMaterial.judul;
    }
    if (selectedModule) {
      return getModuleSummaryTopic(selectedModule);
    }
    if (selectedObjectiveItem?.materi?.trim()) {
      return selectedObjectiveItem.materi.trim();
    }
    if (selectedTpDoc?.materi_pokok?.trim()) {
      return selectedTpDoc.materi_pokok.trim();
    }
    return '';
  }, [selectedMaterial, selectedModule, selectedObjectiveItem, selectedTpDoc]);

  const effectiveMateriText = genCustomMateriFocus.trim() || derivedMateriSource;

  // Select options & groups
  const classOptions: SelectOption[] = useMemo(
    () =>
      classes.map((cls) => ({
        value: cls.id,
        label: `${formatClassLabel(cls)} · Fase ${cls.fase}${
          cls.jumlah_siswa ? ` (${cls.jumlah_siswa} siswa)` : ''
        }`,
      })),
    [classes]
  );

  const subjectOptions: SelectOption[] = useMemo(
    () =>
      subjects.map((sub) => ({
        value: sub.id,
        label: `${sub.nama_mapel} (${sub.kelompok})`,
      })),
    [subjects]
  );

  const curriculumGroups: SelectGroup[] = useMemo(() => {
    const groups: SelectGroup[] = [];
    if (filteredTPs.length > 0) {
      groups.push({
        label: 'Tujuan Pembelajaran (TP)',
        options: filteredTPs.map((tp) => ({
          value: `tp:${tp.id}`,
          label: `${tp.judul} · ${tp.items.length} butir${
            tp.materi_pokok ? ` (${tp.materi_pokok})` : ''
          }`,
        })),
      });
    }
    if (filteredATPs.length > 0) {
      groups.push({
        label: 'Alur Tujuan Pembelajaran (ATP)',
        options: filteredATPs.map((atp) => ({
          value: `atp:${atp.id}`,
          label: `${atp.judul} · ${atp.items.length} alur (${atp.total_jp} JP)`,
        })),
      });
    }
    return groups;
  }, [filteredTPs, filteredATPs]);

  const objectiveItemOptions: SelectOption[] = useMemo(() => {
    if (curriculumObjectiveItems.length === 0) return [];
    const itemsOpts: SelectOption[] = curriculumObjectiveItems.map((it, idx) => ({
      value: String(idx),
      label: `[${it.kode_tp}] ${it.materi ? `${it.materi} — ` : ''}${it.tujuan.slice(0, 85)}${
        it.tujuan.length > 85 ? '...' : ''
      }`,
    }));
    if (curriculumObjectiveItems.length > 1) {
      itemsOpts.push({
        value: 'ALL',
        label: `Gabungkan Seluruh ${curriculumObjectiveItems.length} Butir TP`,
      });
    }
    return itemsOpts;
  }, [curriculumObjectiveItems]);

  const materialGroups: SelectGroup[] = useMemo(() => {
    const groups: SelectGroup[] = [];
    if (filteredModules.length > 0) {
      groups.push({
        label: 'Modul Ajar Tersimpan',
        options: filteredModules.map((m) => ({
          value: `module:${m.id}`,
          label: `${m.judul} (Fase ${m.fase}${
            selectedTpDoc && m.tp_id === selectedTpDoc.id ? ' · Tertaut TP' : ''
          })`,
        })),
      });
    }
    if (filteredMaterials.length > 0) {
      groups.push({
        label: 'Bahan Ajar Tersimpan',
        options: filteredMaterials.map((mat) => ({
          value: `material:${mat.id}`,
          label: `${mat.judul}${mat.bab_materi ? ` — ${mat.bab_materi}` : ''}`,
        })),
      });
    }
    return groups;
  }, [filteredModules, filteredMaterials, selectedTpDoc]);

  const handleGenerateGame = async () => {
    if (!user) return;
    if (!selectedSubject) {
      showToast({
        variant: 'error',
        title: 'Mata Pelajaran Belum Dipilih',
        description: 'Tambahkan atau pilih Mata Pelajaran SIPENA MI terlebih dahulu.',
      });
      return;
    }
    if (!derivedTujuanPembelajaran && !effectiveMateriText && !genJudul.trim()) {
      showToast({
        variant: 'error',
        title: 'Sumber TP atau Materi Belum Tersedia',
        description:
          'Pilih TP/ATP, Modul Ajar/Bahan Ajar tersimpan, atau isi Fokus Materi sebelum membuat game.',
      });
      return;
    }

    setSavingGame(true);
    try {
      const classLabel = selectedClass
        ? `${formatClassLabel(selectedClass)} (Fase ${selectedClass.fase})`
        : `Fase ${activeFase}`;
      const materiFinal =
        effectiveMateriText || selectedSubject.nama_mapel;
      const tpFinal =
        derivedTujuanPembelajaran || `Memahami materi ${materiFinal} pada mata pelajaran ${selectedSubject.nama_mapel}.`;
      const autoTitle =
        genJudul.trim() ||
        `${getGameTypeLabel(genJenisGame)} ${selectedSubject.nama_mapel} — ${
          selectedClass ? formatClassLabel(selectedClass) : `Fase ${activeFase}`
        }`;

      const linkedTpItems =
        genObjectiveItemKey === 'ALL'
          ? curriculumObjectiveItems
          : selectedObjectiveItem
          ? [selectedObjectiveItem]
          : curriculumObjectiveItems.slice(0, 3);

      let questionsList: LearningGameQuestion[] = [];
      try {
        const sourceText = [
          selectedMaterial ? `Bahan Ajar: ${selectedMaterial.judul}\n${selectedMaterial.ringkasan_materi || ''}\n${selectedMaterial.penjelasan_konsep || ''}` : '',
          selectedModule ? `Modul Ajar: ${selectedModule.judul}\nTujuan: ${selectedModule.tujuan_pembelajaran || ''}` : '',
          tpFinal ? `TP: ${tpFinal}` : '',
        ].filter(Boolean).join('\n\n');

        const aiRes = await aiService.generateLearningGame({
          userId: user.uid,
          jenisGame: genJenisGame,
          jumlahSoal: genJumlahSoal,
          kesulitan: genKesulitan,
          mapel: selectedSubject.nama_mapel,
          materi: materiFinal,
          tujuanPembelajaran: tpFinal,
          sourceContentText: sourceText,
        });
        questionsList = aiRes.data.daftar_pertanyaan;
      } catch (aiErr) {
        console.warn('AI game generation fallback to heuristic questions:', aiErr);
        showToast({
          variant: 'info',
          title: 'Generator AI Timeout / Sibuk',
          description: 'Permintaan Gemini melebihi batas waktu (504). Game berhasil disusun otomatis menggunakan Generator Kurikulum SIPENA MI.',
        });
        questionsList = buildQuestionsFromSources({
          jenisGame: genJenisGame,
          jumlahSoal: genJumlahSoal,
          kesulitan: genKesulitan,
          subjectName: selectedSubject.nama_mapel,
          materiText: materiFinal,
          tpText: tpFinal,
          tpItems: linkedTpItems,
          selectedModule,
          selectedMaterial,
        });
      }

      let sourceCollection: LearningGameSourceCollection | null = null;
      let sourceId: string | null = null;
      if (selectedMaterial) {
        sourceCollection = 'teaching_materials';
        sourceId = selectedMaterial.id;
      } else if (selectedModule) {
        sourceCollection = 'teaching_modules';
        sourceId = selectedModule.id;
      } else if (selectedTpDoc) {
        sourceCollection = 'learning_objectives';
        sourceId = selectedTpDoc.id;
      } else if (selectedAtpDoc) {
        sourceCollection = 'learning_sequences';
        sourceId = selectedAtpDoc.id;
      }

      const created = await learningGameService.create(user.uid, {
        judul: autoTitle,
        class_id: selectedClass?.id ?? null,
        subject_id: selectedSubject.id,
        fase: activeFase,
        tp_id: selectedTpDoc?.id ?? selectedModule?.tp_id ?? selectedAtpDoc?.tp_id ?? null,
        atp_id: selectedAtpDoc?.id ?? selectedModule?.atp_id ?? null,
        tp_kode: selectedObjectiveItem?.kode_tp ?? null,
        module_id: selectedModule?.id ?? selectedMaterial?.module_id ?? null,
        material_id: selectedMaterial?.id ?? null,
        source_collection: sourceCollection,
        source_id: sourceId,
        kelas: classLabel,
        mata_pelajaran: selectedSubject.nama_mapel,
        materi: materiFinal,
        tujuan_pembelajaran: tpFinal,
        jenis_game: genJenisGame,
        tingkat_kesulitan: genKesulitan,
        daftar_pertanyaan: questionsList,
        pengaturan_permainan: {
          waktu_detik: 30,
          acak_soal: true,
          tampilkan_pembahasan: true,
        },
        status_publikasi: 'Draft',
        game_code: `MI-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        total_dimainkan: 0,
        nilai_rata_rata: 0,
      });

      setGames((prev) => [created, ...prev]);
      setGenJudul('');
      setGenCustomMateriFocus('');
      setActiveTab('bank');
      showToast({
        variant: 'success',
        title: 'Game Tersimpan ke Firestore!',
        description: `"${created.judul}" ditautkan ke sumber data SIPENA MI dan siap dibuka kembali.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Menyimpan Game',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingGame(false);
    }
  };

  const handleOpenGameModal = (game: LearningGameRecord, initialTab: 'detail' | 'play' = 'detail') => {
    setSelectedGame(game);
    setModalTab(initialTab);
    setEditJudul(game.judul);
    setEditMateri(game.materi);
    setEditStatus(game.status_publikasi);
    setEditWaktuDetik(game.pengaturan_permainan?.waktu_detik ?? 30);
    setEditQuestions(
      Array.isArray(game.daftar_pertanyaan)
        ? game.daftar_pertanyaan.map((q) => ({ ...q, opsi: q.opsi ? [...q.opsi] : undefined }))
        : []
    );
    setPlayIdx(0);
    setPlaySelectedAnswer(null);
    setPlayScore(0);
    setPlayFinished(false);
  };

  const handleSaveEditedGame = async () => {
    if (!user || !selectedGame) return;
    setSavingEdit(true);
    try {
      const updated = await learningGameService.update(user.uid, selectedGame.id, {
        ...selectedGame,
        judul: editJudul.trim() || selectedGame.judul,
        materi: editMateri.trim() || selectedGame.materi,
        status_publikasi: editStatus,
        daftar_pertanyaan: editQuestions,
        pengaturan_permainan: {
          ...(selectedGame.pengaturan_permainan || { acak_soal: true, tampilkan_pembahasan: true }),
          waktu_detik: editWaktuDetik,
        },
      });
      setGames((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      setSelectedGame(updated);
      showToast({
        variant: 'success',
        title: 'Perubahan Game Disimpan',
        description: 'Pembaruan soal dan pengaturan game telah disimpan ke Firestore.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Menyimpan Perubahan',
        description: extractErrorMessage(err),
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePublish = async (game: LearningGameRecord): Promise<LearningGameRecord | null> => {
    if (!user) return null;
    const nextStatus: LearningGamePublishStatus =
      game.status_publikasi === 'Publik' ? 'Draft' : 'Publik';
    try {
      const updated = await learningGameService.update(user.uid, game.id, {
        ...game,
        status_publikasi: nextStatus,
      });
      setGames((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
      showToast({
        variant: 'success',
        title: 'Status Publikasi Diperbarui',
        description: `Status "${updated.judul}" diubah menjadi ${updated.status_publikasi}.`,
      });
      return updated;
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Memperbarui Status',
        description: extractErrorMessage(err),
      });
      return null;
    }
  };

  const handleDeleteGame = async (id: string) => {
    if (!user) return;
    setDeleting(true);
    try {
      await learningGameService.remove(user.uid, id);
      setGames((prev) => prev.filter((g) => g.id !== id));
      if (selectedGame?.id === id) {
        setSelectedGame(null);
      }
      setDeleteTargetId(null);
      showToast({
        variant: 'success',
        title: 'Game Dihapus',
        description: 'Dokumen game telah dihapus dari Firestore.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Menghapus Game',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast({
        variant: 'success',
        title: 'Kode Disalin',
        description: `Kode permainan ${code} disalin ke papan klip.`,
      });
    } catch {
      showToast({
        variant: 'info',
        title: 'Kode Permainan',
        description: `Salin manual kode: ${code}`,
      });
    }
  };

  // Resolve live relational display labels from Firestore docs (fallback to snapshot label if deleted)
  const resolveGameRelations = useCallback(
    (g: LearningGameRecord) => {
      const liveClass = g.class_id ? classMap.get(g.class_id) : undefined;
      const liveSubject = g.subject_id ? subjectMap.get(g.subject_id) : undefined;
      const liveTp = g.tp_id ? tpMap.get(g.tp_id) : undefined;
      const liveAtp = g.atp_id ? atpMap.get(g.atp_id) : undefined;
      const liveModule = g.module_id ? moduleMap.get(g.module_id) : undefined;
      const liveMaterial = g.material_id ? materialMap.get(g.material_id) : undefined;

      return {
        classLabel: liveClass
          ? `${formatClassLabel(liveClass)} (Fase ${liveClass.fase})`
          : g.kelas || `Fase ${g.fase || 'B'}`,
        subjectLabel: liveSubject?.nama_mapel || g.mata_pelajaran || 'Mata Pelajaran',
        tpDoc: liveTp,
        atpDoc: liveAtp,
        moduleDoc: liveModule,
        materialDoc: liveMaterial,
        hasLiveLinks: Boolean(
          liveClass || liveSubject || liveTp || liveAtp || liveModule || liveMaterial
        ),
      };
    },
    [classMap, subjectMap, tpMap, atpMap, moduleMap, materialMap]
  );

  // Filtered games for Bank Soal tab
  const filteredGames = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return games.filter((g) => {
      const rel = resolveGameRelations(g);
      if (bankSubjectFilter && g.subject_id !== bankSubjectFilter) return false;
      if (bankStatusFilter && g.status_publikasi !== bankStatusFilter) return false;
      if (!q) return true;
      return (
        g.judul.toLowerCase().includes(q) ||
        g.game_code.toLowerCase().includes(q) ||
        rel.subjectLabel.toLowerCase().includes(q) ||
        rel.classLabel.toLowerCase().includes(q) ||
        g.materi.toLowerCase().includes(q)
      );
    });
  }, [games, bankSearch, bankSubjectFilter, bankStatusFilter, resolveGameRelations]);

  // Session aggregation & Dashboard metrics (dihitung langsung dari koleksi learning_game_sessions)
  const gameLookupById = useMemo(() => {
    const map = new Map<string, LearningGameRecord>();
    games.forEach((g) => map.set(g.id, g));
    return map;
  }, [games]);

  const gameLookupByCode = useMemo(() => {
    const map = new Map<string, LearningGameRecord>();
    games.forEach((g) => {
      if (g.game_code) {
        map.set(g.game_code.trim().toUpperCase(), g);
      }
    });
    return map;
  }, [games]);

  const resolveSessionGame = useCallback(
    (s: LearningGameSession): LearningGameRecord | undefined => {
      return (
        gameLookupById.get(s.game_id) ||
        gameLookupByCode.get((s.game_code || '').trim().toUpperCase())
      );
    },
    [gameLookupById, gameLookupByCode]
  );

  const sessionsByGameId = useMemo(() => {
    const map = new Map<string, LearningGameSession[]>();
    sessions.forEach((s) => {
      const matchedGame = resolveSessionGame(s);
      const key = matchedGame?.id || s.game_id;
      if (!key) return;
      const list = map.get(key) || [];
      list.push(s);
      map.set(key, list);
    });
    return map;
  }, [sessions, resolveSessionGame]);

  const totalGames = games.length;
  const activeGames = games.filter((g) => g.status_publikasi === 'Publik').length;
  const totalPlays = sessions.length;
  const avgScore =
    sessions.length > 0
      ? (
          sessions.reduce((acc, s) => acc + Number(s.skor || 0), 0) / sessions.length
        ).toFixed(1)
      : '—';

  const filteredSessions = useMemo(() => {
    const q = analyticsSearch.trim().toLowerCase();
    return sessions.filter((s) => {
      const matchedGame = resolveSessionGame(s);
      const effectiveGameId = matchedGame?.id || s.game_id;
      if (analyticsGameFilter && effectiveGameId !== analyticsGameFilter) return false;
      if (!q) return true;
      return (
        s.nama_siswa.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        s.game_code.toLowerCase().includes(q) ||
        (matchedGame?.judul || '').toLowerCase().includes(q)
      );
    });
  }, [sessions, analyticsGameFilter, analyticsSearch, resolveSessionGame]);

  const filteredAvgScore = useMemo(() => {
    if (filteredSessions.length === 0) return 0;
    const sum = filteredSessions.reduce((acc, s) => acc + Number(s.skor || 0), 0);
    return Math.round((sum / filteredSessions.length) * 10) / 10;
  }, [filteredSessions]);

  const filteredPassCount = useMemo(
    () => filteredSessions.filter((s) => Number(s.skor || 0) >= kkmThreshold).length,
    [filteredSessions, kkmThreshold]
  );

  const filteredPassRate = useMemo(() => {
    if (filteredSessions.length === 0) return 0;
    return Math.round((filteredPassCount / filteredSessions.length) * 100);
  }, [filteredPassCount, filteredSessions.length]);

  const filteredHighLow = useMemo(() => {
    if (filteredSessions.length === 0) return { max: 0, min: 0 };
    const scores = filteredSessions.map((s) => Number(s.skor || 0));
    return { max: Math.max(...scores), min: Math.min(...scores) };
  }, [filteredSessions]);

  const questionErrorAnalysis = useMemo(() => {
    const statsMap = new Map<
      string,
      {
        gameTitle: string;
        questionNumber: number;
        pertanyaan: string;
        totalAttempts: number;
        wrongCount: number;
      }
    >();

    filteredSessions.forEach((s) => {
      const matchedGame = resolveSessionGame(s);
      if (!matchedGame || !Array.isArray(matchedGame.daftar_pertanyaan) || !s.jawaban_peserta) {
        return;
      }
      matchedGame.daftar_pertanyaan.forEach((q, idx) => {
        const key = `${matchedGame.id}__${idx}`;
        const studentAns = s.jawaban_peserta?.[String(idx)];
        const correct = isStudentAnswerCorrect(q, studentAns);
        const existing = statsMap.get(key) || {
          gameTitle: matchedGame.judul,
          questionNumber: idx + 1,
          pertanyaan: q.pertanyaan,
          totalAttempts: 0,
          wrongCount: 0,
        };
        existing.totalAttempts += 1;
        if (!correct) existing.wrongCount += 1;
        statsMap.set(key, existing);
      });
    });

    return Array.from(statsMap.values())
      .filter((item) => item.totalAttempts > 0)
      .map((item) => ({
        ...item,
        wrongPercent: Math.round((item.wrongCount / item.totalAttempts) * 100),
      }))
      .sort((a, b) => b.wrongPercent - a.wrongPercent || b.wrongCount - a.wrongCount);
  }, [filteredSessions, resolveSessionGame]);

  const handleDeleteSession = async (sessionId: string) => {
    setDeletingSessionId(sessionId);
    try {
      await deleteDoc(doc(db, 'learning_game_sessions', sessionId));
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast({
        variant: 'success',
        title: 'Sesi Dihapus',
        description: 'Data hasil permainan siswa berhasil dihapus dari Firestore.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal Menghapus Sesi',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeletingSessionId(null);
    }
  };

  const handleExportAnalyticsExcel = () => {
    if (filteredSessions.length === 0) {
      showToast({
        variant: 'info',
        title: 'Belum Ada Data',
        description: 'Belum ada hasil permainan siswa untuk diekspor ke Excel.',
      });
      return;
    }

    const studentRows = filteredSessions.map((s, idx) => {
      const matchedGame = resolveSessionGame(s);
      const tuntas = Number(s.skor || 0) >= kkmThreshold ? 'Tuntas' : 'Belum Tuntas';
      return {
        No: idx + 1,
        'Nama Siswa': s.nama_siswa,
        Kelas: s.kelas,
        'Judul Game': matchedGame?.judul || s.game_code,
        'Kode Game': s.game_code,
        'Mata Pelajaran': matchedGame?.mata_pelajaran || '—',
        'Jawaban Benar': s.jumlah_benar,
        'Jawaban Salah': s.jumlah_salah,
        'Skor Akhir': s.skor,
        [`Status (KKM ${kkmThreshold})`]: tuntas,
        'Waktu Selesai': formatDateTimeId(s.waktu_selesai || s.createdAt),
      };
    });

    const summaryRows = [
      { Metrik: 'Total Peserta', Nilai: filteredSessions.length },
      { Metrik: 'Nilai Rata-Rata', Nilai: filteredAvgScore },
      { Metrik: `KKM / Ketuntasan`, Nilai: kkmThreshold },
      { Metrik: 'Jumlah Tuntas', Nilai: filteredPassCount },
      { Metrik: 'Persentase Ketuntasan (%)', Nilai: `${filteredPassRate}%` },
      { Metrik: 'Skor Tertinggi', Nilai: filteredHighLow.max },
      { Metrik: 'Skor Terendah', Nilai: filteredHighLow.min },
    ];

    const questionRows = questionErrorAnalysis.map((q, idx) => ({
      Peringkat: idx + 1,
      'Judul Game': q.gameTitle,
      'No Soal': q.questionNumber,
      Pertanyaan: q.pertanyaan,
      'Total Dijawab': q.totalAttempts,
      'Jumlah Salah': q.wrongCount,
      'Persentase Salah (%)': `${q.wrongPercent}%`,
    }));

    const wb = XLSX.utils.book_new();
    const wsStudents = XLSX.utils.json_to_sheet(studentRows);
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(wb, wsStudents, 'Hasil Siswa');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
    if (questionRows.length > 0) {
      const wsQuestions = XLSX.utils.json_to_sheet(questionRows);
      XLSX.utils.book_append_sheet(wb, wsQuestions, 'Analisis Soal');
    }

    const fileName = `Laporan-Game-SIPENA-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showToast({
      variant: 'success',
      title: 'Laporan Excel Diunduh',
      description: `Berhasil mengekspor ${filteredSessions.length} hasil siswa ke ${fileName}`,
    });
  };

  const selectedAnalyticsGame = useMemo(
    () => (analyticsGameFilter ? gameLookupById.get(analyticsGameFilter) || null : null),
    [analyticsGameFilter, gameLookupById]
  );

  const analyticsPrintTitle = selectedAnalyticsGame
    ? `Laporan Hasil Permainan — ${selectedAnalyticsGame.judul}`
    : 'Laporan Hasil Permainan & Analisis Belajar Siswa';

  const analyticsPrintSubtitle = selectedAnalyticsGame
    ? `Kode Game: ${selectedAnalyticsGame.game_code} · ${resolveGameRelations(selectedAnalyticsGame).subjectLabel} · ${resolveGameRelations(selectedAnalyticsGame).classLabel} · KKM ${kkmThreshold}`
    : `Learning Game Center SIPENA MI · ${games.length} Game Tersimpan · ${filteredSessions.length} Sesi Peserta · KKM ${kkmThreshold}`;

  const analyticsPrintBlocks = useMemo<DocumentBlock[]>(() => {
    const blocks: DocumentBlock[] = [];

    // A. Ringkasan Rekapitulasi
    blocks.push({
      id: 'lgc-summary-heading',
      type: 'heading',
      text: 'A. Ringkasan Hasil Belajar Permainan Interaktif',
    });
    blocks.push({
      id: 'lgc-summary-table',
      type: 'table',
      headers: ['Indikator Rekapitulasi', 'Nilai / Keterangan'],
      rows: [
        [
          'Cakupan Laporan',
          selectedAnalyticsGame
            ? `${selectedAnalyticsGame.judul} (${selectedAnalyticsGame.game_code})`
            : `Semua Game (${games.length} game, ${activeGames} berstatus Publik)`,
        ],
        ['Total Peserta Tercatat', `${filteredSessions.length} peserta`],
        [
          'Nilai Rata-Rata',
          filteredSessions.length > 0 ? String(filteredAvgScore) : 'Belum ada data',
        ],
        ['KKM Ketuntasan', String(kkmThreshold)],
        [
          'Ketuntasan Belajar',
          filteredSessions.length > 0
            ? `${filteredPassRate}% (${filteredPassCount} dari ${filteredSessions.length} peserta tuntas)`
            : 'Belum ada data',
        ],
        [
          'Skor Tertinggi / Terendah',
          filteredSessions.length > 0
            ? `${filteredHighLow.max} / ${filteredHighLow.min}`
            : '—',
        ],
      ],
    });

    // B. Daftar Nilai Peserta Didik
    blocks.push({
      id: 'lgc-students-heading',
      type: 'heading',
      text: `B. Daftar Nilai Peserta Didik (${filteredSessions.length} Peserta)`,
    });

    if (filteredSessions.length > 0) {
      blocks.push({
        id: 'lgc-students-table',
        type: 'table',
        headers: [
          'No',
          'Nama Siswa',
          'Kelas',
          'Game (Kode)',
          'Benar/Salah',
          'Skor',
          'Status',
          'Waktu Selesai',
        ],
        rows: filteredSessions.map((s, idx) => {
          const matchedGame = resolveSessionGame(s);
          const isPass = Number(s.skor || 0) >= kkmThreshold;
          return [
            String(idx + 1),
            s.nama_siswa,
            s.kelas,
            `${matchedGame?.judul || s.game_code} (${s.game_code})`,
            `${s.jumlah_benar} / ${s.jumlah_salah}`,
            String(s.skor),
            isPass ? 'Tuntas' : 'Belum Tuntas',
            formatDateTimeId(s.waktu_selesai || s.createdAt),
          ];
        }),
      });
    } else {
      blocks.push({
        id: 'lgc-students-empty',
        type: 'paragraph',
        text: 'Belum ada sesi permainan siswa yang tercatat pada filter ini.',
      });
    }

    // C. Ringkasan Per Game
    const gamesToSummarize = selectedAnalyticsGame ? [selectedAnalyticsGame] : games;
    if (gamesToSummarize.length > 0) {
      blocks.push({
        id: 'lgc-games-heading',
        type: 'heading',
        text: 'C. Ringkasan Per Game Pembelajaran',
      });
      blocks.push({
        id: 'lgc-games-table',
        type: 'table',
        headers: ['No', 'Judul Game', 'Kode', 'Mapel & Kelas', 'Peserta', 'Rata-Rata', 'Ketuntasan', 'Status'],
        rows: gamesToSummarize.map((g, idx) => {
          const rel = resolveGameRelations(g);
          const gSessions = sessionsByGameId.get(g.id) || [];
          const count = gSessions.length;
          const gAvg =
            count > 0
              ? (gSessions.reduce((acc, s) => acc + Number(s.skor || 0), 0) / count).toFixed(1)
              : '—';
          const gPass =
            count > 0
              ? `${Math.round(
                  (gSessions.filter((s) => Number(s.skor || 0) >= kkmThreshold).length / count) * 100
                )}%`
              : '—';
          return [
            String(idx + 1),
            g.judul,
            g.game_code,
            `${rel.subjectLabel} · ${rel.classLabel}`,
            `${count}x`,
            gAvg,
            gPass,
            g.status_publikasi,
          ];
        }),
      });
    }

    // D. Analisis Soal Paling Banyak Dijawab Salah
    if (questionErrorAnalysis.length > 0) {
      blocks.push({
        id: 'lgc-question-analysis-heading',
        type: 'heading',
        text: 'D. Analisis Soal Paling Banyak Dijawab Salah',
      });
      blocks.push({
        id: 'lgc-question-analysis-table',
        type: 'table',
        headers: ['Peringkat', 'Game & No Soal', 'Pertanyaan', 'Jumlah Salah', 'Persentase Salah'],
        rows: questionErrorAnalysis.slice(0, 15).map((item, idx) => [
          String(idx + 1),
          `${item.gameTitle} (Soal #${item.questionNumber})`,
          item.pertanyaan,
          `${item.wrongCount} / ${item.totalAttempts}`,
          `${item.wrongPercent}%`,
        ]),
      });
    }

    return blocks;
  }, [
    selectedAnalyticsGame,
    games,
    activeGames,
    filteredSessions,
    filteredAvgScore,
    kkmThreshold,
    filteredPassRate,
    filteredPassCount,
    filteredHighLow,
    resolveSessionGame,
    resolveGameRelations,
    sessionsByGameId,
    questionErrorAnalysis,
  ]);

  if (loading) {
    return <LoadingState label="Memuat data kelas, mapel, TP/ATP, modul, dan game dari Firestore..." />;
  }

  if (loadError) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Gagal Memuat Learning Game Center"
          message={loadError}
          onRetry={() => loadData(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 flex items-center pr-8 pointer-events-none">
          <Gamepad2 className="w-64 h-64" />
        </div>
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-700/60 text-emerald-100 text-xs font-semibold mb-3 border border-emerald-500/30">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Modul Pembelajaran Gamifikasi Madrasah Ibtidaiyah
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Learning Game Center</h1>
            <p className="mt-2 text-emerald-100 text-sm sm:text-base leading-relaxed">
              Buat, kelola, dan simpan game edukasi yang tersinkron langsung dengan Data Kelas, Mata Pelajaran, TP/ATP, Modul Ajar, dan Bahan Ajar SIPENA MI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="outline"
              onClick={handleManualReload}
              loading={refreshing}
              icon={<RefreshCw className="w-4 h-4" />}
              className="bg-white/10 hover:bg-white/20 text-white border-white/25"
            >
              Muat Ulang Data
            </Button>
          </div>
        </div>
      </div>

      {/* Partial warnings if any collection failed */}
      {partialWarnings.length > 0 && (
        <ErrorState
          title="Sebagian Data Sumber SIPENA MI Gagal Dimuat"
          message={partialWarnings.join(' · ')}
          onRetry={handleManualReload}
        />
      )}

      {/* Sync Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Kelas MI</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{classes.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Mata Pelajaran</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{subjects.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Dokumen TP</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{tpList.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Dokumen ATP</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{atpList.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Modul Ajar</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{modules.length}</span>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131c26] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-500 dark:text-slate-400">Bahan Ajar</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{materials.length}</span>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'dashboard'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-[#131c26] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          Dashboard Game
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('generator')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'generator'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-[#131c26] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Zap className="w-4 h-4" />
          Generator Game Terintegrasi
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('bank')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'bank'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-[#131c26] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Bank Soal &amp; Game ({games.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('templates')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'templates'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-[#131c26] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4" />
          Template Game MI
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-[#131c26] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          <Trophy className="w-4 h-4" />
          Hasil &amp; Analisis Siswa ({sessions.length})
        </button>
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#131c26] p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Total Game Tersimpan
                </p>
                <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">{totalGames}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                <Gamepad2 className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#131c26] p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Game Status Publik
                </p>
                <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{activeGames}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                <Globe className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#131c26] p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Total Dimainkan Siswa
                </p>
                <p className="text-3xl font-bold text-amber-600 dark:text-amber-400 mt-1">{totalPlays}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white dark:bg-[#131c26] p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
                  Nilai Rata-Rata Kelas
                </p>
                <p className="text-3xl font-bold text-blue-600 dark:text-blue-400 mt-1">{avgScore}</p>
              </div>
              <div className="w-12 h-12 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
                <Award className="w-6 h-6" />
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#131c26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Akses Cepat Generator &amp; Bank Game
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Susun soal berbasis Tujuan Pembelajaran (TP/ATP), Modul Ajar, dan Bahan Ajar asli SIPENA MI
                </p>
              </div>
              <Button
                onClick={() => setActiveTab('generator')}
                icon={<Plus className="w-4 h-4" />}
              >
                Buat Game Terhubung SIPENA
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {GAME_TYPES.slice(0, 3).map((gt) => (
                <div
                  key={gt.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-2"
                >
                  <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-sm">
                    <Gamepad2 className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{gt.label}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{gt.desc}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setGenJenisGame(gt.id);
                      setActiveTab('generator');
                    }}
                    className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 pt-1 cursor-pointer"
                  >
                    Pilih Jenis Game →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AI GAME GENERATOR (TERINTEGRASI SIPENA MI) */}
      {activeTab === 'generator' && (
        <div className="bg-white dark:bg-[#131c26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Zap className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Generator Game Pembelajaran (Sinkron Data Asli SIPENA MI)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Kelas, Mata Pelajaran, TP/ATP, Modul Ajar, dan Bahan Ajar diambil langsung dari Firestore Anda berdasarkan relasi ID dokumen sumber.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleManualReload}
              loading={refreshing}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Muat Ulang Pilihan
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. Kelas MI */}
            <div className="space-y-2">
              <Select
                label="Kelas MI (Dari Data Kelas SIPENA MI)"
                value={genClassId}
                onChange={(e) => setGenClassId(e.target.value)}
                options={classOptions}
                placeholder={
                  classes.length === 0
                    ? '-- Belum ada Data Kelas di SIPENA MI --'
                    : '-- Pilih Kelas --'
                }
                disabled={classes.length === 0}
                hint={
                  selectedClass
                    ? `Fase otomatis mengikuti Data Kelas: Fase ${selectedClass.fase}`
                    : 'Tambahkan rombel di menu Data Kelas agar sinkron.'
                }
              />
              {classes.length === 0 && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex flex-col gap-2">
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    Belum ada Data Kelas tersimpan di akun Anda. Silakan pilih Fase sementara di bawah atau lengkapi Data Kelas.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="w-48">
                      <Select
                        value={genFallbackFase}
                        onChange={(e) => setGenFallbackFase(e.target.value as FaseType)}
                        options={FASE_OPTIONS}
                      />
                    </div>
                    {onNavigate && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate('classes')}
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Buka Data Kelas
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Mata Pelajaran */}
            <div className="space-y-2">
              <Select
                label="Mata Pelajaran (Dari Data Mapel SIPENA MI)"
                value={genSubjectId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  lastSyncedContextSubjectRef.current = nextId;
                  setGenSubjectId(nextId);
                  if (nextId) {
                    setActiveSubject(nextId);
                  }
                }}
                options={subjectOptions}
                placeholder={
                  subjects.length === 0
                    ? '-- Belum ada Mata Pelajaran di SIPENA MI --'
                    : '-- Pilih Mata Pelajaran --'
                }
                disabled={subjects.length === 0}
                hint={
                  selectedSubject
                    ? `Menyaring TP, ATP, Modul, dan Bahan Ajar untuk ${selectedSubject.nama_mapel}.`
                    : 'Tambahkan mata pelajaran terlebih dahulu.'
                }
              />
              {subjects.length === 0 && onNavigate && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 flex items-center justify-between gap-2">
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    Daftar mata pelajaran masih kosong.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigate('subjects')}
                    icon={<ExternalLink className="w-3.5 h-3.5" />}
                  >
                    Kelola Mapel
                  </Button>
                </div>
              )}
            </div>

            {/* 3. Dokumen TP / ATP Tersimpan */}
            <div className="space-y-2">
              <Select
                label={`Dokumen TP / ATP (${selectedSubject?.nama_mapel || 'Mapel'} · Fase ${activeFase})`}
                value={genCurriculumRef}
                onChange={(e) => {
                  setGenCurriculumRef(e.target.value);
                  setGenObjectiveItemKey('0');
                }}
                groups={curriculumGroups}
                placeholder={
                  curriculumGroups.length === 0
                    ? '-- Tidak ada TP/ATP yang cocok untuk Kelas & Mapel ini --'
                    : '-- Pilih Dokumen TP atau ATP --'
                }
                disabled={curriculumGroups.length === 0}
              />

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAllClassesInFase}
                  onChange={(e) => setIncludeAllClassesInFase(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                Sertakan juga TP/ATP dan Modul dari rombel lain pada Fase {activeFase}
              </label>

              {curriculumGroups.length === 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Belum ada TP/ATP tersimpan untuk kombinasi kelas &amp; mapel ini.
                  </span>
                  {onNavigate && (
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate('planning-tp')}
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Buat TP
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate('planning-atp')}
                        icon={<ExternalLink className="w-3.5 h-3.5" />}
                      >
                        Buat ATP
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4. Butir Tujuan Pembelajaran dari Sumber Asli */}
            <div className="space-y-2">
              <Select
                label="Pilih Butir Tujuan Pembelajaran Asli"
                value={genObjectiveItemKey}
                onChange={(e) => setGenObjectiveItemKey(e.target.value)}
                options={objectiveItemOptions}
                placeholder={
                  objectiveItemOptions.length === 0
                    ? '-- Pilih dokumen TP/ATP yang memiliki daftar butir TP --'
                    : undefined
                }
                disabled={objectiveItemOptions.length === 0}
                hint="Tujuan pembelajaran diambil otomatis dari butir TP/ATP asli tanpa perlu mengetik ulang."
              />

              {derivedTujuanPembelajaran && (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    Tujuan Pembelajaran Terhubung ({selectedObjectiveItem?.kode_tp || (selectedAtpDoc ? 'ATP' : 'TP')})
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {derivedTujuanPembelajaran}
                  </p>
                  {selectedObjectiveItem?.indikator && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Indikator: {selectedObjectiveItem.indikator}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* 5. Sumber Materi dari Modul Ajar & Bahan Ajar Tersimpan */}
            <div className="space-y-2">
              <Select
                label="Materi dari Modul Ajar &amp; Bahan Ajar Tersimpan"
                value={genMaterialRef}
                onChange={(e) => setGenMaterialRef(e.target.value)}
                groups={materialGroups}
                placeholder={
                  materialGroups.length === 0
                    ? '-- Belum ada Modul Ajar / Bahan Ajar cocok --'
                    : '-- Opsional: Gunakan materi dari TP/ATP --'
                }
              />

              {(selectedModule || selectedMaterial) && (
                <div className="rounded-lg border border-teal-200 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/25 p-3 space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" />
                    {selectedMaterial
                      ? `Bahan Ajar Terhubung: ${selectedMaterial.judul}`
                      : `Modul Ajar Terhubung: ${selectedModule?.judul}`}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    Materi: {derivedMateriSource}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedMaterial
                      ? `${selectedMaterial.latihan_soal?.length || 0} latihan soal · ${selectedMaterial.glosarium?.length || 0} istilah glosarium siap dijadikan soal.`
                      : `${selectedModule?.pertanyaan_pemantik?.length || 0} pemantik · ${selectedModule?.glosarium?.length || 0} istilah glosarium tersedia.`}
                  </p>
                </div>
              )}

              {materialGroups.length === 0 && onNavigate && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    Belum ada Modul Ajar / Bahan Ajar untuk filter ini.
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onNavigate('modul-ajar')}
                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Modul Ajar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onNavigate('bahan-ajar')}
                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                    >
                      Bahan Ajar
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 6. Fokus Materi Tambahan & Judul */}
            <div className="space-y-4">
              <Input
                label="Fokus Topik / Sub-Materi (Opsional)"
                value={genCustomMateriFocus}
                onChange={(e) => setGenCustomMateriFocus(e.target.value)}
                placeholder={
                  derivedMateriSource
                    ? `Otomatis memakai: ${derivedMateriSource}`
                    : 'Kosongkan untuk memakai materi dari Modul/Bahan Ajar/TP'
                }
              />
              <Input
                label="Judul Game Pembelajaran (Opsional)"
                value={genJudul}
                onChange={(e) => setGenJudul(e.target.value)}
                placeholder="Kosongkan untuk penamaan otomatis dari Mapel & Kelas"
              />
            </div>

            {/* 7. Jenis Game & Parameter */}
            <Select
              label="Jenis Permainan (Game Type)"
              value={genJenisGame}
              onChange={(e) => setGenJenisGame(e.target.value as LearningGameType)}
              options={GAME_TYPE_OPTIONS}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Select
                label="Jumlah Soal / Tantangan"
                value={String(genJumlahSoal)}
                onChange={(e) => setGenJumlahSoal(Number(e.target.value))}
                options={QUESTION_COUNT_OPTIONS}
              />
              <Select
                label="Tingkat Kesulitan Usia MI"
                value={genKesulitan}
                onChange={(e) => setGenKesulitan(e.target.value as LearningGameDifficulty)}
                options={DIFFICULTY_OPTIONS}
              />
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/25 p-3.5 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
            <div>
              <strong>Catatan Sinkronisasi &amp; Penyusunan Soal:</strong> Game akan menyimpan ID relasi dokumen sumber (<code>class_id</code>, <code>subject_id</code>, <code>tp_id</code>/<code>atp_id</code>, <code>module_id</code>/<code>material_id</code>) ke Firestore tanpa menggandakan perangkat ajar. Soal disusun langsung dari butir TP/ATP, latihan Bahan Ajar, pemantik Modul Ajar, dan glosarium terkait, lalu dapat Anda sunting di modal Editor Game.
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Sumber aktif: {selectedClass ? formatClassLabel(selectedClass) : `Fase ${activeFase}`} ·{' '}
              {selectedSubject?.nama_mapel || 'Belum pilih mapel'}
            </span>
            <Button
              onClick={handleGenerateGame}
              loading={savingGame}
              icon={<Sparkles className="w-4 h-4 text-amber-300" />}
            >
              Susun &amp; Simpan Game ke Firestore
            </Button>
          </div>
        </div>
      )}

      {/* TAB 3: BANK SOAL & GAME */}
      {activeTab === 'bank' && (
        <div className="bg-white dark:bg-[#131c26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Bank Soal &amp; Game Pembelajaran MI
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Seluruh game tersimpan di koleksi Firestore <code>learning_games</code> sesuai akun guru dan tertaut ke dokumen SIPENA MI.
              </p>
            </div>
            <Button onClick={() => setActiveTab('generator')} icon={<Plus className="w-4 h-4" />}>
              Buat Game
            </Button>
          </div>

          {/* Search & Filter Row */}
          {games.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <Input
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Cari judul, materi, atau kode game..."
                  className="pl-9"
                />
              </div>
              <Select
                value={bankSubjectFilter}
                onChange={(e) => setBankSubjectFilter(e.target.value)}
                options={subjectOptions}
                placeholder="Semua Mata Pelajaran"
              />
              <Select
                value={bankStatusFilter}
                onChange={(e) => setBankStatusFilter(e.target.value)}
                options={PUBLISH_STATUS_OPTIONS}
                placeholder="Semua Status Publikasi"
              />
            </div>
          )}

          {games.length === 0 ? (
            <EmptyState
              icon={<Gamepad2 className="w-6 h-6" />}
              title="Belum Ada Game Pembelajaran Tersimpan"
              description="Buat game pembelajaran pertama Anda menggunakan Data Kelas, Mata Pelajaran, TP/ATP, dan Modul/Bahan Ajar asli SIPENA MI."
              action={
                <Button onClick={() => setActiveTab('generator')} icon={<Zap className="w-4 h-4" />}>
                  Buka Generator Game
                </Button>
              }
            />
          ) : filteredGames.length === 0 ? (
            <EmptyState
              icon={<Search className="w-6 h-6" />}
              title="Tidak Ada Game yang Cocok"
              description="Ubah kata kunci pencarian atau filter mata pelajaran/status untuk melihat game lain."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setBankSearch('');
                    setBankSubjectFilter('');
                    setBankStatusFilter('');
                  }}
                >
                  Reset Filter
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredGames.map((g) => {
                const rel = resolveGameRelations(g);
                return (
                  <div
                    key={g.id}
                    className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                            {rel.subjectLabel} · {rel.classLabel}
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-medium">
                            {getGameTypeLabel(g.jenis_game)}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {g.judul}
                        </h3>
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-semibold ${
                          g.status_publikasi === 'Publik'
                            ? 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {g.status_publikasi}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <p className="line-clamp-1">
                        <strong>Materi:</strong> {g.materi}
                      </p>
                      <p className="line-clamp-2">
                        <strong>TP:</strong> {g.tp_kode ? `[${g.tp_kode}] ` : ''}
                        {g.tujuan_pembelajaran}
                      </p>
                    </div>

                    {/* Linked source badges */}
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {rel.tpDoc && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-blue-900/50">
                          <Link2 className="w-3 h-3" /> TP: {rel.tpDoc.judul}
                        </span>
                      )}
                      {rel.atpDoc && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-900/50">
                          <Link2 className="w-3 h-3" /> ATP: {rel.atpDoc.judul}
                        </span>
                      )}
                      {rel.moduleDoc && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-900/50">
                          <FileText className="w-3 h-3" /> Modul: {rel.moduleDoc.judul}
                        </span>
                      )}
                      {rel.materialDoc && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200/70 dark:border-amber-900/50">
                          <BookOpen className="w-3 h-3" /> Bahan Ajar: {rel.materialDoc.judul}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2.5 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(g.game_code)}
                          className="font-mono bg-white dark:bg-slate-800 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:border-emerald-500 inline-flex items-center gap-1 cursor-pointer"
                          title="Salin kode game"
                        >
                          <Copy className="w-3 h-3" />
                          {g.game_code}
                        </button>
                        <span>{g.daftar_pertanyaan?.length || 0} soal</span>
                        <button
                          type="button"
                          onClick={() => {
                            setAnalyticsGameFilter(g.id);
                            setActiveTab('analytics');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-900/60 hover:bg-amber-100 cursor-pointer font-medium"
                          title="Lihat hasil peserta untuk game ini"
                        >
                          <Users className="w-3 h-3" />
                          {(sessionsByGameId.get(g.id) || []).length} peserta
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setQrGameTarget(g)}
                          icon={<QrCode className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />}
                        >
                          QR &amp; Tautan
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenGameModal(g, 'play')}
                          icon={<Play className="w-3.5 h-3.5" />}
                        >
                          Pratinjau
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenGameModal(g, 'detail')}
                          icon={<Edit3 className="w-3.5 h-3.5" />}
                        >
                          Edit Soal
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleTogglePublish(g)}
                        >
                          {g.status_publikasi === 'Publik' ? 'Jadikan Draft' : 'Publikasikan'}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setDeleteTargetId(g.id)}
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                          Hapus
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TEMPLATE GAME */}
      {activeTab === 'templates' && (
        <div className="bg-white dark:bg-[#131c26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Template Game Kurikulum Madrasah Ibtidaiyah
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Pilih pola permainan untuk diarahkan ke Generator dan dipadukan dengan Data Kelas, Mata Pelajaran, serta TP/ATP asli Anda.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: 'Kuis Tajwid & Makharijul Huruf',
                mapelKeyword: 'Qur',
                jenis: 'kuis_pilihan_ganda' as LearningGameType,
                desc: 'Latihan hukum bacaan dan huruf hijaiyah',
              },
              {
                title: 'Teka-Teki Istilah Sejarah Kebudayaan Islam',
                mapelKeyword: 'SKI',
                jenis: 'teka_teki_kata' as LearningGameType,
                desc: 'Menebak tokoh dan peristiwa bersejarah Islam',
              },
              {
                title: 'Cocokkan Kosakata Arab (Mufradat)',
                mapelKeyword: 'Arab',
                jenis: 'cocokkan_pasangan' as LearningGameType,
                desc: 'Menjodohkan kata Arab dan artinya',
              },
              {
                title: 'Kuis Cepat Operasi Hitung Matematika MI',
                mapelKeyword: 'Matematika',
                jenis: 'benar_salah' as LearningGameType,
                desc: 'Pernyataan benar/salah berhitung cepat',
              },
              {
                title: 'Memory Card Konsep IPAS MI',
                mapelKeyword: 'IPAS',
                jenis: 'memory_card' as LearningGameType,
                desc: 'Mengingat pasangan konsep sains & sosial',
              },
              {
                title: 'Petualangan Adab & Akhlak Terpuji',
                mapelKeyword: 'Akidah',
                jenis: 'petualangan_edukasi' as LearningGameType,
                desc: 'Skenario berantai sikap terpuji siswa MI',
              },
            ].map((tmpl, idx) => (
              <div
                key={idx}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-bold">
                    {getGameTypeLabel(tmpl.jenis)}
                  </span>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{tmpl.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tmpl.desc}</p>
                </div>
                <Button
                  onClick={() => {
                    const matchedSubj = subjects.find((s) =>
                      s.nama_mapel.toLowerCase().includes(tmpl.mapelKeyword.toLowerCase())
                    );
                    if (matchedSubj) setGenSubjectId(matchedSubj.id);
                    setGenJenisGame(tmpl.jenis);
                    setGenJudul(tmpl.title);
                    setActiveTab('generator');
                  }}
                  className="w-full text-xs"
                >
                  Terapkan ke Generator
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: HASIL & ANALISIS */}
      {activeTab === 'analytics' && (
        <div className="bg-white dark:bg-[#131c26] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Trophy className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Hasil Permainan &amp; Analisis Hasil Belajar Siswa
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Rekapitulasi nilai siswa secara real-time dari Portal Bermain Siswa (terpisah dari simulasi pratinjau guru).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleManualReload}
                loading={refreshing}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                Muat Ulang Skor
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAnalyticsPrintOpen(true)}
                icon={<Printer className="w-3.5 h-3.5" />}
              >
                Cetak Laporan
              </Button>
              <Button
                size="sm"
                onClick={handleExportAnalyticsExcel}
                disabled={filteredSessions.length === 0}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                Ekspor Excel (.xlsx)
              </Button>
            </div>
          </div>

          {sessions.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="w-6 h-6" />}
              title="Belum Ada Sesi Permainan Siswa Tercatat"
              description={
                games.length > 0
                  ? `${games.length} game telah tersimpan di Firestore (${activeGames} berstatus Publik). Bagikan kode atau QR Code game berstatus Publik kepada siswa; setiap skor yang diselesaikan siswa akan langsung masuk di sini.`
                  : 'Belum ada game atau sesi bermain siswa yang tersimpan di Firestore.'
              }
              action={
                <Button variant="outline" onClick={() => setActiveTab('bank')}>
                  Lihat Bank Soal &amp; Game
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {/* Filter Bar */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="md:col-span-2">
                  <Select
                    label="Filter Game"
                    value={analyticsGameFilter}
                    onChange={(e) => setAnalyticsGameFilter(e.target.value)}
                    options={[
                      { value: '', label: `Semua Game (${sessions.length} sesi)` },
                      ...games.map((g) => ({
                        value: g.id,
                        label: `${g.judul} [${g.game_code}] (${(sessionsByGameId.get(g.id) || []).length} peserta)`,
                      })),
                    ]}
                  />
                </div>
                <Input
                  label="Cari Siswa / Kelas"
                  value={analyticsSearch}
                  onChange={(e) => setAnalyticsSearch(e.target.value)}
                  placeholder="Nama siswa atau kelas..."
                />
                <Input
                  label="KKM Ketuntasan"
                  type="number"
                  min={0}
                  max={100}
                  value={kkmThreshold}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setKkmThreshold(Number.isFinite(val) ? Math.min(100, Math.max(0, val)) : 75);
                  }}
                />
              </div>

              {/* KPI Summary */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Total Peserta</p>
                  <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                    {filteredSessions.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Rata-Rata Nilai</p>
                  <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                    {filteredSessions.length > 0 ? filteredAvgScore : '—'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    Ketuntasan (≥ {kkmThreshold})
                  </p>
                  <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">
                    {filteredPassRate}%{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({filteredPassCount}/{filteredSessions.length})
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Tertinggi / Terendah</p>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                    {filteredSessions.length > 0
                      ? `${filteredHighLow.max} / ${filteredHighLow.min}`
                      : '—'}
                  </p>
                </div>
              </div>

              {/* Tabel 1: Daftar Nilai Siswa */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-600" />
                  Daftar Nilai Peserta Didik ({filteredSessions.length})
                </h3>
                {filteredSessions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                    Tidak ada hasil siswa yang cocok dengan filter saat ini.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-left text-xs sm:text-sm border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-900/60">
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                          <th className="py-3 px-3">No</th>
                          <th className="py-3 px-3">Nama Siswa</th>
                          <th className="py-3 px-3">Kelas</th>
                          <th className="py-3 px-3">Game</th>
                          <th className="py-3 px-3">Benar / Salah</th>
                          <th className="py-3 px-3">Skor</th>
                          <th className="py-3 px-3">Ketuntasan</th>
                          <th className="py-3 px-3">Waktu Selesai</th>
                          <th className="py-3 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredSessions.map((s, idx) => {
                          const matchedGame = resolveSessionGame(s);
                          const isPass = Number(s.skor || 0) >= kkmThreshold;
                          return (
                            <tr
                              key={s.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                            >
                              <td className="py-3 px-3 text-slate-500">{idx + 1}</td>
                              <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100">
                                {s.nama_siswa}
                              </td>
                              <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                                {s.kelas}
                              </td>
                              <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {matchedGame?.judul || s.game_code}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {s.game_code}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                  {s.jumlah_benar}
                                </span>{' '}
                                /{' '}
                                <span className="text-red-600 dark:text-red-400 font-semibold">
                                  {s.jumlah_salah}
                                </span>
                              </td>
                              <td className="py-3 px-3 font-bold text-base text-slate-900 dark:text-slate-100">
                                {s.skor}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                    isPass
                                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                  }`}
                                >
                                  {isPass ? 'Tuntas' : 'Belum Tuntas'}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                                {formatDateTimeId(s.waktu_selesai || s.createdAt)}
                              </td>
                              <td className="py-3 px-3 text-right">
                                <button
                                  type="button"
                                  disabled={deletingSessionId === s.id}
                                  onClick={() => handleDeleteSession(s.id)}
                                  className="text-xs text-red-600 hover:text-red-800 dark:text-red-400 p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer disabled:opacity-50"
                                  title="Hapus data sesi siswa ini"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Tabel 2: Ringkasan Per Game */}
              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  Ringkasan Per Game
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/60">
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-500">
                        <th className="py-2.5 px-3">Judul Game</th>
                        <th className="py-2.5 px-3">Mapel &amp; Kelas</th>
                        <th className="py-2.5 px-3">Peserta</th>
                        <th className="py-2.5 px-3">Rata-Rata</th>
                        <th className="py-2.5 px-3">Ketuntasan</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {games.map((g) => {
                        const rel = resolveGameRelations(g);
                        const gameSessions = sessionsByGameId.get(g.id) || [];
                        const count = gameSessions.length;
                        const gAvg =
                          count > 0
                            ? (
                                gameSessions.reduce((acc, s) => acc + Number(s.skor || 0), 0) /
                                count
                              ).toFixed(1)
                            : '—';
                        const gPass =
                          count > 0
                            ? Math.round(
                                (gameSessions.filter((s) => Number(s.skor || 0) >= kkmThreshold)
                                  .length /
                                  count) *
                                  100
                              )
                            : 0;
                        return (
                          <tr key={g.id}>
                            <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100">
                              <button
                                type="button"
                                onClick={() =>
                                  setAnalyticsGameFilter((prev) => (prev === g.id ? '' : g.id))
                                }
                                className="text-left hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                              >
                                {g.judul}
                              </button>
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                              {rel.subjectLabel} · {rel.classLabel}
                            </td>
                            <td className="py-3 px-3 font-semibold">{count}x</td>
                            <td className="py-3 px-3 font-semibold text-emerald-700 dark:text-emerald-400">
                              {gAvg}
                            </td>
                            <td className="py-3 px-3">{count > 0 ? `${gPass}%` : '—'}</td>
                            <td className="py-3 px-3">{g.status_publikasi}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Analisis Soal Paling Banyak Dijawab Salah */}
              {questionErrorAnalysis.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    Analisis Soal Paling Banyak Dijawab Salah
                  </h3>
                  <div className="space-y-2.5">
                    {questionErrorAnalysis.slice(0, 8).map((item, idx) => (
                      <div
                        key={`${item.gameTitle}-${item.questionNumber}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-3.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                          <div className="space-y-0.5 flex-1 min-w-0">
                            <span className="text-[11px] font-semibold text-slate-500">
                              {item.gameTitle} · Soal #{item.questionNumber}
                            </span>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.pertanyaan}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-bold ${
                              item.wrongPercent >= 50
                                ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            Salah: {item.wrongCount}/{item.totalAttempts} ({item.wrongPercent}%)
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              item.wrongPercent >= 50 ? 'bg-red-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${item.wrongPercent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Detail / Edit Soal / Pratinjau Interaktif Guru */}
      <Modal
        open={Boolean(selectedGame)}
        onClose={() => setSelectedGame(null)}
        title={selectedGame?.judul || 'Detail Game Pembelajaran'}
        subtitle={
          selectedGame
            ? `Kode: ${selectedGame.game_code} · Diperbarui ${formatDateTimeId(selectedGame.updatedAt)}`
            : undefined
        }
        maxWidthClass="max-w-4xl"
      >
        {selectedGame && (
          <div className="space-y-5">
            <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <Button
                size="sm"
                variant={modalTab === 'detail' ? 'primary' : 'outline'}
                onClick={() => setModalTab('detail')}
                icon={<Edit3 className="w-3.5 h-3.5" />}
              >
                Editor &amp; Relasi Dokumen
              </Button>
              <Button
                size="sm"
                variant={modalTab === 'play' ? 'primary' : 'outline'}
                onClick={() => {
                  setModalTab('play');
                  setPlayIdx(0);
                  setPlaySelectedAnswer(null);
                  setPlayScore(0);
                  setPlayFinished(false);
                }}
                icon={<Play className="w-3.5 h-3.5" />}
              >
                Simulasi Pratinjau Guru ({editQuestions.length} Soal)
              </Button>
            </div>

            {modalTab === 'detail' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="Judul Game"
                    value={editJudul}
                    onChange={(e) => setEditJudul(e.target.value)}
                  />
                  <Input
                    label="Materi Pokok"
                    value={editMateri}
                    onChange={(e) => setEditMateri(e.target.value)}
                  />
                  <Select
                    label="Status Publikasi"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as LearningGamePublishStatus)}
                    options={PUBLISH_STATUS_OPTIONS}
                  />
                  <Input
                    label="Durasi per Soal (detik)"
                    type="number"
                    min={5}
                    max={600}
                    value={editWaktuDetik}
                    onChange={(e) => setEditWaktuDetik(Number(e.target.value) || 30)}
                  />
                </div>

                {/* Relational ID info */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-xs space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-slate-200">
                    Relasi Data Sumber SIPENA MI:
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Kelas: {resolveGameRelations(selectedGame).classLabel} · Mapel:{' '}
                    {resolveGameRelations(selectedGame).subjectLabel}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    Tujuan Pembelajaran: {selectedGame.tujuan_pembelajaran}
                  </p>
                </div>

                {/* Editable Questions */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Daftar Pertanyaan ({editQuestions.length})
                    </h4>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setEditQuestions((prev) => [
                          ...prev,
                          {
                            pertanyaan: `Soal baru ${prev.length + 1}`,
                            opsi: ['Jawaban benar', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
                            jawaban_benar: 0,
                            pembahasan: '',
                          },
                        ])
                      }
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Tambah Soal
                    </Button>
                  </div>

                  {editQuestions.map((q, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-slate-900"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          Soal #{idx + 1}
                        </span>
                        {editQuestions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditQuestions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs text-red-600 hover:underline cursor-pointer"
                          >
                            Hapus Soal
                          </button>
                        )}
                      </div>
                      <Textarea
                        rows={2}
                        value={q.pertanyaan}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, pertanyaan: val } : item))
                          );
                        }}
                      />
                      {Array.isArray(q.opsi) && q.opsi.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.opsi.map((opt, optIdx) => (
                            <div key={optIdx} className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`correct_${idx}`}
                                checked={Number(q.jawaban_benar) === optIdx}
                                onChange={() =>
                                  setEditQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, jawaban_benar: optIdx } : item
                                    )
                                  )
                                }
                                title="Tandai sebagai jawaban benar"
                              />
                              <Input
                                value={opt}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setEditQuestions((prev) =>
                                    prev.map((item, i) =>
                                      i === idx && item.opsi
                                        ? {
                                            ...item,
                                            opsi: item.opsi.map((o, oi) =>
                                              oi === optIdx ? val : o
                                            ),
                                          }
                                        : item
                                    )
                                  );
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                      <Input
                        label="Pembahasan"
                        value={q.pembahasan || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditQuestions((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, pembahasan: val } : item))
                          );
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <Button variant="outline" onClick={() => setSelectedGame(null)}>
                    Tutup
                  </Button>
                  <Button
                    onClick={handleSaveEditedGame}
                    loading={savingEdit}
                    icon={<Save className="w-4 h-4" />}
                  >
                    Simpan Perubahan ke Firestore
                  </Button>
                </div>
              </div>
            ) : (
              /* Simulasi Pratinjau Guru */
              <div className="space-y-4">
                {editQuestions.length === 0 ? (
                  <EmptyState
                    icon={<Gamepad2 className="w-6 h-6" />}
                    title="Belum Ada Soal"
                    description="Tambahkan soal di tab Editor sebelum menjalankan pratinjau."
                  />
                ) : playFinished ? (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-6 text-center space-y-3">
                    <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600 dark:text-emerald-400" />
                    <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      Pratinjau Selesai!
                    </h4>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Skor Simulasi: <strong>{playScore}</strong> dari{' '}
                      <strong>{editQuestions.length}</strong> soal (
                      {Math.round((playScore / editQuestions.length) * 100)}%)
                    </p>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setPlayIdx(0);
                        setPlaySelectedAnswer(null);
                        setPlayScore(0);
                        setPlayFinished(false);
                      }}
                    >
                      Ulangi Simulasi
                    </Button>
                  </div>
                ) : (
                  (() => {
                    const currentQ = editQuestions[playIdx];
                    const opts = currentQ.opsi && currentQ.opsi.length > 0
                      ? currentQ.opsi
                      : [String(currentQ.jawaban_benar)];
                    const correctIdx = typeof currentQ.jawaban_benar === 'number'
                      ? currentQ.jawaban_benar
                      : 0;
                    return (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span>
                            Soal {playIdx + 1} dari {editQuestions.length}
                          </span>
                          <span>Skor sementara: {playScore}</span>
                        </div>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {currentQ.pertanyaan}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {opts.map((opt, idx) => {
                            const answered = playSelectedAnswer !== null;
                            const isSelected = playSelectedAnswer === idx;
                            const isCorrect = idx === correctIdx;
                            let btnClass =
                              'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50';
                            if (answered) {
                              if (isCorrect) {
                                btnClass =
                                  'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200';
                              } else if (isSelected) {
                                btnClass =
                                  'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-900 dark:text-red-200';
                              }
                            }
                            return (
                              <button
                                key={idx}
                                type="button"
                                disabled={answered}
                                onClick={() => {
                                  setPlaySelectedAnswer(idx);
                                  if (idx === correctIdx) {
                                    setPlayScore((s) => s + 1);
                                  }
                                }}
                                className={`text-left px-4 py-3 rounded-xl border text-sm transition-colors cursor-pointer ${btnClass}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {playSelectedAnswer !== null && (
                          <div className="rounded-lg bg-slate-100 dark:bg-slate-800/80 p-3 text-xs text-slate-700 dark:text-slate-300 space-y-2">
                            <p>
                              <strong>Pembahasan:</strong>{' '}
                              {currentQ.pembahasan || 'Mengacu pada Tujuan Pembelajaran sumber.'}
                            </p>
                            <div className="flex justify-end">
                              <Button
                                size="sm"
                                onClick={() => {
                                  if (playIdx + 1 >= editQuestions.length) {
                                    setPlayFinished(true);
                                  } else {
                                    setPlayIdx((i) => i + 1);
                                    setPlaySelectedAnswer(null);
                                  }
                                }}
                              >
                                {playIdx + 1 >= editQuestions.length
                                  ? 'Lihat Hasil Simulasi'
                                  : 'Soal Berikutnya →'}
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* QR Code & Share Link Modal */}
      <Modal
        open={Boolean(qrGameTarget)}
        onClose={() => setQrGameTarget(null)}
        title={`QR Code & Tautan Siswa: ${qrGameTarget?.judul || ''}`}
        subtitle={`Kode Permainan: ${qrGameTarget?.game_code || ''}`}
        maxWidthClass="max-w-md"
      >
        {qrGameTarget && (
          <div className="space-y-5 text-center">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 inline-block shadow-sm">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code Game" className="w-56 h-56 mx-auto object-contain rounded-lg" />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
                  Membuat QR Code...
                </div>
              )}
            </div>

            {qrGameTarget.status_publikasi !== 'Publik' && (
              <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-3 text-left flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
                <p className="leading-relaxed">
                  <strong>Status game masih &quot;{qrGameTarget.status_publikasi}&quot;.</strong> Siswa belum bisa membuka kode ini sebelum status diubah ke <strong>Publik</strong>.
                </p>
                <Button
                  size="sm"
                  onClick={async () => {
                    const updated = await handleTogglePublish(qrGameTarget);
                    if (updated) {
                      setQrGameTarget(updated);
                    }
                  }}
                >
                  Publikasikan
                </Button>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Siswa dapat memindai QR Code di atas atau memasukkan kode berikut di halaman portal siswa:
              </p>
              <div className="inline-block font-mono bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-4 py-2 rounded-xl text-base border border-emerald-200 dark:border-emerald-900">
                {qrGameTarget.game_code}
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/85 dark:bg-amber-950/30 p-3 text-left space-y-2 text-xs text-amber-900 dark:text-amber-200">
              <p className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                Catatan Penting Akses Siswa &amp; 403 Error:
              </p>
              <p className="leading-relaxed text-[11px]">
                Jika siswa membuka tautan berdomain pratinjau AI Studio (<code>ais-dev-...run.app</code>), siswa akan menemui halaman error 403 karena memerlukan akun login pemilik. Harap masukkan domain produksi aplikasi (misal Firebase Hosting atau Custom Domain) di bawah ini atau deploy aplikasi ke produksi.
              </p>
              <Input
                label="Domain Produksi Aplikasi (Base URL)"
                value={prodBaseUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setProdBaseUrl(val);
                  localStorage.setItem('sipena_prod_url', val);
                }}
                placeholder="https://your-app.web.app"
              />
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-left space-y-1">
              <p className="text-[11px] font-semibold text-slate-500 uppercase">Tautan Langsung Siswa:</p>
              <p className="text-xs font-mono text-slate-700 dark:text-slate-300 break-all select-all">
                {`${(prodBaseUrl.trim() || window.location.origin).replace(/\/+$/, '')}/#/play/${qrGameTarget.game_code}`}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => handleCopyCode(qrGameTarget.game_code)}
                icon={<Copy className="w-4 h-4" />}
              >
                Salin Kode
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  const targetUrl = `${(prodBaseUrl.trim() || window.location.origin).replace(/\/+$/, '')}/#/play/${qrGameTarget.game_code}`;
                  try {
                    await navigator.clipboard.writeText(targetUrl);
                    showToast({ variant: 'success', title: 'Tautan Disalin', description: 'Tautan bermain siswa berhasil disalin.' });
                  } catch {
                    showToast({ variant: 'info', title: 'Tautan', description: targetUrl });
                  }
                }}
                icon={<ExternalLink className="w-4 h-4" />}
              >
                Salin Tautan
              </Button>
              {qrDataUrl && (
                <Button
                  onClick={async () => {
                    try {
                      const bytes = dataUrlToUint8Array(qrDataUrl);
                      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' });
                      triggerBlobDownload(blob, `QR-Game-${qrGameTarget.game_code}.png`);
                      showToast({ variant: 'success', title: 'QR Code Diunduh', description: `Berhasil mengunduh QR-Game-${qrGameTarget.game_code}.png` });
                    } catch {
                      showToast({ variant: 'error', title: 'Gagal Mengunduh', description: 'Tidak dapat mengunduh gambar QR Code.' });
                    }
                  }}
                  icon={<Download className="w-4 h-4" />}
                >
                  Unduh QR PNG
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Official Print / PDF / Word Preview Modal for Hasil & Analisis Siswa */}
      <PrintPreviewModal
        open={analyticsPrintOpen}
        onClose={() => setAnalyticsPrintOpen(false)}
        title={analyticsPrintTitle}
        subtitle={analyticsPrintSubtitle}
        blocks={analyticsPrintBlocks}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Hapus Game Pembelajaran"
        description="Apakah Anda yakin ingin menghapus game ini dari Firestore? Data yang dihapus tidak dapat dipulihkan."
        confirmLabel="Hapus"
        cancelLabel="Batal"
        loading={deleting}
        onConfirm={() => {
          if (deleteTargetId) {
            handleDeleteGame(deleteTargetId);
          }
        }}
        onClose={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
