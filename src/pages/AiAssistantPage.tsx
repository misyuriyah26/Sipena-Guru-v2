import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Copy,
  FilePlus2,
  FileUp,
  MessageSquarePlus,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { LearningContextPanel } from '../components/ai/LearningContextPanel';
import { ReferenceDocumentModal } from '../components/ai/ReferenceDocumentModal';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { LoadingState } from '../components/ui/LoadingState';
import { Select } from '../components/ui/Select';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { aiService } from '../services/aiService';
import { syncToArchiveDocument } from '../services/curriculumDataService';
import type { AiConversation, AiMessage } from '../types/database';
import type { AppRouteKey } from '../types/navigation';
import { getPresetModelsForProvider } from '../utils/aiProviders';
import { extractErrorMessage, formatClassLabel, formatDateTimeId } from '../utils/format';

interface AiAssistantPageProps {
  onNavigate: (route: AppRouteKey) => void;
}

const QUICK_PROMPTS = [
  'Jelaskan perbedaan dan kesinambungan CP, TP, ATP, dan KKTP pada Kurikulum Kemenag terbaru (KMA 1503/2025 & KBC) maupun Kurikulum Nasional (Permendikdasmen 13/2025 Pembelajaran Mendalam).',
  'Buatkan draf ringkasan materi ajar yang mudah dipahami siswa MI sesuai konteks kelas aktif.',
  'Buatkan 5 ide soal latihan HOTS beserta kunci jawabannya sesuai materi pada konteks aktif.',
  'Rekomendasikan aktivitas Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi) untuk kelas SD/MI yang kondusif.',
  'Bantu buatkan kerangka LKPD kelompok yang menguatkan 8 Dimensi Profil Lulusan dan nilai Panca Cinta.',
];

function mapDocTypeToRoute(docType: string | null): AppRouteKey {
  const clean = (docType || '').toLowerCase();
  if (clean.includes('modul')) return 'modul-ajar';
  if (clean.includes('asesmen')) return 'asesmen';
  if (clean.includes('lkpd')) return 'lkpd';
  if (clean.includes('bahan ajar')) return 'bahan-ajar';
  if (clean === 'cp' || clean.includes('capaian')) return 'planning-cp';
  if (clean === 'tp' || clean.includes('tujuan')) return 'planning-tp';
  if (clean.includes('atp') || clean.includes('alur')) return 'planning-atp';
  if (clean.includes('kaldik') || clean.includes('kalender')) return 'program-kaldik';
  if (clean.includes('rpe') || clean.includes('pekan efektif')) return 'program-rpe';
  if (clean.includes('prota')) return 'program-prota';
  if (clean.includes('promes')) return 'program-promes';
  if (clean.includes('kktp')) return 'program-kktp';
  if (clean.includes('laporan')) return 'laporan-hasil-belajar';
  return 'administrasi-guru';
}

export function AiAssistantPage({ onNavigate }: AiAssistantPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const {
    draftContext,
    setDraftContext,
    selectedContextId,
    selectedReferenceIds,
    referenceDocs,
    modelName,
    setModelName,
    subjects,
    classes,
    buildPromptContext,
  } = useLearningContext();

  const [loadingConvos, setLoadingConvos] = useState(true);
  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeConvoId, setActiveConvoId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showContextPanel, setShowContextPanel] = useState(false);
  const [refModalOpen, setRefModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AiConversation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const skipMessageFetchConvoRef = useRef<string | null>(null);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    setLoadingConvos(true);
    try {
      const list = await aiService.listConversations(user.uid);
      const uniqueList = Array.from(new Map(list.map((c) => [c.id, c])).values());
      setConversations(uniqueList);
      if (uniqueList.length > 0) {
        setActiveConvoId((prev) => prev || uniqueList[0].id);
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat riwayat percakapan',
        description: extractErrorMessage(err),
      });
    } finally {
      setLoadingConvos(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!user || !activeConvoId) {
      setMessages([]);
      return;
    }
    if (skipMessageFetchConvoRef.current === activeConvoId) {
      skipMessageFetchConvoRef.current = null;
      return;
    }
    let cancelled = false;
    setLoadingMsgs(true);
    aiService
      .listMessages(user.uid, activeConvoId)
      .then((list) => {
        if (cancelled) return;
        const uniqueMsgs = Array.from(new Map(list.map((m) => [m.id, m])).values());
        setMessages(uniqueMsgs);
      })
      .catch((err) => {
        if (cancelled) return;
        showToast({ variant: 'error', title: 'Gagal memuat pesan', description: extractErrorMessage(err) });
      })
      .finally(() => {
        if (!cancelled) setLoadingMsgs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, activeConvoId, showToast]);

  const handleNewConversation = async () => {
    if (!user) return;
    try {
      const created = await aiService.createConversation(user.uid, {
        title: `Konsultasi ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}`,
        learning_context_id: selectedContextId || null,
        reference_document_ids: selectedReferenceIds,
        model_name: modelName,
      });
      skipMessageFetchConvoRef.current = created.id;
      setConversations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
      setActiveConvoId(created.id);
      setMessages([]);
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal membuat percakapan', description: extractErrorMessage(err) });
    }
  };

  const sendMessage = async (text: string) => {
    if (!user || !text.trim() || sending) return;
    const trimmed = text.trim();
    setSending(true);
    setInputText('');

    try {
      let convId = activeConvoId;
      if (!convId) {
        const created = await aiService.createConversation(user.uid, {
          title: trimmed.slice(0, 60),
          learning_context_id: selectedContextId || null,
          reference_document_ids: selectedReferenceIds,
          model_name: modelName,
        });
        convId = created.id;
        skipMessageFetchConvoRef.current = convId;
        setConversations((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
        setActiveConvoId(convId);
      }

      const userMsg = await aiService.addMessage(user.uid, {
        conversation_id: convId,
        role: 'user',
        content: trimmed,
        model_name: modelName,
      });
      setMessages((prev) => (prev.some((m) => m.id === userMsg.id) ? prev : [...prev, userMsg]));

      const historyForAi = [...messages, userMsg].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await aiService.chatAssistant({
        message: trimmed,
        history: historyForAi.slice(0, -1),
        context: buildPromptContext(),
        modelName,
      });

      const assistantMsg = await aiService.addMessage(user.uid, {
        conversation_id: convId,
        role: 'assistant',
        content: res.data.reply,
        model_name: res.modelUsed,
        suggested_doc_type: res.data.suggested_doc_type || null,
      });
      setMessages((prev) => (prev.some((m) => m.id === assistantMsg.id) ? prev : [...prev, assistantMsg]));
      const refreshed = await aiService.listConversations(user.uid);
      setConversations(Array.from(new Map(refreshed.map((c) => [c.id, c])).values()));
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal mengirim pesan', description: extractErrorMessage(err) });
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  const handleCopy = async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      showToast({ variant: 'error', title: 'Gagal menyalin teks ke clipboard' });
    }
  };

  const handleUseAsDocument = async (msg: AiMessage, openGenerator: boolean) => {
    if (!user) return;
    const docKind = msg.suggested_doc_type || 'Modul Ajar';
    if (openGenerator) {
      setDraftContext((prev) => ({
        ...prev,
        catatan_kurikulum: [prev.catatan_kurikulum, `Draf dari AI Assistant:\n${msg.content.slice(0, 1500)}`]
          .filter(Boolean)
          .join('\n\n'),
      }));
      onNavigate(mapDocTypeToRoute(docKind));
      showToast({
        variant: 'success',
        title: `Membuka generator ${docKind}`,
        description: 'Draf percakapan telah disisipkan ke catatan konteks.',
      });
      return;
    }

    try {
      await syncToArchiveDocument({
        userId: user.uid,
        judul: `Draf AI Assistant — ${docKind} (${new Date().toLocaleDateString('id-ID')})`,
        jenisDokumen: docKind,
        meta: {
          madrasah_id: draftContext.madrasah_id || null,
          teacher_id: draftContext.teacher_id || null,
          academic_year_id: draftContext.academic_year_id || null,
          class_id: draftContext.class_id || null,
          subject_id: draftContext.subject_id || null,
          learning_context_id: selectedContextId || null,
          semester: draftContext.semester ?? null,
          fase: draftContext.fase,
          ringkasan: msg.content.slice(0, 900),
          status: 'Draft',
        },
        versionNumber: 1,
        changeNote: 'Disimpan langsung dari AI Assistant SIPENA-MISP.',
      });
      showToast({
        variant: 'success',
        title: 'Disimpan ke Arsip Dokumen',
        description: `Tersimpan sebagai draf ${docKind} di menu Arsip Dokumen.`,
      });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menyimpan ke arsip', description: extractErrorMessage(err) });
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await aiService.deleteConversation(user.uid, deleteTarget.id);
      const next = conversations.filter((c) => c.id !== deleteTarget.id);
      setConversations(next);
      if (activeConvoId === deleteTarget.id) {
        setActiveConvoId(next[0]?.id ?? null);
      }
      setDeleteTarget(null);
      showToast({ variant: 'success', title: 'Percakapan dihapus' });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal menghapus percakapan', description: extractErrorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const subjName = subjects.find((s) => s.id === draftContext.subject_id)?.nama_mapel || 'Belum dipilih';
  const clsInfo = classes.find((c) => c.id === draftContext.class_id);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Assistant Guru Madrasah Ibtidaiyah
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Diskusi kurikulum MI, susun draf materi, soal, ide LKPD, dan gunakan hasilnya langsung sebagai perangkat ajar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRefModalOpen(true)}
            icon={<FileUp className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
          >
            Referensi ({selectedReferenceIds.length}/{referenceDocs.length})
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowContextPanel((v) => !v)}
            icon={<SlidersHorizontal className="h-3.5 w-3.5" />}
          >
            {showContextPanel ? 'Sembunyikan Konteks' : 'Ubah Konteks'}
          </Button>
        </div>
      </div>

      {showContextPanel && (
        <LearningContextPanel compactByDefault={false} hideDepthAndModel mode="general" />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Conversation Sidebar */}
        <aside className="lg:col-span-3 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 h-fit">
          <Button className="w-full" size="sm" onClick={handleNewConversation} icon={<MessageSquarePlus className="h-4 w-4" />}>
            Percakapan Baru
          </Button>

          {loadingConvos ? (
            <LoadingState rows={3} />
          ) : conversations.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Belum ada riwayat percakapan. Mulai ketik pertanyaan di sebelah kanan.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
              {conversations.map((c) => (
                <li key={c.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveConvoId(c.id)}
                    className={`text-left w-full min-w-0 flex-1 cursor-pointer rounded-lg p-1.5 ${
                      activeConvoId === c.id ? 'bg-emerald-50/80 dark:bg-emerald-950/55 text-[#0f764a] dark:text-emerald-400' : 'hover:bg-slate-50 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <p className="text-xs font-semibold truncate">{c.title}</p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {c.last_message_preview || formatDateTimeId(c.updatedAt)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {/* Main Chat Area */}
        <section className="lg:col-span-9 min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[620px] max-h-[76vh]">
          {/* Active Context & Model Strip */}
          <div className="border-b border-slate-100 dark:border-slate-800 px-5 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/55">
            <div className="min-w-0 text-xs text-slate-600 dark:text-slate-300 break-words">
              <span className="font-semibold text-slate-900 dark:text-slate-100">Konteks Aktif:</span> {subjName} ·{' '}
              {clsInfo ? formatClassLabel(clsInfo, 'paren') : `Fase ${draftContext.fase}`}
              {draftContext.materi_pokok ? ` · ${draftContext.materi_pokok}` : ''}
            </div>
            <div className="w-52">
              <Select
                aria-label="Model AI Assistant"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                options={getPresetModelsForProvider('auto', modelName)}
              />
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {loadingMsgs ? (
              <LoadingState rows={3} />
            ) : messages.length === 0 ? (
              <div className="space-y-5 py-6">
                <EmptyState
                  icon={<Bot className="h-6 w-6" />}
                  title="Asisten Pintar Guru MI Siap Membantu"
                  description="Tanyakan apa saja mengenai Kurikulum Kemenag (KMA 1503/2025 & KBC) maupun Kurikulum Nasional (Permendikdasmen 13/2025), susun draf soal/materi, atau klik contoh instruksi di bawah ini."
                />
                <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
                  {QUICK_PROMPTS.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(qp)}
                      className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 hover:border-[#0f764a] dark:hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/40 px-3 py-2 text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm space-y-2.5 ${
                      msg.role === 'user'
                        ? 'bg-[#0f764a] text-white'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>

                    {msg.role === 'assistant' && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedId === msg.id ? <Check className="h-3 w-3 text-[#0f764a] dark:text-emerald-400" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedId === msg.id ? 'Disalin' : 'Salin'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUseAsDocument(msg, false)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <FilePlus2 className="h-3 w-3 text-[#0f764a] dark:text-emerald-400" />
                          <span>Simpan ke Arsip</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUseAsDocument(msg, true)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 font-medium text-[#0f764a] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 cursor-pointer"
                        >
                          <span>Gunakan di Generator {msg.suggested_doc_type || 'Modul Ajar'}</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                  AI Assistant sedang menyusun jawaban sesuai konteks MI...
                </div>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 dark:border-slate-800 p-4 bg-white dark:bg-slate-900 flex gap-2.5">
            <input
              type="text"
              value={inputText}
              disabled={sending}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Tulis pertanyaan, minta draf materi/soal, atau instruksi revisi dokumen..."
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-sm focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-[#0f764a]/15 disabled:bg-slate-50 dark:disabled:bg-slate-800/70"
            />
            <Button type="submit" loading={sending} disabled={!inputText.trim() || sending} icon={<Send className="h-4 w-4" />}>
              Kirim
            </Button>
          </form>
        </section>
      </div>

      <ReferenceDocumentModal open={refModalOpen} onClose={() => setRefModalOpen(false)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Percakapan?"
        description={`Apakah Anda yakin ingin menghapus percakapan "${deleteTarget?.title || ''}"?`}
      />
    </div>
  );
}
