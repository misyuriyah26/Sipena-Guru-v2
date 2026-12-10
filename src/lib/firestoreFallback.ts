import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  ensureFirestoreConnection,
  handleFirestoreError,
  OperationType,
  timestampToIso,
} from './firebase';
import type {
  AppSetting,
  DocumentBlock,
  Profile,
} from '../types/database';
import {
  BACKUP_COLLECTIONS,
  type BackupCollectionName,
} from '../utils/backupValidation';
import {
  blocksToPlainSummary,
  deserializeBlocksFromFirestore,
  sanitizeDocumentBlocks,
  serializeBlocksForFirestore,
} from '../utils/documentBlocks';
import {
  safeDepthLevel,
  safeDocStatus,
  safeFase,
  safeInt,
  safeNullableStr,
  safeOptId,
  safeReqFase,
  safeReqSemester,
  safeReqStr,
  safeReqTemplateStyle,
  safeSemester,
  safeStr,
  safeTagsList,
  safeTemplateStyle,
} from '../utils/firestoreSanitize';

function requireCurrentUid(): string {
  const user = auth.currentUser;
  if (!user || !user.uid) {
    throw new Error('Anda belum masuk. Silakan login terlebih dahulu.');
  }
  return user.uid;
}

function cleanPayload(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(data as Record<string, unknown>)) {
    if (val !== undefined) {
      out[key] = val;
    }
  }
  delete out.id;
  delete out.userId;
  delete out.user_id;
  delete out.createdAt;
  delete out.updatedAt;
  delete out.created_at;
  delete out.updated_at;
  delete out.upsertBySlot;
  return out;
}

function serializeDoc<T = Record<string, unknown>>(data: Record<string, unknown>, id: string): T {
  const result: Record<string, unknown> = { ...data, id };
  result.createdAt = timestampToIso(result.createdAt);
  result.updatedAt = timestampToIso(result.updatedAt);
  return result as T;
}

let uniqueIdSeq = 0;
function makeUniqueId(): string {
  uniqueIdSeq = (uniqueIdSeq + 1) % 1000000;
  return `${Date.now()}_${uniqueIdSeq.toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

const CURRICULUM_COLLECTIONS = new Set([
  'learning_outcomes',
  'learning_objectives',
  'learning_sequences',
  'annual_programs',
  'semester_programs',
  'academic_calendars',
  'effective_week_plans',
  'learning_criteria',
  'teaching_modules',
  'assessments',
  'worksheets',
  'teaching_materials',
  'teacher_journals',
  'templates',
]);

export async function handleFirestoreDbRequest<T>(
  rawPath: string,
  method: string = 'GET',
  body?: unknown
): Promise<T> {
  await ensureFirestoreConnection();
  const uid = requireCurrentUid();

  const url = new URL(rawPath, 'http://localhost');
  const pathname = url.pathname.replace(/^\/api\/db/, '').replace(/\/$/, '') || '/';
  const queryParams = url.searchParams;
  const segments = pathname.split('/').filter(Boolean); // e.g. ['profile'], ['teachers', 'abc123']

  const root = segments[0] || '';
  const sub = segments[1] || '';
  const third = segments[2] || '';

  // 1. Profile: /profile, /profile/ensure
  if (root === 'profile') {
    const profRef = doc(db, 'profiles', uid);
    if (method === 'GET' && !sub) {
      try {
        const snap = await getDoc(profRef);
        return { data: snap.exists() ? serializeDoc<Profile>(snap.data(), snap.id) : null } as T;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
      }
    }

    if (method === 'POST' && sub === 'ensure') {
      try {
        const snap = await getDoc(profRef);
        if (snap.exists()) {
          return { data: serializeDoc<Profile>(snap.data(), snap.id) } as T;
        }
        const b = cleanPayload(body);
        const email = safeNullableStr(b.email ?? auth.currentUser?.email ?? null, 150);
        const fallbackName = safeStr(
          b.full_name || (email ? email.split('@')[0] : 'Guru MI'),
          120
        );
        const initData = {
          userId: uid,
          full_name: fallbackName || 'Guru MI',
          email,
          avatar_url: safeNullableStr(b.avatar_url, 250000),
          role: 'guru',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(profRef, initData);
        return {
          data: {
            ...initData,
            id: uid,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        } as T;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `profiles/${uid}`);
      }
    }

    if (method === 'PUT' && !sub) {
      try {
        const snap = await getDoc(profRef);
        const b = cleanPayload(body);
        const fullName = safeReqStr(b.full_name, 'Guru MI', 1, 120);
        const email = safeNullableStr(b.email ?? auth.currentUser?.email ?? null, 150);
        const avatarUrl = safeNullableStr(b.avatar_url, 250000);

        if (!snap.exists()) {
          const initData = {
            userId: uid,
            full_name: fullName,
            email,
            avatar_url: avatarUrl,
            role: 'guru',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(profRef, initData);
          return {
            data: {
              ...initData,
              id: uid,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          } as T;
        }

        const updateData: Record<string, unknown> = {
          full_name: fullName,
          email,
          updatedAt: serverTimestamp(),
        };
        if (b.avatar_url !== undefined) {
          updateData.avatar_url = avatarUrl;
        }
        await updateDoc(profRef, updateData);
        const fresh = await getDoc(profRef);
        return { data: serializeDoc<Profile>(fresh.data()!, uid) } as T;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `profiles/${uid}`);
      }
    }
  }

  // 2. Settings: /settings
  if (root === 'settings') {
    const setRef = doc(db, 'app_settings', uid);
    if (method === 'GET') {
      try {
        const snap = await getDoc(setRef);
        if (snap.exists()) {
          const d = snap.data();
          return { data: serializeDoc<AppSetting>({ ...d, gemini_api_key: null }, snap.id) } as T;
        }
        const defaultSettings = {
          userId: uid,
          active_academic_year_id: null,
          active_madrasah_id: null,
          active_teacher_id: null,
          kurikulum_default: 'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          ukuran_kertas: 'A4',
          kop_surat_otomatis: true,
          bahasa_dokumen: 'id',
          ai_model_default: 'gemini-4-hydrogen',
          ai_provider: 'default',
          ai_base_url: null,
          default_export_format: 'DOCX',
          default_template_style: 'Madrasah',
          kop_config: null,
          app_theme: 'madrasah-emerald',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(setRef, defaultSettings);
        return {
          data: {
            ...defaultSettings,
            id: uid,
            gemini_api_key: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        } as T;
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `app_settings/${uid}`);
      }
    }

    if (method === 'PUT') {
      try {
        const snap = await getDoc(setRef);
        const b = cleanPayload(body);
        const kurikulumDefault = safeReqStr(
          b.kurikulum_default ?? 'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          'Kurikulum Madrasah Terbaru (KMA 1503/2025 · KBC & Deep Learning 2026/2027)',
          3,
          200
        );
        const ukuranKertas =
          b.ukuran_kertas === 'F4' || b.ukuran_kertas === 'Letter' || b.ukuran_kertas === 'A4'
            ? b.ukuran_kertas
            : 'A4';
        const kopOtomatis = b.kop_surat_otomatis !== undefined ? Boolean(b.kop_surat_otomatis) : true;
        const aiModel = safeNullableStr(b.ai_model_default, 80) ?? 'gemini-4-hydrogen';
        const aiProvider = b.ai_provider === 'custom' ? 'custom' : 'default';
        const aiBaseUrl = null;
        const exportFmt = b.default_export_format === 'PDF' ? 'PDF' : 'DOCX';
        const tplStyle =
          b.default_template_style === 'Formal' ||
          b.default_template_style === 'Minimalis' ||
          b.default_template_style === 'Modern'
            ? b.default_template_style
            : 'Madrasah';
        const theme =
          b.app_theme === 'emerald-executive' ||
          b.app_theme === 'ocean-sapphire' ||
          b.app_theme === 'royal-teal' ||
          b.app_theme === 'warm-classic'
            ? b.app_theme
            : 'madrasah-emerald';

        const payloadToWrite: Record<string, unknown> = {
          active_academic_year_id: safeOptId(b.active_academic_year_id),
          active_madrasah_id: safeOptId(b.active_madrasah_id),
          active_teacher_id: safeOptId(b.active_teacher_id),
          kurikulum_default: kurikulumDefault,
          ukuran_kertas: ukuranKertas,
          kop_surat_otomatis: kopOtomatis,
          bahasa_dokumen: 'id',
          ai_model_default: aiModel,
          ai_provider: aiProvider,
          ai_base_url: aiBaseUrl,
          default_export_format: exportFmt,
          default_template_style: tplStyle,
          kop_config: (b.kop_config && typeof b.kop_config === 'object') ? b.kop_config : null,
          app_theme: theme,
          updatedAt: serverTimestamp(),
        };

        if (!snap.exists()) {
          await setDoc(setRef, {
            ...payloadToWrite,
            userId: uid,
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(setRef, payloadToWrite);
        }

        const fresh = await getDoc(setRef);
        return { data: serializeDoc<AppSetting>({ ...fresh.data()!, gemini_api_key: null }, uid) } as T;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `app_settings/${uid}`);
      }
    }
  }

  // Helper for generic collection list
  const queryUserCollection = async (colName: string): Promise<Record<string, unknown>[]> => {
    try {
      const q = query(collection(db, colName), where('userId', '==', uid), limit(500));
      const snaps = await getDocs(q);
      const rows: Record<string, unknown>[] = [];
      snaps.forEach((s) => {
        const item = serializeDoc(s.data(), s.id);
        if (colName === 'documents' && 'content_blocks' in item) {
          item.content_blocks = deserializeBlocksFromFirestore(item.content_blocks);
        }
        rows.push(item);
      });
      return rows;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
      return [];
    }
  };

  // Helper for generic create
  const createUserDoc = async (colName: string, dataInput: unknown, customId?: string): Promise<Record<string, unknown>> => {
    const docId = customId || makeUniqueId();
    const docRef = doc(db, colName, docId);
    const clean = cleanPayload(dataInput);
    if (colName === 'documents' && 'content_blocks' in clean) {
      clean.content_blocks = serializeBlocksForFirestore(clean.content_blocks);
    }
    const writeData = {
      ...clean,
      userId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(docRef, writeData);
      const out = serializeDoc({ ...writeData, createdAt: new Date(), updatedAt: new Date() }, docId);
      if (colName === 'documents' && 'content_blocks' in out) {
        out.content_blocks = deserializeBlocksFromFirestore(out.content_blocks);
      }
      return out;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${colName}/${docId}`);
      throw err;
    }
  };

  // Helper for generic update
  const updateUserDoc = async (colName: string, docId: string, dataInput: unknown): Promise<Record<string, unknown>> => {
    const docRef = doc(db, colName, docId);
    try {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists() || existingSnap.data()?.userId !== uid) {
        throw new Error('Dokumen tidak ditemukan.');
      }
      const clean = cleanPayload(dataInput);
      if (colName === 'documents' && 'content_blocks' in clean) {
        clean.content_blocks = serializeBlocksForFirestore(clean.content_blocks);
      }
      const updateData = {
        ...clean,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(docRef, updateData);
      const fresh = await getDoc(docRef);
      const out = serializeDoc(fresh.data()!, docId);
      if (colName === 'documents' && 'content_blocks' in out) {
        out.content_blocks = deserializeBlocksFromFirestore(out.content_blocks);
      }
      return out;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${colName}/${docId}`);
      throw err;
    }
  };

  // Helper for generic delete
  const deleteUserDoc = async (colName: string, docId: string) => {
    const docRef = doc(db, colName, docId);
    try {
      const existingSnap = await getDoc(docRef);
      if (!existingSnap.exists() || existingSnap.data()?.userId !== uid) {
        throw new Error('Dokumen tidak ditemukan.');
      }
      await deleteDoc(docRef);
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${colName}/${docId}`);
    }
  };

  // 3. Madrasah
  if (root === 'madrasah') {
    if (method === 'GET') {
      const rows = await queryUserCollection('madrasah');
      rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('madrasah', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('madrasah', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('madrasah', sub);
      return { ok: true } as T;
    }
  }

  // 4. Teachers
  if (root === 'teachers') {
    if (method === 'GET') {
      const rows = await queryUserCollection('teachers');
      rows.sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return String(a.nama_lengkap || '').localeCompare(String(b.nama_lengkap || ''), 'id');
      });
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      if (b.is_primary) {
        const others = await queryUserCollection('teachers');
        for (const o of others) {
          if (o.is_primary && o.id) {
            await updateDoc(doc(db, 'teachers', String(o.id)), {
              is_primary: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      const created = await createUserDoc('teachers', b);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const b = cleanPayload(body);
      if (b.is_primary) {
        const others = await queryUserCollection('teachers');
        for (const o of others) {
          if (o.is_primary && o.id !== sub) {
            await updateDoc(doc(db, 'teachers', String(o.id)), {
              is_primary: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      const updated = await updateUserDoc('teachers', sub, b);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('teachers', sub);
      return { ok: true } as T;
    }
  }

  // 5. Academic Years
  if (root === 'academic-years') {
    if (method === 'GET') {
      const rows = await queryUserCollection('academic_years');
      rows.sort((a, b) => {
        if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
        return String(b.tahun_pelajaran || '').localeCompare(String(a.tahun_pelajaran || ''));
      });
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      if (b.is_active) {
        const others = await queryUserCollection('academic_years');
        for (const o of others) {
          if (o.is_active && o.id) {
            await updateDoc(doc(db, 'academic_years', String(o.id)), {
              is_active: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      const created = await createUserDoc('academic_years', b);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const b = cleanPayload(body);
      if (b.is_active) {
        const others = await queryUserCollection('academic_years');
        for (const o of others) {
          if (o.is_active && o.id !== sub) {
            await updateDoc(doc(db, 'academic_years', String(o.id)), {
              is_active: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      const updated = await updateUserDoc('academic_years', sub, b);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('academic_years', sub);
      return { ok: true } as T;
    }
  }

  // 6. Classes
  if (root === 'classes') {
    if (method === 'GET') {
      const rows = await queryUserCollection('classes');
      rows.sort((a, b) => {
        if (Number(a.tingkat) !== Number(b.tingkat)) return Number(a.tingkat) - Number(b.tingkat);
        return String(a.nama_rombel || '').localeCompare(String(b.nama_rombel || ''), 'id');
      });
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('classes', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('classes', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('classes', sub);
      return { ok: true } as T;
    }
  }

  // 7. Students: /students, /students/bulk, /students/:id/biometric
  if (root === 'students') {
    if (method === 'GET') {
      const rows = await queryUserCollection('students');
      rows.sort((a, b) => String(a.nama_lengkap || '').localeCompare(String(b.nama_lengkap || ''), 'id'));
      return { data: rows } as T;
    }
    if (method === 'POST' && sub === 'bulk') {
      const rowsInput = Array.isArray((body as { rows?: unknown[] })?.rows)
        ? (body as { rows: Record<string, unknown>[] }).rows
        : [];
      if (rowsInput.length === 0) {
        return { imported: 0 } as T;
      }
      const batch = writeBatch(db);
      let count = 0;
      for (const item of rowsInput.slice(0, 500)) {
        const docId = makeUniqueId();
        const docRef = doc(db, 'students', docId);
        const clean = cleanPayload(item);
        batch.set(docRef, {
          ...clean,
          userId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
      await batch.commit();
      return { imported: count } as T;
    }
    if (method === 'POST' && !sub) {
      const created = await createUserDoc('students', body);
      return { data: created } as T;
    }
    if (method === 'PATCH' && sub && third === 'biometric') {
      const b = cleanPayload(body);
      const updateData: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (b.barcode_code !== undefined) {
        updateData.barcode_code = safeNullableStr(b.barcode_code, 80);
      }
      if (b.face_descriptor !== undefined) {
        if (b.face_descriptor === null) {
          updateData.face_descriptor = null;
          updateData.face_enrolled_at = null;
        } else if (Array.isArray(b.face_descriptor) && b.face_descriptor.length === 128) {
          updateData.face_descriptor = b.face_descriptor;
          updateData.face_enrolled_at = safeNullableStr(b.face_enrolled_at, 40) ?? new Date().toISOString();
        }
      }
      const docRef = doc(db, 'students', sub);
      await updateDoc(docRef, updateData);
      const fresh = await getDoc(docRef);
      return { data: serializeDoc(fresh.data()!, sub) } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('students', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('students', sub);
      return { ok: true } as T;
    }
  }

  // 8. Subjects: /subjects, /subjects/seed
  if (root === 'subjects') {
    if (method === 'GET') {
      const rows = await queryUserCollection('subjects');
      rows.sort((a, b) => {
        const grp = String(a.kelompok || '').localeCompare(String(b.kelompok || ''), 'id');
        if (grp !== 0) return grp;
        return String(a.nama_mapel || '').localeCompare(String(b.nama_mapel || ''), 'id');
      });
      return { data: rows } as T;
    }
    if (method === 'POST' && sub === 'seed') {
      const presets = Array.isArray((body as { presets?: unknown[] })?.presets)
        ? (body as { presets: Record<string, unknown>[] }).presets
        : [];
      if (presets.length === 0) return { inserted: 0 } as T;
      const existing = await queryUserCollection('subjects');
      const existingNames = new Set(existing.map((item) => String(item.nama_mapel || '').trim().toLowerCase()));
      const missing = presets.filter(
        (p) => typeof p?.nama_mapel === 'string' && !existingNames.has(p.nama_mapel.trim().toLowerCase())
      );
      if (missing.length === 0) return { inserted: 0 } as T;
      const batch = writeBatch(db);
      for (const p of missing.slice(0, 50)) {
        const id = makeUniqueId();
        const docRef = doc(db, 'subjects', id);
        batch.set(docRef, {
          userId: uid,
          kode_mapel: safeNullableStr(p.kode_mapel, 20),
          nama_mapel: safeStr(p.nama_mapel, 120),
          kelompok: safeReqStr(p.kelompok, 'Umum', 1, 60),
          is_default: true,
          kkm: p.kkm !== null && p.kkm !== undefined ? safeInt(p.kkm, 75, 0, 100) : null,
          deskripsi: safeNullableStr(p.deskripsi, 400),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return { inserted: missing.length } as T;
    }
    if (method === 'POST' && !sub) {
      const created = await createUserDoc('subjects', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('subjects', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('subjects', sub);
      return { ok: true } as T;
    }
  }

  // 9. Learning Contexts
  if (root === 'learning-contexts') {
    if (method === 'GET') {
      const rows = await queryUserCollection('learning_contexts');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('learning_contexts', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('learning_contexts', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('learning_contexts', sub);
      return { ok: true } as T;
    }
  }

  // 10. Documents: /documents, /documents/:id/versions, /documents/:id/editor-content
  if (root === 'documents') {
    if (method === 'GET' && !sub) {
      const rows = await queryUserCollection('documents');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }

    if (method === 'GET' && sub && third === 'versions') {
      const vQuery = query(
        collection(db, 'documents', sub, 'versions'),
        where('userId', '==', uid),
        limit(100)
      );
      const vSnaps = await getDocs(vQuery);
      const vRows: Record<string, unknown>[] = [];
      vSnaps.forEach((s) => {
        const item = serializeDoc(s.data(), s.id);
        if ('snapshot_blocks' in item) {
          item.snapshot_blocks = deserializeBlocksFromFirestore(item.snapshot_blocks);
        }
        vRows.push(item);
      });
      vRows.sort((a, b) => Number(b.version_number || 0) - Number(a.version_number || 0));
      return { data: vRows } as T;
    }

    if (method === 'POST' && !sub) {
      const b = cleanPayload(body);
      const docId = makeUniqueId();
      const docRef = doc(db, 'documents', docId);
      const blocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(b.content_blocks));
      const serializedBlocks = serializeBlocksForFirestore(blocks);
      const safeJudul = safeReqStr(b.judul, 'Dokumen Perangkat Ajar', 3, 200);

      await setDoc(docRef, {
        userId: uid,
        madrasah_id: safeOptId(b.madrasah_id),
        teacher_id: safeOptId(b.teacher_id),
        academic_year_id: safeOptId(b.academic_year_id),
        class_id: safeOptId(b.class_id),
        subject_id: safeOptId(b.subject_id),
        learning_context_id: safeOptId(b.learning_context_id),
        judul: safeJudul,
        jenis_dokumen: safeReqStr(b.jenis_dokumen, 'Modul Ajar', 2, 60),
        semester: safeSemester(b.semester),
        fase: safeFase(b.fase),
        status: safeDocStatus(b.status, 'Draft'),
        ringkasan: safeNullableStr(b.ringkasan, 1000),
        file_url: safeNullableStr(b.file_url, 500),
        folder_name: safeNullableStr(b.folder_name, 100),
        template_style: safeTemplateStyle(b.template_style) ?? 'Madrasah',
        content_blocks: serializedBlocks,
        linked_source_collection: safeNullableStr(b.linked_source_collection, 60),
        linked_source_id: safeOptId(b.linked_source_id),
        tags: safeTagsList(b.tags),
        version_number: 1,
        is_archived: b.is_archived !== undefined ? Boolean(b.is_archived) : safeDocStatus(b.status) === 'Arsip',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const verId = makeUniqueId();
      await setDoc(doc(db, 'documents', docId, 'versions', verId), {
        userId: uid,
        document_id: docId,
        version_number: 1,
        judul: safeJudul,
        catatan_perubahan: 'Versi awal dokumen dibuat.',
        snapshot_blocks: serializedBlocks,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const snap = await getDoc(docRef);
      const out = serializeDoc(snap.data()!, docId);
      out.content_blocks = blocks;
      return { data: out } as T;
    }

    if (method === 'POST' && sub && third === 'editor-content') {
      const b = cleanPayload(body);
      const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(b.content_blocks));
      const serializedBlocks = serializeBlocksForFirestore(cleanBlocks);
      const safeJudul = safeReqStr(b.judul, 'Dokumen Perangkat Ajar', 3, 200);
      const safeStatus = safeDocStatus(b.status);
      const safeStyle = safeReqTemplateStyle(b.template_style, 'Madrasah');
      const createSnapshot = Boolean(b.createVersionSnapshot);
      const currentVer = safeInt(b.currentVersionNumber, 1, 1, 1000);
      const nextVersion = createSnapshot ? Math.min(currentVer + 1, 1000) : currentVer;
      const summary = blocksToPlainSummary(cleanBlocks);

      const docRef = doc(db, 'documents', sub);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists() || docSnap.data()?.userId !== uid) {
        throw new Error('Dokumen tidak ditemukan.');
      }

      await updateDoc(docRef, {
        judul: safeJudul,
        status: safeStatus,
        folder_name: safeNullableStr(b.folder_name, 100),
        template_style: safeStyle,
        content_blocks: serializedBlocks,
        ringkasan: summary ? summary.slice(0, 1000) : null,
        version_number: nextVersion,
        is_archived: safeStatus === 'Arsip',
        updatedAt: serverTimestamp(),
      });

      if (createSnapshot) {
        const verId = makeUniqueId();
        await setDoc(doc(db, 'documents', sub, 'versions', verId), {
          userId: uid,
          document_id: sub,
          version_number: nextVersion,
          judul: safeJudul,
          catatan_perubahan: safeNullableStr(
            b.catatanPerubahan || 'Disimpan secara manual melalui Editor Dokumen SIPENA-MISP.',
            500
          ),
          snapshot_blocks: serializedBlocks,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const fresh = await getDoc(docRef);
      const out = serializeDoc(fresh.data()!, sub);
      out.content_blocks = cleanBlocks;
      return { data: out } as T;
    }

    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('documents', sub, body);
      return { data: updated } as T;
    }

    if (method === 'DELETE' && sub) {
      await deleteUserDoc('documents', sub);
      return { ok: true } as T;
    }
  }

  // 11. Archive Sync: /archive/sync
  if (root === 'archive' && sub === 'sync' && method === 'POST') {
    const b = cleanPayload(body);
    const meta = (b.meta && typeof b.meta === 'object' ? b.meta : {}) as Record<string, unknown>;
    const safeJenis = safeReqStr(b.jenisDokumen, 'Modul Ajar', 2, 60);
    const safeJudul = safeReqStr(b.judul, `Dokumen ${safeJenis}`, 3, 200);
    const status = safeDocStatus(meta.status, 'Draft');
    const safeVer = safeInt(b.versionNumber, 1, 1, 1000);
    const cleanBlocks = sanitizeDocumentBlocks(deserializeBlocksFromFirestore(b.contentBlocks));
    const serializedBlocks = serializeBlocksForFirestore(cleanBlocks);
    const safeExistingDocId = safeOptId(b.existingDocumentId);
    const safeLinkedCol = safeNullableStr(b.linkedSourceCollection, 60);
    const safeLinkedId = safeOptId(b.linkedSourceId);
    const safeTags = safeTagsList([safeJenis.toLowerCase()]);

    let targetDocId = safeExistingDocId;

    if (targetDocId) {
      const docRef = doc(db, 'documents', targetDocId);
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists() && existingSnap.data()?.userId === uid) {
        const blocksToSave =
          serializedBlocks.length > 0
            ? serializedBlocks
            : existingSnap.data()?.content_blocks || [];

        await updateDoc(docRef, {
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
          ringkasan: safeNullableStr(meta.ringkasan, 1000),
          content_blocks: blocksToSave,
          linked_source_collection: safeLinkedCol ?? existingSnap.data()?.linked_source_collection ?? null,
          linked_source_id: safeLinkedId ?? existingSnap.data()?.linked_source_id ?? null,
          tags: safeTags,
          version_number: safeVer,
          is_archived: status === 'Arsip',
          updatedAt: serverTimestamp(),
        });

        const verId = makeUniqueId();
        await setDoc(doc(db, 'documents', targetDocId, 'versions', verId), {
          userId: uid,
          document_id: targetDocId,
          version_number: safeVer,
          judul: safeJudul,
          catatan_perubahan: safeNullableStr(
            b.changeNote || 'Pembaruan perangkat ajar dari generator AI.',
            500
          ),
          snapshot_blocks: blocksToSave,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return { documentId: targetDocId } as T;
      }
    }

    targetDocId = makeUniqueId();
    const docRef = doc(db, 'documents', targetDocId);
    await setDoc(docRef, {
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
      ringkasan: safeNullableStr(meta.ringkasan, 1000),
      file_url: null,
      folder_name: null,
      template_style: 'Madrasah',
      content_blocks: serializedBlocks,
      linked_source_collection: safeLinkedCol,
      linked_source_id: safeLinkedId,
      tags: safeTags,
      version_number: 1,
      is_archived: status === 'Arsip',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const verId = makeUniqueId();
    await setDoc(doc(db, 'documents', targetDocId, 'versions', verId), {
      userId: uid,
      document_id: targetDocId,
      version_number: 1,
      judul: safeJudul,
      catatan_perubahan: safeNullableStr(
        b.changeNote || 'Dokumen dibuat melalui generator SIPENA-MISP.',
        500
      ),
      snapshot_blocks: serializedBlocks,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return { documentId: targetDocId } as T;
  }

  // 12. Relationships & Upstream Status
  if (root === 'relationships') {
    if (method === 'GET') {
      const rows = await queryUserCollection('document_relationships');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      const safeSourceId = safeOptId(b.sourceId);
      const safeTargetId = safeOptId(b.targetId);
      if (!safeSourceId || !safeTargetId) {
        return { ok: true } as T;
      }
      const targetCollection = safeReqStr(b.targetCollection, 'documents', 2, 60);
      const nowIso = new Date().toISOString().slice(0, 50);

      const q = query(
        collection(db, 'document_relationships'),
        where('userId', '==', uid),
        where('source_id', '==', safeSourceId),
        limit(20)
      );
      const snap = await getDocs(q);
      let matchDocId: string | null = null;
      for (const s of snap.docs) {
        const d = s.data();
        if (d.target_id === safeTargetId && d.target_collection === targetCollection) {
          matchDocId = s.id;
          break;
        }
      }

      if (matchDocId) {
        await updateDoc(doc(db, 'document_relationships', matchDocId), {
          source_title: safeNullableStr(b.sourceTitle, 200),
          source_updated_at: safeNullableStr(b.sourceUpdatedAt, 50),
          target_title: safeNullableStr(b.targetTitle, 200),
          synced_at: nowIso,
          updatedAt: serverTimestamp(),
        });
      } else {
        const relId = makeUniqueId();
        await setDoc(doc(db, 'document_relationships', relId), {
          userId: uid,
          source_collection: safeReqStr(b.sourceCollection, 'documents', 2, 60),
          source_id: safeSourceId,
          source_title: safeNullableStr(b.sourceTitle, 200),
          source_type: safeReqStr(b.sourceType, 'Dokumen', 1, 60),
          source_updated_at: safeNullableStr(b.sourceUpdatedAt, 50),
          target_collection: targetCollection,
          target_id: safeTargetId,
          target_title: safeNullableStr(b.targetTitle, 200),
          target_type: safeReqStr(b.targetType, 'Dokumen', 1, 60),
          synced_at: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { ok: true } as T;
    }
  }

  if (root === 'upstream-status' && method === 'GET') {
    const sourceCollection = queryParams.get('sourceCollection') || '';
    const sourceId = queryParams.get('sourceId') || '';
    const recorded = queryParams.get('recordedSourceUpdatedAt') || '';
    const sourceTypeLabel = queryParams.get('sourceTypeLabel') || 'Dokumen';

    if (!sourceId || !CURRICULUM_COLLECTIONS.has(sourceCollection)) {
      return { data: null } as T;
    }
    try {
      const snap = await getDoc(doc(db, sourceCollection, sourceId));
      if (!snap.exists() || snap.data()?.userId !== uid) {
        return { data: null } as T;
      }
      const d = snap.data();
      const latestUpdatedAt = timestampToIso(d.updatedAt);
      const isOutdated =
        !recorded || new Date(latestUpdatedAt).getTime() > new Date(recorded).getTime() + 1000;
      const title = typeof d.judul === 'string' ? d.judul : sourceTypeLabel;
      return {
        data: {
          isOutdated,
          sourceId,
          sourceCollection,
          sourceTitle: title,
          sourceType: sourceTypeLabel,
          sourceLatestUpdatedAt: latestUpdatedAt,
          recordedSourceUpdatedAt: recorded,
        },
      } as T;
    } catch {
      return { data: null } as T;
    }
  }

  // 13. Assessments: /assessments/:id/questions, /assessments/save, /assessments/:id
  if (root === 'assessments') {
    if (sub && third === 'questions' && method === 'GET') {
      const q = query(
        collection(db, 'assessment_questions'),
        where('userId', '==', uid),
        where('assessment_id', '==', sub),
        limit(100)
      );
      const snaps = await getDocs(q);
      const list: Record<string, unknown>[] = [];
      snaps.forEach((s) => list.push(serializeDoc(s.data(), s.id)));
      list.sort((a, b) => Number(a.nomor_soal || 0) - Number(b.nomor_soal || 0));
      return { data: list } as T;
    }

    if (sub === 'save' && method === 'POST') {
      const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
      const existingId = safeOptId(b.existingId) ?? undefined;
      const header = cleanPayload(b.header);
      const questionsInput = Array.isArray(b.questions) ? (b.questions as Record<string, unknown>[]) : [];

      let savedAssessmentId = existingId;
      let savedHeaderData: Record<string, unknown>;

      if (savedAssessmentId) {
        const asRef = doc(db, 'assessments', savedAssessmentId);
        await updateDoc(asRef, {
          ...header,
          updatedAt: serverTimestamp(),
        });
        const fresh = await getDoc(asRef);
        savedHeaderData = serializeDoc(fresh.data()!, savedAssessmentId);

        // Delete existing questions
        const qSnap = await getDocs(
          query(
            collection(db, 'assessment_questions'),
            where('userId', '==', uid),
            where('assessment_id', '==', savedAssessmentId),
            limit(100)
          )
        );
        const delBatch = writeBatch(db);
        qSnap.forEach((docSnap) => delBatch.delete(docSnap.ref));
        await delBatch.commit();
      } else {
        savedAssessmentId = makeUniqueId();
        const asRef = doc(db, 'assessments', savedAssessmentId);
        const writeData = {
          ...header,
          userId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(asRef, writeData);
        savedHeaderData = serializeDoc({ ...writeData, createdAt: new Date(), updatedAt: new Date() }, savedAssessmentId);

        const docId = safeOptId(header.document_id);
        if (docId) {
          await updateDoc(doc(db, 'documents', docId), {
            linked_source_id: savedAssessmentId,
            updatedAt: serverTimestamp(),
          }).catch(() => null);
        }
      }

      const savedQuestions: Record<string, unknown>[] = [];
      if (questionsInput.length > 0) {
        const qBatch = writeBatch(db);
        for (let idx = 0; idx < Math.min(questionsInput.length, 60); idx++) {
          const q = questionsInput[idx];
          const qId = makeUniqueId();
          const qRef = doc(db, 'assessment_questions', qId);
          const qData = {
            userId: uid,
            assessment_id: savedAssessmentId,
            nomor_soal: safeInt(q?.nomor_soal, idx + 1, 1, 100),
            bentuk_soal: safeStr(q?.bentuk_soal, 60),
            level_kognitif: safeNullableStr(q?.level_kognitif, 40),
            indikator_soal: safeNullableStr(q?.indikator_soal, 1000),
            tujuan_pembelajaran: safeNullableStr(q?.tujuan_pembelajaran, 1000),
            pertanyaan: safeStr(q?.pertanyaan, 4000),
            opsi_jawaban: Array.isArray(q?.opsi_jawaban) ? (q.opsi_jawaban as string[]) : [],
            pasangan_menjodohkan: Array.isArray(q?.pasangan_menjodohkan)
              ? (q.pasangan_menjodohkan as Array<{ kiri: string; kanan: string }>)
              : [],
            kunci_jawaban: safeStr(q?.kunci_jawaban, 2000),
            pembahasan: safeNullableStr(q?.pembahasan, 3000),
            skor_maksimal: safeInt(q?.skor_maksimal, 1, 1, 100),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          qBatch.set(qRef, qData);
          savedQuestions.push({
            ...qData,
            id: qId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
        await qBatch.commit();
      }

      return {
        assessment: savedHeaderData,
        questions: savedQuestions.sort((a, b) => Number(a.nomor_soal || 0) - Number(b.nomor_soal || 0)),
      } as T;
    }

    if (method === 'DELETE' && sub) {
      await deleteUserDoc('assessments', sub);
      const qSnap = await getDocs(
        query(
          collection(db, 'assessment_questions'),
          where('userId', '==', uid),
          where('assessment_id', '==', sub),
          limit(100)
        )
      );
      const batch = writeBatch(db);
      qSnap.forEach((s) => batch.delete(s.ref));
      await batch.commit();
      return { ok: true } as T;
    }
  }

  // 14. Student Reports: /student-reports (supports upsertBySlot)
  if (root === 'student-reports') {
    if (method === 'GET') {
      const rows = await queryUserCollection('student_reports');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      const upsertBySlot = Boolean((body as { upsertBySlot?: boolean })?.upsertBySlot);
      if (upsertBySlot) {
        const existingRows = await queryUserCollection('student_reports');
        const targetClass = safeOptId(b.class_id);
        const targetSubject = safeOptId(b.subject_id);
        const targetSem = safeReqSemester(b.semester, 'Ganjil');
        const targetYear = safeOptId(b.academic_year_id);
        const match = existingRows.find(
          (r) =>
            (r.class_id ?? null) === targetClass &&
            (r.subject_id ?? null) === targetSubject &&
            r.semester === targetSem &&
            (!targetYear || !r.academic_year_id || r.academic_year_id === targetYear)
        );
        if (match && match.id) {
          const updated = await updateUserDoc('student_reports', String(match.id), b);
          return { data: updated, replacedExisting: true } as T;
        }
      }
      const created = await createUserDoc('student_reports', b);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('student_reports', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('student_reports', sub);
      return { ok: true } as T;
    }
  }

  // 15. Student Attendance Sessions: /attendance
  if (root === 'attendance') {
    if (method === 'GET') {
      const rows = await queryUserCollection('student_attendance_sessions');
      const classId = queryParams.get('classId');
      const month = queryParams.get('month');
      const from = queryParams.get('from');
      const to = queryParams.get('to');
      const semester = queryParams.get('semester');
      const subjectId = queryParams.get('subjectId');

      const filtered = rows.filter((r) => {
        const tgl = String(r.tanggal || '');
        if (classId && r.class_id !== classId) return false;
        if (subjectId && r.subject_id !== subjectId) return false;
        if (semester && r.semester !== semester) return false;
        if (month && !tgl.startsWith(month)) return false;
        if (from && tgl < from) return false;
        if (to && tgl > to) return false;
        return true;
      });
      filtered.sort((a, b) => {
        const dCmp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        if (dCmp !== 0) return dCmp;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      const upsertBySlot = Boolean((body as { upsertBySlot?: boolean })?.upsertBySlot);
      if (upsertBySlot) {
        const existingRows = await queryUserCollection('student_attendance_sessions');
        const match = existingRows.find(
          (r) =>
            r.tanggal === b.tanggal &&
            r.jenis_presensi === b.jenis_presensi &&
            (r.class_id ?? null) === (b.class_id ?? null) &&
            (r.subject_id ?? null) === (b.subject_id ?? null)
        );
        if (match && match.id) {
          const updated = await updateUserDoc('student_attendance_sessions', String(match.id), b);
          return { data: updated, replacedExisting: true } as T;
        }
      }
      const created = await createUserDoc('student_attendance_sessions', b);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('student_attendance_sessions', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('student_attendance_sessions', sub);
      return { ok: true } as T;
    }
  }

  // 16. Student Raport Cards: /raport-cards
  if (root === 'raport-cards') {
    if (method === 'GET') {
      const rows = await queryUserCollection('student_raport_cards');
      const classId = queryParams.get('classId');
      const semester = queryParams.get('semester');
      const academicYearId = queryParams.get('academicYearId');
      const filtered = rows.filter((r) => {
        if (classId && r.class_id !== classId) return false;
        if (semester && r.semester !== semester) return false;
        if (academicYearId && r.academic_year_id && r.academic_year_id !== academicYearId) return false;
        return true;
      });
      filtered.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const b = cleanPayload(body);
      const upsertBySlot = (body as { upsertBySlot?: boolean })?.upsertBySlot !== false;
      if (upsertBySlot && b.student_id && b.semester) {
        const existingRows = await queryUserCollection('student_raport_cards');
        const match = existingRows.find(
          (r) =>
            r.student_id === b.student_id &&
            r.semester === b.semester &&
            (r.class_id ?? null) === (b.class_id ?? null) &&
            (!b.academic_year_id || !r.academic_year_id || r.academic_year_id === b.academic_year_id)
        );
        if (match && match.id) {
          const updated = await updateUserDoc('student_raport_cards', String(match.id), b);
          return { data: updated, replacedExisting: true } as T;
        }
      }
      const created = await createUserDoc('student_raport_cards', b);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('student_raport_cards', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('student_raport_cards', sub);
      return { ok: true } as T;
    }
  }

  // 17. BK Cases: /bk-cases
  if (root === 'bk-cases') {
    if (method === 'GET') {
      const rows = await queryUserCollection('bk_cases');
      const classId = queryParams.get('classId');
      const studentId = queryParams.get('studentId');
      const semester = queryParams.get('semester');
      const academicYearId = queryParams.get('academicYearId');
      const filtered = rows.filter((r) => {
        if (classId && r.class_id !== classId) return false;
        if (studentId && r.student_id !== studentId) return false;
        if (semester && r.semester !== semester) return false;
        if (academicYearId && r.academic_year_id && r.academic_year_id !== academicYearId) return false;
        return true;
      });
      filtered.sort((a, b) => {
        const dCmp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        if (dCmp !== 0) return dCmp;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('bk_cases', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('bk_cases', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('bk_cases', sub);
      return { ok: true } as T;
    }
  }

  // 18. BK Schedules: /bk-schedules
  if (root === 'bk-schedules') {
    if (method === 'GET') {
      const rows = await queryUserCollection('bk_schedules');
      const classId = queryParams.get('classId');
      const studentId = queryParams.get('studentId');
      const status = queryParams.get('status');
      const filtered = rows.filter((r) => {
        if (classId && r.class_id !== classId) return false;
        if (studentId && r.student_id !== studentId) return false;
        if (status && r.status_jadwal !== status) return false;
        return true;
      });
      filtered.sort((a, b) => {
        const dCmp = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        if (dCmp !== 0) return dCmp;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('bk_schedules', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('bk_schedules', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('bk_schedules', sub);
      return { ok: true } as T;
    }
  }

  // 19. Teacher Performances: /teacher-performances
  if (root === 'teacher-performances') {
    if (method === 'GET') {
      const rows = await queryUserCollection('teacher_performances');
      const teacherId = queryParams.get('teacherId');
      const semester = queryParams.get('semester');
      const academicYearId = queryParams.get('academicYearId');
      const domain = queryParams.get('domain');
      const filtered = rows.filter((r) => {
        if (teacherId && r.teacher_id && r.teacher_id !== teacherId) return false;
        if (semester && r.semester !== semester) return false;
        if (academicYearId && r.academic_year_id && r.academic_year_id !== academicYearId) return false;
        if (domain && r.domain_pkb !== domain) return false;
        return true;
      });
      filtered.sort((a, b) => {
        const dCmp = String(b.tanggal_unggah || '').localeCompare(String(a.tanggal_unggah || ''));
        if (dCmp !== 0) return dCmp;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('teacher_performances', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('teacher_performances', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('teacher_performances', sub);
      return { ok: true } as T;
    }
  }

  // 20. Teacher Schedules: /teacher-schedules
  if (root === 'teacher-schedules') {
    if (method === 'GET') {
      const rows = await queryUserCollection('teacher_schedules');
      const teacherId = queryParams.get('teacherId');
      const classId = queryParams.get('classId');
      const subjectId = queryParams.get('subjectId');
      const semester = queryParams.get('semester');
      const academicYearId = queryParams.get('academicYearId');
      const hari = queryParams.get('hari');
      const filtered = rows.filter((r) => {
        if (teacherId && r.teacher_id !== teacherId) return false;
        if (classId && r.class_id !== classId) return false;
        if (subjectId && r.subject_id !== subjectId) return false;
        if (semester && r.semester !== semester) return false;
        if (academicYearId && r.academic_year_id !== academicYearId) return false;
        if (hari && r.hari !== hari) return false;
        return true;
      });
      filtered.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('teacher_schedules', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('teacher_schedules', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('teacher_schedules', sub);
      return { ok: true } as T;
    }
  }

  // 20b. Learning Games: /learning-games
  if (root === 'learning-games') {
    if (method === 'GET') {
      const rows = await queryUserCollection('learning_games');
      const classId = queryParams.get('classId');
      const subjectId = queryParams.get('subjectId');
      const status = queryParams.get('status');
      const filtered = rows.filter((r) => {
        if (classId && r.class_id !== classId) return false;
        if (subjectId && r.subject_id !== subjectId) return false;
        if (status && r.status_publikasi !== status) return false;
        return true;
      });
      filtered.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
      return { data: filtered } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('learning_games', body);
      return { data: created } as T;
    }
    if (method === 'PUT' && sub) {
      const updated = await updateUserDoc('learning_games', sub, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('learning_games', sub);
      return { ok: true } as T;
    }
  }

  // 21. Curriculum Generic: /curriculum/:entity
  if (root === 'curriculum' && sub && CURRICULUM_COLLECTIONS.has(sub)) {
    if (method === 'GET' && !third) {
      const rows = await queryUserCollection(sub);
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST' && !third) {
      const b = cleanPayload(body);
      const created = await createUserDoc(sub, b);
      const linkedDocId = safeOptId(b.document_id);
      if (linkedDocId && created && typeof created.id === 'string') {
        await updateDoc(doc(db, 'documents', linkedDocId), {
          linked_source_id: created.id,
          updatedAt: serverTimestamp(),
        }).catch(() => null);
      }
      return { data: created } as T;
    }
    if (method === 'PUT' && third) {
      const updated = await updateUserDoc(sub, third, body);
      return { data: updated } as T;
    }
    if (method === 'DELETE' && third) {
      await deleteUserDoc(sub, third);
      return { ok: true } as T;
    }
  }

  // 22. AI Persistence: /ai-generations, /reference-documents, /ai-conversations
  if (root === 'ai-generations') {
    if (method === 'GET') {
      const rows = await queryUserCollection('ai_generations');
      rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return { data: rows } as T;
    }
    if (method === 'POST' && !sub) {
      const b = cleanPayload(body);
      const id = makeUniqueId();
      await setDoc(doc(db, 'ai_generations', id), {
        userId: uid,
        document_id: null,
        jenis_dokumen: safeStr(b.jenisDokumen, 60),
        model_name: safeStr(b.modelName, 80),
        prompt_summary: safeNullableStr(b.promptSummary, 1000),
        tingkat_kedalaman: safeDepthLevel(b.depth, 'Standar'),
        status: 'pending',
        error_message: null,
        duration_ms: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { id } as T;
    }
    if (method === 'PATCH' && sub) {
      const b = cleanPayload(body);
      const updateData: Record<string, unknown> = {
        status: b.status === 'error' ? 'error' : 'success',
        document_id: safeOptId(b.documentId),
        error_message: safeNullableStr(b.errorMessage, 500),
        duration_ms:
          b.durationMs !== undefined && b.durationMs !== null
            ? safeInt(b.durationMs, 0, 0, 300000)
            : null,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(doc(db, 'ai_generations', sub), updateData).catch(() => null);
      return { ok: true } as T;
    }
  }

  if (root === 'reference-documents') {
    if (method === 'GET') {
      const rows = await queryUserCollection('reference_documents');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST') {
      const created = await createUserDoc('reference_documents', body);
      return { data: created } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('reference_documents', sub);
      return { ok: true } as T;
    }
  }

  if (root === 'ai-conversations') {
    if (method === 'GET' && !sub) {
      const rows = await queryUserCollection('ai_conversations');
      rows.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return { data: rows } as T;
    }
    if (method === 'POST' && !sub) {
      const created = await createUserDoc('ai_conversations', body);
      return { data: created } as T;
    }
    if (method === 'DELETE' && sub) {
      await deleteUserDoc('ai_conversations', sub);
      const mSnaps = await getDocs(
        query(
          collection(db, 'ai_messages'),
          where('userId', '==', uid),
          where('conversation_id', '==', sub),
          limit(100)
        )
      );
      const batch = writeBatch(db);
      mSnaps.forEach((s) => batch.delete(s.ref));
      await batch.commit();
      return { ok: true } as T;
    }
    if (sub && third === 'messages') {
      if (method === 'GET') {
        const q = query(
          collection(db, 'ai_messages'),
          where('userId', '==', uid),
          where('conversation_id', '==', sub),
          limit(100)
        );
        const snaps = await getDocs(q);
        const mList: Record<string, unknown>[] = [];
        snaps.forEach((s) => mList.push(serializeDoc(s.data(), s.id)));
        mList.sort((a, b) => new Date(String(a.createdAt)).getTime() - new Date(String(b.createdAt)).getTime());
        return { data: mList } as T;
      }
      if (method === 'POST') {
        const b = cleanPayload(body);
        const content = safeStr(b.content, 25000);
        const role = b.role === 'assistant' ? 'assistant' : 'user';
        const msgId = makeUniqueId();
        const msgRef = doc(db, 'ai_messages', msgId);
        const writeData = {
          userId: uid,
          conversation_id: sub,
          role,
          content,
          model_name: safeNullableStr(b.model_name, 80),
          suggested_doc_type: safeNullableStr(b.suggested_doc_type, 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(msgRef, writeData);
        await updateDoc(doc(db, 'ai_conversations', sub), {
          last_message_preview: content.replace(/\s+/g, ' ').trim().slice(0, 280),
          updatedAt: serverTimestamp(),
        }).catch(() => null);

        return {
          data: {
            ...writeData,
            id: msgId,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        } as T;
      }
    }
  }

  // 23. Backup: /backup/export, /backup/restore
  if (root === 'backup') {
    if (sub === 'export' && method === 'GET') {
      const collectionsData: Record<string, Array<Record<string, unknown>>> = {};
      for (const colName of BACKUP_COLLECTIONS) {
        if (colName === 'app_settings') {
          const snap = await getDoc(doc(db, 'app_settings', uid));
          if (snap.exists()) {
            const d = snap.data();
            delete d.gemini_api_key;
            collectionsData.app_settings = [serializeDoc(d, uid)];
          } else {
            collectionsData.app_settings = [];
          }
        } else {
          const rows = await queryUserCollection(colName);
          collectionsData[colName] = rows;
        }
      }
      return {
        app: 'SIPENA-MISP',
        schemaVersion: 3,
        exportedAt: new Date().toISOString(),
        collections: collectionsData,
      } as T;
    }

    if (sub === 'restore' && method === 'POST') {
      const payload = body as { collections?: Record<string, Array<Record<string, unknown>>> };
      const collections = payload?.collections;
      if (!collections || typeof collections !== 'object') {
        throw new Error('Data backup tidak valid.');
      }
      let restoredCount = 0;
      let skippedCount = 0;

      for (const colName of BACKUP_COLLECTIONS) {
        const records = collections[colName];
        if (!Array.isArray(records) || records.length === 0) continue;

        for (let idx = 0; idx < records.length; idx++) {
          const raw = records[idx];
          if (!raw || typeof raw !== 'object') {
            skippedCount++;
            continue;
          }
          const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
          const targetId =
            colName === 'app_settings'
              ? uid
              : /^[a-zA-Z0-9_-]{1,128}$/.test(rawId)
              ? rawId
              : `restore_${Date.now()}_${idx}`;

          const clean = cleanPayload(raw);
          if (colName === 'documents' && 'content_blocks' in clean) {
            clean.content_blocks = serializeBlocksForFirestore(clean.content_blocks);
          }
          if (colName === 'app_settings') {
            delete clean.gemini_api_key;
            clean.bahasa_dokumen = 'id';
          }

          const targetRef = doc(db, colName, targetId);
          const existingSnap = await getDoc(targetRef);
          if (existingSnap.exists()) {
            if (existingSnap.data()?.userId !== uid) {
              skippedCount++;
              continue;
            }
            await updateDoc(targetRef, {
              ...clean,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(targetRef, {
              ...clean,
              userId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
          restoredCount++;
        }
      }
      return { restoredCount, skippedCount } as T;
    }
  }

  throw new Error(`Rute API tidak ditemukan atau tidak didukung pada mode fallback: ${pathname}`);
}
