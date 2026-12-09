import type { AppRouteKey } from '../../types/navigation';

export interface SidebarNavLeaf {
  key: AppRouteKey;
  label: string;
}

export interface SidebarNavItem {
  id: string;
  label: string;
  key?: AppRouteKey;
  children?: SidebarNavLeaf[];
}

export interface SidebarGroup {
  groupLabel: string;
  items: SidebarNavItem[];
}

export const SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    groupLabel: 'Ringkasan',
    items: [
      { id: 'dashboard', label: 'Dashboard', key: 'dashboard' },
    ],
  },
  {
    groupLabel: 'Data Induk',
    items: [
      { id: 'madrasah', label: 'Data Madrasah', key: 'madrasah' },
      { id: 'teachers', label: 'Data Guru', key: 'teachers' },
      { id: 'academic-years', label: 'Tahun Pelajaran', key: 'academic-years' },
      { id: 'classes', label: 'Data Kelas', key: 'classes' },
      { id: 'students', label: 'Daftar Siswa', key: 'students' },
      { id: 'subjects', label: 'Data Mata Pelajaran', key: 'subjects' },
    ],
  },
  {
    groupLabel: 'Perangkat Ajar',
    items: [
      {
        id: 'perencanaan',
        label: 'Perencanaan Pembelajaran',
        children: [
          { key: 'planning-cp', label: 'Capaian Pembelajaran (CP)' },
          { key: 'planning-tp', label: 'Tujuan Pembelajaran (TP)' },
          { key: 'planning-atp', label: 'Alur Tujuan Pembelajaran (ATP)' },
        ],
      },
      {
        id: 'program',
        label: 'Program Pembelajaran',
        children: [
          { key: 'program-kaldik', label: 'Kalender Pendidikan' },
          { key: 'program-rpe', label: 'RPE (Pekan Efektif)' },
          { key: 'program-prota', label: 'PROTA' },
          { key: 'program-promes', label: 'PROMES' },
          { key: 'program-kktp', label: 'KKTP' },
        ],
      },
      { id: 'modul-ajar', label: 'Modul Ajar', key: 'modul-ajar' },
      { id: 'asesmen', label: 'Asesmen', key: 'asesmen' },
      { id: 'lkpd', label: 'LKPD', key: 'lkpd' },
      { id: 'bahan-ajar', label: 'Bahan Ajar', key: 'bahan-ajar' },
      { id: 'absensi-siswa', label: 'Absensi Siswa', key: 'absensi-siswa' },
      { id: 'bimbingan-konseling', label: 'Bimbingan & Konseling (BK)', key: 'bimbingan-konseling' },
      { id: 'pkb-kinerja', label: 'Bukti Kinerja & PKB Guru', key: 'pkb-kinerja' },
      { id: 'jadwal-mengajar', label: 'Jadwal Mengajar & Sinkron TP', key: 'jadwal-mengajar' },
      { id: 'administrasi-guru', label: 'Administrasi Guru', key: 'administrasi-guru' },
      { id: 'laporan-hasil-belajar', label: 'Nilai Asesmen Formatif', key: 'laporan-hasil-belajar' },
      { id: 'input-nilai-rapot', label: 'Input Nilai & Rapor Siswa', key: 'input-nilai-rapot' },
      { id: 'ai-assistant', label: 'AI Assistant', key: 'ai-assistant' },
      { id: 'learning-game-center', label: 'Learning Game Center', key: 'learning-game-center' },
    ],
  },
  {
    groupLabel: 'Arsip & Sistem',
    items: [
      { id: 'arsip-dokumen', label: 'Arsip Dokumen', key: 'arsip-dokumen' },
      { id: 'template-dokumen', label: 'Template Dokumen', key: 'template-dokumen' },
      { id: 'pengaturan', label: 'Pengaturan', key: 'pengaturan' },
    ],
  },
];

export const ROUTE_BREADCRUMBS: Record<AppRouteKey, string[]> = {
  dashboard: ['Dashboard'],
  madrasah: ['Data Induk', 'Data Madrasah'],
  teachers: ['Data Induk', 'Data Guru'],
  'academic-years': ['Data Induk', 'Tahun Pelajaran'],
  classes: ['Data Induk', 'Data Kelas'],
  students: ['Data Induk', 'Daftar Siswa'],
  subjects: ['Data Induk', 'Data Mata Pelajaran'],
  'planning-cp': ['Perencanaan Pembelajaran', 'Capaian Pembelajaran (CP)'],
  'planning-tp': ['Perencanaan Pembelajaran', 'Tujuan Pembelajaran (TP)'],
  'planning-atp': ['Perencanaan Pembelajaran', 'Alur Tujuan Pembelajaran (ATP)'],
  'program-kaldik': ['Program Pembelajaran', 'Kalender Pendidikan'],
  'program-rpe': ['Program Pembelajaran', 'RPE (Pekan Efektif)'],
  'program-prota': ['Program Pembelajaran', 'PROTA'],
  'program-promes': ['Program Pembelajaran', 'PROMES'],
  'program-kktp': ['Program Pembelajaran', 'KKTP'],
  'modul-ajar': ['Perangkat Ajar', 'Modul Ajar'],
  asesmen: ['Perangkat Ajar', 'Asesmen'],
  lkpd: ['Perangkat Ajar', 'LKPD'],
  'bahan-ajar': ['Perangkat Ajar', 'Bahan Ajar'],
  'absensi-siswa': ['Perangkat Ajar', 'Absensi Siswa'],
  'bimbingan-konseling': ['Perangkat Ajar', 'Bimbingan & Konseling (BK)'],
  'pkb-kinerja': ['Perangkat Ajar', 'Bukti Kinerja & PKB Guru'],
  'jadwal-mengajar': ['Perangkat Ajar', 'Jadwal Mengajar & Sinkron TP'],
  'administrasi-guru': ['Perangkat Ajar', 'Administrasi Guru'],
  'laporan-hasil-belajar': ['Perangkat Ajar', 'Nilai Asesmen Formatif'],
  'input-nilai-rapot': ['Perangkat Ajar', 'Input Nilai & Rapor Siswa'],
  'ai-assistant': ['Perangkat Ajar', 'AI Assistant'],
  'learning-game-center': ['Perangkat Ajar', 'Learning Game Center'],
  'arsip-dokumen': ['Arsip & Sistem', 'Arsip Dokumen'],
  'template-dokumen': ['Arsip & Sistem', 'Template Dokumen'],
  pengaturan: ['Arsip & Sistem', 'Pengaturan'],
};
