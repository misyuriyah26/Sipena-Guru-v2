var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/app.ts
import express2 from "express";
import multer from "multer";
import { z as z3 } from "zod";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  academicCalendars: () => academicCalendars,
  academicYears: () => academicYears,
  aiConversations: () => aiConversations,
  aiGenerations: () => aiGenerations,
  aiMessages: () => aiMessages,
  annualPrograms: () => annualPrograms,
  appSettings: () => appSettings,
  assessmentQuestions: () => assessmentQuestions,
  assessments: () => assessments,
  bkCases: () => bkCases,
  bkSchedules: () => bkSchedules,
  classes: () => classes,
  documentRelationships: () => documentRelationships,
  documentVersions: () => documentVersions,
  documents: () => documents,
  effectiveWeekPlans: () => effectiveWeekPlans,
  learningContexts: () => learningContexts,
  learningCriteria: () => learningCriteria,
  learningObjectives: () => learningObjectives,
  learningOutcomes: () => learningOutcomes,
  learningSequences: () => learningSequences,
  madrasah: () => madrasah,
  profiles: () => profiles,
  referenceDocuments: () => referenceDocuments,
  semesterPrograms: () => semesterPrograms,
  studentAttendanceSessions: () => studentAttendanceSessions,
  studentRaportCards: () => studentRaportCards,
  studentReports: () => studentReports,
  students: () => students,
  subjects: () => subjects,
  teacherJournals: () => teacherJournals,
  teacherPerformances: () => teacherPerformances,
  teacherSchedules: () => teacherSchedules,
  teachers: () => teachers,
  teachingMaterials: () => teachingMaterials,
  teachingModules: () => teachingModules,
  templates: () => templates,
  users: () => users,
  worksheets: () => worksheets
});
import crypto from "node:crypto";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp
} from "drizzle-orm/pg-core";
var newId = () => crypto.randomUUID();
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  uid: text("uid").notNull().unique(),
  email: text("email"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  full_name: text("full_name"),
  email: text("email"),
  avatar_url: text("avatar_url"),
  role: text("role").notNull().default("guru"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var appSettings = pgTable("app_settings", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  active_academic_year_id: text("active_academic_year_id"),
  active_madrasah_id: text("active_madrasah_id"),
  active_teacher_id: text("active_teacher_id"),
  kurikulum_default: text("kurikulum_default").notNull().default("Kurikulum Merdeka (KMA 450/2024)"),
  ukuran_kertas: text("ukuran_kertas").notNull().default("A4"),
  kop_surat_otomatis: boolean("kop_surat_otomatis").notNull().default(true),
  bahasa_dokumen: text("bahasa_dokumen").notNull().default("id"),
  ai_model_default: text("ai_model_default").default("gemini-4-hydrogen"),
  ai_provider: text("ai_provider").default("auto"),
  ai_base_url: text("ai_base_url"),
  gemini_api_key: text("gemini_api_key"),
  default_export_format: text("default_export_format").notNull().default("DOCX"),
  default_template_style: text("default_template_style").notNull().default("Madrasah"),
  kop_config: jsonb("kop_config").$type().default(null),
  app_theme: text("app_theme").notNull().default("madrasah-emerald"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var madrasah = pgTable("madrasah", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  nama_madrasah: text("nama_madrasah").notNull(),
  nsm: text("nsm"),
  npsn: text("npsn"),
  alamat: text("alamat"),
  desa_kelurahan: text("desa_kelurahan"),
  kecamatan: text("kecamatan"),
  kabupaten_kota: text("kabupaten_kota"),
  provinsi: text("provinsi"),
  kode_pos: text("kode_pos"),
  telepon: text("telepon"),
  email: text("email"),
  logo_url: text("logo_url"),
  logo_kanan_url: text("logo_kanan_url"),
  nama_kepala_madrasah: text("nama_kepala_madrasah"),
  nip_kepala_madrasah: text("nip_kepala_madrasah"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teachers = pgTable("teachers", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  madrasah_id: text("madrasah_id"),
  nama_lengkap: text("nama_lengkap").notNull(),
  nip: text("nip"),
  nuptk: text("nuptk"),
  jabatan: text("jabatan").notNull().default("Guru Kelas"),
  pangkat_golongan: text("pangkat_golongan"),
  status_kepegawaian: text("status_kepegawaian").notNull().default("PNS"),
  telepon: text("telepon"),
  email: text("email"),
  is_primary: boolean("is_primary").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var academicYears = pgTable("academic_years", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  tahun_pelajaran: text("tahun_pelajaran").notNull(),
  semester: text("semester").notNull().default("Ganjil"),
  is_active: boolean("is_active").notNull().default(false),
  tanggal_mulai: text("tanggal_mulai"),
  tanggal_selesai: text("tanggal_selesai"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var classes = pgTable("classes", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  academic_year_id: text("academic_year_id"),
  tingkat: integer("tingkat").notNull().default(1),
  fase: text("fase").notNull().default("A"),
  nama_rombel: text("nama_rombel").notNull(),
  jumlah_siswa: integer("jumlah_siswa").notNull().default(0),
  wali_kelas_id: text("wali_kelas_id"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var students = pgTable("students", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  class_id: text("class_id"),
  academic_year_id: text("academic_year_id"),
  nis: text("nis"),
  nisn: text("nisn"),
  nama_lengkap: text("nama_lengkap").notNull(),
  jenis_kelamin: text("jenis_kelamin").notNull().default("L"),
  tempat_lahir: text("tempat_lahir"),
  tanggal_lahir: text("tanggal_lahir"),
  nama_orang_tua: text("nama_orang_tua"),
  telepon_orang_tua: text("telepon_orang_tua"),
  alamat: text("alamat"),
  status_siswa: text("status_siswa").notNull().default("Aktif"),
  catatan: text("catatan"),
  barcode_code: text("barcode_code"),
  face_descriptor: jsonb("face_descriptor").$type().default(null),
  face_enrolled_at: text("face_enrolled_at"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var subjects = pgTable("subjects", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  kode_mapel: text("kode_mapel"),
  nama_mapel: text("nama_mapel").notNull(),
  kelompok: text("kelompok").notNull().default("Umum"),
  is_default: boolean("is_default").notNull().default(false),
  kkm: integer("kkm"),
  deskripsi: text("deskripsi"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var learningContexts = pgTable("learning_contexts", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  nama_konteks: text("nama_konteks"),
  madrasah_id: text("madrasah_id"),
  academic_year_id: text("academic_year_id"),
  semester: text("semester"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  teacher_id: text("teacher_id"),
  fase: text("fase").notNull().default("B"),
  materi_pokok: text("materi_pokok"),
  alokasi_waktu_jp: integer("alokasi_waktu_jp"),
  jumlah_pertemuan: integer("jumlah_pertemuan"),
  karakteristik_siswa: text("karakteristik_siswa"),
  kurikulum: text("kurikulum"),
  referensi_cp: text("referensi_cp"),
  tujuan_pembelajaran: text("tujuan_pembelajaran"),
  model_pembelajaran: text("model_pembelajaran"),
  metode_pembelajaran: text("metode_pembelajaran"),
  catatan_kurikulum: text("catatan_kurikulum"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var documents = pgTable("documents", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  madrasah_id: text("madrasah_id"),
  teacher_id: text("teacher_id"),
  academic_year_id: text("academic_year_id"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  learning_context_id: text("learning_context_id"),
  judul: text("judul").notNull(),
  jenis_dokumen: text("jenis_dokumen").notNull().default("Modul Ajar"),
  semester: text("semester"),
  fase: text("fase"),
  status: text("status").notNull().default("Draft"),
  ringkasan: text("ringkasan"),
  file_url: text("file_url"),
  folder_name: text("folder_name"),
  template_style: text("template_style").default("Madrasah"),
  content_blocks: jsonb("content_blocks").$type().notNull().default([]),
  linked_source_collection: text("linked_source_collection"),
  linked_source_id: text("linked_source_id"),
  tags: jsonb("tags").$type().notNull().default([]),
  version_number: integer("version_number").notNull().default(1),
  is_archived: boolean("is_archived").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var documentVersions = pgTable("document_versions", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  version_number: integer("version_number").notNull().default(1),
  judul: text("judul").notNull(),
  catatan_perubahan: text("catatan_perubahan"),
  snapshot_blocks: jsonb("snapshot_blocks").$type().notNull().default([]),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var templates = pgTable("templates", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  nama_template: text("nama_template").notNull(),
  jenis_dokumen: text("jenis_dokumen").notNull(),
  design_style: text("design_style").notNull().default("Madrasah"),
  deskripsi: text("deskripsi"),
  struktur_bagian: jsonb("struktur_bagian").$type().notNull().default([]),
  catatan_format: text("catatan_format"),
  is_default: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var learningOutcomes = pgTable("learning_outcomes", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  academic_year_id: text("academic_year_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  judul: text("judul").notNull(),
  kurikulum: text("kurikulum"),
  referensi_cp: text("referensi_cp"),
  elemen_cp: jsonb("elemen_cp").$type().notNull().default([]),
  ringkasan_cp: text("ringkasan_cp"),
  status: text("status").notNull().default("Draft"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var learningObjectives = pgTable("learning_objectives", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  cp_id: text("cp_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester"),
  judul: text("judul").notNull(),
  materi_pokok: text("materi_pokok"),
  items: jsonb("items").$type().notNull().default([]),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var learningSequences = pgTable("learning_sequences", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  cp_id: text("cp_id"),
  tp_id: text("tp_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester"),
  judul: text("judul").notNull(),
  total_jp: integer("total_jp").notNull().default(0),
  items: jsonb("items").$type().notNull().default([]),
  catatan_alur: text("catatan_alur"),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var annualPrograms = pgTable("annual_programs", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  atp_id: text("atp_id"),
  academic_year_id: text("academic_year_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  judul: text("judul").notNull(),
  total_jp_tahunan: integer("total_jp_tahunan").notNull().default(0),
  rows: jsonb("rows").$type().notNull().default([]),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var semesterPrograms = pgTable("semester_programs", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  prota_id: text("prota_id"),
  atp_id: text("atp_id"),
  academic_year_id: text("academic_year_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  semester: text("semester").notNull().default("Ganjil"),
  fase: text("fase").notNull().default("B"),
  judul: text("judul").notNull(),
  hari_efektif: integer("hari_efektif").notNull().default(0),
  total_jp: integer("total_jp").notNull().default(0),
  rows: jsonb("rows").$type().notNull().default([]),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var learningCriteria = pgTable("learning_criteria", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  tp_id: text("tp_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  judul: text("judul").notNull(),
  pendekatan: text("pendekatan").notNull().default("Deskripsi Kriteria"),
  kkm_referensi: integer("kkm_referensi"),
  rows: jsonb("rows").$type().notNull().default([]),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teachingModules = pgTable("teaching_modules", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  atp_id: text("atp_id"),
  cp_id: text("cp_id"),
  tp_id: text("tp_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  academic_year_id: text("academic_year_id"),
  teacher_id: text("teacher_id"),
  madrasah_id: text("madrasah_id"),
  judul: text("judul").notNull(),
  mode_penyusunan: text("mode_penyusunan"),
  tingkat_kedalaman: text("tingkat_kedalaman").notNull().default("Standar"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester"),
  kurikulum: text("kurikulum"),
  jumlah_pertemuan: integer("jumlah_pertemuan"),
  alokasi_waktu_jp: integer("alokasi_waktu_jp"),
  identitas_modul: text("identitas_modul").notNull().default(""),
  kompetensi_awal: text("kompetensi_awal").notNull().default(""),
  karakteristik_peserta_didik: text("karakteristik_peserta_didik").notNull().default(""),
  profil_lulusan: jsonb("profil_lulusan").$type().notNull().default([]),
  sarana_prasarana: text("sarana_prasarana").notNull().default(""),
  target_peserta_didik: text("target_peserta_didik").notNull().default(""),
  model_pembelajaran: text("model_pembelajaran").notNull().default(""),
  metode_pembelajaran: text("metode_pembelajaran").notNull().default(""),
  tujuan_pembelajaran: text("tujuan_pembelajaran").notNull().default(""),
  pemahaman_bermakna: text("pemahaman_bermakna").notNull().default(""),
  pertanyaan_pemantik: jsonb("pertanyaan_pemantik").$type().notNull().default([]),
  persiapan_pembelajaran: text("persiapan_pembelajaran").notNull().default(""),
  kegiatan_pembelajaran: jsonb("kegiatan_pembelajaran").$type().notNull().default([]),
  diferensiasi: text("diferensiasi").notNull().default(""),
  asesmen_awal: text("asesmen_awal").notNull().default(""),
  asesmen_formatif: text("asesmen_formatif").notNull().default(""),
  asesmen_sumatif: text("asesmen_sumatif").notNull().default(""),
  pengayaan_remedial: text("pengayaan_remedial").notNull().default(""),
  refleksi_guru: text("refleksi_guru").notNull().default(""),
  refleksi_peserta_didik: text("refleksi_peserta_didik").notNull().default(""),
  lkpd_ringkas: text("lkpd_ringkas").notNull().default(""),
  bahan_bacaan: text("bahan_bacaan").notNull().default(""),
  glosarium: jsonb("glosarium").$type().notNull().default([]),
  daftar_pustaka: jsonb("daftar_pustaka").$type().notNull().default([]),
  lampiran: text("lampiran").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var assessments = pgTable("assessments", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  module_id: text("module_id"),
  tp_id: text("tp_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase"),
  semester: text("semester"),
  judul: text("judul").notNull(),
  jenis_asesmen: text("jenis_asesmen").notNull().default("Formatif"),
  materi_pokok: text("materi_pokok"),
  jumlah_soal: integer("jumlah_soal").notNull().default(1),
  tingkat_kesulitan: text("tingkat_kesulitan"),
  kisi_kisi: jsonb("kisi_kisi").$type().notNull().default([]),
  rubrik_penilaian: text("rubrik_penilaian").notNull().default(""),
  pedoman_penskoran: text("pedoman_penskoran").notNull().default(""),
  analisis_hasil: text("analisis_hasil").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var assessmentQuestions = pgTable("assessment_questions", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  assessment_id: text("assessment_id").notNull().references(() => assessments.id, { onDelete: "cascade" }),
  nomor_soal: integer("nomor_soal").notNull().default(1),
  bentuk_soal: text("bentuk_soal").notNull().default("Pilihan Ganda"),
  level_kognitif: text("level_kognitif"),
  indikator_soal: text("indikator_soal"),
  tujuan_pembelajaran: text("tujuan_pembelajaran"),
  pertanyaan: text("pertanyaan").notNull().default(""),
  opsi_jawaban: jsonb("opsi_jawaban").$type().notNull().default([]),
  pasangan_menjodohkan: jsonb("pasangan_menjodohkan").$type().notNull().default([]),
  kunci_jawaban: text("kunci_jawaban").notNull().default(""),
  pembahasan: text("pembahasan"),
  skor_maksimal: integer("skor_maksimal").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var worksheets = pgTable("worksheets", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  module_id: text("module_id"),
  assessment_id: text("assessment_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester"),
  judul: text("judul").notNull(),
  identitas_siswa: text("identitas_siswa").notNull().default(""),
  tujuan_pembelajaran: text("tujuan_pembelajaran").notNull().default(""),
  petunjuk_pengerjaan: text("petunjuk_pengerjaan").notNull().default(""),
  alat_bahan: jsonb("alat_bahan").$type().notNull().default([]),
  materi_singkat: text("materi_singkat").notNull().default(""),
  langkah_kegiatan: jsonb("langkah_kegiatan").$type().notNull().default([]),
  aktivitas_individu: text("aktivitas_individu").notNull().default(""),
  aktivitas_kelompok: text("aktivitas_kelompok").notNull().default(""),
  pertanyaan_panduan: jsonb("pertanyaan_panduan").$type().notNull().default([]),
  kesimpulan: text("kesimpulan").notNull().default(""),
  refleksi_siswa: text("refleksi_siswa").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teachingMaterials = pgTable("teaching_materials", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  module_id: text("module_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester"),
  judul: text("judul").notNull(),
  bab_materi: text("bab_materi"),
  ringkasan_materi: text("ringkasan_materi").notNull().default(""),
  penjelasan_konsep: text("penjelasan_konsep").notNull().default(""),
  contoh_penerapan: text("contoh_penerapan").notNull().default(""),
  aktivitas_belajar: text("aktivitas_belajar").notNull().default(""),
  latihan_soal: jsonb("latihan_soal").$type().notNull().default([]),
  glosarium: jsonb("glosarium").$type().notNull().default([]),
  rangkuman: text("rangkuman").notNull().default(""),
  refleksi: text("refleksi").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teacherJournals = pgTable("teacher_journals", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  academic_year_id: text("academic_year_id"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  teacher_id: text("teacher_id"),
  jenis_administrasi: text("jenis_administrasi").notNull().default("Jurnal Mengajar"),
  judul: text("judul").notNull(),
  tanggal: text("tanggal"),
  semester: text("semester"),
  entries: jsonb("entries").$type().notNull().default([]),
  catatan_naratif: text("catatan_naratif").notNull().default(""),
  rekomendasi_tindak_lanjut: text("rekomendasi_tindak_lanjut").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var studentReports = pgTable("student_reports", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  madrasah_id: text("madrasah_id"),
  academic_year_id: text("academic_year_id"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  teacher_id: text("teacher_id"),
  semester: text("semester").notNull().default("Ganjil"),
  fase: text("fase").notNull().default("B"),
  judul: text("judul").notNull(),
  kkm: integer("kkm").notNull().default(75),
  jumlah_bab: integer("jumlah_bab").notNull().default(4),
  bobot_formatif: integer("bobot_formatif").notNull().default(0),
  bobot_sumatif: integer("bobot_sumatif").notNull().default(50),
  bobot_keterampilan: integer("bobot_keterampilan").notNull().default(0),
  bobot_sas: integer("bobot_sas").notNull().default(50),
  students: jsonb("students").$type().notNull().default([]),
  catatan_kelas: text("catatan_kelas").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var documentRelationships = pgTable("document_relationships", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  source_collection: text("source_collection").notNull(),
  source_id: text("source_id").notNull(),
  source_title: text("source_title"),
  source_type: text("source_type").notNull(),
  source_updated_at: text("source_updated_at"),
  target_collection: text("target_collection").notNull(),
  target_id: text("target_id").notNull(),
  target_title: text("target_title"),
  target_type: text("target_type").notNull(),
  synced_at: text("synced_at").notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var aiGenerations = pgTable("ai_generations", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  jenis_dokumen: text("jenis_dokumen").notNull(),
  model_name: text("model_name").notNull(),
  prompt_summary: text("prompt_summary"),
  tingkat_kedalaman: text("tingkat_kedalaman"),
  status: text("status").notNull().default("pending"),
  error_message: text("error_message"),
  duration_ms: integer("duration_ms"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var referenceDocuments = pgTable("reference_documents", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  file_name: text("file_name").notNull(),
  file_type: text("file_type").notNull().default("txt"),
  file_size_bytes: integer("file_size_bytes").notNull().default(0),
  extracted_text: text("extracted_text").notNull().default(""),
  summary: text("summary"),
  key_points: jsonb("key_points").$type().notNull().default([]),
  detected_subject: text("detected_subject"),
  detected_fase: text("detected_fase"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var aiConversations = pgTable("ai_conversations", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  title: text("title").notNull(),
  learning_context_id: text("learning_context_id"),
  reference_document_ids: jsonb("reference_document_ids").$type().notNull().default([]),
  model_name: text("model_name").notNull().default("gemini-4-hydrogen"),
  last_message_preview: text("last_message_preview"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var aiMessages = pgTable("ai_messages", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  conversation_id: text("conversation_id").notNull().references(() => aiConversations.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("user"),
  content: text("content").notNull().default(""),
  model_name: text("model_name"),
  suggested_doc_type: text("suggested_doc_type"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var academicCalendars = pgTable("academic_calendars", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  academic_year_id: text("academic_year_id"),
  madrasah_id: text("madrasah_id"),
  semester_cakupan: text("semester_cakupan").notNull().default("1 Tahun"),
  judul: text("judul").notNull(),
  kurikulum: text("kurikulum"),
  total_hari_efektif_ganjil: integer("total_hari_efektif_ganjil").notNull().default(0),
  total_hari_efektif_genap: integer("total_hari_efektif_genap").notNull().default(0),
  total_pekan_efektif_ganjil: integer("total_pekan_efektif_ganjil").notNull().default(0),
  total_pekan_efektif_genap: integer("total_pekan_efektif_genap").notNull().default(0),
  rekap_bulanan: jsonb("rekap_bulanan").$type().notNull().default([]),
  agenda_penting: jsonb("agenda_penting").$type().notNull().default([]),
  catatan: text("catatan").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var effectiveWeekPlans = pgTable("effective_week_plans", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  learning_context_id: text("learning_context_id"),
  kaldik_id: text("kaldik_id"),
  academic_year_id: text("academic_year_id"),
  subject_id: text("subject_id"),
  class_id: text("class_id"),
  fase: text("fase").notNull().default("B"),
  semester: text("semester").notNull().default("Ganjil"),
  judul: text("judul").notNull(),
  jp_per_minggu: integer("jp_per_minggu").notNull().default(2),
  total_pekan: integer("total_pekan").notNull().default(0),
  pekan_tidak_efektif: integer("pekan_tidak_efektif").notNull().default(0),
  pekan_efektif: integer("pekan_efektif").notNull().default(0),
  total_jam_efektif: integer("total_jam_efektif").notNull().default(0),
  jam_cadangan: integer("jam_cadangan").notNull().default(0),
  jam_pembelajaran_efektif: integer("jam_pembelajaran_efektif").notNull().default(0),
  hari_efektif: integer("hari_efektif").notNull().default(0),
  rincian_bulanan: jsonb("rincian_bulanan").$type().notNull().default([]),
  rincian_tidak_efektif: jsonb("rincian_tidak_efektif").$type().notNull().default([]),
  distribusi_materi: jsonb("distribusi_materi").$type().notNull().default([]),
  catatan: text("catatan").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  source_doc_id: text("source_doc_id"),
  source_updated_at: text("source_updated_at"),
  version_number: integer("version_number").notNull().default(1),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var studentAttendanceSessions = pgTable("student_attendance_sessions", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  academic_year_id: text("academic_year_id"),
  madrasah_id: text("madrasah_id"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  teacher_id: text("teacher_id"),
  tanggal: text("tanggal").notNull(),
  semester: text("semester").notNull().default("Ganjil"),
  jenis_presensi: text("jenis_presensi").notNull().default("Harian"),
  pertemuan_ke: integer("pertemuan_ke"),
  materi_pembelajaran: text("materi_pembelajaran"),
  catatan_sesi: text("catatan_sesi"),
  total_hadir: integer("total_hadir").notNull().default(0),
  total_terlambat: integer("total_terlambat").notNull().default(0),
  total_sakit: integer("total_sakit").notNull().default(0),
  total_izin: integer("total_izin").notNull().default(0),
  total_alpa: integer("total_alpa").notNull().default(0),
  records: jsonb("records").$type().notNull().default([]),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var studentRaportCards = pgTable("student_raport_cards", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  document_id: text("document_id"),
  madrasah_id: text("madrasah_id"),
  academic_year_id: text("academic_year_id"),
  class_id: text("class_id"),
  student_id: text("student_id").notNull(),
  teacher_id: text("teacher_id"),
  semester: text("semester").notNull().default("Ganjil"),
  fase: text("fase").notNull().default("B"),
  sikap_spiritual: text("sikap_spiritual").notNull().default("Baik"),
  sikap_sosial: text("sikap_sosial").notNull().default("Baik"),
  deskripsi_kokurikuler: text("deskripsi_kokurikuler").notNull().default(""),
  ekstrakurikuler: jsonb("ekstrakurikuler").$type().notNull().default([]),
  prestasi: jsonb("prestasi").$type().notNull().default([]),
  ketidakhadiran_mode: text("ketidakhadiran_mode").notNull().default("sync"),
  sakit_manual: integer("sakit_manual").notNull().default(0),
  izin_manual: integer("izin_manual").notNull().default(0),
  alpa_manual: integer("alpa_manual").notNull().default(0),
  catatan_wali_kelas: text("catatan_wali_kelas").notNull().default(""),
  keputusan_kenaikan: text("keputusan_kenaikan").notNull().default(""),
  tempat_rapor: text("tempat_rapor").notNull().default(""),
  tanggal_rapor: text("tanggal_rapor").notNull().default(""),
  status: text("status").notNull().default("Draft"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var bkCases = pgTable("bk_cases", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  student_id: text("student_id").notNull(),
  class_id: text("class_id"),
  academic_year_id: text("academic_year_id"),
  teacher_id: text("teacher_id"),
  semester: text("semester").notNull().default("Ganjil"),
  tanggal: text("tanggal").notNull(),
  jenis_entry: text("jenis_entry").notNull().default("Konseling"),
  layanan_bk: text("layanan_bk").notNull().default("Konseling Individu"),
  bidang_masalah: text("bidang_masalah").notNull().default("Pribadi"),
  tingkat_urgensi: text("tingkat_urgensi").notNull().default("Ringan"),
  judul_kasus: text("judul_kasus").notNull(),
  keluhan_deskripsi: text("keluhan_deskripsi").notNull().default(""),
  faktor_penyebab: text("faktor_penyebab").notNull().default(""),
  tindakan_penanganan: text("tindakan_penanganan").notNull().default(""),
  kesepakatan_tindak_lanjut: text("kesepakatan_tindak_lanjut").notNull().default(""),
  poin_perubahan: integer("poin_perubahan").notNull().default(0),
  status_kasus: text("status_kasus").notNull().default("Terbuka"),
  perlu_panggil_ortu: boolean("perlu_panggil_ortu").notNull().default(false),
  rahasia: boolean("rahasia").notNull().default(false),
  tanggal_tindak_lanjut: text("tanggal_tindak_lanjut"),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var bkSchedules = pgTable("bk_schedules", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  student_id: text("student_id"),
  class_id: text("class_id"),
  academic_year_id: text("academic_year_id"),
  teacher_id: text("teacher_id"),
  jenis_kegiatan: text("jenis_kegiatan").notNull().default("Konseling Terjadwal"),
  tanggal: text("tanggal").notNull(),
  waktu_mulai: text("waktu_mulai").notNull().default("08:00"),
  lokasi: text("lokasi").notNull().default("Ruang BK Madrasah"),
  topik_agenda: text("topik_agenda").notNull(),
  peserta_wali: text("peserta_wali").notNull().default(""),
  status_jadwal: text("status_jadwal").notNull().default("Terjadwal"),
  catatan_hasil: text("catatan_hasil").notNull().default(""),
  nomor_surat: text("nomor_surat").notNull().default(""),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teacherPerformances = pgTable("teacher_performances", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  teacher_id: text("teacher_id"),
  academic_year_id: text("academic_year_id"),
  semester: text("semester").notNull().default("Ganjil"),
  domain_pkb: text("domain_pkb").notNull().default("Pedagogik"),
  indikator_kinerja: text("indikator_kinerja").notNull(),
  bukti_fisik: text("bukti_fisik").notNull().default(""),
  tautan_dokumen: text("tautan_dokumen").notNull().default(""),
  catatan_refleksi: text("catatan_refleksi").notNull().default(""),
  skor_penilaian: integer("skor_penilaian").notNull().default(85),
  status: text("status").notNull().default("Terpenuhi / Baik"),
  tanggal_unggah: text("tanggal_unggah").notNull(),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});
var teacherSchedules = pgTable("teacher_schedules", {
  id: text("id").primaryKey().$defaultFn(newId),
  userId: text("user_id").notNull(),
  teacher_id: text("teacher_id"),
  class_id: text("class_id"),
  subject_id: text("subject_id"),
  academic_year_id: text("academic_year_id"),
  semester: text("semester").notNull().default("Ganjil"),
  hari: text("hari").notNull().default("Senin"),
  jam_ke: text("jam_ke").notNull().default("1-2"),
  waktu_mulai: text("waktu_mulai").notNull().default("07:30"),
  waktu_selesai: text("waktu_selesai").notNull().default("09:00"),
  jp_count: integer("jp_count").notNull().default(2),
  ruangan: text("ruangan").notNull().default("Kelas"),
  catatan_materi: text("catatan_materi").notNull().default(""),
  linked_tp_ids: jsonb("linked_tp_ids").$type().notNull().default([]),
  createdAt: timestamp("created_at", { mode: "date", withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date", withTimezone: true }).defaultNow().notNull()
});

// src/db/index.ts
var { Pool } = pg;
function isPostgresConfigured() {
  return Boolean(
    process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim() || process.env.SQL_HOST?.trim()
  );
}
function buildPoolConfig() {
  const connectionString = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (connectionString) {
    const isLocal = connectionString.includes("localhost") || connectionString.includes("127.0.0.1") || connectionString.includes("sslmode=disable");
    return {
      connectionString,
      ...isLocal ? {} : { ssl: { rejectUnauthorized: false } },
      max: 10,
      connectionTimeoutMillis: 1e4
    };
  }
  return {
    host: process.env.SQL_HOST,
    port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : void 0,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ...process.env.SQL_SSL === "true" ? { ssl: { rejectUnauthorized: false } } : {},
    max: 10,
    connectionTimeoutMillis: 1e4
  };
}
function getPool() {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());
    global._postgresPool.on("error", (err) => {
      console.error("Unexpected error on idle PostgreSQL client:", err);
    });
  }
  return global._postgresPool;
}
function getDb() {
  if (!global._drizzleDb) {
    global._drizzleDb = drizzle(getPool(), { schema: schema_exports });
  }
  return global._drizzleDb;
}
var db = new Proxy(
  {},
  {
    get(_target, prop, receiver) {
      const instance = getDb();
      const value = Reflect.get(instance, prop, receiver);
      return typeof value === "function" ? value.bind(instance) : value;
    }
  }
);

// src/db/users.ts
async function getOrCreateUser(uid, email) {
  try {
    const now = /* @__PURE__ */ new Date();
    const [user] = await db.insert(users).values({ uid, email: email ?? null, createdAt: now, updatedAt: now }).onConflictDoUpdate({
      target: users.uid,
      set: { email: email ?? null, updatedAt: now }
    }).returning();
    return user;
  } catch (error) {
    throw new Error(`Failed to upsert user ${uid}`, { cause: error });
  }
}

// src/lib/firebase-admin.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
var FIREBASE_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var cachedCerts = {};
var cacheExpiresAt = 0;
function resolveFirebaseProjectId() {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;
  try {
    const configUrl = new URL("../../firebase-applet-config.json", import.meta.url);
    const parsed = JSON.parse(fs.readFileSync(configUrl, "utf8"));
    if (parsed.projectId) return parsed.projectId;
  } catch {
  }
  return "gen-lang-client-0666680047";
}
function parseMaxAgeSeconds(cacheControl) {
  if (!cacheControl) return 3600;
  const match = cacheControl.match(/max-age=(\d+)/i);
  const parsed = match ? Number(match[1]) : 3600;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 3600;
}
async function getFirebasePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && now < cacheExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(FIREBASE_CERTS_URL);
  if (!res.ok) {
    if (Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    throw new Error(`Gagal mengambil sertifikat publik Firebase (HTTP ${res.status}).`);
  }
  const json = await res.json();
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get("cache-control"));
  cachedCerts = json;
  cacheExpiresAt = now + maxAgeSec * 1e3;
  return cachedCerts;
}
function decodeBase64UrlJson(segment) {
  const jsonStr = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(jsonStr);
}
async function verifyFirebaseIdToken(idToken) {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Format token Firebase ID tidak valid.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson(headerB64);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    throw new Error("Header JWT Firebase tidak valid (alg/kid).");
  }
  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Kunci publik Firebase untuk token ini tidak ditemukan.");
  }
  const verifier = crypto2.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, "base64url");
  const isValidSignature = verifier.verify(certPem, signature);
  if (!isValidSignature) {
    throw new Error("Tanda tangan token Firebase tidak valid.");
  }
  const payload = decodeBase64UrlJson(payloadB64);
  const projectId = resolveFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1e3);
  const skewSec = 300;
  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  const iat = typeof payload.iat === "number" ? payload.iat : Infinity;
  const authTime = typeof payload.auth_time === "number" ? payload.auth_time : void 0;
  const aud = typeof payload.aud === "string" ? payload.aud : "";
  const iss = typeof payload.iss === "string" ? payload.iss : "";
  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (exp <= nowSec) {
    throw new Error("Token Firebase sudah kedaluwarsa.");
  }
  if (iat > nowSec + skewSec) {
    throw new Error("Waktu penerbitan token Firebase (iat) belum valid.");
  }
  if (authTime !== void 0 && authTime > nowSec + skewSec) {
    throw new Error("Waktu autentikasi token Firebase (auth_time) belum valid.");
  }
  if (aud !== projectId) {
    throw new Error("Audience token Firebase tidak sesuai dengan proyek aplikasi.");
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Issuer token Firebase tidak valid.");
  }
  if (!sub || sub.length > 128) {
    throw new Error("Subject (uid) token Firebase tidak valid.");
  }
  return {
    ...payload,
    uid: sub,
    sub,
    aud,
    iss,
    iat,
    exp,
    email: typeof payload.email === "string" ? payload.email : void 0,
    email_verified: payload.email_verified === true
  };
}
var adminAuth = {
  verifyIdToken: verifyFirebaseIdToken
};

// server/authMiddleware.ts
async function requireFirebaseAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        error: "Sesi autentikasi tidak ditemukan. Silakan masuk kembali dengan akun Google Anda."
      });
      return;
    }
    const idToken = authHeader.slice("Bearer ".length).trim();
    if (!idToken) {
      res.status(401).json({ error: "Token autentikasi kosong." });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (decoded.email_verified !== true) {
      res.status(403).json({
        error: "Email akun Google belum terverifikasi."
      });
      return;
    }
    if (isPostgresConfigured()) {
      try {
        await getOrCreateUser(decoded.uid, decoded.email ?? void 0);
      } catch (dbErr) {
        console.warn(
          "User upsert skipped due to database error:",
          dbErr instanceof Error ? dbErr.message : dbErr
        );
      }
    }
    req.uid = decoded.uid;
    req.userEmail = decoded.email ?? null;
    next();
  } catch (err) {
    console.error("Auth verification failed:", err instanceof Error ? err.message : err);
    res.status(401).json({
      error: "Sesi login Anda tidak valid atau sudah kedaluwarsa. Silakan muat ulang atau login kembali."
    });
  }
}

// server/dbRoutes.ts
import express from "express";
import { and, desc, eq, ne, or } from "drizzle-orm";

// server/aiUrlSafety.ts
function validateSafeExternalBaseUrl(rawUrl) {
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw Object.assign(
      new Error("Format Base URL endpoint AI tidak valid. Contoh: https://api.openai.com/v1"),
      { statusCode: 400 }
    );
  }
  if (parsed.protocol !== "https:") {
    throw Object.assign(
      new Error("Base URL endpoint AI harus menggunakan protokol HTTPS demi keamanan kunci API Anda."),
      { statusCode: 400 }
    );
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host === "0.0.0.0" || host === "::1" || host === "[::1]" || host.endsWith(".local") || host.endsWith(".internal") || host.startsWith("127.") || host.startsWith("10.") || host.startsWith("192.168.") || host.startsWith("169.254.") || /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
    throw Object.assign(
      new Error("Base URL tidak boleh mengarah ke alamat jaringan lokal atau privat."),
      { statusCode: 400 }
    );
  }
  return parsed.toString().replace(/\/+$/, "");
}

// src/utils/backupValidation.ts
import { z } from "zod";
var BACKUP_COLLECTIONS = [
  "madrasah",
  "teachers",
  "academic_years",
  "classes",
  "students",
  "subjects",
  "learning_contexts",
  "templates",
  "documents",
  "learning_outcomes",
  "learning_objectives",
  "learning_sequences",
  "annual_programs",
  "semester_programs",
  "academic_calendars",
  "effective_week_plans",
  "learning_criteria",
  "teaching_modules",
  "assessments",
  "assessment_questions",
  "worksheets",
  "teaching_materials",
  "teacher_journals",
  "student_reports",
  "student_attendance_sessions",
  "student_raport_cards",
  "bk_cases",
  "bk_schedules",
  "teacher_performances",
  "teacher_schedules",
  "app_settings"
];
var backupSchema = z.object({
  app: z.enum(["SIPENA-MISP", "SIPENA MI"]),
  schemaVersion: z.number().int().min(1).max(100),
  exportedAt: z.string().min(4).max(80),
  collections: z.record(
    z.string(),
    z.array(z.record(z.string(), z.unknown())).max(1e3)
  )
});

// src/utils/documentBlocks.ts
function blocksToPlainSummary(blocks) {
  const parts = [];
  for (const b of blocks) {
    if (b.type === "heading" && b.title) parts.push(b.title);
    if (b.type === "paragraph" && b.text) parts.push(b.text);
    if (b.type === "list" && b.items) parts.push(b.items.join("; "));
    if (parts.join(" ").length > 500) break;
  }
  return parts.join(" \u2014 ").slice(0, 950);
}
function normalizeRowToCells(row) {
  if (Array.isArray(row)) {
    return row.slice(0, 28).map((cell) => String(cell ?? "").slice(0, 2e3));
  }
  if (row && typeof row === "object" && "cells" in row && Array.isArray(row.cells)) {
    return row.cells.slice(0, 28).map((cell) => String(cell ?? "").slice(0, 2e3));
  }
  return [];
}
function sanitizeDocumentBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  const validTypes = /* @__PURE__ */ new Set(["heading", "paragraph", "list", "table"]);
  return blocks.filter((b) => Boolean(b && typeof b === "object")).slice(0, 80).map((b, i) => {
    const rawType = typeof b.type === "string" ? b.type : "paragraph";
    const type = validTypes.has(rawType) ? rawType : "paragraph";
    const formattingRaw = b.formatting && typeof b.formatting === "object" ? b.formatting : null;
    const formatting = formattingRaw ? {
      ...formattingRaw.align === "left" || formattingRaw.align === "center" || formattingRaw.align === "right" || formattingRaw.align === "justify" ? { align: formattingRaw.align } : {},
      ...typeof formattingRaw.bold === "boolean" ? { bold: formattingRaw.bold } : {},
      ...typeof formattingRaw.italic === "boolean" ? { italic: formattingRaw.italic } : {}
    } : void 0;
    return {
      id: (typeof b.id === "string" && b.id.trim() ? b.id : `blk-${i}`).slice(0, 60),
      type,
      ...b.title !== void 0 ? { title: String(b.title ?? "").slice(0, 300) } : {},
      ...b.text !== void 0 ? { text: String(b.text ?? "").slice(0, 8e3) } : {},
      ...Array.isArray(b.items) ? { items: b.items.slice(0, 40).map((it) => String(it ?? "").slice(0, 1e3)) } : {},
      ...Array.isArray(b.headers) ? { headers: b.headers.slice(0, 28).map((h) => String(h ?? "").slice(0, 150)) } : {},
      ...Array.isArray(b.rows) ? {
        rows: b.rows.slice(0, 80).map((r) => normalizeRowToCells(r))
      } : {},
      ...formatting && Object.keys(formatting).length > 0 ? { formatting } : {}
    };
  });
}
function deserializeBlocksFromFirestore(rawBlocks) {
  return sanitizeDocumentBlocks(rawBlocks);
}

// src/utils/firestoreSanitize.ts
var VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
function safeStr(val, maxLen) {
  if (val === null || val === void 0) return "";
  if (typeof val === "string") return val.slice(0, maxLen);
  if (typeof val === "number" || typeof val === "boolean") return String(val).slice(0, maxLen);
  if (Array.isArray(val)) {
    return val.map((item) => typeof item === "string" || typeof item === "number" ? String(item) : "").filter(Boolean).join("\n").slice(0, maxLen);
  }
  return "";
}
function safeNullableStr(val, maxLen) {
  const s = safeStr(val, maxLen).trim();
  return s.length > 0 ? s.slice(0, maxLen) : null;
}
function safeReqStr(val, fallback, minLen, maxLen) {
  const cleaned = safeStr(val, maxLen).trim().slice(0, maxLen);
  return cleaned.length >= minLen ? cleaned : fallback.slice(0, maxLen);
}
function safeOptId(val) {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return VALID_ID_RE.test(trimmed) ? trimmed : null;
}
function safeSemester(val) {
  if (val === "Ganjil" || val === "Genap") return val;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "ganjil" || lower === "1" || lower === "i") return "Ganjil";
    if (lower === "genap" || lower === "2" || lower === "ii") return "Genap";
  }
  return null;
}
function safeReqSemester(val, fallback = "Ganjil") {
  return safeSemester(val) ?? fallback;
}
function safeFase(val) {
  if (val === "A" || val === "B" || val === "C") return val;
  if (typeof val === "string") {
    const cleaned = val.trim().toUpperCase().replace(/^FASE\s+/, "");
    if (cleaned === "A" || cleaned === "B" || cleaned === "C") return cleaned;
  }
  return null;
}
function safeReqFase(val, fallback = "B") {
  return safeFase(val) ?? fallback;
}
function safeDocStatus(val, fallback = "Draft") {
  if (val === "Draft" || val === "Dalam pemeriksaan" || val === "Disetujui guru" || val === "Final" || val === "Arsip") {
    return val;
  }
  return fallback;
}
function safeTemplateStyle(val) {
  if (val === "Formal" || val === "Minimalis" || val === "Modern" || val === "Madrasah") {
    return val;
  }
  return null;
}
function safeReqTemplateStyle(val, fallback = "Madrasah") {
  return safeTemplateStyle(val) ?? fallback;
}
function safeDepthLevel(val, fallback = "Standar") {
  if (val === "Ringkas" || val === "Standar" || val === "Lengkap") return val;
  return fallback;
}
function safeInt(val, fallback, minVal, maxVal) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(minVal, Math.round(n)), maxVal);
}
function safeStrList(val, maxItems, maxItemLen) {
  if (!Array.isArray(val)) return [];
  return val.map((item) => safeStr(item, maxItemLen).trim()).filter(Boolean).slice(0, maxItems);
}
function safeTagsList(val) {
  return safeStrList(val, 10, 50);
}

// server/dbRoutes.ts
function serializeRow(row) {
  const out = { ...row };
  if (out.createdAt instanceof Date) {
    out.createdAt = out.createdAt.toISOString();
  }
  if (out.updatedAt instanceof Date) {
    out.updatedAt = out.updatedAt.toISOString();
  }
  return out;
}
function serializeRows(rows) {
  return rows.map(serializeRow);
}
function stripProtectedKeys(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const clone = { ...body };
  delete clone.id;
  delete clone.userId;
  delete clone.user_id;
  delete clone.createdAt;
  delete clone.updatedAt;
  delete clone.created_at;
  delete clone.updated_at;
  return clone;
}
function getParam(val) {
  return typeof val === "string" ? val.trim() : "";
}
var VALID_ID_RE2 = /^[a-zA-Z0-9_-]{1,128}$/;
function requireUid(req) {
  if (!req.uid) {
    throw Object.assign(new Error("Sesi autentikasi tidak ditemukan."), { statusCode: 401 });
  }
  return req.uid;
}
var CURRICULUM_ENTITY_MAP = {
  learning_outcomes: learningOutcomes,
  learning_objectives: learningObjectives,
  learning_sequences: learningSequences,
  annual_programs: annualPrograms,
  semester_programs: semesterPrograms,
  academic_calendars: academicCalendars,
  effective_week_plans: effectiveWeekPlans,
  learning_criteria: learningCriteria,
  teaching_modules: teachingModules,
  assessments,
  worksheets,
  teaching_materials: teachingMaterials,
  teacher_journals: teacherJournals,
  templates
};
var BACKUP_TABLE_MAP = {
  madrasah,
  teachers,
  academic_years: academicYears,
  classes,
  students,
  subjects,
  learning_contexts: learningContexts,
  templates,
  documents,
  learning_outcomes: learningOutcomes,
  learning_objectives: learningObjectives,
  learning_sequences: learningSequences,
  annual_programs: annualPrograms,
  semester_programs: semesterPrograms,
  academic_calendars: academicCalendars,
  effective_week_plans: effectiveWeekPlans,
  learning_criteria: learningCriteria,
  teaching_modules: teachingModules,
  assessments,
  assessment_questions: assessmentQuestions,
  worksheets,
  teaching_materials: teachingMaterials,
  teacher_journals: teacherJournals,
  student_reports: studentReports,
  student_attendance_sessions: studentAttendanceSessions,
  student_raport_cards: studentRaportCards,
  bk_cases: bkCases,
  bk_schedules: bkSchedules,
  teacher_performances: teacherPerformances,
  teacher_schedules: teacherSchedules,
  app_settings: appSettings
};
function normalizeExportFormat(val) {
  return val === "PDF" ? "PDF" : "DOCX";
}
function normalizeDesignStyle(val) {
  if (val === "Formal" || val === "Minimalis" || val === "Modern" || val === "Madrasah") {
    return val;
  }
  return "Madrasah";
}
var VALID_APP_THEMES = /* @__PURE__ */ new Set([
  "madrasah-emerald",
  "emerald-executive",
  "ocean-sapphire",
  "royal-teal",
  "warm-classic"
]);
function normalizeAppTheme(val) {
  return typeof val === "string" && VALID_APP_THEMES.has(val) ? val : "madrasah-emerald";
}
function normalizeKopConfig(raw) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const size = src.ukuran_logo;
  const line = src.gaya_garis;
  const ukuran_logo = size === "kecil" ? "kecil" : size === "besar" ? "besar" : "sedang";
  const gaya_garis = line === "tunggal" ? "tunggal" : line === "tebal" ? "tebal" : "ganda";
  return {
    baris_atas_1: safeStr(src.baris_atas_1, 160).trim(),
    baris_atas_2: safeStr(src.baris_atas_2, 160).trim(),
    sub_judul: safeStr(src.sub_judul, 200).trim(),
    tampilkan_logo_kiri: src.tampilkan_logo_kiri !== false,
    tampilkan_logo_kanan: src.tampilkan_logo_kanan !== false,
    ukuran_logo,
    gaya_garis,
    tampilkan_nsm_npsn: src.tampilkan_nsm_npsn !== false,
    tampilkan_kontak: src.tampilkan_kontak !== false
  };
}
function sanitizeLogoUrl(val) {
  const cleaned = safeNullableStr(val, 25e4);
  if (!cleaned) return null;
  if (cleaned.startsWith("https://") || cleaned.startsWith("http://") || /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleaned)) {
    return cleaned;
  }
  return null;
}
function createDbRouter() {
  const router = express.Router();
  router.use(requireFirebaseAuth);
  router.use((_req, res, next) => {
    if (!isPostgresConfigured()) {
      res.status(503).json({
        error: "Database PostgreSQL server belum dikonfigurasi.",
        code: "DB_NOT_CONFIGURED"
      });
      return;
    }
    next();
  });
  router.get("/profile", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const [row] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
      res.json({ data: row ? serializeRow(row) : null });
    } catch (error) {
      console.error("Error fetching profile:", error);
      next(new Error("Gagal memuat profil pengguna.", { cause: error }));
    }
  });
  router.post("/profile/ensure", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const [existing] = await db.select().from(profiles).where(eq(profiles.id, uid)).limit(1);
      if (existing) {
        res.json({ data: serializeRow(existing) });
        return;
      }
      const email = safeNullableStr(body.email ?? req.userEmail ?? null, 150);
      const fallbackName = safeStr(
        body.full_name || (email ? email.split("@")[0] : "Guru MI"),
        120
      );
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(profiles).values({
        id: uid,
        userId: uid,
        full_name: fallbackName || "Guru MI",
        email,
        avatar_url: safeNullableStr(body.avatar_url, 500),
        role: "guru",
        createdAt: now,
        updatedAt: now
      }).onConflictDoUpdate({
        target: profiles.id,
        set: { updatedAt: now }
      }).returning();
      res.json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error ensuring profile:", error);
      next(new Error("Gagal menyiapkan profil pengguna.", { cause: error }));
    }
  });
  router.put("/profile", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const fullName = safeReqStr(body.full_name, "Guru MI", 1, 120);
      const email = safeNullableStr(body.email ?? req.userEmail ?? null, 150);
      const avatarUrl = safeNullableStr(body.avatar_url, 500);
      const [updated] = await db.insert(profiles).values({
        id: uid,
        userId: uid,
        full_name: fullName,
        email,
        avatar_url: avatarUrl,
        role: "guru",
        createdAt: now,
        updatedAt: now
      }).onConflictDoUpdate({
        target: profiles.id,
        set: {
          full_name: fullName,
          email,
          ...body.avatar_url !== void 0 ? { avatar_url: avatarUrl } : {},
          updatedAt: now
        }
      }).returning();
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating profile:", error);
      next(new Error("Gagal memperbarui profil pengguna.", { cause: error }));
    }
  });
  router.get("/settings", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, uid)).limit(1);
      if (existing) {
        res.json({ data: serializeRow(existing) });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(appSettings).values({
        id: uid,
        userId: uid,
        active_academic_year_id: null,
        active_madrasah_id: null,
        active_teacher_id: null,
        kurikulum_default: "Kurikulum Madrasah Terbaru (KMA 1503/2025 \xB7 KBC & Deep Learning 2026/2027)",
        ukuran_kertas: "A4",
        kop_surat_otomatis: true,
        bahasa_dokumen: "id",
        ai_model_default: "gemini-4-hydrogen",
        ai_provider: "auto",
        ai_base_url: null,
        gemini_api_key: null,
        default_export_format: "DOCX",
        default_template_style: "Madrasah",
        kop_config: normalizeKopConfig(null),
        app_theme: "madrasah-emerald",
        createdAt: now,
        updatedAt: now
      }).onConflictDoUpdate({
        target: appSettings.id,
        set: { updatedAt: now }
      }).returning();
      res.json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error fetching app settings:", error);
      next(new Error("Gagal memuat pengaturan aplikasi.", { cause: error }));
    }
  });
  router.put("/settings", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const [existing] = await db.select().from(appSettings).where(eq(appSettings.id, uid)).limit(1);
      const now = /* @__PURE__ */ new Date();
      const nextValues = {
        active_academic_year_id: body.active_academic_year_id !== void 0 ? safeOptId(body.active_academic_year_id) : existing?.active_academic_year_id ?? null,
        active_madrasah_id: body.active_madrasah_id !== void 0 ? safeOptId(body.active_madrasah_id) : existing?.active_madrasah_id ?? null,
        active_teacher_id: body.active_teacher_id !== void 0 ? safeOptId(body.active_teacher_id) : existing?.active_teacher_id ?? null,
        kurikulum_default: safeReqStr(
          body.kurikulum_default ?? existing?.kurikulum_default,
          "Kurikulum Madrasah Terbaru (KMA 1503/2025 \xB7 KBC & Deep Learning 2026/2027)",
          2,
          200
        ),
        ukuran_kertas: body.ukuran_kertas === "F4" || body.ukuran_kertas === "Letter" || body.ukuran_kertas === "A4" ? body.ukuran_kertas : existing?.ukuran_kertas ?? "A4",
        kop_surat_otomatis: body.kop_surat_otomatis !== void 0 ? Boolean(body.kop_surat_otomatis) : existing?.kop_surat_otomatis ?? true,
        bahasa_dokumen: "id",
        ai_model_default: safeReqStr(
          body.ai_model_default ?? existing?.ai_model_default,
          "gemini-4-hydrogen",
          2,
          120
        ),
        ai_provider: safeReqStr(
          body.ai_provider ?? existing?.ai_provider,
          "auto",
          2,
          40
        ),
        ai_base_url: body.ai_base_url !== void 0 ? (() => {
          const raw = safeNullableStr(body.ai_base_url, 300);
          return raw ? validateSafeExternalBaseUrl(raw) : null;
        })() : existing?.ai_base_url ?? null,
        gemini_api_key: body.gemini_api_key !== void 0 ? safeNullableStr(body.gemini_api_key, 500) : existing?.gemini_api_key ?? null,
        default_export_format: normalizeExportFormat(
          body.default_export_format ?? existing?.default_export_format
        ),
        default_template_style: normalizeDesignStyle(
          body.default_template_style ?? existing?.default_template_style
        ),
        kop_config: body.kop_config !== void 0 ? normalizeKopConfig(body.kop_config) : existing?.kop_config ?? normalizeKopConfig(null),
        app_theme: normalizeAppTheme(body.app_theme ?? existing?.app_theme)
      };
      const [updated] = await db.insert(appSettings).values({
        id: uid,
        userId: uid,
        ...nextValues,
        createdAt: now,
        updatedAt: now
      }).onConflictDoUpdate({
        target: appSettings.id,
        set: {
          ...nextValues,
          updatedAt: now
        }
      }).returning();
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating app settings:", error);
      next(new Error("Gagal menyimpan pengaturan aplikasi.", { cause: error }));
    }
  });
  router.get("/madrasah", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(madrasah).where(eq(madrasah.userId, uid)).orderBy(desc(madrasah.createdAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing madrasah:", error);
      next(new Error("Gagal memuat data madrasah.", { cause: error }));
    }
  });
  router.post("/madrasah", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(madrasah).values({
        userId: uid,
        nama_madrasah: safeStr(body.nama_madrasah, 150),
        nsm: safeNullableStr(body.nsm, 30),
        npsn: safeNullableStr(body.npsn, 30),
        alamat: safeNullableStr(body.alamat, 300),
        desa_kelurahan: safeNullableStr(body.desa_kelurahan, 100),
        kecamatan: safeNullableStr(body.kecamatan, 100),
        kabupaten_kota: safeNullableStr(body.kabupaten_kota, 100),
        provinsi: safeNullableStr(body.provinsi, 100),
        kode_pos: safeNullableStr(body.kode_pos, 15),
        telepon: safeNullableStr(body.telepon, 30),
        email: safeNullableStr(body.email, 150),
        logo_url: sanitizeLogoUrl(body.logo_url),
        logo_kanan_url: sanitizeLogoUrl(body.logo_kanan_url),
        nama_kepala_madrasah: safeNullableStr(body.nama_kepala_madrasah, 150),
        nip_kepala_madrasah: safeNullableStr(body.nip_kepala_madrasah, 40),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating madrasah:", error);
      next(new Error("Gagal menyimpan data madrasah.", { cause: error }));
    }
  });
  router.put("/madrasah/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(madrasah).set({
        nama_madrasah: safeStr(body.nama_madrasah, 150),
        nsm: safeNullableStr(body.nsm, 30),
        npsn: safeNullableStr(body.npsn, 30),
        alamat: safeNullableStr(body.alamat, 300),
        desa_kelurahan: safeNullableStr(body.desa_kelurahan, 100),
        kecamatan: safeNullableStr(body.kecamatan, 100),
        kabupaten_kota: safeNullableStr(body.kabupaten_kota, 100),
        provinsi: safeNullableStr(body.provinsi, 100),
        kode_pos: safeNullableStr(body.kode_pos, 15),
        telepon: safeNullableStr(body.telepon, 30),
        email: safeNullableStr(body.email, 150),
        logo_url: sanitizeLogoUrl(body.logo_url),
        logo_kanan_url: sanitizeLogoUrl(body.logo_kanan_url),
        nama_kepala_madrasah: safeNullableStr(body.nama_kepala_madrasah, 150),
        nip_kepala_madrasah: safeNullableStr(body.nip_kepala_madrasah, 40),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(madrasah.id, id), eq(madrasah.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data madrasah tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating madrasah:", error);
      next(new Error("Gagal memperbarui data madrasah.", { cause: error }));
    }
  });
  router.delete("/madrasah/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(madrasah).where(and(eq(madrasah.id, id), eq(madrasah.userId, uid))).returning({ id: madrasah.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data madrasah tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting madrasah:", error);
      next(new Error("Gagal menghapus data madrasah.", { cause: error }));
    }
  });
  router.get("/teachers", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(teachers).where(eq(teachers.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return a.nama_lengkap.localeCompare(b.nama_lengkap, "id");
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing teachers:", error);
      next(new Error("Gagal memuat data guru.", { cause: error }));
    }
  });
  router.post("/teachers", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const isPrimary = Boolean(body.is_primary);
      const now = /* @__PURE__ */ new Date();
      const created = await db.transaction(async (tx) => {
        if (isPrimary) {
          await tx.update(teachers).set({ is_primary: false, updatedAt: now }).where(and(eq(teachers.userId, uid), eq(teachers.is_primary, true)));
        }
        const [inserted] = await tx.insert(teachers).values({
          userId: uid,
          madrasah_id: safeOptId(body.madrasah_id),
          nama_lengkap: safeStr(body.nama_lengkap, 150),
          nip: safeNullableStr(body.nip, 40),
          nuptk: safeNullableStr(body.nuptk, 40),
          jabatan: safeReqStr(body.jabatan, "Guru Kelas", 1, 100),
          pangkat_golongan: safeNullableStr(body.pangkat_golongan, 60),
          status_kepegawaian: safeReqStr(body.status_kepegawaian, "PNS", 1, 60),
          telepon: safeNullableStr(body.telepon, 30),
          email: safeNullableStr(body.email, 150),
          is_primary: isPrimary,
          createdAt: now,
          updatedAt: now
        }).returning();
        return inserted;
      });
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating teacher:", error);
      next(new Error("Gagal menyimpan data guru.", { cause: error }));
    }
  });
  router.put("/teachers/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const isPrimary = Boolean(body.is_primary);
      const now = /* @__PURE__ */ new Date();
      const updated = await db.transaction(async (tx) => {
        if (isPrimary) {
          await tx.update(teachers).set({ is_primary: false, updatedAt: now }).where(and(eq(teachers.userId, uid), ne(teachers.id, id), eq(teachers.is_primary, true)));
        }
        const [row] = await tx.update(teachers).set({
          madrasah_id: safeOptId(body.madrasah_id),
          nama_lengkap: safeStr(body.nama_lengkap, 150),
          nip: safeNullableStr(body.nip, 40),
          nuptk: safeNullableStr(body.nuptk, 40),
          jabatan: safeReqStr(body.jabatan, "Guru Kelas", 1, 100),
          pangkat_golongan: safeNullableStr(body.pangkat_golongan, 60),
          status_kepegawaian: safeReqStr(body.status_kepegawaian, "PNS", 1, 60),
          telepon: safeNullableStr(body.telepon, 30),
          email: safeNullableStr(body.email, 150),
          is_primary: isPrimary,
          updatedAt: now
        }).where(and(eq(teachers.id, id), eq(teachers.userId, uid))).returning();
        return row;
      });
      if (!updated) {
        res.status(404).json({ error: "Data guru tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating teacher:", error);
      next(new Error("Gagal memperbarui data guru.", { cause: error }));
    }
  });
  router.delete("/teachers/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(teachers).where(and(eq(teachers.id, id), eq(teachers.userId, uid))).returning({ id: teachers.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data guru tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting teacher:", error);
      next(new Error("Gagal menghapus data guru.", { cause: error }));
    }
  });
  router.get("/academic-years", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(academicYears).where(eq(academicYears.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return b.tahun_pelajaran.localeCompare(a.tahun_pelajaran);
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing academic years:", error);
      next(new Error("Gagal memuat tahun pelajaran.", { cause: error }));
    }
  });
  router.post("/academic-years", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const isActive = Boolean(body.is_active);
      const now = /* @__PURE__ */ new Date();
      const created = await db.transaction(async (tx) => {
        if (isActive) {
          await tx.update(academicYears).set({ is_active: false, updatedAt: now }).where(and(eq(academicYears.userId, uid), eq(academicYears.is_active, true)));
        }
        const [inserted] = await tx.insert(academicYears).values({
          userId: uid,
          tahun_pelajaran: safeStr(body.tahun_pelajaran, 20),
          semester: safeReqSemester(body.semester, "Ganjil"),
          is_active: isActive,
          tanggal_mulai: safeNullableStr(body.tanggal_mulai, 20),
          tanggal_selesai: safeNullableStr(body.tanggal_selesai, 20),
          createdAt: now,
          updatedAt: now
        }).returning();
        return inserted;
      });
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating academic year:", error);
      next(new Error("Gagal menyimpan tahun pelajaran.", { cause: error }));
    }
  });
  router.put("/academic-years/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const isActive = body.is_active === true;
      const now = /* @__PURE__ */ new Date();
      const updated = await db.transaction(async (tx) => {
        if (isActive) {
          await tx.update(academicYears).set({ is_active: false, updatedAt: now }).where(
            and(
              eq(academicYears.userId, uid),
              ne(academicYears.id, id),
              eq(academicYears.is_active, true)
            )
          );
        }
        const updateSet = { updatedAt: now };
        if (body.tahun_pelajaran !== void 0) {
          updateSet.tahun_pelajaran = safeStr(body.tahun_pelajaran, 20);
        }
        if (body.semester !== void 0) {
          updateSet.semester = safeReqSemester(body.semester, "Ganjil");
        }
        if (body.is_active !== void 0) {
          updateSet.is_active = Boolean(body.is_active);
        }
        if (body.tanggal_mulai !== void 0) {
          updateSet.tanggal_mulai = safeNullableStr(body.tanggal_mulai, 20);
        }
        if (body.tanggal_selesai !== void 0) {
          updateSet.tanggal_selesai = safeNullableStr(body.tanggal_selesai, 20);
        }
        const [row] = await tx.update(academicYears).set(updateSet).where(and(eq(academicYears.id, id), eq(academicYears.userId, uid))).returning();
        return row;
      });
      if (!updated) {
        res.status(404).json({ error: "Tahun pelajaran tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating academic year:", error);
      next(new Error("Gagal memperbarui tahun pelajaran.", { cause: error }));
    }
  });
  router.delete("/academic-years/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(academicYears).where(and(eq(academicYears.id, id), eq(academicYears.userId, uid))).returning({ id: academicYears.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Tahun pelajaran tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting academic year:", error);
      next(new Error("Gagal menghapus tahun pelajaran.", { cause: error }));
    }
  });
  router.get("/classes", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(classes).where(eq(classes.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        if (a.tingkat !== b.tingkat) return a.tingkat - b.tingkat;
        return a.nama_rombel.localeCompare(b.nama_rombel, "id");
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing classes:", error);
      next(new Error("Gagal memuat data kelas.", { cause: error }));
    }
  });
  router.post("/classes", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(classes).values({
        userId: uid,
        academic_year_id: safeOptId(body.academic_year_id),
        tingkat: safeInt(body.tingkat, 1, 1, 6),
        fase: safeReqFase(body.fase, "A"),
        nama_rombel: safeStr(body.nama_rombel, 30),
        jumlah_siswa: safeInt(body.jumlah_siswa, 0, 0, 200),
        wali_kelas_id: safeOptId(body.wali_kelas_id),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating class:", error);
      next(new Error("Gagal menyimpan data kelas.", { cause: error }));
    }
  });
  router.put("/classes/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(classes).set({
        academic_year_id: safeOptId(body.academic_year_id),
        tingkat: safeInt(body.tingkat, 1, 1, 6),
        fase: safeReqFase(body.fase, "A"),
        nama_rombel: safeStr(body.nama_rombel, 30),
        jumlah_siswa: safeInt(body.jumlah_siswa, 0, 0, 200),
        wali_kelas_id: safeOptId(body.wali_kelas_id),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(classes.id, id), eq(classes.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data kelas tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating class:", error);
      next(new Error("Gagal memperbarui data kelas.", { cause: error }));
    }
  });
  router.delete("/classes/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(classes).where(and(eq(classes.id, id), eq(classes.userId, uid))).returning({ id: classes.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data kelas tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting class:", error);
      next(new Error("Gagal menghapus data kelas.", { cause: error }));
    }
  });
  function sanitizeFaceDescriptor(val) {
    if (!Array.isArray(val) || val.length !== 128) return null;
    const cleaned = [];
    for (const num of val) {
      if (typeof num !== "number" || !Number.isFinite(num) || Math.abs(num) > 10) {
        return null;
      }
      cleaned.push(Math.round(num * 1e6) / 1e6);
    }
    return cleaned;
  }
  function sanitizeStudentRow(body) {
    const jk = body.jenis_kelamin === "P" || typeof body.jenis_kelamin === "string" && body.jenis_kelamin.trim().toUpperCase().startsWith("P") ? "P" : "L";
    const st = body.status_siswa === "Aktif" || body.status_siswa === "Pindah" || body.status_siswa === "Lulus" || body.status_siswa === "Nonaktif" ? body.status_siswa : "Aktif";
    return {
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      nis: safeNullableStr(body.nis, 30),
      nisn: safeNullableStr(body.nisn, 30),
      nama_lengkap: safeReqStr(body.nama_lengkap, "Siswa MI", 2, 150),
      jenis_kelamin: jk,
      tempat_lahir: safeNullableStr(body.tempat_lahir, 100),
      tanggal_lahir: safeNullableStr(body.tanggal_lahir, 20),
      nama_orang_tua: safeNullableStr(body.nama_orang_tua, 150),
      telepon_orang_tua: safeNullableStr(body.telepon_orang_tua, 30),
      alamat: safeNullableStr(body.alamat, 300),
      status_siswa: st,
      catatan: safeNullableStr(body.catatan, 500),
      ...body.barcode_code !== void 0 ? { barcode_code: safeNullableStr(body.barcode_code, 80) } : {}
    };
  }
  router.get("/students", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(students).where(eq(students.userId, uid));
      const sorted = serializeRows(rows).sort(
        (a, b) => a.nama_lengkap.localeCompare(b.nama_lengkap, "id")
      );
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing students:", error);
      next(new Error("Gagal memuat daftar siswa.", { cause: error }));
    }
  });
  router.post("/students", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(students).values({
        userId: uid,
        ...sanitizeStudentRow(body),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating student:", error);
      next(new Error("Gagal menyimpan data siswa.", { cause: error }));
    }
  });
  router.post("/students/bulk", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rowsInput = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rowsInput.length === 0) {
        res.json({ imported: 0 });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const values = rowsInput.slice(0, 500).map((r) => ({
        userId: uid,
        ...sanitizeStudentRow(stripProtectedKeys(r)),
        createdAt: now,
        updatedAt: now
      }));
      await db.insert(students).values(values);
      res.status(201).json({ imported: values.length });
    } catch (error) {
      console.error("Error bulk importing students:", error);
      next(new Error("Gagal mengimpor data siswa.", { cause: error }));
    }
  });
  router.put("/students/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(students).set({
        ...sanitizeStudentRow(body),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(students.id, id), eq(students.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data siswa tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating student:", error);
      next(new Error("Gagal memperbarui data siswa.", { cause: error }));
    }
  });
  router.patch("/students/:id/biometric", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const updateSet = { updatedAt: /* @__PURE__ */ new Date() };
      if (body.barcode_code !== void 0) {
        updateSet.barcode_code = safeNullableStr(body.barcode_code, 80);
      }
      if (body.face_descriptor !== void 0) {
        if (body.face_descriptor === null) {
          updateSet.face_descriptor = null;
          updateSet.face_enrolled_at = null;
        } else {
          const cleanVec = sanitizeFaceDescriptor(body.face_descriptor);
          if (!cleanVec) {
            res.status(400).json({ error: "Vektor fitur wajah tidak valid (harus 128 dimensi numerik)." });
            return;
          }
          updateSet.face_descriptor = cleanVec;
          updateSet.face_enrolled_at = safeNullableStr(body.face_enrolled_at, 40) ?? (/* @__PURE__ */ new Date()).toISOString();
        }
      }
      const [updated] = await db.update(students).set(updateSet).where(and(eq(students.id, id), eq(students.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data siswa tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating student biometric:", error);
      next(new Error("Gagal menyimpan data wajah / barcode siswa.", { cause: error }));
    }
  });
  router.delete("/students/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(students).where(and(eq(students.id, id), eq(students.userId, uid))).returning({ id: students.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data siswa tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting student:", error);
      next(new Error("Gagal menghapus data siswa.", { cause: error }));
    }
  });
  router.get("/subjects", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(subjects).where(eq(subjects.userId, uid));
      const sorted = serializeRows(rows).sort((a, b) => {
        const grp = a.kelompok.localeCompare(b.kelompok, "id");
        if (grp !== 0) return grp;
        return a.nama_mapel.localeCompare(b.nama_mapel, "id");
      });
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing subjects:", error);
      next(new Error("Gagal memuat mata pelajaran.", { cause: error }));
    }
  });
  router.post("/subjects", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(subjects).values({
        userId: uid,
        kode_mapel: safeNullableStr(body.kode_mapel, 20),
        nama_mapel: safeStr(body.nama_mapel, 120),
        kelompok: safeReqStr(body.kelompok, "Umum", 1, 60),
        is_default: Boolean(body.is_default),
        kkm: body.kkm !== null && body.kkm !== void 0 ? safeInt(body.kkm, 75, 0, 100) : null,
        deskripsi: safeNullableStr(body.deskripsi, 400),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating subject:", error);
      next(new Error("Gagal menyimpan mata pelajaran.", { cause: error }));
    }
  });
  router.post("/subjects/seed", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const presets = Array.isArray(req.body?.presets) ? req.body.presets : [];
      if (presets.length === 0) {
        res.json({ inserted: 0 });
        return;
      }
      const existing = await db.select().from(subjects).where(eq(subjects.userId, uid));
      const existingNames = new Set(existing.map((item) => item.nama_mapel.trim().toLowerCase()));
      const missing = presets.filter(
        (p) => typeof p?.nama_mapel === "string" && !existingNames.has(p.nama_mapel.trim().toLowerCase())
      );
      if (missing.length === 0) {
        res.json({ inserted: 0 });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      await db.insert(subjects).values(
        missing.slice(0, 50).map((p) => ({
          userId: uid,
          kode_mapel: safeNullableStr(p.kode_mapel, 20),
          nama_mapel: safeStr(p.nama_mapel, 120),
          kelompok: safeReqStr(p.kelompok, "Umum", 1, 60),
          is_default: true,
          kkm: p.kkm !== null && p.kkm !== void 0 ? safeInt(p.kkm, 75, 0, 100) : null,
          deskripsi: safeNullableStr(p.deskripsi, 400),
          createdAt: now,
          updatedAt: now
        }))
      );
      res.status(201).json({ inserted: missing.length });
    } catch (error) {
      console.error("Error seeding subjects:", error);
      next(new Error("Gagal menambahkan mata pelajaran default MI.", { cause: error }));
    }
  });
  router.put("/subjects/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(subjects).set({
        kode_mapel: safeNullableStr(body.kode_mapel, 20),
        nama_mapel: safeStr(body.nama_mapel, 120),
        kelompok: safeReqStr(body.kelompok, "Umum", 1, 60),
        is_default: Boolean(body.is_default),
        kkm: body.kkm !== null && body.kkm !== void 0 ? safeInt(body.kkm, 75, 0, 100) : null,
        deskripsi: safeNullableStr(body.deskripsi, 400),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(subjects.id, id), eq(subjects.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Mata pelajaran tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating subject:", error);
      next(new Error("Gagal memperbarui mata pelajaran.", { cause: error }));
    }
  });
  router.delete("/subjects/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(subjects).where(and(eq(subjects.id, id), eq(subjects.userId, uid))).returning({ id: subjects.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Mata pelajaran tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting subject:", error);
      next(new Error("Gagal menghapus mata pelajaran.", { cause: error }));
    }
  });
  router.get("/learning-contexts", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(learningContexts).where(eq(learningContexts.userId, uid)).orderBy(desc(learningContexts.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing learning contexts:", error);
      next(new Error("Gagal memuat konteks pembelajaran.", { cause: error }));
    }
  });
  router.post("/learning-contexts", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(learningContexts).values({
        userId: uid,
        nama_konteks: safeNullableStr(body.nama_konteks, 150),
        madrasah_id: safeOptId(body.madrasah_id),
        academic_year_id: safeOptId(body.academic_year_id),
        semester: safeSemester(body.semester),
        class_id: safeOptId(body.class_id),
        subject_id: safeOptId(body.subject_id),
        teacher_id: safeOptId(body.teacher_id),
        fase: safeReqFase(body.fase, "B"),
        materi_pokok: safeNullableStr(body.materi_pokok, 300),
        alokasi_waktu_jp: body.alokasi_waktu_jp !== null && body.alokasi_waktu_jp !== void 0 ? safeInt(body.alokasi_waktu_jp, 2, 0, 500) : null,
        jumlah_pertemuan: body.jumlah_pertemuan !== null && body.jumlah_pertemuan !== void 0 ? safeInt(body.jumlah_pertemuan, 1, 0, 100) : null,
        karakteristik_siswa: safeNullableStr(body.karakteristik_siswa, 1500),
        kurikulum: safeNullableStr(body.kurikulum, 200),
        referensi_cp: safeNullableStr(body.referensi_cp, 3e3),
        tujuan_pembelajaran: safeNullableStr(body.tujuan_pembelajaran, 3e3),
        model_pembelajaran: safeNullableStr(body.model_pembelajaran, 200),
        metode_pembelajaran: safeNullableStr(body.metode_pembelajaran, 300),
        catatan_kurikulum: safeNullableStr(body.catatan_kurikulum, 1500),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating learning context:", error);
      next(new Error("Gagal menyimpan konteks pembelajaran.", { cause: error }));
    }
  });
  router.put("/learning-contexts/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(learningContexts).set({
        nama_konteks: safeNullableStr(body.nama_konteks, 150),
        madrasah_id: safeOptId(body.madrasah_id),
        academic_year_id: safeOptId(body.academic_year_id),
        semester: safeSemester(body.semester),
        class_id: safeOptId(body.class_id),
        subject_id: safeOptId(body.subject_id),
        teacher_id: safeOptId(body.teacher_id),
        fase: safeReqFase(body.fase, "B"),
        materi_pokok: safeNullableStr(body.materi_pokok, 300),
        alokasi_waktu_jp: body.alokasi_waktu_jp !== null && body.alokasi_waktu_jp !== void 0 ? safeInt(body.alokasi_waktu_jp, 2, 0, 500) : null,
        jumlah_pertemuan: body.jumlah_pertemuan !== null && body.jumlah_pertemuan !== void 0 ? safeInt(body.jumlah_pertemuan, 1, 0, 100) : null,
        karakteristik_siswa: safeNullableStr(body.karakteristik_siswa, 1500),
        kurikulum: safeNullableStr(body.kurikulum, 200),
        referensi_cp: safeNullableStr(body.referensi_cp, 3e3),
        tujuan_pembelajaran: safeNullableStr(body.tujuan_pembelajaran, 3e3),
        model_pembelajaran: safeNullableStr(body.model_pembelajaran, 200),
        metode_pembelajaran: safeNullableStr(body.metode_pembelajaran, 300),
        catatan_kurikulum: safeNullableStr(body.catatan_kurikulum, 1500),
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(learningContexts.id, id), eq(learningContexts.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Konteks pembelajaran tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating learning context:", error);
      next(new Error("Gagal memperbarui konteks pembelajaran.", { cause: error }));
    }
  });
  router.delete("/learning-contexts/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(learningContexts).where(and(eq(learningContexts.id, id), eq(learningContexts.userId, uid))).returning({ id: learningContexts.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Konteks pembelajaran tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting learning context:", error);
      next(new Error("Gagal menghapus konteks pembelajaran.", { cause: error }));
    }
  });
  router.get("/documents", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(documents).where(eq(documents.userId, uid)).orderBy(desc(documents.updatedAt));
      res.json({
        data: rows.map((r) => ({
          ...serializeRow(r),
          content_blocks: deserializeBlocksFromFirestore(r.content_blocks)
        }))
      });
    } catch (error) {
      console.error("Error listing documents:", error);
      next(new Error("Gagal memuat daftar dokumen.", { cause: error }));
    }
  });
  router.get("/documents/:id/versions", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const documentId = getParam(req.params.id);
      const rows = await db.select().from(documentVersions).where(
        and(
          eq(documentVersions.document_id, documentId),
          eq(documentVersions.userId, uid)
        )
      ).orderBy(desc(documentVersions.version_number));
      res.json({
        data: rows.map((r) => ({
          ...serializeRow(r),
          snapshot_blocks: deserializeBlocksFromFirestore(r.snapshot_blocks)
        }))
      });
    } catch (error) {
      console.error("Error listing document versions:", error);
      next(new Error("Gagal memuat riwayat versi dokumen.", { cause: error }));
    }
  });
  router.post("/documents", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const safeStatus = safeDocStatus(body.status, "Draft");
      const safeJudul = safeReqStr(body.judul, "Dokumen Perangkat Ajar", 3, 200);
      const blocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
      const now = /* @__PURE__ */ new Date();
      const created = await db.transaction(async (tx) => {
        const [docRow] = await tx.insert(documents).values({
          userId: uid,
          madrasah_id: safeOptId(body.madrasah_id),
          teacher_id: safeOptId(body.teacher_id),
          academic_year_id: safeOptId(body.academic_year_id),
          class_id: safeOptId(body.class_id),
          subject_id: safeOptId(body.subject_id),
          learning_context_id: safeOptId(body.learning_context_id),
          judul: safeJudul,
          jenis_dokumen: safeReqStr(body.jenis_dokumen, "Modul Ajar", 2, 60),
          semester: safeSemester(body.semester),
          fase: safeFase(body.fase),
          status: safeStatus,
          ringkasan: safeNullableStr(body.ringkasan, 1e3),
          file_url: safeNullableStr(body.file_url, 500),
          folder_name: safeNullableStr(body.folder_name, 100),
          template_style: safeTemplateStyle(body.template_style),
          content_blocks: blocks,
          linked_source_collection: safeNullableStr(body.linked_source_collection, 60),
          linked_source_id: safeOptId(body.linked_source_id),
          tags: safeTagsList(body.tags),
          version_number: 1,
          is_archived: body.is_archived !== void 0 ? Boolean(body.is_archived) : safeStatus === "Arsip",
          createdAt: now,
          updatedAt: now
        }).returning();
        await tx.insert(documentVersions).values({
          userId: uid,
          document_id: docRow.id,
          version_number: 1,
          judul: safeJudul,
          catatan_perubahan: "Versi awal dokumen dibuat.",
          snapshot_blocks: blocks,
          createdAt: now,
          updatedAt: now
        });
        return docRow;
      });
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating document:", error);
      next(new Error("Gagal membuat dokumen baru.", { cause: error }));
    }
  });
  router.put("/documents/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const updateSet = { updatedAt: /* @__PURE__ */ new Date() };
      if (body.madrasah_id !== void 0) updateSet.madrasah_id = safeOptId(body.madrasah_id);
      if (body.teacher_id !== void 0) updateSet.teacher_id = safeOptId(body.teacher_id);
      if (body.academic_year_id !== void 0) updateSet.academic_year_id = safeOptId(body.academic_year_id);
      if (body.class_id !== void 0) updateSet.class_id = safeOptId(body.class_id);
      if (body.subject_id !== void 0) updateSet.subject_id = safeOptId(body.subject_id);
      if (body.learning_context_id !== void 0) updateSet.learning_context_id = safeOptId(body.learning_context_id);
      if (body.judul !== void 0) updateSet.judul = safeReqStr(body.judul, "Dokumen Perangkat Ajar", 3, 200);
      if (body.jenis_dokumen !== void 0) updateSet.jenis_dokumen = safeReqStr(body.jenis_dokumen, "Modul Ajar", 2, 60);
      if (body.semester !== void 0) updateSet.semester = safeSemester(body.semester);
      if (body.fase !== void 0) updateSet.fase = safeFase(body.fase);
      if (body.status !== void 0) updateSet.status = safeDocStatus(body.status);
      if (body.ringkasan !== void 0) updateSet.ringkasan = safeNullableStr(body.ringkasan, 1e3);
      if (body.file_url !== void 0) updateSet.file_url = safeNullableStr(body.file_url, 500);
      if (body.folder_name !== void 0) updateSet.folder_name = safeNullableStr(body.folder_name, 100);
      if (body.template_style !== void 0) updateSet.template_style = safeTemplateStyle(body.template_style);
      if (body.content_blocks !== void 0) {
        updateSet.content_blocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
      }
      if (body.linked_source_collection !== void 0) {
        updateSet.linked_source_collection = safeNullableStr(body.linked_source_collection, 60);
      }
      if (body.linked_source_id !== void 0) updateSet.linked_source_id = safeOptId(body.linked_source_id);
      if (body.tags !== void 0) updateSet.tags = safeTagsList(body.tags);
      if (body.is_archived !== void 0) {
        updateSet.is_archived = Boolean(body.is_archived);
      } else if (body.status !== void 0) {
        updateSet.is_archived = safeDocStatus(body.status) === "Arsip";
      }
      const [updated] = await db.update(documents).set(updateSet).where(and(eq(documents.id, id), eq(documents.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Dokumen tidak ditemukan." });
        return;
      }
      res.json({
        data: {
          ...serializeRow(updated),
          content_blocks: deserializeBlocksFromFirestore(updated.content_blocks)
        }
      });
    } catch (error) {
      console.error("Error updating document:", error);
      next(new Error("Gagal memperbarui dokumen.", { cause: error }));
    }
  });
  router.post(
    "/documents/:id/editor-content",
    async (req, res, next) => {
      try {
        const uid = requireUid(req);
        const id = getParam(req.params.id);
        const body = stripProtectedKeys(req.body);
        const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.content_blocks));
        const safeJudul = safeReqStr(body.judul, "Dokumen Perangkat Ajar", 3, 200);
        const safeStatus = safeDocStatus(body.status);
        const safeStyle = safeReqTemplateStyle(body.template_style, "Madrasah");
        const createSnapshot = Boolean(body.createVersionSnapshot);
        const currentVer = safeInt(body.currentVersionNumber, 1, 1, 1e3);
        const nextVersion = createSnapshot ? Math.min(currentVer + 1, 1e3) : currentVer;
        const summary = blocksToPlainSummary(cleanBlocks);
        const now = /* @__PURE__ */ new Date();
        const updated = await db.transaction(async (tx) => {
          const [docRow] = await tx.update(documents).set({
            judul: safeJudul,
            status: safeStatus,
            folder_name: safeNullableStr(body.folder_name, 100),
            template_style: safeStyle,
            content_blocks: cleanBlocks,
            ringkasan: summary ? summary.slice(0, 1e3) : null,
            version_number: nextVersion,
            is_archived: safeStatus === "Arsip",
            updatedAt: now
          }).where(and(eq(documents.id, id), eq(documents.userId, uid))).returning();
          if (!docRow) return null;
          if (createSnapshot) {
            await tx.insert(documentVersions).values({
              userId: uid,
              document_id: id,
              version_number: nextVersion,
              judul: safeJudul,
              catatan_perubahan: safeNullableStr(
                body.catatanPerubahan || "Disimpan secara manual melalui Editor Dokumen SIPENA-MISP.",
                500
              ),
              snapshot_blocks: cleanBlocks,
              createdAt: now,
              updatedAt: now
            });
          }
          return docRow;
        });
        if (!updated) {
          res.status(404).json({ error: "Dokumen tidak ditemukan." });
          return;
        }
        res.json({
          data: {
            ...serializeRow(updated),
            content_blocks: deserializeBlocksFromFirestore(updated.content_blocks)
          }
        });
      } catch (error) {
        console.error("Error saving editor content:", error);
        next(new Error("Gagal menyimpan isi editor dokumen.", { cause: error }));
      }
    }
  );
  router.delete("/documents/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(documents).where(and(eq(documents.id, id), eq(documents.userId, uid))).returning({ id: documents.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Dokumen tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting document:", error);
      next(new Error("Gagal menghapus dokumen.", { cause: error }));
    }
  });
  router.post("/archive/sync", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const meta = body.meta && typeof body.meta === "object" ? body.meta : {};
      const safeJenis = safeReqStr(body.jenisDokumen, "Modul Ajar", 2, 60);
      const safeJudul = safeReqStr(body.judul, `Dokumen ${safeJenis}`, 3, 200);
      const status = safeDocStatus(meta.status, "Draft");
      const safeVer = safeInt(body.versionNumber, 1, 1, 1e3);
      const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(body.contentBlocks));
      const safeExistingDocId = safeOptId(body.existingDocumentId);
      const safeLinkedCol = safeNullableStr(body.linkedSourceCollection, 60);
      const safeLinkedId = safeOptId(body.linkedSourceId);
      const safeTags = safeTagsList([safeJenis.toLowerCase()]);
      const now = /* @__PURE__ */ new Date();
      const documentId = await db.transaction(async (tx) => {
        if (safeExistingDocId) {
          const [existing] = await tx.select().from(documents).where(and(eq(documents.id, safeExistingDocId), eq(documents.userId, uid))).limit(1);
          if (existing) {
            const blocksToSave = cleanBlocks.length > 0 ? cleanBlocks : sanitizeDocumentBlocks(deserializeBlocksFromFirestore(existing.content_blocks));
            await tx.update(documents).set({
              madrasah_id: safeOptId(meta.madrasah_id),
              teacher_id: safeOptId(meta.teacher_id),
              academic_year_id: safeOptId(meta.academic_year_id),
              class_id: safeOptId(meta.class_id),
              subject_id: safeOptId(meta.subject_id),
              learning_context_id: safeOptId(meta.learning_context_id),
              judul: safeJudul,
              jenis_dokumen: safeJenis,
              semester: safeSemester(meta.semester),
              fase: safeFase(meta.fase),
              status,
              ringkasan: safeNullableStr(meta.ringkasan, 1e3),
              content_blocks: blocksToSave,
              linked_source_collection: safeLinkedCol ?? existing.linked_source_collection,
              linked_source_id: safeLinkedId ?? existing.linked_source_id,
              tags: safeTags,
              version_number: safeVer,
              is_archived: status === "Arsip",
              updatedAt: now
            }).where(and(eq(documents.id, safeExistingDocId), eq(documents.userId, uid)));
            await tx.insert(documentVersions).values({
              userId: uid,
              document_id: safeExistingDocId,
              version_number: safeVer,
              judul: safeJudul,
              catatan_perubahan: safeNullableStr(
                body.changeNote || "Pembaruan perangkat ajar dari generator AI.",
                500
              ),
              snapshot_blocks: blocksToSave,
              createdAt: now,
              updatedAt: now
            });
            return safeExistingDocId;
          }
        }
        const [docRow] = await tx.insert(documents).values({
          userId: uid,
          madrasah_id: safeOptId(meta.madrasah_id),
          teacher_id: safeOptId(meta.teacher_id),
          academic_year_id: safeOptId(meta.academic_year_id),
          class_id: safeOptId(meta.class_id),
          subject_id: safeOptId(meta.subject_id),
          learning_context_id: safeOptId(meta.learning_context_id),
          judul: safeJudul,
          jenis_dokumen: safeJenis,
          semester: safeSemester(meta.semester),
          fase: safeFase(meta.fase),
          status,
          ringkasan: safeNullableStr(meta.ringkasan, 1e3),
          file_url: null,
          folder_name: null,
          template_style: "Madrasah",
          content_blocks: cleanBlocks,
          linked_source_collection: safeLinkedCol,
          linked_source_id: safeLinkedId,
          tags: safeTags,
          version_number: 1,
          is_archived: status === "Arsip",
          createdAt: now,
          updatedAt: now
        }).returning();
        await tx.insert(documentVersions).values({
          userId: uid,
          document_id: docRow.id,
          version_number: 1,
          judul: safeJudul,
          catatan_perubahan: safeNullableStr(
            body.changeNote || "Dokumen dibuat melalui generator SIPENA-MISP.",
            500
          ),
          snapshot_blocks: cleanBlocks,
          createdAt: now,
          updatedAt: now
        });
        return docRow.id;
      });
      res.json({ documentId });
    } catch (error) {
      console.error("Error syncing archive document:", error);
      next(new Error("Gagal menyinkronkan dokumen ke arsip.", { cause: error }));
    }
  });
  router.get("/relationships", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(documentRelationships).where(eq(documentRelationships.userId, uid)).orderBy(desc(documentRelationships.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing relationships:", error);
      next(new Error("Gagal memuat relasi dokumen.", { cause: error }));
    }
  });
  router.post("/relationships", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const safeSourceId = safeOptId(body.sourceId);
      const safeTargetId = safeOptId(body.targetId);
      if (!safeSourceId || !safeTargetId) {
        res.json({ ok: true });
        return;
      }
      const targetCollection = safeReqStr(body.targetCollection, "documents", 2, 60);
      const now = /* @__PURE__ */ new Date();
      const nowIso = now.toISOString().slice(0, 50);
      const [existing] = await db.select().from(documentRelationships).where(
        and(
          eq(documentRelationships.userId, uid),
          eq(documentRelationships.source_id, safeSourceId),
          eq(documentRelationships.target_id, safeTargetId),
          eq(documentRelationships.target_collection, targetCollection)
        )
      ).limit(1);
      if (existing) {
        await db.update(documentRelationships).set({
          source_title: safeNullableStr(body.sourceTitle, 200),
          source_updated_at: safeNullableStr(body.sourceUpdatedAt, 50),
          target_title: safeNullableStr(body.targetTitle, 200),
          synced_at: nowIso,
          updatedAt: now
        }).where(eq(documentRelationships.id, existing.id));
      } else {
        await db.insert(documentRelationships).values({
          userId: uid,
          source_collection: safeReqStr(body.sourceCollection, "documents", 2, 60),
          source_id: safeSourceId,
          source_title: safeNullableStr(body.sourceTitle, 200),
          source_type: safeReqStr(body.sourceType, "Dokumen", 1, 60),
          source_updated_at: safeNullableStr(body.sourceUpdatedAt, 50),
          target_collection: targetCollection,
          target_id: safeTargetId,
          target_title: safeNullableStr(body.targetTitle, 200),
          target_type: safeReqStr(body.targetType, "Dokumen", 1, 60),
          synced_at: nowIso,
          createdAt: now,
          updatedAt: now
        });
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error recording document relationship:", error);
      next(new Error("Gagal menyimpan relasi dokumen.", { cause: error }));
    }
  });
  router.get("/upstream-status", async (req, res) => {
    try {
      const uid = requireUid(req);
      const sourceCollection = getParam(req.query.sourceCollection);
      const sourceId = getParam(req.query.sourceId);
      const recorded = getParam(req.query.recordedSourceUpdatedAt);
      const sourceTypeLabel = getParam(req.query.sourceTypeLabel) || "Dokumen";
      if (!sourceId || !(sourceCollection in CURRICULUM_ENTITY_MAP)) {
        res.json({ data: null });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[sourceCollection];
      const [row] = await db.select().from(table).where(and(eq(table.id, sourceId), eq(table.userId, uid))).limit(1);
      if (!row) {
        res.json({ data: null });
        return;
      }
      const latestUpdatedAt = row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt ?? "");
      const isOutdated = !recorded || new Date(latestUpdatedAt).getTime() > new Date(recorded).getTime() + 1e3;
      const title = "judul" in row && typeof row.judul === "string" ? row.judul : sourceTypeLabel;
      res.json({
        data: {
          isOutdated,
          sourceId: row.id,
          sourceCollection,
          sourceTitle: title,
          sourceType: sourceTypeLabel,
          sourceLatestUpdatedAt: latestUpdatedAt,
          recordedSourceUpdatedAt: recorded
        }
      });
    } catch {
      res.json({ data: null });
    }
  });
  router.get("/assessments/:id/questions", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const assessmentId = getParam(req.params.id);
      const rows = await db.select().from(assessmentQuestions).where(
        and(
          eq(assessmentQuestions.userId, uid),
          eq(assessmentQuestions.assessment_id, assessmentId)
        )
      );
      const sorted = serializeRows(rows).sort((a, b) => a.nomor_soal - b.nomor_soal);
      res.json({ data: sorted });
    } catch (error) {
      console.error("Error listing assessment questions:", error);
      next(new Error("Gagal memuat butir soal asesmen.", { cause: error }));
    }
  });
  router.post("/assessments/save", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const existingId = safeOptId(req.body?.existingId) ?? void 0;
      const header = stripProtectedKeys(req.body?.header);
      const questionsInput = Array.isArray(req.body?.questions) ? req.body.questions : [];
      const now = /* @__PURE__ */ new Date();
      const result = await db.transaction(async (tx) => {
        let savedHeader;
        if (existingId) {
          const [updated] = await tx.update(assessments).set({
            ...header,
            updatedAt: now
          }).where(and(eq(assessments.id, existingId), eq(assessments.userId, uid))).returning();
          if (!updated) return null;
          savedHeader = updated;
          await tx.delete(assessmentQuestions).where(
            and(
              eq(assessmentQuestions.assessment_id, existingId),
              eq(assessmentQuestions.userId, uid)
            )
          );
        } else {
          const [created] = await tx.insert(assessments).values({
            ...header,
            userId: uid,
            createdAt: now,
            updatedAt: now
          }).returning();
          savedHeader = created;
          const docId = safeOptId(header.document_id);
          if (docId) {
            await tx.update(documents).set({ linked_source_id: created.id }).where(and(eq(documents.id, docId), eq(documents.userId, uid)));
          }
        }
        let savedQuestions = [];
        if (questionsInput.length > 0) {
          savedQuestions = await tx.insert(assessmentQuestions).values(
            questionsInput.slice(0, 60).map((q, idx) => ({
              userId: uid,
              assessment_id: savedHeader.id,
              nomor_soal: safeInt(q?.nomor_soal, idx + 1, 1, 100),
              bentuk_soal: safeStr(q?.bentuk_soal, 60),
              level_kognitif: safeNullableStr(q?.level_kognitif, 40),
              indikator_soal: safeNullableStr(q?.indikator_soal, 1e3),
              tujuan_pembelajaran: safeNullableStr(q?.tujuan_pembelajaran, 1e3),
              pertanyaan: safeStr(q?.pertanyaan, 4e3),
              opsi_jawaban: Array.isArray(q?.opsi_jawaban) ? q.opsi_jawaban : [],
              pasangan_menjodohkan: Array.isArray(q?.pasangan_menjodohkan) ? q.pasangan_menjodohkan : [],
              kunci_jawaban: safeStr(q?.kunci_jawaban, 2e3),
              pembahasan: safeNullableStr(q?.pembahasan, 3e3),
              skor_maksimal: safeInt(q?.skor_maksimal, 1, 1, 100),
              createdAt: now,
              updatedAt: now
            }))
          ).returning();
        }
        return {
          assessment: serializeRow(savedHeader),
          questions: serializeRows(savedQuestions).sort((a, b) => a.nomor_soal - b.nomor_soal)
        };
      });
      if (!result) {
        res.status(404).json({ error: "Asesmen tidak ditemukan." });
        return;
      }
      res.json(result);
    } catch (error) {
      console.error("Error saving assessment:", error);
      next(new Error("Gagal menyimpan asesmen dan butir soal.", { cause: error }));
    }
  });
  router.delete("/assessments/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(assessments).where(and(eq(assessments.id, id), eq(assessments.userId, uid))).returning({ id: assessments.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Asesmen tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting assessment:", error);
      next(new Error("Gagal menghapus asesmen.", { cause: error }));
    }
  });
  router.get("/student-reports", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(studentReports).where(eq(studentReports.userId, uid)).orderBy(desc(studentReports.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing student reports:", error);
      next(new Error("Gagal memuat laporan hasil belajar.", { cause: error }));
    }
  });
  router.post("/student-reports", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      const body = stripProtectedKeys(req.body);
      delete body.upsertBySlot;
      const now = /* @__PURE__ */ new Date();
      if (upsertBySlot) {
        const existingRows = await db.select().from(studentReports).where(eq(studentReports.userId, uid));
        const targetClass = safeOptId(body.class_id);
        const targetSubject = safeOptId(body.subject_id);
        const targetSem = safeReqSemester(body.semester, "Ganjil");
        const targetYear = safeOptId(body.academic_year_id);
        const match = existingRows.find(
          (r) => (r.class_id ?? null) === targetClass && (r.subject_id ?? null) === targetSubject && r.semester === targetSem && (!targetYear || !r.academic_year_id || r.academic_year_id === targetYear)
        );
        if (match) {
          const [updated] = await db.update(studentReports).set({
            ...body,
            updatedAt: now
          }).where(and(eq(studentReports.id, match.id), eq(studentReports.userId, uid))).returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }
      const [created] = await db.insert(studentReports).values({
        ...body,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating student report:", error);
      next(new Error("Gagal menyimpan laporan hasil belajar.", { cause: error }));
    }
  });
  router.put("/student-reports/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(studentReports).set({
        ...body,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(studentReports.id, id), eq(studentReports.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Laporan hasil belajar tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating student report:", error);
      next(new Error("Gagal memperbarui laporan hasil belajar.", { cause: error }));
    }
  });
  router.delete("/student-reports/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(studentReports).where(and(eq(studentReports.id, id), eq(studentReports.userId, uid))).returning({ id: studentReports.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Laporan hasil belajar tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting student report:", error);
      next(new Error("Gagal menghapus laporan hasil belajar.", { cause: error }));
    }
  });
  function sanitizeAttendancePayload(body) {
    const rawTanggal = typeof body.tanggal === "string" ? body.tanggal.trim() : "";
    const tanggal = /^\d{4}-\d{2}-\d{2}$/.test(rawTanggal) ? rawTanggal : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const jenis_presensi = body.jenis_presensi === "Mata Pelajaran" ? "Mata Pelajaran" : "Harian";
    const rawRecords = Array.isArray(body.records) ? body.records : [];
    const records = rawRecords.slice(0, 120).map((item) => {
      const r = item && typeof item === "object" ? item : {};
      const status = r.status === "Hadir" || r.status === "Terlambat" || r.status === "Sakit" || r.status === "Izin" || r.status === "Alpa" ? r.status : "Hadir";
      const jk = r.jenis_kelamin === "P" || typeof r.jenis_kelamin === "string" && r.jenis_kelamin.trim().toUpperCase().startsWith("P") ? "P" : "L";
      const metodeRaw = r.metode_absensi;
      const metode_absensi = metodeRaw === "Wajah" || metodeRaw === "Barcode" || metodeRaw === "Impor" || metodeRaw === "Manual" ? metodeRaw : void 0;
      return {
        student_id: safeOptId(r.student_id),
        nis: safeStr(r.nis, 30),
        nisn: safeStr(r.nisn, 30),
        nama_siswa: safeReqStr(r.nama_siswa, "Siswa MI", 1, 150),
        jenis_kelamin: jk,
        status,
        waktu_masuk: safeStr(r.waktu_masuk, 16),
        keterangan: safeStr(r.keterangan, 300),
        ...metode_absensi ? { metode_absensi } : {}
      };
    });
    let total_hadir = 0;
    let total_terlambat = 0;
    let total_sakit = 0;
    let total_izin = 0;
    let total_alpa = 0;
    for (const rec of records) {
      if (rec.status === "Hadir") total_hadir++;
      else if (rec.status === "Terlambat") total_terlambat++;
      else if (rec.status === "Sakit") total_sakit++;
      else if (rec.status === "Izin") total_izin++;
      else if (rec.status === "Alpa") total_alpa++;
    }
    const pertemuanRaw = body.pertemuan_ke;
    const pertemuan_ke = pertemuanRaw !== null && pertemuanRaw !== void 0 && pertemuanRaw !== "" ? safeInt(pertemuanRaw, 1, 1, 200) : null;
    return {
      academic_year_id: safeOptId(body.academic_year_id),
      madrasah_id: safeOptId(body.madrasah_id),
      class_id: safeOptId(body.class_id),
      subject_id: jenis_presensi === "Mata Pelajaran" ? safeOptId(body.subject_id) : null,
      teacher_id: safeOptId(body.teacher_id),
      tanggal,
      semester: safeReqSemester(body.semester, "Ganjil"),
      jenis_presensi,
      pertemuan_ke,
      materi_pembelajaran: safeNullableStr(body.materi_pembelajaran, 300),
      catatan_sesi: safeNullableStr(body.catatan_sesi, 1e3),
      total_hadir,
      total_terlambat,
      total_sakit,
      total_izin,
      total_alpa,
      records
    };
  }
  router.get("/attendance", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const month = getParam(req.query.month);
      const from = getParam(req.query.from);
      const to = getParam(req.query.to);
      const semester = getParam(req.query.semester);
      const subjectId = getParam(req.query.subjectId);
      const rows = await db.select().from(studentAttendanceSessions).where(eq(studentAttendanceSessions.userId, uid));
      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (subjectId && row.subject_id !== subjectId) return false;
        if (semester && row.semester !== semester) return false;
        if (month && !row.tanggal.startsWith(month)) return false;
        if (from && row.tanggal < from) return false;
        if (to && row.tanggal > to) return false;
        return true;
      }).sort((a, b) => {
        const dateCmp = b.tanggal.localeCompare(a.tanggal);
        if (dateCmp !== 0) return dateCmp;
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing student attendance:", error);
      next(new Error("Gagal memuat data absensi siswa.", { cause: error }));
    }
  });
  router.post("/attendance", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeAttendancePayload(body);
      const now = /* @__PURE__ */ new Date();
      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      if (upsertBySlot) {
        const existingRows = await db.select().from(studentAttendanceSessions).where(
          and(
            eq(studentAttendanceSessions.userId, uid),
            eq(studentAttendanceSessions.tanggal, sanitized.tanggal),
            eq(studentAttendanceSessions.jenis_presensi, sanitized.jenis_presensi)
          )
        );
        const match = existingRows.find(
          (r) => (r.class_id ?? null) === (sanitized.class_id ?? null) && (r.subject_id ?? null) === (sanitized.subject_id ?? null)
        );
        if (match) {
          const [updated] = await db.update(studentAttendanceSessions).set({
            ...sanitized,
            updatedAt: now
          }).where(
            and(
              eq(studentAttendanceSessions.id, match.id),
              eq(studentAttendanceSessions.userId, uid)
            )
          ).returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }
      const [created] = await db.insert(studentAttendanceSessions).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating student attendance:", error);
      next(new Error("Gagal menyimpan sesi absensi siswa.", { cause: error }));
    }
  });
  router.put("/attendance/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeAttendancePayload(body);
      const [updated] = await db.update(studentAttendanceSessions).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(
        and(
          eq(studentAttendanceSessions.id, id),
          eq(studentAttendanceSessions.userId, uid)
        )
      ).returning();
      if (!updated) {
        res.status(404).json({ error: "Sesi absensi tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating student attendance:", error);
      next(new Error("Gagal memperbarui sesi absensi siswa.", { cause: error }));
    }
  });
  router.delete("/attendance/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(studentAttendanceSessions).where(
        and(
          eq(studentAttendanceSessions.id, id),
          eq(studentAttendanceSessions.userId, uid)
        )
      ).returning({ id: studentAttendanceSessions.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Sesi absensi tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting student attendance:", error);
      next(new Error("Gagal menghapus sesi absensi siswa.", { cause: error }));
    }
  });
  function sanitizeRaportCardPayload(body) {
    const rawEkskul = Array.isArray(body.ekstrakurikuler) ? body.ekstrakurikuler : [];
    const ekstrakurikuler = rawEkskul.slice(0, 15).map((item) => {
      const r = item && typeof item === "object" ? item : {};
      return {
        kegiatan: safeStr(r.kegiatan, 120),
        predikat: safeStr(r.predikat, 40) || "Baik",
        keterangan: safeStr(r.keterangan, 500)
      };
    }).filter((r) => r.kegiatan.trim().length > 0);
    const rawPrestasi = Array.isArray(body.prestasi) ? body.prestasi : [];
    const prestasi = rawPrestasi.slice(0, 15).map((item) => {
      const r = item && typeof item === "object" ? item : {};
      return {
        jenis: safeStr(r.jenis, 120),
        keterangan: safeStr(r.keterangan, 500)
      };
    }).filter((r) => r.jenis.trim().length > 0 || r.keterangan.trim().length > 0);
    return {
      document_id: safeOptId(body.document_id),
      madrasah_id: safeOptId(body.madrasah_id),
      academic_year_id: safeOptId(body.academic_year_id),
      class_id: safeOptId(body.class_id),
      student_id: safeReqStr(body.student_id, "", 1, 128),
      teacher_id: safeOptId(body.teacher_id),
      semester: safeReqSemester(body.semester, "Ganjil"),
      fase: safeReqFase(body.fase, "B"),
      sikap_spiritual: safeReqStr(body.sikap_spiritual, "Baik", 1, 200),
      sikap_sosial: safeReqStr(body.sikap_sosial, "Baik", 1, 200),
      deskripsi_kokurikuler: safeStr(body.deskripsi_kokurikuler, 3e3),
      ekstrakurikuler,
      prestasi,
      ketidakhadiran_mode: body.ketidakhadiran_mode === "manual" ? "manual" : "sync",
      sakit_manual: safeInt(body.sakit_manual, 0, 0, 200),
      izin_manual: safeInt(body.izin_manual, 0, 0, 200),
      alpa_manual: safeInt(body.alpa_manual, 0, 0, 200),
      catatan_wali_kelas: safeStr(body.catatan_wali_kelas, 3e3),
      keputusan_kenaikan: safeStr(body.keputusan_kenaikan, 200),
      tempat_rapor: safeStr(body.tempat_rapor, 120),
      tanggal_rapor: safeStr(body.tanggal_rapor, 30),
      status: safeDocStatus(body.status, "Draft")
    };
  }
  router.get("/raport-cards", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const rows = await db.select().from(studentRaportCards).where(eq(studentRaportCards.userId, uid)).orderBy(desc(studentRaportCards.updatedAt));
      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing student raport cards:", error);
      next(new Error("Gagal memuat data rapor siswa.", { cause: error }));
    }
  });
  router.post("/raport-cards", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const upsertBySlot = Boolean(req.body?.upsertBySlot);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeRaportCardPayload(body);
      if (!sanitized.student_id) {
        res.status(400).json({ error: "student_id wajib diisi." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      if (upsertBySlot) {
        const existingRows = await db.select().from(studentRaportCards).where(
          and(
            eq(studentRaportCards.userId, uid),
            eq(studentRaportCards.student_id, sanitized.student_id),
            eq(studentRaportCards.semester, sanitized.semester)
          )
        );
        const match = existingRows.find(
          (r) => (r.class_id ?? null) === (sanitized.class_id ?? null) && (!sanitized.academic_year_id || !r.academic_year_id || r.academic_year_id === sanitized.academic_year_id)
        );
        if (match) {
          const [updated] = await db.update(studentRaportCards).set({
            ...sanitized,
            updatedAt: now
          }).where(and(eq(studentRaportCards.id, match.id), eq(studentRaportCards.userId, uid))).returning();
          res.json({ data: serializeRow(updated), replacedExisting: true });
          return;
        }
      }
      const [created] = await db.insert(studentRaportCards).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error saving student raport card:", error);
      next(new Error("Gagal menyimpan data rapor siswa.", { cause: error }));
    }
  });
  router.put("/raport-cards/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeRaportCardPayload(body);
      if (!sanitized.student_id) {
        res.status(400).json({ error: "student_id wajib diisi." });
        return;
      }
      const [updated] = await db.update(studentRaportCards).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(studentRaportCards.id, id), eq(studentRaportCards.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data rapor siswa tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating student raport card:", error);
      next(new Error("Gagal memperbarui data rapor siswa.", { cause: error }));
    }
  });
  router.delete("/raport-cards/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(studentRaportCards).where(and(eq(studentRaportCards.id, id), eq(studentRaportCards.userId, uid))).returning({ id: studentRaportCards.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data rapor siswa tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting student raport card:", error);
      next(new Error("Gagal menghapus data rapor siswa.", { cause: error }));
    }
  });
  const VALID_BK_JENIS = /* @__PURE__ */ new Set(["Konseling", "Pelanggaran", "Prestasi_Apresiasi"]);
  const VALID_BK_LAYANAN = /* @__PURE__ */ new Set([
    "Konseling Individu",
    "Konseling Kelompok",
    "Bimbingan Klasikal",
    "Konsultasi Orang Tua",
    "Home Visit",
    "Mediasi"
  ]);
  const VALID_BK_BIDANG = /* @__PURE__ */ new Set([
    "Pribadi",
    "Sosial",
    "Belajar",
    "Karier",
    "Kedisiplinan",
    "Keagamaan"
  ]);
  const VALID_BK_URGENCY = /* @__PURE__ */ new Set(["Ringan", "Sedang", "Tinggi / Prioritas"]);
  const VALID_BK_CASE_STATUS = /* @__PURE__ */ new Set([
    "Terbuka",
    "Dalam Pantauan",
    "Selesai",
    "Rujukan Lanjut"
  ]);
  const VALID_BK_SCHED_TYPE = /* @__PURE__ */ new Set([
    "Konseling Terjadwal",
    "Panggilan Orang Tua",
    "Home Visit",
    "Bimbingan Klasikal"
  ]);
  const VALID_BK_SCHED_STATUS = /* @__PURE__ */ new Set([
    "Terjadwal",
    "Terlaksana",
    "Ditunda",
    "Dibatalkan"
  ]);
  function sanitizeBkCasePayload(body) {
    const jenis_entry = typeof body.jenis_entry === "string" && VALID_BK_JENIS.has(body.jenis_entry) ? body.jenis_entry : "Konseling";
    const layanan_bk = typeof body.layanan_bk === "string" && VALID_BK_LAYANAN.has(body.layanan_bk) ? body.layanan_bk : "Konseling Individu";
    const bidang_masalah = typeof body.bidang_masalah === "string" && VALID_BK_BIDANG.has(body.bidang_masalah) ? body.bidang_masalah : "Pribadi";
    const tingkat_urgensi = typeof body.tingkat_urgensi === "string" && VALID_BK_URGENCY.has(body.tingkat_urgensi) ? body.tingkat_urgensi : "Ringan";
    const status_kasus = typeof body.status_kasus === "string" && VALID_BK_CASE_STATUS.has(body.status_kasus) ? body.status_kasus : "Terbuka";
    return {
      student_id: safeReqStr(body.student_id, "", 1, 128),
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      teacher_id: safeOptId(body.teacher_id),
      semester: safeReqSemester(body.semester, "Ganjil"),
      tanggal: safeReqStr(body.tanggal, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), 4, 20),
      jenis_entry,
      layanan_bk,
      bidang_masalah,
      tingkat_urgensi,
      judul_kasus: safeReqStr(body.judul_kasus, "", 1, 200),
      keluhan_deskripsi: safeStr(body.keluhan_deskripsi, 3e3),
      faktor_penyebab: safeStr(body.faktor_penyebab, 2e3),
      tindakan_penanganan: safeStr(body.tindakan_penanganan, 3e3),
      kesepakatan_tindak_lanjut: safeStr(body.kesepakatan_tindak_lanjut, 2e3),
      poin_perubahan: safeInt(body.poin_perubahan, 0, -100, 100),
      status_kasus,
      perlu_panggil_ortu: Boolean(body.perlu_panggil_ortu),
      rahasia: Boolean(body.rahasia),
      tanggal_tindak_lanjut: safeNullableStr(body.tanggal_tindak_lanjut, 20)
    };
  }
  function sanitizeBkSchedulePayload(body) {
    const jenis_kegiatan = typeof body.jenis_kegiatan === "string" && VALID_BK_SCHED_TYPE.has(body.jenis_kegiatan) ? body.jenis_kegiatan : "Konseling Terjadwal";
    const status_jadwal = typeof body.status_jadwal === "string" && VALID_BK_SCHED_STATUS.has(body.status_jadwal) ? body.status_jadwal : "Terjadwal";
    return {
      student_id: safeOptId(body.student_id),
      class_id: safeOptId(body.class_id),
      academic_year_id: safeOptId(body.academic_year_id),
      teacher_id: safeOptId(body.teacher_id),
      jenis_kegiatan,
      tanggal: safeReqStr(body.tanggal, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), 4, 20),
      waktu_mulai: safeReqStr(body.waktu_mulai, "08:00", 1, 20),
      lokasi: safeReqStr(body.lokasi, "Ruang BK Madrasah", 1, 200),
      topik_agenda: safeReqStr(body.topik_agenda, "", 1, 250),
      peserta_wali: safeStr(body.peserta_wali, 200),
      status_jadwal,
      catatan_hasil: safeStr(body.catatan_hasil, 3e3),
      nomor_surat: safeStr(body.nomor_surat, 120)
    };
  }
  router.get("/bk-cases", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const studentId = getParam(req.query.studentId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const rows = await db.select().from(bkCases).where(eq(bkCases.userId, uid)).orderBy(desc(bkCases.tanggal), desc(bkCases.updatedAt));
      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (studentId && row.student_id !== studentId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing BK cases:", error);
      next(new Error("Gagal memuat data catatan Bimbingan & Konseling.", { cause: error }));
    }
  });
  router.post("/bk-cases", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkCasePayload(body);
      if (!sanitized.student_id || sanitized.judul_kasus.length < 3) {
        res.status(400).json({ error: "Siswa dan judul catatan BK (minimal 3 karakter) wajib diisi." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(bkCases).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating BK case:", error);
      next(new Error("Gagal menyimpan catatan Bimbingan & Konseling.", { cause: error }));
    }
  });
  router.put("/bk-cases/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkCasePayload(body);
      if (!sanitized.student_id || sanitized.judul_kasus.length < 3) {
        res.status(400).json({ error: "Siswa dan judul catatan BK (minimal 3 karakter) wajib diisi." });
        return;
      }
      const [updated] = await db.update(bkCases).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(bkCases.id, id), eq(bkCases.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Catatan BK tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating BK case:", error);
      next(new Error("Gagal memperbarui catatan Bimbingan & Konseling.", { cause: error }));
    }
  });
  router.delete("/bk-cases/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(bkCases).where(and(eq(bkCases.id, id), eq(bkCases.userId, uid))).returning({ id: bkCases.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Catatan BK tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting BK case:", error);
      next(new Error("Gagal menghapus catatan Bimbingan & Konseling.", { cause: error }));
    }
  });
  router.get("/bk-schedules", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const classId = getParam(req.query.classId);
      const studentId = getParam(req.query.studentId);
      const status = getParam(req.query.status);
      const rows = await db.select().from(bkSchedules).where(eq(bkSchedules.userId, uid)).orderBy(desc(bkSchedules.tanggal), desc(bkSchedules.updatedAt));
      const filtered = serializeRows(rows).filter((row) => {
        if (classId && row.class_id !== classId) return false;
        if (studentId && row.student_id !== studentId) return false;
        if (status && row.status_jadwal !== status) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing BK schedules:", error);
      next(new Error("Gagal memuat jadwal layanan BK.", { cause: error }));
    }
  });
  router.post("/bk-schedules", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkSchedulePayload(body);
      if (sanitized.topik_agenda.length < 3) {
        res.status(400).json({ error: "Topik/agenda jadwal BK minimal 3 karakter." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(bkSchedules).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating BK schedule:", error);
      next(new Error("Gagal menyimpan jadwal layanan BK.", { cause: error }));
    }
  });
  router.put("/bk-schedules/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeBkSchedulePayload(body);
      if (sanitized.topik_agenda.length < 3) {
        res.status(400).json({ error: "Topik/agenda jadwal BK minimal 3 karakter." });
        return;
      }
      const [updated] = await db.update(bkSchedules).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(bkSchedules.id, id), eq(bkSchedules.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Jadwal BK tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating BK schedule:", error);
      next(new Error("Gagal memperbarui jadwal layanan BK.", { cause: error }));
    }
  });
  router.delete("/bk-schedules/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(bkSchedules).where(and(eq(bkSchedules.id, id), eq(bkSchedules.userId, uid))).returning({ id: bkSchedules.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Jadwal BK tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting BK schedule:", error);
      next(new Error("Gagal menghapus jadwal layanan BK.", { cause: error }));
    }
  });
  const VALID_PKB_DOMAINS = /* @__PURE__ */ new Set([
    "Pedagogik",
    "Profesional",
    "Kepribadian",
    "Sosial",
    "Pengembangan Keprofesian Berkelanjutan (PKB)"
  ]);
  const VALID_KINERJA_STATUS = /* @__PURE__ */ new Set([
    "Belum Dinilai",
    "Dalam Proses",
    "Terpenuhi / Baik",
    "Sangat Baik"
  ]);
  function sanitizeTeacherPerformancePayload(body) {
    const domain_pkb = typeof body.domain_pkb === "string" && VALID_PKB_DOMAINS.has(body.domain_pkb) ? body.domain_pkb : "Pedagogik";
    const status = typeof body.status === "string" && VALID_KINERJA_STATUS.has(body.status) ? body.status : "Terpenuhi / Baik";
    return {
      teacher_id: safeOptId(body.teacher_id),
      academic_year_id: safeOptId(body.academic_year_id),
      semester: safeReqSemester(body.semester, "Ganjil"),
      domain_pkb,
      indikator_kinerja: safeReqStr(body.indikator_kinerja, "", 1, 250),
      bukti_fisik: safeStr(body.bukti_fisik, 300),
      tautan_dokumen: safeStr(body.tautan_dokumen, 500),
      catatan_refleksi: safeStr(body.catatan_refleksi, 2e3),
      skor_penilaian: safeInt(body.skor_penilaian, 85, 0, 100),
      status,
      tanggal_unggah: safeReqStr(body.tanggal_unggah, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), 4, 20)
    };
  }
  router.get("/teacher-performances", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const teacherId = getParam(req.query.teacherId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const domain = getParam(req.query.domain);
      const rows = await db.select().from(teacherPerformances).where(eq(teacherPerformances.userId, uid)).orderBy(desc(teacherPerformances.tanggal_unggah), desc(teacherPerformances.updatedAt));
      const filtered = serializeRows(rows).filter((row) => {
        if (teacherId && row.teacher_id && row.teacher_id !== teacherId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id && row.academic_year_id !== academicYearId) {
          return false;
        }
        if (domain && row.domain_pkb !== domain) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing teacher performances:", error);
      next(new Error("Gagal memuat data Bukti Kinerja & PKB Guru.", { cause: error }));
    }
  });
  router.post("/teacher-performances", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherPerformancePayload(body);
      if (sanitized.indikator_kinerja.length < 3) {
        res.status(400).json({ error: "Indikator kinerja minimal 3 karakter." });
        return;
      }
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(teacherPerformances).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating teacher performance:", error);
      next(new Error("Gagal menyimpan bukti kinerja guru.", { cause: error }));
    }
  });
  router.put("/teacher-performances/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherPerformancePayload(body);
      if (sanitized.indikator_kinerja.length < 3) {
        res.status(400).json({ error: "Indikator kinerja minimal 3 karakter." });
        return;
      }
      const [updated] = await db.update(teacherPerformances).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(teacherPerformances.id, id), eq(teacherPerformances.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data bukti kinerja tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating teacher performance:", error);
      next(new Error("Gagal memperbarui bukti kinerja guru.", { cause: error }));
    }
  });
  router.delete("/teacher-performances/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(teacherPerformances).where(and(eq(teacherPerformances.id, id), eq(teacherPerformances.userId, uid))).returning({ id: teacherPerformances.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data bukti kinerja tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting teacher performance:", error);
      next(new Error("Gagal menghapus bukti kinerja guru.", { cause: error }));
    }
  });
  const VALID_DAYS = /* @__PURE__ */ new Set(["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]);
  function sanitizeTeacherSchedulePayload(body) {
    const hari = typeof body.hari === "string" && VALID_DAYS.has(body.hari) ? body.hari : "Senin";
    const linkedTpRaw = body.linked_tp_ids;
    const linked_tp_ids = Array.isArray(linkedTpRaw) ? linkedTpRaw.map((id) => safeStr(id, 128)).filter(Boolean) : [];
    return {
      teacher_id: safeOptId(body.teacher_id),
      class_id: safeOptId(body.class_id),
      subject_id: safeOptId(body.subject_id),
      academic_year_id: safeOptId(body.academic_year_id),
      semester: safeReqSemester(body.semester, "Ganjil"),
      hari,
      jam_ke: safeReqStr(body.jam_ke, "1-2", 1, 30),
      waktu_mulai: safeReqStr(body.waktu_mulai, "07:30", 1, 20),
      waktu_selesai: safeReqStr(body.waktu_selesai, "09:00", 1, 20),
      jp_count: safeInt(body.jp_count, 2, 1, 12),
      ruangan: safeReqStr(body.ruangan, "Kelas", 1, 80),
      catatan_materi: safeStr(body.catatan_materi, 1e3),
      linked_tp_ids
    };
  }
  router.get("/teacher-schedules", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const teacherId = getParam(req.query.teacherId);
      const classId = getParam(req.query.classId);
      const subjectId = getParam(req.query.subjectId);
      const semester = getParam(req.query.semester);
      const academicYearId = getParam(req.query.academicYearId);
      const hari = getParam(req.query.hari);
      const rows = await db.select().from(teacherSchedules).where(eq(teacherSchedules.userId, uid)).orderBy(desc(teacherSchedules.updatedAt));
      const filtered = serializeRows(rows).filter((row) => {
        if (teacherId && row.teacher_id !== teacherId) return false;
        if (classId && row.class_id !== classId) return false;
        if (subjectId && row.subject_id !== subjectId) return false;
        if (semester && row.semester !== semester) return false;
        if (academicYearId && row.academic_year_id !== academicYearId) return false;
        if (hari && row.hari !== hari) return false;
        return true;
      });
      res.json({ data: filtered });
    } catch (error) {
      console.error("Error listing teacher schedules:", error);
      next(new Error("Gagal memuat data jadwal mengajar.", { cause: error }));
    }
  });
  router.post("/teacher-schedules", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherSchedulePayload(body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(teacherSchedules).values({
        ...sanitized,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating teacher schedule:", error);
      next(new Error("Gagal menyimpan jadwal mengajar.", { cause: error }));
    }
  });
  router.put("/teacher-schedules/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      const sanitized = sanitizeTeacherSchedulePayload(body);
      const [updated] = await db.update(teacherSchedules).set({
        ...sanitized,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(teacherSchedules.id, id), eq(teacherSchedules.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Jadwal mengajar tidak ditemukan." });
        return;
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating teacher schedule:", error);
      next(new Error("Gagal memperbarui jadwal mengajar.", { cause: error }));
    }
  });
  router.delete("/teacher-schedules/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(teacherSchedules).where(and(eq(teacherSchedules.id, id), eq(teacherSchedules.userId, uid))).returning({ id: teacherSchedules.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Jadwal mengajar tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting teacher schedule:", error);
      next(new Error("Gagal menghapus jadwal mengajar.", { cause: error }));
    }
  });
  router.get("/curriculum/:entity", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: "Entitas kurikulum tidak dikenal." });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity];
      const rows = await db.select().from(table).where(eq(table.userId, uid)).orderBy(desc(table.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing curriculum entity:", error);
      next(new Error("Gagal memuat data perangkat ajar.", { cause: error }));
    }
  });
  router.post("/curriculum/:entity", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: "Entitas kurikulum tidak dikenal." });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity];
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(table).values({
        ...body,
        userId: uid,
        createdAt: now,
        updatedAt: now
      }).returning();
      const linkedDocId = safeOptId(body.document_id);
      if (linkedDocId && created && typeof created.id === "string") {
        await db.update(documents).set({ linked_source_id: created.id }).where(and(eq(documents.id, linkedDocId), eq(documents.userId, uid)));
      }
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating curriculum entity:", error);
      next(new Error("Gagal menyimpan data perangkat ajar.", { cause: error }));
    }
  });
  router.put("/curriculum/:entity/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      const id = getParam(req.params.id);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: "Entitas kurikulum tidak dikenal." });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity];
      const body = stripProtectedKeys(req.body);
      const [updated] = await db.update(table).set({
        ...body,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(table.id, id), eq(table.userId, uid))).returning();
      if (!updated) {
        res.status(404).json({ error: "Data perangkat ajar tidak ditemukan." });
        return;
      }
      if ("judul" in updated && typeof updated.judul === "string") {
        await db.update(documentRelationships).set({ source_title: updated.judul.slice(0, 200) }).where(
          and(
            eq(documentRelationships.userId, uid),
            eq(documentRelationships.source_collection, entity),
            eq(documentRelationships.source_id, id)
          )
        );
        await db.update(documentRelationships).set({ target_title: updated.judul.slice(0, 200) }).where(
          and(
            eq(documentRelationships.userId, uid),
            eq(documentRelationships.target_collection, entity),
            eq(documentRelationships.target_id, id)
          )
        );
      }
      res.json({ data: serializeRow(updated) });
    } catch (error) {
      console.error("Error updating curriculum entity:", error);
      next(new Error("Gagal memperbarui data perangkat ajar.", { cause: error }));
    }
  });
  router.delete("/curriculum/:entity/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const entity = getParam(req.params.entity);
      const id = getParam(req.params.id);
      if (!(entity in CURRICULUM_ENTITY_MAP)) {
        res.status(404).json({ error: "Entitas kurikulum tidak dikenal." });
        return;
      }
      const table = CURRICULUM_ENTITY_MAP[entity];
      const deleted = await db.delete(table).where(and(eq(table.id, id), eq(table.userId, uid))).returning({ id: table.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Data perangkat ajar tidak ditemukan." });
        return;
      }
      await db.delete(documentRelationships).where(
        and(
          eq(documentRelationships.userId, uid),
          or(
            and(
              eq(documentRelationships.source_collection, entity),
              eq(documentRelationships.source_id, id)
            ),
            and(
              eq(documentRelationships.target_collection, entity),
              eq(documentRelationships.target_id, id)
            )
          )
        )
      );
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting curriculum entity:", error);
      next(new Error("Gagal menghapus data perangkat ajar.", { cause: error }));
    }
  });
  router.get("/ai-generations", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(aiGenerations).where(eq(aiGenerations.userId, uid)).orderBy(desc(aiGenerations.createdAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing ai generations:", error);
      next(new Error("Gagal memuat riwayat AI.", { cause: error }));
    }
  });
  router.post("/ai-generations", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(aiGenerations).values({
        userId: uid,
        document_id: null,
        jenis_dokumen: safeStr(body.jenisDokumen, 60),
        model_name: safeStr(body.modelName, 80),
        prompt_summary: safeNullableStr(body.promptSummary, 1e3),
        tingkat_kedalaman: safeDepthLevel(body.depth, "Standar"),
        status: "pending",
        error_message: null,
        duration_ms: null,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ id: created.id });
    } catch (error) {
      console.error("Error creating ai generation log:", error);
      next(new Error("Gagal mencatat sesi AI.", { cause: error }));
    }
  });
  router.patch("/ai-generations/:id", async (req, res) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const body = stripProtectedKeys(req.body);
      await db.update(aiGenerations).set({
        status: body.status === "error" ? "error" : "success",
        document_id: safeOptId(body.documentId),
        error_message: safeNullableStr(body.errorMessage, 500),
        duration_ms: body.durationMs !== void 0 && body.durationMs !== null ? safeInt(body.durationMs, 0, 0, 3e5) : null,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(and(eq(aiGenerations.id, id), eq(aiGenerations.userId, uid)));
      res.json({ ok: true });
    } catch {
      res.json({ ok: false });
    }
  });
  router.get("/reference-documents", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(referenceDocuments).where(eq(referenceDocuments.userId, uid)).orderBy(desc(referenceDocuments.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing reference documents:", error);
      next(new Error("Gagal memuat dokumen referensi.", { cause: error }));
    }
  });
  router.post("/reference-documents", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(referenceDocuments).values({
        userId: uid,
        title: safeReqStr(body.title, "Dokumen Referensi", 2, 200),
        file_name: safeStr(body.file_name, 200),
        file_type: body.file_type === "pdf" || body.file_type === "docx" ? body.file_type : "txt",
        file_size_bytes: safeInt(body.file_size_bytes, 0, 0, 10485760),
        extracted_text: safeStr(body.extracted_text, 6e4),
        summary: safeNullableStr(body.summary, 5e3),
        key_points: Array.isArray(body.key_points) ? body.key_points.slice(0, 30) : [],
        detected_subject: safeNullableStr(body.detected_subject, 120),
        detected_fase: safeNullableStr(body.detected_fase, 20),
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating reference document:", error);
      next(new Error("Gagal menyimpan dokumen referensi.", { cause: error }));
    }
  });
  router.delete("/reference-documents/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(referenceDocuments).where(and(eq(referenceDocuments.id, id), eq(referenceDocuments.userId, uid))).returning({ id: referenceDocuments.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Dokumen referensi tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting reference document:", error);
      next(new Error("Gagal menghapus dokumen referensi.", { cause: error }));
    }
  });
  router.get("/ai-conversations", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const rows = await db.select().from(aiConversations).where(eq(aiConversations.userId, uid)).orderBy(desc(aiConversations.updatedAt));
      res.json({ data: serializeRows(rows) });
    } catch (error) {
      console.error("Error listing ai conversations:", error);
      next(new Error("Gagal memuat percakapan AI.", { cause: error }));
    }
  });
  router.post("/ai-conversations", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const body = stripProtectedKeys(req.body);
      const now = /* @__PURE__ */ new Date();
      const [created] = await db.insert(aiConversations).values({
        userId: uid,
        title: safeReqStr(body.title, "Percakapan Baru", 1, 200),
        learning_context_id: safeOptId(body.learning_context_id),
        reference_document_ids: Array.isArray(body.reference_document_ids) ? body.reference_document_ids.slice(0, 10) : [],
        model_name: safeReqStr(body.model_name, "gemini-4-hydrogen", 2, 120),
        last_message_preview: null,
        createdAt: now,
        updatedAt: now
      }).returning();
      res.status(201).json({ data: serializeRow(created) });
    } catch (error) {
      console.error("Error creating ai conversation:", error);
      next(new Error("Gagal membuat percakapan AI.", { cause: error }));
    }
  });
  router.delete("/ai-conversations/:id", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const id = getParam(req.params.id);
      const deleted = await db.delete(aiConversations).where(and(eq(aiConversations.id, id), eq(aiConversations.userId, uid))).returning({ id: aiConversations.id });
      if (deleted.length === 0) {
        res.status(404).json({ error: "Percakapan AI tidak ditemukan." });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error("Error deleting ai conversation:", error);
      next(new Error("Gagal menghapus percakapan AI.", { cause: error }));
    }
  });
  router.get(
    "/ai-conversations/:id/messages",
    async (req, res, next) => {
      try {
        const uid = requireUid(req);
        const conversationId = getParam(req.params.id);
        const rows = await db.select().from(aiMessages).where(
          and(
            eq(aiMessages.userId, uid),
            eq(aiMessages.conversation_id, conversationId)
          )
        );
        const sorted = serializeRows(rows).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );
        res.json({ data: sorted });
      } catch (error) {
        console.error("Error listing ai messages:", error);
        next(new Error("Gagal memuat pesan percakapan AI.", { cause: error }));
      }
    }
  );
  router.post(
    "/ai-conversations/:id/messages",
    async (req, res, next) => {
      try {
        const uid = requireUid(req);
        const conversationId = getParam(req.params.id);
        const body = stripProtectedKeys(req.body);
        const content = safeStr(body.content, 25e3);
        const role = body.role === "assistant" ? "assistant" : "user";
        const now = /* @__PURE__ */ new Date();
        const created = await db.transaction(async (tx) => {
          const [conv] = await tx.select({ id: aiConversations.id }).from(aiConversations).where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, uid))).limit(1);
          if (!conv) return null;
          const [msg] = await tx.insert(aiMessages).values({
            userId: uid,
            conversation_id: conversationId,
            role,
            content,
            model_name: safeNullableStr(body.model_name, 80),
            suggested_doc_type: safeNullableStr(body.suggested_doc_type, 60),
            createdAt: now,
            updatedAt: now
          }).returning();
          await tx.update(aiConversations).set({
            last_message_preview: content.replace(/\s+/g, " ").trim().slice(0, 280),
            updatedAt: now
          }).where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, uid)));
          return msg;
        });
        if (!created) {
          res.status(404).json({ error: "Percakapan AI tidak ditemukan." });
          return;
        }
        res.status(201).json({ data: serializeRow(created) });
      } catch (error) {
        console.error("Error adding ai message:", error);
        next(new Error("Gagal menyimpan pesan percakapan AI.", { cause: error }));
      }
    }
  );
  router.get("/backup/export", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const collectionsData = {};
      for (const colName of BACKUP_COLLECTIONS) {
        const table = BACKUP_TABLE_MAP[colName];
        const rows = await db.select().from(table).where(eq(table.userId, uid));
        collectionsData[colName] = rows.map((r) => {
          const serialized = serializeRow(r);
          if (colName === "documents" && "content_blocks" in serialized) {
            serialized.content_blocks = deserializeBlocksFromFirestore(serialized.content_blocks);
          }
          return serialized;
        });
      }
      res.json({
        app: "SIPENA-MISP",
        schemaVersion: 3,
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        collections: collectionsData
      });
    } catch (error) {
      console.error("Error exporting backup:", error);
      next(new Error("Gagal mengekspor cadangan database.", { cause: error }));
    }
  });
  router.post("/backup/restore", async (req, res, next) => {
    try {
      const uid = requireUid(req);
      const payload = req.body;
      const collections = payload?.collections;
      if (!collections || typeof collections !== "object") {
        res.status(400).json({ error: "Data backup tidak valid." });
        return;
      }
      let restoredCount = 0;
      let skippedCount = 0;
      const now = /* @__PURE__ */ new Date();
      await db.transaction(async (tx) => {
        for (const colName of BACKUP_COLLECTIONS) {
          const records = collections[colName];
          if (!Array.isArray(records) || records.length === 0) continue;
          const table = BACKUP_TABLE_MAP[colName];
          for (let idx = 0; idx < records.length; idx++) {
            const raw = records[idx];
            if (!raw || typeof raw !== "object") {
              skippedCount++;
              continue;
            }
            const rawId = typeof raw.id === "string" ? raw.id.trim() : "";
            const targetId = colName === "app_settings" ? uid : VALID_ID_RE2.test(rawId) ? rawId : `restore_${Date.now()}_${idx}`;
            const clean = stripProtectedKeys(raw);
            if (colName === "documents" && "content_blocks" in clean) {
              clean.content_blocks = sanitizeDocumentBlocks(
                deserializeBlocksFromFirestore(clean.content_blocks)
              );
            }
            if (colName === "app_settings") {
              clean.bahasa_dokumen = "id";
            }
            if (colName === "assessment_questions") {
              const parentId = typeof clean.assessment_id === "string" ? clean.assessment_id : "";
              if (!VALID_ID_RE2.test(parentId)) {
                skippedCount++;
                continue;
              }
              const [parent] = await tx.select({ id: assessments.id }).from(assessments).where(and(eq(assessments.id, parentId), eq(assessments.userId, uid))).limit(1);
              if (!parent) {
                skippedCount++;
                continue;
              }
            }
            const [existing] = await tx.select({ id: table.id, userId: table.userId }).from(table).where(eq(table.id, targetId)).limit(1);
            if (existing) {
              if (existing.userId !== uid) {
                skippedCount++;
                continue;
              }
              await tx.update(table).set({
                ...clean,
                updatedAt: now
              }).where(and(eq(table.id, targetId), eq(table.userId, uid)));
            } else {
              await tx.insert(table).values({
                ...clean,
                id: targetId,
                userId: uid,
                createdAt: now,
                updatedAt: now
              });
            }
            restoredCount++;
          }
        }
      });
      res.json({ restoredCount, skippedCount });
    } catch (error) {
      console.error("Error restoring backup:", error);
      next(new Error("Gagal memulihkan data backup.", { cause: error }));
    }
  });
  return router;
}

// server/documentExtractor.ts
import path from "node:path";
var MAX_EXTRACTED_CHARS = 58e3;
function detectFileType(fileName, mimeType) {
  const ext = path.extname(fileName).toLowerCase();
  const mime = (mimeType ?? "").toLowerCase();
  if (ext === ".pdf" || mime === "application/pdf") return "pdf";
  if (ext === ".docx" || mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return "docx";
  }
  if (ext === ".txt" || mime === "text/plain") return "txt";
  return null;
}
function normalizeText(raw) {
  return raw.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
async function extractDocumentText(buffer, fileName, mimeType) {
  if (path.extname(fileName).toLowerCase() === ".doc") {
    throw Object.assign(
      new Error("Format .doc lama belum didukung. Simpan ulang berkas sebagai .docx, .pdf, atau .txt lalu coba lagi."),
      { statusCode: 400 }
    );
  }
  const fileType = detectFileType(fileName, mimeType);
  if (!fileType) {
    throw Object.assign(
      new Error("Format berkas tidak didukung. Gunakan berkas PDF, DOCX, atau TXT."),
      { statusCode: 400 }
    );
  }
  if (!buffer || buffer.length === 0) {
    throw Object.assign(new Error("Berkas kosong dan tidak dapat dibaca."), { statusCode: 400 });
  }
  let rawText = "";
  if (fileType === "txt") {
    rawText = buffer.toString("utf-8");
  } else if (fileType === "docx") {
    try {
      const mammothModule = await import("mammoth");
      const mammoth = mammothModule.default ?? mammothModule;
      const result = await mammoth.extractRawText({ buffer });
      rawText = result.value ?? "";
    } catch {
      throw Object.assign(
        new Error(
          "Berkas DOCX tidak dapat dibaca. Pastikan berkas adalah dokumen Word (.docx) yang valid dan tidak terproteksi kata sandi."
        ),
        { statusCode: 400 }
      );
    }
  } else if (fileType === "pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      rawText = typeof result === "string" ? result : result?.text ?? "";
    } catch {
      throw Object.assign(
        new Error(
          "Berkas PDF tidak dapat dibaca. Pastikan berkas PDF tidak rusak dan tidak dikunci kata sandi."
        ),
        { statusCode: 400 }
      );
    } finally {
      await parser.destroy().catch(() => void 0);
    }
  }
  const cleaned = normalizeText(rawText);
  if (!cleaned || cleaned.length < 15) {
    throw Object.assign(
      new Error(
        "Teks tidak dapat diekstrak dari berkas ini (kemungkinan PDF berupa hasil pindaian gambar tanpa lapisan teks atau dokumen kosong). Silakan unggah berkas PDF berbasis teks, DOCX, atau TXT."
      ),
      { statusCode: 400 }
    );
  }
  const truncated = cleaned.length > MAX_EXTRACTED_CHARS;
  const text2 = truncated ? cleaned.slice(0, MAX_EXTRACTED_CHARS) : cleaned;
  return {
    fileType,
    text: text2,
    charCount: text2.length,
    truncated
  };
}

// server/geminiService.ts
import { ThinkingLevel, Type } from "@google/genai";
import { z as z2 } from "zod";

// src/utils/curriculumProfiles.ts
function resolveCurriculumProfile(kurikulum) {
  const raw = (kurikulum ?? "").trim();
  const lower = raw.toLowerCase();
  if (lower.includes("2013") || lower.includes("k-13") || lower.includes("k13")) {
    return {
      id: "k13_transisi",
      rawName: raw || "Kurikulum 2013 (K-13 Revisi Transisi)",
      shortLabel: "Kurikulum 2013 (KI/KD & Pendekatan Saintifik 5M)",
      lembaga: "Transisi",
      regulasi: "Permendikbud No. 37/2018 & KMA No. 183/184 Tahun 2019",
      isK13: true,
      isKemenag: lower.includes("kma") || lower.includes("madrasah"),
      isDinas: !lower.includes("kma") && !lower.includes("madrasah"),
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: "Penguatan Pendidikan Karakter (PPK) & Keterampilan Abad 21 (4C)",
      systemRules: "Kurikulum acuan adalah Kurikulum 2013 (K-13 Revisi). WAJIB gunakan terminologi resmi K-13: Kompetensi Inti (KI-1 Spiritual, KI-2 Sosial, KI-3 Pengetahuan, KI-4 Keterampilan), Kompetensi Dasar (KD), Indikator Pencapaian Kompetensi (IPK), Tujuan Pembelajaran format ABCD, pendekatan Saintifik 5M (Mengamati, Menanya, Mengumpulkan Informasi/Mencoba, Menalar/Mengasosiasi, Mengomunikasikan), serta KKM. DILARANG mencampur istilah CP, TP, ATP, KKTP, atau P5RA kecuali jika tercantum khusus pada input guru.",
      modulRules: "- Identitas modul mencantumkan RPP/Modul Ajar K-13, KI-1 s.d. KI-4, KD, dan alokasi JP (1 JP MI = 35 menit).\n- Kompetensi awal memetakan KI-1 s.d. KI-4 dan pasangan KD pengetahuan (3.x) & keterampilan (4.x).\n- Profil lulusan berisi nilai Penguatan Pendidikan Karakter (Religius, Nasionalis, Mandiri, Gotong Royong, Integritas) dan 4C.\n- Tujuan pembelajaran memuat IPK dan rumusan tujuan berformat ABCD.\n- Kegiatan Inti wajib mengintegrasikan langkah Saintifik 5M (Mengamati, Menanya, Mencoba, Menalar, Mengomunikasikan) sesuai sintaks model terpilih.\n- Asesmen Awal/Formatif/Sumatif mencakup teknik Penilaian Sikap (KI-1/2), Pengetahuan (KI-3), dan Keterampilan (KI-4) beserta KKM.",
      asesmenRules: "Gunakan pemetaan Kompetensi Dasar (KD), Indikator Pencapaian Kompetensi (IPK), level kognitif (C1\u2013C6), serta pedoman penskoran berbasis KKM untuk Pengetahuan (KI-3) dan Keterampilan (KI-4).",
      lkpdRules: "Susun LKPD berbasis K-13 dengan alur Saintifik 5M (Mengamati, Menanya, Mencoba, Menalar, Mengomunikasikan) dan penguatan karakter PPK.",
      bahanAjarRules: "Susun Bahan Ajar K-13 yang memuat uraian KD/IPK, materi faktual-konseptual-prosedural, penguatan nilai PPK, dan latihan berbasis HOTS."
    };
  }
  if (lower.includes("kka") || lower.includes("koding") || lower.includes("artifisial")) {
    return {
      id: "kka_2025",
      rawName: raw || "Kurikulum Nasional + Koding & Kecerdasan Artifisial (KKA Fase C 2026/2027)",
      shortLabel: "Kurikulum Nasional + Koding & AI (KKA)",
      lembaga: "Kemendikdasmen RI",
      regulasi: "Permendikdasmen No. 13/2025 & KMA No. 1503/2025 (Implementasi KKA)",
      isK13: false,
      isKemenag: lower.includes("kma") || lower.includes("madrasah"),
      isDinas: true,
      isDeepLearning: true,
      isKbc: false,
      isKka: true,
      profilDimensiLabel: "8 Dimensi Profil Lulusan & Literasi Digital / Berpikir Komputasional",
      systemRules: "Kurikulum acuan adalah Kurikulum Nasional dengan penguatan Koding & Kecerdasan Artifisial (KKA) serta Pembelajaran Mendalam. Gunakan istilah CP, TP, ATP, KKTP. Wajib mengintegrasikan 8 Dimensi Profil Lulusan dan 4 pilar Berpikir Komputasional (Dekomposisi, Pengenalan Pola, Abstraksi, Algoritma) serta etika penggunaan AI ramah anak.",
      modulRules: "- Profil lulusan menggunakan 8 Dimensi Profil Lulusan (Keimanan & Ketakwaan, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi) plus kecakapan literasi digital/AI.\n- Kegiatan Inti menggabungkan sintaks model terpilih dengan pengalaman Pembelajaran Mendalam (Memahami, Mengaplikasi, Merefleksi; Berkesadaran, Bermakna, Menggembirakan) dan aktivitas berpikir komputasional (unplugged/plugged) serta etika digital.\n- Diferensiasi dibagi tegas menjadi Konten, Proses, dan Produk.\n- Asesmen dan Lampiran memuat rubrik proyek/praktik logika dan rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      asesmenRules: "Sertakan soal penalaran logika, pemecahan masalah algoritmik, studi kasus etika digital/AI yang ramah anak, serta rubrik KKTP 4 kategori.",
      lkpdRules: "Rancang aktivitas unplugged coding/algoritma bertahap (Dekomposisi, Pola, Abstraksi, Langkah Algoritmik) dengan alur Memahami\u2013Mengaplikasi\u2013Merefleksi.",
      bahanAjarRules: "Sajikan penjelasan konsep komputasional/AI dengan analogi kehidupan sehari-hari anak MI, contoh langkah algoritmik, dan etika digital."
    };
  }
  if (lower.includes("13/2025") || lower.includes("10/2025") || lower.includes("pembelajaran mendalam") && lower.includes("nasional")) {
    return {
      id: "kemendikdasmen_13_2025",
      rawName: raw,
      shortLabel: "Kemendikdasmen (Permendikdasmen 13/2025 & SKL 10/2025)",
      lembaga: "Kemendikdasmen RI",
      regulasi: "Permendikdasmen No. 10/2025 (SKL) & No. 13/2025",
      isK13: false,
      isKemenag: false,
      isDinas: true,
      isDeepLearning: true,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: "8 Dimensi Profil Lulusan (Permendikdasmen 10/2025)",
      systemRules: "Kurikulum acuan adalah Kurikulum Nasional Pembelajaran Mendalam (Permendikdasmen No. 10/2025 & No. 13/2025). Gunakan struktur resmi CP, TP, ATP, KKTP. Terapkan kerangka Pembelajaran Mendalam: 3 Prinsip (Berkesadaran/Mindful, Bermakna/Meaningful, Menggembirakan/Joyful) dan 3 Pengalaman Belajar (Memahami, Mengaplikasi, Merefleksi), serta 8 Dimensi Profil Lulusan. Jangan menggunakan istilah KI/KD K-13.",
      modulRules: "- Identitas modul mencantumkan acuan Permendikdasmen No. 10/2025 & No. 13/2025.\n- Komponen 4 (profil_lulusan) WAJIB memilih dimensi relevan dari 8 Dimensi Profil Lulusan (Keimanan & Ketakwaan terhadap Tuhan YME, Kewargaan, Penalaran Kritis, Kreativitas, Kolaborasi, Kemandirian, Kesehatan, Komunikasi).\n- Kegiatan Inti tiap pertemuan WAJIB memuat sintaks model terpilih yang dipetakan eksplisit ke tahap Memahami, Mengaplikasi, dan Merefleksi dengan prinsip Berkesadaran, Bermakna, dan Menggembirakan.\n- Diferensiasi diuraikan menjadi Konten, Proses, dan Produk; Asesmen mencakup Diagnostik/Awal, Formatif, Sumatif berbasis KKTP 4 kategori.",
      asesmenRules: "Susun butir soal yang mengukur penguasaan TP dengan penekanan pada pemahaman konseptual, aplikasi nyata, penalaran kritis (HOTS), serta rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      lkpdRules: "Susun LKPD dengan alur Pembelajaran Mendalam (Memahami konsep, Mengaplikasi dalam kasus nyata, Merefleksi pemahaman) yang selaras dengan sintaks model di Modul Ajar.",
      bahanAjarRules: "Susun Bahan Ajar yang membangun pemahaman konseptual mendalam, transfer pengetahuan ke situasi nyata, serta refleksi bermakna."
    };
  }
  if (lower.includes("12/2024") || lower.includes("merdeka nasional")) {
    return {
      id: "merdeka_12_2024",
      rawName: raw,
      shortLabel: "Kurikulum Merdeka Nasional (Permendikbudristek 12/2024)",
      lembaga: "Kemendikdasmen RI",
      regulasi: "Permendikbudristek No. 12 Tahun 2024",
      isK13: false,
      isKemenag: false,
      isDinas: true,
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: "6 Dimensi Profil Pelajar Pancasila (P5)",
      systemRules: "Kurikulum acuan adalah Kurikulum Merdeka Nasional (Permendikbudristek No. 12/2024). Gunakan struktur CP, TP, ATP, KKTP, pembelajaran berdiferensiasi (Konten, Proses, Produk), dan 6 Dimensi Profil Pelajar Pancasila (Beriman & Bertakwa kepada Tuhan YME serta Berakhlak Mulia, Berkebinekaan Global, Bergotong Royong, Mandiri, Bernalar Kritis, Kreatif). Jangan gunakan KI/KD K-13.",
      modulRules: "- Identitas modul merujuk Permendikbudristek No. 12/2024.\n- Profil lulusan memuat dimensi relevan dari 6 Dimensi Profil Pelajar Pancasila (P5).\n- Kegiatan Inti mengikuti sintaks model pembelajaran terpilih secara sistematis disertai pembelajaran berdiferensiasi (Konten, Proses, Produk).\n- Asesmen merujuk pada ketercapaian TP dan KKTP (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      asesmenRules: "Selaraskan kisi-kisi dengan TP/KKTP Kurikulum Merdeka (Permendikbudristek 12/2024), lengkapi rubrik KKTP dan tindak lanjut berdiferensiasi.",
      lkpdRules: "Susun LKPD Kurikulum Merdeka yang memfasilitasi pembelajaran aktif, diferensiasi tugas individu/kelompok, dan penguatan Profil Pelajar Pancasila.",
      bahanAjarRules: "Susun Bahan Ajar Kurikulum Merdeka yang komunikatif, kontekstual, mendukung diferensiasi belajar, dan selaras dengan Profil Pelajar Pancasila."
    };
  }
  if (lower.includes("450/2024") || lower.includes("450") && lower.includes("madrasah")) {
    return {
      id: "kma_450_2024",
      rawName: raw,
      shortLabel: "Kurikulum Merdeka Madrasah (KMA 450/2024)",
      lembaga: "Kemenag RI",
      regulasi: "KMA No. 450 Tahun 2024 tentang Pedoman Implementasi Kurikulum Madrasah",
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: false,
      isKbc: false,
      isKka: false,
      profilDimensiLabel: "Profil Pelajar Pancasila & Rahmatan lil Alamin (P5RA)",
      systemRules: "Kurikulum acuan adalah Kurikulum Merdeka Madrasah (KMA No. 450/2024). Gunakan struktur resmi CP, TP, ATP, KKTP, Modul Ajar Madrasah, serta integrasi Profil Pelajar Pancasila dan Rahmatan lil Alamin (P5RA: Ta\u2019addub, Qudwah, Muwathanah, Tawasuth, Tawazun, I\u2019tidal, Musawah, Syura, Tasamuh, Tathawwur wa Ibtikar). Jangan gunakan KI/KD K-13.",
      modulRules: "- Identitas modul merujuk KMA No. 450/2024.\n- Komponen 4 (profil_lulusan) WAJIB memadukan Dimensi Profil Pelajar Pancasila dan Nilai Rahmatan lil Alamin (P5RA).\n- Kegiatan pembelajaran mengintegrasikan sintaks model terpilih, adab islami madrasah, dan diferensiasi Konten/Proses/Produk.\n- Asesmen dan Lampiran memakai pendekatan KKTP Madrasah (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      asesmenRules: "Susun asesmen berstandar KMA 450/2024 yang mengukur TP/KKTP madrasah secara objektif dengan konteks kehidupan madrasah dan nilai P5RA.",
      lkpdRules: "Susun LKPD berstandar KMA 450/2024 dengan pembiasaan doa/adab, aktivitas kontekstual madrasah, dan refleksi nilai P5RA.",
      bahanAjarRules: "Susun Bahan Ajar MI berstandar KMA 450/2024 dengan nilai keislaman moderat (P5RA) dan bahasa ramah anak MI."
    };
  }
  if (lower.includes("6077") || lower.includes("berbasis cinta") && !lower.includes("1503")) {
    return {
      id: "kbc_6077_2025",
      rawName: raw,
      shortLabel: "Kurikulum Berbasis Cinta (KBC \xB7 Kepdirjen Pendis 6077/2025)",
      lembaga: "Kemenag RI",
      regulasi: "Kepdirjen Pendis No. 6077/2025 & KMA No. 1503/2025",
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: true,
      isKbc: true,
      isKka: false,
      profilDimensiLabel: "Panca Cinta (KBC) & P5RA",
      systemRules: "Kurikulum acuan adalah Kurikulum Berbasis Cinta (KBC) Madrasah (Kepdirjen Pendis No. 6077/2025). Gunakan struktur CP, TP, ATP, KKTP. Wajib menjiwai Panca Cinta (1. Cinta Allah & Rasul-Nya, 2. Cinta Ilmu, 3. Cinta Sesama, 4. Cinta Lingkungan, 5. Cinta Tanah Air), pendekatan empati, anti-perundungan, dan kasih sayang guru-siswa.",
      modulRules: "- Identitas modul merujuk Kepdirjen Pendis No. 6077/2025 (Kurikulum Berbasis Cinta).\n- Komponen 4 (profil_lulusan) WAJIB mencantumkan butir Panca Cinta KBC yang relevan bersama nilai P5RA.\n- Pemahaman bermakna, kegiatan pendahuluan-inti-penutup, dan refleksi WAJIB menampakkan suasana belajar penuh cinta, empati, adab, bebas perundungan, serta pengalaman Memahami\u2013Mengaplikasi\u2013Merefleksi.\n- Diferensiasi menghargai keunikan tiap anak sebagai amanah (Konten, Proses, Produk).",
      asesmenRules: "Susun asesmen ramah anak (tanpa tekanan psikologis berlebih), mengukur TP secara autentik, dan menyertakan rubrik observasi empati/Panca Cinta & KKTP.",
      lkpdRules: "Susun LKPD Kurikulum Berbasis Cinta yang mendorong kerja sama penuh empati, kepedulian sesama/lingkungan, dan refleksi hati.",
      bahanAjarRules: "Susun Bahan Ajar KBC dengan narasi hangat, kisah teladan penuh kasih sayang, dan keterkaitan dengan Panca Cinta."
    };
  }
  if (!raw || lower.includes("1503") || lower.includes("madrasah") && (lower.includes("kbc") || lower.includes("deep learning") || lower.includes("2026"))) {
    return {
      id: "kma_1503_2025",
      rawName: raw || "Kurikulum Madrasah Terbaru (KMA 1503/2025 \xB7 KBC & Deep Learning 2026/2027)",
      shortLabel: "Kemenag Terbaru \u2014 KMA 1503/2025 (Deep Learning & KBC)",
      lembaga: "Kemenag RI",
      regulasi: "KMA No. 1503/2025 (Penyempurnaan KMA 450/2024) & Kepdirjen Pendis No. 6077/2025",
      isK13: false,
      isKemenag: true,
      isDinas: false,
      isDeepLearning: true,
      isKbc: true,
      isKka: false,
      profilDimensiLabel: "8 Dimensi Profil Lulusan, P5RA & Panca Cinta (KBC)",
      systemRules: "Kurikulum acuan adalah Kurikulum Madrasah Terbaru (KMA No. 1503/2025 & Kepdirjen Pendis No. 6077/2025). Gunakan struktur CP, TP, ATP, KKTP (DILARANG memakai KI/KD K-13). Wajib memadukan: (1) Kerangka Pembelajaran Mendalam (Prinsip: Berkesadaran, Bermakna, Menggembirakan; Pengalaman Belajar: Memahami, Mengaplikasi, Merefleksi), (2) Panca Cinta KBC (Cinta Allah & Rasul, Ilmu, Sesama, Lingkungan, Tanah Air), dan (3) 8 Dimensi Profil Lulusan / P5RA.",
      modulRules: "- Identitas modul merujuk KMA No. 1503/2025 & Kepdirjen Pendis No. 6077/2025.\n- Komponen 4 (profil_lulusan) WAJIB memadukan 8 Dimensi Profil Lulusan, nilai Rahmatan lil Alamin (P5RA), dan Panca Cinta KBC yang paling relevan.\n- Komponen 13 (kegiatan_pembelajaran.inti) tiap pertemuan WAJIB mengikuti sintaks model terpilih yang terstruktur jelas ke dalam 3 tahap Pembelajaran Mendalam: Memahami (Berkesadaran/Bermakna), Mengaplikasi (Bermakna/Kontekstual), dan Merefleksi (Menggembirakan/Panca Cinta).\n- Komponen 14 (diferensiasi) wajib dibagi menjadi 1. Diferensiasi Konten, 2. Diferensiasi Proses, 3. Diferensiasi Produk.\n- Asesmen Awal, Formatif, Sumatif, dan Lampiran memakai rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      asesmenRules: "Susun Asesmen berstandar KMA 1503/2025: kisi-kisi terikat ke kode TP, soal kontekstual madrasah bernilai Panca Cinta & penalaran mendalam (termasuk HOTS bila diminta), serta rubrik KKTP 4 kategori (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
      lkpdRules: "Susun LKPD berstandar KMA 1503/2025: alur langkah kegiatan memandu siswa Memahami\u2013Mengaplikasi\u2013Merefleksi, memuat aktivitas berdiferensiasi, adab islami, dan refleksi Panca Cinta.",
      bahanAjarRules: "Susun Bahan Ajar MI berstandar KMA 1503/2025: konsep mendalam namun bahasa ramah anak MI, contoh nyata kehidupan madrasah, penguatan Panca Cinta KBC, dan latihan bertahap."
    };
  }
  return {
    id: "custom",
    rawName: raw,
    shortLabel: raw,
    lembaga: "Kustom",
    regulasi: raw,
    isK13: false,
    isKemenag: lower.includes("madrasah") || lower.includes("islam") || lower.includes("yayasan"),
    isDinas: !lower.includes("madrasah"),
    isDeepLearning: lower.includes("mendalam") || lower.includes("deep"),
    isKbc: lower.includes("cinta") || lower.includes("kbc"),
    isKka: lower.includes("koding") || lower.includes("ai"),
    profilDimensiLabel: `Profil Lulusan & Karakter sesuai "${raw}"`,
    systemRules: `Kurikulum acuan yang dipilih guru adalah "${raw}". Seluruh istilah, struktur kompetensi, kegiatan pembelajaran, karakter/profil lulusan, dan sistem penilaian WAJIB konsisten mengikuti ketentuan "${raw}".`,
    modulRules: `- Identitas modul dan daftar pustaka wajib mencantumkan acuan "${raw}".
- Susun seluruh 25 komponen secara resmi, sistematis, dan konsisten dengan sintaks model pembelajaran serta ketentuan kurikulum tersebut.`,
    asesmenRules: `Pastikan kisi-kisi, soal, kunci jawaban, dan rubrik penilaian konsisten dengan ketentuan "${raw}".`,
    lkpdRules: `Pastikan langkah kegiatan dan refleksi pada LKPD konsisten dengan ketentuan "${raw}".`,
    bahanAjarRules: `Pastikan kedalaman materi, contoh, dan latihan soal pada Bahan Ajar konsisten dengan ketentuan "${raw}".`
  };
}

// server/aiGateway.ts
import { GoogleGenAI } from "@google/genai";
import { eq as eq2 } from "drizzle-orm";

// src/utils/aiProviders.ts
var DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen";
function normalizeGeminiKeyMode(raw) {
  return raw?.trim().toLowerCase() === "custom" ? "custom" : "default";
}

// server/aiGateway.ts
var DEPRECATED_GEMINI_MODELS = /* @__PURE__ */ new Set([
  "gemini-1.5-flash",
  "gemini-1.5-pro",
  "gemini-pro",
  "gemini-2.0-flash",
  "gemini-2.0-pro",
  "gemini-2.0-flash-thinking"
]);
var ACTIVE_GEMINI_FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite"
];
function isDeprecatedGeminiModel(model) {
  const lower = model.trim().toLowerCase();
  return DEPRECATED_GEMINI_MODELS.has(lower) || lower.startsWith("gemini-1.5-") || lower.startsWith("gemini-2.0-");
}
function resolveTargetGeminiModel(requestedModel, savedModel) {
  const candidate = (requestedModel || savedModel || "").trim();
  if (!candidate || isDeprecatedGeminiModel(candidate) || !candidate.toLowerCase().includes("gemini")) {
    return DEFAULT_GEMINI_MODEL;
  }
  return candidate;
}
async function resolveUserAiConfig(params) {
  let savedKey = "";
  let savedMode = null;
  let savedModel = "";
  if (params.userId && isPostgresConfigured()) {
    try {
      const [setting] = await db.select().from(appSettings).where(eq2(appSettings.userId, params.userId)).limit(1);
      if (setting) {
        savedKey = setting.gemini_api_key?.trim() || "";
        savedMode = setting.ai_provider ? normalizeGeminiKeyMode(setting.ai_provider) : savedKey ? "custom" : "default";
        savedModel = setting.ai_model_default?.trim() || "";
      }
    } catch {
    }
  }
  const effectiveMode = params.keyMode ?? (params.overrideApiKey && params.overrideApiKey.trim() ? "custom" : savedMode ?? "default");
  const model = resolveTargetGeminiModel(params.requestedModel, savedModel);
  if (effectiveMode === "custom") {
    const customKey = params.overrideApiKey !== void 0 ? params.overrideApiKey.trim() : savedKey;
    if (!customKey) {
      throw Object.assign(
        new Error(
          "API Key Kustom Gemini belum diisi. Masukkan API Key Gemini Anda di menu Pengaturan atau pilih API Key Bawaan."
        ),
        { statusCode: 400 }
      );
    }
    return {
      apiKey: customKey,
      provider: "gemini",
      providerLabel: "Google Gemini (API Key Kustom)",
      protocol: "gemini",
      model,
      isCustomKey: true
    };
  }
  const serverKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverKey || serverKey === "MY_GEMINI_API_KEY") {
    throw Object.assign(
      new Error(
        "API Key Bawaan Gemini belum tersedia di server. Silakan pilih API Key Kustom (Gemini) di menu Pengaturan."
      ),
      { statusCode: 503 }
    );
  }
  return {
    apiKey: serverKey,
    provider: "gemini",
    providerLabel: "Google Gemini (API Key Bawaan)",
    protocol: "gemini",
    model,
    isCustomKey: false
  };
}
function createTimedAbortScope(timeoutMs, parentSignal) {
  const controller = new AbortController();
  let timedOut = false;
  const onParentAbort = () => {
    controller.abort(
      parentSignal?.reason ?? new Error("Batas waktu tunggu permintaan AI terlampaui (timeout).")
    );
  };
  if (parentSignal) {
    if (parentSignal.aborted) {
      onParentAbort();
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("Batas waktu tunggu permintaan model AI terlampaui (timeout)."));
  }, Math.max(1e3, timeoutMs));
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (parentSignal) {
        parentSignal.removeEventListener("abort", onParentAbort);
      }
    }
  };
}
function getErrorLowerMessage(err) {
  return (err instanceof Error ? err.message : String(err)).toLowerCase();
}
function isGeminiAuthError(lowerMsg) {
  return lowerMsg.includes("api_key_invalid") || lowerMsg.includes("invalid_api_key") || lowerMsg.includes("authentication_error") || lowerMsg.includes("permission_denied") || lowerMsg.includes("unauthorized") || lowerMsg.includes("403") || lowerMsg.includes("401");
}
function isGeminiQuotaError(lowerMsg) {
  return lowerMsg.includes("resource_exhausted") || lowerMsg.includes("insufficient_quota") || lowerMsg.includes("rate_limit") || lowerMsg.includes("rate limit") || lowerMsg.includes("429") || lowerMsg.includes("quota");
}
function isGeminiModelNotFoundError(lowerMsg) {
  return lowerMsg.includes("not_found") || lowerMsg.includes("model_not_found") || lowerMsg.includes("404") || lowerMsg.includes("no longer available") || lowerMsg.includes("is not found") || lowerMsg.includes("not supported for generatecontent");
}
function isGeminiTransientError(lowerMsg) {
  return lowerMsg.includes("503") || lowerMsg.includes("unavailable") || lowerMsg.includes("high demand") || lowerMsg.includes("overloaded") || lowerMsg.includes("500");
}
function isThinkingUnsupportedError(lowerMsg) {
  return (lowerMsg.includes("400") || lowerMsg.includes("invalid_argument")) && lowerMsg.includes("thinking");
}
function isGeminiTimeoutError(lowerMsg) {
  return lowerMsg.includes("abort") || lowerMsg.includes("timeout") || lowerMsg.includes("timed out") || lowerMsg.includes("waktu tunggu") || lowerMsg.includes("etimedout") || lowerMsg.includes("deadline_exceeded") || lowerMsg.includes("504");
}
async function discoverGeminiTextModels(ai, alreadyTried) {
  try {
    const pager = await ai.models.list({ config: { pageSize: 50 } });
    const candidates = [];
    for await (const item of pager) {
      const rawName = (item.name || "").replace(/^models\//, "").trim();
      if (!rawName) continue;
      const lower = rawName.toLowerCase();
      if (!lower.startsWith("gemini-")) continue;
      if (isDeprecatedGeminiModel(rawName)) continue;
      if (alreadyTried.has(rawName)) continue;
      if (lower.includes("image") || lower.includes("tts") || lower.includes("live") || lower.includes("transcribe") || lower.includes("embedding") || lower.includes("omni") || lower.includes("genie") || lower.includes("lyria") || lower.includes("decision") || lower.includes("antigravity") || lower.includes("deep-research")) {
        continue;
      }
      if (Array.isArray(item.supportedActions) && item.supportedActions.length > 0 && !item.supportedActions.includes("generateContent")) {
        continue;
      }
      candidates.push(rawName);
    }
    candidates.sort((a, b) => {
      const score = (name) => {
        const l = name.toLowerCase();
        if (l.includes("hydrogen")) return 0;
        if (l.includes("flash-lite")) return 1;
        if (l.includes("flash")) return 2;
        return 3;
      };
      return score(a) - score(b);
    });
    return candidates.slice(0, 4);
  } catch {
    return [];
  }
}
async function runGeminiWithModelFallback(params) {
  const ai = new GoogleGenAI({
    apiKey: params.apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
  const staticCandidates = Array.from(
    new Set(
      [params.primaryModel, ...ACTIVE_GEMINI_FALLBACK_MODELS].filter(
        (m) => m && !isDeprecatedGeminiModel(m)
      )
    )
  );
  const totalBudgetMs = Math.max(15e3, params.totalTimeoutMs ?? 95e3);
  const startedAt = Date.now();
  const triedModels = /* @__PURE__ */ new Set();
  let timeoutErr = null;
  let quotaErr = null;
  let transientErr = null;
  let notFoundErr = null;
  let firstErr = null;
  const attemptModel = async (m, allowThinking, perAttemptCapMs) => {
    triedModels.add(m);
    const elapsedMs = Date.now() - startedAt;
    const remainingMs = totalBudgetMs - elapsedMs;
    if (remainingMs <= 1500 || params.abortSignal?.aborted) {
      throw new Error("Batas waktu tunggu permintaan AI terlampaui (timeout).");
    }
    const effectiveTimeoutMs = Math.max(4e3, Math.min(perAttemptCapMs, remainingMs));
    const scope = createTimedAbortScope(effectiveTimeoutMs, params.abortSignal);
    try {
      const text2 = await params.invoke(ai, m, allowThinking, scope.signal);
      if (text2.trim()) {
        return text2;
      }
      return null;
    } catch (err) {
      if (scope.didTimeout()) {
        throw new Error(
          `Model ${m} melebihi batas waktu tunggu (${Math.round(effectiveTimeoutMs / 1e3)}s timeout).`
        );
      }
      const lower = getErrorLowerMessage(err);
      if (allowThinking && isThinkingUnsupportedError(lower) && !params.abortSignal?.aborted) {
        const retryScope = createTimedAbortScope(
          Math.max(4e3, totalBudgetMs - (Date.now() - startedAt)),
          params.abortSignal
        );
        try {
          const retryText = await params.invoke(ai, m, false, retryScope.signal);
          if (retryText.trim()) {
            return retryText;
          }
          return null;
        } finally {
          retryScope.cleanup();
        }
      }
      throw err;
    } finally {
      scope.cleanup();
    }
  };
  for (let idx = 0; idx < staticCandidates.length; idx++) {
    const m = staticCandidates[idx];
    const hasRemaining = idx < staticCandidates.length - 1;
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs <= 1500 || params.abortSignal?.aborted) {
      break;
    }
    const perAttemptCapMs = hasRemaining ? Math.min(32e3, Math.max(1e4, Math.floor(remainingMs * 0.5))) : remainingMs;
    try {
      const text2 = await attemptModel(m, true, perAttemptCapMs);
      if (text2) {
        return { text: text2, modelUsed: m };
      }
    } catch (err) {
      if (!firstErr) firstErr = err;
      if (params.abortSignal?.aborted) {
        throw err;
      }
      const lower = getErrorLowerMessage(err);
      if (isGeminiAuthError(lower)) {
        throw err;
      }
      if (isGeminiTimeoutError(lower)) {
        if (!timeoutErr) timeoutErr = err;
        continue;
      }
      if (isGeminiQuotaError(lower)) {
        if (!quotaErr) quotaErr = err;
        continue;
      }
      if (isGeminiTransientError(lower)) {
        if (!transientErr) transientErr = err;
        continue;
      }
      if (isGeminiModelNotFoundError(lower)) {
        if (!notFoundErr) notFoundErr = err;
        continue;
      }
      throw err;
    }
  }
  if (notFoundErr && !quotaErr && !transientErr && !timeoutErr && !params.abortSignal?.aborted) {
    const discovered = await discoverGeminiTextModels(ai, triedModels);
    for (let idx = 0; idx < discovered.length; idx++) {
      const m = discovered[idx];
      const remainingMs = totalBudgetMs - (Date.now() - startedAt);
      if (remainingMs <= 2e3 || params.abortSignal?.aborted) break;
      const capMs = idx < discovered.length - 1 ? Math.min(25e3, remainingMs) : remainingMs;
      try {
        const text2 = await attemptModel(m, false, capMs);
        if (text2) {
          return { text: text2, modelUsed: m };
        }
      } catch (err) {
        if (params.abortSignal?.aborted) throw err;
        const lower = getErrorLowerMessage(err);
        if (isGeminiAuthError(lower)) {
          throw err;
        }
        if (isGeminiTimeoutError(lower)) {
          if (!timeoutErr) timeoutErr = err;
          continue;
        }
        if (isGeminiQuotaError(lower)) {
          if (!quotaErr) quotaErr = err;
          continue;
        }
        if (isGeminiTransientError(lower)) {
          if (!transientErr) transientErr = err;
          continue;
        }
        if (isGeminiModelNotFoundError(lower)) {
          continue;
        }
        throw err;
      }
    }
  }
  throw quotaErr || transientErr || timeoutErr || notFoundErr || firstErr || new Error("Gagal menghasilkan respons dari Google Gemini.");
}
async function executeStructuredPrompt(params) {
  const result = await runGeminiWithModelFallback({
    apiKey: params.config.apiKey,
    primaryModel: params.config.model,
    totalTimeoutMs: params.timeoutMs,
    abortSignal: params.abortSignal,
    invoke: async (ai, model, allowThinking, abortSignal) => {
      const supportsThinking = allowThinking && params.thinkingConfig && (model.includes("gemini-4") || model.includes("gemini-3"));
      const response = await ai.models.generateContent({
        model,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          responseSchema: params.schema,
          abortSignal,
          ...supportsThinking ? { thinkingConfig: params.thinkingConfig } : {}
        }
      });
      return response.text ?? "";
    }
  });
  return result.text;
}
async function executePlainConnectionTest(config) {
  const result = await runGeminiWithModelFallback({
    apiKey: config.apiKey,
    primaryModel: config.model,
    totalTimeoutMs: 22e3,
    invoke: async (ai, model, _allowThinking, abortSignal) => {
      const response = await ai.models.generateContent({
        model,
        contents: 'Test connection. Reply with "OK".',
        config: { abortSignal }
      });
      return response.text ?? "";
    }
  });
  if (!result.text.trim()) {
    throw new Error("Google Gemini mengembalikan respons kosong.");
  }
  return {
    ok: true,
    provider: "gemini",
    providerLabel: config.providerLabel,
    modelUsed: result.modelUsed,
    responseSnippet: result.text.trim().slice(0, 100)
  };
}
function formatUniversalAiError(err, providerLabel = "Google Gemini") {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (isGeminiAuthError(lower)) {
    return Object.assign(
      new Error(
        `Autentikasi ${providerLabel} ditolak atau API Key tidak valid. Periksa kembali API Key Gemini Anda di menu Pengaturan atau beralih ke API Key Bawaan.`
      ),
      { statusCode: 401 }
    );
  }
  if (isGeminiQuotaError(lower)) {
    return Object.assign(
      new Error(
        `Batas penggunaan atau kuota ${providerLabel} sedang tercapai. Tunggu beberapa saat, periksa kuota API Key Gemini Anda, atau coba model yang lebih ringan.`
      ),
      { statusCode: 429 }
    );
  }
  if (isGeminiModelNotFoundError(lower)) {
    return Object.assign(
      new Error(
        `Model Gemini yang dipilih tidak tersedia untuk API Key ini (${providerLabel}). Pilih model Gemini yang didukung di menu Pengaturan.`
      ),
      { statusCode: 400 }
    );
  }
  if (isGeminiTimeoutError(lower)) {
    return Object.assign(
      new Error(
        "Permintaan ke Google Gemini melebihi batas waktu tunggu. Coba gunakan tingkat kedalaman Ringkas atau ulangi beberapa saat lagi."
      ),
      { statusCode: 504 }
    );
  }
  return new Error(`Gagal memproses permintaan ${providerLabel}: ${msg}`);
}

// server/geminiService.ts
var DEFAULT_TIMEOUT_MS = 95e3;
function resolveThinkingConfig(model, depth = "Standar", preferFast = false) {
  const lower = model.toLowerCase();
  if (!lower.includes("gemini-4") && !lower.includes("gemini-3")) {
    return void 0;
  }
  if (preferFast || depth !== "Lengkap") {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return { thinkingLevel: ThinkingLevel.MEDIUM };
}
async function withTimeout(fn, ms) {
  const controller = new AbortController();
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error("Batas waktu tunggu permintaan AI terlampaui (timeout).");
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([fn(controller.signal), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
async function callWithRetry(fn, retries = 1, timeoutMs = DEFAULT_TIMEOUT_MS, providerLabel = "AI") {
  let lastErr;
  const overallStarted = Date.now();
  for (let attempt = 0; attempt <= retries; attempt++) {
    const remainingBudgetMs = timeoutMs - (Date.now() - overallStarted);
    if (remainingBudgetMs < 5e3) {
      break;
    }
    try {
      return await withTimeout(
        (abortSignal) => fn({ abortSignal, timeoutMs: remainingBudgetMs }),
        remainingBudgetMs
      );
    } catch (err) {
      lastErr = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const retryable = msg.includes("429") || msg.includes("503") || msg.includes("500") || msg.includes("unavailable") || msg.includes("network") || msg.includes("econnreset");
      const enoughTimeLeft = Date.now() - overallStarted < timeoutMs * 0.55;
      if (!retryable || attempt === retries || !enoughTimeLeft) {
        throw formatUniversalAiError(err, providerLabel);
      }
      const backoffMs = 800 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }
  throw formatUniversalAiError(lastErr, providerLabel);
}
function depthInstruction(depth = "Standar") {
  if (depth === "Ringkas") {
    return "Kedalaman output: RINGKAS. Tulis padat, langsung ke inti, poin-poin esensial siap pakai tanpa bertele-tele.";
  }
  if (depth === "Lengkap") {
    return "Kedalaman output: LENGKAP & MENDALAM. Berikan uraian komprehensif, contoh konkret kelas MI, langkah pedagogis terperinci, dan variasi diferensiasi yang kaya.";
  }
  return "Kedalaman output: STANDAR PROFESIONAL. Seimbang antara kejelasan struktur administrasi MI dan kepraktisan penerapan di kelas.";
}
function getDocumentScope(jenisDokumen, options) {
  if (jenisDokumen === "Kalender Pendidikan") {
    return options?.semesterCakupan === "Ganjil" || options?.semesterCakupan === "Genap" ? "semester" : "annual";
  }
  if (jenisDokumen === "RPE") {
    return options?.targetRpeSemester === "1 Tahun" ? "annual" : "semester";
  }
  if (["CP", "TP", "ATP", "PROTA", "KKTP"].includes(jenisDokumen)) return "annual";
  if (jenisDokumen === "PROMES") return "semester";
  return "unit";
}
function buildContextPromptBlock(ctx, scope = "unit", unitMeta) {
  const kurikulumText = ctx.kurikulum || "Kurikulum Madrasah Terbaru (KMA 1503/2025 \xB7 KBC & Deep Learning 2026/2027)";
  const modelText = ctx.modelPembelajaran || "Pembelajaran Mendalam (Deep Learning: Memahami \u2013 Mengaplikasi \u2013 Merefleksi)";
  const metodeText = ctx.metodePembelajaran || "Eksplorasi kontekstual, diskusi kelompok, demonstrasi, dan refleksi terbimbing";
  const effectivePertemuan = unitMeta?.targetPertemuan ?? ctx.jumlahPertemuan ?? 1;
  const selectedCodes = (unitMeta?.selectedTpCodes ?? []).filter((c) => c.trim().length > 0);
  const semesterLine = scope === "annual" ? "Cakupan Waktu Dokumen: 1 TAHUN PELAJARAN PENUH (WAJIB mencakup Semester Ganjil DAN Semester Genap secara lengkap dan proporsional)" : `Semester Target: Semester ${ctx.semester || "Ganjil"}`;
  const timeLines = scope === "annual" ? [
    'Cakupan Materi Dokumen: Seluruh elemen & bab esensial dalam 1 tahun pelajaran (kecuali jika pada Konteks/TP Induk tertulis khusus 1 bab saja). Abaikan batasan "2 JP / 1 pertemuan" karena ini adalah dokumen perencanaan TAHUNAN.',
    `Materi Fokus Tambahan (opsional): ${ctx.materi || "Seluruh materi pokok 1 tahun pelajaran (Semester Ganjil & Semester Genap)"}`
  ] : scope === "semester" ? [
    `Cakupan Materi Semester ${ctx.semester || "Ganjil"}: ${ctx.materi || `Seluruh bab/topik pada Semester ${ctx.semester || "Ganjil"}`}`,
    `Rentang Bulan Wajib: ${ctx.semester === "Genap" ? "Januari, Februari, Maret, April, Mei, Juni" : "Juli, Agustus, September, Oktober, November, Desember"}`
  ] : [
    `Materi / Bab: ${ctx.materi || "-"}`,
    `Alokasi Waktu: ${ctx.alokasiWaktuJp ?? 2} JP`,
    `Jumlah Pertemuan: ${effectivePertemuan} pertemuan`
  ];
  const lines = [
    `Madrasah / Sekolah: ${ctx.madrasah || "Madrasah Ibtidaiyah"}`,
    `Guru Penyusun: ${ctx.guru || "Guru MI"}`,
    `Tahun Pelajaran: ${ctx.tahunPelajaran || "2026/2027"}`,
    semesterLine,
    `Kelas: ${ctx.kelas || "-"}`,
    `Fase: ${ctx.fase || "B"}`,
    `Mata Pelajaran: ${ctx.mapel || "-"}`,
    ...timeLines,
    `Kurikulum Acuan: ${kurikulumText}`,
    `Karakteristik Peserta Didik: ${ctx.karakteristikSiswa || "Peserta didik MI dengan gaya belajar visual, auditori, dan kinestetik yang beragam."}`,
    `Model Pembelajaran Terpilih: ${modelText}`,
    `Metode Pembelajaran: ${metodeText}`,
    scope === "unit" ? `INSTRUKSI SINTAKS MODEL & PERTEMUAN: Susun kegiatan inti secara eksplisit mengikuti tahapan sintaks pedagogis dari model "${modelText}" dengan metode "${metodeText}". Jika menyusun Modul Ajar, jumlah elemen array kegiatan_pembelajaran HARUS tepat ${effectivePertemuan} pertemuan dengan topik berurutan.` : `INSTRUKSI KESINAMBUNGAN & SINTAKS MODEL: Selaraskan kompetensi dengan model "${modelText}" dan metode "${metodeText}" serta jaga kesesuaian 100% dengan dokumen sumber induk.`
  ];
  if (scope === "unit" && selectedCodes.length > 0) {
    lines.push(
      `ATURAN MUTLAK KESESUAIAN TP & ATP (${selectedCodes.length} BUTIR TP TERPILIH):
- Kode TP wajib yang menjadi acuan modul ini: ${selectedCodes.join(", ")}.
- Komponen 9 (tujuan_pembelajaran) WAJIB menuliskan SELURUH ${selectedCodes.length} butir TP tersebut lengkap dengan kode TP masing-masing (format bernomor 1. [KODE_TP] ... s.d. ${selectedCodes.length}. [...]) secara konsisten dengan dokumen sumber TP/ATP. DILARANG memangkas, melewatkan, atau menambah kode TP di luar daftar ini.
- Komponen 13 (kegiatan_pembelajaran) WAJIB berisi TEPAT ${effectivePertemuan} pertemuan berurutan (pertemuan_ke: 1..${effectivePertemuan}), dan setiap field "topik" harus menuliskan kode TP yang dibelajarkan pada pertemuan tersebut.`
    );
  }
  if (ctx.referensiCp) lines.push(`Referensi CP:
${ctx.referensiCp}`);
  if (ctx.tujuanPembelajaran) lines.push(`Tujuan Pembelajaran Acuan:
${ctx.tujuanPembelajaran}`);
  if (ctx.catatanTambahan) lines.push(`Catatan Tambahan Guru:
${ctx.catatanTambahan}`);
  if (ctx.sourceContentText) {
    lines.push(
      `
=== DOKUMEN SUMBER / INDUK TERKAIT (WAJIB MENJADI ACUAN UTAMA & JAGA KESINAMBUNGAN 100%) ===
${ctx.sourceContentText.slice(0, 12e3)}`
    );
  }
  if (ctx.referenceTexts && ctx.referenceTexts.length > 0) {
    lines.push("\nDokumen Referensi Terunggah:");
    ctx.referenceTexts.slice(0, 5).forEach((ref, idx) => {
      lines.push(
        `[Referensi ${idx + 1}: ${ref.title}]
${ref.summary ? `Ringkasan: ${ref.summary.slice(0, 1200)}
` : ""}Kutipan:
${ref.excerpt.slice(0, 2500)}`
      );
    });
  }
  return lines.join("\n");
}
function buildMiSystemInstruction(kurikulum, fase) {
  const profile = resolveCurriculumProfile(kurikulum);
  const faseGuide = fase === "A" ? "Peserta didik Fase A (Kelas 1\u20132 SD/MI, usia 7\u20138 tahun): gunakan bahasa Indonesia sangat sederhana, konkret, menyenangkan, instruksi singkat, bertahap, serta dekat dengan keseharian anak." : fase === "C" ? "Peserta didik Fase C (Kelas 5\u20136 SD/MI, usia 11\u201312 tahun): gunakan bahasa komunikatif, latih penalaran kritis, analisis kontekstual, kolaborasi, serta pengaitan nilai karakter/keislaman dengan kehidupan nyata." : "Peserta didik Fase B (Kelas 3\u20134 SD/MI, usia 9\u201310 tahun): gunakan bahasa jelas, kontekstual, eksploratif, dan mendorong kerja sama serta pemahaman bermakna.";
  const persona = profile.isDinas && !profile.isKemenag ? "Anda adalah Pakar Teknologi Kurikulum dan Guru Senior SD/MI sesuai standar Kemendikdasmen RI." : "Anda adalah Pakar Teknologi Kurikulum dan Guru Senior Madrasah Ibtidaiyah (MI) sesuai standar Kementerian Agama RI.";
  return [
    persona,
    `Regulasi / Acuan Resmi Aktif: ${profile.rawName} (${profile.regulasi}).`,
    "Seluruh output wajib berbahasa Indonesia yang baku, pedagogis, terstruktur profesional, berkarakter mulia, dan siap dicetak sebagai perangkat ajar resmi guru.",
    "ATURAN FORMAT BERSIH: Tulis narasi siap cetak tanpa sintaks Markdown mentah. DILARANG memakai tanda **bintang ganda**, ### heading, atau blok kode ``` di dalam nilai string JSON. Gunakan penomoran 1., 2., 3. atau baris baru yang terstruktur.",
    faseGuide,
    profile.systemRules,
    "Jika menyusun mata pelajaran PAI & Bahasa Arab (Al-Quran Hadis, Akidah Akhlak, Fikih, SKI, Bahasa Arab), sertakan nilai-nilai keislaman dan adab yang autentik dan ramah anak MI.",
    "Pastikan seluruh bagian saling konsisten antara acuan kurikulum, tujuan pembelajaran, materi, sintaks model pembelajaran, kegiatan inti, dan asesmen."
  ].join(" ");
}
function cleanMarkdownText(str) {
  return str.replace(/^#{1,6}\s+/gm, "").replace(/\*\*([^*\n]+)\*\*/g, "$1").replace(/__([^_\n]+)__/g, "$1").replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, "").trim();
}
function sanitizeStructuredStrings(val) {
  if (typeof strOrVal(val) === "string") {
    return cleanMarkdownText(val);
  }
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeStructuredStrings(item));
  }
  if (val && typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = sanitizeStructuredStrings(v);
    }
    return out;
  }
  return val;
}
function strOrVal(v) {
  return typeof v === "string" ? v : null;
}
function parseJsonSafe(rawText, validator, contextLabel) {
  if (!rawText || !rawText.trim()) {
    throw new Error(`AI mengembalikan respons kosong saat menyusun ${contextLabel}.`);
  }
  let parsed;
  const cleaned = rawText.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        throw new Error(`Format JSON hasil AI untuk ${contextLabel} tidak valid. Silakan coba generate ulang.`);
      }
    } else {
      throw new Error(`Format JSON hasil AI untuk ${contextLabel} tidak valid. Silakan coba generate ulang.`);
    }
  }
  const result = validator.safeParse(parsed);
  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new Error(
      `Validasi struktur ${contextLabel} gagal (${firstIssue?.path.join(".") || "root"}: ${firstIssue?.message || "struktur tidak sesuai"}).`
    );
  }
  return result.data;
}
var cpOutputZod = z2.object({
  judul: z2.string().min(3),
  ringkasan_cp: z2.string().min(5),
  elemen_cp: z2.array(
    z2.object({
      elemen: z2.string().min(2),
      capaian: z2.string().min(5)
    })
  ).min(1)
});
var tpOutputZod = z2.object({
  judul: z2.string().min(3),
  materi_pokok: z2.string().min(2),
  items: z2.array(
    z2.object({
      kode_tp: z2.string().min(1),
      materi: z2.string().min(2),
      tujuan: z2.string().min(5),
      kata_kerja_operasional: z2.string().min(2),
      indikator: z2.string().min(3),
      estimasi_jp: z2.number().min(0).max(200).transform((n) => Math.round(n))
    })
  ).min(1)
});
var atpOutputZod = z2.object({
  judul: z2.string().min(3),
  total_jp: z2.number().min(0).transform((n) => Math.round(n)),
  catatan_alur: z2.string(),
  items: z2.array(
    z2.object({
      urutan: z2.number().min(0).transform((n) => Math.max(1, Math.round(n))),
      kode_tp: z2.string().min(1),
      tujuan: z2.string().min(5),
      materi: z2.string().min(2),
      semester: z2.enum(["Ganjil", "Genap"]),
      alokasi_jp: z2.number().min(0).max(200).transform((n) => Math.round(n)),
      prasyarat: z2.string(),
      profil_lulusan: z2.string()
    })
  ).min(1)
});
var protaOutputZod = z2.object({
  judul: z2.string().min(3),
  total_jp_tahunan: z2.number().min(0).transform((n) => Math.round(n)),
  rows: z2.array(
    z2.object({
      semester: z2.enum(["Ganjil", "Genap"]),
      no: z2.number().min(0).transform((n) => Math.max(1, Math.round(n))),
      materi_pokok: z2.string().min(2),
      tujuan_pembelajaran: z2.string().min(5),
      alokasi_jp: z2.number().min(0).max(200).transform((n) => Math.round(n)),
      keterangan: z2.string()
    })
  ).min(1)
});
var promesOutputZod = z2.object({
  judul: z2.string().min(3),
  hari_efektif: z2.number().min(1).transform((n) => Math.max(1, Math.round(n))),
  total_jp: z2.number().min(0).transform((n) => Math.round(n)),
  rows: z2.array(
    z2.object({
      no: z2.number().min(0).transform((n) => Math.max(1, Math.round(n))),
      materi_pokok: z2.string().min(2),
      tujuan_pembelajaran: z2.string().min(5),
      alokasi_jp: z2.number().min(0).max(200).transform((n) => Math.round(n)),
      bulan: z2.string().min(1),
      minggu_efektif: z2.string().min(1)
    })
  ).min(1)
});
var kktpOutputZod = z2.object({
  judul: z2.string().min(3),
  rows: z2.array(
    z2.object({
      kode_tp: z2.string().min(1),
      tujuan_pembelajaran: z2.string().min(5),
      indikator_ketercapaian: z2.string().min(3),
      bukti_asesmen: z2.string().min(3),
      deskripsi_kriteria: z2.string().min(5),
      kategori_belum_muncul: z2.string(),
      kategori_mulai_muncul: z2.string(),
      kategori_cakap: z2.string(),
      kategori_mahir: z2.string()
    })
  ).min(1)
});
var kaldikOutputZod = z2.object({
  judul: z2.string().min(3),
  total_hari_efektif_ganjil: z2.number().min(0).transform((n) => Math.round(n)),
  total_hari_efektif_genap: z2.number().min(0).transform((n) => Math.round(n)),
  total_pekan_efektif_ganjil: z2.number().min(0).transform((n) => Math.round(n)),
  total_pekan_efektif_genap: z2.number().min(0).transform((n) => Math.round(n)),
  rekap_bulanan: z2.array(
    z2.object({
      semester: z2.enum(["Ganjil", "Genap"]),
      bulan: z2.string().min(2),
      tahun: z2.string().min(2),
      jumlah_hari_kalender: z2.number().min(1).max(31).transform((n) => Math.round(n)),
      hari_minggu_libur: z2.number().min(0).max(31).transform((n) => Math.round(n)),
      hari_libur_khusus: z2.number().min(0).max(31).transform((n) => Math.round(n)),
      hari_efektif: z2.number().min(0).max(31).transform((n) => Math.round(n)),
      jumlah_pekan: z2.number().min(1).max(6).transform((n) => Math.round(n)),
      pekan_tidak_efektif: z2.number().min(0).max(6).transform((n) => Math.round(n)),
      pekan_efektif: z2.number().min(0).max(6).transform((n) => Math.round(n)),
      kegiatan_madrasah: z2.string()
    })
  ).min(1),
  agenda_penting: z2.array(
    z2.object({
      tanggal: z2.string().min(2),
      kegiatan: z2.string().min(2),
      semester: z2.enum(["Ganjil", "Genap"]),
      kategori: z2.enum(["Libur", "Asesmen", "Keagamaan", "Kegiatan Madrasah"])
    })
  ).min(1),
  catatan: z2.string()
});
var rpeOutputZod = z2.object({
  judul: z2.string().min(3),
  jp_per_minggu: z2.number().min(1).max(20).transform((n) => Math.round(n)),
  total_pekan: z2.number().min(1).transform((n) => Math.round(n)),
  pekan_tidak_efektif: z2.number().min(0).transform((n) => Math.round(n)),
  pekan_efektif: z2.number().min(0).transform((n) => Math.round(n)),
  total_jam_efektif: z2.number().min(0).transform((n) => Math.round(n)),
  jam_cadangan: z2.number().min(0).transform((n) => Math.round(n)),
  jam_pembelajaran_efektif: z2.number().min(0).transform((n) => Math.round(n)),
  hari_efektif: z2.number().min(1).transform((n) => Math.round(n)),
  rincian_bulanan: z2.array(
    z2.object({
      semester: z2.enum(["Ganjil", "Genap"]),
      bulan: z2.string().min(2),
      jumlah_pekan: z2.number().min(1).max(6).transform((n) => Math.round(n)),
      pekan_tidak_efektif: z2.number().min(0).max(6).transform((n) => Math.round(n)),
      pekan_efektif: z2.number().min(0).max(6).transform((n) => Math.round(n)),
      keterangan: z2.string()
    })
  ).min(1),
  rincian_tidak_efektif: z2.array(
    z2.object({
      semester: z2.enum(["Ganjil", "Genap"]),
      bulan: z2.string().min(2),
      kegiatan: z2.string().min(2),
      jumlah_pekan: z2.number().min(0).max(10).transform((n) => Math.round(n))
    })
  ).min(1),
  distribusi_materi: z2.array(
    z2.object({
      no: z2.number().min(0).transform((n) => Math.max(1, Math.round(n))),
      semester: z2.enum(["Ganjil", "Genap"]),
      materi_pokok: z2.string().min(2),
      jumlah_pekan: z2.number().min(1).max(30).transform((n) => Math.round(n)),
      alokasi_jp: z2.number().min(1).max(200).transform((n) => Math.round(n)),
      bulan_pelaksanaan: z2.string().min(2)
    })
  ).min(1),
  catatan: z2.string()
});
var modulAjarOutputZod = z2.object({
  judul: z2.string().min(3),
  identitas_modul: z2.string().min(5),
  kompetensi_awal: z2.string().min(5),
  karakteristik_peserta_didik: z2.string().min(5),
  profil_lulusan: z2.array(z2.string()).min(1),
  sarana_prasarana: z2.string().min(3),
  target_peserta_didik: z2.string().min(3),
  model_pembelajaran: z2.string().min(2),
  metode_pembelajaran: z2.string().min(2),
  tujuan_pembelajaran: z2.string().min(5),
  pemahaman_bermakna: z2.string().min(5),
  pertanyaan_pemantik: z2.array(z2.string()).min(1),
  persiapan_pembelajaran: z2.string().min(5),
  kegiatan_pembelajaran: z2.array(
    z2.object({
      pertemuan_ke: z2.number().int().min(1),
      topik: z2.string().min(2),
      pendahuluan: z2.string().min(5),
      inti: z2.string().min(10),
      penutup: z2.string().min(5)
    })
  ).min(1),
  diferensiasi: z2.string().min(5),
  asesmen_awal: z2.string().min(3),
  asesmen_formatif: z2.string().min(3),
  asesmen_sumatif: z2.string().min(3),
  pengayaan_remedial: z2.string().min(5),
  refleksi_guru: z2.string().min(3),
  refleksi_peserta_didik: z2.string().min(3),
  lkpd_ringkas: z2.string().min(5),
  bahan_bacaan: z2.string().min(5),
  glosarium: z2.array(
    z2.object({
      istilah: z2.string().min(1),
      arti: z2.string().min(2)
    })
  ).min(1),
  daftar_pustaka: z2.array(z2.string()).min(1),
  lampiran: z2.string().min(3)
});
var teacherJournalOutputZod = z2.object({
  judul: z2.string().min(3),
  entries: z2.array(
    z2.object({
      kolom_utama: z2.string().min(1),
      waktu_atau_kode: z2.string(),
      uraian: z2.string().min(3),
      status_atau_nilai: z2.string(),
      catatan: z2.string()
    })
  ).min(1),
  catatan_naratif: z2.string().min(5),
  rekomendasi_tindak_lanjut: z2.string().min(5)
});
var assessmentOutputZod = z2.object({
  judul: z2.string().min(3),
  materi_pokok: z2.string().min(2),
  kisi_kisi: z2.array(
    z2.object({
      nomor_soal: z2.number().int().min(1),
      tujuan_pembelajaran: z2.string().min(3),
      indikator_soal: z2.string().min(3),
      bentuk_soal: z2.string().min(2),
      level_kognitif: z2.string().min(2),
      materi: z2.string().min(2)
    })
  ).min(1),
  questions: z2.array(
    z2.object({
      nomor_soal: z2.number().int().min(1),
      bentuk_soal: z2.string().min(2),
      level_kognitif: z2.string().min(2),
      indikator_soal: z2.string().min(3),
      tujuan_pembelajaran: z2.string().min(3),
      pertanyaan: z2.string().min(5),
      opsi_jawaban: z2.array(z2.string()),
      pasangan_menjodohkan: z2.array(
        z2.object({
          kiri: z2.string(),
          kanan: z2.string()
        })
      ),
      kunci_jawaban: z2.string().min(1),
      pembahasan: z2.string().min(3),
      skor_maksimal: z2.number().int().min(1)
    })
  ).min(1),
  rubrik_penilaian: z2.string().min(5),
  pedoman_penskoran: z2.string().min(5),
  analisis_hasil: z2.string().min(5)
});
var worksheetOutputZod = z2.object({
  judul: z2.string().min(3),
  identitas_siswa: z2.string().min(3),
  tujuan_pembelajaran: z2.string().min(5),
  petunjuk_pengerjaan: z2.string().min(5),
  alat_bahan: z2.array(z2.string()).min(1),
  materi_singkat: z2.string().min(10),
  langkah_kegiatan: z2.array(z2.string()).min(1),
  aktivitas_individu: z2.string().min(5),
  aktivitas_kelompok: z2.string().min(5),
  pertanyaan_panduan: z2.array(z2.string()).min(1),
  kesimpulan: z2.string().min(5),
  refleksi_siswa: z2.string().min(5)
});
var teachingMaterialOutputZod = z2.object({
  judul: z2.string().min(3),
  bab_materi: z2.string().min(2),
  ringkasan_materi: z2.string().min(10),
  penjelasan_konsep: z2.string().min(20),
  contoh_penerapan: z2.string().min(10),
  aktivitas_belajar: z2.string().min(5),
  latihan_soal: z2.array(
    z2.object({
      soal: z2.string().min(5),
      petunjuk_jawaban: z2.string().min(3)
    })
  ).min(1),
  glosarium: z2.array(
    z2.object({
      istilah: z2.string().min(1),
      arti: z2.string().min(2)
    })
  ).min(1),
  rangkuman: z2.string().min(5),
  refleksi: z2.string().min(5)
});
var analysisOutputZod = z2.object({
  summary: z2.string().min(10),
  key_points: z2.array(z2.string()).min(1),
  detected_subject: z2.string(),
  detected_fase: z2.string(),
  alignment_notes: z2.string()
});
function getDocumentSchemaAndValidator(jenisDokumen) {
  switch (jenisDokumen) {
    case "CP":
      return {
        validator: cpOutputZod,
        promptDirective: "Susun Capaian Pembelajaran (CP) resmi untuk 1 Fase utuh (mencakup seluruh elemen kompetensi dalam 1 tahun pelajaran penuh, Semester Ganjil dan Genap) sesuai mata pelajaran, kelas, fase (A/B/C), dan kurikulum. Jika tersedia Referensi CP atau Dokumen Referensi Terunggah, JADIKAN acuan utama tanpa mencampur mata pelajaran/fase lain. Uraikan setiap elemen CP secara lengkap dan terstruktur beserta ringkasan umum CP.",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            ringkasan_cp: { type: Type.STRING },
            elemen_cp: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  elemen: { type: Type.STRING },
                  capaian: { type: Type.STRING }
                },
                required: ["elemen", "capaian"]
              }
            }
          },
          required: ["judul", "ringkasan_cp", "elemen_cp"]
        }
      };
    case "TP":
      return {
        validator: tpOutputZod,
        promptDirective: 'Turunkan Tujuan Pembelajaran (TP) secara langsung dan konsisten dari Dokumen Sumber / Referensi CP. JIKA cakupan adalah 1 tahun pelajaran penuh (tidak dibatasi khusus 1 bab saja), WAJIB turunkan minimal 8\u201312 butir TP yang mencakup SELURUH materi Semester Ganjil DAN Semester Genap secara seimbang, dan tandai kelompok materinya dengan jelas (misal: "Bab 1 (Ganjil): ...", "Bab 4 (Genap): ..."). Setiap butir TP wajib menggunakan Kata Kerja Operasional (KKO Taksonomi Bloom/Anderson) yang terukur, indikator pencapaian spesifik, kode TP berurutan (TP-1, TP-2, dst.), dan estimasi JP realistis (6\u201318 JP per TP untuk perencanaan tahunan agar total JP setara 1 tahun pelajaran).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            materi_pokok: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kode_tp: { type: Type.STRING },
                  materi: { type: Type.STRING },
                  tujuan: { type: Type.STRING },
                  kata_kerja_operasional: { type: Type.STRING },
                  indikator: { type: Type.STRING },
                  estimasi_jp: { type: Type.INTEGER }
                },
                required: ["kode_tp", "materi", "tujuan", "kata_kerja_operasional", "indikator", "estimasi_jp"]
              }
            }
          },
          required: ["judul", "materi_pokok", "items"]
        }
      };
    case "ATP":
      return {
        validator: atpOutputZod,
        promptDirective: 'Susun Alur Tujuan Pembelajaran (ATP) untuk SATU TAHUN PELAJARAN PENUH (WAJIB mencakup BOTH semester "Ganjil" DAN semester "Genap" secara seimbang, misal minimal 3-6 TP di Semester Ganjil dan 3-6 TP di Semester Genap) dengan tetap menjaga KESINAMBUNGAN dengan Dokumen Sumber TP dan CP induk: (1) jika tersedia TP induk, pertahankan kode_tp dan kembangkan agar genap 1 tahun (atau gunakan seluruh TP jika sudah 1 tahun), (2) urutkan secara progresif dari konsep sederhana/konkret menuju kompleks dengan urutan 1..N, (3) distribusikan secara realistis antara semester "Ganjil" dan "Genap" dengan alokasi JP realistis (misal total ~72\u2013144 JP/tahun atau ~36\u201372 JP per semester, bukan 2 JP total!), (4) isi prasyarat antar-TP secara konkret dan profil_lulusan (8 Dimensi Profil Lulusan / P5RA), serta jelaskan rasional alur & kesinambungannya dengan CP/TP dalam catatan_alur.',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_jp: { type: Type.INTEGER },
            catatan_alur: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  urutan: { type: Type.INTEGER },
                  kode_tp: { type: Type.STRING },
                  tujuan: { type: Type.STRING },
                  materi: { type: Type.STRING },
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  alokasi_jp: { type: Type.INTEGER },
                  prasyarat: { type: Type.STRING },
                  profil_lulusan: { type: Type.STRING }
                },
                required: ["urutan", "kode_tp", "tujuan", "materi", "semester", "alokasi_jp", "prasyarat", "profil_lulusan"]
              }
            }
          },
          required: ["judul", "total_jp", "catatan_alur", "items"]
        }
      };
    case "PROTA":
      return {
        validator: protaOutputZod,
        promptDirective: 'Susun Program Tahunan (PROTA) LENGKAP 1 TAHUN PELAJARAN yang WAJIB memuat baris untuk BOTH semester "Ganjil" DAN semester "Genap" (masing-masing minimal 3-5 materi pokok yang realistis, total ~18 minggu efektif per semester, misal total_jp_tahunan 72\u2013144 JP atau selaras dengan total_jp ATP induk). JANGAN PERNAH hanya menghasilkan satu semester saja! Jika Dokumen Sumber ATP ada, selaraskan seluruh materi pokok, tujuan pembelajaran, pembagian Semester Ganjil dan Genap, serta alokasi JP-nya secara konsisten. Isi kolom keterangan dengan pekan efektif/rencana asesmen (misal: Pekan 1\u20134 Juli / STS / SAS).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_jp_tahunan: { type: Type.INTEGER },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  no: { type: Type.INTEGER },
                  materi_pokok: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  alokasi_jp: { type: Type.INTEGER },
                  keterangan: { type: Type.STRING }
                },
                required: ["semester", "no", "materi_pokok", "tujuan_pembelajaran", "alokasi_jp", "keterangan"]
              }
            }
          },
          required: ["judul", "total_jp_tahunan", "rows"]
        }
      };
    case "PROMES":
      return {
        validator: promesOutputZod,
        promptDirective: "Susun Program Semester (PROMES) LENGKAP khusus untuk Semester Target yang diminta (Ganjil: Juli\u2013Desember; Genap: Januari\u2013Juni). Ambil seluruh materi pokok, tujuan pembelajaran, dan alokasi JP yang sesuai dengan semester tersebut dari PROTA/ATP induk (jangan campur materi semester lain), lalu distribusikan secara kronologis dan realistis ke seluruh bulan efektif dalam semester tersebut beserta rincian minggu efektifnya (misal: Minggu 1\u20133). Untuk baris kegiatan evaluasi (STS/SAS/Remedial), alokasi_jp dapat diisi 0 atau sesuai JP pelaksanaannya.",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            hari_efektif: { type: Type.INTEGER },
            total_jp: { type: Type.INTEGER },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  no: { type: Type.INTEGER },
                  materi_pokok: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  alokasi_jp: { type: Type.INTEGER },
                  bulan: { type: Type.STRING },
                  minggu_efektif: { type: Type.STRING }
                },
                required: ["no", "materi_pokok", "tujuan_pembelajaran", "alokasi_jp", "bulan", "minggu_efektif"]
              }
            }
          },
          required: ["judul", "hari_efektif", "total_jp", "rows"]
        }
      };
    case "KKTP":
      return {
        validator: kktpOutputZod,
        promptDirective: "Susun Kriteria Ketercapaian Tujuan Pembelajaran (KKTP) 1 baris untuk setiap kode_tp dari TP induk (pertahankan kode_tp dan rumusan tujuan pembelajaran yang sama; jika tidak ada TP induk, buat 6-8 kriteria mencakup Semester Ganjil dan Genap): tentukan indikator ketercapaian terukur, bukti asesmen konkret, deskripsi kriteria sesuai pendekatan terpilih (Deskripsi Kriteria / Rubrik / Interval Nilai + KKM), serta 4 kategori capaian operasional (Belum Muncul, Mulai Muncul, Cakap, Mahir).",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            rows: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kode_tp: { type: Type.STRING },
                  tujuan_pembelajaran: { type: Type.STRING },
                  indikator_ketercapaian: { type: Type.STRING },
                  bukti_asesmen: { type: Type.STRING },
                  deskripsi_kriteria: { type: Type.STRING },
                  kategori_belum_muncul: { type: Type.STRING },
                  kategori_mulai_muncul: { type: Type.STRING },
                  kategori_cakap: { type: Type.STRING },
                  kategori_mahir: { type: Type.STRING }
                },
                required: [
                  "kode_tp",
                  "tujuan_pembelajaran",
                  "indikator_ketercapaian",
                  "bukti_asesmen",
                  "deskripsi_kriteria",
                  "kategori_belum_muncul",
                  "kategori_mulai_muncul",
                  "kategori_cakap",
                  "kategori_mahir"
                ]
              }
            }
          },
          required: ["judul", "rows"]
        }
      };
    case "Kalender Pendidikan":
      return {
        validator: kaldikOutputZod,
        promptDirective: 'Susun Kalender Pendidikan Madrasah Ibtidaiyah (Kemenag RI / Kemendikdasmen) yang akurat, matematis konsisten, dan siap dicetak: (1) Jika cakupan "1 Tahun", wajib memuat 12 bulan lengkap dari Juli\u2013Desember (Semester Ganjil) dan Januari\u2013Juni (Semester Genap) sesuai Tahun Pelajaran; jika cakupan "Ganjil" saja muat Juli\u2013Desember; jika "Genap" saja muat Januari\u2013Juni. (2) Pada setiap baris rekap_bulanan, pastikan hari_efektif = jumlah_hari_kalender - hari_minggu_libur - hari_libur_khusus (perhatikan apakah hari sekolah 5 hari Senin-Jumat sehingga hari_minggu_libur mencakup Sabtu+Minggu = 8-10 hari, atau 6 hari Senin-Sabtu = 4-5 hari Minggu), dan pekan_efektif = jumlah_pekan - pekan_tidak_efektif. (3) Isi agenda_penting secara realistis khas Madrasah Ibtidaiyah (MATSAMA/MPLS, 17 Agustus, PHBI Maulid/Isra Miraj/Idul Fitri/Idul Adha, PTS/STS, PAS/SAS, Classmeeting, Pembagian Rapor, Libur Semester, Awal Ramadhan, Asesmen Madrasah kelas VI).',
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            total_hari_efektif_ganjil: { type: Type.INTEGER },
            total_hari_efektif_genap: { type: Type.INTEGER },
            total_pekan_efektif_ganjil: { type: Type.INTEGER },
            total_pekan_efektif_genap: { type: Type.INTEGER },
            rekap_bulanan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  bulan: { type: Type.STRING },
                  tahun: { type: Type.STRING },
                  jumlah_hari_kalender: { type: Type.INTEGER },
                  hari_minggu_libur: { type: Type.INTEGER },
                  hari_libur_khusus: { type: Type.INTEGER },
                  hari_efektif: { type: Type.INTEGER },
                  jumlah_pekan: { type: Type.INTEGER },
                  pekan_tidak_efektif: { type: Type.INTEGER },
                  pekan_efektif: { type: Type.INTEGER },
                  kegiatan_madrasah: { type: Type.STRING }
                },
                required: [
                  "semester",
                  "bulan",
                  "tahun",
                  "jumlah_hari_kalender",
                  "hari_minggu_libur",
                  "hari_libur_khusus",
                  "hari_efektif",
                  "jumlah_pekan",
                  "pekan_tidak_efektif",
                  "pekan_efektif",
                  "kegiatan_madrasah"
                ]
              }
            },
            agenda_penting: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  tanggal: { type: Type.STRING },
                  kegiatan: { type: Type.STRING },
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  kategori: {
                    type: Type.STRING,
                    enum: ["Libur", "Asesmen", "Keagamaan", "Kegiatan Madrasah"]
                  }
                },
                required: ["tanggal", "kegiatan", "semester", "kategori"]
              }
            },
            catatan: { type: Type.STRING }
          },
          required: [
            "judul",
            "total_hari_efektif_ganjil",
            "total_hari_efektif_genap",
            "total_pekan_efektif_ganjil",
            "total_pekan_efektif_genap",
            "rekap_bulanan",
            "agenda_penting",
            "catatan"
          ]
        }
      };
    case "RPE":
      return {
        validator: rpeOutputZod,
        promptDirective: "Susun Rincian Pekan Efektif (RPE) Madrasah Ibtidaiyah yang sinkron 100% dengan Kalender Pendidikan Induk (jika tersedia) dan beban JP/minggu mata pelajaran: (1) Muat rincian_bulanan seluruh bulan pada cakupan semester (Ganjil: Juli\u2013Desember; Genap: Januari\u2013Juni; atau 1 Tahun lengkap jika diminta) beserta jumlah_pekan, pekan_tidak_efektif, pekan_efektif, dan keterangan kegiatan. (2) Muat rincian_tidak_efektif yang jumlah pekan-nya TEPAT sama dengan total pekan_tidak_efektif pada rincian_bulanan (misal: MATSAMA, STS, SAS/PAS, Classmeeting, Libur Semester/Ramadhan). (3) Hitung secara konsisten: total_jam_efektif = pekan_efektif \xD7 jp_per_minggu; jam_pembelajaran_efektif = total_jam_efektif - jam_cadangan. (4) Distribusikan jam_pembelajaran_efektif pada tabel distribusi_materi per bab/materi pokok sehingga jumlah alokasi_jp selaras dengan jam_pembelajaran_efektif.",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            jp_per_minggu: { type: Type.INTEGER },
            total_pekan: { type: Type.INTEGER },
            pekan_tidak_efektif: { type: Type.INTEGER },
            pekan_efektif: { type: Type.INTEGER },
            total_jam_efektif: { type: Type.INTEGER },
            jam_cadangan: { type: Type.INTEGER },
            jam_pembelajaran_efektif: { type: Type.INTEGER },
            hari_efektif: { type: Type.INTEGER },
            rincian_bulanan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  bulan: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER },
                  pekan_tidak_efektif: { type: Type.INTEGER },
                  pekan_efektif: { type: Type.INTEGER },
                  keterangan: { type: Type.STRING }
                },
                required: [
                  "semester",
                  "bulan",
                  "jumlah_pekan",
                  "pekan_tidak_efektif",
                  "pekan_efektif",
                  "keterangan"
                ]
              }
            },
            rincian_tidak_efektif: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  bulan: { type: Type.STRING },
                  kegiatan: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER }
                },
                required: ["semester", "bulan", "kegiatan", "jumlah_pekan"]
              }
            },
            distribusi_materi: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  no: { type: Type.INTEGER },
                  semester: { type: Type.STRING, enum: ["Ganjil", "Genap"] },
                  materi_pokok: { type: Type.STRING },
                  jumlah_pekan: { type: Type.INTEGER },
                  alokasi_jp: { type: Type.INTEGER },
                  bulan_pelaksanaan: { type: Type.STRING }
                },
                required: ["no", "semester", "materi_pokok", "jumlah_pekan", "alokasi_jp", "bulan_pelaksanaan"]
              }
            },
            catatan: { type: Type.STRING }
          },
          required: [
            "judul",
            "jp_per_minggu",
            "total_pekan",
            "pekan_tidak_efektif",
            "pekan_efektif",
            "total_jam_efektif",
            "jam_cadangan",
            "jam_pembelajaran_efektif",
            "hari_efektif",
            "rincian_bulanan",
            "rincian_tidak_efektif",
            "distribusi_materi",
            "catatan"
          ]
        }
      };
    case "Modul Ajar":
      return {
        validator: modulAjarOutputZod,
        promptDirective: "Susun Modul Ajar SD/MI LENGKAP 25 komponen berstandar resmi dan siap cetak tanpa markdown mentah (** atau ###): (1) Identitas modul terstruktur baris per baris (Nama Penyusun, Madrasah, Mata Pelajaran, Fase/Kelas, Semester/Tahun Pelajaran, Alokasi Waktu, Kode TP/ATP Acuan), (2) Kompetensi awal, (3) Karakteristik peserta didik, (4) Dimensi Profil Lulusan / P5RA / Panca Cinta KBC sesuai kurikulum terpilih, (5) Sarana prasarana konkret, (6) Target peserta didik, (7) Model pembelajaran (wajib persis model terpilih), (8) Metode pembelajaran, (9) Tujuan pembelajaran: CANTUMKAN SELURUH TP dari dokumen acuan/konteks beserta kode TP dan indikatornya dengan jumlah butir PERSIS sama (format bernomor 1. [KODE_TP] ...), (10) Pemahaman bermakna, (11) Pertanyaan pemantik (3\u20135 butir), (12) Persiapan pembelajaran, (13) Kegiatan pembelajaran per pertemuan sebanyak tepat jumlah pertemuan yang diminta \u2014 setiap pertemuan memuat topik berlabel [KODE_TP], Pendahuluan (salam, doa, presensi, apersepsi, penyampaian tujuan, estimasi menit), Kegiatan Inti (langkah bernomor sesuai sintaks model terpilih + Memahami, Mengaplikasi, Merefleksi), dan Penutup (simpulan, refleksi, umpan balik, doa), (14) Pembelajaran berdiferensiasi (konten, proses, produk), (15) Asesmen awal, (16) Asesmen formatif (instrumen & kriteria), (17) Asesmen sumatif, (18) Pengayaan dan remedial konkret, (19) Refleksi guru, (20) Refleksi peserta didik, (21) LKPD ringkas siap pakai (judul aktivitas, petunjuk, 3\u20135 soal/tugas), (22) Bahan bacaan guru & siswa terstruktur, (23) Glosarium (minimal 4\u20136 istilah kunci), (24) Daftar pustaka resmi, (25) Lampiran rubrik/pedoman penilaian.",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            identitas_modul: { type: Type.STRING },
            kompetensi_awal: { type: Type.STRING },
            karakteristik_peserta_didik: { type: Type.STRING },
            profil_lulusan: { type: Type.ARRAY, items: { type: Type.STRING } },
            sarana_prasarana: { type: Type.STRING },
            target_peserta_didik: { type: Type.STRING },
            model_pembelajaran: { type: Type.STRING },
            metode_pembelajaran: { type: Type.STRING },
            tujuan_pembelajaran: { type: Type.STRING },
            pemahaman_bermakna: { type: Type.STRING },
            pertanyaan_pemantik: { type: Type.ARRAY, items: { type: Type.STRING } },
            persiapan_pembelajaran: { type: Type.STRING },
            kegiatan_pembelajaran: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  pertemuan_ke: { type: Type.INTEGER },
                  topik: { type: Type.STRING },
                  pendahuluan: { type: Type.STRING },
                  inti: { type: Type.STRING },
                  penutup: { type: Type.STRING }
                },
                required: ["pertemuan_ke", "topik", "pendahuluan", "inti", "penutup"]
              }
            },
            diferensiasi: { type: Type.STRING },
            asesmen_awal: { type: Type.STRING },
            asesmen_formatif: { type: Type.STRING },
            asesmen_sumatif: { type: Type.STRING },
            pengayaan_remedial: { type: Type.STRING },
            refleksi_guru: { type: Type.STRING },
            refleksi_peserta_didik: { type: Type.STRING },
            lkpd_ringkas: { type: Type.STRING },
            bahan_bacaan: { type: Type.STRING },
            glosarium: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  istilah: { type: Type.STRING },
                  arti: { type: Type.STRING }
                },
                required: ["istilah", "arti"]
              }
            },
            daftar_pustaka: { type: Type.ARRAY, items: { type: Type.STRING } },
            lampiran: { type: Type.STRING }
          },
          required: [
            "judul",
            "identitas_modul",
            "kompetensi_awal",
            "karakteristik_peserta_didik",
            "profil_lulusan",
            "sarana_prasarana",
            "target_peserta_didik",
            "model_pembelajaran",
            "metode_pembelajaran",
            "tujuan_pembelajaran",
            "pemahaman_bermakna",
            "pertanyaan_pemantik",
            "persiapan_pembelajaran",
            "kegiatan_pembelajaran",
            "diferensiasi",
            "asesmen_awal",
            "asesmen_formatif",
            "asesmen_sumatif",
            "pengayaan_remedial",
            "refleksi_guru",
            "refleksi_peserta_didik",
            "lkpd_ringkas",
            "bahan_bacaan",
            "glosarium",
            "daftar_pustaka",
            "lampiran"
          ]
        }
      };
    default:
      return {
        validator: teacherJournalOutputZod,
        promptDirective: "Susun dokumen administrasi guru / laporan hasil belajar MI secara terstruktur berupa entri tabel, catatan naratif profesional, dan rekomendasi tindak lanjut.",
        schema: {
          type: Type.OBJECT,
          properties: {
            judul: { type: Type.STRING },
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kolom_utama: { type: Type.STRING },
                  waktu_atau_kode: { type: Type.STRING },
                  uraian: { type: Type.STRING },
                  status_atau_nilai: { type: Type.STRING },
                  catatan: { type: Type.STRING }
                },
                required: ["kolom_utama", "waktu_atau_kode", "uraian", "status_atau_nilai", "catatan"]
              }
            },
            catatan_naratif: { type: Type.STRING },
            rekomendasi_tindak_lanjut: { type: Type.STRING }
          },
          required: ["judul", "entries", "catatan_naratif", "rekomendasi_tindak_lanjut"]
        }
      };
  }
}
function normalizeGeneratedTotals(jenisDokumen, data) {
  if (jenisDokumen === "ATP" && Array.isArray(data.items)) {
    const items = data.items.map(
      (item, idx) => ({
        ...item,
        urutan: idx + 1
      })
    );
    const sum = items.reduce((acc, it) => acc + (Number(it["alokasi_jp"]) || 0), 0);
    return {
      ...data,
      items,
      total_jp: sum > 0 ? sum : data.total_jp
    };
  }
  if (jenisDokumen === "PROTA" && Array.isArray(data.rows)) {
    const rows = data.rows.map(
      (row, idx) => ({
        ...row,
        no: idx + 1
      })
    );
    const sum = rows.reduce((acc, r) => acc + (Number(r["alokasi_jp"]) || 0), 0);
    return {
      ...data,
      rows,
      total_jp_tahunan: sum > 0 ? sum : data.total_jp_tahunan
    };
  }
  if (jenisDokumen === "PROMES" && Array.isArray(data.rows)) {
    const rows = data.rows.map(
      (row, idx) => ({
        ...row,
        no: idx + 1
      })
    );
    const sum = rows.reduce((acc, r) => acc + (Number(r["alokasi_jp"]) || 0), 0);
    return {
      ...data,
      rows,
      total_jp: sum > 0 ? sum : data.total_jp
    };
  }
  if (jenisDokumen === "Kalender Pendidikan" && Array.isArray(data.rekap_bulanan)) {
    const rows = data.rekap_bulanan.map(
      (row) => {
        const jumlahHari = Math.max(1, Number(row["jumlah_hari_kalender"]) || 30);
        const hariMinggu = Math.max(0, Number(row["hari_minggu_libur"]) || 0);
        const hariLiburKhusus = Math.max(0, Number(row["hari_libur_khusus"]) || 0);
        const hariEfektif = Math.max(0, jumlahHari - hariMinggu - hariLiburKhusus);
        const jumlahPekan = Math.max(1, Number(row["jumlah_pekan"]) || 4);
        const pekanTidakEfektif = Math.min(jumlahPekan, Math.max(0, Number(row["pekan_tidak_efektif"]) || 0));
        const pekanEfektif = Math.max(0, jumlahPekan - pekanTidakEfektif);
        return {
          ...row,
          jumlah_hari_kalender: jumlahHari,
          hari_minggu_libur: hariMinggu,
          hari_libur_khusus: hariLiburKhusus,
          hari_efektif: hariEfektif,
          jumlah_pekan: jumlahPekan,
          pekan_tidak_efektif: pekanTidakEfektif,
          pekan_efektif: pekanEfektif
        };
      }
    );
    const ganjil = rows.filter((r) => r["semester"] === "Ganjil");
    const genap = rows.filter((r) => r["semester"] === "Genap");
    return {
      ...data,
      rekap_bulanan: rows,
      total_hari_efektif_ganjil: ganjil.reduce((acc, r) => acc + r.hari_efektif, 0),
      total_hari_efektif_genap: genap.reduce((acc, r) => acc + r.hari_efektif, 0),
      total_pekan_efektif_ganjil: ganjil.reduce((acc, r) => acc + r.pekan_efektif, 0),
      total_pekan_efektif_genap: genap.reduce((acc, r) => acc + r.pekan_efektif, 0)
    };
  }
  if (jenisDokumen === "RPE" && Array.isArray(data.rincian_bulanan)) {
    const monthly = data.rincian_bulanan.map((row) => {
      const jumlahPekan = Math.max(1, Number(row["jumlah_pekan"]) || 4);
      const pekanTidakEfektif2 = Math.min(jumlahPekan, Math.max(0, Number(row["pekan_tidak_efektif"]) || 0));
      const pekanEfektif2 = Math.max(0, jumlahPekan - pekanTidakEfektif2);
      return {
        ...row,
        jumlah_pekan: jumlahPekan,
        pekan_tidak_efektif: pekanTidakEfektif2,
        pekan_efektif: pekanEfektif2
      };
    });
    const totalPekan = monthly.reduce((acc, r) => acc + r.jumlah_pekan, 0);
    const pekanTidakEfektif = monthly.reduce((acc, r) => acc + r.pekan_tidak_efektif, 0);
    const pekanEfektif = Math.max(0, totalPekan - pekanTidakEfektif);
    const jpPerMinggu = Math.max(1, Number(data.jp_per_minggu) || 2);
    const totalJamEfektif = pekanEfektif * jpPerMinggu;
    const jamCadangan = Math.min(totalJamEfektif, Math.max(0, Number(data.jam_cadangan) || 0));
    const jamPembelajaranEfektif = Math.max(0, totalJamEfektif - jamCadangan);
    const dist = Array.isArray(data.distribusi_materi) ? data.distribusi_materi.map((row, idx) => ({
      ...row,
      no: idx + 1
    })) : [];
    return {
      ...data,
      rincian_bulanan: monthly,
      distribusi_materi: dist,
      jp_per_minggu: jpPerMinggu,
      total_pekan: totalPekan,
      pekan_tidak_efektif: pekanTidakEfektif,
      pekan_efektif: pekanEfektif,
      total_jam_efektif: totalJamEfektif,
      jam_cadangan: jamCadangan,
      jam_pembelajaran_efektif: jamPembelajaranEfektif
    };
  }
  if (jenisDokumen === "Modul Ajar" && Array.isArray(data.kegiatan_pembelajaran)) {
    const steps = data.kegiatan_pembelajaran.map(
      (k, idx) => ({
        ...k,
        pertemuan_ke: idx + 1
      })
    );
    return {
      ...data,
      kegiatan_pembelajaran: steps
    };
  }
  return data;
}
function isModuleAlignedWithTp(data, selectedTpCodes, targetPertemuan) {
  const tpText = String(data.tujuan_pembelajaran || "").toUpperCase();
  const missingCodes = selectedTpCodes.filter(
    (code) => code.trim().length > 0 && !tpText.includes(code.trim().toUpperCase())
  );
  if (missingCodes.length > 0) {
    return {
      ok: false,
      reason: `Komponen tujuan_pembelajaran belum mencantumkan kode TP berikut: ${missingCodes.join(", ")}.`
    };
  }
  const steps = Array.isArray(data.kegiatan_pembelajaran) ? data.kegiatan_pembelajaran : [];
  if (targetPertemuan && targetPertemuan >= 1 && targetPertemuan <= 12 && steps.length !== targetPertemuan) {
    return {
      ok: false,
      reason: `Jumlah pertemuan pada kegiatan_pembelajaran adalah ${steps.length}, padahal wajib tepat ${targetPertemuan} pertemuan.`
    };
  }
  return { ok: true, reason: "" };
}
function hasBothSemesters(jenisDokumen, data) {
  if (jenisDokumen === "ATP" && Array.isArray(data.items)) {
    const items = data.items;
    const hasGanjil = items.some((it) => it.semester === "Ganjil");
    const hasGenap = items.some((it) => it.semester === "Genap");
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === "PROTA" && Array.isArray(data.rows)) {
    const rows = data.rows;
    const hasGanjil = rows.some((r) => r.semester === "Ganjil");
    const hasGenap = rows.some((r) => r.semester === "Genap");
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === "Kalender Pendidikan" && Array.isArray(data.rekap_bulanan)) {
    const rows = data.rekap_bulanan;
    const hasGanjil = rows.some((r) => r.semester === "Ganjil");
    const hasGenap = rows.some((r) => r.semester === "Genap");
    return hasGanjil && hasGenap;
  }
  if (jenisDokumen === "RPE" && Array.isArray(data.rincian_bulanan)) {
    const rows = data.rincian_bulanan;
    const hasGanjil = rows.some((r) => r.semester === "Ganjil");
    const hasGenap = rows.some((r) => r.semester === "Genap");
    return hasGanjil && hasGenap;
  }
  return true;
}
function shouldEnforceTwoSemesters(jenisDokumen, context, options) {
  if (jenisDokumen === "Kalender Pendidikan") {
    return options?.semesterCakupan !== "Ganjil" && options?.semesterCakupan !== "Genap";
  }
  if (jenisDokumen === "RPE") {
    return options?.targetRpeSemester === "1 Tahun";
  }
  if (jenisDokumen !== "ATP" && jenisDokumen !== "PROTA") return false;
  const materiLower = (context.materi || "").toLowerCase();
  const explicitlySingleBab = materiLower.includes("khusus bab") || materiLower.includes("hanya semester") || materiLower.includes("1 semester saja");
  return !explicitlySingleBab;
}
function buildCurriculumModulAjarDirective(context, targetPertemuan = 1) {
  const profile = resolveCurriculumProfile(context.kurikulum);
  const totalJp = Math.max(1, Number(context.alokasiWaktuJp) || 2);
  const countPertemuan = Math.max(1, targetPertemuan || Number(context.jumlahPertemuan) || 1);
  const totalMinutes = totalJp * 35;
  const minutesPerMeeting = Math.max(35, Math.round(totalMinutes / countPertemuan));
  const introMinutes = Math.max(5, Math.round(minutesPerMeeting * 0.15));
  const closingMinutes = Math.max(5, Math.round(minutesPerMeeting * 0.15));
  const coreMinutes = Math.max(20, minutesPerMeeting - introMinutes - closingMinutes);
  return [
    `STANDAR PROFESIONAL MODUL AJAR 25 KOMPONEN \u2014 KURIKULUM: ${profile.shortLabel} (${profile.regulasi})`,
    profile.modulRules,
    `RINCIAN MUTLAK 25 KOMPONEN MODUL AJAR (SIAP CETAK TANPA MARKDOWN MENTAH):`,
    `- (1) identitas_modul: tulis terstruktur baris per baris:
  Satuan Pendidikan: ${context.madrasah || "Madrasah Ibtidaiyah"}
  Nama Penyusun: ${context.guru || "Guru MI"}
  Mata Pelajaran: ${context.mapel || "-"}
  Fase / Kelas: Fase ${context.fase || "B"} / ${context.kelas || "-"}
  Semester / Tahun Pelajaran: ${context.semester || "Ganjil"} / ${context.tahunPelajaran || "2026/2027"}
  Kurikulum Acuan: ${profile.rawName}
  Alokasi Waktu: ${totalJp} JP (${countPertemuan} Pertemuan \xD7 ${minutesPerMeeting} menit)`,
    `- (2) kompetensi_awal: uraikan pengetahuan/keterampilan prasyarat konkret yang harus dimiliki siswa sebelum memulai materi${profile.isK13 ? " beserta pemetaan KI-1 s.d. KI-4 dan KD terkait" : ""}.`,
    `- (3) karakteristik_peserta_didik: deskripsikan kesiapan kognitif, gaya belajar (visual, auditori, kinestetik), serta kebutuhan bimbingan siswa sesuai usia Fase ${context.fase || "B"}.`,
    `- (4) profil_lulusan: pilih 3\u20135 butir paling relevan dan operasional sesuai "${profile.profilDimensiLabel}".`,
    `- (5) sarana_prasarana: rinci media, alat peraga, bahan ajar cetak/digital, dan lingkungan belajar konkret (nanti dipakai langsung sebagai acuan Alat & Bahan pada LKPD).`,
    `- (6) target_peserta_didik: klasifikasikan peserta didik reguler, peserta didik perlu bimbingan khusus, dan peserta didik berpencapaian tinggi beserta penanganannya.`,
    `- (7) model_pembelajaran: WAJIB mencantumkan persis model terpilih ("${context.modelPembelajaran || "Pembelajaran Mendalam"}").`,
    `- (8) metode_pembelajaran: selaraskan dengan model terpilih ("${context.metodePembelajaran || "-"}").`,
    `- (9) tujuan_pembelajaran: ${profile.isK13 ? "rumuskan IPK dan Tujuan Pembelajaran format ABCD secara bernomor konsisten" : "CANTUMKAN SELURUH TP dari dokumen acuan/konteks beserta kode TP masing-masing (format bernomor 1. [KODE_TP] ... ) tanpa memangkas atau menambah kode TP di luar acuan"}.`,
    `- (10) pemahaman_bermakna: rumuskan 2\u20133 kalimat esensial manfaat nyata pembelajaran dalam kehidupan siswa.`,
    `- (11) pertanyaan_pemantik: tulis 3\u20135 pertanyaan terbuka yang memicu rasa ingin tahu dan berpikir tingkat tinggi.`,
    `- (12) persiapan_pembelajaran: langkah teknis guru sebelum masuk kelas (penyiapan media, asesmen awal, penataan tempat duduk).`,
    `- (13) kegiatan_pembelajaran: WAJIB berisi tepat ${countPertemuan} pertemuan berurutan (estimasi \xB1${minutesPerMeeting} menit per pertemuan). Setiap pertemuan memuat:
  \u2022 topik: cantumkan kode TP terkait + sub-materi pertemuan.
  \u2022 pendahuluan (\xB1${introMinutes} menit): salam, doa, presensi, apersepsi kontekstual, pertanyaan pemantik, penyampaian tujuan belajar.
  \u2022 inti (\xB1${coreMinutes} menit): tulis langkah bernomor yang secara eksplisit mengikuti tahapan sintaks "${context.modelPembelajaran || "model terpilih"}" dengan metode "${context.metodePembelajaran || "aktif"}" serta tahapan resmi kurikulum terpilih.
  \u2022 penutup (\xB1${closingMinutes} menit): simpulan bersama, umpan balik formatif singkat, refleksi, tindak lanjut, dan doa penutup.`,
    `- (14) diferensiasi: wajib dibagi tegas bernomor:
  1. Diferensiasi Konten: ...
  2. Diferensiasi Proses: ...
  3. Diferensiasi Produk: ...`,
    `- (15\u201317) asesmen_awal, asesmen_formatif, asesmen_sumatif: sertakan instrumen konkret (teknik, bentuk, contoh butir/observasi, dan kriteria ketercapaian) agar siap diturunkan langsung ke Generator Asesmen.`,
    `- (18) pengayaan_remedial: program spesifik untuk siswa yang sudah melampaui target dan siswa yang perlu bimbingan.`,
    `- (19\u201320) refleksi_guru & refleksi_peserta_didik: masing-masing minimal 3 pertanyaan reflektif operasional.`,
    `- (21) lkpd_ringkas: muat kerangka aktivitas siswa (tujuan, petunjuk singkat, tugas individu & kelompok, pertanyaan panduan) yang siap dikembangkan ke Generator LKPD.`,
    `- (22) bahan_bacaan: sajikan ringkasan materi guru & bacaan siswa yang sistematis sesuai usia MI agar siap dikembangkan ke Generator Bahan Ajar.`,
    `- (23) glosarium: minimal 5 istilah kunci beserta arti yang mudah dipahami siswa MI.`,
    `- (24) daftar_pustaka: rujuk regulasi resmi (${profile.regulasi}), buku teks/modul resmi Kemenag/Kemendikdasmen, dan referensi relevan.`,
    `- (25) lampiran: sertakan kisi-kisi singkat dan rubrik penilaian (kriteria & skala capaian ${profile.isK13 ? "Pengetahuan/Keterampilan KKM" : "KKTP: Belum Muncul, Mulai Muncul, Cakap, Mahir"}).`
  ].join("\n");
}
async function generateDocument(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const { schema, validator, promptDirective } = getDocumentSchemaAndValidator(params.jenisDokumen);
  const effectiveDirective = params.jenisDokumen === "Modul Ajar" ? buildCurriculumModulAjarDirective(
    params.context,
    params.options?.targetPertemuan ?? params.context.jumlahPertemuan ?? 1
  ) : promptDirective;
  const scope = getDocumentScope(params.jenisDokumen, params.options);
  const extraOpts = [];
  if (params.options?.modePenyusunan) extraOpts.push(`Mode Penyusunan Modul: ${params.options.modePenyusunan}`);
  if (params.options?.pendekatanKktp) extraOpts.push(`Pendekatan KKTP: ${params.options.pendekatanKktp}`);
  if (params.options?.hariEfektif) extraOpts.push(`Jumlah Hari Efektif Acuan: ${params.options.hariEfektif}`);
  if (params.options?.jenisAdministrasi) extraOpts.push(`Jenis Administrasi/Laporan: ${params.options.jenisAdministrasi}`);
  if (params.options?.kkm) extraOpts.push(`KKM Referensi: ${params.options.kkm}`);
  if (params.options?.semesterCakupan) extraOpts.push(`Cakupan Kalender Pendidikan: ${params.options.semesterCakupan}`);
  if (params.options?.hariSekolah) extraOpts.push(`Sistem Hari Belajar Madrasah: ${params.options.hariSekolah}`);
  if (params.options?.targetRpeSemester) extraOpts.push(`Cakupan Semester RPE: ${params.options.targetRpeSemester}`);
  if (params.options?.jpPerMinggu) extraOpts.push(`Beban JP per Minggu Mata Pelajaran: ${params.options.jpPerMinggu} JP/minggu`);
  if (params.options?.jamCadangan !== void 0) extraOpts.push(`Alokasi Jam Cadangan (Penilaian/Remedial/Pengayaan): ${params.options.jamCadangan} JP`);
  const basePrompt = [
    `Tugas: Susun dokumen perangkat ajar jenis "${params.jenisDokumen}" dengan kualitas administrasi resmi guru Indonesia.`,
    effectiveDirective,
    depthInstruction(params.depth),
    extraOpts.length > 0 ? `Pengaturan Khusus:
${extraOpts.join("\n")}` : "",
    "\nKonteks Pembelajaran:\n" + buildContextPromptBlock(params.context, scope, {
      targetPertemuan: params.options?.targetPertemuan,
      selectedTpCodes: params.options?.selectedTpCodes
    })
  ].filter(Boolean).join("\n\n");
  const enforceBoth = shouldEnforceTwoSemesters(params.jenisDokumen, params.context, params.options);
  const preferFastThinking = params.depth !== "Lengkap" && [
    "CP",
    "TP",
    "ATP",
    "PROTA",
    "PROMES",
    "KKTP",
    "Kalender Pendidikan",
    "RPE",
    "Administrasi Guru",
    "Laporan Hasil Belajar"
  ].includes(params.jenisDokumen);
  const thinkingConfig = resolveThinkingConfig(model, params.depth, preferFastThinking);
  const systemInstruction = buildMiSystemInstruction(params.context.kurikulum, params.context.fase);
  const overallStarted = Date.now();
  let data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt: basePrompt,
        systemInstruction,
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      const parsed = parseJsonSafe(text2, validator, params.jenisDokumen);
      return normalizeGeneratedTotals(params.jenisDokumen, parsed);
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  if (enforceBoth && !hasBothSemesters(params.jenisDokumen, data)) {
    const remainingBudget = DEFAULT_TIMEOUT_MS - (Date.now() - overallStarted);
    if (remainingBudget >= 2e4) {
      const correctivePrompt = [
        basePrompt,
        `
KOREKSI WAJIB: Dokumen "${params.jenisDokumen}" adalah dokumen TAHUNAN 1 tahun pelajaran penuh, tetapi hasil sebelumnya HANYA berisi 1 semester. Anda WAJIB melengkapi output sehingga memuat topik & alokasi JP untuk BOTH Semester "Ganjil" DAN Semester "Genap" secara proporsional (minimal 3 topik per semester)!`
      ].join("\n\n");
      const retryThinking = resolveThinkingConfig(model, params.depth, true);
      data = await callWithRetry(
        async ({ abortSignal, timeoutMs }) => {
          const text2 = await executeStructuredPrompt({
            config: aiConfig,
            prompt: correctivePrompt,
            systemInstruction,
            schema,
            thinkingConfig: retryThinking,
            timeoutMs,
            abortSignal
          });
          const retried = parseJsonSafe(text2, validator, params.jenisDokumen);
          return normalizeGeneratedTotals(params.jenisDokumen, retried);
        },
        0,
        remainingBudget,
        aiConfig.providerLabel
      );
    }
  }
  if (params.jenisDokumen === "Modul Ajar" && (params.options?.selectedTpCodes && params.options.selectedTpCodes.length > 0 || params.options?.targetPertemuan)) {
    const alignmentCheck = isModuleAlignedWithTp(
      data,
      params.options?.selectedTpCodes ?? [],
      params.options?.targetPertemuan
    );
    const remainingBudget = DEFAULT_TIMEOUT_MS - (Date.now() - overallStarted);
    if (!alignmentCheck.ok && remainingBudget >= 2e4) {
      const correctivePrompt = [
        basePrompt,
        `
KOREKSI WAJIB KESESUAIAN TP/ATP: ${alignmentCheck.reason} Perbaiki output agar 100% sesuai dengan seluruh kode TP acuan dan jumlah pertemuan yang diminta!`
      ].join("\n\n");
      const retryThinking = resolveThinkingConfig(model, params.depth, true);
      data = await callWithRetry(
        async ({ abortSignal, timeoutMs }) => {
          const text2 = await executeStructuredPrompt({
            config: aiConfig,
            prompt: correctivePrompt,
            systemInstruction,
            schema,
            thinkingConfig: retryThinking,
            timeoutMs,
            abortSignal
          });
          const retried = parseJsonSafe(text2, validator, params.jenisDokumen);
          return normalizeGeneratedTotals(params.jenisDokumen, retried);
        },
        0,
        remainingBudget,
        aiConfig.providerLabel
      );
    }
  }
  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}
async function reviseDocument(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const scope = getDocumentScope(params.jenisDokumen);
  const systemInstruction = buildMiSystemInstruction(params.context.kurikulum, params.context.fase);
  if (params.targetSection) {
    const sectionSchema = {
      type: Type.OBJECT,
      properties: {
        sectionKey: { type: Type.STRING },
        updatedText: { type: Type.STRING }
      },
      required: ["sectionKey", "updatedText"]
    };
    const sectionZod = z2.object({
      sectionKey: z2.string(),
      updatedText: z2.string().min(2)
    });
    const prompt2 = [
      `Revisi bagian "${params.targetSection}" dari dokumen "${params.jenisDokumen}" sesuai instruksi guru.`,
      `Instruksi Revisi: ${params.instruction}`,
      `Konten bagian saat ini:
${JSON.stringify(params.currentData[params.targetSection] ?? "", null, 2)}`,
      `Konteks Pembelajaran:
${buildContextPromptBlock(params.context, scope)}`
    ].join("\n\n");
    const fastThinking = resolveThinkingConfig(model, "Ringkas", true);
    const data2 = await callWithRetry(
      async ({ abortSignal, timeoutMs }) => {
        const text2 = await executeStructuredPrompt({
          config: aiConfig,
          prompt: prompt2,
          systemInstruction,
          schema: sectionSchema,
          thinkingConfig: fastThinking,
          timeoutMs,
          abortSignal
        });
        return parseJsonSafe(text2, sectionZod, `Revisi Bagian ${params.targetSection}`);
      },
      1,
      DEFAULT_TIMEOUT_MS,
      aiConfig.providerLabel
    );
    return { modelUsed: model, mode: "section", data: sanitizeStructuredStrings(data2) };
  }
  const { schema, validator } = getDocumentSchemaAndValidator(params.jenisDokumen);
  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const revisionCurriculumRule = params.jenisDokumen === "Modul Ajar" ? buildCurriculumModulAjarDirective(
    params.context,
    Math.max(1, Number(params.context.jumlahPertemuan) || 1)
  ) : params.jenisDokumen === "LKPD" ? `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.lkpdRules}` : params.jenisDokumen === "Bahan Ajar" ? `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.bahanAjarRules}` : `Ketentuan Kurikulum (${curriculumProfile.shortLabel}): ${curriculumProfile.systemRules}`;
  const prompt = [
    `Revisi dokumen "${params.jenisDokumen}" berikut sesuai instruksi guru sambil mempertahankan konsistensi kurikulum "${curriculumProfile.shortLabel}", konteks MI, dan cakupan waktunya.`,
    revisionCurriculumRule,
    `Instruksi Revisi: ${params.instruction}`,
    `Data Dokumen Saat Ini:
${JSON.stringify(params.currentData).slice(0, 18e3)}`,
    `Konteks Pembelajaran:
${buildContextPromptBlock(params.context, scope)}`
  ].join("\n\n");
  const reviseThinking = resolveThinkingConfig(model, "Standar", true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction,
        schema,
        thinkingConfig: reviseThinking,
        timeoutMs,
        abortSignal
      });
      const parsed = parseJsonSafe(text2, validator, `Revisi ${params.jenisDokumen}`);
      return normalizeGeneratedTotals(params.jenisDokumen, parsed);
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, mode: "full", data: sanitizeStructuredStrings(data) };
}
async function analyzeDocument(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const schema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING },
      key_points: { type: Type.ARRAY, items: { type: Type.STRING } },
      detected_subject: { type: Type.STRING },
      detected_fase: { type: Type.STRING },
      alignment_notes: { type: Type.STRING }
    },
    required: ["summary", "key_points", "detected_subject", "detected_fase", "alignment_notes"]
  };
  const prompt = [
    `Analisis dokumen kurikulum/perangkat ajar berjudul "${params.title}" berikut secara objektif hanya berdasarkan isi teks yang diberikan.`,
    "Ekstrak: (1) ringkasan padat, (2) 5\u201310 poin penting CP/TP/materi/struktur, (3) mata pelajaran yang terdeteksi, (4) fase/kelas yang terdeteksi (A/B/C), dan (5) catatan keselarasan untuk perangkat ajar MI.",
    `Isi Teks Dokumen:
${params.textContent.slice(0, 28e3)}`
  ].join("\n\n");
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(),
        schema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        timeoutMs,
        abortSignal
      });
      return parseJsonSafe(text2, analysisOutputZod, "Analisis Dokumen");
    },
    1,
    35e3,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data };
}
async function generateAssessment(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const count = Math.min(Math.max(1, params.jumlahSoal), 40);
  const shapes = params.bentukSoal.length > 0 ? params.bentukSoal : ["Pilihan Ganda", "Uraian"];
  const schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      materi_pokok: { type: Type.STRING },
      kisi_kisi: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nomor_soal: { type: Type.INTEGER },
            tujuan_pembelajaran: { type: Type.STRING },
            indikator_soal: { type: Type.STRING },
            bentuk_soal: { type: Type.STRING },
            level_kognitif: { type: Type.STRING },
            materi: { type: Type.STRING }
          },
          required: ["nomor_soal", "tujuan_pembelajaran", "indikator_soal", "bentuk_soal", "level_kognitif", "materi"]
        }
      },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            nomor_soal: { type: Type.INTEGER },
            bentuk_soal: { type: Type.STRING },
            level_kognitif: { type: Type.STRING },
            indikator_soal: { type: Type.STRING },
            tujuan_pembelajaran: { type: Type.STRING },
            pertanyaan: { type: Type.STRING },
            opsi_jawaban: { type: Type.ARRAY, items: { type: Type.STRING } },
            pasangan_menjodohkan: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  kiri: { type: Type.STRING },
                  kanan: { type: Type.STRING }
                },
                required: ["kiri", "kanan"]
              }
            },
            kunci_jawaban: { type: Type.STRING },
            pembahasan: { type: Type.STRING },
            skor_maksimal: { type: Type.INTEGER }
          },
          required: [
            "nomor_soal",
            "bentuk_soal",
            "level_kognitif",
            "indikator_soal",
            "tujuan_pembelajaran",
            "pertanyaan",
            "opsi_jawaban",
            "pasangan_menjodohkan",
            "kunci_jawaban",
            "pembahasan",
            "skor_maksimal"
          ]
        }
      },
      rubrik_penilaian: { type: Type.STRING },
      pedoman_penskoran: { type: Type.STRING },
      analisis_hasil: { type: Type.STRING }
    },
    required: [
      "judul",
      "materi_pokok",
      "kisi_kisi",
      "questions",
      "rubrik_penilaian",
      "pedoman_penskoran",
      "analisis_hasil"
    ]
  };
  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes("MODUL AJAR INDUK"));
  const prompt = [
    `Susun paket Asesmen "${params.jenisAsesmen}" lengkap, profesional, dan siap cetak untuk SD/MI sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.asesmenRules,
    hasLinkedModule ? "SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Seluruh isi kisi_kisi dan butir soal WAJIB diturunkan langsung dari Tujuan Pembelajaran (pertahankan kode TP seperti [TP-1]), materi bacaan, dan rancangan asesmen pada Modul Ajar Induk. DILARANG menguji materi di luar Modul Ajar." : "",
    `Jumlah soal TEPAT: ${count} butir soal.`,
    `Bentuk soal yang harus digunakan: ${shapes.join(", ")}.`,
    `Tingkat kesulitan: ${params.tingkatKesulitan}.`,
    params.indikatorFokus ? `Indikator / Fokus Soal Tambahan: ${params.indikatorFokus}` : "",
    "ATURAN KETAT KUNCI JAWABAN & FORMAT:",
    '- Untuk Pilihan Ganda: isi opsi_jawaban dengan 4 pilihan berlabel "A. ...", "B. ...", "C. ...", "D. ..." (atau 3 pilihan A-C untuk Fase A kelas 1-2) dan kunci_jawaban WAJIB mencantumkan huruf + isi jawaban yang ada di opsi_jawaban.',
    "- Untuk PG Kompleks: isi opsi_jawaban dan sebutkan seluruh pilihan benar pada kunci_jawaban.",
    '- Untuk Benar/Salah: isi opsi_jawaban dengan ["Benar", "Salah"] dan kunci_jawaban salah satunya.',
    "- Untuk Menjodohkan: isi pasangan_menjodohkan minimal 3 pasangan {kiri, kanan} dan kunci_jawaban merinci pasangan benarnya.",
    "- Untuk Isian Singkat, Uraian, atau HOTS: isi opsi_jawaban=[] dan pasangan_menjodohkan=[], serta tulis kunci_jawaban + poin penilaian secara jelas.",
    `- Pastikan kisi_kisi berjumlah TEPAT ${count} baris, selaras dengan nomor_soal 1..${count}, serta rubrik_penilaian, pedoman_penskoran, dan analisis_hasil mengikuti ketentuan ${curriculumProfile.shortLabel}.`,
    depthInstruction(params.depth),
    "\nKonteks Pembelajaran:\n" + buildContextPromptBlock(params.context)
  ].filter(Boolean).join("\n\n");
  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      const parsed = parseJsonSafe(text2, assessmentOutputZod, "Asesmen");
      for (const q of parsed.questions) {
        if (!q.kunci_jawaban || q.kunci_jawaban.trim().length === 0) {
          throw new Error(`Soal nomor ${q.nomor_soal} tidak memiliki kunci jawaban yang valid.`);
        }
        if (q.bentuk_soal.toLowerCase().includes("pilihan ganda") && q.opsi_jawaban.length < 3) {
          throw new Error(`Soal Pilihan Ganda nomor ${q.nomor_soal} harus memiliki minimal 3 opsi jawaban.`);
        }
      }
      return parsed;
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}
async function generateWorksheet(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      identitas_siswa: { type: Type.STRING },
      tujuan_pembelajaran: { type: Type.STRING },
      petunjuk_pengerjaan: { type: Type.STRING },
      alat_bahan: { type: Type.ARRAY, items: { type: Type.STRING } },
      materi_singkat: { type: Type.STRING },
      langkah_kegiatan: { type: Type.ARRAY, items: { type: Type.STRING } },
      aktivitas_individu: { type: Type.STRING },
      aktivitas_kelompok: { type: Type.STRING },
      pertanyaan_panduan: { type: Type.ARRAY, items: { type: Type.STRING } },
      kesimpulan: { type: Type.STRING },
      refleksi_siswa: { type: Type.STRING }
    },
    required: [
      "judul",
      "identitas_siswa",
      "tujuan_pembelajaran",
      "petunjuk_pengerjaan",
      "alat_bahan",
      "materi_singkat",
      "langkah_kegiatan",
      "aktivitas_individu",
      "aktivitas_kelompok",
      "pertanyaan_panduan",
      "kesimpulan",
      "refleksi_siswa"
    ]
  };
  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes("MODUL AJAR INDUK"));
  const prompt = [
    `Susun Lembar Kerja Peserta Didik (LKPD) 12 komponen yang profesional, menarik, dan ramah usia anak SD/MI sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.lkpdRules,
    hasLinkedModule ? "SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Pertahankan kode & rumusan tujuan_pembelajaran dari Modul Ajar, sesuaikan alat_bahan dengan sarana_prasarana modul, turunkan langkah_kegiatan & aktivitas sesuai sintaks model pembelajaran dan pertemuan pada modul, serta selaraskan dengan draf LKPD ringkas modul." : "",
    "Wajib mencakup 12 komponen lengkap: Judul, Identitas siswa, Tujuan pembelajaran, Petunjuk pengerjaan, Alat & bahan, Materi singkat, Langkah kegiatan terurut, Aktivitas individu, Aktivitas kelompok, Pertanyaan panduan, Kolom kesimpulan isian siswa, dan Refleksi siswa.",
    depthInstruction(params.depth),
    "\nKonteks Pembelajaran:\n" + buildContextPromptBlock(params.context)
  ].filter(Boolean).join("\n\n");
  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      return parseJsonSafe(text2, worksheetOutputZod, "LKPD");
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}
async function generateTeachingMaterial(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const schema = {
    type: Type.OBJECT,
    properties: {
      judul: { type: Type.STRING },
      bab_materi: { type: Type.STRING },
      ringkasan_materi: { type: Type.STRING },
      penjelasan_konsep: { type: Type.STRING },
      contoh_penerapan: { type: Type.STRING },
      aktivitas_belajar: { type: Type.STRING },
      latihan_soal: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            soal: { type: Type.STRING },
            petunjuk_jawaban: { type: Type.STRING }
          },
          required: ["soal", "petunjuk_jawaban"]
        }
      },
      glosarium: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            istilah: { type: Type.STRING },
            arti: { type: Type.STRING }
          },
          required: ["istilah", "arti"]
        }
      },
      rangkuman: { type: Type.STRING },
      refleksi: { type: Type.STRING }
    },
    required: [
      "judul",
      "bab_materi",
      "ringkasan_materi",
      "penjelasan_konsep",
      "contoh_penerapan",
      "aktivitas_belajar",
      "latihan_soal",
      "glosarium",
      "rangkuman",
      "refleksi"
    ]
  };
  const curriculumProfile = resolveCurriculumProfile(params.context.kurikulum);
  const hasLinkedModule = Boolean(params.context.sourceContentText?.includes("MODUL AJAR INDUK"));
  const prompt = [
    `Susun Bahan Ajar Siswa SD/MI yang jelas, mendalam, komunikatif, dan sesuai kurikulum "${curriculumProfile.shortLabel}" (${curriculumProfile.regulasi}).`,
    curriculumProfile.bahanAjarRules,
    hasLinkedModule ? "SINKRONISASI WAJIB DENGAN MODUL AJAR INDUK: Pastikan seluruh topik pertemuan dan TP pada Modul Ajar teruraikan tuntas dalam penjelasan_konsep, kembangkan bahan bacaan dasar modul, pertahankan dan lengkapi istilah glosarium modul, serta susun latihan_soal yang menguji ketercapaian TP dan asesmen formatif modul." : "",
    "Wajib mencakup: Judul, Bab/Materi pokok, Ringkasan materi, Penjelasan konsep sistematis, Contoh penerapan sehari-hari, Aktivitas belajar siswa, Latihan soal (minimal 5 soal) beserta petunjuk jawaban, Glosarium (minimal 5 istilah), Rangkuman, dan Refleksi.",
    depthInstruction(params.depth),
    "\nKonteks Pembelajaran:\n" + buildContextPromptBlock(params.context)
  ].filter(Boolean).join("\n\n");
  const thinkingConfig = resolveThinkingConfig(model, params.depth);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(params.context.kurikulum, params.context.fase),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      return parseJsonSafe(text2, teachingMaterialOutputZod, "Bahan Ajar");
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data: sanitizeStructuredStrings(data) };
}
async function chatAssistant(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const schema = {
    type: Type.OBJECT,
    properties: {
      reply: { type: Type.STRING },
      suggested_doc_type: { type: Type.STRING }
    },
    required: ["reply", "suggested_doc_type"]
  };
  const chatZod = z2.object({
    reply: z2.string().min(1),
    suggested_doc_type: z2.string()
  });
  const sysLines = [
    buildMiSystemInstruction(params.context?.kurikulum, params.context?.fase),
    "Anda bertindak sebagai Asisten Pribadi Guru Madrasah Ibtidaiyah (AI Assistant SIPENA-MISP).",
    "Anda dapat membantu tanya jawab kurikulum MI, menyusun draf materi/soal/LKPD, merevisi teks perangkat ajar, menganalisis dokumen, dan merekomendasikan metode/aktivitas pembelajaran aktif.",
    'Isi field suggested_doc_type dengan salah satu jenis dokumen paling relevan ("CP", "TP", "ATP", "PROTA", "PROMES", "KKTP", "Modul Ajar", "Asesmen", "LKPD", "Bahan Ajar", "Administrasi Guru", atau "" jika hanya diskusi singkat).'
  ];
  if (params.context) {
    sysLines.push("\nKonteks Pembelajaran Aktif Guru:\n" + buildContextPromptBlock(params.context));
  }
  const historyText = params.history.slice(-10).map((h) => `${h.role === "user" ? "Guru" : "Asisten"}: ${h.content}`).join("\n\n");
  const fullPrompt = historyText ? `Riwayat Percakapan:
${historyText}

Pertanyaan/Instruksi Terbaru Guru:
${params.message}` : params.message;
  const thinkingConfig = resolveThinkingConfig(model, "Ringkas", true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt: fullPrompt,
        systemInstruction: sysLines.join("\n"),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      return parseJsonSafe(text2, chatZod, "AI Assistant");
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data };
}
async function generateStudentReportDescriptions(params) {
  const aiConfig = await resolveUserAiConfig({
    userId: params.userId,
    requestedModel: params.modelName,
    keyMode: params.geminiKeyMode,
    overrideApiKey: params.customApiKey
  });
  const model = aiConfig.model;
  const schema = {
    type: Type.OBJECT,
    properties: {
      students: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            deskripsi_capaian: { type: Type.STRING },
            catatan_guru: { type: Type.STRING }
          },
          required: ["id", "deskripsi_capaian", "catatan_guru"]
        }
      },
      catatan_kelas: { type: Type.STRING }
    },
    required: ["students", "catatan_kelas"]
  };
  const reportZod = z2.object({
    students: z2.array(
      z2.object({
        id: z2.string(),
        deskripsi_capaian: z2.string(),
        catatan_guru: z2.string()
      })
    ),
    catatan_kelas: z2.string()
  });
  const tuntasCount = params.students.filter((s) => s.status_kktp === "Tuntas").length;
  const studentRowsText = params.students.map((s, i) => {
    if (s.nilai_sas !== void 0) {
      const babText = s.sumatif_bab_summary ? ` (${s.sumatif_bab_summary})` : "";
      return `${i + 1}. [id=${s.id}] ${s.nama_siswa} | Rata2 Sumatif=${s.nilai_sumatif}${babText}, SAS=${s.nilai_sas}, Sikap=${s.nilai_sikap}, Nilai Akhir=${s.nilai_akhir}, Predikat=${s.predikat}, Status=${s.status_kktp}`;
    }
    return `${i + 1}. [id=${s.id}] ${s.nama_siswa} | Formatif=${s.nilai_formatif}, Sumatif=${s.nilai_sumatif}, Keterampilan=${s.nilai_keterampilan}, Sikap=${s.nilai_sikap}, Nilai Akhir=${s.nilai_akhir}, Predikat=${s.predikat}, Status=${s.status_kktp}`;
  }).join("\n");
  const prompt = [
    `Susun deskripsi capaian kompetensi rapor dan catatan guru yang objektif, hangat, dan konstruktif untuk siswa Madrasah Ibtidaiyah.`,
    `Mata Pelajaran: ${params.mapel}`,
    `Kelas / Fase: ${params.kelas} (Fase ${params.fase})`,
    `Semester: ${params.semester} | KKM/KKTP Acuan: ${params.kkm}`,
    params.materiPokok ? `Fokus Materi: ${params.materiPokok}` : "",
    `Rekap Ketuntasan Kelas: ${tuntasCount} dari ${params.students.length} siswa Tuntas.`,
    `
Data Nilai Asli Siswa (DILARANG mengarang siswa baru atau mengubah angka nilai):
${studentRowsText}`,
    `
ATURAN KETAT:
- Kembalikan tepat ${params.students.length} item pada array students dengan field "id" PERSIS sama seperti input [id=...].
- deskripsi_capaian (2-3 kalimat) wajib mencerminkan kekuatan dan area penguatan siswa berdasarkan nilai sumatif/asesmen dan sikap yang diberikan.
- catatan_guru (1-2 kalimat) memberikan motivasi konkret atau langkah pendampingan.
- catatan_kelas (1 paragraf ringkas) merangkum analisis ketuntasan kelas dan rekomendasi tindak lanjut guru (remedial/pengayaan).`
  ].filter(Boolean).join("\n");
  const thinkingConfig = resolveThinkingConfig(model, "Ringkas", true);
  const data = await callWithRetry(
    async ({ abortSignal, timeoutMs }) => {
      const text2 = await executeStructuredPrompt({
        config: aiConfig,
        prompt,
        systemInstruction: buildMiSystemInstruction(
          "Kurikulum Madrasah Terbaru (KMA 1503/2025 \xB7 KBC & Deep Learning 2026/2027)",
          params.fase
        ),
        schema,
        thinkingConfig,
        timeoutMs,
        abortSignal
      });
      return parseJsonSafe(text2, reportZod, "Laporan Hasil Belajar");
    },
    1,
    DEFAULT_TIMEOUT_MS,
    aiConfig.providerLabel
  );
  return { modelUsed: model, data };
}
async function testApiKey(params) {
  const mode = params.mode === "custom" ? "custom" : "default";
  const cleanKey = (params.apiKey ?? "").trim();
  if (mode === "custom" && !cleanKey) {
    throw Object.assign(new Error("API Key Kustom Gemini belum diisi."), { statusCode: 400 });
  }
  const config = await resolveUserAiConfig({
    keyMode: mode,
    overrideApiKey: mode === "custom" ? cleanKey : void 0,
    requestedModel: params.modelName
  });
  try {
    return await withTimeout(() => executePlainConnectionTest(config), 25e3);
  } catch (err) {
    throw formatUniversalAiError(err, config.providerLabel);
  }
}

// server/app.ts
var upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024
    // 10 MB
  }
});
var learningContextSchema = z3.object({
  madrasah: z3.string().max(200).optional(),
  guru: z3.string().max(200).optional(),
  tahunPelajaran: z3.string().max(40).optional(),
  semester: z3.string().max(20).optional(),
  kelas: z3.string().max(80).optional(),
  fase: z3.string().max(10).optional(),
  mapel: z3.string().max(150).optional(),
  materi: z3.string().max(400).optional(),
  alokasiWaktuJp: z3.number().min(0).max(500).optional(),
  jumlahPertemuan: z3.number().min(0).max(100).optional(),
  karakteristikSiswa: z3.string().max(2e3).optional(),
  kurikulum: z3.string().max(200).optional(),
  referensiCp: z3.string().max(4e3).optional(),
  tujuanPembelajaran: z3.string().max(4e3).optional(),
  modelPembelajaran: z3.string().max(200).optional(),
  metodePembelajaran: z3.string().max(400).optional(),
  catatanTambahan: z3.string().max(2e3).optional(),
  sourceContentText: z3.string().max(2e4).optional(),
  referenceTexts: z3.array(
    z3.object({
      title: z3.string().max(200),
      summary: z3.string().max(5e3).optional(),
      excerpt: z3.string().max(1e4)
    })
  ).max(5).optional()
});
var depthSchema = z3.enum(["Ringkas", "Standar", "Lengkap"]).optional();
function parseOrThrow(schema, body) {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw Object.assign(
      new Error(`Data permintaan tidak valid (${issue?.path.join(".") || "body"}: ${issue?.message || "invalid"}).`),
      { statusCode: 400 }
    );
  }
  return parsed.data;
}
function getHttpStatusForError(err) {
  if (err instanceof multer.MulterError) {
    return err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  }
  if (typeof err === "object" && err !== null && "statusCode" in err) {
    const code = Number(err.statusCode);
    if (code >= 400 && code < 600) return code;
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (msg.includes("tidak valid") || msg.includes("format berkas") || msg.includes("kosong")) {
    return 400;
  }
  if (msg.includes("kuota") || msg.includes("rate limit") || msg.includes("429")) {
    return 429;
  }
  return 500;
}
function extractGeminiKeyOverrides(req) {
  const rawMode = req.headers["x-gemini-key-mode"];
  const modeStr = Array.isArray(rawMode) ? rawMode[0] : rawMode;
  const geminiKeyMode = modeStr === "custom" ? "custom" : modeStr === "default" ? "default" : void 0;
  const rawKey = req.headers["x-custom-gemini-key"];
  const keyStr = (Array.isArray(rawKey) ? rawKey[0] : rawKey)?.trim();
  const customApiKey = geminiKeyMode === "custom" && keyStr && keyStr.length <= 500 ? keyStr : void 0;
  return { geminiKeyMode, customApiKey };
}
function createApiApp() {
  const app = express2();
  app.use(express2.json({ limit: "10mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "SIPENA-MISP Backend",
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
      ),
      dbConfigured: isPostgresConfigured()
    });
  });
  if (isPostgresConfigured()) {
    app.use("/api/db", createDbRouter());
  } else {
    app.use("/api/db", (_req, res) => {
      res.status(503).json({
        error: "Database PostgreSQL server belum dikonfigurasi. Aplikasi menggunakan penyimpanan Cloud Firestore.",
        code: "DB_NOT_CONFIGURED"
      });
    });
  }
  app.post(
    "/api/documents/extract",
    requireFirebaseAuth,
    upload.single("file"),
    async (req, res, next) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: "Silakan pilih berkas PDF, DOCX, atau TXT untuk diunggah." });
          return;
        }
        const extracted = await extractDocumentText(
          req.file.buffer,
          req.file.originalname,
          req.file.mimetype
        );
        const analyzeFlag = req.body?.analyze !== "false";
        const customTitle = typeof req.body?.title === "string" && req.body.title.trim() ? req.body.title.trim().slice(0, 200) : req.file.originalname.slice(0, 200);
        const modelName = typeof req.body?.modelName === "string" ? req.body.modelName : void 0;
        let analysis = null;
        let analysisWarning = null;
        if (analyzeFlag) {
          try {
            analysis = await analyzeDocument({
              title: customTitle,
              textContent: extracted.text,
              modelName,
              userId: req.uid,
              ...extractGeminiKeyOverrides(req)
            });
          } catch (aiErr) {
            analysisWarning = aiErr instanceof Error ? aiErr.message : "Analisis ringkasan AI belum dapat diselesaikan.";
            console.warn("Reference AI analysis warning:", analysisWarning);
          }
        }
        res.json({
          fileName: req.file.originalname.slice(0, 200),
          fileType: extracted.fileType,
          fileSizeBytes: req.file.size,
          extractedText: extracted.text,
          charCount: extracted.charCount,
          truncated: extracted.truncated,
          analysis: analysis?.data ?? null,
          analysisWarning,
          modelUsed: analysis?.modelUsed ?? null
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const generateDocBodySchema = z3.object({
    jenisDokumen: z3.string().min(2).max(60),
    context: learningContextSchema,
    depth: depthSchema,
    modelName: z3.string().max(120).optional(),
    options: z3.object({
      modePenyusunan: z3.string().max(80).optional(),
      pendekatanKktp: z3.string().max(80).optional(),
      hariEfektif: z3.number().int().min(1).max(300).optional(),
      jenisAdministrasi: z3.string().max(80).optional(),
      kkm: z3.number().int().min(0).max(100).optional(),
      targetPertemuan: z3.number().int().min(1).max(24).optional(),
      selectedTpCodes: z3.array(z3.string().max(40)).max(30).optional(),
      semesterCakupan: z3.enum(["1 Tahun", "Ganjil", "Genap"]).optional(),
      hariSekolah: z3.string().max(50).optional(),
      jpPerMinggu: z3.number().int().min(1).max(20).optional(),
      jamCadangan: z3.number().int().min(0).max(40).optional(),
      targetRpeSemester: z3.enum(["1 Tahun", "Ganjil", "Genap"]).optional()
    }).optional()
  });
  app.post(
    "/api/ai/generate-document",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(generateDocBodySchema, req.body);
        const started = Date.now();
        const result = await generateDocument({
          jenisDokumen: payload.jenisDokumen,
          context: payload.context,
          depth: payload.depth ?? "Standar",
          modelName: payload.modelName,
          options: payload.options,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const reviseDocBodySchema = z3.object({
    jenisDokumen: z3.string().min(2).max(60),
    currentData: z3.record(z3.string(), z3.unknown()),
    instruction: z3.string().min(3).max(2e3),
    targetSection: z3.string().max(80).optional(),
    context: learningContextSchema,
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/revise-document",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(reviseDocBodySchema, req.body);
        const started = Date.now();
        const result = await reviseDocument({
          jenisDokumen: payload.jenisDokumen,
          currentData: payload.currentData,
          instruction: payload.instruction,
          targetSection: payload.targetSection,
          context: payload.context,
          modelName: payload.modelName,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const analyzeDocBodySchema = z3.object({
    title: z3.string().min(2).max(200),
    textContent: z3.string().min(20).max(6e4),
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/analyze-document",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(analyzeDocBodySchema, req.body);
        const started = Date.now();
        const result = await analyzeDocument({
          ...payload,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const generateAssessmentBodySchema = z3.object({
    context: learningContextSchema,
    jenisAsesmen: z3.enum(["Diagnostik", "Formatif", "Sumatif"]),
    jumlahSoal: z3.number().int().min(1).max(40),
    bentukSoal: z3.array(z3.string().max(60)).min(1).max(7),
    tingkatKesulitan: z3.string().min(2).max(80),
    indikatorFokus: z3.string().max(1500).optional(),
    depth: depthSchema,
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/generate-assessment",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(generateAssessmentBodySchema, req.body);
        const started = Date.now();
        const result = await generateAssessment({
          ...payload,
          context: payload.context,
          depth: payload.depth ?? "Standar",
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const generateWorksheetBodySchema = z3.object({
    context: learningContextSchema,
    depth: depthSchema,
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/generate-worksheet",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(generateWorksheetBodySchema, req.body);
        const started = Date.now();
        const result = await generateWorksheet({
          context: payload.context,
          depth: payload.depth ?? "Standar",
          modelName: payload.modelName,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const generateMaterialBodySchema = z3.object({
    context: learningContextSchema,
    depth: depthSchema,
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/generate-teaching-material",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(generateMaterialBodySchema, req.body);
        const started = Date.now();
        const result = await generateTeachingMaterial({
          context: payload.context,
          depth: payload.depth ?? "Standar",
          modelName: payload.modelName,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const chatBodySchema = z3.object({
    message: z3.string().min(1).max(8e3),
    history: z3.array(
      z3.object({
        role: z3.enum(["user", "assistant"]),
        content: z3.string().max(15e3)
      })
    ).max(20).default([]),
    context: learningContextSchema.optional(),
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/chat",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(chatBodySchema, req.body);
        const started = Date.now();
        const result = await chatAssistant({
          message: payload.message,
          history: payload.history,
          context: payload.context,
          modelName: payload.modelName,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const generateReportDescSchema = z3.object({
    mapel: z3.string().min(1).max(150),
    kelas: z3.string().min(1).max(80),
    fase: z3.enum(["A", "B", "C"]),
    semester: z3.enum(["Ganjil", "Genap"]),
    kkm: z3.number().min(0).max(100),
    materiPokok: z3.string().max(400).optional(),
    students: z3.array(
      z3.object({
        id: z3.string().min(1).max(60),
        nama_siswa: z3.string().min(1).max(120),
        nilai_formatif: z3.number().min(0).max(100),
        nilai_sumatif: z3.number().min(0).max(100),
        nilai_keterampilan: z3.number().min(0).max(100),
        nilai_sas: z3.number().min(0).max(100).optional(),
        sumatif_bab_summary: z3.string().max(300).optional(),
        nilai_sikap: z3.string().max(40),
        nilai_akhir: z3.number().min(0).max(100),
        predikat: z3.string().max(10),
        status_kktp: z3.enum(["Tuntas", "Perlu Bimbingan"])
      })
    ).min(1).max(60),
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/generate-report-descriptions",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(generateReportDescSchema, req.body);
        const started = Date.now();
        const result = await generateStudentReportDescriptions({
          ...payload,
          userId: req.uid,
          ...extractGeminiKeyOverrides(req)
        });
        res.json({
          ...result,
          durationMs: Date.now() - started
        });
      } catch (err) {
        next(err);
      }
    }
  );
  const testKeySchema = z3.object({
    mode: z3.enum(["default", "custom"]).default("custom"),
    apiKey: z3.string().max(500).optional(),
    modelName: z3.string().max(120).optional()
  });
  app.post(
    "/api/ai/test-key",
    requireFirebaseAuth,
    async (req, res, next) => {
      try {
        const payload = parseOrThrow(testKeySchema, req.body);
        const result = await testApiKey({
          mode: payload.mode,
          apiKey: payload.apiKey,
          modelName: payload.modelName
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Endpoint API tidak ditemukan." });
  });
  app.use((err, req, res, next) => {
    if (!req.path.startsWith("/api/") && req.path !== "/api") {
      next(err);
      return;
    }
    const status = getHttpStatusForError(err);
    let message = err instanceof Error ? err.message : "Terjadi kesalahan internal pada server SIPENA-MISP.";
    if (err instanceof multer.MulterError) {
      message = err.code === "LIMIT_FILE_SIZE" ? "Ukuran berkas melebihi batas maksimal 10 MB." : "Berkas unggahan tidak valid atau gagal diterima server.";
    }
    if (status >= 500) {
      console.error(`[API ${status}] ${req.method} ${req.path}:`, err);
    }
    res.status(status).json({ error: message });
  });
  return app;
}

// server/vercelHandler.ts
var cachedApp = null;
function getApiApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}
function normalizeVercelApiUrl(req) {
  const rawUrl = req.url || "/";
  const parsed = new URL(rawUrl, "http://localhost");
  const rewrittenPath = parsed.searchParams.get("__path");
  if (rewrittenPath !== null) {
    parsed.searchParams.delete("__path");
  }
  let pathname = parsed.pathname;
  if (pathname === "/api/index" || pathname === "/api/index.mjs" || pathname === "/api" || pathname === "/") {
    if (rewrittenPath) {
      const cleaned = rewrittenPath.replace(/^\/+/, "");
      pathname = cleaned.startsWith("api/") ? `/${cleaned}` : `/api/${cleaned}`;
    } else {
      const origHeader = req.headers["x-vercel-original-url"] || req.headers["x-invoke-path"] || req.headers["x-forwarded-uri"];
      const origStr = Array.isArray(origHeader) ? origHeader[0] : origHeader;
      if (origStr && origStr.startsWith("/api/") && origStr !== "/api/index" && origStr !== "/api/index.mjs") {
        pathname = new URL(origStr, "http://localhost").pathname;
      }
    }
  } else if (!pathname.startsWith("/api/")) {
    pathname = `/api${pathname.startsWith("/") ? pathname : `/${pathname}`}`;
  }
  const qs = parsed.searchParams.toString();
  req.url = qs ? `${pathname}?${qs}` : pathname;
}
async function handler(req, res) {
  try {
    normalizeVercelApiUrl(req);
    const reqAny = req;
    if (reqAny.readableEnded && reqAny.body !== void 0 && reqAny._body !== true) {
      reqAny._body = true;
    }
    const app = getApiApp();
    await new Promise((resolve, reject) => {
      const onDone = () => {
        res.removeListener("finish", onDone);
        res.removeListener("close", onDone);
        res.removeListener("error", onError);
        resolve();
      };
      const onError = (err) => {
        res.removeListener("finish", onDone);
        res.removeListener("close", onDone);
        res.removeListener("error", onError);
        reject(err);
      };
      res.once("finish", onDone);
      res.once("close", onDone);
      res.once("error", onError);
      app(req, res);
    });
  } catch (err) {
    console.error("[Vercel API Handler Error]", err);
    if (!res.headersSent && !res.writableEnded) {
      const message = err instanceof Error ? err.message : "Terjadi kesalahan internal pada fungsi API server.";
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: message }));
    }
  }
}
export {
  handler as default
};
