import type { DashboardStats, DocumentRecord } from '../types/database';
import { extractErrorMessage, formatClassLabel } from '../utils/format';
import { academicYearService } from './academicYearService';
import { classService } from './classService';
import { documentService } from './documentService';
import { madrasahService } from './madrasahService';
import { studentService } from './studentService';
import { subjectService } from './subjectService';
import { teacherService } from './teacherService';

export const dashboardService = {
  async fetchStats(userId: string): Promise<DashboardStats> {
    const settled = await Promise.allSettled([
      documentService.listRaw(userId),
      subjectService.list(userId),
      classService.listRaw(userId),
      teacherService.list(userId),
      madrasahService.list(userId),
      academicYearService.list(userId),
      studentService.listRaw(userId),
    ]);

    const labels = [
      'Dokumen',
      'Mata Pelajaran',
      'Kelas',
      'Guru',
      'Madrasah',
      'Tahun Pelajaran',
      'Daftar Siswa',
    ];

    const rejected = settled
      .map((res, idx) => ({ res, label: labels[idx] }))
      .filter((item): item is { res: PromiseRejectedResult; label: string } => item.res.status === 'rejected');

    if (rejected.length === settled.length) {
      throw rejected[0].res.reason;
    }

    const partialWarnings = rejected.map(
      (item) => `${item.label}: ${extractErrorMessage(item.res.reason, 'gagal dimuat')}`
    );

    const rawDocs = settled[0].status === 'fulfilled' ? settled[0].value : [];
    const subjects = settled[1].status === 'fulfilled' ? settled[1].value : [];
    const classes = settled[2].status === 'fulfilled' ? settled[2].value : [];
    const teachers = settled[3].status === 'fulfilled' ? settled[3].value : [];
    const madrasahs = settled[4].status === 'fulfilled' ? settled[4].value : [];
    const years = settled[5].status === 'fulfilled' ? settled[5].value : [];
    const students = settled[6].status === 'fulfilled' ? settled[6].value : [];

    const yearMap = new Map(years.map((y) => [y.id, y]));
    const classMap = new Map(classes.map((c) => [c.id, c]));
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const teacherMap = new Map(teachers.map((t) => [t.id, t]));

    const docs: DocumentRecord[] = rawDocs
      .map((docItem) => {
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
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    const activeAcademicYear = years.find((y) => y.is_active) ?? null;
    const totalModulAjar = docs.filter((d) => d.jenis_dokumen === 'Modul Ajar').length;
    const recentDocuments = docs.slice(0, 5);

    const docActivities = recentDocuments.map((d) => ({
      id: `doc-${d.id}`,
      title: d.judul,
      category: d.jenis_dokumen,
      timestamp: d.updatedAt,
      action: d.createdAt === d.updatedAt ? 'Dokumen dibuat' : 'Dokumen diperbarui',
    }));

    const subjectActivities = [...subjects]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 3)
      .map((s) => ({
        id: `subj-${s.id}`,
        title: s.nama_mapel,
        category: 'Mata Pelajaran',
        timestamp: s.updatedAt,
        action: s.createdAt === s.updatedAt ? 'Mapel ditambahkan' : 'Mapel diperbarui',
      }));

    const classActivities = [...classes]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .slice(0, 3)
      .map((c) => ({
        id: `cls-${c.id}`,
        title: formatClassLabel(c, 'dot'),
        category: 'Data Kelas',
        timestamp: c.updatedAt,
        action: c.createdAt === c.updatedAt ? 'Rombel ditambahkan' : 'Rombel diperbarui',
      }));

    const recentActivities = [...docActivities, ...subjectActivities, ...classActivities]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 6);

    return {
      totalDocuments: docs.length,
      totalModulAjar,
      totalSubjects: subjects.length,
      totalClasses: classes.length,
      totalStudents: students.length,
      totalTeachers: teachers.length,
      totalMadrasah: madrasahs.length,
      activeAcademicYear,
      recentDocuments,
      recentActivities,
      partialWarnings: partialWarnings.length > 0 ? partialWarnings : undefined,
    };
  },
};
