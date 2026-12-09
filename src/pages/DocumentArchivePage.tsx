import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Archive,
  Copy,
  Edit3,
  Eye,
  FileDown,
  FilePenLine,
  FileText,
  FolderOpen,
  History,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { PrintPreviewModal } from '../components/ai/PrintPreviewModal';
import { DocumentEditorModal } from '../components/editor/DocumentEditorModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { documentMetadataSchema } from '../lib/validators';
import { academicYearService } from '../services/academicYearService';
import { classService } from '../services/classService';
import { documentService, type DocumentFilters } from '../services/documentService';
import { madrasahService } from '../services/madrasahService';
import { subjectService } from '../services/subjectService';
import { teacherService } from '../services/teacherService';
import type {
  AcademicYear,
  DocumentBlock,
  DocumentRecord,
  DocumentStatus,
  DocumentVersion,
  FaseType,
  Madrasah,
  SchoolClass,
  SemesterType,
  Subject,
  Teacher,
  TemplateDesignStyle,
} from '../types/database';
import {
  DOCUMENT_KINDS,
  DOCUMENT_STATUS_OPTIONS,
  TEMPLATE_DESIGN_STYLES,
} from '../utils/constants';
import {
  dedupeClassText,
  extractErrorMessage,
  formatClassLabel,
  formatDateTimeId,
  isSafeUrl,
} from '../utils/format';

interface DocumentArchivePageProps {
  initialOpenCreate?: boolean;
  initialJenisDokumen?: string;
  onConsumeInitialAction?: () => void;
}

interface DocumentFormState {
  judul: string;
  jenis_dokumen: string;
  academic_year_id: string;
  semester: '' | SemesterType;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  madrasah_id: string;
  fase: '' | FaseType;
  status: DocumentStatus;
  folder_name: string;
  template_style: TemplateDesignStyle;
  ringkasan: string;
  file_url: string;
  tags: string;
}

const EMPTY_FORM: DocumentFormState = {
  judul: '',
  jenis_dokumen: 'Modul Ajar',
  academic_year_id: '',
  semester: 'Ganjil',
  class_id: '',
  subject_id: '',
  teacher_id: '',
  madrasah_id: '',
  fase: '',
  status: 'Draft',
  folder_name: '',
  template_style: 'Madrasah',
  ringkasan: '',
  file_url: '',
  tags: '',
};

type GroupMode = 'none' | 'folder' | 'jenis' | 'mapel' | 'tahun';

function buildFallbackBlocksForExport(doc: DocumentRecord): DocumentBlock[] {
  if (doc.content_blocks && doc.content_blocks.length > 0) {
    return doc.content_blocks;
  }
  return [
    {
      id: `meta-${doc.id}`,
      type: 'table',
      title: 'Informasi Dokumen',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Jenis Dokumen', doc.jenis_dokumen],
        ['Mata Pelajaran', doc.subject?.nama_mapel || '—'],
        [
          'Kelas / Fase',
          doc.school_class
            ? formatClassLabel(doc.school_class, 'paren')
            : doc.fase
            ? `Fase ${doc.fase}`
            : '—',
        ],
        [
          'Tahun / Semester',
          `${doc.academic_year?.tahun_pelajaran || '—'}${doc.semester ? ` · ${doc.semester}` : ''}`,
        ],
        ['Status', `${doc.status} (v${doc.version_number})`],
      ],
    },
    {
      id: `ringkasan-${doc.id}`,
      type: 'heading',
      title: 'Ringkasan Isi Dokumen',
    },
    {
      id: `isi-${doc.id}`,
      type: 'paragraph',
      text:
        doc.ringkasan ||
        'Buka dokumen ini melalui Editor Dokumen SIPENA-MISP untuk menyusun bagian isi dan tabel secara lengkap.',
    },
  ];
}

export function DocumentArchivePage({
  initialOpenCreate = false,
  initialJenisDokumen,
  onConsumeInitialAction,
}: DocumentArchivePageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [madrasahs, setMadrasahs] = useState<Madrasah[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<DocumentFilters>({
    academicYearId: '',
    semester: '',
    classId: '',
    subjectId: '',
    jenisDokumen: initialJenisDokumen ?? '',
    status: '',
    folderName: '',
    search: '',
    sortBy: 'newest',
  });
  const [groupMode, setGroupMode] = useState<GroupMode>('none');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentRecord | null>(null);
  const [form, setForm] = useState<DocumentFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [editorDoc, setEditorDoc] = useState<DocumentRecord | null>(null);
  const [exportDoc, setExportDoc] = useState<DocumentRecord | null>(null);

  const [versionsDoc, setVersionsDoc] = useState<DocumentRecord | null>(null);
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DocumentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMasterOptions = useCallback(async () => {
    if (!user) return;
    const [yrs, cls, subjs, tchs, mads] = await Promise.all([
      academicYearService.list(user.uid),
      classService.list(user.uid),
      subjectService.list(user.uid),
      teacherService.list(user.uid),
      madrasahService.list(user.uid),
    ]);
    setYears(yrs);
    setClasses(cls);
    setSubjects(subjs);
    setTeachers(tchs);
    setMadrasahs(mads);
  }, [user]);

  const loadDocuments = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [docs] = await Promise.all([
        documentService.list(user.uid, filters),
        loadMasterOptions(),
      ]);
      setDocuments(docs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat arsip dokumen.'));
    } finally {
      setLoading(false);
    }
  }, [user, filters, loadMasterOptions]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const availableFolders = useMemo(() => {
    const set = new Set<string>();
    documents.forEach((d) => {
      if (d.folder_name) set.add(d.folder_name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [documents]);

  const openCreate = useCallback(
    (presetJenis?: string) => {
      const activeYear = years.find((y) => y.is_active) ?? years[0];
      const primaryTeacher = teachers.find((t) => t.is_primary) ?? teachers[0];
      const defaultMadrasah = madrasahs[0];
      setEditing(null);
      setForm({
        ...EMPTY_FORM,
        jenis_dokumen: presetJenis || 'Modul Ajar',
        academic_year_id: activeYear?.id ?? '',
        semester: activeYear?.semester ?? 'Ganjil',
        teacher_id: primaryTeacher?.id ?? '',
        madrasah_id: defaultMadrasah?.id ?? '',
      });
      setFieldErrors({});
      setModalOpen(true);
    },
    [years, teachers, madrasahs]
  );

  useEffect(() => {
    if (initialJenisDokumen !== undefined) {
      setFilters((prev) => ({ ...prev, jenisDokumen: initialJenisDokumen }));
    }
    if (initialOpenCreate && !loading) {
      openCreate(initialJenisDokumen);
      onConsumeInitialAction?.();
    } else if (!initialOpenCreate && initialJenisDokumen !== undefined) {
      onConsumeInitialAction?.();
    }
  }, [initialOpenCreate, initialJenisDokumen, loading, openCreate, onConsumeInitialAction]);

  const openEdit = (doc: DocumentRecord) => {
    setEditing(doc);
    setForm({
      judul: doc.judul,
      jenis_dokumen: doc.jenis_dokumen,
      academic_year_id: doc.academic_year_id ?? '',
      semester: doc.semester ?? '',
      class_id: doc.class_id ?? '',
      subject_id: doc.subject_id ?? '',
      teacher_id: doc.teacher_id ?? '',
      madrasah_id: doc.madrasah_id ?? '',
      fase: doc.fase ?? '',
      status: doc.status,
      folder_name: doc.folder_name ?? '',
      template_style: doc.template_style || 'Madrasah',
      ringkasan: doc.ringkasan ?? '',
      file_url: doc.file_url ?? '',
      tags: (doc.tags ?? []).join(', '),
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openVersionsModal = async (doc: DocumentRecord) => {
    if (!user) return;
    setVersionsDoc(doc);
    setVersions([]);
    setLoadingVersions(true);
    try {
      const list = await documentService.listVersions(user.uid, doc.id);
      setVersions(list);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat riwayat versi',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleRestoreVersion = async (v: DocumentVersion) => {
    if (!user || !versionsDoc || !v.snapshot_blocks) return;
    setRestoringVersionId(v.id);
    try {
      const updated = await documentService.saveEditorContent(user.uid, versionsDoc.id, {
        judul: v.judul || versionsDoc.judul,
        status: versionsDoc.status,
        folder_name: versionsDoc.folder_name,
        template_style: versionsDoc.template_style || 'Madrasah',
        content_blocks: v.snapshot_blocks,
        currentVersionNumber: versionsDoc.version_number,
        createVersionSnapshot: true,
        catatanPerubahan: `Dipulihkan dari riwayat versi v${v.version_number}.`,
      });
      showToast({
        variant: 'success',
        title: `Versi v${v.version_number} dipulihkan`,
        description: `Tersimpan sebagai versi terbaru v${updated.version_number}.`,
      });
      setVersionsDoc(null);
      await loadDocuments();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memulihkan versi',
        description: extractErrorMessage(err),
      });
    } finally {
      setRestoringVersionId(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = documentMetadataSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((iss) => {
        nextErr[String(iss.path[0] ?? 'form')] = iss.message;
      });
      setFieldErrors(nextErr);
      return;
    }

    setSaving(true);
    try {
      const tagsArray = (parsed.data.tags ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      const selectedClass = classes.find((c) => c.id === parsed.data.class_id);
      const resolvedFase = (parsed.data.fase || selectedClass?.fase || null) as FaseType | null;

      const payload = {
        judul: parsed.data.judul,
        jenis_dokumen: parsed.data.jenis_dokumen,
        academic_year_id: parsed.data.academic_year_id || null,
        semester: (parsed.data.semester || null) as SemesterType | null,
        class_id: parsed.data.class_id || null,
        subject_id: parsed.data.subject_id || null,
        teacher_id: parsed.data.teacher_id || null,
        madrasah_id: parsed.data.madrasah_id || null,
        fase: resolvedFase,
        status: parsed.data.status,
        folder_name: parsed.data.folder_name || null,
        template_style: parsed.data.template_style || 'Madrasah',
        ringkasan: parsed.data.ringkasan || null,
        file_url: parsed.data.file_url || null,
        tags: tagsArray,
        is_archived: parsed.data.status === 'Arsip',
      };

      if (editing) {
        await documentService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Metadata dokumen diperbarui' });
      } else {
        await documentService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Dokumen disimpan ke arsip' });
      }

      setModalOpen(false);
      await loadDocuments();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan dokumen',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (doc: DocumentRecord) => {
    if (!user) return;
    try {
      await documentService.duplicate(user.uid, doc);
      showToast({
        variant: 'success',
        title: 'Dokumen berhasil diduplikasi',
        description: `Salinan "${doc.judul}" dibuat sebagai Draft.`,
      });
      await loadDocuments();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menduplikasi dokumen',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await documentService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Dokumen dihapus dari arsip' });
      setDeleteTarget(null);
      await loadDocuments();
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

  const resetFilters = () => {
    setFilters({
      academicYearId: '',
      semester: '',
      classId: '',
      subjectId: '',
      jenisDokumen: '',
      status: '',
      folderName: '',
      search: '',
      sortBy: 'newest',
    });
  };

  const groupedDocuments = (() => {
    if (groupMode === 'none') return [{ groupTitle: '', rows: documents }];
    const map = new Map<string, DocumentRecord[]>();
    documents.forEach((doc) => {
      let key = 'Lainnya';
      if (groupMode === 'folder') key = doc.folder_name || 'Tanpa Folder';
      if (groupMode === 'jenis') key = doc.jenis_dokumen;
      if (groupMode === 'mapel') key = doc.subject?.nama_mapel ?? 'Tanpa Mata Pelajaran';
      if (groupMode === 'tahun') {
        key = doc.academic_year
          ? `${doc.academic_year.tahun_pelajaran} · Semester ${doc.academic_year.semester}`
          : 'Tanpa Tahun Pelajaran';
      }
      const list = map.get(key) ?? [];
      list.push(doc);
      map.set(key, list);
    });
    return Array.from(map.entries()).map(([groupTitle, rows]) => ({ groupTitle, rows }));
  })();

  const hasActiveFilters = Boolean(
    filters.academicYearId ||
      filters.semester ||
      filters.classId ||
      filters.subjectId ||
      filters.jenisDokumen ||
      filters.status ||
      filters.folderName ||
      filters.search
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Arsip Dokumen</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola folder perangkat ajar, edit isi di Editor Dokumen, pantau riwayat versi, dan ekspor ke Word (.docx) atau PDF.
          </p>
        </div>
        <Button onClick={() => openCreate()} icon={<Plus className="h-4 w-4" />}>
          Tambah Dokumen
        </Button>
      </div>

      {/* Filter, Search, Sort & Grouping Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={filters.search ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
              placeholder="Cari judul, folder, mapel, atau tag..."
              className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Filter Jenis Dokumen"
              value={filters.jenisDokumen ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, jenisDokumen: e.target.value }))}
              placeholder="Semua Jenis Dokumen"
              options={DOCUMENT_KINDS.map((k) => ({ value: k, label: k }))}
            />
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Filter Status Dokumen"
              value={filters.status ?? ''}
              onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
              placeholder="Semua Status"
              options={DOCUMENT_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
            />
          </div>

          <div className="md:col-span-2">
            <Select
              aria-label="Urutkan Dokumen"
              value={filters.sortBy ?? 'newest'}
              onChange={(e) =>
                setFilters((prev) => ({
                  ...prev,
                  sortBy: e.target.value as DocumentFilters['sortBy'],
                }))
              }
              options={[
                { value: 'newest', label: 'Terbaru' },
                { value: 'oldest', label: 'Terlama' },
                { value: 'title_asc', label: 'Judul A–Z' },
                { value: 'title_desc', label: 'Judul Z–A' },
              ]}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Select
            aria-label="Filter Tahun Pelajaran"
            value={filters.academicYearId ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, academicYearId: e.target.value }))}
            placeholder="Semua Tahun Pelajaran"
            options={years.map((y) => ({
              value: y.id,
              label: `${y.tahun_pelajaran} (${y.semester})`,
            }))}
          />
          <Select
            aria-label="Filter Semester"
            value={filters.semester ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, semester: e.target.value }))}
            placeholder="Semua Semester"
            options={[
              { value: 'Ganjil', label: 'Semester Ganjil' },
              { value: 'Genap', label: 'Semester Genap' },
            ]}
          />
          <Select
            aria-label="Filter Kelas"
            value={filters.classId ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, classId: e.target.value }))}
            placeholder="Semua Kelas"
            options={classes.map((c) => ({
              value: c.id,
              label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
            }))}
          />
          <Select
            aria-label="Filter Mata Pelajaran"
            value={filters.subjectId ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, subjectId: e.target.value }))}
            placeholder="Semua Mata Pelajaran"
            options={subjects.map((s) => ({ value: s.id, label: s.nama_mapel }))}
          />
          <Select
            aria-label="Filter Folder"
            value={filters.folderName ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, folderName: e.target.value }))}
            placeholder="Semua Folder"
            options={[
              { value: '__UNFOLDERED__', label: 'Tanpa Folder' },
              ...availableFolders.map((f) => ({ value: f, label: `Folder: ${f}` })),
            ]}
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 max-w-full">
            {(
              [
                { id: 'none', label: 'Semua Daftar' },
                { id: 'folder', label: 'Kelompok: Folder' },
                { id: 'jenis', label: 'Kelompok: Jenis' },
                { id: 'mapel', label: 'Kelompok: Mapel' },
                { id: 'tahun', label: 'Kelompok: Tahun' },
              ] as Array<{ id: GroupMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupMode(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  groupMode === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{documents.length} dokumen ditemukan</span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="font-semibold text-[#0f764a] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingState rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDocuments} />
      ) : documents.length === 0 ? (
        <EmptyState
          icon={<Archive className="h-6 w-6" />}
          title={hasActiveFilters ? 'Tidak ada dokumen yang cocok' : 'Arsip dokumen masih kosong'}
          description={
            hasActiveFilters
              ? 'Coba ubah filter atau kata kunci pencarian Anda.'
              : 'Simpan perangkat ajar pertama Anda dengan mencatat metadata atau membuka editor dokumen.'
          }
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Reset Semua Filter
              </Button>
            ) : (
              <Button onClick={() => openCreate()} icon={<Plus className="h-4 w-4" />}>
                Tambah Dokumen Pertama
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-6 min-w-0">
          {groupedDocuments.map((group) => (
            <div
              key={group.groupTitle || 'all'}
              className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            >
              {group.groupTitle && (
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-4 py-3">
                  <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                    <FolderOpen className="h-4 w-4 shrink-0 text-[#0f764a] dark:text-emerald-400" />
                    <span className="break-words">{group.groupTitle}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {group.rows.length} dokumen
                  </span>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Judul &amp; Folder</th>
                      <th className="px-4 py-3">Mapel &amp; Kelas</th>
                      <th className="px-4 py-3">Tahun / Semester</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Diperbarui</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.rows.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                        <td className="px-4 py-3 max-w-xs sm:max-w-sm">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-start gap-1.5 min-w-0">
                            <span className="break-words">{dedupeClassText(doc.judul)}</span>
                            {doc.file_url && (
                              <Paperclip
                                className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5"
                                aria-label="Memiliki tautan lampiran"
                              />
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                            <span>
                              {doc.jenis_dokumen} · v{doc.version_number}
                            </span>
                            {doc.folder_name && (
                              <span className="text-[#0f764a] dark:text-emerald-400 font-medium">
                                · Folder: {doc.folder_name}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                          <div className="font-medium text-slate-800 dark:text-slate-100">
                            {doc.subject?.nama_mapel || '—'}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">
                            {doc.school_class
                              ? `${formatClassLabel(doc.school_class, 'paren')} · Fase ${doc.school_class.fase}`
                              : doc.fase
                              ? `Fase ${doc.fase}`
                              : '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                          <div>{doc.academic_year?.tahun_pelajaran || '—'}</div>
                          <div className="text-slate-400">
                            {doc.semester ? `Semester ${doc.semester}` : '—'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold">
                          <span
                            className={
                              doc.status === 'Final' || doc.status === 'Disetujui guru'
                                ? 'text-[#0f764a] dark:text-emerald-400'
                                : doc.status === 'Arsip'
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-[#a87b1b] dark:text-amber-400'
                            }
                          >
                            {doc.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatDateTimeId(doc.updatedAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditorDoc(doc)}
                              title="Buka di Editor Dokumen Profesional"
                              icon={<FilePenLine className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                            >
                              Editor
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setExportDoc(doc)}
                              title="Pratinjau & Unduh Word (.docx) / PDF"
                              icon={<FileDown className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                            >
                              Ekspor
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setPreviewDoc(doc)}
                              title="Pratinjau metadata"
                              icon={<Eye className="h-3.5 w-3.5" />}
                            >
                              Detail
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openVersionsModal(doc)}
                              title="Riwayat perubahan versi"
                              icon={<History className="h-3.5 w-3.5" />}
                            >
                              Riwayat
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEdit(doc)}
                              title="Edit metadata"
                              icon={<Edit3 className="h-3.5 w-3.5" />}
                            >
                              Meta
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDuplicate(doc)}
                              title="Duplikasi dokumen"
                              icon={<Copy className="h-3.5 w-3.5" />}
                            >
                              Salin
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDeleteTarget(doc)}
                              className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300"
                              title="Hapus dokumen"
                              icon={<Trash2 className="h-3.5 w-3.5" />}
                            >
                              Hapus
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Document Metadata Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Metadata Dokumen' : 'Tambah Dokumen ke Arsip'}
        subtitle="Catat metadata, folder pengelompokan, status, serta gaya desain dokumen."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Judul Dokumen"
                name="judul"
                placeholder="Contoh: Modul Ajar Fikih Kelas 4 — Bab Thaharah"
                value={form.judul}
                onChange={(e) => setForm({ ...form, judul: e.target.value })}
                error={fieldErrors.judul}
                required
              />
            </div>

            <Select
              label="Jenis Dokumen"
              name="jenis_dokumen"
              value={form.jenis_dokumen}
              onChange={(e) => setForm({ ...form, jenis_dokumen: e.target.value })}
              options={DOCUMENT_KINDS.map((k) => ({ value: k, label: k }))}
              required
            />

            <Select
              label="Status Dokumen"
              name="status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as DocumentStatus })}
              options={DOCUMENT_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
              required
            />

            <Input
              label="Nama Folder (Opsional)"
              name="folder_name"
              placeholder="Contoh: Kelas 4 - Semester Ganjil"
              value={form.folder_name}
              onChange={(e) => setForm({ ...form, folder_name: e.target.value })}
            />

            <Select
              label="Gaya Desain Template Ekspor"
              name="template_style"
              value={form.template_style}
              onChange={(e) =>
                setForm({ ...form, template_style: e.target.value as TemplateDesignStyle })
              }
              options={TEMPLATE_DESIGN_STYLES.map((st) => ({
                value: st.value,
                label: st.label,
              }))}
            />

            <Select
              label="Tahun Pelajaran"
              name="academic_year_id"
              value={form.academic_year_id}
              onChange={(e) => {
                const yr = years.find((y) => y.id === e.target.value);
                setForm({
                  ...form,
                  academic_year_id: e.target.value,
                  semester: yr?.semester ?? form.semester,
                });
              }}
              placeholder="Pilih tahun pelajaran"
              options={years.map((y) => ({
                value: y.id,
                label: `${y.tahun_pelajaran} (${y.semester})`,
              }))}
            />

            <Select
              label="Semester"
              name="semester"
              value={form.semester}
              onChange={(e) => setForm({ ...form, semester: e.target.value as '' | SemesterType })}
              placeholder="Pilih semester"
              options={[
                { value: 'Ganjil', label: 'Ganjil' },
                { value: 'Genap', label: 'Genap' },
              ]}
            />

            <Select
              label="Kelas / Rombel"
              name="class_id"
              value={form.class_id}
              onChange={(e) => {
                const cls = classes.find((c) => c.id === e.target.value);
                setForm({
                  ...form,
                  class_id: e.target.value,
                  fase: cls?.fase ?? form.fase,
                });
              }}
              placeholder="Pilih kelas"
              options={classes.map((c) => ({
                value: c.id,
                label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
              }))}
            />

            <Select
              label="Mata Pelajaran"
              name="subject_id"
              value={form.subject_id}
              onChange={(e) => setForm({ ...form, subject_id: e.target.value })}
              placeholder="Pilih mata pelajaran"
              options={subjects.map((s) => ({ value: s.id, label: s.nama_mapel }))}
            />

            <Select
              label="Fase"
              name="fase"
              value={form.fase}
              onChange={(e) => setForm({ ...form, fase: e.target.value as '' | FaseType })}
              placeholder="Otomatis dari kelas"
              options={[
                { value: 'A', label: 'Fase A (Kelas 1–2)' },
                { value: 'B', label: 'Fase B (Kelas 3–4)' },
                { value: 'C', label: 'Fase C (Kelas 5–6)' },
              ]}
            />

            <Select
              label="Guru Penyusun"
              name="teacher_id"
              value={form.teacher_id}
              onChange={(e) => setForm({ ...form, teacher_id: e.target.value })}
              placeholder="Pilih guru penyusun"
              options={teachers.map((t) => ({ value: t.id, label: t.nama_lengkap }))}
            />

            <div className="sm:col-span-2">
              <Textarea
                label="Ringkasan / Catatan Perangkat Ajar"
                name="ringkasan"
                rows={3}
                placeholder="Topik materi, capaian utama, atau catatan revisi..."
                value={form.ringkasan}
                onChange={(e) => setForm({ ...form, ringkasan: e.target.value })}
              />
            </div>

            <div className="sm:col-span-2">
              <Input
                label="Tautan Berkas Dokumen (Opsional)"
                name="file_url"
                placeholder="https://drive.google.com/..."
                value={form.file_url}
                onChange={(e) => setForm({ ...form, file_url: e.target.value })}
                error={fieldErrors.file_url}
                hint="Opsional: tautan Google Drive atau cloud PDF perangkat ajar (maksimal 500 karakter)."
              />
            </div>

            <div className="sm:col-span-2">
              <Input
                label="Kata Kunci / Tag (pisahkan dengan koma)"
                name="tags"
                placeholder="Contoh: fikih, thaharah, semester ganjil"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan ke Arsip'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Metadata Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title="Detail & Pratinjau Dokumen"
        maxWidthClass="max-w-xl"
      >
        {previewDoc && (
          <div className="space-y-5 text-sm">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{dedupeClassText(previewDoc.judul)}</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {previewDoc.jenis_dokumen} · Status: <strong>{previewDoc.status}</strong> · Versi{' '}
                  {previewDoc.version_number}
                  {previewDoc.folder_name ? ` · Folder: ${previewDoc.folder_name}` : ''}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4 text-xs">
              <div>
                <dt className="text-slate-400">Tahun Pelajaran &amp; Semester</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {previewDoc.academic_year?.tahun_pelajaran || '—'}{' '}
                  {previewDoc.semester ? `· Semester ${previewDoc.semester}` : ''}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Kelas &amp; Fase</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {previewDoc.school_class
                    ? `${formatClassLabel(previewDoc.school_class, 'paren')} · Fase ${previewDoc.school_class.fase}`
                    : previewDoc.fase
                    ? `Fase ${previewDoc.fase}`
                    : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Mata Pelajaran</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {previewDoc.subject?.nama_mapel || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Guru Penyusun</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100">
                  {previewDoc.teacher?.nama_lengkap || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Blok Isi Tersimpan</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100 tabular-nums">
                  {previewDoc.content_blocks?.length || 0} bagian terstruktur
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Terakhir Diperbarui</dt>
                <dd className="mt-0.5 font-medium text-slate-800 dark:text-slate-100 tabular-nums">
                  {formatDateTimeId(previewDoc.updatedAt)}
                </dd>
              </div>
            </dl>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Ringkasan</h4>
              <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {previewDoc.ringkasan || 'Tidak ada ringkasan tercatat.'}
              </p>
            </div>

            {previewDoc.tags && previewDoc.tags.length > 0 && (
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Kata Kunci</h4>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{previewDoc.tags.join(' · ')}</p>
              </div>
            )}

            {previewDoc.file_url && isSafeUrl(previewDoc.file_url) && (
              <div className="flex items-center justify-between rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/50 px-4 py-3">
                <span className="text-xs font-medium text-[#0c5e3b] dark:text-emerald-300">
                  Tautan berkas dokumen tersedia
                </span>
                <a
                  href={previewDoc.file_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#0f764a] dark:text-emerald-400 underline underline-offset-2"
                >
                  Buka Berkas
                </a>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-4">
              <Button
                variant="outline"
                onClick={() => {
                  const target = previewDoc;
                  setPreviewDoc(null);
                  setExportDoc(target);
                }}
                icon={<FileDown className="h-4 w-4 text-[#0f764a] dark:text-emerald-400" />}
              >
                Ekspor DOCX / PDF
              </Button>
              <Button
                onClick={() => {
                  const target = previewDoc;
                  setPreviewDoc(null);
                  setEditorDoc(target);
                }}
                icon={<FilePenLine className="h-4 w-4" />}
              >
                Buka di Editor
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Version History Modal */}
      <Modal
        open={Boolean(versionsDoc)}
        onClose={() => setVersionsDoc(null)}
        title={`Riwayat Perubahan · ${versionsDoc?.judul || ''}`}
        subtitle="Setiap penyimpanan manual atau pembaruan generator mencatat snapshot versi dokumen."
        maxWidthClass="max-w-2xl"
      >
        {loadingVersions ? (
          <LoadingState rows={3} />
        ) : versions.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title="Belum ada riwayat versi"
            description="Simpan versi baru melalui Editor Dokumen untuk mulai mencatat snapshot revisi."
          />
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            {versions.map((ver) => (
              <div
                key={ver.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
                      Versi v{ver.version_number}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDateTimeId(ver.createdAt)}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{ver.judul}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {ver.catatan_perubahan || 'Perubahan perangkat ajar tersimpan.'}
                  </p>
                  {ver.snapshot_blocks && ver.snapshot_blocks.length > 0 && (
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Memuat {ver.snapshot_blocks.length} blok konten siap dipulihkan
                    </p>
                  )}
                </div>

                {ver.snapshot_blocks && ver.snapshot_blocks.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    loading={restoringVersionId === ver.id}
                    onClick={() => handleRestoreVersion(ver)}
                    icon={<RotateCcw className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                  >
                    Pulihkan Versi
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Full Interactive Document Editor */}
      <DocumentEditorModal
        open={Boolean(editorDoc)}
        onClose={() => setEditorDoc(null)}
        document={editorDoc}
        existingFolders={availableFolders}
        onSaved={(updated) => {
          setDocuments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
          setEditorDoc(updated);
        }}
      />

      {/* Genuine DOCX / PDF Export & Print Modal */}
      {exportDoc && (
        <PrintPreviewModal
          open={Boolean(exportDoc)}
          onClose={() => setExportDoc(null)}
          title={exportDoc.judul}
          subtitle={`${exportDoc.jenis_dokumen} · Versi ${exportDoc.version_number} · ${exportDoc.status}`}
          blocks={buildFallbackBlocksForExport(exportDoc)}
          defaultDesignStyle={exportDoc.template_style || undefined}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Dokumen dari Arsip?"
        description={`Dokumen "${deleteTarget?.judul ?? ''}" beserta riwayat versinya akan dihapus permanen.`}
      />
    </div>
  );
}
