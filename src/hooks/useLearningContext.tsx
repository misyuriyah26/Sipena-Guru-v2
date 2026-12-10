import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { academicYearService } from '../services/academicYearService';
import { aiService } from '../services/aiService';
import { classService } from '../services/classService';
import {
  buildAiContextPayload,
  contextService,
  type LearningContextInput,
} from '../services/contextService';
import { madrasahService } from '../services/madrasahService';
import { settingsService } from '../services/settingsService';
import { subjectService } from '../services/subjectService';
import { teacherService } from '../services/teacherService';
import type {
  AcademicYear,
  DepthLevel,
  LearningContext,
  Madrasah,
  ReferenceDocument,
  SchoolClass,
  Subject,
  Teacher,
  TeachingModule,
} from '../types/database';
import { DEFAULT_CURRICULUM_LABEL } from '../utils/constants';
import { applyAppTheme } from '../utils/appThemes';
import {
  DEFAULT_GEMINI_MODEL,
  getStoredGeminiKeyMode,
  normalizeGeminiKeyMode,
  setStoredGeminiKeyMode,
} from '../utils/aiProviders';
import { safeReqFase, safeReqSemester } from '../utils/firestoreSanitize';
import { extractErrorMessage } from '../utils/format';
import { useAuth } from './useAuth';

interface LearningContextValue {
  loadingMaster: boolean;
  masterError: string | null;
  madrasahs: Madrasah[];
  teachers: Teacher[];
  years: AcademicYear[];
  classes: SchoolClass[];
  subjects: Subject[];
  savedContexts: LearningContext[];
  referenceDocs: ReferenceDocument[];
  selectedContextId: string;
  selectedReferenceIds: string[];
  setSelectedReferenceIds: (ids: string[]) => void;
  draftContext: LearningContextInput;
  setDraftContext: (updater: LearningContextInput | ((prev: LearningContextInput) => LearningContextInput)) => void;
  setActiveSubject: (subjectId: string) => void;
  depth: DepthLevel;
  setDepth: (depth: DepthLevel) => void;
  modelName: string;
  setModelName: (model: string) => void;
  selectSavedContext: (id: string) => void;
  saveCurrentContext: (customLabel?: string) => Promise<LearningContext>;
  deleteSavedContext: (id: string) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
  buildPromptContext: (sourceContentText?: string) => Record<string, unknown>;
  syncedModuleId: string;
  setSyncedModuleId: (id: string) => void;
  applyModuleToContext: (mod: TeachingModule) => void;
}

const ACTIVE_SUBJECT_STORAGE_PREFIX = 'sipena_active_subject_';

function readStoredActiveSubjectId(uid: string): string {
  try {
    return localStorage.getItem(`${ACTIVE_SUBJECT_STORAGE_PREFIX}${uid}`) ?? '';
  } catch {
    return '';
  }
}

function writeStoredActiveSubjectId(uid: string, subjectId: string): void {
  try {
    const key = `${ACTIVE_SUBJECT_STORAGE_PREFIX}${uid}`;
    if (subjectId) {
      localStorage.setItem(key, subjectId);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

const DEFAULT_DRAFT: LearningContextInput = {
  nama_konteks: '',
  madrasah_id: '',
  teacher_id: '',
  academic_year_id: '',
  semester: 'Ganjil',
  class_id: '',
  subject_id: '',
  fase: 'B',
  materi_pokok: '',
  alokasi_waktu_jp: 2,
  jumlah_pertemuan: 1,
  karakteristik_siswa:
    'Peserta didik MI memiliki semangat belajar tinggi dengan variasi gaya belajar visual, auditori, dan kinestetik.',
  kurikulum: DEFAULT_CURRICULUM_LABEL,
  referensi_cp: '',
  tujuan_pembelajaran: '',
  model_pembelajaran: 'Pembelajaran Mendalam (Deep Learning: Memahami – Mengaplikasi – Merefleksi)',
  metode_pembelajaran: 'Eksplorasi kontekstual, diskusi kelompok, demonstrasi, dan refleksi terbimbing',
  catatan_kurikulum: '',
};

const LearningContextReactCtx = createContext<LearningContextValue | undefined>(undefined);

export function LearningContextProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [masterError, setMasterError] = useState<string | null>(null);

  const [madrasahs, setMadrasahs] = useState<Madrasah[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [savedContexts, setSavedContexts] = useState<LearningContext[]>([]);
  const [referenceDocs, setReferenceDocs] = useState<ReferenceDocument[]>([]);

  const [selectedContextId, setSelectedContextId] = useState('');
  const [syncedModuleId, setSyncedModuleId] = useState('');
  const [selectedReferenceIds, setSelectedReferenceIds] = useState<string[]>([]);
  const [draftContext, setDraftContext] = useState<LearningContextInput>(DEFAULT_DRAFT);
  const [depth, setDepth] = useState<DepthLevel>('Standar');
  const [modelName, setModelName] = useState('gemini-4-hydrogen');
  const draftPopulatedRef = useRef(false);
  const masterHydratedRef = useRef(false);

  useEffect(() => {
    draftPopulatedRef.current = Boolean(
      draftContext.madrasah_id || draftContext.subject_id || draftContext.materi_pokok
    );
  }, [draftContext.madrasah_id, draftContext.subject_id, draftContext.materi_pokok]);

  useEffect(() => {
    if (!user || !masterHydratedRef.current) return;
    writeStoredActiveSubjectId(user.uid, draftContext.subject_id ?? '');
  }, [user, draftContext.subject_id]);

  const refreshWorkspaceData = useCallback(async () => {
    if (!user) {
      setLoadingMaster(false);
      return;
    }
    setLoadingMaster(true);
    setMasterError(null);
    try {
      const results = await Promise.allSettled([
        madrasahService.list(user.uid),
        teacherService.list(user.uid),
        academicYearService.list(user.uid),
        classService.listRaw(user.uid),
        subjectService.list(user.uid),
        settingsService.getOrCreate(user.uid),
        contextService.list(user.uid),
        aiService.listReferenceDocuments(user.uid),
      ]);

      const mads = results[0].status === 'fulfilled' ? results[0].value : [];
      const tchs = results[1].status === 'fulfilled' ? results[1].value : [];
      const yrs = results[2].status === 'fulfilled' ? results[2].value : [];
      const rawCls = results[3].status === 'fulfilled' ? results[3].value : [];
      const cls = classService.attachRelations(rawCls, tchs, yrs);
      const subjs = results[4].status === 'fulfilled' ? results[4].value : [];
      const setting =
        results[5].status === 'fulfilled'
          ? results[5].value
          : {
              id: user.uid,
              userId: user.uid,
              active_academic_year_id: null,
              active_madrasah_id: null,
              active_teacher_id: null,
              kurikulum_default: DEFAULT_CURRICULUM_LABEL,
              ukuran_kertas: 'A4' as const,
              kop_surat_otomatis: true,
              bahasa_dokumen: 'id',
              ai_model_default: 'gemini-4-hydrogen',
              ai_provider: 'auto',
              ai_base_url: null,
              gemini_api_key: null,
              default_export_format: 'DOCX' as const,
              default_template_style: 'Madrasah' as const,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
      const ctxs = results[6].status === 'fulfilled' ? results[6].value : [];
      const refs = results[7].status === 'fulfilled' ? results[7].value : [];

      const firstRejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (firstRejected && results.every((r) => r.status === 'rejected')) {
        throw firstRejected.reason;
      }

      setMadrasahs(mads);
      setTeachers(tchs);
      setYears(yrs);
      setClasses(cls);
      setSubjects(subjs);
      setSavedContexts(ctxs);
      setReferenceDocs(refs);
      setModelName(
        setting.ai_model_default && setting.ai_model_default.toLowerCase().includes('gemini')
          ? setting.ai_model_default
          : DEFAULT_GEMINI_MODEL
      );
      if (results[5].status === 'fulfilled') {
        if ((setting as any).app_theme) {
          applyAppTheme((setting as any).app_theme);
        }
        if (getStoredGeminiKeyMode(user.uid) === null) {
          setStoredGeminiKeyMode(user.uid, normalizeGeminiKeyMode(setting.ai_provider));
        }
      }

      const storedSubjectId = readStoredActiveSubjectId(user.uid);
      const hasSubject = (id?: string | null) => Boolean(id && subjs.some((s) => s.id === id));
      const resolveSubjectId = (preferred?: string | null) => {
        if (hasSubject(preferred)) return preferred as string;
        if (hasSubject(storedSubjectId)) return storedSubjectId;
        return subjs[0]?.id ?? '';
      };

      if (!draftPopulatedRef.current) {
        const latestCtx = ctxs[0];
        if (latestCtx) {
          setSelectedContextId(latestCtx.id);
          setDraftContext({
            nama_konteks: latestCtx.nama_konteks ?? '',
            madrasah_id: latestCtx.madrasah_id ?? setting.active_madrasah_id ?? mads[0]?.id ?? '',
            teacher_id: latestCtx.teacher_id ?? setting.active_teacher_id ?? tchs[0]?.id ?? '',
            academic_year_id:
              latestCtx.academic_year_id ??
              setting.active_academic_year_id ??
              yrs.find((y) => y.is_active)?.id ??
              yrs[0]?.id ??
              '',
            semester: safeReqSemester(
              latestCtx.semester ?? yrs.find((y) => y.is_active)?.semester,
              'Ganjil'
            ),
            class_id: latestCtx.class_id ?? cls[0]?.id ?? '',
            subject_id: resolveSubjectId(storedSubjectId || latestCtx.subject_id),
            fase: safeReqFase(latestCtx.fase ?? cls[0]?.fase, 'B'),
            materi_pokok: latestCtx.materi_pokok ?? '',
            alokasi_waktu_jp: latestCtx.alokasi_waktu_jp ?? 2,
            jumlah_pertemuan: latestCtx.jumlah_pertemuan ?? 1,
            karakteristik_siswa:
              latestCtx.karakteristik_siswa ?? DEFAULT_DRAFT.karakteristik_siswa,
            kurikulum: latestCtx.kurikulum ?? setting.kurikulum_default,
            referensi_cp: latestCtx.referensi_cp ?? '',
            tujuan_pembelajaran: latestCtx.tujuan_pembelajaran ?? '',
            model_pembelajaran: latestCtx.model_pembelajaran ?? DEFAULT_DRAFT.model_pembelajaran,
            metode_pembelajaran: latestCtx.metode_pembelajaran ?? DEFAULT_DRAFT.metode_pembelajaran,
            catatan_kurikulum: latestCtx.catatan_kurikulum ?? '',
          });
        } else {
          const activeYear =
            yrs.find((y) => y.id === setting.active_academic_year_id) ??
            yrs.find((y) => y.is_active) ??
            yrs[0];
          const defaultCls = cls[0];
          setDraftContext((prev) => ({
            ...prev,
            madrasah_id: setting.active_madrasah_id ?? mads[0]?.id ?? '',
            teacher_id:
              setting.active_teacher_id ??
              tchs.find((t) => t.is_primary)?.id ??
              tchs[0]?.id ??
              '',
            academic_year_id: activeYear?.id ?? '',
            semester: safeReqSemester(activeYear?.semester, 'Ganjil'),
            class_id: defaultCls?.id ?? '',
            subject_id: resolveSubjectId(storedSubjectId),
            fase: safeReqFase(defaultCls?.fase, 'B'),
            kurikulum: setting.kurikulum_default || DEFAULT_DRAFT.kurikulum,
          }));
        }
      } else {
        setDraftContext((prev) => {
          if (hasSubject(prev.subject_id)) return prev;
          const fallbackId = resolveSubjectId(storedSubjectId);
          if (fallbackId === prev.subject_id) return prev;
          return { ...prev, subject_id: fallbackId };
        });
      }
      masterHydratedRef.current = true;
    } catch (err) {
      setMasterError(extractErrorMessage(err, 'Gagal memuat data konteks pembelajaran.'));
    } finally {
      setLoadingMaster(false);
    }
  }, [user]);

  useEffect(() => {
    refreshWorkspaceData();
  }, [refreshWorkspaceData]);

  const setActiveSubject = useCallback(
    (subjectId: string) => {
      if (user) {
        writeStoredActiveSubjectId(user.uid, subjectId);
      }
      setDraftContext((prev) =>
        prev.subject_id === subjectId ? prev : { ...prev, subject_id: subjectId }
      );
    },
    [user]
  );

  const selectSavedContext = useCallback(
    (id: string) => {
      setSelectedContextId(id);
      const found = savedContexts.find((c) => c.id === id);
      if (!found) return;
      setDraftContext({
        nama_konteks: found.nama_konteks ?? '',
        madrasah_id: found.madrasah_id ?? '',
        teacher_id: found.teacher_id ?? '',
        academic_year_id: found.academic_year_id ?? '',
        semester: safeReqSemester(found.semester, 'Ganjil'),
        class_id: found.class_id ?? '',
        subject_id: found.subject_id ?? '',
        fase: safeReqFase(found.fase, 'B'),
        materi_pokok: found.materi_pokok ?? '',
        alokasi_waktu_jp: found.alokasi_waktu_jp ?? 2,
        jumlah_pertemuan: found.jumlah_pertemuan ?? 1,
        karakteristik_siswa: found.karakteristik_siswa ?? '',
        kurikulum: found.kurikulum ?? DEFAULT_CURRICULUM_LABEL,
        referensi_cp: found.referensi_cp ?? '',
        tujuan_pembelajaran: found.tujuan_pembelajaran ?? '',
        model_pembelajaran: found.model_pembelajaran ?? '',
        metode_pembelajaran: found.metode_pembelajaran ?? '',
        catatan_kurikulum: found.catatan_kurikulum ?? '',
      });
    },
    [savedContexts]
  );

  const saveCurrentContext = useCallback(
    async (customLabel?: string): Promise<LearningContext> => {
      if (!user) throw new Error('Pengguna belum login.');
      const subj = subjects.find((s) => s.id === draftContext.subject_id);
      const cls = classes.find((c) => c.id === draftContext.class_id);
      const autoName =
        customLabel?.trim() ||
        draftContext.nama_konteks?.trim() ||
        `${subj?.nama_mapel || 'Mapel'} · ${cls ? `Kelas ${cls.tingkat}` : `Fase ${draftContext.fase}`}${draftContext.materi_pokok ? ` — ${draftContext.materi_pokok}` : ''}`;

      const payload: LearningContextInput = {
        ...draftContext,
        nama_konteks: autoName.slice(0, 150),
      };

      let saved: LearningContext;
      if (selectedContextId && !customLabel) {
        saved = await contextService.update(user.uid, selectedContextId, payload);
      } else {
        saved = await contextService.create(user.uid, payload);
        setSelectedContextId(saved.id);
      }
      const nextList = await contextService.list(user.uid);
      setSavedContexts(nextList);
      return saved;
    },
    [user, draftContext, selectedContextId, subjects, classes]
  );

  const deleteSavedContext = useCallback(
    async (id: string) => {
      if (!user) return;
      await contextService.remove(id);
      if (selectedContextId === id) {
        setSelectedContextId('');
        setDraftContext((prev) => ({ ...prev, nama_konteks: '' }));
      }
      const nextList = await contextService.list(user.uid);
      setSavedContexts(nextList);
    },
    [user, selectedContextId]
  );

  const buildPromptContext = useCallback(
    (sourceContentText?: string) => {
      const selectedRefs = referenceDocs
        .filter((r) => selectedReferenceIds.includes(r.id))
        .map((r) => ({
          title: r.title,
          summary: r.summary ?? undefined,
          excerpt: r.extracted_text.slice(0, 6000),
        }));

      return buildAiContextPayload({
        context: draftContext,
        madrasahs,
        teachers,
        years,
        classes,
        subjects,
        sourceContentText,
        referenceTexts: selectedRefs,
      });
    },
    [draftContext, madrasahs, teachers, years, classes, subjects, referenceDocs, selectedReferenceIds]
  );

  const applyModuleToContext = useCallback((mod: TeachingModule) => {
    setSyncedModuleId(mod.id);
    const moduleTopics = Array.isArray(mod.kegiatan_pembelajaran)
      ? mod.kegiatan_pembelajaran.map((k) => k.topik?.trim()).filter(Boolean)
      : [];
    const derivedMateri =
      moduleTopics.length > 0
        ? moduleTopics.slice(0, 4).join('; ').slice(0, 200)
        : mod.judul || '';

    setDraftContext((prev) => ({
      ...prev,
      kurikulum: mod.kurikulum?.trim() ? mod.kurikulum : prev.kurikulum,
      fase: safeReqFase(mod.fase, prev.fase),
      semester: mod.semester ? safeReqSemester(mod.semester, prev.semester ?? 'Ganjil') : prev.semester,
      subject_id: mod.subject_id || prev.subject_id,
      class_id: mod.class_id || prev.class_id,
      academic_year_id: mod.academic_year_id || prev.academic_year_id,
      teacher_id: mod.teacher_id || prev.teacher_id,
      madrasah_id: mod.madrasah_id || prev.madrasah_id,
      model_pembelajaran: mod.model_pembelajaran?.trim() ? mod.model_pembelajaran : prev.model_pembelajaran,
      metode_pembelajaran: mod.metode_pembelajaran?.trim() ? mod.metode_pembelajaran : prev.metode_pembelajaran,
      tujuan_pembelajaran: mod.tujuan_pembelajaran?.trim() ? mod.tujuan_pembelajaran : prev.tujuan_pembelajaran,
      alokasi_waktu_jp: mod.alokasi_waktu_jp ?? prev.alokasi_waktu_jp,
      jumlah_pertemuan: mod.jumlah_pertemuan ?? prev.jumlah_pertemuan,
      materi_pokok: derivedMateri || prev.materi_pokok,
    }));
  }, []);

  return (
    <LearningContextReactCtx.Provider
      value={{
        loadingMaster,
        masterError,
        madrasahs,
        teachers,
        years,
        classes,
        subjects,
        savedContexts,
        referenceDocs,
        selectedContextId,
        selectedReferenceIds,
        setSelectedReferenceIds,
        draftContext,
        setDraftContext,
        setActiveSubject,
        depth,
        setDepth,
        modelName,
        setModelName,
        selectSavedContext,
        saveCurrentContext,
        deleteSavedContext,
        refreshWorkspaceData,
        buildPromptContext,
        syncedModuleId,
        setSyncedModuleId,
        applyModuleToContext,
      }}
    >
      {children}
    </LearningContextReactCtx.Provider>
  );
}

export function useLearningContext() {
  const ctx = useContext(LearningContextReactCtx);
  if (!ctx) {
    throw new Error('useLearningContext harus digunakan di dalam LearningContextProvider');
  }
  return ctx;
}
