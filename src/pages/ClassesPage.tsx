import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Edit3, GraduationCap, Plus, Search, Trash2 } from 'lucide-react';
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
import { schoolClassSchema } from '../lib/validators';
import { academicYearService } from '../services/academicYearService';
import { classService } from '../services/classService';
import { teacherService } from '../services/teacherService';
import type { AcademicYear, FaseType, SchoolClass, Teacher } from '../types/database';
import { getFaseByTingkat } from '../utils/constants';
import { extractErrorMessage, formatClassLabel } from '../utils/format';

interface ClassFormState {
  academic_year_id: string;
  tingkat: number;
  fase: FaseType;
  nama_rombel: string;
  jumlah_siswa: number;
  wali_kelas_id: string;
}

const EMPTY_FORM: ClassFormState = {
  academic_year_id: '',
  tingkat: 1,
  fase: 'A',
  nama_rombel: '1A',
  jumlah_siswa: 28,
  wali_kelas_id: '',
};

export function ClassesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<SchoolClass[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [faseFilter, setFaseFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SchoolClass | null>(null);
  const [form, setForm] = useState<ClassFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SchoolClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [cls, yrs, tchs] = await Promise.all([
        classService.list(user.uid),
        academicYearService.list(user.uid),
        teacherService.list(user.uid),
      ]);
      setItems(cls);
      setYears(yrs);
      setTeachers(tchs);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat data kelas.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    const activeYear = years.find((y) => y.is_active) ?? years[0];
    const primaryTeacher = teachers.find((t) => t.is_primary) ?? teachers[0];
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      academic_year_id: activeYear?.id ?? '',
      wali_kelas_id: primaryTeacher?.id ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: SchoolClass) => {
    setEditing(row);
    setForm({
      academic_year_id: row.academic_year_id ?? '',
      tingkat: row.tingkat,
      fase: row.fase,
      nama_rombel: row.nama_rombel,
      jumlah_siswa: row.jumlah_siswa,
      wali_kelas_id: row.wali_kelas_id ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleTingkatChange = (tingkatVal: number) => {
    const autoFase = getFaseByTingkat(tingkatVal);
    setForm((prev) => ({
      ...prev,
      tingkat: tingkatVal,
      fase: autoFase,
      nama_rombel: editing ? prev.nama_rombel : `${tingkatVal}A`,
    }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = schoolClassSchema.safeParse(form);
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
        academic_year_id: parsed.data.academic_year_id || null,
        wali_kelas_id: parsed.data.wali_kelas_id || null,
      };
      if (editing) {
        await classService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Data kelas diperbarui' });
      } else {
        await classService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Data kelas ditambahkan' });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan data kelas',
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
      await classService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Data kelas dihapus' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus data kelas',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = items.filter((item) => {
    if (faseFilter && item.fase !== faseFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.nama_rombel.toLowerCase().includes(q) ||
      `kelas ${item.tingkat}`.includes(q) ||
      (item.wali_kelas?.nama_lengkap ?? '').toLowerCase().includes(q)
    );
  });

  const totalStudents = filtered.reduce((sum, c) => sum + (c.jumlah_siswa || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Data Kelas</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola kelas 1 sampai 6, pemetaan Fase A/B/C, rombongan belajar, dan jumlah peserta didik.
          </p>
        </div>
        <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
          Tambah Kelas
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari rombel, tingkat kelas, atau wali kelas..."
              className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label="Filter fase"
              value={faseFilter}
              onChange={(e) => setFaseFilter(e.target.value)}
              placeholder="Semua Fase (A, B, C)"
              options={[
                { value: 'A', label: 'Fase A (Kelas 1–2)' },
                { value: 'B', label: 'Fase B (Kelas 3–4)' },
                { value: 'C', label: 'Fase C (Kelas 5–6)' },
              ]}
            />
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          {filtered.length} Rombel · Total {totalStudents} Peserta Didik
        </div>
      </div>

      {loading ? (
        <LoadingState rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title={search || faseFilter ? 'Tidak ada kelas yang cocok' : 'Belum ada data kelas'}
          description={
            search || faseFilter
              ? 'Sesuaikan kata kunci pencarian atau filter fase.'
              : 'Tambahkan kelas dan rombongan belajar MI yang Anda ampu.'
          }
          action={
            !search &&
            !faseFilter && (
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                Tambah Kelas Pertama
              </Button>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Tingkat</th>
                <th className="px-4 py-3">Rombel</th>
                <th className="px-4 py-3">Fase</th>
                <th className="px-4 py-3 text-right">Peserta Didik</th>
                <th className="px-4 py-3">Wali Kelas</th>
                <th className="px-4 py-3">Tahun Pelajaran</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((cls) => (
                <tr key={cls.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    Kelas {cls.tingkat}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-100">{cls.nama_rombel}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">Fase {cls.fase}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100">
                    {cls.jumlah_siswa} siswa
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {cls.wali_kelas?.nama_lengkap || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {cls.academic_year
                      ? `${cls.academic_year.tahun_pelajaran} (${cls.academic_year.semester})`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(cls)}
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(cls)}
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
        title={editing ? 'Edit Data Kelas' : 'Tambah Data Kelas'}
        subtitle="Fase pembelajaran otomatis menyesuaikan tingkat kelas MI sesuai Kurikulum Merdeka."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Tingkat Kelas (MI)"
              name="tingkat"
              value={form.tingkat}
              onChange={(e) => handleTingkatChange(Number(e.target.value))}
              error={fieldErrors.tingkat}
              options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `Kelas ${n}` }))}
              required
            />
            <Select
              label="Fase"
              name="fase"
              value={form.fase}
              onChange={(e) => setForm({ ...form, fase: e.target.value as FaseType })}
              error={fieldErrors.fase}
              options={[
                { value: 'A', label: 'Fase A (Kelas 1–2)' },
                { value: 'B', label: 'Fase B (Kelas 3–4)' },
                { value: 'C', label: 'Fase C (Kelas 5–6)' },
              ]}
              required
            />
            <Input
              label="Rombongan Belajar"
              name="nama_rombel"
              placeholder="Contoh: 1A, 4B, atau 6 Umar"
              value={form.nama_rombel}
              onChange={(e) => setForm({ ...form, nama_rombel: e.target.value })}
              error={fieldErrors.nama_rombel}
              required
            />
            <Input
              label="Jumlah Peserta Didik"
              type="number"
              min={0}
              max={100}
              name="jumlah_siswa"
              value={form.jumlah_siswa}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                setForm({ ...form, jumlah_siswa: Number.isNaN(parsed) ? 0 : parsed });
              }}
              error={fieldErrors.jumlah_siswa}
              required
            />
          </div>

          <Select
            label="Tahun Pelajaran (Opsional)"
            name="academic_year_id"
            value={form.academic_year_id}
            onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })}
            placeholder="Pilih tahun pelajaran"
            options={years.map((y) => ({
              value: y.id,
              label: `${y.tahun_pelajaran} · Semester ${y.semester}${y.is_active ? ' (Aktif)' : ''}`,
            }))}
          />

          <Select
            label="Wali Kelas (Opsional)"
            name="wali_kelas_id"
            value={form.wali_kelas_id}
            onChange={(e) => setForm({ ...form, wali_kelas_id: e.target.value })}
            placeholder="Pilih wali kelas"
            options={teachers.map((t) => ({ value: t.id, label: t.nama_lengkap }))}
          />

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Kelas'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Data Kelas?"
        description={`${formatClassLabel(deleteTarget, 'paren') || 'Kelas ini'} akan dihapus.`}
      />
    </div>
  );
}
