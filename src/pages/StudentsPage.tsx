import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import * as XLSX from 'xlsx';
import {
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  Upload,
  UsersRound,
} from 'lucide-react';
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
import { useToast } from '../hooks/useToast';
import { studentSchema } from '../lib/validators';
import { academicYearService } from '../services/academicYearService';
import { classService } from '../services/classService';
import { studentService, type StudentInput } from '../services/studentService';
import type {
  AcademicYear,
  SchoolClass,
  Student,
  StudentGender,
  StudentStatus,
} from '../types/database';
import { extractErrorMessage, formatClassLabel } from '../utils/format';

interface StudentFormState {
  class_id: string;
  academic_year_id: string;
  nis: string;
  nisn: string;
  nama_lengkap: string;
  jenis_kelamin: StudentGender;
  tempat_lahir: string;
  tanggal_lahir: string;
  nama_orang_tua: string;
  telepon_orang_tua: string;
  alamat: string;
  status_siswa: StudentStatus;
  catatan: string;
}

const EMPTY_FORM: StudentFormState = {
  class_id: '',
  academic_year_id: '',
  nis: '',
  nisn: '',
  nama_lengkap: '',
  jenis_kelamin: 'L',
  tempat_lahir: '',
  tanggal_lahir: '',
  nama_orang_tua: '',
  telepon_orang_tua: '',
  alamat: '',
  status_siswa: 'Aktif',
  catatan: '',
};

const STATUS_OPTIONS: Array<{ value: StudentStatus; label: string }> = [
  { value: 'Aktif', label: 'Aktif' },
  { value: 'Pindah', label: 'Pindah' },
  { value: 'Lulus', label: 'Lulus' },
  { value: 'Nonaktif', label: 'Nonaktif' },
];

const GENDER_OPTIONS: Array<{ value: StudentGender; label: string }> = [
  { value: 'L', label: 'Laki-laki (L)' },
  { value: 'P', label: 'Perempuan (P)' },
];

function statusTextClass(status: StudentStatus): string {
  switch (status) {
    case 'Aktif':
      return 'text-[#0f764a] dark:text-emerald-400 font-semibold';
    case 'Lulus':
      return 'text-sky-700 dark:text-sky-400 font-semibold';
    case 'Pindah':
      return 'text-[#a87b1b] dark:text-amber-400 font-semibold';
    case 'Nonaktif':
      return 'text-slate-500 dark:text-slate-400 font-medium';
  }
}

export function StudentsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState<StudentFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [studentsList, classesList, yearsList] = await Promise.all([
        studentService.list(user.uid),
        classService.listRaw(user.uid),
        academicYearService.list(user.uid),
      ]);
      setItems(studentsList);
      setClasses(classesList);
      setYears(yearsList);
    } catch (err) {
      setError(extractErrorMessage(err, 'Gagal memuat daftar siswa.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    const activeYear = years.find((y) => y.is_active) ?? years[0];
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      class_id: classFilter || classes[0]?.id || '',
      academic_year_id: activeYear?.id ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEdit = (row: Student) => {
    setEditing(row);
    setForm({
      class_id: row.class_id ?? '',
      academic_year_id: row.academic_year_id ?? '',
      nis: row.nis ?? '',
      nisn: row.nisn ?? '',
      nama_lengkap: row.nama_lengkap,
      jenis_kelamin: row.jenis_kelamin,
      tempat_lahir: row.tempat_lahir ?? '',
      tanggal_lahir: row.tanggal_lahir ?? '',
      nama_orang_tua: row.nama_orang_tua ?? '',
      telepon_orang_tua: row.telepon_orang_tua ?? '',
      alamat: row.alamat ?? '',
      status_siswa: row.status_siswa,
      catatan: row.catatan ?? '',
    });
    setFieldErrors({});
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFieldErrors({});

    const parsed = studentSchema.safeParse(form);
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
      const payload: Partial<StudentInput> = {
        class_id: parsed.data.class_id || null,
        academic_year_id: parsed.data.academic_year_id || null,
        nis: parsed.data.nis || null,
        nisn: parsed.data.nisn || null,
        nama_lengkap: parsed.data.nama_lengkap,
        jenis_kelamin: parsed.data.jenis_kelamin,
        tempat_lahir: parsed.data.tempat_lahir || null,
        tanggal_lahir: parsed.data.tanggal_lahir || null,
        nama_orang_tua: parsed.data.nama_orang_tua || null,
        telepon_orang_tua: parsed.data.telepon_orang_tua || null,
        alamat: parsed.data.alamat || null,
        status_siswa: parsed.data.status_siswa,
        catatan: parsed.data.catatan || null,
      };
      if (editing) {
        await studentService.update(user.uid, editing.id, payload);
        showToast({ variant: 'success', title: 'Data siswa diperbarui' });
      } else {
        await studentService.create(user.uid, payload);
        showToast({ variant: 'success', title: 'Siswa berhasil ditambahkan' });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menyimpan data siswa',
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
      await studentService.remove(user.uid, deleteTarget.id);
      showToast({ variant: 'success', title: 'Data siswa dihapus' });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal menghapus data siswa',
        description: extractErrorMessage(err),
      });
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (classFilter === '__none__' && item.class_id) return false;
      if (classFilter && classFilter !== '__none__' && item.class_id !== classFilter) return false;
      if (statusFilter && item.status_siswa !== statusFilter) return false;
      if (!q) return true;
      return (
        item.nama_lengkap.toLowerCase().includes(q) ||
        (item.nis ?? '').toLowerCase().includes(q) ||
        (item.nisn ?? '').toLowerCase().includes(q) ||
        (item.nama_orang_tua ?? '').toLowerCase().includes(q) ||
        (item.school_class?.nama_rombel ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, classFilter, statusFilter, search]);

  const summary = useMemo(() => {
    const total = filtered.length;
    const aktif = filtered.filter((s) => s.status_siswa === 'Aktif').length;
    const laki = filtered.filter((s) => s.jenis_kelamin === 'L').length;
    const perempuan = filtered.filter((s) => s.jenis_kelamin === 'P').length;
    return { total, aktif, laki, perempuan };
  }, [filtered]);

  const handleExportExcel = () => {
    const rows =
      filtered.length > 0
        ? filtered.map((s, idx) => ({
            No: idx + 1,
            NIS: s.nis ?? '',
            NISN: s.nisn ?? '',
            'Nama Lengkap': s.nama_lengkap,
            'L/P': s.jenis_kelamin,
            'Kelas/Rombel': s.school_class ? s.school_class.nama_rombel : '',
            'Tempat Lahir': s.tempat_lahir ?? '',
            'Tanggal Lahir': s.tanggal_lahir ?? '',
            'Nama Orang Tua': s.nama_orang_tua ?? '',
            'Telepon Orang Tua': s.telepon_orang_tua ?? '',
            Alamat: s.alamat ?? '',
            Status: s.status_siswa,
            Catatan: s.catatan ?? '',
          }))
        : [
            {
              No: 1,
              NIS: '2026001',
              NISN: '0123456789',
              'Nama Lengkap': 'Contoh Nama Siswa',
              'L/P': 'L',
              'Kelas/Rombel': classes[0]?.nama_rombel ?? '1A',
              'Tempat Lahir': '',
              'Tanggal Lahir': '2017-05-14',
              'Nama Orang Tua': '',
              'Telepon Orang Tua': '',
              Alamat: '',
              Status: 'Aktif',
              Catatan: '',
            },
          ];

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Siswa');
    const dateTag = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(
      wb,
      filtered.length > 0
        ? `daftar-siswa-mi-${dateTag}.xlsx`
        : 'template-impor-daftar-siswa.xlsx'
    );
    showToast({
      variant: 'success',
      title:
        filtered.length > 0
          ? 'Daftar siswa diekspor ke Excel (.xlsx)'
          : 'Template Excel Daftar Siswa diunduh',
    });
  };

  const handleImportExcel = async (file: File | null) => {
    if (!file || !user) return;
    setImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('File Excel tidak memiliki sheet.');
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet]);

      const activeYear = years.find((y) => y.is_active) ?? years[0] ?? null;
      const rombelMap = new Map<string, SchoolClass>();
      classes.forEach((c) => {
        rombelMap.set(c.nama_rombel.trim().toLowerCase(), c);
        rombelMap.set(formatClassLabel(c, 'space').toLowerCase(), c);
        rombelMap.set(formatClassLabel(c, 'paren').toLowerCase(), c);
        rombelMap.set(`kelas ${c.tingkat} ${c.nama_rombel}`.trim().toLowerCase(), c);
        rombelMap.set(`kelas ${c.nama_rombel}`.trim().toLowerCase(), c);
      });

      const prepared: Array<Partial<StudentInput>> = [];
      for (const raw of rawRows) {
        const lowerMap = new Map<string, unknown>();
        Object.entries(raw).forEach(([k, v]) => lowerMap.set(k.trim().toLowerCase(), v));

        const nama = String(
          lowerMap.get('nama lengkap') ??
            lowerMap.get('nama siswa') ??
            lowerMap.get('nama_lengkap') ??
            lowerMap.get('nama') ??
            ''
        ).trim();
        if (nama.length < 2) continue;

        const genderRaw = String(
          lowerMap.get('l/p') ??
            lowerMap.get('jenis kelamin') ??
            lowerMap.get('jk') ??
            'L'
        )
          .trim()
          .toUpperCase();
        const jenis_kelamin: StudentGender = genderRaw.startsWith('P') ? 'P' : 'L';

        const rombelCell = String(
          lowerMap.get('kelas/rombel') ??
            lowerMap.get('rombel') ??
            lowerMap.get('kelas') ??
            ''
        )
          .trim()
          .toLowerCase();
        const matchedClass = rombelCell ? rombelMap.get(rombelCell) : undefined;
        const resolvedClassId =
          matchedClass?.id ??
          (classFilter && classFilter !== '__none__' ? classFilter : null);

        const statusRaw = String(lowerMap.get('status') ?? 'Aktif').trim();
        const status_siswa: StudentStatus =
          statusRaw === 'Pindah' || statusRaw === 'Lulus' || statusRaw === 'Nonaktif'
            ? statusRaw
            : 'Aktif';

        prepared.push({
          class_id: resolvedClassId,
          academic_year_id: activeYear?.id ?? null,
          nis: String(lowerMap.get('nis') ?? '').trim().slice(0, 30) || null,
          nisn: String(lowerMap.get('nisn') ?? '').trim().slice(0, 30) || null,
          nama_lengkap: nama.slice(0, 150),
          jenis_kelamin,
          tempat_lahir:
            String(lowerMap.get('tempat lahir') ?? '').trim().slice(0, 100) || null,
          tanggal_lahir:
            String(lowerMap.get('tanggal lahir') ?? '').trim().slice(0, 20) || null,
          nama_orang_tua:
            String(
              lowerMap.get('nama orang tua') ?? lowerMap.get('wali murid') ?? ''
            )
              .trim()
              .slice(0, 150) || null,
          telepon_orang_tua:
            String(
              lowerMap.get('telepon orang tua') ?? lowerMap.get('no hp') ?? ''
            )
              .trim()
              .slice(0, 30) || null,
          alamat: String(lowerMap.get('alamat') ?? '').trim().slice(0, 300) || null,
          status_siswa,
          catatan: String(lowerMap.get('catatan') ?? '').trim().slice(0, 500) || null,
        });
      }

      if (prepared.length === 0) {
        throw new Error(
          'Tidak ada baris valid dengan kolom "Nama Lengkap" atau "Nama Siswa".'
        );
      }

      const count = await studentService.bulkImport(user.uid, prepared.slice(0, 150));
      await loadData();
      showToast({
        variant: 'success',
        title: `${count} siswa berhasil diimpor`,
        description: 'Data peserta didik telah tersimpan ke database akun Anda.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengimpor data siswa',
        description: extractErrorMessage(err),
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Daftar Siswa</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Kelola data peserta didik Madrasah Ibtidaiyah, pemetaan rombongan belajar, NIS/NISN, dan kontak orang tua.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => handleImportExcel(e.target.files?.[0] ?? null)}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            icon={<FileSpreadsheet className="h-3.5 w-3.5 text-[#0f764a] dark:text-emerald-400" />}
          >
            {filtered.length > 0 ? 'Ekspor Excel' : 'Template Excel'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            loading={importing}
            onClick={() => fileInputRef.current?.click()}
            icon={<Upload className="h-3.5 w-3.5" />}
          >
            Impor Excel
          </Button>
          <Button size="sm" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
            Tambah Siswa
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Ditampilkan</span>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {summary.total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Siswa Aktif</span>
          <div className="mt-1.5 text-2xl font-bold text-[#0f764a] dark:text-emerald-400 tabular-nums">
            {summary.aktif}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Laki-laki (L)</span>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {summary.laki}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Perempuan (P)</span>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {summary.perempuan}
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama siswa, NIS, NISN, atau wali murid..."
              className="w-full min-h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>
          <div className="w-full sm:w-52">
            <Select
              aria-label="Filter kelas atau rombel"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              placeholder="Semua Kelas / Rombel"
              options={[
                ...classes.map((c) => ({
                  value: c.id,
                  label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
                })),
                { value: '__none__', label: 'Belum Masuk Kelas' },
              ]}
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter status siswa"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              placeholder="Semua Status"
              options={STATUS_OPTIONS}
            />
          </div>
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          Menampilkan {filtered.length} dari {items.length} siswa
        </div>
      </div>

      {loading ? (
        <LoadingState rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<UsersRound className="h-6 w-6" />}
          title={
            search || classFilter || statusFilter
              ? 'Tidak ada siswa yang cocok'
              : 'Belum ada data siswa'
          }
          description={
            search || classFilter || statusFilter
              ? 'Sesuaikan kata kunci pencarian, kelas, atau filter status siswa.'
              : 'Tambahkan data peserta didik MI secara manual atau impor langsung dari file Excel (.xlsx/.csv).'
          }
          action={
            !search &&
            !classFilter &&
            !statusFilter && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                  Tambah Siswa Pertama
                </Button>
                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  icon={<Upload className="h-4 w-4" />}
                >
                  Impor Excel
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
                <th className="px-4 py-3 w-12">No</th>
                <th className="px-4 py-3 min-w-[200px]">Nama Siswa</th>
                <th className="px-4 py-3 whitespace-nowrap">NIS / NISN</th>
                <th className="px-4 py-3 w-14 text-center">L/P</th>
                <th className="px-4 py-3 whitespace-nowrap">Kelas / Rombel</th>
                <th className="px-4 py-3 min-w-[160px]">Orang Tua / Wali</th>
                <th className="px-4 py-3 whitespace-nowrap">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((student, idx) => (
                <tr key={student.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                  <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {idx + 1}
                  </td>
                  <td className="px-4 py-3 min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 break-words">
                      {student.nama_lengkap}
                    </div>
                    {(student.tempat_lahir || student.tanggal_lahir) && (
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {[student.tempat_lahir, student.tanggal_lahir]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                    <div>{student.nis || '—'}</div>
                    {student.nisn && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">NISN: {student.nisn}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                    {student.jenis_kelamin}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {student.school_class
                      ? formatClassLabel(student.school_class, 'dot')
                      : 'Belum ditetapkan'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                    <div>{student.nama_orang_tua || '—'}</div>
                    {student.telepon_orang_tua && (
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {student.telepon_orang_tua}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    <span className={statusTextClass(student.status_siswa)}>
                      {student.status_siswa}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openEdit(student)}
                        icon={<Edit3 className="h-3.5 w-3.5" />}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeleteTarget(student)}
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
        title={editing ? 'Edit Data Siswa' : 'Tambah Data Siswa'}
        subtitle="Data siswa dapat dimuat langsung ke modul Laporan Hasil Belajar per kelas."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Nama Lengkap Siswa"
                name="nama_lengkap"
                placeholder="Contoh: Ahmad Fauzan Al-Farisi"
                value={form.nama_lengkap}
                onChange={(e) => setForm({ ...form, nama_lengkap: e.target.value })}
                error={fieldErrors.nama_lengkap}
                required
              />
            </div>
            <Select
              label="Jenis Kelamin"
              name="jenis_kelamin"
              value={form.jenis_kelamin}
              onChange={(e) =>
                setForm({ ...form, jenis_kelamin: e.target.value as StudentGender })
              }
              error={fieldErrors.jenis_kelamin}
              options={GENDER_OPTIONS}
              required
            />
            <Select
              label="Status Siswa"
              name="status_siswa"
              value={form.status_siswa}
              onChange={(e) =>
                setForm({ ...form, status_siswa: e.target.value as StudentStatus })
              }
              error={fieldErrors.status_siswa}
              options={STATUS_OPTIONS}
              required
            />
            <Select
              label="Kelas / Rombongan Belajar"
              name="class_id"
              value={form.class_id}
              onChange={(e) => setForm({ ...form, class_id: e.target.value })}
              placeholder="Pilih kelas / rombel"
              options={classes.map((c) => ({
                value: c.id,
                label: `${formatClassLabel(c, 'dot')} (Fase ${c.fase})`,
              }))}
            />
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
            <Input
              label="NIS Madrasah (Opsional)"
              name="nis"
              placeholder="Contoh: 2026001"
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: e.target.value })}
              error={fieldErrors.nis}
            />
            <Input
              label="NISN (Opsional)"
              name="nisn"
              placeholder="Contoh: 0123456789"
              value={form.nisn}
              onChange={(e) => setForm({ ...form, nisn: e.target.value })}
              error={fieldErrors.nisn}
            />
            <Input
              label="Tempat Lahir (Opsional)"
              name="tempat_lahir"
              placeholder="Contoh: Malang"
              value={form.tempat_lahir}
              onChange={(e) => setForm({ ...form, tempat_lahir: e.target.value })}
              error={fieldErrors.tempat_lahir}
            />
            <Input
              label="Tanggal Lahir (Opsional)"
              type="date"
              name="tanggal_lahir"
              value={form.tanggal_lahir}
              onChange={(e) => setForm({ ...form, tanggal_lahir: e.target.value })}
              error={fieldErrors.tanggal_lahir}
            />
            <Input
              label="Nama Orang Tua / Wali (Opsional)"
              name="nama_orang_tua"
              placeholder="Contoh: Bapak Hendra Wijaya"
              value={form.nama_orang_tua}
              onChange={(e) => setForm({ ...form, nama_orang_tua: e.target.value })}
              error={fieldErrors.nama_orang_tua}
            />
            <Input
              label="No. HP Orang Tua / Wali (Opsional)"
              name="telepon_orang_tua"
              placeholder="Contoh: 081234567890"
              value={form.telepon_orang_tua}
              onChange={(e) => setForm({ ...form, telepon_orang_tua: e.target.value })}
              error={fieldErrors.telepon_orang_tua}
            />
          </div>

          <Input
            label="Alamat Rumah (Opsional)"
            name="alamat"
            placeholder="Alamat lengkap peserta didik"
            value={form.alamat}
            onChange={(e) => setForm({ ...form, alamat: e.target.value })}
            error={fieldErrors.alamat}
          />

          <Textarea
            label="Catatan Guru / Wali Kelas (Opsional)"
            rows={2}
            value={form.catatan}
            onChange={(e) => setForm({ ...form, catatan: e.target.value })}
            placeholder="Catatan kebutuhan belajar, prestasi, atau keterangan khusus siswa..."
            error={fieldErrors.catatan}
          />

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-4">
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Siswa'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Hapus Data Siswa?"
        description={`Data siswa "${deleteTarget?.nama_lengkap ?? ''}" akan dihapus dari Daftar Siswa.`}
      />
    </div>
  );
}
