import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Sparkles, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useLearningContext } from '../../hooks/useLearningContext';
import { useToast } from '../../hooks/useToast';
import { aiService } from '../../services/aiService';
import { extractErrorMessage, formatDateTimeId } from '../../utils/format';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';

interface ReferenceDocumentModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReferenceDocumentModal({ open, onClose }: ReferenceDocumentModalProps) {
  const { user } = useAuth();
  const {
    referenceDocs,
    selectedReferenceIds,
    setSelectedReferenceIds,
    refreshWorkspaceData,
    modelName,
  } = useLearningContext();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [analyzeWithAi, setAnalyzeWithAi] = useState(true);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0] ?? null;
    if (!chosen) {
      setFile(null);
      return;
    }

    if (chosen.size > 10 * 1024 * 1024) {
      showToast({
        variant: 'error',
        title: 'Ukuran berkas terlalu besar',
        description: 'Pilih berkas PDF, DOCX, atau TXT dengan ukuran maksimal 10 MB.',
      });
      e.target.value = '';
      setFile(null);
      return;
    }

    try {
      const buffer = await chosen.arrayBuffer();
      const materialized = new File([buffer], chosen.name, {
        type: chosen.type || 'application/octet-stream',
        lastModified: chosen.lastModified,
      });
      setFile(materialized);
      if (!title) {
        setTitle(chosen.name.replace(/\.[^.]+$/, ''));
      }
    } catch {
      showToast({
        variant: 'error',
        title: 'Gagal membaca berkas dari perangkat',
        description: 'Pastikan berkas tersimpan di perangkat Anda lalu pilih ulang.',
      });
      e.target.value = '';
      setFile(null);
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !file) return;
    setUploading(true);
    try {
      const { document: saved, analysisWarning } = await aiService.uploadAndExtractReference({
        userId: user.uid,
        file,
        title: title.trim() || undefined,
        analyze: analyzeWithAi,
        modelName,
      });
      await refreshWorkspaceData();
      setSelectedReferenceIds([...selectedReferenceIds, saved.id].slice(0, 5));
      setFile(null);
      setTitle('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (analysisWarning) {
        showToast({
          variant: 'info',
          title: 'Teks dokumen tersimpan tanpa ringkasan AI',
          description: `"${saved.title}" berhasil diekstrak, namun analisis AI gagal: ${analysisWarning}`,
        });
      } else {
        showToast({
          variant: 'success',
          title: 'Dokumen referensi berhasil diekstrak',
          description: `"${saved.title}" siap digunakan sebagai acuan AI.`,
        });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal membaca berkas referensi',
        description: extractErrorMessage(err),
      });
    } finally {
      setUploading(false);
    }
  };

  const toggleSelect = (id: string) => {
    if (selectedReferenceIds.includes(id)) {
      setSelectedReferenceIds(selectedReferenceIds.filter((x) => x !== id));
    } else {
      setSelectedReferenceIds([...selectedReferenceIds, id].slice(0, 5));
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await aiService.deleteReferenceDocument(id);
      setSelectedReferenceIds(selectedReferenceIds.filter((x) => x !== id));
      await refreshWorkspaceData();
      showToast({ variant: 'success', title: 'Dokumen referensi dihapus' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus referensi',
        description: extractErrorMessage(err),
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Dokumen Referensi & Ekstraksi AI"
      subtitle="Unggah berkas PDF berbasis teks, DOCX, atau TXT (CP/ATP resmi, buku teks, modul) sebagai acuan generator."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-6">
        <form
          onSubmit={handleUpload}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Pilih Berkas (PDF / DOCX / TXT, maks. 10 MB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                onChange={handleFileChange}
                className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-lg file:border file:border-slate-300 dark:file:border-slate-600 file:bg-white dark:file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 dark:file:text-slate-200 hover:file:bg-slate-100 dark:hover:file:bg-slate-700"
                required
              />
            </div>

            <Input
              label="Judul Referensi"
              placeholder="Contoh: CP Fikih MI KMA 450/2024"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={analyzeWithAi}
                onChange={(e) => setAnalyzeWithAi(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
              />
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5 text-[#a87b1b] dark:text-amber-400" />
                Analisis ringkasan &amp; poin penting otomatis dengan Gemini AI
              </span>
            </label>

            <Button
              type="submit"
              size="sm"
              loading={uploading}
              disabled={!file}
              icon={<Upload className="h-3.5 w-3.5" />}
            >
              Ekstrak &amp; Simpan
            </Button>
          </div>
        </form>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Pustaka Referensi Tersimpan ({referenceDocs.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Centang hingga 5 dokumen untuk disertakan ke prompt AI
            </span>
          </div>

          {referenceDocs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada dokumen referensi yang diunggah.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-h-80 overflow-y-auto">
              {referenceDocs.map((ref) => {
                const checked = selectedReferenceIds.includes(ref.id);
                return (
                  <li key={ref.id} className="p-3.5 flex items-start justify-between gap-3">
                    <label className="flex items-start gap-3 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelect(ref.id)}
                        className="mt-1 h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0" />
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {ref.title}
                          </span>
                          <span className="text-xs font-mono uppercase text-slate-500 dark:text-slate-400">
                            {ref.file_type}
                          </span>
                        </div>
                        {ref.summary && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{ref.summary}</p>
                        )}
                        <p className="text-xs text-slate-400 tabular-nums">
                          {ref.detected_subject ? `${ref.detected_subject} · ` : ''}
                          {ref.detected_fase ? `${ref.detected_fase} · ` : ''}
                          {ref.extracted_text.length.toLocaleString('id-ID')} karakter ·{' '}
                          {formatDateTimeId(ref.updatedAt)}
                        </p>
                      </div>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDelete(ref.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      title="Hapus dokumen referensi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-100 dark:border-slate-800 pt-3">
          <Button onClick={onClose}>Selesai</Button>
        </div>
      </div>
    </Modal>
  );
}
