import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { Modal } from '../components/ui/Modal';
import { Textarea } from '../components/ui/Textarea';
import { LogoUploadSlot } from '../components/settings/LogoUploadSlot';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { madrasahSchema } from '../lib/validators';
import { madrasahService } from '../services/madrasahService';
import type { Madrasah } from '../types/database';
import { extractErrorMessage, isSafeUrl } from '../utils/format';

interface MadrasahFormState {
  nama_madrasah: string;
  nsm: string;
  npsn: string;
  alamat: string;
  desa_kelurahan: string;
  kecamatan: string;
  kabupaten_kota: string;
  provinsi: string;
  kode_pos: string;
  telepon: string;
  email: string;
  logo_url: string;
  logo_kanan_url: string;
  nama_kepala_madrasah: string;
  nip_kepala_madrasah: string;
}

const EMPTY_FORM: MadrasahFormState = {
  nama_madrasah: '',
  nsm: '',
  npsn: '',
  alamat: '',
  desa_kelurahan: '',
  kecamatan: '',
  kabupaten_kota: '',
  provinsi: '',
  kode_pos: '',
  telepon: '',
  email: '',
  logo_url: '',
  logo_kanan_url: '',
  nama_kepala_madrasah: '',
  nip_kepala_madrasah: '',
};

export function MadrasahPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<Madrasah[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Madrasah | null>(null);
  const [form, setForm] = useState<MadrasahFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Madrasah | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await madrasahService.list(user.uid);
      setItems(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat data madrasah.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: Madrasah) => {
    setEditing(row);
    setForm({
      nama_madrasah: row.nama_madrasah ?? '',
      nsm: row.nsm ?? '',
      npsn: row.npsn ?? '',
      alamat: row.alamat ?? '',
      desa_kelurahan: row.desa_kelurahan ?? '',
      kecamatan: row.kecamatan ?? '',
      kabupaten_kota: row.kabupaten_kota ?? '',
      provinsi: row.provinsi ?? '',
      kode_pos: row.kode_pos ?? '',
      telepon: row.telepon ?? '',
      email: row.email ?? '',
      logo_url: row.logo_url ?? '',
      logo_kanan_url: row.logo_kanan_url ?? '',
      nama_kepala_madrasah: row.nama_kepala_madrasah ?? '',
      nip_kepala_madrasah: row.nip_kepala_madrasah ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = madrasahSchema.safeParse(form);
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
        nsm: parsed.data.nsm || null,
        npsn: parsed.data.npsn || null,
        alamat: parsed.data.alamat || null,
        desa_kelurahan: parsed.data.desa_kelurahan || null,
        kecamatan: parsed.data.kecamatan || null,
        kabupaten_kota: parsed.data.kabupaten_kota || null,
        provinsi: parsed.data.provinsi || null,
        kode_pos: parsed.data.kode_pos || null,
        telepon: parsed.data.telepon || null,
        email: parsed.data.email || null,
        logo_url: parsed.data.logo_url || null,
        logo_kanan_url: parsed.data.logo_kanan_url || null,
        nama_kepala_madrasah: parsed.data.nama_kepala_madrasah || null,
        nip_kepala_madrasah: parsed.data.nip_kepala_madrasah || null,
      };

      if (editing) {
        await madrasahService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Data madrasah diperbarui' });
      } else {
        await madrasahService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Data madrasah ditambahkan' });
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan data madrasah',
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
      await madrasahService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Data madrasah dihapus' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus data',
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
      item.nama_madrasah.toLowerCase().includes(q) ||
      (item.nsm ?? '').toLowerCase().includes(q) ||
      (item.npsn ?? '').toLowerCase().includes(q) ||
      (item.kabupaten_kota ?? '').toLowerCase().includes(q) ||
      (item.nama_kepala_madrasah ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Data Madrasah</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola identitas Madrasah Ibtidaiyah, NSM/NPSN, logo resmi, dan kepala madrasah.
          </p>
        </div>
        <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
          Tambah Madrasah
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama madrasah, NSM, NPSN, atau kabupaten/kota..."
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
          icon={<Building2 className="h-6 w-6" />}
          title={search ? 'Tidak ditemukan data yang cocok' : 'Belum ada data madrasah'}
          description={
            search
              ? 'Coba ubah kata kunci pencarian Anda.'
              : 'Tambahkan identitas madrasah tempat Anda mengajar untuk kop surat dan metadata perangkat ajar.'
          }
          action={
            !search && (
              <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                Tambah Identitas Madrasah
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="min-w-0 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div className="flex items-center gap-1.5 shrink-0">
                  {item.logo_url && isSafeUrl(item.logo_url) ? (
                    <img
                      src={item.logo_url}
                      alt={`Logo Kiri ${item.nama_madrasah}`}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 object-contain bg-white dark:bg-slate-900 p-1"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#0f764a] dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/60">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                  {item.logo_kanan_url && isSafeUrl(item.logo_kanan_url) && (
                    <img
                      src={item.logo_kanan_url}
                      alt={`Logo Kanan ${item.nama_madrasah}`}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 object-contain bg-white dark:bg-slate-900 p-1"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 break-words line-clamp-2">
                    {item.nama_madrasah}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums break-words">
                    NSM: {item.nsm || '—'} · NPSN: {item.npsn || '—'}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {[
                      item.alamat,
                      item.desa_kelurahan,
                      item.kecamatan,
                      item.kabupaten_kota,
                      item.provinsi,
                      item.kode_pos,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Alamat belum dilengkapi'}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                <div className="min-w-0">
                  <span className="text-slate-400 block">Kepala Madrasah</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 break-words">
                    {item.nama_kepala_madrasah || '—'}
                  </span>
                  {item.nip_kepala_madrasah && (
                    <span className="block font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      NIP. {item.nip_kepala_madrasah}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-slate-400 block">Kontak</span>
                  <span className="block text-slate-800 dark:text-slate-100 break-words">{item.telepon || '—'}</span>
                  <span className="block text-slate-500 dark:text-slate-400 truncate">{item.email || '—'}</span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                <Button
                  size="sm"
                  variant="outline"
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
            </article>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Data Madrasah' : 'Tambah Data Madrasah'}
        subtitle="Lengkapi identitas resmi madrasah untuk kop surat dan header perangkat ajar."
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Nama Madrasah"
                name="nama_madrasah"
                placeholder="Contoh: MI Nurul Huda"
                value={form.nama_madrasah}
                onChange={(e) => setForm({ ...form, nama_madrasah: e.target.value })}
                error={fieldErrors.nama_madrasah}
                required
              />
            </div>
            <Input
              label="NSM (Nomor Statistik Madrasah)"
              name="nsm"
              placeholder="1112xxxxxxxx"
              value={form.nsm}
              onChange={(e) => setForm({ ...form, nsm: e.target.value })}
            />
            <Input
              label="NPSN"
              name="npsn"
              placeholder="607xxxxx"
              value={form.npsn}
              onChange={(e) => setForm({ ...form, npsn: e.target.value })}
            />
            <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <LogoUploadSlot
                label="Logo Kiri Kop"
                hint="Unggah logo Kemenag / Yayasan atau URL gambar."
                value={form.logo_url}
                error={fieldErrors.logo_url}
                onChange={(nextUrl) => setForm((prev) => ({ ...prev, logo_url: nextUrl }))}
              />
              <LogoUploadSlot
                label="Logo Kanan Kop"
                hint="Unggah logo madrasah / lembaga kanan atau URL gambar."
                value={form.logo_kanan_url}
                error={fieldErrors.logo_kanan_url}
                onChange={(nextUrl) => setForm((prev) => ({ ...prev, logo_kanan_url: nextUrl }))}
              />
            </div>
            <div className="sm:col-span-2">
              <Textarea
                label="Alamat Jalan / Dusun"
                name="alamat"
                rows={2}
                placeholder="Jl. Pendidikan No. 12"
                value={form.alamat}
                onChange={(e) => setForm({ ...form, alamat: e.target.value })}
              />
            </div>
            <Input
              label="Desa / Kelurahan"
              name="desa_kelurahan"
              value={form.desa_kelurahan}
              onChange={(e) => setForm({ ...form, desa_kelurahan: e.target.value })}
            />
            <Input
              label="Kecamatan"
              name="kecamatan"
              value={form.kecamatan}
              onChange={(e) => setForm({ ...form, kecamatan: e.target.value })}
            />
            <Input
              label="Kabupaten / Kota"
              name="kabupaten_kota"
              value={form.kabupaten_kota}
              onChange={(e) => setForm({ ...form, kabupaten_kota: e.target.value })}
            />
            <Input
              label="Provinsi"
              name="provinsi"
              value={form.provinsi}
              onChange={(e) => setForm({ ...form, provinsi: e.target.value })}
            />
            <Input
              label="Kode Pos"
              name="kode_pos"
              value={form.kode_pos}
              onChange={(e) => setForm({ ...form, kode_pos: e.target.value })}
            />
            <Input
              label="Nomor Telepon"
              name="telepon"
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
            />
            <Input
              label="Email Madrasah"
              type="email"
              name="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              error={fieldErrors.email}
            />
            <div />
            <Input
              label="Nama Kepala Madrasah"
              name="nama_kepala_madrasah"
              placeholder="Contoh: Drs. H. Abdurrahman, M.Pd."
              value={form.nama_kepala_madrasah}
              onChange={(e) => setForm({ ...form, nama_kepala_madrasah: e.target.value })}
            />
            <Input
              label="NIP Kepala Madrasah"
              name="nip_kepala_madrasah"
              value={form.nip_kepala_madrasah}
              onChange={(e) => setForm({ ...form, nip_kepala_madrasah: e.target.value })}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Madrasah'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Data Madrasah?"
        description={`Data "${deleteTarget?.nama_madrasah ?? ''}" akan dihapus permanen.`}
      />
    </div>
  );
}
