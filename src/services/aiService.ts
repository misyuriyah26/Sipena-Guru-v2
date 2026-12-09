import { apiRequest, getAuthToken } from '../lib/apiClient';
import { auth } from '../lib/firebase';
import { getGeminiRequestHeaders } from '../utils/aiProviders';
import type {
  AiConversation,
  AiGeneration,
  AiMessage,
  DepthLevel,
  LearningGameQuestion,
  ReferenceDocument,
} from '../types/database';

async function postApiJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  return apiRequest<T>(url, { method: 'POST', body });
}

export async function logAiGenerationStart(
  _userId: string,
  params: {
    jenisDokumen: string;
    modelName: string;
    promptSummary: string;
    depth?: DepthLevel;
  }
): Promise<string> {
  const res = await apiRequest<{ id: string }>('/api/db/ai-generations', {
    method: 'POST',
    body: {
      jenisDokumen: params.jenisDokumen,
      modelName: params.modelName,
      promptSummary: params.promptSummary,
      depth: params.depth ?? 'Standar',
    },
  });
  return res.id;
}

export async function finalizeAiGenerationLog(
  generationId: string,
  result: {
    status: 'success' | 'error';
    documentId?: string | null;
    errorMessage?: string | null;
    durationMs?: number | null;
  }
): Promise<void> {
  try {
    await apiRequest(`/api/db/ai-generations/${encodeURIComponent(generationId)}`, {
      method: 'PATCH',
      body: result,
    });
  } catch {
    // Non-blocking audit update
  }
}

export const aiService = {
  async generateDocument<T = Record<string, unknown>>(params: {
    userId: string;
    jenisDokumen: string;
    context: Record<string, unknown>;
    depth?: DepthLevel;
    modelName?: string;
    promptSummary?: string;
    options?: Record<string, unknown>;
  }): Promise<{ modelUsed: string; durationMs: number; data: T }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: params.jenisDokumen,
      modelName: model,
      promptSummary: params.promptSummary || `Generate ${params.jenisDokumen}`,
      depth: params.depth,
    });
    try {
      const res = await postApiJson<{ modelUsed: string; durationMs: number; data: T }>(
        '/api/ai/generate-document',
        {
          jenisDokumen: params.jenisDokumen,
          context: params.context,
          depth: params.depth ?? 'Standar',
          modelName: model,
          options: params.options,
        }
      );
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async reviseDocument<T = Record<string, unknown>>(params: {
    userId: string;
    jenisDokumen: string;
    currentData: Record<string, unknown>;
    instruction: string;
    targetSection?: string;
    context: Record<string, unknown>;
    modelName?: string;
  }): Promise<{ modelUsed: string; mode: 'section' | 'full'; durationMs: number; data: T }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: params.jenisDokumen,
      modelName: model,
      promptSummary: `Revisi ${params.targetSection ? `[${params.targetSection}] ` : ''}: ${params.instruction}`,
    });
    try {
      const res = await postApiJson<{
        modelUsed: string;
        mode: 'section' | 'full';
        durationMs: number;
        data: T;
      }>('/api/ai/revise-document', {
        jenisDokumen: params.jenisDokumen,
        currentData: params.currentData,
        instruction: params.instruction,
        targetSection: params.targetSection,
        context: params.context,
        modelName: model,
      });
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async analyzeDocument(params: {
    title: string;
    textContent: string;
    modelName?: string;
  }) {
    return postApiJson<{
      modelUsed: string;
      durationMs: number;
      data: {
        summary: string;
        key_points: string[];
        detected_subject: string;
        detected_fase: string;
        alignment_notes: string;
      };
    }>('/api/ai/analyze-document', params);
  },

  async generateAssessment<T = Record<string, unknown>>(params: {
    userId: string;
    context: Record<string, unknown>;
    jenisAsesmen: 'Diagnostik' | 'Formatif' | 'Sumatif';
    jumlahSoal: number;
    bentukSoal: string[];
    tingkatKesulitan: string;
    indikatorFokus?: string;
    depth?: DepthLevel;
    modelName?: string;
  }): Promise<{ modelUsed: string; durationMs: number; data: T }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: 'Asesmen',
      modelName: model,
      promptSummary: `Asesmen ${params.jenisAsesmen} (${params.jumlahSoal} soal: ${params.bentukSoal.join(', ')})`,
      depth: params.depth,
    });
    try {
      const res = await postApiJson<{ modelUsed: string; durationMs: number; data: T }>(
        '/api/ai/generate-assessment',
        {
          context: params.context,
          jenisAsesmen: params.jenisAsesmen,
          jumlahSoal: params.jumlahSoal,
          bentukSoal: params.bentukSoal,
          tingkatKesulitan: params.tingkatKesulitan,
          indikatorFokus: params.indikatorFokus,
          depth: params.depth ?? 'Standar',
          modelName: model,
        }
      );
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async generateWorksheet<T = Record<string, unknown>>(params: {
    userId: string;
    context: Record<string, unknown>;
    depth?: DepthLevel;
    modelName?: string;
  }): Promise<{ modelUsed: string; durationMs: number; data: T }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: 'LKPD',
      modelName: model,
      promptSummary: `Generate LKPD: ${String(params.context.materi || params.context.mapel || '')}`,
      depth: params.depth,
    });
    try {
      const res = await postApiJson<{ modelUsed: string; durationMs: number; data: T }>(
        '/api/ai/generate-worksheet',
        {
          context: params.context,
          depth: params.depth ?? 'Standar',
          modelName: model,
        }
      );
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async generateTeachingMaterial<T = Record<string, unknown>>(params: {
    userId: string;
    context: Record<string, unknown>;
    depth?: DepthLevel;
    modelName?: string;
  }): Promise<{ modelUsed: string; durationMs: number; data: T }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: 'Bahan Ajar',
      modelName: model,
      promptSummary: `Generate Bahan Ajar: ${String(params.context.materi || params.context.mapel || '')}`,
      depth: params.depth,
    });
    try {
      const res = await postApiJson<{ modelUsed: string; durationMs: number; data: T }>(
        '/api/ai/generate-teaching-material',
        {
          context: params.context,
          depth: params.depth ?? 'Standar',
          modelName: model,
        }
      );
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async chatAssistant(params: {
    message: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    context?: Record<string, unknown>;
    modelName?: string;
  }) {
    return postApiJson<{
      modelUsed: string;
      durationMs: number;
      data: { reply: string; suggested_doc_type: string };
    }>('/api/ai/chat', params);
  },

  async generateStudentReportDescriptions(params: {
    userId: string;
    mapel: string;
    kelas: string;
    fase: 'A' | 'B' | 'C';
    semester: 'Ganjil' | 'Genap';
    kkm: number;
    materiPokok?: string;
    students: Array<{
      id: string;
      nama_siswa: string;
      nilai_formatif: number;
      nilai_sumatif: number;
      nilai_keterampilan: number;
      nilai_sas?: number;
      sumatif_bab_summary?: string;
      nilai_sikap: string;
      nilai_akhir: number;
      predikat: string;
      status_kktp: 'Tuntas' | 'Perlu Bimbingan';
    }>;
    modelName?: string;
  }): Promise<{
    modelUsed: string;
    durationMs: number;
    data: {
      students: Array<{ id: string; deskripsi_capaian: string; catatan_guru: string }>;
      catatan_kelas: string;
    };
  }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: 'Laporan Hasil Belajar',
      modelName: model,
      promptSummary: `Deskripsi capaian rapor ${params.mapel} ${params.kelas} (${params.students.length} siswa)`,
    });
    try {
      const res = await postApiJson<{
        modelUsed: string;
        durationMs: number;
        data: {
          students: Array<{ id: string; deskripsi_capaian: string; catatan_guru: string }>;
          catatan_kelas: string;
        };
      }>('/api/ai/generate-report-descriptions', {
        mapel: params.mapel,
        kelas: params.kelas,
        fase: params.fase,
        semester: params.semester,
        kkm: params.kkm,
        materiPokok: params.materiPokok,
        students: params.students,
        modelName: model,
      });
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async generateLearningGame(params: {
    userId: string;
    jenisGame: string;
    jumlahSoal: number;
    kesulitan: string;
    mapel: string;
    materi: string;
    tujuanPembelajaran: string;
    sourceContentText?: string;
    modelName?: string;
  }): Promise<{ modelUsed: string; durationMs: number; data: { daftar_pertanyaan: LearningGameQuestion[] } }> {
    const model = params.modelName || 'gemini-4-hydrogen';
    const logId = await logAiGenerationStart(params.userId, {
      jenisDokumen: 'Learning Game',
      modelName: model,
      promptSummary: `Generate Game ${params.jenisGame} (${params.jumlahSoal} soal - ${params.mapel})`,
    });
    try {
      const res = await postApiJson<{
        modelUsed: string;
        durationMs: number;
        data: { daftar_pertanyaan: LearningGameQuestion[] };
      }>('/api/ai/generate-game', {
        jenisGame: params.jenisGame,
        jumlahSoal: params.jumlahSoal,
        kesulitan: params.kesulitan,
        mapel: params.mapel,
        materi: params.materi,
        tujuanPembelajaran: params.tujuanPembelajaran,
        sourceContentText: params.sourceContentText,
        modelName: model,
      });
      await finalizeAiGenerationLog(logId, { status: 'success', durationMs: res.durationMs });
      return res;
    } catch (err) {
      await finalizeAiGenerationLog(logId, {
        status: 'error',
        errorMessage: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }
  },

  async uploadAndExtractReference(params: {
    userId: string;
    file: File;
    title?: string;
    analyze?: boolean;
    modelName?: string;
  }): Promise<{ document: ReferenceDocument; analysisWarning: string | null }> {
    const MAX_FILE_BYTES = 10 * 1024 * 1024;
    if (params.file.size > MAX_FILE_BYTES) {
      throw new Error('Ukuran berkas melebihi batas maksimal 10 MB.');
    }

    let fileBlob: Blob;
    try {
      const buffer = await params.file.arrayBuffer();
      if (buffer.byteLength === 0) {
        throw new Error('Berkas kosong dan tidak dapat dibaca.');
      }
      if (buffer.byteLength > MAX_FILE_BYTES) {
        throw new Error('Ukuran berkas melebihi batas maksimal 10 MB.');
      }
      fileBlob = new Blob([buffer], {
        type: params.file.type || 'application/octet-stream',
      });
    } catch (readErr) {
      if (readErr instanceof Error && readErr.message.includes('Ukuran berkas')) {
        throw readErr;
      }
      if (readErr instanceof Error && readErr.message.includes('Berkas kosong')) {
        throw readErr;
      }
      throw new Error(
        'Berkas tidak dapat dibaca dari penyimpanan perangkat Anda. Coba simpan berkas secara lokal lalu pilih ulang.'
      );
    }

    const token = await getAuthToken();

    const executeExtractRequest = async (): Promise<{
      error?: string;
      fileName: string;
      fileType: 'pdf' | 'docx' | 'txt';
      fileSizeBytes: number;
      extractedText: string;
      analysisWarning?: string | null;
      analysis: {
        summary: string;
        key_points: string[];
        detected_subject: string;
        detected_fase: string;
      } | null;
    }> => {
      const formData = new FormData();
      formData.append('file', fileBlob, params.file.name);
      if (params.title) formData.append('title', params.title);
      formData.append('analyze', params.analyze !== false ? 'true' : 'false');
      if (params.modelName) formData.append('modelName', params.modelName);

      const res = await fetch('/api/documents/extract', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          ...getGeminiRequestHeaders(auth.currentUser?.uid),
        },
        body: formData,
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        if (res.status >= 502 || res.status === 0 || res.ok) {
          throw new Error('RETRYABLE_SERVER_WARMUP');
        }
        throw new Error(`Gagal mengunggah berkas (HTTP ${res.status}).`);
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        fileName: string;
        fileType: 'pdf' | 'docx' | 'txt';
        fileSizeBytes: number;
        extractedText: string;
        analysisWarning?: string | null;
        analysis: {
          summary: string;
          key_points: string[];
          detected_subject: string;
          detected_fase: string;
        } | null;
      };

      if (!res.ok) {
        if (res.status >= 502 && res.status <= 504) {
          throw new Error('RETRYABLE_SERVER_WARMUP');
        }
        throw new Error(data.error || 'Gagal mengunggah dan mengekstrak berkas.');
      }

      if (typeof data.extractedText !== 'string') {
        throw new Error('Respons server tidak valid saat mengekstrak berkas.');
      }

      return data;
    };

    let data: Awaited<ReturnType<typeof executeExtractRequest>>;
    try {
      data = await executeExtractRequest();
    } catch (firstErr) {
      const msg = (firstErr instanceof Error ? firstErr.message : String(firstErr)).toLowerCase();
      const isTransient =
        msg.includes('retryable_server_warmup') ||
        msg.includes('failed to fetch') ||
        msg.includes('load failed') ||
        msg.includes('networkerror');
      if (!isTransient) {
        throw firstErr;
      }
      await new Promise((resolve) => setTimeout(resolve, 1200));
      try {
        data = await executeExtractRequest();
      } catch (retryErr) {
        if (
          retryErr instanceof Error &&
          retryErr.message === 'RETRYABLE_SERVER_WARMUP'
        ) {
          throw new Error(
            'Server sedang memproses ulang layanan. Silakan tunggu beberapa detik lalu coba unggah kembali.'
          );
        }
        throw retryErr;
      }
    }

    const title = (params.title?.trim() || data.fileName || params.file.name).slice(0, 200);
    const saved = await apiRequest<{ data: ReferenceDocument }>('/api/db/reference-documents', {
      method: 'POST',
      body: {
        title: title.length >= 2 ? title : `Referensi ${title}`,
        file_name: (data.fileName || params.file.name).slice(0, 200),
        file_type: data.fileType,
        file_size_bytes: Math.min(Math.max(0, data.fileSizeBytes), MAX_FILE_BYTES),
        extracted_text: data.extractedText.slice(0, 60000),
        summary: data.analysis?.summary ? data.analysis.summary.slice(0, 5000) : null,
        key_points: (data.analysis?.key_points ?? []).slice(0, 30),
        detected_subject: data.analysis?.detected_subject
          ? data.analysis.detected_subject.slice(0, 120)
          : null,
        detected_fase: data.analysis?.detected_fase
          ? data.analysis.detected_fase.slice(0, 20)
          : null,
      },
    });
    return {
      document: saved.data,
      analysisWarning: data.analysisWarning ?? null,
    };
  },

  async listReferenceDocuments(_userId: string): Promise<ReferenceDocument[]> {
    const res = await apiRequest<{ data: ReferenceDocument[] }>('/api/db/reference-documents');
    return res.data;
  },

  async deleteReferenceDocument(id: string): Promise<void> {
    await apiRequest(`/api/db/reference-documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async listGenerationHistory(_userId: string): Promise<AiGeneration[]> {
    const res = await apiRequest<{ data: AiGeneration[] }>('/api/db/ai-generations');
    return res.data;
  },

  async listConversations(_userId: string): Promise<AiConversation[]> {
    const res = await apiRequest<{ data: AiConversation[] }>('/api/db/ai-conversations');
    return res.data;
  },

  async createConversation(
    _userId: string,
    payload: {
      title: string;
      learning_context_id?: string | null;
      reference_document_ids?: string[];
      model_name?: string;
    }
  ): Promise<AiConversation> {
    const res = await apiRequest<{ data: AiConversation }>('/api/db/ai-conversations', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async deleteConversation(_userId: string, conversationId: string): Promise<void> {
    await apiRequest(`/api/db/ai-conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    });
  },

  async listMessages(_userId: string, conversationId: string): Promise<AiMessage[]> {
    const res = await apiRequest<{ data: AiMessage[] }>(
      `/api/db/ai-conversations/${encodeURIComponent(conversationId)}/messages`
    );
    return res.data;
  },

  async addMessage(
    _userId: string,
    payload: {
      conversation_id: string;
      role: 'user' | 'assistant';
      content: string;
      model_name?: string | null;
      suggested_doc_type?: string | null;
    }
  ): Promise<AiMessage> {
    const res = await apiRequest<{ data: AiMessage }>(
      `/api/db/ai-conversations/${encodeURIComponent(payload.conversation_id)}/messages`,
      {
        method: 'POST',
        body: {
          role: payload.role,
          content: payload.content,
          model_name: payload.model_name ?? null,
          suggested_doc_type: payload.suggested_doc_type ?? null,
        },
      }
    );
    return res.data;
  },
};
