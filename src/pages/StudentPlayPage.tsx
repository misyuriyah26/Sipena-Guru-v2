import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gamepad2,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, ensureFirestoreConnection } from '../lib/firebase';
import type { LearningGame, LearningGameQuestion } from '../types/database';
import { extractErrorMessage } from '../utils/format';

interface StudentPlayPageProps {
  gameCode?: string;
  onBack?: () => void;
}

interface QuestionReviewItem {
  pertanyaan: string;
  jawabanSiswa: string;
  jawabanBenar: string;
  benar: boolean;
  pembahasan?: string;
}

function isAnswerCorrect(
  q: LearningGameQuestion,
  studentAns: number | string | undefined
): boolean {
  if (studentAns === undefined || studentAns === null || studentAns === '') {
    return false;
  }
  const opts = q.opsi || ['Benar', 'Salah'];
  const correctAns = q.jawaban_benar;

  if (typeof correctAns === 'number') {
    return Number(studentAns) === correctAns;
  }

  const normalizedCorrect = String(correctAns ?? '').trim().toLowerCase();
  if (!normalizedCorrect) return false;

  if (typeof studentAns === 'number') {
    const selectedText = String(opts[studentAns] ?? '').trim().toLowerCase();
    return selectedText === normalizedCorrect || String(studentAns) === normalizedCorrect;
  }

  return String(studentAns).trim().toLowerCase() === normalizedCorrect;
}

function formatOptionAnswer(
  q: LearningGameQuestion,
  ans: number | string | undefined
): string {
  if (ans === undefined || ans === null || ans === '') return 'Tidak dijawab';
  const opts = q.opsi || ['Benar', 'Salah'];
  if (typeof ans === 'number' && opts[ans] !== undefined) {
    return `${String.fromCharCode(65 + ans)}. ${opts[ans]}`;
  }
  return String(ans);
}

export function StudentPlayPage({ gameCode: initialCode, onBack }: StudentPlayPageProps) {
  const { showToast } = useToast();
  const [codeQuery, setCodeQuery] = useState(initialCode || '');
  const [loading, setLoading] = useState(false);
  const [game, setGame] = useState<LearningGame | null>(null);
  const trueQuestionsRef = useRef<LearningGameQuestion[]>([]);
  const startedAtRef = useRef<string | null>(null);
  const submittedRef = useRef<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Student details form
  const [namaSiswa, setNamaSiswa] = useState('');
  const [kelasSiswa, setKelasSiswa] = useState('');
  const [phase, setPhase] = useState<'register' | 'playing' | 'result'>('register');

  // Gameplay state
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number | string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [resultData, setResultData] = useState<{
    skor: number;
    jumlah_benar: number;
    jumlah_salah: number;
    showPembahasan: boolean;
    reviews: QuestionReviewItem[];
  } | null>(null);

  const fetchGameByCode = useCallback(async (code: string) => {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      setErrorMsg('Silakan masukkan kode permainan terlebih dahulu.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await ensureFirestoreConnection();
      // Filter status_publikasi == 'Publik' wajib disertakan agar sesuai dengan Firestore Security Rules
      const q = query(
        collection(db, 'learning_games'),
        where('game_code', '==', normalizedCode),
        where('status_publikasi', '==', 'Publik'),
        limit(1)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setErrorMsg(
          `Kode permainan "${normalizedCode}" tidak ditemukan atau belum dipublikasikan oleh guru. Pastikan status game sudah diubah menjadi "Publik".`
        );
        setGame(null);
      } else {
        const docData = snap.docs[0];
        const g = { id: docData.id, ...docData.data() } as LearningGame;
        trueQuestionsRef.current = g.daftar_pertanyaan || [];
        const sanitizedQuestions = (g.daftar_pertanyaan || []).map((qItem) => ({
          ...qItem,
          jawaban_benar: undefined as unknown as number,
        }));
        submittedRef.current = false;
        setPhase('register');
        setSelectedAnswers({});
        setCurrentQIdx(0);
        setResultData(null);
        setGame({ ...g, daftar_pertanyaan: sanitizedQuestions });
      }
    } catch (err) {
      console.error('Gagal memuat permainan dari Firestore:', err);
      const detail = extractErrorMessage(err, 'Gagal memuat permainan dari Firestore.');
      const lower = detail.toLowerCase();
      if (lower.includes('permission') || lower.includes('insufficient')) {
        setErrorMsg(
          'Akses permainan ditolak. Pastikan kode benar dan status permainan sudah diatur menjadi "Publik" oleh guru.'
        );
      } else {
        setErrorMsg(`Gagal memuat permainan: ${detail}`);
      }
      setGame(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode && initialCode.trim()) {
      setCodeQuery(initialCode.trim().toUpperCase());
      fetchGameByCode(initialCode);
    }
  }, [initialCode, fetchGameByCode]);

  const handleStartGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSiswa.trim()) {
      showToast({
        variant: 'error',
        title: 'Nama Wajib Diisi',
        description: 'Masukkan nama lengkap Anda sebelum mulai bermain.',
      });
      return;
    }
    if (!kelasSiswa.trim()) {
      showToast({
        variant: 'error',
        title: 'Kelas Wajib Diisi',
        description: 'Masukkan kelas Anda sebelum mulai bermain.',
      });
      return;
    }
    if (!game || !game.daftar_pertanyaan || game.daftar_pertanyaan.length === 0) {
      showToast({
        variant: 'error',
        title: 'Soal Belum Tersedia',
        description: 'Permainan ini belum memiliki daftar soal.',
      });
      return;
    }
    startedAtRef.current = new Date().toISOString();
    submittedRef.current = false;
    setPhase('playing');
  };

  const handleSelectAnswer = (qIdx: number, ansIdx: number | string) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: ansIdx }));
  };

  const handleSubmitGame = async () => {
    if (!game || submitting || submittedRef.current) return;
    setSubmitting(true);
    try {
      let benar = 0;
      let salah = 0;
      const questions = trueQuestionsRef.current;
      const reviews: QuestionReviewItem[] = [];

      questions.forEach((q, idx) => {
        const studentAns = selectedAnswers[idx];
        const correct = isAnswerCorrect(q, studentAns);
        if (correct) {
          benar++;
        } else {
          salah++;
        }
        reviews.push({
          pertanyaan: q.pertanyaan,
          jawabanSiswa: formatOptionAnswer(q, studentAns),
          jawabanBenar: formatOptionAnswer(q, q.jawaban_benar),
          benar: correct,
          pembahasan: q.pembahasan,
        });
      });

      const totalSoal = Math.max(1, questions.length);
      const skorFinal = Math.round((benar / totalSoal) * 100);
      const finishedAt = new Date().toISOString();

      await ensureFirestoreConnection();

      // Save session to Firestore
      await addDoc(collection(db, 'learning_game_sessions'), {
        game_id: game.id,
        game_code: game.game_code,
        teacher_uid: game.userId || '',
        nama_siswa: namaSiswa.trim(),
        kelas: kelasSiswa.trim(),
        jawaban_peserta: selectedAnswers,
        skor: skorFinal,
        jumlah_benar: benar,
        jumlah_salah: salah,
        waktu_mulai: startedAtRef.current || finishedAt,
        waktu_selesai: finishedAt,
        status_penyelesaian: 'Selesai',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      submittedRef.current = true;

      // Update game stats (berhasil jika guru sedang login, diabaikan aman untuk siswa publik)
      const newTotal = (game.total_dimainkan || 0) + 1;
      const oldSum = (game.nilai_rata_rata || 0) * (game.total_dimainkan || 0);
      const newAvg = Math.round(((oldSum + skorFinal) / newTotal) * 10) / 10;
      await updateDoc(doc(db, 'learning_games', game.id), {
        total_dimainkan: increment(1),
        nilai_rata_rata: newAvg,
        updatedAt: serverTimestamp(),
      }).catch(() => null);

      setResultData({
        skor: skorFinal,
        jumlah_benar: benar,
        jumlah_salah: salah,
        showPembahasan: game.pengaturan_permainan?.tampilkan_pembahasan !== false,
        reviews,
      });
      setPhase('result');
      showToast({
        variant: 'success',
        title: 'Hasil Permainan Tersimpan!',
        description: `Skor Anda: ${skorFinal}`,
      });
    } catch (err) {
      console.error('Gagal menyimpan hasil permainan:', err);
      showToast({
        variant: 'error',
        title: 'Gagal Mengirim Hasil',
        description: extractErrorMessage(err, 'Terjadi kesalahan saat menyimpan sesi permainan.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Memuat permainan interaktif SIPENA MI..." />;
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#0b1117] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-[#131c26] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-900 p-6 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Gamepad2 className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider font-semibold bg-emerald-700/60 px-2 py-0.5 rounded text-emerald-100">
                Learning Game Center Siswa MI
              </span>
              <h1 className="text-lg font-bold mt-0.5">{game ? game.judul : 'Portal Bermain Siswa'}</h1>
            </div>
          </div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg text-white transition-colors cursor-pointer shrink-0"
            >
              Kembali ke Aplikasi
            </button>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {!game ? (
            <div className="space-y-4">
              <div className="text-center space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Masukkan Kode Permainan</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masukkan kode unik permainan (misal: <code>MI-ABCDE</code>) yang diberikan oleh guru Anda.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchGameByCode(codeQuery);
                }}
                className="flex gap-2 max-w-md mx-auto"
              >
                <Input
                  value={codeQuery}
                  onChange={(e) => setCodeQuery(e.target.value.toUpperCase())}
                  placeholder="Contoh: MI-XXXXX"
                  className="font-mono uppercase text-center text-base"
                />
                <Button type="submit" icon={<RefreshCw className="w-4 h-4" />}>
                  Cari Game
                </Button>
              </form>

              {errorMsg && (
                <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 text-xs text-red-800 dark:text-red-300 text-center">
                  {errorMsg}
                </div>
              )}
            </div>
          ) : phase === 'register' ? (
            <form onSubmit={handleStartGame} className="space-y-5">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 p-4 space-y-2 text-xs">
                <p className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">{game.judul}</p>
                <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                  <p><strong>Mapel:</strong> {game.mata_pelajaran}</p>
                  <p><strong>Kelas:</strong> {game.kelas}</p>
                  <p><strong>Jenis:</strong> {game.jenis_game}</p>
                  <p><strong>Jumlah Soal:</strong> {game.daftar_pertanyaan?.length || 0} Soal</p>
                </div>
                {game.tujuan_pembelajaran && (
                  <p className="text-slate-700 dark:text-slate-300 pt-1">
                    <strong>Tujuan Pembelajaran:</strong> {game.tujuan_pembelajaran}
                  </p>
                )}
              </div>

              <div className="space-y-4 pt-2">
                <Input
                  label="Nama Lengkap Peserta Didik"
                  value={namaSiswa}
                  onChange={(e) => setNamaSiswa(e.target.value)}
                  placeholder="Masukkan nama lengkap Anda..."
                  required
                />
                <Input
                  label="Kelas (Contoh: Kelas 4A MI)"
                  value={kelasSiswa}
                  onChange={(e) => setKelasSiswa(e.target.value)}
                  placeholder="Masukkan kelas Anda..."
                  required
                />
              </div>

              <Button type="submit" className="w-full py-3" icon={<Gamepad2 className="w-4 h-4" />}>
                Mulai Mainkan Sekarang →
              </Button>
            </form>
          ) : phase === 'playing' ? (
            (() => {
              const questions = game.daftar_pertanyaan || [];
              const currentQ = questions[currentQIdx];
              const opts = currentQ?.opsi && currentQ.opsi.length > 0 ? currentQ.opsi : ['Benar', 'Salah'];

              return (
                <div className="space-y-6">
                  <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Soal {currentQIdx + 1} dari {questions.length}
                    </span>
                    <span>Peserta: {namaSiswa} ({kelasSiswa})</span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5 space-y-3">
                    <p className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {currentQ.pertanyaan}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {opts.map((opt, optIdx) => {
                      const isSelected = selectedAnswers[currentQIdx] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(currentQIdx, optIdx)}
                          className={`text-left px-5 py-3.5 rounded-xl border text-sm transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold shadow-sm'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <span>{opt}</span>
                          <span
                            className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                              isSelected
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <Button
                      variant="outline"
                      disabled={currentQIdx === 0}
                      onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Sebelumnya
                    </Button>

                    {currentQIdx + 1 < questions.length ? (
                      <Button onClick={() => setCurrentQIdx((i) => i + 1)}>
                        Selanjutnya →
                      </Button>
                    ) : (
                      <Button
                        onClick={handleSubmitGame}
                        loading={submitting}
                        disabled={submitting}
                        icon={<Send className="w-4 h-4" />}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        Selesai &amp; Kirim Jawaban
                      </Button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            resultData && (
              <div className="space-y-6 text-center">
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto shadow-sm">
                  <Award className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Selamat, {namaSiswa}!</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Hasil permainan Anda telah berhasil direkam ke sistem.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Skor Akhir</p>
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">{resultData.skor}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Jawaban Benar</p>
                    <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{resultData.jumlah_benar}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Jawaban Salah</p>
                    <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">{resultData.jumlah_salah}</p>
                  </div>
                </div>

                {resultData.showPembahasan && resultData.reviews.length > 0 && (
                  <div className="text-left space-y-3 pt-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                      Pembahasan Jawaban
                    </h3>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {resultData.reviews.map((item, idx) => (
                        <div
                          key={idx}
                          className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                            item.benar
                              ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20'
                              : 'border-red-200 dark:border-red-900/50 bg-red-50/60 dark:bg-red-950/20'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {idx + 1}. {item.pertanyaan}
                            </p>
                            {item.benar ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            <strong>Jawaban Anda:</strong> {item.jawabanSiswa}
                          </p>
                          {!item.benar && (
                            <p className="text-emerald-800 dark:text-emerald-300">
                              <strong>Kunci Jawaban:</strong> {item.jawabanBenar}
                            </p>
                          )}
                          {item.pembahasan && (
                            <p className="text-slate-600 dark:text-slate-400 italic">
                              {item.pembahasan}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-4 flex justify-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      submittedRef.current = false;
                      setPhase('register');
                      setSelectedAnswers({});
                      setCurrentQIdx(0);
                      setResultData(null);
                    }}
                  >
                    Mainkan Lagi
                  </Button>
                  {onBack && <Button onClick={onBack}>Selesai</Button>}
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

