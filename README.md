# SIPENA MI — Sistem Pintar Perangkat Ajar Madrasah Ibtidaiyah

**Tagline:** *"Satu Aplikasi, Semua Perangkat Ajar."*

SIPENA MI adalah aplikasi web pribadi bagi guru Madrasah Ibtidaiyah (MI Kelas 1–6, Fase A/B/C) untuk menyusun, menyunting, mengelola, mengarsipkan, menilai hasil belajar, dan mencetak seluruh perangkat ajar berbasis Kurikulum Merdeka Madrasah (KMA 450/2024) dengan dukungan Google Gemini AI.

---

## Arsitektur & Teknologi

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Autentikasi & Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore *(dipilih sesuai arahan pengguna pada Tahap 1 menggantikan Supabase agar terhubung otomatis dengan Firebase Rules terverifikasi per-UID)*
- **Backend AI Aman:** Express (`server.ts`, port `3000`) menggunakan `@google/genai` (server-side proxy di `/api/ai/*`, sehingga `GEMINI_API_KEY` tidak pernah terekspos ke browser)
- **Editor & Ekspor Dokumen:**
  - Editor Blok Terstruktur (judul, paragraf, daftar, tabel dinamis, pemformatan teks, undo, auto-save, riwayat versi)
  - Microsoft Word (`.docx`) valid via `docx`
  - PDF Siap Cetak (`.pdf`, A4/F4/Letter) via `jspdf` & `jspdf-autotable`
  - Laporan Hasil Belajar & Impor/Ekspor Excel (`.xlsx`) via `xlsx`
- **Validasi & Backup:** Zod + Ekspor/Pemulihan database lengkap format JSON tervalidasi

---

## Pengembangan Lokal

1. **Instal dependensi:**
   ```bash
   npm install
   ```

2. **Siapkan environment variable:**
   Salin `.env.example` menjadi `.env` (jangan pernah commit `.env` ke GitHub):
   ```env
   GEMINI_API_KEY="ISIKAN_KUNCI_GEMINI_ANDA"
   APP_URL="http://localhost:3000"
   ```

3. **Jalankan server pengembangan (Express + Vite):**
   ```bash
   npm run dev
   ```
   Aplikasi berjalan di `http://localhost:3000`.

4. **Pemeriksaan tipe & build produksi:**
   ```bash
   npm run lint
   npm run build
   npx eslint firestore.rules
   ```

5. **Menjalankan server produksi Node.js:**
   ```bash
   npm start
   ```

---

## Panduan Deployment ke GitHub & Cloudflare Pages

### 1. Push ke GitHub
1. Pastikan `.gitignore` aktif (file `.env*`, `node_modules/`, `dist/` otomatis diabaikan; `.env.example` tetap disertakan).
2. Inisialisasi dan unggah repositori:
   ```bash
   git init
   git add .
   git commit -m "SIPENA MI - Rilis Lengkap Tahap 1-3"
   git branch -M main
   git remote add origin https://github.com/USERNAME/sipena-mi.git
   git push -u origin main
   ```

### 2. Deploy Frontend ke Cloudflare Pages
1. Masuk ke **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repositori `sipena-mi`.
3. Isi konfigurasi build:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. File `public/_redirects` (`/* /index.html 200`) sudah disediakan agar seluruh rute SPA bekerja tanpa error 404.
5. **Integrasi Backend AI (`/api/*`):** Karena panggilan Gemini AI membutuhkan server Node.js (`server.ts`) untuk menjaga kerahasiaan `GEMINI_API_KEY`, deploy `server.ts` ke Node hosting/Cloud Run (atau hubungkan `/api/*` melalui Cloudflare Worker proxy ke layanan Node `npm start` dengan secret `GEMINI_API_KEY` terpasang di server).
6. Pastikan domain produksi Cloudflare Pages Anda ditambahkan ke daftar **Authorized Domains** di **Firebase Console → Authentication → Settings** agar login Google berfungsi normal.

---

## Panduan Penggunaan untuk Guru MI (15 Langkah)

1. **Login Akun Google:** Masuk menggunakan akun Google pribadi Anda.
2. **Data Madrasah & Kop Surat:** Isi nama madrasah, NSM/NPSN, alamat, Kepala Madrasah, NIP, dan tautan logo (opsional).
3. **Data Guru:** Daftarkan profil guru MI beserta NIP/NUPTK dan jabatan untuk tanda tangan otomatis.
4. **Tahun Pelajaran:** Tambahkan tahun ajaran berjalan (Ganjil/Genap) dan tandai aktif.
5. **Data Kelas & Fase:** Daftarkan kelas 1–6 (Fase A: 1–2, Fase B: 3–4, Fase C: 5–6).
6. **Mata Pelajaran & KKM:** Kelola daftar mapel umum/PAI & Bahasa Arab beserta nilai KKM/KKTP acuan.
7. **Pengaturan Cetak & Desain:** Atur ukuran kertas (A4/F4/Letter), tema desain bawaan (`Madrasah`, `Formal`, `Minimalis`, `Modern`), dan format ekspor default (`DOCX`/`PDF`).
8. **Konteks Pembelajaran:** Simpan konteks kelas, mapel, bab, JP, dan karakteristik siswa agar seluruh generator terhubung.
9. **CP, TP, & ATP:** Susun Capaian Pembelajaran, turunkan menjadi Tujuan Pembelajaran, lalu urutkan ke Alur Tujuan Pembelajaran.
10. **PROTA, PROMES, & KKTP:** Hasilkan Program Tahunan, Program Semester, dan kriteria ketercapaian belajar.
11. **Modul Ajar & Bahan Ajar:** Susun Modul Ajar sesuai tingkat kedalaman serta bahan bacaan siswa.
12. **Asesmen & LKPD:** Buat kisi-kisi, soal, kunci jawaban, rubrik penskoran, dan lembar kerja peserta didik.
13. **Editor Dokumen & Riwayat Versi:** Sunting judul, paragraf, daftar, atau tabel di Arsip Dokumen tanpa perlu regenerasi AI, dan pulihkan versi lama kapan saja.
14. **Laporan Hasil Belajar & Excel:** Kelola nilai siswa tanpa data dummy, impor/ekspor `.xlsx`, hitung ketuntasan KKM otomatis, dan buat deskripsi capaian AI.
15. **Ekspor DOCX/PDF & Backup JSON:** Cetak perangkat ajar ke Word/PDF serta cadangkan seluruh database Anda ke JSON melalui menu **Pengaturan**.
