import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, Plus, Search, Trash2, Users } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { teacherSchema } from '../lib/validators';
import { madrasahService } from '../services/madrasahService';
import { teacherService } from '../services/teacherService';
import type { Madrasah, Teacher } from '../types/database';
import { JABATAN_OPTIONS, KEPEGAWAIAN_OPTIONS } from '../utils/constants';
import { extractErrorMessage } from '../utils/format';

interface TeacherFormState {
  nama_lengkap: string;
  madrasah_id: string;
  nip: string;
  nuptk: string;
  jabatan: string;
  pangkat_golongan: string;
  status_kepegawaian: string;
  telepon: string;
  email: string;
  is_primary: boolean;
}

const EMPTY_FORM: TeacherFormState = {
  nama_lengkap: '',
  madrasah_id: '',
  nip: '',
  nuptk: '',
  jabatan: 'Guru Kelas',
  pangkat_golongan: '',
  status_kepegawaian: 'PNS',
  telepon: '',
  email: '',
  is_primary: false,
};

export function TeachersPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<Teacher[]>([]);
  const [madrasahList, setMadrasahList] = useState<Madrasah[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Teacher | null>(null);
  const [form, setForm] = useState<TeacherFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [teachers, madrasahs] = await Promise.all([
        teacherService.list(user.uid),
        madrasahService.list(user.uid),
      ]);
      setItems(teachers);
      setMadrasahList(madrasahs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat data guru.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      madrasah_id: madrasahList[0]?.id ?? '',
      is_primary: items.length === 0,
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: Teacher) => {
    setEditing(row);
    setForm({
      nama_lengkap: row.nama_lengkap ?? '',
      madrasah_id: row.madrasah_id ?? '',
      nip: row.nip ?? '',
      nuptk: row.nuptk ?? '',
      jabatan: row.jabatan ?? 'Guru Kelas',
      pangkat_golongan: row.pangkat_golongan ?? '',
      status_kepegawaian: row.status_kepegawaian ?? 'PNS',
      telepon: row.telepon ?? '',
      email: row.email ?? '',
      is_primary: row.is_primary,
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = teacherSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      parsed.error.issues.forEach((iss) => {
        nextErr[String(iss.path[0] ?? 'form')] = iss.message;
      });
      setFieldErrors(nextErr);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...parsed.data,
        madrasah_id: parsed.data.madrasah_id || null,
        nip: parsed.data.nip || null,
        nuptk: parsed.data.nuptk || null,
        pangkat_golongan: parsed.data.pangkat_golongan || null,
        telepon: parsed.data.telepon || null,
        email: parsed.data.email || null,
      };

      if (editing) {
        await teacherService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Data guru diperbarui' });
      } else {
        await teacherService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Data guru ditambahkan' });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan data guru',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await teacherService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Data guru dihapus' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus data guru',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = items.filter((t) => {
    if (statusFilter && t.status_kepegawaian !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      t.nama_lengkap.toLowerCase().includes(q) ||
      (t.nip ?? '').toLowerCase().includes(q) ||
      (t.nuptk ?? '').toLowerCase().includes(q) ||
      t.jabatan.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Data Guru</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola identitas pendidik, NIP/NUPTK, pangkat golongan, dan status kepegawaian.
          </p>
        </div>
        <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
          Tambah Guru
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama guru, NIP, NUPTK, atau jabatan..."
            className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter status kepegawaian"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            placeholder="Semua Status Kepegawaian"
            options={KEPEGAWAIAN_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
          />
        </div>
      </div>

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title={search || statusFilter ? 'Tidak ada guru yang cocok' : 'Belum ada data guru'}
          description={
            search || statusFilter
              ? 'Sesuaikan kata kunci pencarian atau filter status kepegawaian.'
              : 'Tambahkan identitas Anda sebagai guru MI agar otomatis tercatat pada perangkat ajar.'
          }
          action={
            !search &&
            !statusFilter && (
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                Tambah Guru Pertama
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">NIP / NUPTK</th>
                <th className="px-4 py-3">Jabatan &amp; Golongan</th>
                <th className="px-4 py-3">Kepegawaian</th>
                <th className="px-4 py-3">Kontak</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((teacher) => (
                <tr key={teacher.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{teacher.nama_lengkap}</div>
                    {teacher.is_primary && (
                      <div className="text-xs font-medium text-[#0f764a] dark:text-emerald-400">Profil Guru Utama</div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <div>NIP: {teacher.nip || '—'}</div>
                    <div className="text-slate-400">NUPTK: {teacher.nuptk || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-800 dark:text-slate-100">{teacher.jabatan}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {teacher.pangkat_golongan || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{teacher.status_kepegawaian}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    <div>{teacher.telepon || '—'}</div>
                    <div className="text-slate-400">{teacher.email || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(teacher)}
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(teacher)}
                        className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300"
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                      >
                        Hapus
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Identitas Guru' : 'Tambah Identitas Guru'}
        subtitle="Isi data kepegawaian guru untuk penandatanganan modul ajar dan perangkat pembelajaran."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Nama Lengkap (beserta gelar)"
                name="nama_lengkap"
                placeholder="Contoh: Siti Aminah, S.Pd.I."
                value={form.nama_lengkap}
                onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })}
                error={fieldErrors.nama_lengkap}
                required
              />
            </div>

            {madrasahList.length > 0 && (
              <div className="sm:col-span-2">
                <Select
                  label="Madrasah Induk"
                  name="madrasah_id"
                  value={form.madrasah_id}
                  onChange={(e) => setForm({ ...form, madrasah_id: e.target.value })}
                  placeholder="Pilih madrasah (opsional)"
                  options={madrasahList.map((m) => ({ value: m.id, label: m.nama_madrasah }))}
                />
              </div>
            )}

            <Input
              label="NIP"
              name="nip"
              placeholder="19850412xxxxxxxxxx"
              value={form.nip}
              onChange={(e) => setForm({ ...form, nip: e.target.value })}
            />
            <Input
              label="NUPTK"
              name="nuptk"
              placeholder="16 digit NUPTK"
              value={form.nuptk}
              onChange={(e) => setForm({ ...form, nuptk: e.target.value })}
            />
            <Select
              label="Jabatan"
              name="jabatan"
              value={form.jabatan}
              onChange={(e) => setForm({ ...form, jabatan: e.target.value })}
              options={JABATAN_OPTIONS.map((j) => ({ value: j, label: j }))}
              required
            />
            <Input
              label="Pangkat / Golongan"
              name="pangkat_golongan"
              placeholder="Contoh: Penata Muda Tk. I / III.b"
              value={form.pangkat_golongan}
              onChange={(e) => setForm({ ...form, pangkat_golongan: e.target.value })}
            />
            <Select
              label="Status Kepegawaian"
              name="status_kepegawaian"
              value={form.status_kepegawaian}
              onChange={(e) => setForm({ ...form, status_kepegawaian: e.target.value })}
              options={KEPEGAWAIAN_OPTIONS.map((s) => ({ value: s, label: s }))}
              required
            />
            <Input
              label="Nomor Telepon / WA"
              name="telepon"
              placeholder="08xxxxxxxxxx"
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
            />
            <div className="sm:col-span-2">
              <Input
                label="Email Guru"
                type="email"
                name="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                error={fieldErrors.email}
              />
            </div>

            <label className="sm:col-span-2 flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_primary}
                onChange={(e) => setForm({ ...form, is_primary: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
              />
              <span>Jadikan sebagai Profil Guru Utama (default pada dokumen)</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Guru'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Data Guru?"
        description={`Data guru "${deleteTarget?.nama_lengkap ?? ''}" akan dihapus dari daftar pendidik Anda.`}
      />
    </div>
  );
}
