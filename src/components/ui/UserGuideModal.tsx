import { BookOpen, CheckCircle2 } from 'lucide-react';
import { Button } from './Button';
import { Modal } from './Modal';

interface UserGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_STEPS: Array<{ step: number; title: string; detail: string }> = [
  {
    step: 1,
    title: 'Masuk dengan Akun Google Pribadi',
    detail:
      'Masuk melalui tombol Google Sign-In. Seluruh data madrasah, perangkat ajar, dan nilai siswa tersimpan privat hanya untuk akun Anda.',
  },
  {
    step: 2,
    title: 'Lengkapi Identitas Madrasah & Kop Surat',
    detail:
      'Buka menu Data Madrasah lalu isi nama madrasah, NSM/NPSN, alamat lengkap, nama Kepala Madrasah beserta NIP, dan tautan logo (opsional) untuk kop surat otomatis.',
  },
  {
    step: 3,
    title: 'Isi Profil Guru MI',
    detail:
      'Masuk ke menu Data Guru untuk menambahkan nama lengkap, NIP/NUPTK, jabatan, dan status kepegawaian agar blok tanda tangan otomatis terisi.',
  },
  {
    step: 4,
    title: 'Tetapkan Tahun Pelajaran & Semester Aktif',
    detail:
      'Buka menu Tahun Pelajaran, tambahkan tahun ajaran berjalan (misalnya 2026/2027 Semester Ganjil), lalu tandai sebagai tahun aktif.',
  },
  {
    step: 5,
    title: 'Kelola Data Kelas & Fase (Kelas 1–6)',
    detail:
      'Daftarkan rombel kelas MI yang diampu pada menu Data Kelas. Fase A (Kelas 1–2), Fase B (Kelas 3–4), dan Fase C (Kelas 5–6) otomatis menyesuaikan.',
  },
  {
    step: 6,
    title: 'Periksa Mata Pelajaran & KKM',
    detail:
      'Buka Data Mata Pelajaran untuk meninjau daftar mapel umum maupun PAI & Bahasa Arab, serta atur nilai KKM/KKTP acuan masing-masing mapel.',
  },
  {
    step: 7,
    title: 'Atur Standar Kertas, Desain, & Format Ekspor',
    detail:
      'Masuk ke menu Pengaturan untuk memilih madrasah utama, guru utama, ukuran kertas (A4/F4/Letter), tema desain bawaan (Madrasah/Formal/Minimalis/Modern), dan format ekspor default.',
  },
  {
    step: 8,
    title: 'Susun Konteks Pembelajaran Terpadu',
    detail:
      'Di menu generator mana saja, simpan Konteks Pembelajaran (kelas, mapel, bab/materi, alokasi JP, karakteristik peserta didik, dan model belajar) agar seluruh modul generator saling terhubung.',
  },
  {
    step: 9,
    title: 'Buat CP, TP, dan ATP Secara Berurutan',
    detail:
      'Gunakan submenu Perencanaan Pembelajaran untuk menyusun Capaian Pembelajaran (CP), menurunkan menjadi Tujuan Pembelajaran (TP), lalu mengurutkannya ke Alur Tujuan Pembelajaran (ATP).',
  },
  {
    step: 10,
    title: 'Susun PROTA, PROMES, dan KKTP',
    detail:
      'Buka Program Pembelajaran untuk membuat Program Tahunan (PROTA), Program Semester (PROMES), dan Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) berbasis rubrik maupun deskripsi.',
  },
  {
    step: 11,
    title: 'Hasilkan Modul Ajar & Bahan Ajar MI',
    detail:
      'Buka Modul Ajar untuk menghasilkan RPP/Modul Ajar lengkap sesuai fase dan tingkat kedalaman (Ringkas/Standar/Lengkap), serta susun Bahan Ajar pendamping.',
  },
  {
    step: 12,
    title: 'Buat Kisi-Kisi, Kartu Soal Asesmen, & LKPD',
    detail:
      'Gunakan menu Asesmen untuk menyusun soal lengkap dengan kunci jawaban dan pedoman penskoran, serta menu LKPD untuk lembar aktivitas siswa siap cetak.',
  },
  {
    step: 13,
    title: 'Sunting Langsung di Editor Dokumen & Pantau Riwayat Versi',
    detail:
      'Buka menu Arsip Dokumen, klik Editor pada dokumen mana saja untuk mengubah judul, paragraf, daftar, atau sel tabel secara manual tanpa regenerasi AI, lalu simpan versi atau pulihkan versi sebelumnya.',
  },
  {
    step: 14,
    title: 'Kelola Laporan Hasil Belajar & Impor/Ekspor Excel',
    detail:
      'Masuk ke Laporan Hasil Belajar untuk mencatat atau mengimpor nilai siswa dari Excel (.xlsx), menghitung nilai akhir dan ketuntasan otomatis, serta membuat deskripsi capaian AI.',
  },
  {
    step: 15,
    title: 'Ekspor DOCX/PDF Siap Cetak & Cadangkan Database JSON',
    detail:
      'Ekspor perangkat ajar ke Microsoft Word (.docx) atau PDF siap cetak melalui modal Pratinjau atau Arsip, dan lakukan Ekspor Backup (.json) secara berkala di menu Pengaturan.',
  },
];

export function UserGuideModal({ open, onClose }: UserGuideModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Panduan Lengkap Penggunaan SIPENA-MISP (15 Langkah)"
      subtitle="Alur kerja praktis bagi guru Madrasah Ibtidaiyah dari persiapan profil hingga cetak DOCX/PDF dan pencadangan data."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-3.5 flex items-start gap-3 text-xs text-emerald-950 dark:text-emerald-100">
            <BookOpen className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Ikuti 15 langkah berikut secara berurutan saat pertama kali menggunakan SIPENA-MISP agar kop
              surat, tanda tangan Kepala Madrasah, mata pelajaran, dan seluruh perangkat ajar Anda
              tersinkronisasi otomatis.
            </p>
          </div>

          <ol className="space-y-2.5">
            {GUIDE_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/60 p-3.5 flex items-start gap-3"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0f764a] text-xs font-bold text-white mt-0.5">
                  {item.step}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span>{item.title}</span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#a87b1b] dark:text-amber-400 shrink-0" />
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Satu Aplikasi, Semua Perangkat Ajar — Madrasah Ibtidaiyah Kelas 1–6
          </span>
          <Button type="button" onClick={onClose}>
            Tutup Panduan
          </Button>
        </div>
      </div>
    </Modal>
  );
}
