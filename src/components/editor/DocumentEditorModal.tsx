import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  Copy,
  Eye,
  FileDown,
  Heading2,
  Italic,
  List,
  Plus,
  Save,
  Table as TableIcon,
  Trash2,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { documentService } from '../../services/documentService';
import type {
  DocumentBlock,
  DocumentBlockFormatting,
  DocumentRecord,
  DocumentStatus,
  TemplateDesignStyle,
} from '../../types/database';
import { DOCUMENT_STATUS_OPTIONS, TEMPLATE_DESIGN_STYLES } from '../../utils/constants';
import { blocksToHtml, sanitizeDocumentBlocks } from '../../utils/documentBlocks';
import { dedupeClassText, extractErrorMessage } from '../../utils/format';
import { PrintPreviewModal } from '../ai/PrintPreviewModal';
import { Button } from '../ui/Button';

interface DocumentEditorModalProps {
  open: boolean;
  onClose: () => void;
  document: DocumentRecord | null;
  existingFolders?: string[];
  onSaved: (updated: DocumentRecord) => void;
}

function createInitialBlocks(doc: DocumentRecord): DocumentBlock[] {
  if (doc.content_blocks && doc.content_blocks.length > 0) {
    return doc.content_blocks.map((b) => ({
      ...b,
      items: Array.isArray(b.items) ? [...b.items] : undefined,
      headers: Array.isArray(b.headers) ? [...b.headers] : undefined,
      rows: Array.isArray(b.rows) ? b.rows.map((r) => (Array.isArray(r) ? [...r] : [])) : undefined,
      formatting: b.formatting ? { ...b.formatting } : undefined,
    }));
  }
  const suffix = Math.random().toString(36).slice(2, 6);
  return [
    {
      id: `h-init-${suffix}`,
      type: 'heading',
      title: 'Ringkasan & Isi Perangkat Ajar',
    },
    {
      id: `p-init-${suffix}`,
      type: 'paragraph',
      text:
        doc.ringkasan ||
        'Tuliskan isi perangkat ajar Anda di sini, atau tambahkan bagian paragraf, daftar poin, dan tabel baru menggunakan tombol di atas.',
    },
  ];
}

export function DocumentEditorModal({
  open,
  onClose,
  document,
  existingFolders = [],
  onSaved,
}: DocumentEditorModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [judul, setJudul] = useState('');
  const [status, setStatus] = useState<DocumentStatus>('Draft');
  const [folderName, setFolderName] = useState('');
  const [designStyle, setDesignStyle] = useState<TemplateDesignStyle>('Madrasah');
  const [blocks, setBlocks] = useState<DocumentBlock[]>([]);
  const [undoStack, setUndoStack] = useState<DocumentBlock[][]>([]);
  const [currentVersion, setCurrentVersion] = useState(1);

  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>(
    'idle'
  );
  const [lastSavedTime, setLastSavedTime] = useState<string>('');
  const [manualSaving, setManualSaving] = useState(false);
  const [changeNote, setChangeNote] = useState('');
  const [showLivePreview, setShowLivePreview] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);

  const initializedIdRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);

  useEffect(() => {
    if (!open || !document) {
      initializedIdRef.current = null;
      return;
    }
    if (initializedIdRef.current !== document.id) {
      initializedIdRef.current = document.id;
      setJudul(dedupeClassText(document.judul));
      setStatus(document.status);
      setFolderName(document.folder_name || '');
      setDesignStyle(document.template_style || 'Madrasah');
      setBlocks(createInitialBlocks(document));
      setUndoStack([]);
      setCurrentVersion(document.version_number || 1);
      setAutoSaveStatus('idle');
      setLastSavedTime('');
      setChangeNote('');
      isDirtyRef.current = false;
    }
  }, [open, document]);

  const commitBlocks = useCallback((updater: (prev: DocumentBlock[]) => DocumentBlock[]) => {
    setBlocks((prev) => {
      const next = updater(prev);
      setUndoStack((hist) => [...hist.slice(-24), prev]);
      isDirtyRef.current = true;
      setAutoSaveStatus('dirty');
      return next;
    });
  }, []);

  const handleMetaChange = useCallback(() => {
    isDirtyRef.current = true;
    setAutoSaveStatus('dirty');
  }, []);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((hist) => hist.slice(0, -1));
    setBlocks(previous);
    isDirtyRef.current = true;
    setAutoSaveStatus('dirty');
  };

  const performSave = useCallback(
    async (createVersionSnapshot: boolean) => {
      if (!user || !document) return;
      if (judul.trim().length < 3) {
        if (createVersionSnapshot) {
          showToast({ variant: 'error', title: 'Judul dokumen minimal 3 karakter.' });
        }
        return;
      }
      if (createVersionSnapshot) {
        setManualSaving(true);
      } else {
        setAutoSaveStatus('saving');
      }
      try {
        const updated = await documentService.saveEditorContent(user.uid, document.id, {
          judul: dedupeClassText(judul),
          status,
          folder_name: folderName.trim() || null,
          template_style: designStyle,
          content_blocks: blocks,
          currentVersionNumber: currentVersion,
          createVersionSnapshot,
          catatanPerubahan: changeNote.trim() || undefined,
        });
        isDirtyRef.current = false;
        setCurrentVersion(updated.version_number);
        setAutoSaveStatus('saved');
        setLastSavedTime(
          new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        );
        if (createVersionSnapshot) {
          setChangeNote('');
          showToast({
            variant: 'success',
            title: `Dokumen disimpan (Versi ${updated.version_number})`,
            description: 'Snapshot riwayat perubahan tercatat di arsip.',
          });
        }
        onSaved({ ...document, ...updated });
      } catch (err) {
        setAutoSaveStatus(createVersionSnapshot ? 'dirty' : 'error');
        if (createVersionSnapshot) {
          showToast({
            variant: 'error',
            title: 'Gagal menyimpan dokumen',
            description: extractErrorMessage(err),
          });
        }
      } finally {
        if (createVersionSnapshot) {
          setManualSaving(false);
        }
      }
    },
    [
      user,
      document,
      judul,
      status,
      folderName,
      designStyle,
      blocks,
      currentVersion,
      changeNote,
      onSaved,
      showToast,
    ]
  );

  // Debounced auto-save (2.5s after latest change)
  useEffect(() => {
    if (!open || !autoSaveEnabled || !isDirtyRef.current || !document) return;
    const timer = window.setTimeout(() => {
      if (isDirtyRef.current) {
        void performSave(false);
      }
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [open, autoSaveEnabled, judul, status, folderName, designStyle, blocks, document, performSave]);

  const addBlock = (type: DocumentBlock['type']) => {
    if (blocks.length >= 80) {
      showToast({ variant: 'error', title: 'Maksimal 80 bagian/blok per dokumen.' });
      return;
    }
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    commitBlocks((prev) => {
      if (prev.length >= 80) return prev;
      if (type === 'heading') {
        return [...prev, { id, type: 'heading', title: 'Subjudul Bagian Baru' }];
      }
      if (type === 'paragraph') {
        return [...prev, { id, type: 'paragraph', text: 'Tuliskan uraian paragraf di sini...' }];
      }
      if (type === 'list') {
        return [...prev, { id, type: 'list', title: 'Daftar Poin', items: ['Poin pertama', 'Poin kedua'] }];
      }
      return [
        ...prev,
        {
          id,
          type: 'table',
          title: 'Tabel Data',
          headers: ['No', 'Aspek / Uraian', 'Keterangan'],
          rows: [
            ['1', 'Isi baris pertama', '—'],
            ['2', 'Isi baris kedua', '—'],
          ],
        },
      ];
    });
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    commitBlocks((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const duplicateBlock = (index: number) => {
    if (blocks.length >= 80) {
      showToast({ variant: 'error', title: 'Maksimal 80 bagian/blok per dokumen.' });
      return;
    }
    commitBlocks((prev) => {
      if (prev.length >= 80) return prev;
      const src = prev[index];
      const clone: DocumentBlock = {
        ...src,
        id: `${src.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        items: Array.isArray(src.items) ? [...src.items] : undefined,
        headers: Array.isArray(src.headers) ? [...src.headers] : undefined,
        rows: Array.isArray(src.rows) ? src.rows.map((r) => (Array.isArray(r) ? [...r] : [])) : undefined,
        formatting: src.formatting ? { ...src.formatting } : undefined,
      };
      const next = [...prev];
      next.splice(index + 1, 0, clone);
      return next;
    });
  };

  const deleteBlock = (index: number) => {
    commitBlocks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const toggleFormatting = (
    index: number,
    patch: Partial<DocumentBlockFormatting>
  ) => {
    commitBlocks((prev) =>
      prev.map((b, idx) =>
        idx === index
          ? {
              ...b,
              formatting: {
                ...b.formatting,
                ...patch,
              },
            }
          : b
      )
    );
  };

  const livePreviewHtml = useMemo(
    () => blocksToHtml(sanitizeDocumentBlocks(blocks), designStyle),
    [blocks, designStyle]
  );

  if (!open || !document) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100 dark:bg-slate-800">
      {/* Top Toolbar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/80 cursor-pointer"
              title="Tutup editor"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-[#0f764a] dark:text-emerald-400">
                  {document.jenis_dokumen} · v{currentVersion}
                </span>
                <span className="text-xs text-slate-400">|</span>
                <span className={`text-xs ${autoSaveStatus === 'error' ? 'text-red-600 dark:text-red-400 font-medium' : 'text-slate-500 dark:text-slate-400'}`}>
                  {autoSaveStatus === 'saving'
                    ? 'Menyimpan otomatis...'
                    : autoSaveStatus === 'saved' && lastSavedTime
                    ? `Tersimpan otomatis pukul ${lastSavedTime}`
                    : autoSaveStatus === 'error'
                    ? 'Auto-simpan gagal (gunakan Simpan Manual)'
                    : autoSaveStatus === 'dirty'
                    ? 'Ada perubahan belum tersimpan'
                    : 'Siap diedit'}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate max-w-full sm:max-w-md">{judul || document.judul}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoSaveEnabled}
                onChange={(e) => setAutoSaveEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400"
              />
              <span>Auto-simpan</span>
            </label>

            <Button
              size="sm"
              variant="outline"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              icon={<Undo2 className="h-3.5 w-3.5" />}
            >
              Batalkan ({undoStack.length})
            </Button>

            <Button
              size="sm"
              variant={showLivePreview ? 'primary' : 'outline'}
              onClick={() => setShowLivePreview((v) => !v)}
              icon={<Eye className="h-3.5 w-3.5" />}
            >
              {showLivePreview ? 'Tutup Split Preview' : 'Preview Live'}
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setPrintOpen(true)}
              icon={<FileDown className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
            >
              Pratinjau &amp; Ekspor (DOCX/PDF)
            </Button>

            <Button
              size="sm"
              loading={manualSaving}
              onClick={() => performSave(true)}
              icon={<Save className="h-3.5 w-3.5" />}
            >
              Simpan Versi Baru
            </Button>
          </div>
        </div>
      </header>

      {/* Main Editor Body */}
      <div className="flex-1 overflow-y-auto px-4 py-5">
        <div
          className={`mx-auto grid gap-5 ${
            showLivePreview ? 'max-w-7xl lg:grid-cols-12' : 'max-w-5xl grid-cols-1'
          }`}
        >
          {/* Left / Main Editor Column */}
          <div className={`${showLivePreview ? 'lg:col-span-7' : ''} min-w-0 space-y-4`}>
            {/* Document Metadata & Formatting Card */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Judul Dokumen
                  </label>
                  <input
                    type="text"
                    value={judul}
                    onChange={(e) => {
                      setJudul(e.target.value);
                      handleMetaChange();
                    }}
                    maxLength={200}
                    className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => {
                      setStatus(e.target.value as DocumentStatus);
                      handleMetaChange();
                    }}
                    className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                  >
                    {DOCUMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Desain Ekspor
                  </label>
                  <select
                    value={designStyle}
                    onChange={(e) => {
                      setDesignStyle(e.target.value as TemplateDesignStyle);
                      handleMetaChange();
                    }}
                    className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                  >
                    {TEMPLATE_DESIGN_STYLES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Folder Pengelompokan
                  </label>
                  <input
                    type="text"
                    list="sipena-folder-list"
                    value={folderName}
                    onChange={(e) => {
                      setFolderName(e.target.value);
                      handleMetaChange();
                    }}
                    placeholder="Contoh: Kelas 4 - Semester Ganjil"
                    maxLength={100}
                    className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                  />
                  <datalist id="sipena-folder-list">
                    {existingFolders.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
                <div className="sm:col-span-7">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Catatan Perubahan (untuk simpan versi manual)
                  </label>
                  <input
                    type="text"
                    value={changeNote}
                    onChange={(e) => setChangeNote(e.target.value)}
                    placeholder="Misal: Penyesuaian alokasi waktu dan indikator soal..."
                    maxLength={500}
                    className="w-full min-h-9 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Add Section Toolbar */}
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-4 py-2.5 shadow-xs">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tambah Bagian ({blocks.length}/80 blok):
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => addBlock('heading')}
                  icon={<Heading2 className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Judul Bagian
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => addBlock('paragraph')}
                  icon={<Type className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Paragraf
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => addBlock('list')}
                  icon={<List className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Daftar Poin
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => addBlock('table')}
                  icon={<TableIcon className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
                >
                  Tabel
                </Button>
              </div>
            </div>

            {/* Blocks Stack */}
            <div className="space-y-3">
              {blocks.map((block, index) => (
                <div
                  key={block.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 transition-shadow hover:shadow-xs"
                >
                  {/* Block Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-[#0f764a] dark:text-emerald-400 uppercase tracking-wide">
                        {block.type === 'heading'
                          ? 'Judul Bagian'
                          : block.type === 'paragraph'
                          ? 'Paragraf'
                          : block.type === 'list'
                          ? 'Daftar Poin'
                          : 'Tabel'}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">#{index + 1}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      {/* Text Formatting Controls */}
                      {block.type !== 'table' && (
                        <div className="flex items-center gap-0.5 border-r border-slate-200 dark:border-slate-800 pr-1.5 mr-1">
                          {block.type !== 'heading' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleFormatting(index, { bold: !block.formatting?.bold })
                                }
                                className={`p-1.5 rounded text-xs cursor-pointer ${
                                  block.formatting?.bold
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                                title="Tebal (Bold)"
                              >
                                <Bold className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  toggleFormatting(index, { italic: !block.formatting?.italic })
                                }
                                className={`p-1.5 rounded text-xs cursor-pointer ${
                                  block.formatting?.italic
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                                title="Miring (Italic)"
                              >
                                <Italic className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {(
                            [
                              { val: 'left', icon: AlignLeft, label: 'Rata Kiri' },
                              { val: 'center', icon: AlignCenter, label: 'Rata Tengah' },
                              { val: 'right', icon: AlignRight, label: 'Rata Kanan' },
                              { val: 'justify', icon: AlignJustify, label: 'Rata Kiri-Kanan' },
                            ] as const
                          ).map((al) => {
                            const Icon = al.icon;
                            const active = (block.formatting?.align || 'left') === al.val;
                            return (
                              <button
                                key={al.val}
                                type="button"
                                onClick={() => toggleFormatting(index, { align: al.val })}
                                className={`p-1.5 rounded text-xs cursor-pointer ${
                                  active
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                                title={al.label}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => moveBlock(index, -1)}
                        disabled={index === 0}
                        className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        title="Pindah ke atas"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(index, 1)}
                        disabled={index === blocks.length - 1}
                        className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                        title="Pindah ke bawah"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateBlock(index)}
                        className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        title="Duplikasi bagian"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBlock(index)}
                        className="p-1.5 rounded text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        title="Hapus bagian"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Block Content Editor */}
                  {block.type === 'heading' && (
                    <input
                      type="text"
                      value={block.title || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        commitBlocks((prev) =>
                          prev.map((b, idx) => (idx === index ? { ...b, title: val } : b))
                        );
                      }}
                      style={{ textAlign: block.formatting?.align || 'left' }}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-base font-bold text-[#0f764a] dark:text-emerald-400 focus:border-[#0f764a] focus:outline-none"
                      placeholder="Judul bagian..."
                    />
                  )}

                  {block.type === 'paragraph' && (
                    <textarea
                      rows={Math.min(Math.max(3, (block.text || '').split('\n').length + 1), 12)}
                      value={block.text || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        commitBlocks((prev) =>
                          prev.map((b, idx) => (idx === index ? { ...b, text: val } : b))
                        );
                      }}
                      style={{
                        textAlign: block.formatting?.align || 'left',
                        fontWeight: block.formatting?.bold ? 700 : 400,
                        fontStyle: block.formatting?.italic ? 'italic' : 'normal',
                      }}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 leading-relaxed focus:border-[#0f764a] focus:outline-none"
                      placeholder="Isi paragraf..."
                    />
                  )}

                  {block.type === 'list' && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={block.title || ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          commitBlocks((prev) =>
                            prev.map((b, idx) => (idx === index ? { ...b, title: val } : b))
                          );
                        }}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                        placeholder="Judul daftar (opsional)..."
                      />
                      <div className="space-y-1.5">
                        {(block.items || []).map((item, itemIdx) => (
                          <div key={itemIdx} className="flex items-center gap-2">
                            <span className="text-xs font-mono text-slate-400 w-5 text-right shrink-0">
                              {itemIdx + 1}.
                            </span>
                            <input
                              type="text"
                              value={item}
                              onChange={(e) => {
                                const val = e.target.value;
                                commitBlocks((prev) =>
                                  prev.map((b, idx) =>
                                    idx === index
                                      ? {
                                          ...b,
                                          items: (b.items || []).map((it, ii) =>
                                            ii === itemIdx ? val : it
                                          ),
                                        }
                                      : b
                                  )
                                );
                              }}
                              style={{
                                fontWeight: block.formatting?.bold ? 700 : 400,
                                fontStyle: block.formatting?.italic ? 'italic' : 'normal',
                              }}
                              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                commitBlocks((prev) =>
                                  prev.map((b, idx) =>
                                    idx === index
                                      ? {
                                          ...b,
                                          items: (b.items || []).filter((_, ii) => ii !== itemIdx),
                                        }
                                      : b
                                  )
                                )
                              }
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              title="Hapus poin"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          commitBlocks((prev) =>
                            prev.map((b, idx) =>
                              idx === index
                                ? { ...b, items: [...(b.items || []), 'Poin baru'] }
                                : b
                            )
                          )
                        }
                        icon={<Plus className="h-3.5 w-3.5" />}
                      >
                        Tambah Poin
                      </Button>
                    </div>
                  )}

                  {block.type === 'table' && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                          type="text"
                          value={block.title || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            commitBlocks((prev) =>
                              prev.map((b, idx) => (idx === index ? { ...b, title: val } : b))
                            );
                          }}
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                          placeholder="Judul tabel (opsional)..."
                        />
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              commitBlocks((prev) =>
                                prev.map((b, idx) => {
                                  if (idx !== index) return b;
                                  const existingHeaders = Array.isArray(b.headers) ? b.headers : [];
                                  const existingRows = Array.isArray(b.rows) ? b.rows : [];
                                  const cols = Math.max(
                                    existingHeaders.length,
                                    ...existingRows.map((r) => (Array.isArray(r) ? r.length : 0)),
                                    1
                                  );
                                  const paddedHeaders = Array.from({ length: cols }).map(
                                    (_, ci) => existingHeaders[ci] ?? `Kolom ${ci + 1}`
                                  );
                                  const nextHeaders = [...paddedHeaders, `Kolom ${cols + 1}`];
                                  const nextRows = existingRows.map((r) => {
                                    const safeR = Array.isArray(r) ? [...r] : [];
                                    while (safeR.length < cols) safeR.push('');
                                    return [...safeR, ''];
                                  });
                                  return { ...b, headers: nextHeaders, rows: nextRows };
                                })
                              )
                            }
                            icon={<Plus className="h-3 w-3" />}
                          >
                            Kolom
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              commitBlocks((prev) =>
                                prev.map((b, idx) => {
                                  if (idx !== index) return b;
                                  const existingHeaders = Array.isArray(b.headers) ? b.headers : [];
                                  const existingRows = Array.isArray(b.rows) ? b.rows : [];
                                  const cols = Math.max(
                                    existingHeaders.length,
                                    ...existingRows.map((r) => (Array.isArray(r) ? r.length : 0)),
                                    1
                                  );
                                  return {
                                    ...b,
                                    rows: [...existingRows, Array(cols).fill('')],
                                  };
                                })
                              )
                            }
                            icon={<Plus className="h-3 w-3" />}
                          >
                            Baris
                          </Button>
                        </div>
                      </div>

                      {(() => {
                        const existingHeaders = Array.isArray(block.headers) ? block.headers : [];
                        const existingRows = Array.isArray(block.rows) ? block.rows : [];
                        const colCount = Math.max(
                          existingHeaders.length,
                          ...existingRows.map((r) => (Array.isArray(r) ? r.length : 0)),
                          1
                        );
                        const displayHeaders = Array.from({ length: colCount }).map(
                          (_, cIdx) => existingHeaders[cIdx] ?? `Kolom ${cIdx + 1}`
                        );
                        return (
                          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                            <table className="w-full text-xs">
                              <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                                <tr>
                                  {displayHeaders.map((hdr, cIdx) => (
                                    <th key={cIdx} className="p-1.5 min-w-[120px]">
                                      <div className="flex items-center gap-1">
                                        <input
                                          type="text"
                                          value={hdr}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            commitBlocks((prev) =>
                                              prev.map((b, idx) => {
                                                if (idx !== index) return b;
                                                const curH = Array.isArray(b.headers) ? b.headers : [];
                                                const nextH = Array.from({ length: colCount }).map(
                                                  (_, ci) => (ci === cIdx ? val : curH[ci] ?? `Kolom ${ci + 1}`)
                                                );
                                                return { ...b, headers: nextH };
                                              })
                                            );
                                          }}
                                          className="w-full rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                                        />
                                        {colCount > 1 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              commitBlocks((prev) =>
                                                prev.map((b, idx) => {
                                                  if (idx !== index) return b;
                                                  const curH = Array.isArray(b.headers) ? b.headers : [];
                                                  const paddedH = Array.from({ length: colCount }).map(
                                                    (_, ci) => curH[ci] ?? `Kolom ${ci + 1}`
                                                  );
                                                  return {
                                                    ...b,
                                                    headers: paddedH.filter((_, ci) => ci !== cIdx),
                                                    rows: (Array.isArray(b.rows) ? b.rows : []).map((r) =>
                                                      (Array.isArray(r) ? r : []).filter((_, ci) => ci !== cIdx)
                                                    ),
                                                  };
                                                })
                                              )
                                            }
                                            className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                                            title="Hapus kolom"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        )}
                                      </div>
                                    </th>
                                  ))}
                                  <th className="w-8" />
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {existingRows.map((row, rIdx) => {
                                  const safeRow = Array.isArray(row) ? row : [];
                                  return (
                                    <tr key={rIdx}>
                                      {displayHeaders.map((_, cIdx) => (
                                        <td key={cIdx} className="p-1.5 align-top">
                                          <textarea
                                            rows={2}
                                            value={safeRow[cIdx] ?? ''}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              commitBlocks((prev) =>
                                                prev.map((b, idx) => {
                                                  if (idx !== index) return b;
                                                  const nextRows = (Array.isArray(b.rows) ? b.rows : []).map((r, ri) => {
                                                    if (ri !== rIdx) return r;
                                                    const copy = Array.isArray(r) ? [...r] : [];
                                                    while (copy.length <= cIdx) copy.push('');
                                                    copy[cIdx] = val;
                                                    return copy;
                                                  });
                                                  return { ...b, rows: nextRows };
                                                })
                                              );
                                            }}
                                            className="w-full rounded border border-slate-200 dark:border-slate-800 px-2 py-1 text-xs text-slate-800 dark:text-slate-100 focus:border-[#0f764a] focus:outline-none"
                                          />
                                        </td>
                                      ))}
                                      <td className="p-1.5 text-center align-middle">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            commitBlocks((prev) =>
                                              prev.map((b, idx) =>
                                                idx === index
                                                  ? {
                                                      ...b,
                                                      rows: (Array.isArray(b.rows) ? b.rows : []).filter((_, ri) => ri !== rIdx),
                                                    }
                                                  : b
                                              )
                                            )
                                          }
                                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                                          title="Hapus baris"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Right Split Live Preview Column */}
          {showLivePreview && (
            <aside className="lg:col-span-5 min-w-0">
              <div className="sticky top-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Live Preview Dokumen</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Gaya Desain: <strong>{designStyle}</strong>
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0f764a] dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" /> Sinkron
                  </span>
                </div>

                <div className="max-h-[72vh] overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 prose prose-sm max-w-none [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:bg-emerald-50 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_th]:text-xs [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_h2]:text-sm [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-1.5 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:mt-3 [&_p]:text-xs [&_p]:leading-relaxed [&_ul]:text-xs [&_ul]:pl-5 [&_ul]:list-disc">
                  <h1 className="text-base font-bold text-center text-slate-900 dark:text-slate-100 mb-4 border-b border-slate-200 dark:border-slate-800 pb-2">
                    {judul || document.judul}
                  </h1>
                  <div dangerouslySetInnerHTML={{ __html: livePreviewHtml }} />
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>

      <PrintPreviewModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title={judul || document.judul}
        subtitle={`${document.jenis_dokumen} · Versi ${currentVersion} · Status ${status}`}
        blocks={blocks}
        defaultDesignStyle={designStyle}
      />
    </div>
  );
}
