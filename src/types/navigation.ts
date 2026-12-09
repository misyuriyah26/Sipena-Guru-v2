export type AppRouteKey =
  | 'dashboard'
  | 'madrasah'
  | 'teachers'
  | 'academic-years'
  | 'classes'
  | 'students'
  | 'subjects'
  | 'planning-cp'
  | 'planning-tp'
  | 'planning-atp'
  | 'program-kaldik'
  | 'program-rpe'
  | 'program-prota'
  | 'program-promes'
  | 'program-kktp'
  | 'modul-ajar'
  | 'asesmen'
  | 'lkpd'
  | 'bahan-ajar'
  | 'absensi-siswa'
  | 'bimbingan-konseling'
  | 'pkb-kinerja'
  | 'jadwal-mengajar'
  | 'administrasi-guru'
  | 'laporan-hasil-belajar'
  | 'input-nilai-rapot'
  | 'ai-assistant'
  | 'learning-game-center'
  | 'arsip-dokumen'
  | 'template-dokumen'
  | 'pengaturan';

export interface NavItem {
  key: AppRouteKey;
  label: string;
  section: 'utama' | 'data-induk' | 'perangkat' | 'manajemen';
  parentLabel?: string;
  breadcrumb: string[];
}
