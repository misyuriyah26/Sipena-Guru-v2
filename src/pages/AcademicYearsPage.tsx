import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, CheckCircle2, Edit3, Plus, Search, Trash2 } from 'lucide-react';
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
import { academicYearSchema } from '../lib/validators';
import { academicYearService } from '../services/academicYearService';
import type { AcademicYear, SemesterType } from '../types/database';
import { extractErrorMessage, formatDateId } from '../utils/format';

interface AcademicYearFormState {
  tahun_pelajaran: string;
  semester: SemesterType;
  is_active: boolean;
  tanggal_mulai: string;
  tanggal_selesai: string;
}

const EMPTY_FORM: AcademicYearFormState = {
  tahun_pelajaran: '2026/2027',
  semester: 'Ganjil',
  is_active: true,
  tanggal_mulai: '',
  tanggal_selesai: '',
};

export function AcademicYearsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AcademicYear | null>(null);
  const [form, setForm] = useState<AcademicYearFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AcademicYear | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await academicYearService.list(user.uid);
      setItems(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat tahun pelajaran.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, is_active: items.length === 0 });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: AcademicYear) => {
    setEditing(row);
    setForm({
      tahun_pelajaran: row.tahun_pelajaran,
      semester: row.semester,
      is_active: row.is_active,
      tanggal_mulai: row.tanggal_mulai ?? '',
      tanggal_selesai: row.tanggal_selesai ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = academicYearSchema.safeParse(form);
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
        tanggal_mulai: parsed.data.tanggal_mulai || null,
        tanggal_selesai: parsed.data.tanggal_selesai || null,
      };
      if (editing) {
        await academicYearService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Tahun pelajaran diperbarui' });
      } else {
        await academicYearService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Tahun pelajaran ditambahkan' });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan tahun pelajaran',
        description: extractErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSetActive = async (row: AcademicYear) => {
    if (!user) return;
    try {
      await academicYearService.setActive(user.uid, row.id);
      showToast({
        variant: 'success',
        title: 'Tahun pelajaran aktif diperbarui',
        description: `${row.tahun_pelajaran} · Semester ${row.semester}`,
      });
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengaktifkan tahun pelajaran',
        description: extractErrorMessage(err),
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    setDeleting(true);
    try {
      await academicYearService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Tahun pelajaran dihapus' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus tahun pelajaran',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = items.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.tahun_pelajaran.toLowerCase().includes(q) ||
      item.semester.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Tahun Pelajaran</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Atur tahun ajaran, semester Ganjil/Genap, dan tentukan satu periode aktif.
          </p>
        </div>
        <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
          Tambah Tahun Pelajaran
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari tahun pelajaran atau semester..."
            className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      </div>

      {loading ? (
        <LoadingState rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title={search ? 'Tidak ditemukan hasil' : 'Belum ada tahun pelajaran'}
          description={
            search
              ? 'Coba kata kunci lain.'
              : 'Tambahkan tahun pelajaran dan semester aktif untuk mengelompokkan perangkat ajar.'
          }
          action={
            !search && (
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                Tambah Tahun Pelajaran
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Tahun Pelajaran</th>
                <th className="px-4 py-3">Semester</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {item.tahun_pelajaran}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{item.semester}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.tanggal_mulai || item.tanggal_selesai
                      ? `${formatDateId(item.tanggal_mulai)} – ${formatDateId(item.tanggal_selesai)}`
                      : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {item.is_active ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f764a] dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Aktif
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">Nonaktif</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      {!item.is_active && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleSetActive(item)}
                        >
                          Aktifkan
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(item)}
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(item)}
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
        title={editing ? 'Edit Tahun Pelajaran' : 'Tambah Tahun Pelajaran'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Tahun Pelajaran"
            name="tahun_pelajaran"
            placeholder="2026/2027"
            value={form.tahun_pelajaran}
            onChange={(e) => setForm({ ...form, tahun_pelajaran: e.target.value })}
            error={fieldErrors.tahun_pelajaran}
            hint="Gunakan format YYYY/YYYY, misalnya 2026/2027."
            required
          />
          <Select
            label="Semester"
            name="semester"
            value={form.semester}
            onChange={(e) => setForm({ ...form, semester: e.target.value as SemesterType })}
            options={[
              { value: 'Ganjil', label: 'Semester Ganjil' },
              { value: 'Genap', label: 'Semester Genap' },
            ]}
            required
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Tanggal Mulai (Opsional)"
              type="date"
              name="tanggal_mulai"
              value={form.tanggal_mulai}
              onChange={(e) => setForm({ ...form, tanggal_mulai: e.target.value })}
            />
            <Input
              label="Tanggal Selesai (Opsional)"
              type="date"
              name="tanggal_selesai"
              value={form.tanggal_selesai}
              onChange={(e) => setForm({ ...form, tanggal_selesai: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-[#0f764a] dark:text-emerald-400 focus:ring-[#0f764a]"
            />
            <span>Tetapkan sebagai Tahun Pelajaran &amp; Semester Aktif</span>
          </label>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Tahun Pelajaran?"
        description={`Periode ${deleteTarget?.tahun_pelajaran ?? ''} Semester ${deleteTarget?.semester ?? ''} akan dihapus.`}
      />
    </div>
  );
}
