# Security Specification — SIPENA MI (Firestore)

## 1. Data Invariants
1. Setiap dokumen pada koleksi pribadi (`madrasah`, `teachers`, `academic_years`, `classes`, `subjects`, `learning_contexts`, `documents`, `templates`, `ai_generations`, `learning_outcomes`, `learning_objectives`, `learning_sequences`, `annual_programs`, `semester_programs`, `learning_criteria`, `teaching_modules`, `assessments`, `assessment_questions`, `worksheets`, `teaching_materials`, `teacher_journals`, `ai_conversations`, `ai_messages`, `reference_documents`, `document_relationships`) wajib memiliki `userId == request.auth.uid`.
2. Dokumen pada `profiles/{userId}` dan `app_settings/{userId}` wajib memiliki `docId == request.auth.uid` dan `data.userId == request.auth.uid`.
3. `DocumentVersion` pada `/documents/{documentId}/versions/{versionId}` tidak boleh dibuat jika dokumen induk `/documents/{documentId}` tidak ada atau bukan milik `request.auth.uid`.
4. `AssessmentQuestion` pada `/assessment_questions/{questionId}` dan `AiMessage` pada `/ai_messages/{messageId}` wajib merujuk induk (`assessment_id` / `conversation_id`) yang benar-benar ada (`exists()`) dan dimiliki oleh `request.auth.uid` (`get(...).data.userId == request.auth.uid`).
5. `userId` dan `createdAt` bersifat immutable setelah dibuat; `createdAt` dan `updatedAt` wajib menggunakan `request.time` (`serverTimestamp()`).
6. `Profile.role` terkunci ke `'guru'` saat pembuatan dan tidak dapat dinaikkan menjadi admin oleh klien.
7. Seluruh query `list` wajib dibatasi `resource.data.userId == request.auth.uid` pada level aturan Firestore (tidak mengandalkan filter klien).
8. Pengguna wajib terautentikasi dengan email terverifikasi (`request.auth.token.email_verified == true`).
9. Semua array terstruktur (`elemen_cp`, `items`, `rows`, `kisi_kisi`, `opsi_jawaban`, `key_points`, `kegiatan_pembelajaran`, dll.) wajib dibatasi ukuran maksimumnya agar mencegah kelelahan sumber daya (Denial of Wallet).

## 2. The "Dirty Dozen" Adversarial Payloads (Harus Menghasilkan PERMISSION_DENIED)
1. **Identity Spoofing**: Membuat `teaching_modules` atau `madrasah` dengan `userId: "other-user-uid"` bukan `request.auth.uid`.
2. **Ghost Field / Shadow Update**: Menambahkan field ekstra `isAdmin: true` pada `profiles/{uid}` atau `ai_conversations/{id}`.
3. **Role Escalation**: Membuat `profiles/{uid}` dengan `role: "admin"` alih-alih `"guru"`.
4. **Unverified Email**: Melakukan penulisan ke `learning_outcomes/{id}` dengan `email_verified: false`.
5. **Path ID Poisoning**: Membuat dokumen dengan ID panjang > 128 karakter atau karakter ilegal (`../admin`).
6. **Timestamp Forgery**: Mengirim `createdAt` atau `updatedAt` berupa tanggal klien palsu alih-alih `request.time`.
7. **Immortal Field Tampering**: Mengubah `createdAt` atau `userId` pada operasi `update`.
8. **Orphaned Relational Write**: Membuat `/assessment_questions/{qId}` dengan `assessment_id` milik pengguna lain atau yang tidak ada, atau `/ai_messages/{mId}` dengan `conversation_id` milik pengguna lain.
9. **Blanket List Scraping**: Melakukan `getDocs(collection(db, 'teaching_modules'))` tanpa filter `where('userId', '==', uid)`.
10. **PII Cross-Read**: Membaca `teachers/{otherTeacherId}` atau `reference_documents/{otherRefId}` milik pengguna lain.
11. **Array Exhaustion**: Mengirim `rows` pada `annual_programs` dengan > 60 elemen atau `reference_document_ids` pada `ai_conversations` > 10 elemen.
12. **String Size Exhaustion (Denial of Wallet)**: Mengirim `extracted_text` sepanjang 500.000 karakter pada `reference_documents` (batas `maxLength: 60000`).

## 3. Tambahan Invarian Tahap 3 (Editor, Arsip, Template, Laporan Nilai)
1. Koleksi `student_reports/{reportId}` wajib terikat pada `userId == request.auth.uid`, hanya mengizinkan status valid (`Draft`, `Dalam pemeriksaan`, `Disetujui guru`, `Final`, `Arsip`), `kkm` integer `0..100`, `bobot_*` `0..100`, serta daftar `students` dibatasi maksimal 60 entri per kelas.
2. Field baru pada `documents` (`folder_name`, `template_style`, `content_blocks`, `linked_source_collection`, `linked_source_id`), `documents/{id}/versions` (`snapshot_blocks`), `templates` (`design_style`), dan `app_settings` (`default_export_format`, `default_template_style`) seluruhnya divalidasi ketat dengan `keys().hasOnly(...)`, tipe data, dan batas ukuran maksimum.

