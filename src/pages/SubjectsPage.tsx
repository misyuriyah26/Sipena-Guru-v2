import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, CheckCircle2, Edit3, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui/Textarea';
import { useAuth } from '../hooks/useAuth';
import { useLearningContext } from '../hooks/useLearningContext';
import { useToast } from '../hooks/useToast';
import { subjectSchema } from '../lib/validators';
import { subjectService } from '../services/subjectService';
import type { Subject, SubjectGroup } from '../types/database';
import { extractErrorMessage } from '../utils/format';

interface SubjectFormState {
  kode_mapel: string;
  nama_mapel: string;
  kelompok: SubjectGroup;
  kkm: string;
  deskripsi: string;
}

const EMPTY_FORM: SubjectFormState = {
  kode_mapel: '',
  nama_mapel: '',
  kelompok: 'Tambahan',
  kkm: '75',
  deskripsi: '',
};

const GROUP_OPTIONS: Array<{ value: SubjectGroup; label: string }> = [
  { value: 'PAI & Bahasa Arab', label: 'PAI & Bahasa Arab' },
  { value: 'Umum', label: 'Umum' },
  { value: 'Muatan Lokal', label: 'Muatan Lokal' },
  { value: 'Tambahan', label: 'Tambahan (Dibuat Sendiri)' },
];

export function SubjectsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const { draftContext, setActiveSubject, refreshWorkspaceData } = useLearningContext();

  const [items, setItems] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Subject | null>(null);
  const [form, setForm] = useState<SubjectFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await subjectService.list(user.uid);
      setItems(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat data mata pelajaran.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSeedDefaults = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      const res = await subjectService.seedDefaultMiSubjects(user.uid);
      if (res.inserted === 0) {
        showToast({
          variant: 'info',
          title: 'Seluruh mapel standar sudah tersedia',
          description: 'Tidak ada mata pelajaran standar baru yang perlu ditambahkan.',
        });
      } else {
        showToast({
          variant: 'success',
          title: `${res.inserted} mata pelajaran standar MI ditambahkan`,
        });
      }
      await loadData();
      await refreshWorkspaceData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memuat mata pelajaran standar',
        description: extractErrorMessage(err),
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleSelectActiveSubject = (subj: Subject) => {
    setActiveSubject(subj.id);
    showToast({
      variant: 'success',
      title: `"${subj.nama_mapel}" dipilih sebagai mata pelajaran aktif`,
      description:
        'Terhubung ke Konteks Pembelajaran, Perencanaan, Program, Penilaian, Absensi, Jadwal, dan Game.',
    });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: Subject) => {
    setEditing(row);
    setForm({
      kode_mapel: row.kode_mapel ?? '',
      nama_mapel: row.nama_mapel,
      kelompok: row.kelompok,
      kkm: row.kkm !== null && row.kkm !== undefined ? String(row.kkm) : '',
      deskripsi: row.deskripsi ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = subjectSchema.safeParse(form);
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
        kode_mapel: parsed.data.kode_mapel || null,
        nama_mapel: parsed.data.nama_mapel,
        kelompok: parsed.data.kelompok,
        kkm: parsed.data.kkm === '' || parsed.data.kkm === undefined ? null : Number(parsed.data.kkm),
        deskripsi: parsed.data.deskripsi || null,
      };
      if (editing) {
        await subjectService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Mata pelajaran diperbarui' });
      } else {
        const created = await subjectService.create(user.uid, { ...payload, is_default: false });
        if (!draftContext.subject_id) {
          setActiveSubject(created.id);
        }
        showToast({ variant: 'success', title: 'Mata pelajaran ditambahkan' });
      }
      setModalOpen(false);
      await loadData();
      await refreshWorkspaceData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan mata pelajaran',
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
      const wasActive = deleteTarget.id === draftContext.subject_id;
      await subjectService.remove(user.uid, deleteTarget.id);
      if (wasActive) {
        setActiveSubject('');
      }
      showToast({ variant: 'success', title: 'Mata pelajaran dihapus' });
      setDeleteTarget(null);
      await loadData();
      await refreshWorkspaceData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus mata pelajaran',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const activeSubject = items.find((s) => s.id === draftContext.subject_id) ?? null;

  const filtered = items.filter((item) => {
    if (groupFilter && item.kelompok !== groupFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.nama_mapel.toLowerCase().includes(q) ||
      (item.kode_mapel ?? '').toLowerCase().includes(q) ||
      item.kelompok.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Data Mata Pelajaran
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola mata pelajaran keagamaan, umum, muatan lokal, serta mata pelajaran tambahan MI.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={handleSeedDefaults}
            loading={seeding}
            icon={<Sparkles className="h-4 w-4 text-[#a87b1b] dark:text-amber-400" />}
          >
            Muat 13 Mapel Standar MI
          </Button>
          <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
            Tambah Mapel
          </Button>
        </div>
      </div>

      {/* Active Synced Subject Banner */}
      {items.length > 0 && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2.5 text-sm">
            <CheckCircle2 className="h-4 w-4 text-[#0f764a] dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <span className="text-slate-600 dark:text-slate-300">Mata Pelajaran Aktif Tersinkron: </span>
              <strong className="text-slate-900 dark:text-slate-100">
                {activeSubject ? activeSubject.nama_mapel : 'Belum dipilih'}
              </strong>
              {activeSubject?.kkm !== null && activeSubject?.kkm !== undefined && (
                <span className="ml-2 text-xs text-slate-600 dark:text-slate-400">
                  (KKM/KKTP {activeSubject.kkm})
                </span>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Klik tombol <strong>Pilih</strong> pada tabel di bawah untuk menyinkronkan mapel ke seluruh menu aplikasi.
              </p>
            </div>
          </div>
          <div className="w-full sm:w-64 shrink-0">
            <Select
              aria-label="Pilih Mata Pelajaran Aktif"
              value={draftContext.subject_id ?? ''}
              placeholder="Pilih mapel aktif..."
              onChange={(e) => {
                const chosen = items.find((s) => s.id === e.target.value);
                if (chosen) handleSelectActiveSubject(chosen);
              }}
              options={items.map((s) => ({
                value: s.id,
                label: `${s.nama_mapel}${s.kkm !== null && s.kkm !== undefined ? ` (KKM ${s.kkm})` : ''}`,
              }))}
            />
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau kode mata pelajaran..."
            className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
        <div className="w-full sm:w-56">
          <Select
            aria-label="Filter kelompok mata pelajaran"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            placeholder="Semua Kelompok"
            options={GROUP_OPTIONS}
          />
        </div>
      </div>

      {loading ? (
        <LoadingState rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title={
            search || groupFilter
              ? 'Tidak ada mata pelajaran yang cocok'
              : 'Belum ada mata pelajaran'
          }
          description={
            search || groupFilter
              ? 'Ubah kata kunci pencarian atau filter kelompok.'
              : 'Muat 13 mata pelajaran standar MI (Al-Qur’an Hadis, Akidah Akhlak, Fikih, SKI, Bahasa Arab, Umum, & Muatan Lokal) atau tambah sendiri.'
          }
          action={
            !search &&
            !groupFilter && (
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button variant="outline" onClick={handleSeedDefaults} loading={seeding}>
                  Muat 13 Mapel Standar MI
                </Button>
                <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                  Tambah Mapel Sendiri
                </Button>
              </div>
            )
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Mata Pelajaran</th>
                <th className="px-4 py-3">Kelompok</th>
                <th className="px-4 py-3 text-right">KKTP / KKM</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((subj) => {
                const isActive = subj.id === draftContext.subject_id;
                return (
                  <tr
                    key={subj.id}
                    className={
                      isActive
                        ? 'bg-emerald-50/55 dark:bg-emerald-950/25 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/35'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/60'
                    }
                  >
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {subj.kode_mapel || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {subj.nama_mapel}
                        </span>
                        {isActive && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-100 dark:bg-emerald-900/60 px-2 py-0.5 text-[11px] font-semibold text-[#0f764a] dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Mapel Aktif
                          </span>
                        )}
                      </div>
                      {subj.deskripsi && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{subj.deskripsi}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{subj.kelompok}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {subj.kkm ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant={isActive ? 'secondary' : 'outline'}
                          onClick={() => handleSelectActiveSubject(subj)}
                          disabled={isActive}
                          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                          {isActive ? 'Dipilih' : 'Pilih'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(subj)}
                          icon={<Edit3 className="h-3.5 w-3.5" />}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(subj)}
                          className="text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-700 dark:hover:text-red-300"
                          icon={<Trash2 className="h-3.5 w-3.5" />}
                        >
                          Hapus
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Kode Mapel (Opsional)"
              name="kode_mapel"
              placeholder="Contoh: TAHFIDZ"
              value={form.kode_mapel}
              onChange={(e) => setForm({ ...form, kode_mapel: e.target.value })}
            />
            <Input
              label="KKTP / KKM (0–100)"
              type="number"
              min={0}
              max={100}
              name="kkm"
              value={form.kkm}
              onChange={(e) => setForm({ ...form, kkm: e.target.value })}
              error={fieldErrors.kkm}
            />
          </div>
          <Input
            label="Nama Mata Pelajaran"
            name="nama_mapel"
            placeholder="Contoh: Tahfidz Al-Qur'an / Bahasa Jawa"
            value={form.nama_mapel}
            onChange={(e) => setForm({ ...form, nama_mapel: e.target.value })}
            error={fieldErrors.nama_mapel}
            required
          />
          <Select
            label="Kelompok Mata Pelajaran"
            name="kelompok"
            value={form.kelompok}
            onChange={(e) => setForm({ ...form, kelompok: e.target.value as SubjectGroup })}
            options={GROUP_OPTIONS}
            required
          />
          <Textarea
            label="Deskripsi Singkat (Opsional)"
            name="deskripsi"
            rows={3}
            placeholder="Catatan ruang lingkup atau kekhasan mata pelajaran..."
            value={form.deskripsi}
            onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
          />

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Mata Pelajaran'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Mata Pelajaran?"
        description={`Mata pelajaran "${deleteTarget?.nama_mapel ?? ''}" akan dihapus dari daftar.`}
      />
    </div>
  );
}
