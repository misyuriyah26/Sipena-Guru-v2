import { apiRequest } from '../lib/apiClient';
import type {
  DocumentBlock,
  DocumentRecord,
  DocumentStatus,
  DocumentVersion,
  FaseType,
  SemesterType,
  TemplateDesignStyle,
} from '../types/database';
import { academicYearService } from './academicYearService';
import { classService } from './classService';
import { subjectService } from './subjectService';
import { teacherService } from './teacherService';

export interface DocumentFilters {
  academicYearId?: string;
  semester?: string;
  classId?: string;
  subjectId?: string;
  jenisDokumen?: string;
  status?: string;
  folderName?: string;
  search?: string;
  sortBy?: 'newest' | 'oldest' | 'title_asc' | 'title_desc';
}

export type DocumentInput = {
  madrasah_id?: string | null;
  teacher_id?: string | null;
  academic_year_id?: string | null;
  class_id?: string | null;
  subject_id?: string | null;
  learning_context_id?: string | null;
  judul: string;
  jenis_dokumen: string;
  semester?: SemesterType | null;
  fase?: FaseType | null;
  status: DocumentStatus;
  ringkasan?: string | null;
  file_url?: string | null;
  folder_name?: string | null;
  template_style?: TemplateDesignStyle | null;
  content_blocks?: DocumentBlock[];
  linked_source_collection?: string | null;
  linked_source_id?: string | null;
  tags?: string[];
  is_archived?: boolean;
};

export const documentService = {
  async listRaw(_userId: string): Promise<DocumentRecord[]> {
    const res = await apiRequest<{ data: DocumentRecord[] }>('/api/db/documents');
    return res.data;
  },

  async list(userId: string, filters: DocumentFilters = {}): Promise<DocumentRecord[]> {
    const [rawDocs, years, classes, subjects, teachers] = await Promise.all([
      this.listRaw(userId),
      academicYearService.list(userId),
      classService.listRaw(userId),
      subjectService.list(userId),
      teacherService.list(userId),
    ]);

    const yearMap = new Map(years.map((y) => [y.id, y]));
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const teacherMap = new Map(teachers.map((t) => [t.id, t]));

    let rows = rawDocs.map((docItem) => {
      const yr = docItem.academic_year_id ? yearMap.get(docItem.academic_year_id) : undefined;
      const cls = docItem.class_id ? classMap.get(docItem.class_id) : undefined;
      const subj = docItem.subject_id ? subjectMap.get(docItem.subject_id) : undefined;
      const tch = docItem.teacher_id ? teacherMap.get(docItem.teacher_id) : undefined;
      return {
        ...docItem,
        academic_year: yr
          ? { id: yr.id, tahun_pelajaran: yr.tahun_pelajaran, semester: yr.semester }
          : null,
        school_class: cls
          ? { id: cls.id, tingkat: cls.tingkat, nama_rombel: cls.nama_rombel, fase: cls.fase }
          : null,
        subject: subj
          ? { id: subj.id, nama_mapel: subj.nama_mapel, kelompok: subj.kelompok }
          : null,
        teacher: tch ? { id: tch.id, nama_lengkap: tch.nama_lengkap } : null,
      };
    });

    if (filters.academicYearId) {
      rows = rows.filter((r) => r.academic_year_id === filters.academicYearId);
    }
    if (filters.semester) {
      rows = rows.filter((r) => r.semester === filters.semester);
    }
    if (filters.classId) {
      rows = rows.filter((r) => r.class_id === filters.classId);
    }
    if (filters.subjectId) {
      rows = rows.filter((r) => r.subject_id === filters.subjectId);
    }
    if (filters.jenisDokumen) {
      rows = rows.filter((r) => r.jenis_dokumen === filters.jenisDokumen);
    }
    if (filters.status) {
      rows = rows.filter((r) => r.status === filters.status);
    }
    if (filters.folderName) {
      if (filters.folderName === '__UNFOLDERED__') {
        rows = rows.filter((r) => !r.folder_name);
      } else {
        rows = rows.filter((r) => r.folder_name === filters.folderName);
      }
    }
    if (filters.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      rows = rows.filter(
        (docItem) =>
          docItem.judul.toLowerCase().includes(q) ||
          (docItem.ringkasan ?? '').toLowerCase().includes(q) ||
          (docItem.folder_name ?? '').toLowerCase().includes(q) ||
          docItem.jenis_dokumen.toLowerCase().includes(q) ||
          (docItem.subject?.nama_mapel ?? '').toLowerCase().includes(q) ||
          docItem.tags.some((t) => t.toLowerCase().includes(q))
      );
    }

    switch (filters.sortBy) {
      case 'oldest':
        rows.sort((a, b) => new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime());
        break;
      case 'title_asc':
        rows.sort((a, b) => a.judul.localeCompare(b.judul, 'id'));
        break;
      case 'title_desc':
        rows.sort((a, b) => b.judul.localeCompare(a.judul, 'id'));
        break;
      case 'newest':
      default:
        rows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
        break;
    }

    return rows;
  },

  async listVersions(_userId: string, documentId: string): Promise<DocumentVersion[]> {
    const res = await apiRequest<{ data: DocumentVersion[] }>(
      `/api/db/documents/${encodeURIComponent(documentId)}/versions`
    );
    return res.data;
  },

  async create(_userId: string, payload: DocumentInput): Promise<DocumentRecord> {
    const res = await apiRequest<{ data: DocumentRecord }>('/api/db/documents', {
      method: 'POST',
      body: payload,
    });
    return res.data;
  },

  async update(
    _userId: string,
    id: string,
    payload: Partial<DocumentInput>
  ): Promise<DocumentRecord> {
    const res = await apiRequest<{ data: DocumentRecord }>(
      `/api/db/documents/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: payload,
      }
    );
    return res.data;
  },

  async saveEditorContent(
    _userId: string,
    id: string,
    params: {
      judul: string;
      status: DocumentStatus;
      folder_name: string | null;
      template_style: TemplateDesignStyle;
      content_blocks: DocumentBlock[];
      currentVersionNumber: number;
      createVersionSnapshot?: boolean;
      catatanPerubahan?: string;
    }
  ): Promise<DocumentRecord> {
    const res = await apiRequest<{ data: DocumentRecord }>(
      `/api/db/documents/${encodeURIComponent(id)}/editor-content`,
      {
        method: 'POST',
        body: params,
      }
    );
    return res.data;
  },

  async duplicate(userId: string, source: DocumentRecord): Promise<DocumentRecord> {
    return this.create(userId, {
      madrasah_id: source.madrasah_id,
      teacher_id: source.teacher_id,
      academic_year_id: source.academic_year_id,
      class_id: source.class_id,
      subject_id: source.subject_id,
      learning_context_id: source.learning_context_id,
      judul: `${source.judul} (Salinan)`.slice(0, 200),
      jenis_dokumen: source.jenis_dokumen,
      semester: source.semester,
      fase: source.fase,
      status: 'Draft',
      ringkasan: source.ringkasan,
      file_url: source.file_url,
      folder_name: source.folder_name,
      template_style: source.template_style,
      content_blocks: source.content_blocks,
      tags: source.tags,
      is_archived: false,
    });
  },

  async remove(_userId: string, id: string): Promise<void> {
    await apiRequest(`/api/db/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
};
