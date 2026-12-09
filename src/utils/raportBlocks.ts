import type {
  AcademicYear,
  DocumentBlock,
  FaseType,
  Madrasah,
  SemesterType,
  StudentRaportCard,
  StudentReport,
  Subject,
  Teacher,
} from '../types/database';
import type { ClassLegerResult, StudentLegerRow } from '../services/gradeRaportService';
import { findMatchingStudentReport, hasGradeRowInput } from '../services/gradeRaportService';

function blockId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

function resolveSubjectShortHeader(subject: Subject, index: number): string {
  const code = (subject.kode_mapel || '').trim();
  if (code && code.length <= 10) return code;
  const words = subject.nama_mapel.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 10);
  return words
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')
    .slice(0, 6) || `M${index + 1}`;
}

export function classLegerToBlocks(params: {
  leger: ClassLegerResult;
  subjects: Subject[];
  className: string;
  fase: FaseType;
  semester: SemesterType;
  academicYear?: AcademicYear | null;
  waliKelas?: Teacher | null;
}): DocumentBlock[] {
  let i = 0;
  const { leger, subjects, className, fase, semester, academicYear, waliKelas } = params;
  const activeSubjects = subjects.length > 0 ? subjects : [];

  const blocks: DocumentBlock[] = [
    {
      id: blockId('lgr', i++),
      type: 'table',
      title: 'Identitas Leger Nilai Kelas',
      headers: ['Komponen', 'Keterangan'],
      rows: [
        ['Kelas / Fase', `${className} (Fase ${fase})`],
        [
          'Semester / Tahun Pelajaran',
          `${semester}${academicYear ? ` · ${academicYear.tahun_pelajaran}` : ''}`,
        ],
        ['Wali Kelas', waliKelas?.nama_lengkap || '—'],
        ['Jumlah Peserta Didik', `${leger.rows.length} siswa`],
        [
          'Cakupan Mata Pelajaran',
          `${leger.subjectsWithGrades.length} dari ${activeSubjects.length} mata pelajaran terisi`,
        ],
        ['Rata-Rata Nilai Kelas', leger.classAverage > 0 ? String(leger.classAverage) : '—'],
        [
          'Sumber Ketidakhadiran',
          leger.attendanceSourceType === 'Belum Ada'
            ? 'Belum ada data absensi'
            : `${leger.attendanceSessionsUsedCount} sesi Presensi ${leger.attendanceSourceType}`,
        ],
      ],
    },
    {
      id: blockId('lgr', i++),
      type: 'heading',
      title: 'Matriks Leger Nilai & Ketidakhadiran Siswa',
    },
    {
      id: blockId('lgr', i++),
      type: 'table',
      headers: [
        'No',
        'Nama Siswa',
        ...activeSubjects.map((s, idx) => resolveSubjectShortHeader(s, idx)),
        'Jml',
        'Rata2',
        'Rank',
        'S',
        'I',
        'A',
      ],
      rows: leger.rows.map((row, idx) => [
        String(idx + 1),
        row.student.nama_lengkap,
        ...activeSubjects.map((s) => {
          const gr = row.subjectGrades[s.id];
          return hasGradeRowInput(gr) && gr ? String(gr.nilai_akhir) : '—';
        }),
        row.filledSubjectsCount > 0 ? String(row.totalNilai) : '—',
        row.filledSubjectsCount > 0 ? String(row.rataRata) : '—',
        row.peringkat ? String(row.peringkat) : '—',
        String(row.attendanceEffective.sakit),
        String(row.attendanceEffective.izin),
        String(row.attendanceEffective.alpa),
      ]),
    },
  ];

  if (activeSubjects.length > 0) {
    blocks.push({
      id: blockId('lgr', i++),
      type: 'table',
      title: 'Keterangan Kode Mata Pelajaran',
      headers: ['Kode', 'Nama Mata Pelajaran', 'Kelompok', 'KKM Acuan'],
      rows: activeSubjects.map((s, idx) => [
        resolveSubjectShortHeader(s, idx),
        s.nama_mapel,
        s.kelompok,
        s.kkm !== null && s.kkm !== undefined ? String(s.kkm) : '75',
      ]),
    });
  }

  return blocks;
}

export function studentRaportToBlocks(params: {
  row: StudentLegerRow;
  card: Pick<
    StudentRaportCard,
    | 'sikap_spiritual'
    | 'sikap_sosial'
    | 'deskripsi_kokurikuler'
    | 'ekstrakurikuler'
    | 'prestasi'
    | 'catatan_wali_kelas'
    | 'keputusan_kenaikan'
    | 'tempat_rapor'
    | 'tanggal_rapor'
  >;
  subjects: Subject[];
  reports: StudentReport[];
  classId: string;
  className: string;
  fase: FaseType;
  semester: SemesterType;
  academicYear?: AcademicYear | null;
  madrasah?: Madrasah | null;
  waliKelas?: Teacher | null;
  includePengesahanNote?: boolean;
}): DocumentBlock[] {
  let i = 0;
  const {
    row,
    card,
    subjects,
    reports,
    classId,
    className,
    fase,
    semester,
    academicYear,
    madrasah,
    waliKelas,
  } = params;
  const st = row.student;

  const subjectRows: string[][] = subjects.map((subj, idx) => {
    const matchedRep = findMatchingStudentReport(reports, {
      classId,
      subjectId: subj.id,
      semester,
      academicYearId: academicYear?.id,
    });
    const grade = row.subjectGrades[subj.id];
    const kkmVal = matchedRep?.kkm ?? subj.kkm ?? 75;
    const hasScore = hasGradeRowInput(grade);

    return [
      String(idx + 1),
      subj.nama_mapel,
      String(kkmVal),
      hasScore && grade ? String(grade.nilai_akhir) : '—',
      hasScore && grade ? grade.predikat : '—',
      hasScore && grade
        ? grade.deskripsi_capaian.trim() ||
          `Ananda menunjukkan capaian ${grade.status_kktp === 'Tuntas' ? 'baik dan tuntas' : 'perlu pendampingan'} pada mata pelajaran ${subj.nama_mapel}.`
        : 'Nilai belum diinput.',
    ];
  });

  const ekskulRows = (card.ekstrakurikuler || [])
    .filter((e) => e.kegiatan.trim().length > 0)
    .map((e, idx) => [String(idx + 1), e.kegiatan, e.predikat || 'Baik', e.keterangan || '—']);

  const prestasiRows = (card.prestasi || [])
    .filter((p) => p.jenis.trim().length > 0)
    .map((p, idx) => [String(idx + 1), p.jenis, p.keterangan || '—']);

  const blocks: DocumentBlock[] = [
    {
      id: blockId('rpr', i++),
      type: 'table',
      title: 'Identitas Peserta Didik',
      headers: ['Data Identitas', 'Keterangan'],
      rows: [
        ['Nama Peserta Didik', st.nama_lengkap],
        ['NIS / NISN', [st.nis, st.nisn].filter(Boolean).join(' / ') || '—'],
        ['Nama Madrasah', madrasah?.nama_madrasah || 'Madrasah Ibtidaiyah'],
        ['Kelas / Fase', `${className} (Fase ${fase})`],
        ['Semester', semester],
        ['Tahun Pelajaran', academicYear?.tahun_pelajaran || '—'],
        ['Nama Orang Tua / Wali', st.nama_orang_tua || '—'],
        ['Wali Kelas', waliKelas?.nama_lengkap || '—'],
      ],
    },
    { id: blockId('rpr', i++), type: 'heading', title: 'A. Sikap Spiritual dan Sosial' },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['Aspek Sikap', 'Capaian / Predikat'],
      rows: [
        ['Sikap Spiritual (Beriman, Bertakwa, Berakhlak Mulia)', card.sikap_spiritual || 'Baik'],
        ['Sikap Sosial (Disiplin, Jujur, Peduli, Tanggung Jawab)', card.sikap_sosial || 'Baik'],
      ],
    },
    {
      id: blockId('rpr', i++),
      type: 'heading',
      title: 'B. Capaian Hasil Belajar (Nilai & Kompetensi)',
    },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['No', 'Mata Pelajaran', 'KKM', 'Nilai Akhir', 'Predikat', 'Capaian Kompetensi'],
      rows:
        subjectRows.length > 0
          ? subjectRows
          : [['1', 'Belum ada mata pelajaran aktif', '—', '—', '—', '—']],
    },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['Ringkasan Akademik Siswa', 'Hasil'],
      rows: [
        [
          'Jumlah Nilai / Rata-Rata',
          row.filledSubjectsCount > 0
            ? `${row.totalNilai} (Rata-rata: ${row.rataRata} dari ${row.filledSubjectsCount} mapel)`
            : 'Belum ada nilai',
        ],
        [
          'Ketuntasan & Peringkat Kelas',
          row.filledSubjectsCount > 0
            ? `${row.tuntasCount} Tuntas · ${row.belumTuntasCount} Perlu Bimbingan${
                row.peringkat ? ` · Peringkat ke-${row.peringkat}` : ''
              }`
            : '—',
        ],
      ],
    },
    {
      id: blockId('rpr', i++),
      type: 'heading',
      title: 'C. Kokurikuler / Projek Penguatan Profil (P5RA & KBC)',
    },
    {
      id: blockId('rpr', i++),
      type: 'paragraph',
      text:
        card.deskripsi_kokurikuler.trim() ||
        'Ananda berpartisipasi aktif dalam kegiatan kokurikuler madrasah, pembiasaan ibadah harian, serta penguatan karakter rahmatan lil alamin.',
    },
    { id: blockId('rpr', i++), type: 'heading', title: 'D. Kegiatan Ekstrakurikuler' },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['No', 'Kegiatan Ekstrakurikuler', 'Predikat', 'Keterangan'],
      rows:
        ekskulRows.length > 0
          ? ekskulRows
          : [['1', '—', '—', 'Belum ada data kegiatan ekstrakurikuler']],
    },
  ];

  if (prestasiRows.length > 0) {
    blocks.push(
      { id: blockId('rpr', i++), type: 'heading', title: 'E. Prestasi Peserta Didik' },
      {
        id: blockId('rpr', i++),
        type: 'table',
        headers: ['No', 'Jenis Prestasi', 'Keterangan'],
        rows: prestasiRows,
      }
    );
  }

  blocks.push(
    {
      id: blockId('rpr', i++),
      type: 'heading',
      title: prestasiRows.length > 0 ? 'F. Ketidakhadiran' : 'E. Ketidakhadiran',
    },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['Jenis Ketidakhadiran', 'Jumlah Hari'],
      rows: [
        ['Sakit', `${row.attendanceEffective.sakit} hari`],
        ['Izin', `${row.attendanceEffective.izin} hari`],
        ['Tanpa Keterangan (Alpa)', `${row.attendanceEffective.alpa} hari`],
      ],
    },
    {
      id: blockId('rpr', i++),
      type: 'heading',
      title:
        prestasiRows.length > 0
          ? 'G. Catatan Wali Kelas & Keputusan'
          : 'F. Catatan Wali Kelas & Keputusan',
    },
    {
      id: blockId('rpr', i++),
      type: 'paragraph',
      text:
        card.catatan_wali_kelas.trim() ||
        'Pertahankan semangat belajar, kedisiplinan, dan akhlak mulia baik di madrasah maupun di rumah.',
    },
    {
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['Keterangan / Keputusan Akhir', 'Uraian'],
      rows: [
        [
          semester === 'Genap' ? 'Keputusan Kenaikan Kelas / Kelulusan' : 'Keterangan Semester',
          card.keputusan_kenaikan.trim() ||
            (semester === 'Genap'
              ? 'Naik ke kelas berikutnya.'
              : 'Lanjut mengikuti pembelajaran pada Semester Genap.'),
        ],
        [
          'Ditetapkan pada',
          `${card.tempat_rapor || madrasah?.kabupaten_kota || 'Madrasah'}, ${
            card.tanggal_rapor ||
            new Date().toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })
          }`,
        ],
        [
          'Mengetahui Orang Tua / Wali',
          `${st.nama_orang_tua || '........................................'} (Tanda Tangan: .......................)`,
        ],
      ],
    }
  );

  if (params.includePengesahanNote) {
    blocks.push({
      id: blockId('rpr', i++),
      type: 'table',
      headers: ['Orang Tua / Wali', 'Wali Kelas', 'Mengetahui, Kepala Madrasah'],
      rows: [
        [
          `\n\n\n${st.nama_orang_tua || '........................'}`,
          `\n\n\n${waliKelas?.nama_lengkap || '........................'}\nNIP. ${waliKelas?.nip || '-'}`,
          `\n\n\n${madrasah?.nama_kepala_madrasah || '........................'}\nNIP. ${madrasah?.nip_kepala_madrasah || '-'}`,
        ],
      ],
    });
  }

  return blocks;
}

export function batchClassRaportsToBlocks(params: {
  leger: ClassLegerResult;
  subjects: Subject[];
  reports: StudentReport[];
  classId: string;
  className: string;
  fase: FaseType;
  semester: SemesterType;
  academicYear?: AcademicYear | null;
  madrasah?: Madrasah | null;
  waliKelas?: Teacher | null;
  defaultPlace?: string;
  defaultDate?: string;
}): DocumentBlock[] {
  const allBlocks: DocumentBlock[] = [];

  params.leger.rows.forEach((row, idx) => {
    const fallbackCard: Pick<
      StudentRaportCard,
      | 'sikap_spiritual'
      | 'sikap_sosial'
      | 'deskripsi_kokurikuler'
      | 'ekstrakurikuler'
      | 'prestasi'
      | 'catatan_wali_kelas'
      | 'keputusan_kenaikan'
      | 'tempat_rapor'
      | 'tanggal_rapor'
    > = row.raportCard ?? {
      sikap_spiritual: 'Baik',
      sikap_sosial: 'Baik',
      deskripsi_kokurikuler: '',
      ekstrakurikuler: [],
      prestasi: [],
      catatan_wali_kelas: '',
      keputusan_kenaikan: '',
      tempat_rapor: params.defaultPlace || params.madrasah?.kabupaten_kota || '',
      tanggal_rapor: params.defaultDate || '',
    };

    allBlocks.push({
      id: blockId('batch', idx),
      type: 'heading',
      title: `RAPOR PESERTA DIDIK (${idx + 1}/${params.leger.rows.length}) — ${row.student.nama_lengkap}`,
    });

    const studentBlocks = studentRaportToBlocks({
      row,
      card: fallbackCard,
      subjects: params.subjects,
      reports: params.reports,
      classId: params.classId,
      className: params.className,
      fase: params.fase,
      semester: params.semester,
      academicYear: params.academicYear,
      madrasah: params.madrasah,
      waliKelas: params.waliKelas,
      includePengesahanNote: true,
    });
    allBlocks.push(...studentBlocks);
  });

  return allBlocks;
}
